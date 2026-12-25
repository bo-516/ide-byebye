/**
 * Constants shared between the browser client and the Node server. Must remain
 * free of Node-only APIs.
 */
export const ROUTE_PREFIX = '/__intent-inspector';
/** npm package name. Bundlers print it as the plugin name; the console prefix below is built from it. */
export const PACKAGE_NAME = 'ide-byebye';
/** Prefix on every console line the plugin prints, from Node and from the page alike. */
export const LOG_PREFIX = `[${PACKAGE_NAME}]`;
export const ENDPOINTS = {
    client: `${ROUTE_PREFIX}/client.js`,
    agents: `${ROUTE_PREFIX}/agents`,
    resolve: `${ROUTE_PREFIX}/resolve`,
    send: `${ROUTE_PREFIX}/send`,
    vendor: `${ROUTE_PREFIX}/vendor`,
    /** Token-guarded liveness probe (Next.js bootstrap files check whether the server they point at is alive). */
    ping: `${ROUTE_PREFIX}/ping`,
    /** Same-origin session handoff for the Angular CLI bootstrap (only on runtimes created by `angularProxy`). */
    session: `${ROUTE_PREFIX}/session`,
    /**
     * Project-scoped session catalog. Plural on purpose: `session` is the Angular bootstrap handoff and must keep
     * returning that payload.
     */
    sessions: `${ROUTE_PREFIX}/sessions`,
};
/**
 * Session row statuses shared by the server catalog and the dialog menu.
 *
 * Boundary: these are language-neutral codes. The client maps them to copy. A status outside this list is treated as
 * `idle` by the menu.
 *
 * @type {readonly ['working', 'waiting', 'idle']}
 */
export const SESSION_STATUSES = ['working', 'waiting', 'idle'];
/**
 * Why a listed session cannot receive the next prompt.
 *
 * Boundary: only these codes are returned to the page. `open-in-terminal` and `live-unknown` stay on the row;
 * `cwd-missing` means the session directory is gone.
 *
 * @type {readonly ['open-in-terminal', 'live-unknown', 'cwd-missing']}
 */
export const SESSION_REASON_CODES = ['open-in-terminal', 'live-unknown', 'cwd-missing'];
/**
 * How a chosen session receives the prompt.
 *
 * @type {readonly ['prefill', 'resume-submit', 'submit']}
 */
export const SESSION_DELIVERIES = ['prefill', 'resume-submit', 'submit'];
/**
 * Send/list failures the page is allowed to branch on. Copy stays in the client i18n table.
 *
 * @type {readonly string[]}
 */
export const SESSION_ERROR_CODES = [
    'target-invalid',
    'target-missing',
    'target-busy',
    'sessions-unsupported',
    'ls-tls',
    'ls-requires-credentials',
    'ls-unreachable',
];
/** Catalog notices that are not per-row failures. */
export const SESSION_NOTICES = ['unsupported-format', 'ide-not-running'];
/** Default and inclusive bounds for how many sessions a menu may show. */
export const SESSION_LIMIT_DEFAULT = 20;
export const SESSION_LIMIT_MIN = 1;
export const SESSION_LIMIT_MAX = 50;
/** Codex rollout mtime window when `sessions.lookbackDays` is omitted. */
export const SESSION_LOOKBACK_DAYS_DEFAULT = 30;
/** First-line title cap, including the ellipsis when the source line is longer. */
export const SESSION_TITLE_MAX = 120;
/** Header carrying the per-session dev token. */
export const TOKEN_HEADER = 'x-intent-inspector-token';
/** Global variable name holding the injected `ClientConfig`. */
export const CLIENT_CONFIG_GLOBAL = '__CODE_INTENT_INSPECTOR__';
/** Marker attribute set on every node owned by the plugin's own UI. */
export const PLUGIN_NODE_ATTR = 'data-intent-inspector-ui';
/** The attribute the built-in stamper writes and the picker reads back. */
export const INSP_PATH_ATTR = 'data-insp-path';
/** Optional public list key for distinguishing rendered instances of one template in a prompt. */
export const INSP_ITEM_ATTR = 'data-insp-item';
/** Stable in-memory slot for a local template node when source lines move. */
export const INSP_ORIGIN_ATTR = 'data-insp-origin';
/**
 * Most entries a portal selection's `renderChain` carries: the picked element's own location plus its mount points,
 * innermost first, one per file.
 *
 * Boundary: the client stops collecting at this count and the server keeps at most this many valid entries, so a
 * larger page-supplied chain is truncated, never rejected.
 *
 * @type {number}
 */
