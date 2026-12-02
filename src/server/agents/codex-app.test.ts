import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildCodexAppThreadDeepLink, createCodexAppAdapter, resolveCodexAppProjectRoot } from './codex-app.js';
import { buildCodexAppPrompt } from './codex-app-prompt.js';

test('buildCodexAppPrompt uses markdown file links for code references', () => {
    const prompt = buildCodexAppPrompt({
        projectRoot: '/tmp/project',
        selection: { line: 2 },
        source: {
            filePath: '/tmp/project/AGENTS.md',
            selectedNodeRange: { startLine: 2, endLine: 3 },
        },
        intent: 'what does this say',
    });

    assert.equal(prompt, '[AGENTS.md #2-3](AGENTS.md#2-#3)\n\nwhat does this say\n');
});

test('buildCodexAppPrompt rewrites inline at-mention labels without duplicating them', () => {
    const prompt = buildCodexAppPrompt({
        projectRoot: '/tmp/project',
        selection: { line: 2 },
        source: {
            filePath: '/tmp/project/AGENTS.md',
            selectedNodeRange: { startLine: 2, endLine: 3 },
        },
        intent: 'explain @AGENTS.md #2-3',
    });

    assert.equal(prompt, 'explain [AGENTS.md #2-3](AGENTS.md#2-#3)\n');
});

test('buildCodexAppPrompt keeps only refs not already present in the intent header', () => {
    const prompt = buildCodexAppPrompt({
        projectRoot: '/tmp/project',
        selection: { line: 10 },
        source: {
            filePath: '/tmp/project/src/Hero.jsx',
            selectedNodeRange: { startLine: 10, endLine: 12 },
        },
        references: [
            {
                selection: { line: 110 },
                source: {
                    filePath: '/tmp/project/src/Projects.jsx',
                    selectedNodeRange: { startLine: 110, endLine: 131 },
                },
            },
        ],
        intent: 'hello @src/Projects.jsx #110-131',
    });

    assert.equal(prompt, '[src/Hero.jsx #10-12](src/Hero.jsx#10-#12)\n\nhello [src/Projects.jsx #110-131](src/Projects.jsx#110-#131)\n');
});

test('buildCodexAppPrompt rewrites inline webp screenshot refs without duplicating them', () => {
    const prompt = buildCodexAppPrompt({
        projectRoot: '/tmp/project',
        screenshots: [
            { filePath: '/tmp/project/.intent-inspector/screenshots/shwf3fq.webp' },
        ],
        intent: 'take a look at @.intent-inspector/screenshots/shwf3fq.webp',
    });

    assert.equal(prompt, 'take a look at [.intent-inspector/screenshots/shwf3fq.webp](.intent-inspector/screenshots/shwf3fq.webp)\n');
});

test('resolveCodexAppProjectRoot prefers configured projectRoot', () => {
    const resolved = resolveCodexAppProjectRoot(
        { projectRoot: 'fixtures/app' },
        { projectRoot: '/tmp/vite-root' },
    );

    assert.equal(resolved, path.resolve('fixtures/app'));
});

test('buildCodexAppThreadDeepLink opens the thread and prefills the prompt', () => {
    const url = new URL(buildCodexAppThreadDeepLink({
        threadId: '01a0d2e5-6e44-7b51-b736-be5fef078a2e',
        prompt: 'hello world',
    }));
    assert.equal(url.protocol, 'codex:');
    assert.equal(url.host, 'threads');
    assert.equal(url.pathname, '/01a0d2e5-6e44-7b51-b736-be5fef078a2e');
    assert.equal(url.searchParams.get('prompt'), 'hello world');
});

test('buildCodexAppThreadDeepLink rejects an id that is not a UUID', () => {
    assert.throws(() => buildCodexAppThreadDeepLink({ threadId: '../etc/passwd', prompt: 'x' }), /Invalid Codex thread id/);
});

test('resolveCodexAppProjectRoot falls back to context projectRoot for blank config', () => {
    const resolved = resolveCodexAppProjectRoot(
        { projectRoot: '   ' },
        { projectRoot: '/tmp/vite-root' },
    );

    assert.equal(resolved, '/tmp/vite-root');
});

test('Codex drafts and handoffs resolve references from the opened folder or selected thread', async (t) => {
    const demo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-prompt-root-')));
    const inspector = path.join(demo, 'dir1');
    const source = path.join(inspector, 'app.jsx');
    const captured = path.join(demo, 'url.txt');
    const session = { id: '01a0d2e5-6e44-7b51-b736-be5fef078a2e', cwd: path.join(demo, 'dir2') };
    const request = {
        id: 'pick', createdAt: new Date(), projectRoot: inspector, intent: 'update @app.jsx #1-20',
        selection: { file: source, line: 1, column: 1 },
        source: { filePath: source, selectedNodeRange: { startLine: 1, endLine: 20 } },
    };
    const context = { emit: () => {}, projectRoot: inspector, outputDir: path.join(inspector, '.intent-inspector'), prompt: '@app.jsx #1-20' };
    const config = {
        projectRoot: demo, openCommand: process.execPath,
        openArgs: ['--input-type=module', '-e', "import fs from 'node:fs'; fs.writeFileSync(process.argv[1], process.argv[2])", captured],
    };
    t.after(() => fs.rmSync(demo, { recursive: true, force: true }));
    for (const dir of [inspector, session.cwd]) {
        fs.mkdirSync(dir);
        fs.writeFileSync(path.join(dir, 'app.jsx'), '');
    }

    const adapter = createCodexAppAdapter(config);
    assert.equal((await adapter.send(request, context)).ok, true);
    const draft = new URL(fs.readFileSync(captured, 'utf8'));
    assert.equal(draft.searchParams.get('path'), demo);
    assert.equal(draft.searchParams.get('prompt'), 'update [dir1/app.jsx #1-20](dir1/app.jsx#1-#20)\n');

    assert.equal((await adapter.send(request, { ...context, targetSession: session })).ok, true);
    const thread = new URL(fs.readFileSync(captured, 'utf8'));
    const absolute = source.split(path.sep).join('/');
    assert.equal(thread.searchParams.get('prompt'), `update [${absolute} #1-20](${absolute}#1-#20)\n`);

    const handoff = await createCodexAppAdapter({ ...config, promptMode: 'file' }).send(request, context);
    assert.ok('writtenPromptPath' in handoff && handoff.writtenPromptPath);
    const pointer = new URL(fs.readFileSync(captured, 'utf8')).searchParams.get('prompt');
    assert.ok(pointer?.includes('update [dir1/app.jsx #1-20](dir1/app.jsx#1-#20)'));
    assert.ok(fs.readFileSync(handoff.writtenPromptPath, 'utf8').includes('## Prompt\n\nupdate @dir1/app.jsx #1-20\n'));
});
