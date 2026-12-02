import { prepareWorkspacePrompt, type WorkspacePromptContext } from './workspace-prompt.js';
import { resolveAgentProjectRoot, withAgentPathRoot } from './launch-prompt.js';
import { writeHandoffPromptFile } from './launch-files.js';
import { openTarget } from './opener.js';
import { buildCodexAppFilePrompt, buildCodexAppPrompt } from './codex-app-prompt.js';
import { readSessionPicker } from '../sessions/options.js';
import { listCodexSessions } from '../sessions/codex-sessions.js';
import { SESSION_ID_PATTERNS } from '../sessions/types.js';
/** Default URL scheme registered by Codex App. */
const DEFAULT_SCHEME = 'codex';
export { buildCodexAppFilePrompt, buildCodexAppPrompt };

/**
 * Normalize the URL scheme used for Codex App deeplinks.
 *
 * Boundary: the returned scheme omits a trailing colon and must match URL scheme
 * syntax. Passing an invalid scheme throws so the adapter reports a visible error
 * instead of opening a malformed external URL.
 *
 * @param {string | undefined} scheme Optional configured scheme.
 * @returns {string} Valid deeplink scheme, usually `codex`.
 */
function normalizeScheme(scheme: string | undefined) {
    const value = (scheme ?? DEFAULT_SCHEME).replace(/:$/, '');
    if (!/^[a-z][a-z0-9+.-]*$/i.test(value)) {
        throw new Error(`Invalid Codex App URL scheme: ${scheme}`);
    }
    return value;
}

/**
 * Build the Codex App new-conversation deeplink.
 *
 * Boundary: `prompt` is required by the receiving app, while `path` and
 * `originUrl` are optional query parameters. Passing a blank path simply omits
 * the target folder and leaves folder selection to Codex App.
 *
 * @param {{ scheme?: string, prompt: string, path?: string, originUrl?: string }} input Deeplink fields.
 * @returns {string} Fully encoded Codex App deeplink URL.
 */
export function buildCodexAppDeepLink(input: { scheme?: string, prompt: string, path?: string, originUrl?: string }) {
    const url = new URL(`${normalizeScheme(input.scheme)}://new`);
    url.searchParams.set('prompt', input.prompt);
    if (input.path)
        url.searchParams.set('path', input.path);
    if (input.originUrl)
        url.searchParams.set('originUrl', input.originUrl);
    return url.toString();
}

/**
 * Build a Codex App deeplink that opens an existing thread and prefills the composer.
 *
 * Boundary: `threadId` must match the Codex UUID pattern. A bad id throws before a URL is built, so it cannot be
 * interpolated into the scheme. The prompt is query-encoded. This link only prefills; Codex does not auto-submit.
 * `path` is omitted — the thread already has a cwd, and relative links inside `prompt` were rendered against it.
 *
 * @param {{ scheme?: string, threadId: string, prompt: string }} input Deeplink fields.
 * @returns {string} `codex://threads/<id>?prompt=…` (or the configured scheme).
 */
export function buildCodexAppThreadDeepLink(input: { scheme?: string, threadId: string, prompt: string }) {
    if (!SESSION_ID_PATTERNS['codex-app'].test(String(input.threadId ?? '')))
        throw new Error('Invalid Codex thread id');
    const url = new URL(`${normalizeScheme(input.scheme)}://threads/${input.threadId}`);
    url.searchParams.set('prompt', input.prompt);
    return url.toString();
}

/**
 * Resolve the project directory sent to Codex App.
 *
 * Boundary: `codexApp.projectRoot` overrides the Vite project root only when it
 * is a non-blank string. Relative configured paths are resolved against the
 * current Node process; passing a non-string or blank value falls back to
 * `context.projectRoot`.
 *
 * @param {{ projectRoot?: unknown } | null | undefined} config Codex App adapter config.
 * @param {{ projectRoot: string }} context Agent context carrying the Vite project root.
 * @returns {string} Absolute or context-provided project directory for the deeplink `path`.
 */
export function resolveCodexAppProjectRoot(config: { projectRoot?: unknown } | null | undefined, context: { projectRoot: string }) {
    return resolveAgentProjectRoot(config, context);
}

