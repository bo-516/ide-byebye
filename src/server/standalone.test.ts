import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { ENTRY, stampDocument } from '../../scripts/standalone/stamp.js';
import { buildCodexAppPrompt } from './agents/codex-app-prompt.js';
import { resolveSelection } from './pipeline.js';
import { buildPrompt, buildPromptReferenceLines } from './prompt.js';

test('standalone HTML preserves Vue templates, script literals and original coordinates', () => {
    const html = '<!doctype html>\r\n<script>const text = "<button>"</script>\r\n'
        + '<template v-if="open"><button @click="n++">+</button></template>';
    const source = html.replace('<template', '<body><template') + '</body>';
    const stamped = stampDocument(source);
    assert.equal(stamped, source.replace('<button @', '<button data-insp-path="index.html:3:29:button" @'));
    assert.equal(stampDocument(stamped), stamped);
});

test('standalone HTML respects ignored documents, explicit bindings and generated table wrappers', () => {
    const table = '<table><tr><td :data-insp-path="path">A</td></tr></table>';
    const ignored = `<!-- ide-byebye-ignore -->${table}`;
    assert.equal(stampDocument(ignored), ignored);
    const result = stampDocument(table);
    assert.match(result, /<table data-insp-path="index.html:1:1:table">/);
    assert.match(result, /<tr data-insp-path="index.html:1:8:tr"><td :data-insp-path="path">/);
    assert.doesNotMatch(result, /tbody/);
});

test('a gallery pick keeps the template line and distinguishes the primary instance in both prompt styles', () => {
    const root = new URL('../../demo/standalone/', import.meta.url);
    const html = readFileSync(new URL(ENTRY, root), 'utf8');
    const path = stampDocument(html).match(/<button data-insp-path="([^"]+)" class="art"/)?.[1];
    const projectRoot = fileURLToPath(root);
    const resolved = resolveSelection({ selection: { inspPath: path, item: 'grove' } }, projectRoot, {});
    const request = { ...resolved, projectRoot, intent: 'Round corners' };
    const line = resolved.selection.line;
    assert.match(html.split('\n')[line - 1], /<button class="art"/);
    assert.equal(resolved.source.fileLanguage, 'html');
    assert.equal(resolved.source.astError, undefined);
    assert.deepEqual(buildPromptReferenceLines(request), [`@index.html #${line}`]);
    assert.equal(buildPrompt(request), `@index.html #${line}\n[data-insp-item="grove"]\n\nRound corners\n`);
    assert.match(buildCodexAppPrompt(request), /\[data-insp-item="grove"\]/);
    for (const item of [null, 'a"b', 'a\nb', 'a'.repeat(65), ['grove']])
        assert.doesNotMatch(buildPrompt({ ...request, selection: { line, item } }), /data-insp-item/);
});

test('two chips from one Vue template retain their distinct instances in plain and Markdown prompts', () => {
    const projectRoot = fileURLToPath(new URL('../../demo/standalone/', import.meta.url));
    const source = { filePath: projectRoot + ENTRY };
    const references = ['tide', 'orbit'].map(item => ({ source, selection: { item, line: 42 } }));
    const request = {
        projectRoot, source, selection: { item: 'grove', line: 42 }, references,
        intent: 'A -> B', inlineReferenceRanges: [[0, 1], [5, 6]] as const,
    };
    for (const [prompt, ref] of [
        [buildPrompt(request), '@index.html #42'],
        [buildCodexAppPrompt(request), '[index.html #42](index.html#42)'],
    ]) {
        assert.match(prompt, /\[data-insp-item="grove"\]/);
        assert.ok(prompt.includes(`${ref} [data-insp-item="tide"] -> ${ref} [data-insp-item="orbit"]`));
    }
});
