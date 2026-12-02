import path from 'node:path';
import { normalizeScopePath } from './sessions/project-scope.js';

/**
 * Purpose: shorten a resolved target only when its path begins with the root's directory segments.
 * Boundary: uses host path semantics, including drive and UNC roots. This pure formatter performs no I/O.
 *
 * @param file Absolute file path to compare.
 * @param root Absolute working directory. Callers resolve filesystem aliases before calling when needed.
 * @returns Relative path for a descendant, or undefined for the root itself, a sibling or a different volume.
 */
export function relativeRefPath(file: string, root: string): string | undefined {
    const relative = path.relative(root, file);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))
        return undefined;
    return relative.split(path.sep).join('/');
}

/**
 * Purpose: format a validated file for a source link, an attachment or a handoff prompt.
 * Boundary: relative references resolve from the receiving agent's working directory. Real paths make filesystem
 * aliases comparable. Absolute output preserves the caller's path spelling and always uses forward slashes.
 *
 * @param filePath Server-resolved file path. A missing file path is invalid. Relative inputs resolve from Node's cwd.
 * @param projectRoot Receiving agent's working directory. An absent root leaves the reference absolute.
 * @param pathStyle Pass absolute to retain the full path even for a descendant.
 * @returns File path for use in a prompt, without any link markers or line numbers.
 */
export function formatRefPath(filePath: string | undefined, projectRoot: string | undefined, pathStyle: 'relative' | 'absolute') {
    if (!filePath)
        throw new TypeError('A prompt reference requires a file path');
    const file = path.resolve(filePath);
    if (pathStyle === 'relative' && projectRoot) {
        const relative = relativeRefPath(normalizeScopePath(file), normalizeScopePath(projectRoot));
        if (relative !== undefined)
            return relative;
    }
    return file.split(path.sep).join('/');
}
