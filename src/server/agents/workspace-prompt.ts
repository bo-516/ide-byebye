import { buildPrompt } from '../prompt.js';
import { withAgentPathRoot } from './launch-prompt.js';

/** Route-rendered prompt and the trusted inspector root. Omitted styles use the plain formatter defaults. */
export interface WorkspacePromptContext {
    projectRoot: string;
    prompt: string;
    promptPathStyles?: Parameters<typeof buildPrompt>[1];
}

/**
 * Prepare IDE source references for the directory that will receive the prompt.
 *
 * Boundary: the inspector root remains the file access boundary. Reuse the supplied prompt verbatim when the
 * IDE opens there. A different directory only changes the base for text references and retains the route styles.
 *
 * @param request Validated selection, references and intent from the inspector.
 * @param context Original inspector root, rendered prompt and its path styles.
 * @param cwd Known IDE workspace directory. An unknown target should pass the inspector root.
 * @returns The request for compact handoffs and the full text for direct delivery or storage.
 */
export function prepareWorkspacePrompt(request: Parameters<typeof buildPrompt>[0], context: WorkspacePromptContext, cwd: string) {
    const rooted = withAgentPathRoot(request, { projectRoot: cwd });
    const prompt = cwd === context.projectRoot ? context.prompt : buildPrompt(rooted, context.promptPathStyles);
    return { request: rooted, prompt };
}
