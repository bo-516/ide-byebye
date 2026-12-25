import { watchFile } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { setLocale } from '../../src/client/lib/i18n.js';
import { PRINT_STYLE } from '../../src/client/lib/style-tokens.js';
import { createInspectorRuntime } from '../../src/server/plugin-runtime.js';
import { injectHtmlSnippet } from '../../src/server/html-injection.js';
import { isSameOriginPageRequest } from '../../src/server/security.js';
import { DEFAULT_THEME } from '../../src/shared/theme.js';
import { demoCopy } from './copy.js';
import { renderHost, CHANGES, DEFAULT_DEMO_AGENT, FRAME, PREVIEW } from './host.js';
import { ENTRY, stampDocument } from './stamp.js';

/** Only serve this trusted fixture. No directory listing or generic file handler. */
const root = new URL('../../demo/standalone/', import.meta.url);
/** Same fixed file for stamping, source resolution and reloads. */
const entry = new URL(ENTRY, root);
/** Fixed preview shell route. */
const HOME = '/';
/** Vue global build served locally to avoid loading third-party scripts into a token-bearing page. */
const VUE = '/vue.global.js';
/** Polling tolerates atomic saves and editor renames. */
const SAVE_INTERVAL_MS = 350;
/** Loopback only. The OS assigns a free port for each demo. */
const HOST = '127.0.0.1';
/** Open reload streams. Each is removed on disconnect. */
const listeners = new Set<ServerResponse>();
/** Identical locale for the frame and the inspector. */
const locale = 'zh';
setLocale(locale);
/** Shortcut shown to the local developer. */
const copy = demoCopy(process.platform === 'darwin' ? '⌘' : 'Ctrl');
/** Local copy of the browser-ready distribution, loaded once without a page bundler. */
const vue = await readFile(new URL(import.meta.resolve('vue/dist/vue.global.js')));
/** Preview server. Only same-origin subrequests can obtain the token-bearing page. */
const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
    if (req.method !== 'GET' || req.headers.host !== address.host) {
        res.writeHead(403).end();
        return;
    }
    if (req.url === HOME) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(renderHost(copy));
        return;
    }
    if (!isSameOriginPageRequest(req)) {
        res.writeHead(403).end();
        return;
    }
    if (req.url === CHANGES) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(': ready\n\n');
        listeners.add(res);
        res.on('close', () => listeners.delete(res));
        return;
    }
    if (req.url === VUE) {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(vue);
        return;
    }
    if (req.url !== FRAME) {
        res.writeHead(404).end();
        return;
    }
    try {
        const html = stampDocument(await readFile(entry, 'utf8'));
        const setup = `<style>${PRINT_STYLE}</style><script>window.gallery=${JSON.stringify(copy)}</script>`;
        const snippet = setup + await runtime.injectionHtml();
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(injectHtmlSnippet(html, snippet));
    }
    catch (error) {
        console.error(error);
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(copy.failure);
    }
});
await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, HOST, resolve));
/** Bound port used for both Host validation and the postMessage destination. */
const bound = server.address();
if (!bound || typeof bound === 'string')
    throw new Error(copy.failure);
/** Preview origin, separate from the token-guarded inspector API. */
const address = new URL(`http://${HOST}:${bound.port}`);
/** Share the file export's default destination and theme. Local preview requires explicit selection. */
const runtime = createInspectorRuntime({
    locale, theme: DEFAULT_THEME, pickButton: true, defaultAgent: DEFAULT_DEMO_AGENT, pathStyle: 'absolute',
    pinnedAgents: [PREVIEW, 'codex-app', 'claude-app'],
    agents: { custom: [{ name: PREVIEW, label: copy.preview, targetOrigin: address.origin }] },
});
runtime.initPaths(fileURLToPath(root));
await runtime.ensureServer();
watchFile(entry, { interval: SAVE_INTERVAL_MS }, current => {
    if (current.size > 0)
        for (const res of listeners)
            res.write('data: reload\n\n');
});
console.log(`${copy.ready}  ${address.href}`);
