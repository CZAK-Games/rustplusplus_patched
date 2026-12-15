/*
    Optional proxy for the traffic to Facepunch's companion API and socket (companion-rust.facepunch.com).
    Facepunch can refuse requests from some server addresses (random 400/404/410/422 for identical requests), a
    proxy lets the bot reach it from another address, e.g. a home connection through an SSH tunnel.

    Set COMPANION_PROXY in .env (run.sh loads it), for example:
        COMPANION_PROXY=socks5h://127.0.0.1:1080     (SOCKS5, the name is resolved by the proxy)
        COMPANION_PROXY=http://127.0.0.1:3128        (HTTP proxy with CONNECT)
    Without it nothing changes and the bot connects directly.
*/

let cached = null;

/*  Returns an http(s) agent for the proxy, or undefined when COMPANION_PROXY is not set. */
function getProxyAgent() {
    const url = process.env.COMPANION_PROXY;
    if (!url) return undefined;
    if (cached && cached.url === url) return cached.agent;

    let agent;
    try {
        if (/^socks/i.test(url)) {
            const { SocksProxyAgent } = require('socks-proxy-agent');
            agent = new SocksProxyAgent(url);
        }
        else {
            const { HttpsProxyAgent } = require('https-proxy-agent');
            agent = new HttpsProxyAgent(url);
        }
    }
    catch (e) {
        throw new Error(`COMPANION_PROXY is set but the proxy could not be set up (run npm install): ${e.message}`);
    }

    cached = { url: url, agent: agent };
    return agent;
}

module.exports = { getProxyAgent };
