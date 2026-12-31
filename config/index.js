/*
    Copyright (C) 2022 Alexander Emanuelsson (alexemanuelol)

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>.

    https://github.com/alexemanuelol/rustplusplus

*/

module.exports = {
    general: {
        language: process.env.RPP_LANGUAGE || 'en',
        /*  Basic mode (default): only switches, alarms, storage monitors and team chat. No polling, no server info,
            map, map markers or time requests, so Facepunch does not rate limit the account. RPP_BASIC_MODE=false
            brings back the full bot. */
        basicMode: process.env.RPP_BASIC_MODE !== 'false',
        pollingIntervalMs: process.env.RPP_POLLING_INTERVAL || 10000,
        showCallStackError: process.env.RPP_LOG_CALL_STACK || false,
        reconnectIntervalMs: process.env.RPP_RECONNECT_INTERVAL ||
            (process.env.RPP_BASIC_MODE !== 'false' ? 60000 : 15000),
        giveUpAfterMs: process.env.RPP_GIVE_UP_AFTER || 15 * 60 * 1000, /* How long a server may keep accepting the connection without answering (e.g. while restarting) before the bot stops trying */
        unhealthyRestartMs: process.env.RPP_UNHEALTHY_RESTART || 10 * 60 * 1000, /* Exit (run.sh restarts the bot) when an active connection had no successful poll for this long. 0 = off */
        pollTimeoutMs: process.env.RPP_POLL_TIMEOUT || 8000, /* How long one attempt of a poll request (info, map markers, team, time) may take before it is retried */
        pollRetries: process.env.RPP_POLL_RETRIES || 3, /* Attempts per poll request before the poll counts as failed (the companion relay drops some requests) */
        maxPollFailures: process.env.RPP_MAX_POLL_FAILURES || 6, /* Failed polls in a row before the bot drops the connection and reconnects */
        connectTimeoutMs: process.env.RPP_CONNECT_TIMEOUT || 60000, /* Give up on a connection attempt that never reports connected/error/close and retry */
    },
    discord: {
        username: process.env.RPP_DISCORD_USERNAME || 'rustplusplus',
        clientId: process.env.RPP_DISCORD_CLIENT_ID || '',
        token: process.env.RPP_DISCORD_TOKEN || '',
        needAdminPrivileges: process.env.RPP_NEED_ADMIN_PRIVILEGES || true, /* If true, only admins can delete (server, switch..), manage credentials and reset a channel */
    },
    steam: {
        apiKey: process.env.RPP_STEAM_API_KEY || '',
    },
    battlemetrics: {
        token: process.env.RPP_BATTLEMETRICS_TOKEN || '',
        get enabled() {
            return process.env.RPP_BASIC_MODE === 'false' &&
                typeof this.token === 'string' && this.token.trim().length > 0;
        },
    }
};
