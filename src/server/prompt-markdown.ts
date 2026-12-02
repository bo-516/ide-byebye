import { formatRefPath } from './prompt-paths.js';
import { pickSourceRange, type PromptArtifact, type PromptRequest, type PromptSelection, type PromptSource } from './prompt-references.js';

/**
 * Build the line-anchor suffix used by Codex App Markdown file links.
 *
 * Boundary: line numbers are passed through as provided by source resolution; invalid values still produce a visible
 * anchor so bad upstream range data is easy to spot instead of being silently dropped.
 *
 * @param {number | undefined} startLine First source line to reference. A missing line still renders.
 * @param {number | undefined} endLine Last source line to reference, if different.
 * @returns {string} Anchor suffix such as `#10-#20` or `#10`.
 */
function lineAnchor(startLine: number | undefined, endLine: number | undefined) {
    return endLine != null && endLine !== startLine
        ? `#${startLine}-#${endLine}`
        : `#${startLine}`;
}

/**
 * Escape text used between Markdown link brackets.
 *
 * Boundary: this is for display text only. Passing non-string values coerces them to text; callers should still pass
 * project-relative paths so the visible label stays useful.
 *
 * @param {string} value Raw Markdown label text.
 * @returns {string} Label text safe for a simple Markdown link.
 */
function escapeMarkdownLabel(value: string) {
    return String(value ?? '').replace(/([\\[\]])/g, '\\$1');
}

/**
 * Encode a filesystem path for the destination of a Markdown link.
 * Boundary: callers append the line anchor after encoding so a literal hash in a directory name stays in the path.
 * @param value Formatted file path with forward slashes. A pre-encoded path would escape its percent signs again.
 * @returns A path safe to embed between the link's parentheses.
 */
function escapeMarkdownDestination(value: string) {
    return encodeURI(value).replace(/[?#()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Build the visible label for a Codex App Markdown file link.
 *
 * Boundary: the label includes line numbers because Codex App hides link destinations in the composer. Passing invalid
 * range data keeps it visible in the label so users can spot upstream source-resolution problems.
 *
 * @param {string} rel Project-relative POSIX source path.
 * @param {number | undefined} startLine First source line to reference.
 * @param {number | undefined} endLine Last source line to reference, if different.
 * @returns {string} Link label such as `src/App.jsx #10-20`.
 */
function lineLabel(rel: string, startLine: number | undefined, endLine: number | undefined) {
    const range = endLine != null && endLine !== startLine
        ? `#${startLine}-${endLine}`
        : `#${startLine}`;
    return `${rel} ${range}`;
}

/**
 * Build a Codex App Markdown file link for a source-code range.
 *
 * Boundary: SDK prompts keep `@path #range`, while app prompts need a Markdown link so the editor does not rewrite
 * labels into `path#line` self-links. Passing an invalid range still produces visible but possibly non-clickable text.
 *
 * @param {string | undefined} filePath Source file path.
 * @param {string | undefined} projectRoot Receiving agent's working directory. Links stay absolute when omitted or outside it.
 * @param {number | undefined} startLine First source line to reference.
 * @param {number | undefined} endLine Last source line to reference, if different.
 * @returns {string} Markdown file reference such as `[src/App.jsx #10-20](src/App.jsx#10-#20)`.
 */
function markdownLineRef(filePath: string | undefined, projectRoot: string | undefined, startLine: number | undefined, endLine: number | undefined) {
    const rel = formatRefPath(filePath, projectRoot, 'relative');
    return `[${escapeMarkdownLabel(lineLabel(rel, startLine, endLine))}](${escapeMarkdownDestination(rel)}${lineAnchor(startLine, endLine)})`;
}

/**
 * Build a screenshot reference line for Codex App prompts.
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
    return `[${escapeMarkdownLabel(rel)}](${escapeMarkdownDestination(rel)})`;
}

/**
 * Build one Codex App Markdown link for a resolved source selection.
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
    return markdownLineRef(source.filePath, projectRoot, range.startLine, range.endLine);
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
