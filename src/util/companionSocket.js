/*
    Facepunch closed the direct Rust+ socket (ws://ip:port). Servers are now reached through
    wss://companion-rust.facepunch.com/socket/{serverUuid}, authenticated with the Facepunch login token
    (sent as WebSocket subprotocols). The protobuf payload is unchanged.

    New-style servers are stored with serverIp = server UUID (pairing "id") and appPort = 0.
    Old-style servers (real ip + port) keep using the library's own connect().
*/

const Fs = require('fs');
const Path = require('path');
const WebSocket = require('ws');
const Protobuf = require('protobufjs');

const { logRejection } = require('./rejectionLog.js');

const TOKEN_FILE = Path.join(__dirname, '..', '..', 'credentials', 'facepunch_tokens.json');
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isCompanionId(value) {
    return typeof value === 'string' && UUID_REGEX.test(value);
}

/*  Key used in serverList. Discord limits button ids to 100 characters and the bot packs the server id and
    entity id into them, so a full UUID is too long: new-style servers get the first 12 hex characters of it. */
function getServerId(server, port) {
    if (isCompanionId(server)) return server.replace(/-/g, '').slice(0, 12);
    return `${server}-${port}`;
}

function getServerIdFromBody(body) {
    if (body.ip) return getServerId(body.ip, body.port);
    return getServerId(body.id, 0);
}

function readTokens() {
    try {
        return JSON.parse(Fs.readFileSync(TOKEN_FILE, 'utf8'));
    }
    catch (e) {
        return {};
    }
}

function getToken(steamId) {
    return readTokens()[String(steamId)] ?? null;
}

function setToken(steamId, token) {
    const tokens = readTokens();
    tokens[String(steamId)] = token;
    Fs.mkdirSync(Path.dirname(TOKEN_FILE), { recursive: true });
    Fs.writeFileSync(TOKEN_FILE, JSON.stringify(tokens, null, 2));
}

function tokenExpiry(token) {
    try {
        const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64').toString('utf8'));
        return payload.exp ? new Date(payload.exp * 1000) : null;
    }
    catch (e) {
        return null;
    }
}

const base64Url = (text) => Buffer.from(text, 'utf8').toString('base64')
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/*  Replaces instance.connect() so it uses the companion socket when instance.server is a server UUID.
    Mirrors the library's connect(), only the websocket creation differs. */
function applyCompanionConnect(instance) {
    if (!isCompanionId(instance.server)) return;

    instance.connect = function () {
        const protoPath = Path.join(Path.dirname(require.resolve('@liamcottle/rustplus.js')), 'rustplus.proto');

        Protobuf.load(protoPath).then((root) => {
            if (this.websocket) this.disconnect();

            this.AppRequest = root.lookupType('rustplus.AppRequest');
            this.AppMessage = root.lookupType('rustplus.AppMessage');

            this.emit('connecting');

            const token = getToken(this.playerId);
            if (!token) {
                this.emit('error', new Error(`No Facepunch login token for steamId ${this.playerId}, ` +
                    `use /facepunchtoken`));
                return;
            }

            this.websocket = new WebSocket(`${process.env.COMPANION_SOCKET_HOST || "wss://companion-rust.facepunch.com"}/socket/${this.server}`,
                ['rustplus.auth.v1', base64Url(token)], {
                origin: 'https://app.playrust.com',
                agent: require('./proxyAgent.js').getProxyAgent()
            });

            /*  Counts what goes over the socket and logs it once a minute, to tell "requests never answered" from
                "answered too late" when polls time out. */
            const stats = { sent: 0, responses: 0, broadcasts: 0 };
            const origSend = this.websocket.send.bind(this.websocket);
            /*  Debug: what goes out and what comes back (first 30 of each per connection). Only the names of the fields
                are written, never their values, so no player token ends up in the log. */
            const debug = (text) => {
                if (typeof this.log === 'function') this.log('SOCKET', text);
            };
            const fields = (object) => Object.keys(object ?? {})
                .filter(key => key !== 'playerId' && key !== 'playerToken').join(',');
            let sentLogged = 0, receivedLogged = 0;
            const openedAt = Date.now();
            const age = () => `+${((Date.now() - openedAt) / 1000).toFixed(1)}s`;

            this.websocket.send = (...args) => {
                stats.sent += 1;
                if (sentLogged++ < 30) {
                    try {
                        const request = this.AppRequest.decode(args[0]);
                        debug(`${age()} sent seq ${request.seq}: ${fields(request)} (${args[0].length} bytes)`);
                    }
                    catch (e) { debug(`${age()} sent, cannot decode: ${e.message}`); }
                }
                return origSend(...args);
            };
            const statsTimer = setInterval(() => {
                if (typeof this.log === 'function') {
                    this.log('SOCKET', `last 60s: requests sent ${stats.sent}, responses ${stats.responses}, ` +
                        `broadcasts ${stats.broadcasts}`);
                }
                stats.sent = 0; stats.responses = 0; stats.broadcasts = 0;
            }, 60000);
            this.websocket.on('close', () => clearInterval(statsTimer));

            this.websocket.on('open', () => this.emit('connected'));
            this.websocket.on('error', (e) => this.emit('error', e));
            this.websocket.on('unexpected-response', (req, res) => {
                /* 403 / 423 are a refusal of the account, not a hiccup: the disconnect handlers must not retry. */
                if (res.statusCode === 403 || res.statusCode === 423) this.rejectedStatus = res.statusCode;

                const hint = (res.statusCode === 403 || res.statusCode === 423) ?
                    ', the account may be blocked or the login token expired, not retrying' :
                    res.statusCode === 401 ?
                    ', the login token may have expired' :
                    res.statusCode === 410 ?
                        ', the server is no longer registered with Facepunch (stale pairing), pair it again in game' :
                        ', the server may be restarting';

                /* Read the start of the response body so the log says WHY Facepunch refused (bad uuid, bad token,
                   server not registered, ...). Wait for it only briefly so the reconnect is never delayed. */
                let body = '';
                let finished = false;
                const finish = () => {
                    if (finished) return;
                    finished = true;
                    logRejection('socket', res.statusCode, res.headers, body);
                    const extra = body.trim() ? ` | body: ${body.trim().slice(0, 300)}` : '';
                    const server = String(this.server).slice(0, 8);
                    this.emit('error', new Error(
                        `Facepunch companion socket rejected the connection (HTTP ${res.statusCode}, ` +
                        `server ${server}...)${hint}${extra}`));

                    /* With this listener ws no longer aborts the handshake by itself, so no "close" would follow and
                       the bot would never retry. Abort it ourselves to get the normal disconnect + reconnect. */
                    this.websocket.terminate();
                };

                res.on('data', (chunk) => { if (body.length < 20000) body += chunk.toString('utf8'); });
                res.on('end', finish);
                res.on('error', finish);
                setTimeout(finish, 2000);
            });

            this.websocket.on('message', (data) => {
                const message = this.AppMessage.decode(data);
                if (receivedLogged++ < 30) {
                    debug(`${age()} received (${data.length} bytes): ` + (message.response ?
                        `response seq ${message.response.seq}: ${fields(message.response)}` +
                        (message.response.error ? ` error=${message.response.error.error}` : '') :
                        `broadcast: ${fields(message.broadcast)}`));
                }
                if (message.response) stats.responses += 1;
                else stats.broadcasts += 1;

                if (message.response && message.response.seq && this.seqCallbacks[message.response.seq]) {
                    const callback = this.seqCallbacks[message.response.seq];
                    const result = callback(message);
                    delete this.seqCallbacks[message.response.seq];
                    if (result) return;
                }

                this.emit('message', this.AppMessage.decode(data));
            });

            this.websocket.on('close', (code, reason) => {
                debug(`${age()} closed, code ${code}, reason "${String(reason).slice(0, 200)}"`);
                this.emit('disconnected');
            });
        });
    };
}

