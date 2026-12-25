import { INSP_PATH_ATTR } from '../../shared/constants.js';
import { readInlineReferenceRanges, renderInlineReferences } from '../../shared/inline-reference-range.js';
import { formatInspValue, instanceReference, instanceSelector, markdownFileLink, sourceRangeText } from '../../shared/reference-text.js';
import { AGENT_ACTIONS, type FilePreview } from '../dialog/dialog-agents.js';
import type { InspectorApi } from '../dialog/dialog-types.js';
import { parseInspPathLite } from '../inspect/insp-path-lite.js';
import { t } from './i18n.js';

/**
 * Convert the open document URL to an absolute display path. Never read a local file.
 * Boundary: resolve only file URLs, ignoring any query and hash. Keep forward slashes
 * for Windows drive paths and network shares, as in the inspector's source stamps.
 * @param href Browser location. Invalid URLs and unsafe line breaks give no reference.
 * @returns Decoded absolute file name or an empty string.
 */
export function documentFilePath(href: string): string {
    try {
        const url = new URL(href);
        const path = decodeURIComponent(url.pathname);
        if (url.protocol !== 'file:' || !path.startsWith('/') || /[\r\n\0]/.test(path))
            return '';
        if (url.hostname)
            return `//${url.hostname}${path}`;
        return path.replace(/^\/([A-Za-z]:\/)/, '$1');
    }
    catch {
        return '';
    }
}

/**
 * Bind exported locations to this copy of the document before the template is mounted.
 * Boundary: preserve the source coordinates only. Never accept an alternate filename from a stamp.
 * @param root Document with original stamps. A late call would miss inactive Vue branches.
 * @param file Decoded absolute file path. An empty value leaves the template untouched.
 * @returns Nothing. Mutates the in-memory DOM only.
 */
export function bindFileLocations(root: ParentNode, file: string): void {
    if (!file)
        return;
    // Template fragments are separate trees until Vue activates them.
    for (const template of root.querySelectorAll('template'))
        bindFileLocations(template.content, file);
    for (const node of root.querySelectorAll(`[${INSP_PATH_ATTR}]`)) {
        const raw = node.getAttribute(INSP_PATH_ATTR);
        const point = parseInspPathLite(raw);
        if (!point.line || !point.column)
            continue;
        const value = /[?\\]|:\d+:\d+:/.test(file)
            ? `${encodeURIComponent(file)}?line=${point.line}&column=${point.column}`
            : formatInspValue(file, point.line, point.column, node.localName);
        node.setAttribute(INSP_PATH_ATTR, value);
    }
}

/** Allow only structural references emitted by the standalone mapper, never arbitrary page text. */
const STRUCTURAL_PATH = /^body(?:>[a-z][a-z0-9-]*:nth-child\([1-9]\d*\))+$/;

/**
 * Resolve a single editor selection against the open document.
 * @param selection Primary pick or inline chip. A missing point or an unrelated file cannot be resolved.
 * @param file Current document path. Never inferred from the selection.
 * @returns A line or structural path and optional list key. Unrelated files yield null.
 */
export function fileReference(selection: unknown, file: string) {
    if (!file || !selection || typeof selection !== 'object' || !('inspPath' in selection) || typeof selection.inspPath !== 'string')
        return null;
    const { inspPath } = selection;
    const { line, file: name } = parseInspPathLite(inspPath);
    const query = inspPath.indexOf('?');
    const element = query < 0 ? '' : new URLSearchParams(inspPath.slice(query + 1)).get('element') ?? '';
    if (name !== file || !(line && Number.isSafeInteger(line) && line > 0 || line === undefined && STRUCTURAL_PATH.test(element)))
        return null;
    const item = 'item' in selection ? selection.item : null;
    return {
        item,
        plain: line ? sourceRangeText(file, line) : `@${file} ${element}`,
        markdown: line ? markdownFileLink(file, { startLine: line }) : `${markdownFileLink(file)} ${element}`,
    };
}

