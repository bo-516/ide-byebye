import { INSP_ITEM_ATTR } from './constants.js';

/** Only allow bounded public identifiers in copied references, never free-form markup. */
const ITEM_KEY = /^[a-zA-Z0-9_-]{1,64}$/;

/**
 * Validate a public template key before using it for identity or displaying it.
 * @param item Untrusted DOM or request value. Missing or unsafe keys yield no instance.
 * @returns The original key when it is a bounded identifier, otherwise an empty string.
 */
export function instanceKey(item: unknown): string {
    return typeof item === 'string' && ITEM_KEY.test(item) ? item : '';
}

/**
 * Format the optional selector identifying one instance of a repeated template.
 * @param item Page value. Missing or unsafe values are omitted.
 * @returns A single selector line or an empty string.
 */
export function instanceSelector(item: unknown): string {
    const key = instanceKey(item);
    return key ? `[${INSP_ITEM_ATTR}="${key}"]` : '';
}

/**
 * Keep a supplementary instance next to its own source, including when rendered inline.
 * @param ref Resolved plain or Markdown source label. Omission would lose the source.
 * @param item Optional public instance key. Invalid keys leave the reference unchanged.
 * @returns One distinct prompt destination per keyed template instance.
 */
export function instanceReference(ref: string, item: unknown): string {
    const selector = instanceSelector(item);
    return selector ? `${ref} ${selector}` : ref;
}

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
 * Format the visible source label shared by plain chips and Markdown links.
 * @param file Display path. Callers choose absolute or workspace-relative paths.
 * @param start First line. Missing coordinates stay visible for diagnostic purposes.
 * @param end Last line. Omit for a single line.
 * @returns Path and inclusive range without any link syntax.
 */
function sourceLabel(file: string, start: number | undefined, end?: number): string {
    return end != null && end !== start ? `${file} #${start}-${end}` : `${file} #${start}`;
}

/**
 * Format a Codex App source or screenshot link without interpreting the filesystem.
 * Boundary: escape the label separately and append the anchor only after encoding the raw path.
 * @param file Unencoded display path. Passing a URL-encoded path would double-escape it.
 * @param range Resolved source lines. Omit for an attachment with no line anchor.
 * @returns Markdown with a readable label and a path safe for the link destination.
 */
export function markdownFileLink(file: string, range?: { startLine?: number; endLine?: number }): string {
    const label = range ? sourceLabel(file, range.startLine, range.endLine) : file;
    const anchor = range ? lineAnchor(range.startLine, range.endLine) : '';
    return `[${escapeMarkdownLabel(label)}](${escapeMarkdownDestination(file)}${anchor})`;
}

/**
 * Prefix a resolved source label for the plain editor or clipboard. No file lookup occurs here.
 * @param file Formatted destination path. An empty value cannot identify a file.
 * @param start Inclusive first line. Callers must supply a resolved line for a usable reference.
 * @param end Inclusive last line. Omit for a single point.
 * @returns Plain editor label for a source chip or clipboard text.
 */
export function sourceRangeText(file: string, start: number | undefined, end?: number): string {
    return `@${sourceLabel(file, start, end)}`;
}

/**
 * Build the attribute value. Backslashes become `/` so Windows paths stay POSIX.
 *
 * @param {string} file Absolute path as the bundler reported it. May contain `\`.
 * @param {number} line 1-based line of the element's `<` (or the call, for `createElement`).
 * @param {number} column 1-based column of that same character.
 * @param {string} tag Tag or component name, kept as written (`A.B`, `a:b`, `div`).
 * @returns {string} `path:line:column:tag`.
 */
export function formatInspValue(file: string, line: number, column: number, tag: string): string {
    return `${String(file).replace(/\\/g, '/')}:${line}:${column}:${tag}`;
}
