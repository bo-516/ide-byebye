import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildStyleContextLines, normalizeStyles } from './styles.js';
import { formatRefPath } from './prompt-paths.js';
import { buildPromptMarkdownReferenceLines } from './prompt-markdown.js';
import { formatHandoffPath } from './agents/launch-script.js';

test('source links, Markdown and handoff pointers compare whole directory segments', () => {
    const volume = path.parse(process.cwd()).root;
    const root = path.join(volume, 'User', 'a', 'b');
    const samePrefix = path.join(volume, 'User', 'a', 'backup', 'app.jsx');
    const embeddedRoot = path.join(volume, 'C', 'User', 'a', 'b', 'app.jsx');
    const paths = [
        [path.join(root, 'dir1', 'app.jsx'), 'dir1/app.jsx'],
        [path.join(root, 'dir2', 'app.jsx'), 'dir2/app.jsx'],
        [path.join(root, '..data', 'app.jsx'), '..data/app.jsx'],
        [samePrefix, samePrefix.split(path.sep).join('/')],
        [embeddedRoot, embeddedRoot.split(path.sep).join('/')],
    ];
    for (const [filePath, expected] of paths) {
        const refs = buildPromptMarkdownReferenceLines({ projectRoot: root, source: { filePath }, selection: { line: 1 } });
        assert.equal(formatRefPath(filePath, root, 'relative'), expected);
        assert.deepEqual(refs, [`[${expected} #1](${expected}#1)`]);
        assert.equal(formatHandoffPath(filePath, root, 'relative'), expected);
    }
});

test('Markdown keeps a literal hash in a directory separate from the source line anchor', () => {
    const projectRoot = path.resolve('demo');
    const dir = 'dir #1 (50%)';
    const source = { filePath: path.join(projectRoot, dir, 'app.jsx') };
    assert.deepEqual(buildPromptMarkdownReferenceLines({ projectRoot, selection: { line: 20 }, source }), [
        '[dir #1 (50%)/app.jsx #20](dir%20%231%20%2850%25%29/app.jsx#20)',
    ]);
});

test('a file under a symlinked workspace has the same relative reference from either root', (t) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inspector-agent-root-'));
    t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
    const root = path.join(tempDir, 'demo');
    const alias = path.join(tempDir, 'workspace');
    const source = path.join(root, 'app.jsx');
    fs.mkdirSync(root);
    fs.symlinkSync(root, alias, 'junction');
    fs.writeFileSync(source, '');
    assert.equal(formatRefPath(source, alias, 'relative'), 'app.jsx');
    assert.equal(formatRefPath(path.join(alias, 'app.jsx'), root, 'relative'), 'app.jsx');
    assert.equal(formatRefPath(source, alias, 'absolute'), source.split(path.sep).join('/'));
});

test('style references validate paths against the Inspector before formatting for the recipient', () => {
    const request = {
        inspectorRoot: '/demo/dir1',
        projectRoot: '/demo',
        styles: normalizeStyles({
            nodes: [
                { label: 'first', inspPath: '/demo/dir1/app.jsx:1:1', styles: { display: 'grid' } },
                { label: 'other', inspPath: '/demo/dir2/app.jsx:1:1', styles: { display: 'block' } },
            ],
        }),
    };
    const lines = buildStyleContextLines(request);
    const absolute = path.resolve(request.inspectorRoot, 'app.jsx').split(path.sep).join('/');
    const absoluteLine = `- first (@${absolute}:1)`;
    assert.equal(lines[1], '- first (@dir1/app.jsx:1)');
    assert.equal(lines[3], '- other');
    assert.equal(buildStyleContextLines({ ...request, projectRoot: '/demo/dir2' })[1], absoluteLine);
    assert.equal(buildStyleContextLines(request, 'absolute')[1], absoluteLine);
});