/**
 * Resolve all real editor chips before deduplication, keeping individual Vue keys attached.
 * Boundary: legacy plain prompts already include unkeyed labels. Never rewrite arbitrary prose.
 * @param payload Editor selections and offsets. Bad offsets leave resolved links in the header.
 * @param file Absolute path of this page. Foreign references fail closed.
 * @param primary Validated pick whose selector stays separate from supplementary mentions.
 * @param text Untrimmed intent. Trimming before replacement would invalidate offsets.
 * @param images Suggested downloads, never raw image bytes.
 * @param markdown Use Codex Markdown links even for clipboard fallback.
 * @returns Header references and rendered intent or null for a foreign reference.
 */
function fileParts(payload: object, file: string, primary: NonNullable<ReturnType<typeof fileReference>>, text: string, images: string[], markdown: boolean) {
    const selections: unknown[] = 'references' in payload && Array.isArray(payload.references) ? payload.references : [];
    const offsets = 'inlineReferenceRanges' in payload ? payload.inlineReferenceRanges : undefined;
    const ranges = readInlineReferenceRanges(offsets, text, selections.length) ?? [];
    const selector = instanceSelector(primary.item);
    const refs = [markdown ? primary.markdown : primary.plain];
    const mentions = ranges.map(([start, end], index) => ({ start, end, index: index + 1 }));
    for (const [index, selection] of selections.entries()) {
        const hit = fileReference(selection, file);
        if (!hit)
            return null;
        const range = ranges[index];
        const label = range && !instanceSelector(hit.item) ? text.slice(...range) : hit.plain;
        refs.push(instanceReference(markdown ? hit.markdown : label, hit.item));
    }
    if (!markdown && selector)
        refs.push(selector);
    for (const image of images)
        refs.push(markdown ? markdownFileLink(image) : '@' + image);
    if (markdown && selector)
        refs.push(selector);
    return renderInlineReferences(text, refs, mentions);
}

/**
 * File adapter for source lines, keyed references and plain DOM targets. It receives suggested screenshot paths, never image bytes.
 * Boundary: menu selection alone does nothing. A send requests one native draft, opens explicit
 * preview, or returns a clipboard result. The browser cannot report whether a handler is installed.
 * Only a Codex send uses Markdown, including its clipboard fallback. Editor labels stay plain.
 * @param file Current absolute path. An empty path disables all actions.
 * @param local File host actions. Only known, enabled draft targets can invoke the native opener.
 * @param enabledAgents Exported action names. Omission keeps only preview and clipboard.
 * @returns Local resolution and dispatch without a session service or network transport.
 */
export function createFileApi(file: string, local: FilePreview, enabledAgents: readonly string[] = []): InspectorApi {
    const targets = AGENT_ACTIONS.filter(action => enabledAgents.includes(action.name)).map(action => action.name);
    const actions = new Set([local.name, 'clipboard', ...targets]);
    return {
        async agents() {
            // Availability of an installed app is unknown. Only the two local actions are guaranteed.
            return { agents: [local.name, 'clipboard'].map(name => ({ name, available: true })) };
        },
        async resolve(payload) {
            const hit = fileReference('selection' in payload ? payload.selection : null, file);
            return hit ? { ok: true, reference: hit.plain } : { ok: false, error: t('resolve.failed') };
        },
        async send(payload) {
            const hit = fileReference('selection' in payload ? payload.selection : null, file);
            const agent = 'agent' in payload ? payload.agent : null;
            if (!hit || typeof agent !== 'string' || !actions.has(agent))
                return { ok: false, error: t('resolve.failed') };
            const text = 'intent' in payload && typeof payload.intent === 'string' ? payload.intent : '';
            const paths: unknown[] = 'screenshotPaths' in payload && Array.isArray(payload.screenshotPaths) ? payload.screenshotPaths : [];
            const images = paths.filter((path): path is string => typeof path === 'string' && !/[\r\n]/.test(path));
            const parts = fileParts(payload, file, hit, text, images, agent === 'codex-app');
            if (!parts)
                return { ok: false, error: t('resolve.failed') };
            const output = [...parts.refs, '', parts.intent].join('\n').trim() + '\n';
            if (agent === local.name) {
                local.show(output);
                return { ok: true, agent, output };
            }
            if (agent !== 'clipboard' && local.draftAgents.includes(agent) && local.openDraft(output, agent, file))
                return { ok: true, agent };
            return { ok: true, agent: 'clipboard', output };
        },
    };
}
