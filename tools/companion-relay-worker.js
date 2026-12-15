/*
    Cloudflare Worker that relays the bot's traffic to Facepunch's companion API and socket, so Facepunch sees the
    request coming from Cloudflare instead of from the VPS (its address is refused with random 400/404/410/422).

    Deploy: Cloudflare dashboard -> Workers & Pages -> Create -> Worker -> paste this -> Deploy.
    Then set in the bot's .env (replace XXX with the worker address, without https://):
        COMPANION_SOCKET_HOST=wss://XXX.workers.dev
        COMPANION_API_HOST=XXX.workers.dev
    and remove COMPANION_PROXY.

    Only the paths the bot uses are relayed. The login token travels inside the request itself (body or socket
    subprotocol), the worker does not store anything.
*/

const TARGET_HOST = 'companion-rust.facepunch.com';
const ALLOWED = /^\/(api\/(syncData|history\/read|push\/register)|socket\/[0-9a-fA-F-]{36})\/?$/;

export default {
    async fetch(request) {
        const url = new URL(request.url);
        if (!ALLOWED.test(url.pathname)) return new Response('not found', { status: 404 });

        url.protocol = 'https:';
        url.hostname = TARGET_HOST;
        url.port = '';

        /* Same method, body, headers and (for the socket) the Upgrade header, the 101 answer passes straight back. */
        const upstream = new Request(url.toString(), request);
        upstream.headers.set('Origin', 'https://app.playrust.com');
        return fetch(upstream);
    }
};
