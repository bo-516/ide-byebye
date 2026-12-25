import { markdownFileLink } from '../shared/reference-text.js';
import { formatRefPath } from './prompt-paths.js';
import { pickSourceRange, type PromptArtifact, type PromptRequest, type PromptSelection, type PromptSource } from './prompt-references.js';

/**
 * Resolve the attachment path before formatting a Codex link without a line anchor.
 *
 * Boundary: screenshots are generated WebP artifacts without line ranges, so the Markdown label and destination are
 * the same project-relative path. A validated attachment outside the receiving working directory keeps an absolute destination.
 *
 * @param {PromptArtifact} screenshot Persisted screenshot metadata.
 * @param {string | undefined} projectRoot Receiving agent's working directory. Links stay absolute when omitted or outside it.
 * @returns {string} Prompt screenshot reference such as `[.intent-inspector/screenshots/a1b2c3d.webp](.intent-inspector/screenshots/a1b2c3d.webp)`.
 */
function screenshotRef(screenshot: PromptArtifact, projectRoot: string | undefined) {
    const rel = formatRefPath(screenshot.filePath, projectRoot, 'relative');
    return markdownFileLink(rel);
}

/**
 * Resolve the path and range before formatting a Codex link with the shared browser-safe renderer.
 *
 * Boundary: callers should use only server-resolved selections. Passing unresolved source data can still render a
 * malformed path because this formatter does not revalidate files or ranges.
 *
 * @param {PromptSelection} selection Resolved browser selection.
 * @param {PromptSource} source Extracted source context.
 * @param {string | undefined} projectRoot Receiving working directory. A missing root keeps the target absolute.
 * @returns {string} Markdown file reference line.
 */
function sourceReferenceMarkdownLine(selection: PromptSelection, source: PromptSource, projectRoot: string | undefined) {
    const range = pickSourceRange(selection, source);
    return markdownFileLink(formatRefPath(source.filePath, projectRoot, 'relative'), range);
}

/**
 * Build Codex App Markdown reference lines for the primary selection and extra source chips.
 *
 * Boundary: source and screenshot references become Markdown links. Malformed request objects can still emit wrong
 * paths; callers should pass normalized requests produced by the pipeline.
 *
 * @param {PromptRequest} request Normalized server request with the receiving working directory. Omitting the root keeps paths absolute.
 * @returns {string[]} Prompt reference lines for Codex App deeplinks.
 */
export function buildPromptMarkdownReferenceLines(request: PromptRequest) {
    const refs: string[] = [];
    if (request.selection && request.source) {
        refs.push(sourceReferenceMarkdownLine(request.selection, request.source, request.projectRoot));
    }
    if (Array.isArray(request.references)) {
        refs.push(...request.references.map((reference) => sourceReferenceMarkdownLine(reference.selection, reference.source, request.projectRoot)));
    }
    const screenshots = request.screenshots?.length
        ? request.screenshots
        : request.screenshot
            ? [request.screenshot]
            : [];
    refs.push(...screenshots.map((screenshot) => screenshotRef(screenshot, request.projectRoot)));
    const recordings: NonNullable<PromptRequest['recordings']> = Array.isArray(request.recordings) ? request.recordings : [];
    for (const recording of recordings) {
        if (recording?.stillFramePath)
            refs.push(screenshotRef({ filePath: recording.stillFramePath }, request.projectRoot));
    }
    return refs;
}
