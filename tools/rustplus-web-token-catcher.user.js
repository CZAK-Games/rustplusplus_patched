// ==UserScript==
// @name         Rust+ web token catcher
// @namespace    https://github.com/CZAK-Games/rustplusplus_patched
// @version      1.1
// @description  Shows the Rust+ login token of the web app (app.playrust.com) so it can be pasted into /facepunchtoken. Nothing is sent anywhere.
// @match        https://app.playrust.com/*
// @run-at       document-start
// @inject-into  page
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    let shown = null;

    /* A Rust+ token is "<base64 JSON with steamId and exp>.<signature>". */
    function parse(token) {
        try {
            const part = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
            const payload = JSON.parse(atob(part));
            return payload.steamId && payload.exp ? payload : null;
        }
        catch (e) {
            return null;
        }
    }

    function check(text) {
        if (typeof text !== 'string') return;
        for (const token of text.match(/[A-Za-z0-9+/_-]{20,}={0,2}\.[A-Za-z0-9+/_=-]{10,}/g) || []) {
            const payload = parse(token);
            if (payload && payload.exp * 1000 > Date.now()) show(String(payload.steamId), token);
        }
    }

    function show(steamId, token) {
        if (token === shown) return;
        if (!document.body) return void setTimeout(show, 200, steamId, token);
        shown = token;
        let box = document.getElementById('rpp-web-catcher');
        if (!box) {
            box = document.createElement('textarea');
            box.id = 'rpp-web-catcher';
            box.readOnly = true;
            box.style.cssText = 'position:fixed;z-index:2147483647;left:5%;top:5%;width:90%;height:25%;' +
                'font:14px monospace;background:#fff;color:#000;border:4px solid #c00;padding:8px;';
            box.style.display = 'none';
            const button = document.createElement('button');
            button.style.cssText = 'position:fixed;z-index:2147483647;right:8px;bottom:8px;padding:6px 10px;' +
                'font:13px sans-serif;background:#c00;color:#fff;border:0;border-radius:4px;cursor:pointer;';
            button.textContent = 'Pokaz token';
            button.onclick = () => {
                const hidden = box.style.display === 'none';
                box.style.display = hidden ? 'block' : 'none';
                button.textContent = hidden ? 'Ukryj token' : 'Pokaz token';
                if (hidden) box.select();
            };
            document.body.appendChild(button);
            document.body.appendChild(box);
        }
        box.value = JSON.stringify({ SteamId: steamId, Token: token });
    }

    /* 1) The socket carries the token as a base64url subprotocol. */
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = new Proxy(NativeWebSocket, {
        construct(target, args) {
            for (const protocol of [].concat(args[1] || [])) {
                try {
                    check(atob(String(protocol).replace(/-/g, '+').replace(/_/g, '/')));
                }
                catch (e) { /* not base64, e.g. "rustplus.auth.v1" */ }
            }
            return Reflect.construct(target, args);
        }
    });

    /* 2) API requests carry it in the body ({"AuthToken": ".."}). */
    const nativeFetch = window.fetch;
    window.fetch = function (input, init) {
        if (init) check(init.body);
        return nativeFetch.apply(this, arguments);
    };
    const nativeSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
        check(body);
        return nativeSend.apply(this, arguments);
    };

    /* 3) A token saved by an earlier login. */
    function scan() {
        for (const storage of ['localStorage', 'sessionStorage']) {
            try {
                for (let i = 0; i < window[storage].length; i++) {
                    check(window[storage].getItem(window[storage].key(i)));
                }
            }
            catch (e) { /* storage blocked */ }
        }
        check(document.cookie);
    }
    scan();
    setInterval(scan, 2000);
})();
