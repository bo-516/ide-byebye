import type { InlineReferenceRange } from '../../shared/inline-reference-range.js';

/**
 * Editor content serialization for the intent dialog.
 *
 * Purpose: an ordered token walk shared by the editor's `serialize()` (flatten to prompt text),
 * `exportContent()` (ordered token list for cold restore), and `importContent()`'s counterpart.
 *
 * Boundary: reads DOM nodes and the editor's `selections` map; mutates only the `tokens`
 * out-params. An orphaned chip that lost its selection contributes nothing.
 */

/**
 * Selection stored beside a mention. The editor reads the path and optional instance key. Its index signature matches the dialog's
 * `ElementSelection` so a picked element can be stored and handed back without a cast.
 */
export interface EditorSelection {
    inspPath?: string;
    [key: string]: unknown;
}

/** One ordered piece of editor content. `text` keeps raw characters; `ref` keeps the chip and its selection. */
export type EditorToken = { t: 'text'; v: string } | { t: 'ref'; label: string; selection: EditorSelection };

/**
 * Normalize the prose between neighboring chips, preserving the editor's whitespace rules.
 * Boundary: adjacent chip edges stand in for non-whitespace text while trimming lines. Their spaces survive only
 * when the chip and its neighbor are on the same line. The chip labels themselves stay byte-for-byte intact.
 * @param text Raw text-node and line-break content between two chips or an editor boundary.
 * @param afterChip Whether the preceding chip supplies a left edge.
 * @param beforeChip Whether the next chip supplies a right edge.
 * @returns Normalized prose, including any spaces needed around adjacent chips.
 */
function editorProse(text: string, afterChip: boolean, beforeChip: boolean) {
    const bounded = (afterChip ? '@ ' : '') + text + (beforeChip ? ' @' : '');
    const normalized = bounded
        .replace(/[ \t]+/g, ' ')
        .split('\n')
        .map((line) => line.trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return normalized.slice(afterChip ? 1 : 0, beforeChip ? -1 : undefined);
}

/**
 * Flatten editor tokens while retaining the exact text occupied by each picked file.
 * Boundary: offsets count UTF-16 code units, matching server-side string slicing even after emoji. Typed text that
 * looks like a reference has no range. The primary selection is outside this editor.
 * @param tokens Ordered text and supplementary chips from the live editor or a restored draft.
 * @returns The normalized intent, ordered selections and matching half-open ranges for rendering at delivery time.
 */
export function serializeEditorTokens(tokens: readonly EditorToken[]) {
    const references: EditorSelection[] = [];
    const inlineReferenceRanges: InlineReferenceRange[] = [];
    let intent = '';
    let prose = '';
    for (const token of tokens) {
        if (token.t === 'text') {
            prose += token.v;
            continue;
        }
        intent += editorProse(prose, references.length > 0, true);
        inlineReferenceRanges.push([intent.length, intent.length + token.label.length]);
        references.push(token.selection);
        intent += token.label;
        prose = '';
    }
    intent += editorProse(prose, references.length > 0, false);
    return { intent, references, inlineReferenceRanges };
}

/**
 * appendEditorTokens(node, tokens, selections): recursively append one DOM node's ordered content tokens.
 * Boundary: text nodes and <br>/block boundaries become `text` tokens; a mention chip with a live
 * selection becomes a `ref` token; orphaned chips are skipped.
 *
 * @param {Node} node DOM node inside the contenteditable.
 * @param {EditorToken[]} tokens Token list appended in order. Mutated; not copied.
 * @param {Map<string, EditorSelection>} selections refId → selection map owned by the editor.
 * @returns {void}
 */
export function appendEditorTokens(node: Node, tokens: EditorToken[], selections: Map<string, EditorSelection>): void {
    if (node.nodeType === Node.TEXT_NODE) {
        const text = (node as Text).data;
        if (text)
            tokens.push({ t: 'text', v: text });
        return;
    }
    if (!(node instanceof HTMLElement))
        return;
    if (node.tagName === 'BR') {
        tokens.push({ t: 'text', v: '\n' });
        return;
    }
    if (node.classList.contains('cii-mention')) {
        const refId = node.dataset.refId;
        const selection = refId ? selections.get(refId) : null;
        if (selection)
            tokens.push({ t: 'ref', label: node.dataset.label || '', selection });
        return;
    }
    for (const child of node.childNodes)
        appendEditorTokens(child, tokens, selections);
    if (/^(DIV|P)$/.test(node.tagName))
        tokens.push({ t: 'text', v: '\n' });
}