/**
 * Create the Codex App deeplink adapter.
 *
 * Boundary: this adapter opens a local app URL and does not execute edits itself. Code references are converted to
 * Codex App Markdown links relative to the opened directory. An existing thread supplies its cwd, and a new chat
 * uses the configured project root or the inspector directory.
 * Passing an invalid app config makes availability checks or URL creation fail with a user-visible adapter error.
 *
 * @param {Record<string, unknown>} config Codex App adapter options from plugin config.
 * @returns {{ name: string, isAvailable: Function, send: Function }} Agent adapter registered by the agent registry.
 */
export function createCodexAppAdapter(config: Record<string, unknown> = {}) {
    const sessionsEnabled = readSessionPicker(config).enabled;
    return {
        name: 'codex-app',
        sessionsEnabled,
        async isAvailable() {
            return { available: true };
        },
        /**
         * List project threads. Ignored by the route when `sessionsEnabled` is false.
         *
         * @param {{ projectRoot: string }} ctx Inspector project root.
         * @returns {Promise<{ sessions: Array<Record<string, unknown>>, delivery: string, notice?: string }>}
         */
        async listSessions(ctx: { projectRoot: string }) {
            return listCodexSessions({ projectRoot: ctx.projectRoot, config });
        },
        /**
         * Deliver the prompt with all file references rooted at the receiving conversation.
         * Boundary: only formatting uses the conversation cwd. Handoff writes stay in the inspector output directory.
         * @param request Resolved inspection request. Source paths must already have passed the inspector's checks.
         * @param context Trusted delivery and storage settings. Without a target session a new chat opens.
         * @returns The delivery result, including a handoff path for new chats using file mode.
         */
        async send(request: Parameters<typeof buildCodexAppPrompt>[0] & { id: string, createdAt: string | number | Date }, context: WorkspacePromptContext & {
            emit: (event: { type: string, text?: string }) => void,
            outputDir: string,
            targetSession?: { id: string, cwd: string } | null,
        }) {
            const target = context.targetSession;
            const events = [{ type: 'started', text: target ? 'Opening Codex App thread' : 'Opening Codex App' }];
            context.emit(events[0]);
            try {
                const cwd = target?.cwd ?? resolveCodexAppProjectRoot(config, context);
                const promptRequest = withAgentPathRoot(request, { projectRoot: cwd });
                let prompt = buildCodexAppPrompt(promptRequest);
                let writtenPromptPath: string | undefined;
                if (config.promptMode === 'file') {
                    // New-chat files carry the full plain prompt, including attached component state.
                    const fullPrompt = target ? prompt : prepareWorkspacePrompt(request, context, cwd).prompt;
                    writtenPromptPath = writeHandoffPromptFile(request, { ...context, prompt: fullPrompt });
                    prompt = buildCodexAppFilePrompt(promptRequest, writtenPromptPath);
                    const event = {
                        type: 'file-change',
                        text: target ? 'Wrote prompt handoff' : `Wrote ${writtenPromptPath}`,
                    };
                    events.push(event);
                    context.emit(event);
                }
                const url = target
                    ? buildCodexAppThreadDeepLink({ scheme: config.scheme as string | undefined, threadId: target.id, prompt })
                    : buildCodexAppDeepLink({
                        scheme: config.scheme as string | undefined,
                        prompt,
                        path: cwd,
                    });
                await openTarget(config, url);
                const completed = {
                    type: 'completed',
                    text: target
                        ? 'Codex App opened with the thread prompt prefilled'
                        : 'Codex App opened with a prefilled new conversation',
                };
                events.push(completed);
                context.emit(completed);
                return {
                    ok: true,
                    agent: 'codex-app',
                    requestId: request.id,
                    events,
                    output: target
                        ? 'Opened Codex App thread with the prompt prefilled.'
                        : writtenPromptPath
                            ? `Opened Codex App. Full request context was written to ${writtenPromptPath}.`
                            : 'Opened Codex App with the generated prompt prefilled.',
                    ...(target
                        ? { targetSessionId: target.id }
                        : writtenPromptPath
                            ? { writtenPromptPath }
                            : {}),
                };
            }
            catch (err) {
                const error = err instanceof Error ? err.message : String(err);
                const failed = { type: 'failed', text: error };
                events.push(failed);
                context.emit(failed);
                return {
                    ok: false,
                    agent: 'codex-app',
                    requestId: request.id,
                    events,
                    error,
                };
            }
        },
    };
}
