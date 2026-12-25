import { DEVIN_DESKTOP_ERRORS } from '../../shared/constants.js';
import { createCascadeIdeAdapter } from './cascade-ide.js';
import { cascadeIdeMissingMessage, resolveCascadeIdeCommandCandidates } from './cascade-ide-cli.js';
import { DEVIN_IDE_SPEC } from './cascade-ide-spec.js';
import { resolveFirstCommand } from './launch-files.js';
import { formatHandoffPath } from './launch-script.js';
import { openTarget } from './opener.js';
import { createPromptHandoff, type HandoffPromptRequest } from './prompt-handoff.js';

/** Devin's native route for a new editable draft in Agents view. */
const DEVIN_AGENTS_DRAFT_URL = 'devin://agents/new';

/** Query key consumed by Devin's new-draft handler. */
const DEVIN_DRAFT_PROMPT_PARAM = 'prompt';

/** Encoded URL budget with room for the Windows opener's command and quoting. */
const DEVIN_DRAFT_URL_LIMIT = 7500;

/** File references are absolute because the user chooses a workspace in Agents view. */
const DEVIN_AGENTS_PATH_STYLES = { pathStyle: 'absolute', artifactPathStyle: 'absolute' };

/**
 * Encode a draft for the native Agents view link.
 *
 * Boundary: Devin decodes the whole URI query before parsing its parameters. Encode the value before
 * handing it to URLSearchParams so characters such as `&` and `+` are still part of the draft.
 * @param prompt Full editable text. Ill-formed UTF-16 is replaced with the standard UTF-8 replacement character.
 * @returns Encoded local app URL.
 */
export function buildDevinAgentsDraftLink(prompt: string) {
    const url = new URL(DEVIN_AGENTS_DRAFT_URL);
    url.searchParams.set(DEVIN_DRAFT_PROMPT_PARAM, encodeURIComponent(Buffer.from(prompt, 'utf8').toString('utf8')));
    return url.toString();
}

/**
 * Check whether a draft fits in the native opener argument.
 * @param prompt Editable text to put in the link.
 * @returns True when the encoded URL fits the portable budget.
 */
function fitsDevinDraftLink(prompt: string) {
    return buildDevinAgentsDraftLink(prompt).length <= DEVIN_DRAFT_URL_LIMIT;
}

/**
 * Validate the Desktop draft options before either view can be opened.
 * @param config Trusted developer options. Omitted `view` uses Agents view and omitted `submit` leaves a draft.
 * @returns Setup error for an unsupported mode, or undefined when the adapter can send.
 */
function devinDesktopConfigError(config: Record<string, unknown>) {
    if (config.view !== undefined && config.view !== 'agents' && config.view !== 'ide')
        return DEVIN_DESKTOP_ERRORS.view;
    if (config.submit === true)
        return DEVIN_DESKTOP_ERRORS.submit;
    return undefined;
}

/** Trusted project output directory and progress callback supplied by the send route. */
type DevinDesktopContext = {
    projectRoot: string,
    outputDir: string,
    emit: (event: { type: string, text: string }) => void,
    targetSession?: { id: string } | null,
};

/**
 * Create the opt-in Devin Desktop draft adapter.
 *
 * Boundary: the default native link lets Devin reuse its Agents window. Explicit `view: "ide"` uses the
 * project-scoped extension bridge. Both leave the text for the user to send.
 *
 * @param config Trusted `agents.devinIde` options. An unsupported option fails before app launch.
 * @param openDraft Local protocol opener. Tests substitute a recorder without opening the application.
 * @returns Registered adapter for the selected Devin Desktop view.
 */
export function createDevinIdeAdapter(config: Record<string, unknown> = {}, openDraft = openTarget) {
    const configError = devinDesktopConfigError(config);
    if (config.view === 'ide' && !configError)
        return createCascadeIdeAdapter(DEVIN_IDE_SPEC, config);
    return {
        name: DEVIN_IDE_SPEC.adapterId,
        sessionsEnabled: false,
        /**
         * Check configuration and find the installed Desktop CLI without opening a window.
         * @returns Availability and an installation or configuration hint when unavailable.
         */
        async isAvailable() {
            if (configError)
                return { available: false, reason: configError };
            const command = await resolveFirstCommand(resolveCascadeIdeCommandCandidates(DEVIN_IDE_SPEC, config));
            return command ? { available: true } : { available: false, reason: cascadeIdeMissingMessage(DEVIN_IDE_SPEC, config) };
        },
        /**
         * Hand off a new draft to Devin's Agents view, saving oversize context inside the project.
         * @param request Validated intent and handoff identifiers. Missing source paths cannot yield source references.
         * @param context Trusted inspector output and progress. Existing sessions cannot receive this draft.
         * @returns The dispatch result and the handoff file path when the draft points to a saved request.
         */
        async send(request: HandoffPromptRequest, context: DevinDesktopContext) {
            const events: { type: string, text: string }[] = [];
            const report = (type: string, text: string) => {
                const event = { type, text };
                events.push(event);
                context.emit(event);
            };
            report('started', 'Opening Devin Desktop');
            try {
                if (configError)
                    throw new Error(configError);
                if (context.targetSession)
                    throw new Error('Devin does not support sending to an existing session');

                const handoff = createPromptHandoff(request, context, DEVIN_AGENTS_PATH_STYLES, report);
                if (!fitsDevinDraftLink(handoff.state.prompt)) {
                    handoff.toPointer();
                    const handoffPath = handoff.state.writtenPromptPath;
                    if (!handoff.fitIntent(fitsDevinDraftLink) && handoffPath)
                        handoff.state.prompt = formatHandoffPath(handoffPath, undefined, 'absolute');
                    if (!fitsDevinDraftLink(handoff.state.prompt))
                        throw new Error(DEVIN_DESKTOP_ERRORS.draftLink);
                }
                await openDraft({}, buildDevinAgentsDraftLink(handoff.state.prompt));
                const output = `Opened the Devin Desktop Agents draft link.${handoff.note()}`;
                report('completed', output);
                return { ok: true, agent: DEVIN_IDE_SPEC.adapterId, requestId: request.id, events, output, writtenPromptPath: handoff.state.writtenPromptPath };
            }
            catch (err) {
                const error = err instanceof Error ? err.message : String(err);
                report('failed', error);
                return { ok: false, agent: DEVIN_IDE_SPEC.adapterId, requestId: request.id, events, error };
            }
        },
    };
}
