/*
    Writes every request Facepunch refused, with ALL response headers and the whole body, to
    logs/facepunch_rejections.log. Meant to catch details such as Retry-After or a "blocked until" date, which the
    short error messages cut off. Only the response is written, never the request (it carries the login token).
*/

const Fs = require('fs');
const Path = require('path');

const LOG_FILE = Path.join(__dirname, '..', '..', 'logs', 'facepunch_rejections.log');
const MAX_BODY = 20000;

function logRejection(source, status, headers, body) {
    try {
        const safeHeaders = { ...(headers ?? {}) };
        delete safeHeaders['set-cookie'];
        let text = body ?? '';
        if (typeof text !== 'string') text = JSON.stringify(text);

        const entry = `${new Date().toISOString()} ${source} HTTP ${status}\n` +
            `headers: ${JSON.stringify(safeHeaders)}\n` +
            `body: ${text.slice(0, MAX_BODY) || '(empty)'}\n\n`;

        console.log(`[FACEPUNCH REJECTED] ${entry}`);
        Fs.mkdirSync(Path.dirname(LOG_FILE), { recursive: true });
        Fs.appendFileSync(LOG_FILE, entry);
    }
    catch (e) {
        /* Logging must never break the request handling. */
        console.log(`rejectionLog: ${e.message}`);
    }
}

module.exports = { logRejection };
