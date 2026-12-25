import { el, type FilePreview } from '../dialog/dialog-utils.js';
import { t } from '../lib/i18n.js';
import { TOKENS_STYLE, THEME_ATTR } from '../lib/style-tokens.js';
import { PLUGIN_NODE_ATTR } from '../../shared/constants.js';

/** Serialized by the package builder. The browser never imports desktop or filesystem adapters. */
declare const __CII_DRAFTS__: {
    links: Record<string, string>;
    text: string;
    folder: string;
    traeLimit: number;
    preview: string;
    defaultAgent: string;
};

/** Trusted adapter metadata shared with the local preview server. */
export const drafts = __CII_DRAFTS__;
/** Portable opener budget. Oversize requests go to the clipboard instead. */
const LINK_LIMIT = 7500;
/** Isolate preview controls from host page rules and unrelated dialogs. */
const PANEL_STYLE = `
dialog { max-width:min(480px,88vw); border:0; padding:20px; border-radius:16px;
  background:var(--cii-surface); color:var(--cii-text); font:14px system-ui }
pre { max-height:50vh; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere }
button { padding:8px 12px; margin-right:8px; border:0; border-radius:10px;
  background:var(--cii-surface-sunken); color:inherit; cursor:pointer }
`;

/**
 * Show the explicit preview action only. Every invocation owns its shadow root and cleanup.
 * @param text Plain prompt. Never interpret page content as markup.
 * @param theme Inspector theme. An omitted preference defaults to the light tokens.
 * @returns Nothing. Closing the panel removes it completely.
 */
function showPreview(text: string, theme: string) {
    const host = el('div');
    const root = host.attachShadow({ mode: 'open' });
    const panel = el('dialog');
    const copy = el('button', undefined, t('agent.clipboard.label'));
    const close = el('button', undefined, t('agent.file.close'));
    host.setAttribute(PLUGIN_NODE_ATTR, '');
    host.setAttribute(THEME_ATTR, theme);
    panel.append(el('strong', undefined, t('agent.file.preview')), el('pre', undefined, text), copy, close);
    root.append(el('style', undefined, TOKENS_STYLE + PANEL_STYLE), panel);
    copy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(text);
            copy.textContent = t('clipboard.copied');
        }
        catch {
            copy.textContent = t('clipboard.copyFailed');
        }
    };
    close.onclick = () => panel.close();
    panel.onclose = () => host.remove();
    document.body.append(host);
    panel.showModal();
}

/**
 * Bind only trusted desktop URL templates generated at build time.
 * @param theme Preview theme matching the inspector. Unknown values use light colors.
 * @returns Local handlers. A false opener result requests full clipboard fallback.
 */
export function fileActions(theme: string): FilePreview {
    const slots = new RegExp(`${drafts.text}|${drafts.folder}`, 'g');
    return {
        name: drafts.preview,
        draftAgents: Object.keys(drafts.links),
        show: text => showPreview(text, theme),
        openDraft(text, agent, file) {
            const template = drafts.links[agent];
            if (typeof template !== 'string' || (agent === 'trae-app' && text.length > drafts.traeLimit))
                return false;
            const folder = file.slice(0, file.lastIndexOf('/')).replace(/^([A-Za-z]:)$/, '$1/');
            const encoded = encodeURIComponent(text.trimEnd());
            const href = template.replace(slots, slot => {
                if (slot === drafts.folder)
                    return encodeURIComponent(folder || '/');
                return agent === 'devin-ide' ? encodeURIComponent(encoded) : encoded;
            });
            if (href.length > LINK_LIMIT)
                return false;
            const link = el('a');
            link.rel = 'noreferrer';
            link.href = href;
            link.click();
            return true;
        },
    };
}
