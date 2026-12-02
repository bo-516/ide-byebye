import { buildPromptParts, buildPromptReferenceLines } from '../prompt.js';
import { buildPromptMarkdownReferenceLines } from '../prompt-markdown.js';
import { buildRenderChainLines } from '../render-chain.js';
import { buildStyleContextLines } from '../styles.js';

/** Fields the Codex prompt builders forward into the shared formatters. */
type CodexPromptRequest = Parameters<typeof buildPromptReferenceLines>[0]
    & Parameters<typeof buildPromptMarkdownReferenceLines>[0]
    & NonNullable<Parameters<typeof buildStyleContextLines>[0]>;

/**
 * Build Codex App prompt parts while de-duplicating inline code references.
 *
 * Boundary: current editor requests identify the exact chip positions. Older requests match complete
 * server-resolved labels in the flattened intent. References already present in the intent are removed
 * from the top context block so Codex App does not receive the same file link twice. A portal pick's
 * `Rendered via portal:` line (project-relative, like the links) closes the block.
 *
 * @param {CodexPromptRequest} request Normalized intent request containing `intent` and resolved references.
 * @returns {{ refs: string[], intent: string }} Top context lines and intent text safe for a Codex App deeplink.
 */
function codexAppPromptParts(request: CodexPromptRequest) {
    const { refs, intent } = buildPromptParts(request, {}, buildPromptMarkdownReferenceLines(request));
    return { refs: [...refs, ...buildRenderChainLines(request, 'relative')], intent };
}

/**
 * Build the prompt text sent directly into Codex App.
 *
 * Boundary: Codex App rewrites `@file #range` text in its editor, so this prompt uses Markdown file links for code
 * references while preserving the user's intent verbatim after trimming. Missing intent still returns a trailing
 * newline so deeplink decoding behaves consistently.
 *
 * @param {CodexPromptRequest} request Normalized intent request.
 * @returns {string} Codex App prompt ending with a newline.
 */
export function buildCodexAppPrompt(request: CodexPromptRequest) {
    const { refs, intent } = codexAppPromptParts(request);
    const styleLines = buildStyleContextLines(request);
    const top = refs.length && styleLines.length ? [...refs, '', ...styleLines] : [...refs, ...styleLines];
    return [...top, ...(top.length ? [''] : []), intent].join('\n').trim() + '\n';
}

/**
 * Build the short Codex App prompt used when full context is written to disk.
 *
 * Boundary: code references use the same Markdown link syntax as direct deeplinks, then point at the written prompt
 * file. Passing an empty prompt path makes the app prompt omit the handoff file, so callers should only use a path
 * returned by the adapter's prompt writer.
 *
 * @param {CodexPromptRequest} request Normalized intent request.
 * @param {string} promptPath Absolute prompt file path written under the inspector output directory.
 * @returns {string} Codex App handoff prompt ending with a newline.
 */
export function buildCodexAppFilePrompt(request: CodexPromptRequest, promptPath: string) {
    // The full request context (including any captured styles) is written to the handoff file, so this short prompt
    // stays compact and does not inline the style block.
    const { refs, intent } = codexAppPromptParts(request);
    return [...refs, promptPath, '', intent].join('\n').trim() + '\n';
}
