/*  A websocket ping is answered by the socket itself and is not a Rust+ request, so it costs nothing against the
    rate limit. It only drops the connection when pongs were seen before and then stopped. */
const PING_INTERVAL_MS = 60 * 1000;

/* In-game commands that need server info, map, markers, time, positions or polled team state */
const UNAVAILABLE_COMMANDS = [
    'Afk', 'Alive', 'Cargo', 'Chinook', 'Connection', 'Connections', 'Death', 'Deaths', 'Events', 'Heli', 'Large',
    'Marker', 'Markers', 'Market', 'Offline', 'Online', 'Player', 'Players', 'Pop', 'Prox', 'Small', 'Team', 'Time',
    'Wipe', 'TravelingVendor', 'DeepSea'
];

module.exports = {
    UNAVAILABLE_COMMANDS: UNAVAILABLE_COMMANDS,

    isUnavailableCommand: function (client, guildId, prefix, commandLowerCase) {
        const word = commandLowerCase.split(' ')[0];
        return UNAVAILABLE_COMMANDS.some(name => ['en', guildId].some(
            language => word === `${prefix}${client.intlGet(language, `commandSyntax${name}`)}`.toLowerCase()));
    },

    startKeepAlive: function (rustplus, client) {
        const socket = rustplus.websocket;
        if (!socket || typeof socket.ping !== 'function') return null;

        let pongSeen = false;
        let waiting = false;
        socket.on('pong', () => { pongSeen = true; waiting = false; });

        return setInterval(() => {
            if (socket.readyState !== 1) return;
            if (pongSeen && waiting) {
                rustplus.log(client.intlGet(null, 'errorCap'), 'Connection stopped answering, reconnecting.', 'error');
                socket.terminate();
                return;
            }
            waiting = true;
            socket.ping();
        }, PING_INTERVAL_MS);
    },
};
