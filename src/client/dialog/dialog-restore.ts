import { INSP_ITEM_ATTR, INSP_ORIGIN_ATTR, INSP_PATH_ATTR } from '../../shared/constants.js';
import { instanceKey } from '../../shared/reference-text.js';
import { parseInspPathLite } from '../inspect/insp-path-lite.js';
import type { ElementSelection, PinnedDraft } from './dialog-types.js';
import { fileReference } from '../lib/file-api.js';

/**
 * Match a unique source and the nearest public instance, even after list reordering.
 * Boundary: no fallback to the first sibling when the requested key is absent or ambiguous.
 * File templates can also move between lines, so use the authored slot within the same document.
 * @param root Current document. Detached or unmounted elements cannot be matched.
 * @param path Original clicked location. Omission leaves the draft text-only.
 * @param selection Saved selection. Unkeyed drafts require a single matching node.
 * @param local Allow matching an authored slot only for a standalone file.
 * @returns The unique live target or null.
 */
export function restoredTarget(root: ParentNode, path: string | null | undefined, selection: ElementSelection | null, local: boolean): Element | null {
    if (typeof path !== 'string' || !path)
        return null;
    const key = instanceKey(selection?.item);
    const origin = local && typeof selection?.origin === 'string' ? selection.origin : '';
    if (selection?.item != null && !key)
        return null;
    const attr = origin ? INSP_ORIGIN_ATTR : INSP_PATH_ATTR;
    const candidates = root.querySelectorAll(`[${attr}="${CSS.escape(origin || path)}"]`);
    const matches = Array.from(candidates).filter(node => {
        if (key && node.closest(`[${INSP_ITEM_ATTR}]`)?.getAttribute(INSP_ITEM_ATTR) !== key)
            return false;
        if (!origin)
            return true;
        const current = parseInspPathLite(node.getAttribute(INSP_PATH_ATTR));
        return current.file === parseInspPathLite(path).file;
    });
    return matches.length === 1 ? matches[0] : null;
}

/**
 * Refresh pinned file references after line edits without touching the saved prose.
 * Boundary: only rebind the original file and instance. Missing references stay text-only.
 * @param draft Parsed tab-local draft. Only reference tokens are eligible.
 * @param root Current document with newly computed template coordinates.
 * @param primary Live element or null when the selection disappeared.
 * @returns Nothing. Updates only this in-memory copy before the editor imports it.
 */
export function refreshFileDraft(draft: PinnedDraft, root: ParentNode, primary: Element | null): void {
    const current = primary?.getAttribute(INSP_PATH_ATTR);
    if (current && draft.selection)
        draft.selection.inspPath = current;
    const content = draft.content;
    if (!Array.isArray(content))
        return;
    const tokens: readonly unknown[] = content;
    for (const token of tokens) {
        if (!token || typeof token !== 'object' || !('t' in token) || token.t !== 'ref' || !('label' in token)
            || !('selection' in token) || !token.selection || typeof token.selection !== 'object'
            || !('inspPath' in token.selection) || typeof token.selection.inspPath !== 'string')
            continue;
        const selection = { ...token.selection, inspPath: token.selection.inspPath };
        const target = restoredTarget(root, selection.inspPath, selection, true);
        const path = target?.getAttribute(INSP_PATH_ATTR);
        if (!path)
            continue;
        const next = { ...selection, inspPath: path };
        const reference = fileReference(next, parseInspPathLite(selection.inspPath).file);
        if (reference) {
            token.selection = next;
            token.label = reference.plain;
        }
    }
}
