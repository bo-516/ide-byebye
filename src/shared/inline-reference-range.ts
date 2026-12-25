/** Half-open UTF-16 offsets into the submitted intent, in the same order as its supplementary selections. */
export type InlineReferenceRange = readonly [start: number, end: number];

/**
 * Validate the page's optional ordered chip offsets before they travel to the renderer.
 * Boundary: older clients omit the field. Invalid, overlapping or out-of-bounds ranges leave every reference
 * in the header and preserve the submitted text. Positions can only select text and never determine a file path.
 * @param input Raw page field, or undefined for a legacy request.
 * @param intent Text containing the ranges, measured in UTF-16 code units.
 * @param count Number of independently resolved supplementary selections.
 * @returns Validated ranges, an empty array for malformed metadata, or undefined for an older client.
 */
export function readInlineReferenceRanges(input: unknown, intent: unknown, count: number): InlineReferenceRange[] | undefined {
    if (input === undefined)
        return undefined;
    if (!Array.isArray(input) || input.length !== count || typeof intent !== 'string')
        return [];
    const ranges: InlineReferenceRange[] = [];
    let previousEnd = 0;
    for (const raw of input) {
        if (!Array.isArray(raw) || raw.length !== 2)
            return [];
        const [start, end]: unknown[] = raw;
        if (typeof start !== 'number' || typeof end !== 'number' || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)
            || start < previousEnd || end <= start || end > intent.length)
            return [];
        ranges.push([start, end]);
        previousEnd = end;
    }
    return ranges;
}

/** A chip's half-open UTF-16 offsets and the index of its independently rendered destination. */
export type Mention = { start: number; end: number; index: number };

/**
 * Replace only editor chips with their resolved destination labels and deduplicate the header.
 * Boundary: offsets always apply to the untrimmed original text. No path comes from user prose.
 * @param text Original intent. Trimming first would shift the chip offsets.
 * @param refs Resolved header entries in selection order, followed by any attachments or selector.
 * @param mentions Ordered, validated offsets and indexes into refs. Missing mentions leave prose intact.
 * @param intentEnd Optional UTF-16 limit for a short pointer. A partial chip stays in the header.
 * @returns Distinct references remaining in the header and the rendered intent.
 */
export function renderInlineReferences(text: string, refs: readonly string[], mentions: readonly Mention[], intentEnd?: number) {
    const inlineRefs = new Set<string>();
    let end = intentEnd ?? text.length;
    let offset = 0;
    let intent = '';
    for (const mention of mentions) {
        const target = refs[mention.index];
        if (!target || mention.start < offset || mention.end > text.length)
            continue;
        if (mention.end > end) {
            end = Math.min(end, mention.start);
            break;
        }
        intent += text.slice(offset, mention.start) + target;
        inlineRefs.add(target);
        offset = mention.end;
    }
    intent = (intent + text.slice(offset, end)).trim();
    if (intent && end < text.length)
        intent += '…';
    return { refs: [...new Set(refs)].filter((ref) => !inlineRefs.has(ref)), intent };
}