export const MAX_RENDER_CHAIN_ENTRIES = 5;
/**
 * Longest `renderChain` entry, in characters. Longer entries are dropped (client and server), not truncated, because
 * a cut `data-insp-path` would point at a different location.
 *
 * @type {number}
 */
export const MAX_RENDER_CHAIN_ENTRY_LENGTH = 1024;
/**
 * Most images one dialog accepts from the clipboard. They travel as extra `screenshots` entries.
 *
 * Boundary: the client refuses a paste past this count. The server rejects a send whose `screenshots` list is longer
 * than this plus {@link MAX_CAPTURE_SCREENSHOTS}, so raising one side alone makes larger sends fail.
 *
 * @type {number}
 */
export const MAX_PASTED_IMAGES = 5;
/**
 * Most screenshots the dialog captures itself in one send: one per scope (selection, parent, viewport).
 *
 * @type {number}
 */
export const MAX_CAPTURE_SCREENSHOTS = 3;
/**
 * How an agent receives images (dialog captures and pasted images), reported per row by `GET /agents` as `images`.
 *
 * - `path`: the image is saved under `<outputDir>/screenshots/` and its absolute path is written into the prompt; the
 *   agent opens it with its own image-capable read tool. Every built-in adapter does at least this.
 * - `attachment`: as `path`, and the file is also handed to the client as a file attachment (Antigravity IDE's file
 *   chips on a new conversation).
 *
 * Boundary: neither value says the agent's model accepts images; the plugin cannot tell.
 */
export type ImageDelivery = 'path' | 'attachment';
export const DEFAULT_HOTKEY = 'Alt+Shift+I';
export const DEFAULT_OUTPUT_DIR = '.intent-inspector';
export const DEFAULT_MAX_SOURCE_CONTEXT_LINES = 60;
export const DEFAULT_MAX_COMPONENT_LINES = 300;
export const DEFAULT_MAX_TEXT_SNIPPET = 300;
export const DEFAULT_MAX_HTML_SNIPPET = 1000;
export const OVERLAY_Z_INDEX = 2147483646;
export const DIALOG_Z_INDEX = 2147483647;
/**
 * All recognized agent names shared by config validation, clients, and tests.
 *
 * Boundary: names in this list are identifiers only; an adapter still appears in the UI only after `buildRegistry`
 * registers it. Passing names not present here can make older clients reject or ignore that agent.
 *
 * @type {string[]} Ordered stable agent identifiers.
 */
export const ALL_AGENT_NAMES = [
    'clipboard',
    'file',
    'codex-app',
    'claude-app',
    'cursor-app',
    'grok-build',
    'claude-cli',
    'opencode',
    'devin-cli',
    'antigravity-ide',
    'antigravity',
    'workbuddy-app',
    'workbuddy-cli',
    'trae-app',
    'trae-cli',
    'qoder-app',
    'qoder-cli',
    'devin-ide',
    'windsurf-ide',
];
/**
 * Destinations listed above "More agents" in the destination menu when neither the browser nor the plugin config says
 * otherwise.
 *
 * Purpose: the server resolves `pinnedAgents` to this list when the option is unset or malformed, and the client falls
 * back to it when the injected config carries no usable list. Boundary: ids only; an id the page does not offer (not
 * registered, disabled in config) is simply not shown, so this list never adds a destination.
 *
 * @type {string[]} Agent ids, in no particular order (the menu keeps catalog order).
 */
export const DEFAULT_PINNED_AGENTS = ['codex-app', 'claude-app', 'antigravity'];

/** Stable Devin Desktop errors shared by the bridge, server response, and UI translations. */
export const DEVIN_DESKTOP_ERRORS = {
    view: 'Set agents.devinIde.view to "agents" or "ide".',
    submit: 'Devin Desktop handoffs leave a draft. Set agents.devinIde.submit to false or use Devin CLI to submit directly.',
    panel: 'Devin Desktop does not expose the IDE chat panel.',
    focus: 'Devin Desktop did not focus the IDE chat composer in time.',
    command: 'Devin Desktop does not expose the IDE chat action command.',
    draftLink: 'The Devin Desktop draft link is too long. Use the saved request file.',
} as const;
