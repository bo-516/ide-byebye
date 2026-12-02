import path from 'node:path';
import { buildPromptParts } from '../prompt.js';
import { resolveDefaultWorkspaceDir, workspaceNameFromDir } from '../workspace-root.js';

/**
 * Default Cursor URL scheme declared by Cursor.app.
 *
 * Boundary: changing this only makes sense for custom builds; regular Cursor installations register `cursor`.
 *
 * @type {string} Scheme used before `://`.
 */
const DEFAULT_SCHEME = 'cursor';
/**
 * Default extension authority that handles Cursor prompt deeplinks.
 *
 * Boundary: this must match Cursor's bundled `cursor-deeplink` extension authority or the app treats the URL as
 * unrecognized.
 *
 * @type {string} Authority used after `cursor://`.
 */
const DEFAULT_AUTHORITY = 'anysphere.cursor-deeplink';
/**
 * Default route for Cursor's prompt prefill handler.
 *
 * Boundary: routes are parsed by Cursor's URI handler. Unsupported routes may open Cursor but do nothing useful.
 *
 * @type {string} Deeplink path segment without a leading slash.
 */
const DEFAULT_ROUTE = 'prompt';

/**
 * Normalize the URL scheme used for Cursor deeplinks.
 *
 * Boundary: the result omits a trailing colon and must be a valid URL scheme. Invalid schemes throw so no malformed
 * external URL is opened.
 *
 * @param {string | undefined} scheme Optional configured scheme.
 * @returns {string} Valid deeplink scheme, usually `cursor`.
 */
function normalizeScheme(scheme: string | undefined) {
    const value = (scheme ?? DEFAULT_SCHEME).replace(/:$/, '');
    if (!/^[a-z][a-z0-9+.-]*$/i.test(value)) {
        throw new Error(`Invalid Cursor URL scheme: ${scheme}`);
    }
    return value;
}

/**
 * Normalize the Cursor extension authority that receives deeplinks.
 *
 * Boundary: Cursor's prompt route is handled by `anysphere.cursor-deeplink`; changing this value is only for custom
 * builds or tests. Invalid values throw before spawning the opener.
 *
 * @param {string | undefined} authority Optional configured URL authority.
 * @returns {string} URL authority used after `cursor://`.
 */
function normalizeAuthority(authority: string | undefined) {
    const value = (authority ?? DEFAULT_AUTHORITY).trim();
    if (!/^[a-z0-9.-]+$/i.test(value)) {
        throw new Error(`Invalid Cursor deeplink authority: ${authority}`);
    }
    return value;
}

/**
 * Normalize the Cursor deeplink route.
 *
 * Boundary: the default `/prompt` route accepts `text`, `workspace`, and `mode`. Invalid route names throw rather than
 * silently opening an unsupported Cursor URL.
 *
 * @param {string | undefined} route Optional configured route name.
 * @returns {string} Route name without leading or trailing slashes.
 */
function normalizeRoute(route: string | undefined) {
    const value = String(route ?? DEFAULT_ROUTE).trim().replace(/^\/+|\/+$/g, '');
    if (!/^[a-z][a-z0-9._-]*$/i.test(value)) {
        throw new Error(`Invalid Cursor deeplink route: ${route}`);
    }
    return value;
}

/**
 * Build the Cursor prompt deeplink URL.
 *
 * Boundary: `prompt` becomes the required `text` query parameter. Cursor validates prompt text and may reject unsafe
 * or very long values; callers can switch to file handoff before calling this helper.
 *
 * @param {{ scheme?: string, authority?: string, route?: string, prompt: string, workspace?: string, mode?: string }} input Deeplink fields.
 * @returns {string} Fully encoded Cursor deeplink URL.
 */
export function buildCursorAppDeepLink(input: { scheme?: string, authority?: string, route?: string, prompt: string, workspace?: string, mode?: string }) {
    const url = new URL(`${normalizeScheme(input.scheme)}://${normalizeAuthority(input.authority)}/${normalizeRoute(input.route)}`);
    url.searchParams.set('text', input.prompt);
    if (input.workspace)
        url.searchParams.set('workspace', input.workspace);
    if (input.mode)
        url.searchParams.set('mode', input.mode);
    return url.toString();
}

/**
 * Resolve the Cursor window name and the directory used for its references.
 *
 * Boundary: Cursor's prompt deeplink accepts a workspace **name**, not an arbitrary folder path.
 * Precedence:
 * 1. `cursorApp.workspace` string — explicit name
 * 2. `cursorApp.workspace: false` — omit the param (Cursor picks the focused window)
 * 3. `cursorApp.projectRoot` — name derived from that directory only (no git walk); use when the open window is a
 *    nested package, not the git root
 * 4. default — walk from the bundler run directory (`context.projectRoot`) up to the nearest git root and use that
 *    folder's basename; if no `.git` exists, use the run directory basename
 *
 * @param {{ workspace?: unknown, projectRoot?: unknown }} config Cursor App adapter config.
 * @param {{ projectRoot: string }} context Agent context carrying the Vite project root.
 * @returns Workspace name for routing and the reference root. A window selected only by name or focus uses
 *          the configured directory, falling back to the inspector root when the window's path is unknown.
 */
export function resolveCursorAppRouting(config: { workspace?: unknown, projectRoot?: unknown }, context: { projectRoot: string }) {
    const configured = typeof config.projectRoot === 'string' ? config.projectRoot.trim() : '';
    const directory = configured ? path.resolve(configured) : context.projectRoot;
    if (config.workspace === false)
        return { workspace: undefined, directory };
    if (typeof config.workspace === 'string' && config.workspace.trim())
        return { workspace: config.workspace.trim(), directory };
    const root = configured ? directory : resolveDefaultWorkspaceDir(context.projectRoot);
    return { workspace: workspaceNameFromDir(root), directory: root };
}

/**
 * Return the workspace query parameter for callers that do not construct the prompt.
 *
 * @param config Window routing options. A false workspace omits the parameter.
 * @param context Inspector root used to infer the workspace when no window was configured.
 * @returns The workspace name, or undefined for focused-window routing.
 */
export function resolveCursorAppWorkspace(config: { workspace?: unknown, projectRoot?: unknown }, context: { projectRoot: string }) {
    return resolveCursorAppRouting(config, context).workspace;
}

/**
 * Build the short Cursor prompt used when full context is written to disk.
 *
 * Boundary: the prompt path should come from `writePromptFile`; an empty path would remove the handoff target from the
 * prompt and leave Cursor with only the original intent.
 *
 * @param request Intent request rooted at the IDE workspace.
 * @param {string} promptPath Absolute prompt file path written under the inspector output directory.
 * @param options Source and artifact styles used by the full prompt. Omitted styles use the formatter defaults.
 * @returns {string} Cursor handoff prompt ending with a newline.
 */
export function buildCursorAppFilePrompt(request: Parameters<typeof buildPromptParts>[0], promptPath: string, options?: Parameters<typeof buildPromptParts>[1]) {
    const { refs, intent } = buildPromptParts(request, options);
    return [...refs, promptPath, '', intent].join('\n').trim() + '\n';
}