/*  Accepts the login page's JSON ({"SteamId":"..","Token":".."}) or just the token itself.
    Returns { steamId, expires } or null when the text is not a valid token. */
function saveTokenFromText(text) {
    let token = String(text).trim();
    let steamId = null;
    try {
        const json = JSON.parse(token);
        token = json.Token ?? json.token ?? '';
        steamId = json.SteamId ?? json.steamId ?? null;
    }
    catch (e) { /* not JSON, treat as the raw token */ }

    token = String(token).trim();
    let payload;
    try {
        payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64').toString('utf8'));
    }
    catch (e) {
        return null;
    }
    steamId = String(steamId ?? payload.steamId ?? '');
    if (!/^\d{17}$/.test(steamId) || !payload.exp) return null;

    setToken(steamId, token);
    return { steamId: steamId, expires: new Date(payload.exp * 1000) };
}

const REMIND_BEFORE_MS = 3 * 24 * 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const REMIND_EVERY_MS = 24 * 60 * 60 * 1000;
const lastReminder = {};

/*  Posts a reminder in the servers channel when a Facepunch login token expires within 3 days (or already has).
    Repeats at most once per 24h per account. */
async function checkTokenExpiry(client) {
    const InstanceUtils = require('./instanceUtils.js');
    const DiscordTools = require('../discordTools/discordTools.js');

    for (const [steamId, token] of Object.entries(readTokens())) {
        const exp = tokenExpiry(token);
        if (!exp) continue;
        const left = exp.getTime() - Date.now();
        if (left > REMIND_BEFORE_MS) continue;
        if (Date.now() - (lastReminder[steamId] ?? 0) < REMIND_EVERY_MS) continue;

        for (const guild of client.guilds.cache.values()) {
            const credentials = InstanceUtils.readCredentialsFile(guild.id);
            if (!Object.keys(credentials).includes(steamId)) continue;

            const instance = client.getInstance(guild.id);
            const channel = DiscordTools.getTextChannelById(guild.id, instance.channelId.servers);
            if (!channel) continue;

            const when = exp.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
            const text = left > 0
                ? `Token logowania Facepunch (Steam ${steamId}) wygasa ${when}.`
                : `Token logowania Facepunch (Steam ${steamId}) wygasl ${when}, bot nie polaczy sie z serwerami.`;
            await client.messageSend(channel, {
                content: `${text} Zaloguj sie ponownie (Tampermonkey + https://companion-rust.facepunch.com/login), skopiuj token z czerwonej ramki i wklej go przez /facepunchtoken`
            });
            lastReminder[steamId] = Date.now();
        }
    }
}

function startExpiryReminder(client) {
    const run = () => checkTokenExpiry(client).catch(e => client.log('ERROR', `token expiry check: ${e}`, 'error'));
    run();
    return setInterval(run, CHECK_INTERVAL_MS);
}

module.exports = { getServerId, saveTokenFromText, startExpiryReminder, isCompanionId, getServerIdFromBody, getToken, setToken, tokenExpiry, applyCompanionConnect };
