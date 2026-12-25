/**
 * Build `dist/` before `npm test` when the published bundle is missing or older than `src/`.
 *
 * Purpose: demo configs import `../../dist/...`, never TypeScript source. The matrix and the unit
 * suite both load that bundle. Both browser distributions must exist and the build must include
 * current source files and standalone helpers.
 *
 * Boundary: invokes the package `build` script (clean `tsc` + client bundle). Does not watch.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distIndex = path.join(packageRoot, 'dist', 'index.js');
const distClient = path.join(packageRoot, 'dist', 'client.js');
/** Public browser entry required even when the plugin bundle already exists. */
const standalone = path.join(packageRoot, 'dist', 'standalone.js');
const srcDir = path.join(packageRoot, 'src');

/**
 * Newest mtime under `dir`, in milliseconds. Missing directories return 0.
 *
 * @param {string} dir Absolute directory.
 * @returns {number} Max `mtimeMs`, or 0 when `dir` does not exist.
 */
function newestMtime(dir) {
    if (!fs.existsSync(dir))
        return 0;
    let max = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory())
            max = Math.max(max, newestMtime(full));
        else if (entry.isFile())
            max = Math.max(max, fs.statSync(full).mtimeMs);
    }
    return max;
}

const missing = !fs.existsSync(distClient) || !fs.existsSync(standalone) || !fs.existsSync(distIndex);
const stale = !missing && Math.max(newestMtime(srcDir), newestMtime(path.join(packageRoot, 'scripts', 'standalone'))) > fs.statSync(distIndex).mtimeMs;
if (!missing && !stale)
    process.exit(0);

console.log(`[test] ${missing ? 'browser bundle missing' : 'src/ is newer than dist/index.js'} — npm run build`);
const build = spawnSync('npm', ['run', 'build'], {
    cwd: packageRoot,
    stdio: 'inherit',
    env: process.env,
});
if ((build.status ?? 1) !== 0)
    process.exit(build.status ?? 1);
if (!fs.existsSync(distClient) || !fs.existsSync(standalone)) {
    console.error('[test] build finished but a generated bundle is still missing');
    process.exit(1);
}
