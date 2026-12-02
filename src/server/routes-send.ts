import type { ServerResponse } from 'node:http';
import { resolvePromptPathStyleOptions } from './config.js';
import { resolveComponentState } from './component-state.js';
import { cleanupInspectorArtifacts } from './output-cleanup.js';
import { buildIntentRequest, resolveSelection, type IntentPayload } from './pipeline.js';
import { buildPrompt } from './prompt.js';
import { sendJson } from './routes-http.js';
import { gateSendTarget } from './routes-sessions.js';
import type { InspectorRouteDeps } from './routes-types.js';
import { saveScreenshotPayloads, saveRecordingPayloads } from './screenshot.js';

/**
 * Deliver an authenticated send request to its selected agent.
 * Boundary: resolve page-supplied paths under the inspector root and revalidate the target before writing artifacts.
 * An adapter can use the target cwd and the supplied path styles to format references for the receiving session.
 * @param payload Parsed page input. Missing or invalid selections fail before delivery.
 * @param res HTTP response for status and adapter events.
 * @param deps Trusted inspector root, output directory, options and registered adapters.
 * @returns Resolves after sending the success or failure response.
 */
export async function handleSend(payload: IntentPayload, res: ServerResponse, deps: InspectorRouteDeps) {
    const { options, registry, sessionStore, logger } = deps;
    try {
        // A target is revalidated before screenshots, launchers, or app opens. No target keeps today's path.
        const targetGate = await gateSendTarget(payload, deps);
        if (targetGate.blocked) {
            sendJson(res, 200, targetGate.body);
            return;
        }
        if (!registry.has(payload.agent)) {
            throw new Error(`Agent "${payload.agent}" is not enabled`);
        }
        // Age out old handoffs only. This send's file does not exist yet, and a recent one stays for the agent.
        cleanupInspectorArtifacts(deps.outputDirAbs, deps.projectRoot);
        const resolved = resolveSelection(payload, deps.projectRoot, options);
        const request = buildIntentRequest(payload, resolved, deps.projectRoot, options);
        request.screenshots = saveScreenshotPayloads(payload.screenshots ?? (payload.screenshot ? [payload.screenshot] : undefined), request, deps.outputDirAbs);
        request.screenshot = request.screenshots?.[0];
        request.recordings = saveRecordingPayloads(payload.recordings, request, deps.outputDirAbs);
        request.componentState = resolveComponentState(payload.componentState, deps.projectRoot);
        const promptPathStyles = resolvePromptPathStyleOptions(options);
        const prompt = buildPrompt(request, promptPathStyles);
        const events: unknown[] = [];
        const context = {
            projectRoot: deps.projectRoot,
            outputDir: deps.outputDirAbs,
            prompt,
            promptPathStyles,
            sessionStore,
            logger,
            emit: (event: unknown) => events.push(event),
            ...(targetGate.session ? { targetSession: targetGate.session } : {}),
        };
        logger.audit({
            kind: 'send',
            requestId: request.id,
            agent: request.agent,
            applyMode: request.applyMode,
            file: request.selection.file,
            line: request.selection.line,
        });
        const adapter = registry.get(payload.agent);
        const availability = await adapter.isAvailable();
        if (!availability.available) {
            const reason = availability.reason ?? `Agent "${payload.agent}" is currently unavailable`;
            logger.audit({
                kind: 'result',
                requestId: request.id,
                agent: request.agent,
                ok: false,
                error: reason,
            });
            sendJson(res, 200, {
                ok: false,
                agent: payload.agent,
                requestId: request.id,
                events: [{ type: 'failed', text: reason }],
                error: reason,
            });
            return;
        }
        const result = await adapter.send(request, context);
        // Merge any events the adapter emitted but didn't include.
        const merged = {
            ...result,
            events: result.events && result.events.length ? result.events : events,
        };
        logger.audit({
            kind: 'result',
            requestId: request.id,
            agent: result.agent,
            ok: result.ok,
            error: result.error,
        });
        sendJson(res, 200, merged);
    }
    catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        logger.error('send failed:', error);
        sendJson(res, 200, {
            ok: false,
            agent: payload?.agent,
            requestId: '',
            error,
        });
    }
}
