/*
    Finds a Rust server's game address (ip:port) through Steam's master server list, by server name.
    Needed because Facepunch's pairing notification no longer includes ip/port.
    Requires a free Steam Web API key in RPP_STEAM_API_KEY (https://steamcommunity.com/dev/apikey).
*/

const RUST_APP_ID = 252490;

function norm(s) {
    return String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

/* Returns "connect ip:port" or null (no key, no match, ambiguous match or request failure).
   `log` (optional) receives a short reason whenever null is returned. */
async function findConnectString(apiKey, serverName, log = () => { }) {
    if (!apiKey) { log('Steam lookup skipped: RPP_STEAM_API_KEY is not set'); return null; }
    if (!serverName) { log('Steam lookup skipped: no server name'); return null; }

    /* "\" separates filter parts in Steam's filter string, so it cannot be part of the name.
       name_match supports "*" wildcards, so wrap the name to also catch names with extra text. */
    const namePart = serverName.replace(/\\/g, '*');
    const filter = `\\appid\\${RUST_APP_ID}\\name_match\\*${namePart}*`;
    const url = 'https://api.steampowered.com/IGameServersService/GetServerList/v1/' +
        `?key=${encodeURIComponent(apiKey)}&filter=${encodeURIComponent(filter)}&limit=50`;

    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) { log(`Steam lookup failed: HTTP ${res.status} (check the API key)`); return null; }
        const servers = (await res.json())?.response?.servers ?? [];

        let match = servers.filter(s => s.name === serverName);
        if (match.length === 0) match = servers.filter(s => norm(s.name) === norm(serverName));
        if (match.length !== 1) {
            log(`Steam lookup: ${match.length} exact matches for "${serverName}" (${servers.length} partial: ` +
                `${servers.slice(0, 5).map(s => `"${s.name}"`).join(', ')})`);
            return null;
        }

        const ip = String(match[0].addr).split(':')[0];
        const port = match[0].gameport || String(match[0].addr).split(':')[1];
        if (!ip || !port) { log('Steam lookup: match has no address'); return null; }
        return `connect ${ip}:${port}`;
    }
    catch (e) {
        log(`Steam lookup error: ${e.message}`);
        return null;
    }
}

module.exports = { findConnectString };
