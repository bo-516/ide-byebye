import { DEFAULT_HOTKEY, DEFAULT_MAX_HTML_SNIPPET } from '../../shared/constants.js';
import { DEFAULT_THEME, normalizeTheme } from '../../shared/theme.js';
import { startInspector } from '../boot/start.js';
import { AGENT_ACTIONS } from '../dialog/dialog-agents.js';
import { bindFileLocations, documentFilePath } from '../lib/file-api.js';
import { setLocale, t } from '../lib/i18n.js';
import { drafts, fileActions } from './actions.js';
import { mapUnstamped, mountTemplate } from './template.js';

/**
 * Install the public classic script for double-clicked documents.
 * Boundary: file mode has no server, credential, session discovery or implicit native launch.
 * Bootstrap immediately at the end of the body or after parsing when loaded from the head.
 * @returns Nothing. Repeated includes leave the existing inspector untouched.
 */
function install(): void {
    const file = documentFilePath(location.href);
    if (!file || window.__CII_INSTALLED__)
        return;
    const options = document.currentScript instanceof HTMLScriptElement ? document.currentScript.dataset : {};
    const locale = options.locale ?? document.documentElement.lang;
    const theme = normalizeTheme(options.theme) ?? DEFAULT_THEME;
    const agents = AGENT_ACTIONS.map(action => action.name);
    /** Start once, after body nodes exist and before a following Vue mount. */
    const boot = () => {
        if (window.__CII_INSTALLED__)
            return;
        mapUnstamped(document.body, file);
        setLocale(locale);
        startInspector({
            locale, theme, hotkey: DEFAULT_HOTKEY, maxDomSnippetLength: DEFAULT_MAX_HTML_SNIPPET,
            pickButton: true, filePreview: fileActions(theme),
            enabledAgents: [drafts.preview, 'clipboard', ...agents],
            defaultAgent: options.agent || drafts.defaultAgent,
            pinnedAgents: [drafts.preview, drafts.defaultAgent, 'claude-app', 'cursor-app'],
            customAgents: [{ name: drafts.preview, label: t('agent.file.preview') }],
        });
    };
    Object.assign(window, { IdeByebye: {
        /** Mount an adjacent raw template and bind its source before the application starts. */
        mount() {
            mountTemplate();
            if (window.__CII_INSTALLED__) {
                mapUnstamped(document.body, file);
                bindFileLocations(document, file);
            }
            else {
                boot();
            }
        },
    } });
    if (document.body)
        boot();
    else
        document.addEventListener('DOMContentLoaded', boot, { once: true });
}

install();
