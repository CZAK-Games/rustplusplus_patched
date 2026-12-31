/*
    Registers the bot as a Rust+ push device by itself, using only the Facepunch login token (/facepunchtoken).
    This replaces looking up the GCM android id / security token by hand and running /credentials add.

    Same steps as `rustplus.js fcm-register` (liamcottle/rustplus.js, cli/index.js):
      1. register a new Android FCM device with the Rust+ Firebase app (gives gcm androidId + securityToken),
      2. exchange the FCM token for an Expo push token,
      3. register that Expo push token with the Rust+ companion API, authenticated with the Facepunch login token
         (the "AuthToken" - the same token the login page shows).
    The result is stored exactly like /credentials add stores it, and the FCM listener is started.
*/

const Axios = require('axios');
const Crypto = require('crypto');
const AndroidFCM = require('@liamcottle/push-receiver/src/android/fcm');

const DiscordTools = require('../discordTools/discordTools.js');
const InstanceUtils = require('./instanceUtils.js');
const { logRejection } = require('./rejectionLog.js');

/* Firebase app of the official Rust+ companion app. */
const FIREBASE = {
    apiKey: 'AIzaSyB5y2y-Tzqb4-I4Qnlsh_9naYv_TD8pCvY',
    projectId: 'rust-companion-app',
    gcmSenderId: '976529667804',
    gmsAppId: '1:976529667804:android:d6f1ddeb4403b338fea619',
    androidPackageName: 'com.facepunch.rust.companion',
    androidPackageCert: 'E28D05345FB78A7A1A63D70F4A302DBF426CA5AD'
};
const EXPO_PROJECT_ID = '49451aca-a822-41e6-ad59-955718d0ff9c';
const TIMEOUT_MS = 20000;

/*  Does the three network steps. Resolves to { androidId, securityToken }, throws with the failing step in the
    message. */
async function registerDevice(authToken) {
    let fcm;
    try {
        fcm = await AndroidFCM.register(FIREBASE.apiKey, FIREBASE.projectId, FIREBASE.gcmSenderId,
            FIREBASE.gmsAppId, FIREBASE.androidPackageName, FIREBASE.androidPackageCert);
    }
    catch (e) {
        throw new Error(`FCM register: ${e.message}`);
    }

    let expoPushToken;
    try {
        const response = await Axios.post('https://exp.host/--/api/v2/push/getExpoPushToken', {
            type: 'fcm',
            deviceId: Crypto.randomUUID(),
            development: false,
            appId: FIREBASE.androidPackageName,
            deviceToken: fcm.fcm.token,
            projectId: EXPO_PROJECT_ID
        }, { timeout: TIMEOUT_MS });
        expoPushToken = response.data.data.expoPushToken;
    }
    catch (e) {
        throw new Error(`Expo push token: ${e.message}`);
    }

    try {
        await Axios.post('https://companion-rust.facepunch.com:443/api/push/register', {
            AuthToken: authToken,
            DeviceId: 'rustplus.js',
            PushKind: 3,
            PushToken: expoPushToken
        }, (() => {
            const agent = require('./proxyAgent.js').getProxyAgent();
            return agent ? { timeout: TIMEOUT_MS, httpsAgent: agent, proxy: false } : { timeout: TIMEOUT_MS };
        })());
    }
    catch (e) {
        const hint = (e.response && (e.response.status === 401 || e.response.status === 403)) ?
            ' (the login token may have expired)' : '';

        /* Show what Facepunch actually answered, a bare status code says nothing about why it refused. */
        let detail = '';
        if (e.response) {
            logRejection('/api/push/register', e.response.status, e.response.headers, e.response.data);
            let data = e.response.data;
            if (data !== undefined && data !== null && typeof data !== 'string') data = JSON.stringify(data);
            detail = ` | body: ${String(data ?? '').trim().slice(0, 300) || '(empty)'}` +
                ` | content-type: ${e.response.headers?.['content-type'] ?? 'n/a'}` +
                ` | server: ${e.response.headers?.['server'] ?? 'n/a'}`;
        }
        throw new Error(`Rust+ register: ${e.message}${hint}${detail}`);
    }

    return { androidId: String(fcm.gcm.androidId), securityToken: String(fcm.gcm.securityToken) };
}

