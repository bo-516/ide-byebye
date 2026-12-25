import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    cascadeIdeBridgePaths,
    discardCascadeIdeBridgeRequest,
    installCascadeIdeBridge,
    readCascadeIdeBridgeAck,
    writeCascadeIdeBridgeRequest,
} from './cascade-ide-bridge-files.js';
import {
    findCascadeIdeExtensionHostPid,
    restartCascadeIdeExtensionHost,
    type CascadeBridgeHostHooks,
} from './cascade-ide-bridge-host.js';
import {
    sameFilesystemPath,
    safeBridgeRequestId,
} from './antigravity-ide-bridge.js';
import type { CascadeIdeSpec } from './cascade-ide-spec.js';

export {
    cascadeIdeBridgeExtensionDir,
    cascadeIdeBridgePaths,
    installCascadeIdeBridge,
    readCascadeIdeBridgeAck,
    writeCascadeIdeBridgeRequest,
} from './cascade-ide-bridge-files.js';

/** How long a window heartbeat stays fresh enough to skip an extension-host restart. */
const HEARTBEAT_TTL_MS = 20000;
/** Bridge request poll interval while waiting for the IDE ack. */
const ACK_POLL_MS = 200;

/**
 * Whether a live bridge heartbeat already lists this folder.
 *
 * Boundary: a heartbeat older than {@link HEARTBEAT_TTL_MS} or whose pid is dead does not count.
 * Path comparison follows {@link sameFilesystemPath}.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {string} workspacePath Folder opened in the IDE.
 * @param {{ home?: string, now?: number, pidAlive?: (pid: number) => boolean }} [options] Clock and pid probe.
 * @returns {boolean} True when the extension is running in that window.
 */
export function cascadeIdeBridgeIsRunning(spec: CascadeIdeSpec, workspacePath: string, options: { home?: string, now?: number, pidAlive?: (pid: number) => boolean } = {}) {
    const dir = cascadeIdeBridgePaths(spec, options.home).windows;
    let names: string[];
    try {
        names = fs.readdirSync(dir);
    }
    catch {
        return false;
    }
    const now = options.now ?? Date.now();
    const pidAlive = options.pidAlive ?? ((pid: number) => {
        try {
            process.kill(pid, 0);
            return true;
        }
        catch {
            return false;
        }
    });
    for (const name of names) {
        if (!name.endsWith('.json'))
            continue;
        try {
            const beat = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
            if (!beat || now - Number(beat.at) > HEARTBEAT_TTL_MS || !pidAlive(Number(beat.pid)))
                continue;
            if ((beat.folders ?? []).some((folder: string) => sameFilesystemPath(folder, workspacePath)))
                return true;
        }
        catch {
            // Ignore a half-written heartbeat.
        }
    }
    return false;
}

/**
 * Poll until the ack exists or the deadline passes.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {string} id Request id.
 * @param {number} timeoutMs Maximum wait.
 * @param {string} home User home directory.
 * @returns {Promise<{ id: string, ok: boolean, error?: string } | null>} Ack, or null on timeout.
 */
function waitForAck(spec: CascadeIdeSpec, id: string, timeoutMs: number, home: string): Promise<{ id: string, ok: boolean, error?: string } | null> {
    const deadline = Date.now() + timeoutMs;
    return new Promise((resolve) => {
        const poll = () => {
            const ack = readCascadeIdeBridgeAck(spec, id, home);
            if (ack)
                resolve(ack);
            else if (Date.now() >= deadline)
                resolve(null);
            else
                setTimeout(poll, ACK_POLL_MS);
        };
        poll();
    });
}

/**
 * Finish from an ack, or throw when the IDE never applied the prompt.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {{ id: string, ok: boolean, error?: string } | null} ack Ack from the extension.
 * @param {string} id Request id.
 * @param {string} home User home directory.
 * @returns {void}
 */
function finishAck(spec: CascadeIdeSpec, ack: { id: string, ok: boolean, error?: string } | null, id: string, home: string) {
    if (!ack) {
        discardCascadeIdeBridgeRequest(spec, id, home);
        throw new Error(`${spec.displayName} opened the folder, but the chat input did not accept the prompt. Reload that IDE window and try again.`);
    }
    if (!ack.ok) {
        discardCascadeIdeBridgeRequest(spec, id, home);
        throw new Error(ack.error || `${spec.displayName} rejected the chat input prompt.`);
    }
}

/**
 * Open the IDE folder and hand its bridge an encoded composer action.
 *
 * Boundary: publish Devin's request after opening so a different focused window cannot claim it during launch.
 * Reuse an active extension, or restart only the matching extension host if it has not loaded the bridge yet.
 * When the host cannot be identified, the ack wait reports a failure rather than restarting a different window.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {{ id: string, workspacePath: string, argument: string, home?: string, openWorkspace: () => Promise<void>, hooks?: CascadeBridgeHostHooks & { pidAlive?: (pid: number) => boolean } }} input Delivery inputs.
 * @returns {Promise<void>} Resolves when the IDE ack says the action was delivered.
 */
export async function deliverCascadeIdePrompt(spec: CascadeIdeSpec, input: {
    id: string,
    workspacePath: string,
    argument: string,
    home?: string,
    openWorkspace: () => Promise<void>,
    hooks?: CascadeBridgeHostHooks & { pidAlive?: (pid: number) => boolean },
}) {
    const home = input.home ?? os.homedir();
    const id = safeBridgeRequestId(input.id);
    const hooks = input.hooks ?? {};
    const running = () => cascadeIdeBridgeIsRunning(spec, input.workspacePath, { home, pidAlive: hooks.pidAlive });
    installCascadeIdeBridge(spec, home);
    if (spec.composer) {
        await input.openWorkspace();
        writeCascadeIdeBridgeRequest(spec, { ...input, id, home });
    }
    else {
        writeCascadeIdeBridgeRequest(spec, { ...input, id, home });
        try {
            await input.openWorkspace();
        }
        catch (err) {
            discardCascadeIdeBridgeRequest(spec, id, home);
            throw err;
        }
    }
    let ack = await waitForAck(spec, id, running() ? 15000 : 2000, home);
    if (ack)
        return finishAck(spec, ack, id, home);
    if (!running()) {
        const deadline = Date.now() + 8000;
        let pid: number | null = null;
        while (!pid && !ack && Date.now() < deadline) {
            pid = findCascadeIdeExtensionHostPid(spec, input.workspacePath, hooks);
            if (!pid)
                ack = await waitForAck(spec, id, 400, home);
        }
        if (!ack && pid)
            restartCascadeIdeExtensionHost(spec, pid, hooks);
    }
    if (!ack)
        ack = await waitForAck(spec, id, 20000, home);
    finishAck(spec, ack, id, home);
}
