import { buildClaudeAppDeepLink } from '../../src/server/agents/claude-app.js';
import { buildCodexAppDeepLink } from '../../src/server/agents/codex-app.js';
import { buildCursorAppDeepLink } from '../../src/server/agents/cursor-app-deeplink.js';
import { buildDevinAgentsDraftLink } from '../../src/server/agents/devin-ide.js';
import { buildOpenCodeDeepLink } from '../../src/server/agents/opencode-route.js';
import { buildQoderAppDeepLink } from '../../src/server/agents/qoder-route.js';
import { buildTraeAppDeepLink } from '../../src/server/agents/trae-route.js';
import { buildWorkBuddyAppDeepLink } from '../../src/server/agents/workbuddy-route.js';
import { buildPrompt } from '../../src/server/prompt.js';

/** Export-only slots in trusted adapter URLs. Single-pass replacement keeps user text opaque. */
export const TEXT = '__CII_DRAFT_TEXT__';
/** Replaced with the opened document's directory, never the export machine's directory. */
export const FOLDER = '__CII_DOCUMENT_FOLDER__';

/**
 * Resolve the existing desktop adapters' draft routes at export time.
 * Boundary: keep Node, CLI launchers, filesystem access and session discovery out of the file.
 * The server prompt template carries one verbatim block from the editor, with no localized instructions.
 * @returns Desktop draft links indexed by built-in ID. Other agents require manual paste.
 */
export function draftTemplates(): Record<string, string> {
    const prompt = buildPrompt({ intent: TEXT });
    return {
        'codex-app': buildCodexAppDeepLink({ prompt, path: FOLDER }),
        'claude-app': buildClaudeAppDeepLink({ prompt, folder: FOLDER }),
        'cursor-app': buildCursorAppDeepLink({ prompt }),
        opencode: buildOpenCodeDeepLink({ prompt, directory: FOLDER }),
        'workbuddy-app': buildWorkBuddyAppDeepLink({ prompt, cwd: FOLDER }),
        'trae-app': buildTraeAppDeepLink({ prompt }),
        'qoder-app': buildQoderAppDeepLink({ prompt }),
        'devin-ide': buildDevinAgentsDraftLink(prompt),
    };
}
