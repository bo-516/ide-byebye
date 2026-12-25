import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { version } from 'vue';
import { setLocale } from '../../src/client/lib/i18n.js';
import { PRINT_STYLE } from '../../src/client/lib/style-tokens.js';
import { STANDALONE_FILE } from './build.js';
import { demoCopy } from './copy.js';
import { cdnGallery, vueSources } from './vue-cdn.js';
import { ENTRY } from './stamp.js';

/** Source and generated demo live separately so a rebuild never modifies the template. */
const root = new URL('../../demo/standalone/', import.meta.url);
/** Default single HTML file. Only the Vue runtime is loaded from a CDN. */
const output = new URL('dist/Forma.html', root);
/** Separate self-contained copy for recipients without connectivity. */
const offlineOutput = new URL('dist/Forma.offline.html', root);
/** Replace the local Vue request with the classic inspector before parsing the body. */
const VUE_TAG = '<script src="/vue.global.js"></script>';
/** Keep the body markup as source text until the inline mount marker runs. */
const BODY = '<body>';
/** The application is the last script, below every selectable element. */
const SCRIPT_START = '<script>';
/** Closing marker for the trusted application script, which must remain the last one. */
const SCRIPT_END = '</script>';

/**
 * Export both Vue variants with the same initial agent and light theme as the local preview.
 * Boundary: keep one editable HTML fragment. The inline marker locates it anew on every load.
 * The browser binds its own location on each open. Include direct app draft actions and opt-in preview, never a dev token.
 * @param template Original, unmodified demo. A missing entry marker fails the export.
 * @param vue Local standalone Vue distribution. Must include the template compiler.
 * @param client Classic standalone distribution. The server-injected client cannot mount the template.
 * @returns Both HTML variants with matching template lines and identical inspector features.
 */
function portableDocuments(template: string, vue: string, client: string) {
    const html = template.replace(VUE_TAG, () => `<script data-locale="zh">${client}</script>`);
    const at = html.lastIndexOf(SCRIPT_START);
    const end = html.lastIndexOf(SCRIPT_END);
    const body = html.indexOf(BODY, html.indexOf('</head>')) + BODY.length;
    if (body < BODY.length || at < body || end <= at || !template.includes(VUE_TAG)
        || /<\/script\b/i.test(client) || /<\/script\b/i.test(vue) || /<\/script\b/i.test(html.slice(body, at)))
        throw new Error('Invalid standalone HTML or browser distribution');
    const copy = demoCopy('{key}');
    const prefix = html.slice(0, body) + '<script type="text/html" data-insp-template>'
        + html.slice(body, at) + `</script><script>IdeByebye.mount()
window.gallery = ${JSON.stringify(copy)};
window.gallery.hint = window.gallery.fileHint.replace('{key}', /mac/i.test(navigator.platform) ? '⌘' : 'Ctrl');
</script>
<style>${PRINT_STYLE}</style>
`;
    const app = html.slice(at + SCRIPT_START.length, end);
    const suffix = html.slice(end + SCRIPT_END.length);
    return {
        online: prefix + cdnGallery(vueSources(version, vue), app, copy) + suffix,
        offline: prefix + `<script>${vue}</script>\n` + html.slice(at),
    };
}

setLocale('zh');
/** Local inputs only. Neither reading nor opening the generated file starts an inspector service. */
const [template, vue, client] = await Promise.all([
    readFile(new URL(ENTRY, root), 'utf8'),
    readFile(new URL(import.meta.resolve('vue/dist/vue.global.prod.js')), 'utf8'),
    readFile(new URL('../../dist/' + STANDALONE_FILE, import.meta.url), 'utf8'),
]);
await mkdir(new URL('.', output), { recursive: true });
/** Generate both files from the same dependency and source snapshot. */
const pages = portableDocuments(template, vue, client);
await Promise.all([writeFile(output, pages.online), writeFile(offlineOutput, pages.offline)]);
console.log(fileURLToPath(output), fileURLToPath(offlineOutput));
