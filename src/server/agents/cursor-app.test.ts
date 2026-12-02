import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildCursorAppDeepLink, buildCursorAppFilePrompt, createCursorAppAdapter, resolveCursorAppWorkspace } from './cursor-app.js';
import { prepareWorkspacePrompt } from './workspace-prompt.js';

test('buildCursorAppDeepLink builds Cursor prompt route with optional routing params', () => {
    const url = new URL(buildCursorAppDeepLink({
        prompt: 'make this the primary button & add loading',
        workspace: 'ai-inspector',
        mode: 'agent',
    }));

    assert.equal(url.protocol, 'cursor:');
    assert.equal(url.hostname, 'anysphere.cursor-deeplink');
    assert.equal(url.pathname, '/prompt');
    assert.equal(url.searchParams.get('text'), 'make this the primary button & add loading');
    assert.equal(url.searchParams.get('workspace'), 'ai-inspector');
    assert.equal(url.searchParams.get('mode'), 'agent');
});

test('resolveCursorAppWorkspace uses explicit workspace, false opt-out, then git-aware default', () => {
    assert.equal(resolveCursorAppWorkspace(
        { workspace: 'frontend' },
        { projectRoot: '/tmp/project' },
    ), 'frontend');
    assert.equal(resolveCursorAppWorkspace(
        { workspace: false },
        { projectRoot: '/tmp/project' },
    ), undefined);

    // Explicit cursorApp.projectRoot pins the name to that folder (no git walk).
    assert.equal(resolveCursorAppWorkspace(
        { projectRoot: 'fixtures/app' },
        { projectRoot: '/tmp/vite-root' },
    ), path.basename(path.resolve('fixtures/app')));

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-inspector-cursor-ws-'));
    try {
        const repo = path.join(tmp, 'ai-inspector');
        const runDir = path.join(repo, 'demo', 'vue');
        fs.mkdirSync(runDir, { recursive: true });
        fs.mkdirSync(path.join(repo, '.git'));
        assert.equal(resolveCursorAppWorkspace({}, { projectRoot: runDir }), 'ai-inspector');

        // No git: fall back to the run directory basename (incl. .code-workspace stem).
        const bare = path.join(tmp, 'workspaces', 'example.code-workspace');
        fs.mkdirSync(bare, { recursive: true });
        assert.equal(resolveCursorAppWorkspace({}, { projectRoot: bare }), 'example');
    }
    finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('buildCursorAppFilePrompt includes refs, handoff file, and intent', () => {
    const prompt = buildCursorAppFilePrompt({
        projectRoot: '/tmp/project',
        selection: { line: 4 },
        source: {
            filePath: '/tmp/project/src/Button.jsx',
            selectedNodeRange: { startLine: 4, endLine: 8 },
        },
        intent: 'please keep working on this button',
    }, '/tmp/project/.intent-inspector/requests/request.md');

    assert.equal(
        prompt,
        '@src/Button.jsx #4-8\n/tmp/project/.intent-inspector/requests/request.md\n\nplease keep working on this button\n',
    );
});

test('IDE delivery preserves the route prompt in its original directory and honors path styles after rebasing', () => {
    const projectRoot = path.resolve('/demo/dir1');
    const filePath = path.join(projectRoot, 'app.jsx');
    const request = { projectRoot, selection: { line: 1 }, source: { filePath }, intent: 'Update' };
    const context = { projectRoot, prompt: 'Original route prompt', promptPathStyles: { pathStyle: 'absolute' as const } };
    assert.equal(prepareWorkspacePrompt(request, context, projectRoot).prompt, context.prompt);
    assert.equal(prepareWorkspacePrompt(request, context, path.dirname(projectRoot)).prompt,
        `@${filePath.split(path.sep).join('/')} #1\n\nUpdate\n`);
});

test('Cursor direct and file delivery identify a nested package under the selected workspace', async (t) => {
    const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cursor-workspace-')));
    const projectRoot = path.join(repo, 'dir1');
    const outputDir = path.join(projectRoot, '.intent-inspector');
    const record = path.join(repo, 'opened.txt');
    const recorder = path.join(repo, 'record.mjs');
    const request = {
        id: 'cursor-test',
        createdAt: '2026-01-01T00:00:00Z',
        agent: 'cursor-app',
        applyMode: 'edit',
        pageUrl: '',
        projectRoot,
        selection: { file: 'app.jsx', line: 1, column: 1 },
        intent: 'Edit this',
        source: { filePath: path.join(projectRoot, 'app.jsx'), selectedNodeRange: { startLine: 1, endLine: 20 } },
        screenshot: { filePath: path.join(outputDir, 'screen.webp') },
    };
    t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
    fs.mkdirSync(projectRoot);
    fs.mkdirSync(path.join(repo, '.git'));
    fs.writeFileSync(recorder, "import fs from 'node:fs'; fs.writeFileSync(process.argv[2], process.argv[3]);");
    for (const promptMode of ['direct', 'file']) {
        const adapter = createCursorAppAdapter({
            openCommand: process.execPath,
            openArgs: [recorder, record],
            promptMode,
            ...(promptMode === 'file' ? { projectRoot: repo } : {}),
        });
        const result = await adapter.send(request, {
            projectRoot,
            outputDir,
            emit: () => {},
            prompt: '@app.jsx #1-20',
            promptPathStyles: { artifactPathStyle: 'relative' },
        });
        assert.equal(result.ok, true);
        const url = new URL(fs.readFileSync(record, 'utf8'));
        const expected = '@dir1/app.jsx #1-20\n@dir1/.intent-inspector/screen.webp\n';
        assert.equal(url.searchParams.get('workspace'), path.basename(repo));
        assert.ok(url.searchParams.get('text')?.startsWith(expected));
        if (promptMode === 'file') {
            assert.ok(result.writtenPromptPath);
            assert.ok(fs.readFileSync(result.writtenPromptPath, 'utf8').includes(`## Prompt\n\n${expected}`));
        }
    }
});
