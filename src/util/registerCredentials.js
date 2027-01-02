/*
    Adds a Facepunch account to a guild from its login token (/facepunchtoken).

    The bot deliberately never registers a push device with Facepunch (/api/push/register): it is one more thing a
    third-party client can be blocked for, and it may take the pairing notifications away from the phone. Servers are
    fetched with /syncdevices instead. Accounts added by hand with /credentials add keep their own gcm credentials
    and FCM listener.
*/

const InstanceUtils = require('./instanceUtils.js');

/*  Called after a Facepunch login token was saved. An account without credentials in this guild is added without a
    push device (the first account becomes the hoster). For an existing one only the dates are updated.
    Returns { status: 'added' | 'updated', hoster: boolean }. */
function addCredentialsFromToken(client, guild, discordUserId, steamId, expires) {
    const credentials = InstanceUtils.readCredentialsFile(guild.id);
    const existing = steamId in credentials;
    const isHoster = existing ? credentials.hoster === steamId : !credentials.hoster;

    credentials[steamId] = {
        ...(existing ? credentials[steamId] : { discord_user_id: discordUserId }),
        issued_date: new Date().toISOString(),
        expire_date: expires.toISOString()
    };
    if (isHoster) credentials.hoster = steamId;
    InstanceUtils.writeCredentialsFile(guild.id, credentials);

    const status = existing ? 'updated' : 'added';
    client.log(client.intlGet(null, 'infoCap'),
        `Facepunch token, account ${status} without push registration: ${steamId}, hoster: ${isHoster}`);
    return { status: status, hoster: isHoster };
}

module.exports = { addCredentialsFromToken };
