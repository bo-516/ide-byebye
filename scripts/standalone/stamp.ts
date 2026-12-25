import { parse, type DefaultTreeAdapterMap } from 'parse5';
import { INSP_PATH_ATTR } from '../../src/shared/constants.js';
import { applyInsertions, formatInspValue, isEscapedTag, isStampIgnored, type Insertion } from '../../src/shared/stamp-edits.js';

/** Source owned by this demo. Never derive a file path from the request URL. */
export const ENTRY = 'index.html';

/**
 * Stamp authored body elements before Vue compiles its in-DOM template.
 * Boundary: only insert into the response. Skip generated wrappers, script text, foreign
 * content and existing bindings. Template fragments have their own child list in parse5.
 * @param html Unmodified file contents. Rewriting before this pass would shift positions.
 * @param lineOffset Number of lines before the raw body fragment. Omit for complete documents.
 * @returns Original document with inspectable opening tags annotated in source coordinates.
 */
export function stampDocument(html: string, lineOffset = 0): string {
    if (isStampIgnored(html, 'html'))
        return html;
    const edits: Insertion[] = [];
    const document = parse(html, { sourceCodeLocationInfo: true });
    const bindings = new Set([INSP_PATH_ATTR, `:${INSP_PATH_ATTR}`, `v-bind:${INSP_PATH_ATTR}`]);
    /**
     * Visit each authored start tag once, including templates under the body.
     * @param node Parsed node. Non-elements cannot represent a pick.
     * @param inBody True below the document body. Head metadata stays unchanged.
     * @returns Nothing. Collects edits against the original buffer.
     */
    function visit(node: DefaultTreeAdapterMap['node'], inBody: boolean): void {
        if (!('tagName' in node))
            return;
        const tag = node.tagName;
        const start = node.sourceCodeLocation?.startTag;
        if (tag === 'svg' || tag === 'math')
            return;
        if (inBody && start && !isEscapedTag(tag) && !node.attrs.some(attr => bindings.has(attr.name))) {
            const value = formatInspValue(ENTRY, start.startLine + lineOffset, start.startCol, tag);
            edits.push({ at: start.startOffset + tag.length + 1, text: ` ${INSP_PATH_ATTR}="${value}"` });
        }
        const children = 'content' in node ? node.content.childNodes : node.childNodes;
        for (const child of children)
            visit(child, inBody || tag === 'body');
    }
    for (const child of document.childNodes)
        visit(child, false);
    return applyInsertions(html, edits);
}