/*  Called after a Facepunch login token was saved. When the account has no credentials in this guild yet, registers
    the device and adds the account like /credentials add does (the first account becomes the hoster, later ones
    start a lite listener). An account that already has credentials is left alone: registering again could replace
    the push registration the existing credentials rely on.
    Resolves to { status: 'exists' | 'added' | 'renewed', hoster: boolean, pushError?: string }. A new account is added
    even when registering fails (pushError set), for an existing one that throws. */
async function addCredentialsFromToken(client, guild, discordUserId, steamId, token, expires, force = false) {
    if (!force && steamId in InstanceUtils.readCredentialsFile(guild.id)) return { status: 'exists', hoster: false };

    /*  A failing registration must not keep a new account out: without it there is no pairing notification, but the
        token alone is enough for the socket and /syncdevices. An existing account is left untouched (throws). */
    let device = null;
    let pushError = null;
    try {
        device = await registerDevice(token);
    }
    catch (e) {
        if (steamId in InstanceUtils.readCredentialsFile(guild.id)) throw e;
        pushError = e.message;
    }

    /* Read again, the file may have changed while the network steps ran. */
    const credentials = InstanceUtils.readCredentialsFile(guild.id);
    if (steamId in credentials) {
        if (!device) throw new Error(pushError);
        if (!force) return { status: 'exists', hoster: false };

        /* Facepunch can drop an old push registration, after which no pairing notification arrives any more.
           Re-registering the same device replaces it, so swap in the new gcm credentials and restart the listener. */
        credentials[steamId].gcm = { android_id: device.androidId, security_token: device.securityToken };
        credentials[steamId].issued_date = new Date().toISOString();
        credentials[steamId].expire_date = expires.toISOString();
        InstanceUtils.writeCredentialsFile(guild.id, credentials);

        const renewedHoster = credentials.hoster === steamId;
        const discordGuildRenewed = DiscordTools.getGuild(guild.id);
        if (renewedHoster) require('./FcmListener')(client, discordGuildRenewed);
        else require('./FcmListenerLite')(client, discordGuildRenewed, steamId);

        client.log(client.intlGet(null, 'infoCap'),
            `Re-registered Rust+ push device from the Facepunch token: ${steamId}, hoster: ${renewedHoster}`);
        return { status: 'renewed', hoster: renewedHoster };
    }

    const isHoster = !credentials.hoster;

    credentials[steamId] = {
        ...(device && { gcm: { android_id: device.androidId, security_token: device.securityToken } }),
        issued_date: new Date().toISOString(),
        expire_date: expires.toISOString(),
        discord_user_id: discordUserId
    };
    if (isHoster) credentials.hoster = steamId;
    InstanceUtils.writeCredentialsFile(guild.id, credentials);

    if (!device) {
        client.log(client.intlGet(null, 'warningCap'),
            `Added account without a push device: ${steamId}, hoster: ${isHoster}. ${pushError}`);
        return { status: 'added', hoster: isHoster, pushError: pushError };
    }

    const discordGuild = DiscordTools.getGuild(guild.id);
    if (isHoster) {
        require('./FcmListener')(client, discordGuild);
    }
    else {
        require('./FcmListenerLite')(client, discordGuild, steamId);

        const rustplus = client.rustplusInstances[guild.id];
        if (rustplus && rustplus.team && rustplus.team.leaderSteamId === steamId) {
            rustplus.updateLeaderRustPlusLiteInstance();
        }
    }

    client.log(client.intlGet(null, 'infoCap'),
        `Registered Rust+ push device from the Facepunch token: ${steamId}, hoster: ${isHoster}`);
    return { status: 'added', hoster: isHoster };
}

module.exports = { registerDevice, addCredentialsFromToken };
