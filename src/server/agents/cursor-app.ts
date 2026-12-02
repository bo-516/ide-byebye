import { writeHandoffPromptFile } from './launch-files.js';
import { openTarget } from './opener.js';
import { buildCursorAppDeepLink, buildCursorAppFilePrompt, resolveCursorAppRouting } from './cursor-app-deeplink.js';
import { prepareWorkspacePrompt, type WorkspacePromptContext } from './workspace-prompt.js';

/** Cursor prompt text validator budget; too high can let Cursor reject oversized prompts. */
const DEFAULT_PROMPT_URL_LIMIT = 10000;
export { buildCursorAppDeepLink, buildCursorAppFilePrompt, resolveCursorAppWorkspace } from './cursor-app-deeplink.js';

/**
 * Decide whether Cursor should receive prompt text directly or through a file.
 *
 * Boundary: `promptMode: "file"` always writes a handoff file. In `auto`, prompts that exceed Cursor's text validator
 * budget switch to file handoff; invalid limits fall back to Cursor's observed 10k budget.
 *
 * @param {Record<string, unknown>} config Cursor App adapter config.
 * @param {string} prompt Rendered prompt text.
 * @returns {boolean} True when the request should be written to disk first.
 */
function shouldWritePromptFile(config: { promptMode?: unknown, promptUrlLimit?: unknown }, prompt: string) {
    const mode = config.promptMode ?? 'auto';
    if (mode === 'file')
        return true;
    if (mode !== 'auto')
        return false;
    const rawLimit = Number(config.promptUrlLimit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_PROMPT_URL_LIMIT;
    return 21 + encodeURIComponent(prompt).length > limit;
}

/**
 * Create the Cursor App deeplink adapter.
 *
 * Boundary: this adapter opens Cursor's prompt deeplink and does not apply edits itself. Cursor supports workspace-name
 * routing, not arbitrary folder/file attachment, so source context remains in the prompt text.
 *
 * @param {Record<string, unknown>} config Cursor App adapter options from plugin config.
 * @returns {{ name: string, isAvailable: Function, send: Function }} Agent adapter registered by the agent registry.
 */
export function createCursorAppAdapter(config: Record<string, unknown> = {}) {
    return {
        name: 'cursor-app',
        async isAvailable() {
            return { available: true };
        },
        /**
         * Open the workspace with a direct prompt or a pointer to its saved copy.
         * @param request Validated selection, intent and metadata required to persist a file handoff.
         * @param context Rendered inspector prompt and trusted output root. Missing paths prevent file handoff.
         * @returns The opener result, with the saved path when file mode was selected.
         */
        async send(request: Parameters<typeof prepareWorkspacePrompt>[0] & {
            id: string,
            createdAt: string,
            agent: string,
            applyMode: string,
            pageUrl: string,
            selection: { file: string, line: number, column: number },
        }, context: WorkspacePromptContext & {
            emit: (event: { type: string, text?: string }) => void,
            outputDir: string,
        }) {
            const events = [{ type: 'started', text: 'Opening Cursor' }];
            context.emit(events[0]);
            try {
                const routing = resolveCursorAppRouting(config, context);
                const prepared = prepareWorkspacePrompt(request, context, routing.directory);
                let prompt = prepared.prompt;
                let writtenPromptPath;
                if (shouldWritePromptFile(config, prompt)) {
                    writtenPromptPath = writeHandoffPromptFile(request, { ...context, prompt });
                    prompt = buildCursorAppFilePrompt(prepared.request, writtenPromptPath, context.promptPathStyles);
                    const event = { type: 'file-change', text: `Wrote ${writtenPromptPath}` };
                    events.push(event);
                    context.emit(event);
                }
                const mode = typeof config.mode === 'string' && config.mode.trim() ? config.mode.trim() : undefined;
                const url = buildCursorAppDeepLink({
                    scheme: config.scheme as string | undefined,
                    authority: config.authority as string | undefined,
                    route: config.route as string | undefined,
                    prompt,
                    workspace: routing.workspace,
                    mode,
                });
                await openTarget(config, url);
                const completed = { type: 'completed', text: 'Cursor opened with a prefilled prompt' };
                events.push(completed);
                context.emit(completed);
                return {
                    ok: true,
                    agent: 'cursor-app',
                    requestId: request.id,
                    events,
                    output: writtenPromptPath
                        ? `Opened Cursor. Full request context was written to ${writtenPromptPath}.`
                        : 'Opened Cursor with the generated prompt prefilled.',
                    writtenPromptPath,
                };
            }
            catch (err) {
                const error = err instanceof Error ? err.message : String(err);
                const failed = { type: 'failed', text: error };
                events.push(failed);
                context.emit(failed);
                return {
                    ok: false,
                    agent: 'cursor-app',
                    requestId: request.id,
                    events,
                    error,
                };
            }
        },
    };
}
