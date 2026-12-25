import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { safeBridgeRequestId } from './antigravity-ide-bridge.js';
import {
    buildCascadeIdeBridgeExtensionPackage,
    buildCascadeIdeBridgeExtensionSource,
} from './cascade-ide-bridge-extension.js';
import type { CascadeIdeSpec } from './cascade-ide-spec.js';

/**
 * Directories the bridge and the IDE extension share.
 *
 * Boundary: everything stays under `~/<dataDir>/<bridgeDir>`. A relative `home` is resolved. The
 * extension reads the same paths from `os.homedir()`, so a mismatched `home` makes the IDE ignore
 * the request.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {string} [home=os.homedir()] User home directory.
 * @returns {{ root: string, requests: string, acks: string, windows: string }} Absolute directories.
 */
export function cascadeIdeBridgePaths(spec: CascadeIdeSpec, home = os.homedir()) {
    const root = path.join(path.resolve(home), spec.dataDirName, spec.bridgeDirName);
    return {
        root,
        requests: path.join(root, 'requests'),
        acks: path.join(root, 'acks'),
        windows: path.join(root, 'windows'),
    };
}

/**
 * Folder the IDE scans for user extensions.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {string} [home=os.homedir()] User home directory.
 * @returns {string} Absolute extension directory for this bridge version.
 */
export function cascadeIdeBridgeExtensionDir(spec: CascadeIdeSpec, home = os.homedir()) {
    return path.join(path.resolve(home), spec.dataDirName, 'extensions', spec.extensionDirName);
}

/**
 * Whether `file` already contains `expected`.
 *
 * @param {string} file Absolute path.
 * @param {string} expected Desired contents.
 * @returns {boolean} True when the file matches.
 */
function sameFile(file: string, expected: string) {
    try {
        return fs.readFileSync(file, 'utf8') === expected;
    }
    catch {
        return false;
    }
}

/**
 * Install or refresh the bridge extension under the IDE's user extensions directory.
 *
 * Boundary: writes only `extension.js` and `package.json` inside {@link cascadeIdeBridgeExtensionDir}.
 * An unchanged install is left untouched. This does not reload an already-running extension host.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {string} [home=os.homedir()] User home directory.
 * @returns {{ dir: string, updated: boolean }} Install location and whether files changed.
 */
export function installCascadeIdeBridge(spec: CascadeIdeSpec, home = os.homedir()) {
    const dir = cascadeIdeBridgeExtensionDir(spec, home);
    fs.mkdirSync(dir, { recursive: true });
    const packagePath = path.join(dir, 'package.json');
    const extensionPath = path.join(dir, 'extension.js');
    const updated = !sameFile(packagePath, buildCascadeIdeBridgeExtensionPackage(spec))
        || !sameFile(extensionPath, buildCascadeIdeBridgeExtensionSource(spec));
    if (updated) {
        fs.writeFileSync(packagePath, buildCascadeIdeBridgeExtensionPackage(spec));
        fs.writeFileSync(extensionPath, buildCascadeIdeBridgeExtensionSource(spec));
    }
    return { dir, updated };
}

/**
 * Write the prompt request the extension will hand to the chat panel.
 *
 * Boundary: the file name is only {@link safeBridgeRequestId}. `argument` is the pre-encoded
 * `SendActionToChatPanelRequest` JSON string — stored as data and passed to `executeCommand` by the
 * extension, never evaluated.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {{ id: string, workspacePath: string, argument: string, home?: string, now?: number }} input Request fields.
 * @returns {string} Absolute request path.
 */
export function writeCascadeIdeBridgeRequest(spec: CascadeIdeSpec, input: { id: string, workspacePath: string, argument: string, home?: string, now?: number }) {
    const paths = cascadeIdeBridgePaths(spec, input.home);
    fs.mkdirSync(paths.requests, { recursive: true });
    const id = safeBridgeRequestId(input.id);
    const target = path.join(paths.requests, `${id}.json`);
    const body = {
        id,
        workspacePath: path.resolve(input.workspacePath),
        argument: String(input.argument ?? ''),
        createdAt: input.now ?? Date.now(),
    };
    fs.writeFileSync(target, JSON.stringify(body), { mode: 0o600 });
    return target;
}

/**
 * Read a bridge ack file.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {string} id Request id.
 * @param {string} [home] User home directory.
 * @returns {{ id: string, ok: boolean, error?: string } | null} Ack, or null when it is not written yet.
 */
export function readCascadeIdeBridgeAck(spec: CascadeIdeSpec, id: string, home = os.homedir()) {
    const file = path.join(cascadeIdeBridgePaths(spec, home).acks, `${safeBridgeRequestId(id)}.json`);
    try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!parsed || typeof parsed.ok !== 'boolean')
            return null;
        return parsed;
    }
    catch {
        return null;
    }
}

/**
 * Delete a request file so a later extension start does not apply a stale prompt.
 *
 * @param {CascadeIdeSpec} spec Product spec.
 * @param {string} id Request id.
 * @param {string} home User home directory.
 */
export function discardCascadeIdeBridgeRequest(spec: CascadeIdeSpec, id: string, home: string) {
    const safe = safeBridgeRequestId(id);
    const dir = cascadeIdeBridgePaths(spec, home).requests;
    fs.rmSync(path.join(dir, `${safe}.json`), { force: true });
    fs.rmSync(path.join(dir, `${safe}.json.processing`), { force: true });
}
