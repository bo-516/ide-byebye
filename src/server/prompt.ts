import { resolvePromptPathStyleOptions } from './config.js';
import { buildRenderChainLines } from './render-chain.js';
import { buildStyleContextLines } from './styles.js';
import { buildComponentStateLines } from './component-state.js';
import { buildPromptParts } from './prompt-inline.js';
import type { PromptRequest } from './prompt-references.js';

export { buildPromptParts } from './prompt-inline.js';
export { buildPromptReferenceLines } from './prompt-references.js';

/**
 * Build the compact app prompt. Keep this deliberately terse so Codex/Claude
 * receive source references, visual references, and the user intent without
 * verbose wrapper instructions.
 *
 * Boundary: execution-control flags are intentionally ignored so stale clients
 * cannot inject wrapper instructions into the prompt. References already placed inline
 * by the editor are rendered at those positions using the destination root and style.
 * Missing `intent` becomes an empty trailing prompt line, while malformed
 * references should have been rejected before this renderer is called. Source path
 * style defaults to relative against `request.projectRoot` (Grok Build rewrites that
 * root to its `--cwd` before calling this); screenshot / still paths default to absolute. A portal pick adds one
 * `Rendered via portal:` line after the references (see `render-chain.ts`); other prompts are unchanged. Rendered
 * styles and, when attached, the component-state block (`component-state.ts`) follow as separate blank-line-separated
 * blocks before the intent.
 *
 * @param {PromptRequest} request Intent request with source references, screenshots, and user intent.
 * @param {{ pathStyle?: 'relative' | 'absolute', artifactPathStyle?: 'relative' | 'absolute' }} [options] Path formatting for `@` refs.
 * @returns {string} Final prompt text ending with a trailing newline.
 */
export function buildPrompt(request: PromptRequest, options: { pathStyle?: 'relative' | 'absolute', artifactPathStyle?: 'relative' | 'absolute' } = {}) {
    const { intent, refs } = buildPromptParts(request, options);
    const { pathStyle } = resolvePromptPathStyleOptions(options);
    const chainLines = buildRenderChainLines(request, pathStyle);
    // Context blocks, each separated by one blank line: references, rendered styles, component state.
    const blocks = [[...refs, ...chainLines], buildStyleContextLines(request, pathStyle), buildComponentStateLines(request, pathStyle)].filter((block) => block.length);
    const top = blocks.flatMap((block, index) => (index ? ['', ...block] : block));
    return [...top, ...(top.length ? [''] : []), intent].join('\n').trim() + '\n';
}
