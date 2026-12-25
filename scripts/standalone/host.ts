import { t } from '../../src/client/lib/i18n.js';
import { PRINT_STYLE } from '../../src/client/lib/style-tokens.js';
import { DEFAULT_DELIVERY_MESSAGE_TYPE, DELIVERY_SOURCE } from '../../src/server/agents/custom-client-config.js';
import type { demoCopy } from './copy.js';

/** Only the embedded preview can receive the runtime bootstrap. */
export const FRAME = '/preview';
/** Same-origin stream used to reload the document after a save. */
export const CHANGES = '/changes';
/** Initial destination for both standalone modes until the user selects another agent. */
export const DEFAULT_DEMO_AGENT = 'codex-app';
/** Custom destination for trying a complete send without launching an agent. */
export const PREVIEW = 'local-preview';

/**
 * Shared preview surface for both the file export and embedded host. Only the preview action uses this panel. Copy on a user gesture,
 * selecting the visible plain text for manual copying when the browser denies clipboard access.
 * @param copy Localized, trusted demo labels. All dynamic preview text is assigned separately.
 * @returns Static dialog markup with styles scoped to this panel.
 */
export function previewPanel(copy: ReturnType<typeof demoCopy>): string {
    return `<style>
dialog { box-sizing:border-box; width:min(490px,92vw); border:0; padding:26px; border-radius:18px;
  background:var(--cii-paper); color:var(--cii-print-text) }
dialog::backdrop { background:var(--cii-paper-scrim); backdrop-filter:blur(5px) }
dialog h2 { margin:0; font-size:20px }
dialog .preview-head { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap }
dialog .preview-head button { background:var(--cii-print-quiet); color:var(--cii-print-text); font-size:13px; padding:8px 14px }
dialog .preview-head button:hover { background:var(--cii-print-rule) }
dialog form button:hover { color:var(--cii-print-inverse) }
dialog [role=status] { font-size:13px; color:var(--cii-print-muted) }
dialog pre { margin:20px 0; white-space:pre-wrap; overflow-wrap:anywhere; padding:16px; font:14px/1.65 monospace;
  max-height:45vh; overflow:auto; background:var(--cii-print-quiet); border-radius:10px }
dialog .preview-note { flex:1 1 160px; line-height:1.55 }
dialog form { display:flex; align-items:center; flex-wrap:wrap; gap:12px; justify-content:space-between; color:var(--cii-print-muted); font-size:13px }
dialog button { cursor:pointer; background:var(--cii-print-text); color:var(--cii-print-inverse); font:inherit;
  border:0; padding:10px 18px; border-radius:30px; white-space:nowrap }
</style>
<dialog aria-labelledby="preview-title">
  <div class="preview-head">
    <h2 id="preview-title">${copy.preview}</h2>
    <button type="button">${t('agent.clipboard.label')}</button>
  </div>
  <div role="status"></div>
  <pre></pre>
  <form method="dialog">
    <span class="preview-note">${copy.only}</span>
    <button>${copy.again}</button>
  </form>
</dialog>
<script>
(() => {
    const panel = document.querySelector('dialog');
    const copyButton = panel.querySelector('.preview-head button');
    const status = panel.querySelector('[role=status]');
    const content = panel.querySelector('pre');
    const label = copyButton.textContent;
    panel.addEventListener('close', () => {
        copyButton.textContent = label;
        status.textContent = '';
    });
    copyButton.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(content.textContent);
            copyButton.textContent = ${JSON.stringify(t('clipboard.copied'))};
            status.textContent = '';
        } catch {
            window.getSelection()?.selectAllChildren(content);
            status.textContent = ${JSON.stringify(t('clipboard.copyFailed'))};
        }
    });
})();
</script>`;
}

/**
 * Render the same-origin host for the real postMessage adapter.
 * Boundary: only trusted localized labels are embedded. Prompt data is untrusted plain text.
 * @param copy Resolved demo labels. Missing keys would render an unlabeled action.
 * @returns Host HTML containing the preview frame and a native, dismissible prompt dialog.
 */
export function renderHost(copy: ReturnType<typeof demoCopy>): string {
    return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,">
<title>Forma · ${copy.title} — ide-byebye</title>
<style>
${PRINT_STYLE}
body { margin:0; font:15px system-ui; background:var(--cii-paper) }
iframe { width:100%; height:100dvh; display:block; border:0 }

</style></head><body>
<iframe src="${FRAME}" title="${copy.title}"></iframe>
${previewPanel(copy)}
<script>
const frame = document.querySelector('iframe');
const dialog = document.querySelector('dialog');
window.addEventListener('message', ({origin, source, data}) => {
    if (origin !== location.origin || source !== frame.contentWindow ||
        data?.source !== '${DELIVERY_SOURCE}' || data.type !== '${DEFAULT_DELIVERY_MESSAGE_TYPE}' ||
        data.agent !== '${PREVIEW}' || typeof data.prompt !== 'string') return;
    dialog.querySelector('pre').textContent = data.prompt;
    dialog.showModal();
});
new EventSource('${CHANGES}').onmessage = () => location.reload();
</script></body></html>`;
}
