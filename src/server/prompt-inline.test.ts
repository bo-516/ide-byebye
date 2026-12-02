import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { readInlineReferenceRanges } from '../shared/inline-reference-range.js';
import { buildCodexAppFilePrompt, buildCodexAppPrompt } from './agents/codex-app-prompt.js';
import { buildAgentFilePrompt, buildAgentPrompt, withAgentPathRoot } from './agents/launch-prompt.js';
import { buildPromptParts } from './prompt.js';

/**
 * Model a resolved source selection without needing a temporary repository.
 * @param dir Subdirectory under the demo workspace containing the homonymous file.
 * @param endLine Inclusive end of the current AST range.
 * @returns Selection and source fields consumed by every prompt renderer.
 */
function source(dir: string, endLine: number) {
    return { selection: { line: 1 }, source: { filePath: `/demo/${dir}/app.jsx`, selectedNodeRange: { startLine: 1, endLine } } };
}

test('a selected inline occurrence rebases independently of identical prose, basename fallbacks and stale ranges', () => {
    const short = '@app.jsx #1';
    const before = `📌 保留 ${short}，修改 `;
    const between = '；再看 ';
    const second = before.length + short.length + between.length;
    const intent = before + short + between + short;
    const request = {
        projectRoot: '/demo/dir1',
        references: [source('dir1/a', 20), source('dir1/b', 20)],
        inlineReferenceRanges: readInlineReferenceRanges([[before.length, before.length + short.length], [second, intent.length]], intent, 2),
        intent,
    };
    const config = { projectRoot: '/demo' };
    const plain = before + '@dir1/a/app.jsx #1-20' + between + '@dir1/b/app.jsx #1-20';
    assert.equal(buildAgentPrompt(request, config), plain + '\n');
    assert.equal(buildAgentFilePrompt(request, '/demo/context.md', config), 'context.md\n\n' + plain + '\n');
    const rooted = withAgentPathRoot(request, config);
    const markdown = before + '[dir1/a/app.jsx #1-20](dir1/a/app.jsx#1-#20)' + between + '[dir1/b/app.jsx #1-20](dir1/b/app.jsx#1-#20)';
    assert.equal(buildCodexAppPrompt(rooted), markdown + '\n');
    assert.equal(buildCodexAppFilePrompt(rooted, '/demo/context.md'), '/demo/context.md\n\n' + markdown + '\n');
    assert.equal(buildAgentFilePrompt(request, '/demo/context.md', config, second + 2),
        '@dir1/b/app.jsx #1-20\ncontext.md\n\n' + before + '@dir1/a/app.jsx #1-20；再看…\n');
});

test('older editor requests rebase known labels without matching a shorter line-range prefix', () => {
    const request = {
        projectRoot: '/demo/dir1',
        references: [source('dir1', 20), source('dir1', 2)],
        intent: '改@app.jsx #1-2，然后@app.jsx #1-20。保留@app.jsx #1-200',
    };
    const config = { projectRoot: '/demo' };
    const absolute = path.resolve(request.projectRoot, 'app.jsx').split(path.sep).join('/');
    assert.equal(buildAgentPrompt(request, config), '改@dir1/app.jsx #1-2，然后@dir1/app.jsx #1-20。保留@app.jsx #1-200\n');
    assert.equal(buildAgentPrompt(request, { ...config, pathStyle: 'absolute' }), `改@${absolute} #1-2，然后@${absolute} #1-20。保留@app.jsx #1-200\n`);
});

test('invalid page offsets preserve the full intent and leave every resolved file in the header', () => {
    const intent = 'keep @app.jsx #1-20';
    for (const input of [[[8, 2]], [[0, Infinity]], 'oops', [[0, 30]], [[0, 1], [0, 3]]]) {
        const inlineReferenceRanges = readInlineReferenceRanges(input, intent, 1);
        const parts = buildPromptParts({ projectRoot: '/demo', references: [source('dir1', 20)], intent, inlineReferenceRanges });
        assert.deepEqual(parts, { refs: ['@dir1/app.jsx #1-20'], intent });
    }
});
