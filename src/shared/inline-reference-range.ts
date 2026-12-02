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
