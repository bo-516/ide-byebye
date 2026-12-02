import { buildPromptReferenceLines, type PromptRequest } from './prompt-references.js';

/** Plain path settings plus an optional half-open UTF-16 intent boundary for a size-limited file pointer. */
type PromptPartOptions = NonNullable<Parameters<typeof buildPromptReferenceLines>[1]> & { intentEnd?: number };

/** A chip's half-open UTF-16 offsets and the index of its independently rendered destination. */
type Mention = { start: number; end: number; index: number };

/** All spellings of the same rendered reference share one allowance for matching the submitted selections. */
type LegacyTarget = { index: number; count: number; matches: Mention[] };

/** A plain source label ends in a line or range. Following digits can extend either form. */
const SOURCE_RANGE_SUFFIX = / #\d+(?:-\d+)?$/;

/** A plain attachment may end at a prose delimiter. A suffix such as `.bak` is part of a longer filename. */
const ARTIFACT_BOUNDARY = /^(?:$|\s|[.,!?;:，。！？；：、)\]}"'`”’](?:\s|$))/u;

/**
 * Recover complete labels in an older editor's flattened text, using the original workspace for plain labels.
 * Boundary: relative, absolute and Markdown spellings share a count. One extra match stops the search and
 * leaves that reference in the header. Storage stays proportional to submitted references regardless of intent length.
 * @param request Resolved sources. An absent inspectorRoot means the editor used projectRoot.
 * @param text Original intent containing legacy chip labels.
 * @param refs Rendered destinations, including one entry per submitted selection or attachment.
 * @param markdown Whether the destination also accepts already formatted Markdown links.
 * @returns Unambiguous occurrences sorted left-to-right, with longer matches first on ties.
 */
function legacyRequestMentions(request: PromptRequest, text: string, refs: string[], markdown: boolean): Mention[] {
    if (!text.includes('@') && !(markdown && text.includes('[')))
        return [];
    const original = { ...request, projectRoot: request.inspectorRoot ?? request.projectRoot };
    const relative = buildPromptReferenceLines(original, { pathStyle: 'relative', artifactPathStyle: 'relative' });
    const absolute = buildPromptReferenceLines(original, { pathStyle: 'absolute', artifactPathStyle: 'absolute' });
    const variants = markdown ? [relative, absolute, refs] : [relative, absolute];
    const targets = new Map<string, LegacyTarget>();
    const labels = new Map<string, LegacyTarget | null>();
    // The primary lives outside the editor. Recognize its label for older clients, but only supplementary
    // picks can account for multiple inline occurrences of the same destination.
    const repeatedPrimary = request.selection && request.source && refs.includes(refs[0], 1);
    for (const [index, ref] of refs.entries()) {
        const target = targets.get(ref) ?? { index, count: 0, matches: [] };
        if (index !== 0 || !repeatedPrimary)
            target.count++;
        targets.set(ref, target);
        for (const variant of variants) {
            const label = variant[index];
            if (!label)
                continue;
            const owner = labels.get(label);
            labels.set(label, owner === undefined || owner === target ? target : null);
        }
    }
    for (const [label, target] of labels) {
        if (!target || target.matches.length > target.count)
            continue;
        const source = SOURCE_RANGE_SUFFIX.test(label);
        const artifact = label.startsWith('@') && !source;
        for (let start = text.indexOf(label); start >= 0; start = text.indexOf(label, start + label.length)) {
            const end = start + label.length;
            const suffix = text.slice(end, end + 2);
            if ((source && /^-?\d/.test(suffix)) || (artifact && !ARTIFACT_BOUNDARY.test(suffix)))
                continue;
            target.matches.push({ start, end, index: target.index });
            if (target.matches.length > target.count)
                break;
        }
    }
    const mentions = Array.from(targets.values()).flatMap((target) => target.matches.length <= target.count ? target.matches : []);
    return mentions.sort((left, right) => left.start - right.start || right.end - left.end);
}

/**
 * Build the destination-specific intent and the references that still belong in its header.
 * Boundary: current clients supply validated offsets only for supplementary chips. Their text may use a basename
 * fallback or an outdated range; replace it from the corresponding resolved source, leaving all typed prose intact.
 * Older clients carry only text, so ambiguous labels stay in the prose and their destinations remain in the header.
 * @param request Resolved request. inspectorRoot preserves the original root when delivery changes projectRoot.
 * @param options Destination path styles and optional intentEnd for a shortened pointer. A cut inside a chip
 * keeps its reference in the header and ends the excerpt before the chip.
 * @param markdown Optional Markdown reference list, ordered like the plain references, for a Markdown destination.
 * @returns Distinct header references in their original order and the intent with each recognized chip rendered inline.
 */
export function buildPromptParts(request: PromptRequest, options: PromptPartOptions = {}, markdown?: string[]) {
    const refs = markdown ?? buildPromptReferenceLines(request, options);
    const text = String(request.intent ?? '');
    const ranges = request.inlineReferenceRanges;
    const primaryCount = request.selection && request.source ? 1 : 0;
    const inlineRefs = new Set<string>();
    const mentions = ranges === undefined
        ? legacyRequestMentions(request, text, refs, markdown !== undefined)
        : ranges.map(([start, end], index) => ({ start, end, index: index + primaryCount }));
    let end = options.intentEnd ?? text.length;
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
