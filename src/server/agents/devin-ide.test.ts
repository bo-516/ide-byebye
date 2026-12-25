import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { buildDevinAgentsDraftLink, createDevinIdeAdapter } from './devin-ide.js';

/** The Windows shell command length ceiling the native draft URL must stay under. */
const WINDOWS_OPENER_LIMIT = 8191;

/**
 * Read a prompt the same way as the installed Devin Desktop URL handler.
 * @param link Full protocol URL. A value with only one encoding loses delimiters during parsing.
 * @returns Draft text, or null when the prompt parameter is absent.
 */
function decodeDevinDraft(link: string) {
    const { search } = new URL(link);
    return new URLSearchParams(decodeURIComponent(search.slice(1))).get('prompt');
}

/**
 * Build a resolved request in a temporary inspector project without launching a desktop app.
 * @param t Cleans up the project after the test finishes.
 * @param intent The request text to send as a draft.
 * @returns The request, server context, and captured opener parameters.
 */
function draftFixture(t: TestContext, intent: string) {
    const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'devin-ide-test-')));
    const outputDir = path.join(projectRoot, '.intent-inspector');
    const filePath = path.join(projectRoot, 'src', 'App.tsx');
    const request = {
        id: 'test-request',
        createdAt: '2026-12-10T10:00:00.000Z',
        agent: 'devin-ide',
        applyMode: 'prompt-only',
        pageUrl: 'http://localhost:5300/',
        intent,
        projectRoot,
        selection: { file: 'src/App.tsx', line: 7, column: 2 },
        source: { filePath, selectedNodeRange: { startLine: 7, endLine: 8 } },
    };
    const context = { emit: () => {}, outputDir, projectRoot, prompt: 'route-rendered prompt' };
    const opened: string[] = [];
    t.after(() => fs.rmSync(projectRoot, { recursive: true, force: true }));
    return { request, context, opened, sourceRef: `@${filePath.split(path.sep).join('/')} #7-8` };
}

test('Devin native draft round-trips text through URI decoding and query parsing', () => {
    const prompt = '保留 `a+b & c=d`、# 和 %2F\n下一行 🙂';
    const link = buildDevinAgentsDraftLink(prompt);
    assert.match(link, /^devin:\/\/agents\/new\?prompt=/);
    assert.equal(decodeDevinDraft(link), prompt);
});

test('the default Devin route dispatches an Agents draft with absolute source and screenshot references', async (t) => {
    const intent = '调整按钮的 padding + margin';
    const { request, context, opened, sourceRef } = draftFixture(t, intent);
    const screenshotPath = path.join(context.outputDir, 'screenshots', 'selected.png');
    const screenshotRef = `@${screenshotPath.split(path.sep).join('/')}`;
    const adapter = createDevinIdeAdapter({ command: path.join(context.projectRoot, 'missing-devin-desktop'), newWindow: true }, async (config, link) => {
        assert.deepEqual(config, {});
        opened.push(link);
    });

    const result = await adapter.send({ ...request, screenshots: [{ filePath: screenshotPath }] }, context);

    assert.equal(result.ok, true, result.error ?? 'expected an Agents draft');
    assert.equal(opened.length, 1);
    assert.equal(new URL(opened[0]).searchParams.has('workspace'), false);
    assert.equal(decodeDevinDraft(opened[0]), `${sourceRef}\n${screenshotRef}\n\n${intent}\n`);
    assert.equal(fs.existsSync(context.outputDir), false, 'the native route writes no project launcher');
});

test('oversized Devin native drafts keep the full prompt in a request file and send an absolute pointer', async (t) => {
    const intent = `${'保持 + & % # 和 emoji 🙂\n'.repeat(1000)}最后一行`;
    const { request, context, opened, sourceRef } = draftFixture(t, intent);
    const adapter = createDevinIdeAdapter({ view: 'agents' }, async (_config, link) => {
        opened.push(link);
    });

    const result = await adapter.send(request, context);

    assert.equal(result.ok, true, result.error ?? 'expected an Agents draft pointing to the saved request');
    assert.ok('writtenPromptPath' in result && result.writtenPromptPath);
    assert.ok(path.isAbsolute(result.writtenPromptPath));
    assert.equal(opened.length, 1);
    assert.ok(opened[0].length < WINDOWS_OPENER_LIMIT);
    const pointer = decodeDevinDraft(opened[0]);
    assert.ok(pointer);
    assert.ok(pointer.includes(result.writtenPromptPath.split(path.sep).join('/')));
    assert.ok(!pointer.includes('最后一行'));
    const file = fs.readFileSync(result.writtenPromptPath, 'utf8');
    assert.ok(file.includes(`## Prompt\n\n${sourceRef}\n\n${intent}\n`));
});

test('Devin Desktop rejects submit mode before opening either view', async (t) => {
    const { request, context } = draftFixture(t, 'Only create a draft');
    const command = path.join(context.projectRoot, 'missing-devin-desktop');
    for (const view of ['agents', 'ide']) {
        const adapter = createDevinIdeAdapter({ command, view, submit: true }, async () => {
            assert.fail('unsupported submit must not open a native link');
        });
        const availability = await adapter.isAvailable();
        const result = await adapter.send(request, context);
        assert.equal(availability.available, false);
        assert.equal(result.ok, false);
        assert.match(String(result.error), /devinIde\.submit to false/);
        assert.equal(fs.existsSync(context.outputDir), false);
    }
});
