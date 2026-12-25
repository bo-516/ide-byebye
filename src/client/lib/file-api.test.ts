import assert from 'node:assert/strict';
import test from 'node:test';
import { createFileApi, documentFilePath } from './file-api.js';

test('local references follow the open file, with decoded names and no URL suffixes', () => {
    assert.equal(documentFilePath('file:///tmp/中文%20目录/90%25%20%23.html?old#app'), '/tmp/中文 目录/90% #.html');
    assert.equal(documentFilePath('file:///C:/Work/Some%20File.html'), 'C:/Work/Some File.html');
    assert.equal(documentFilePath('file://nas/share/%2520.html'), '//nas/share/%20.html');
    for (const url of ['https://site/test', 'index.html', 'file:///tmp/%0Atest', 'file:///tmp/%zz'])
        assert.equal(documentFilePath(url), '');
});

test('offline preview and copy preserve absolute primary and inline references without any transport', async () => {
    const previews: string[] = [];
    const file = '/Users/作者/新 名字.html';
    const api = createFileApi(file, {
        name: 'preview', draftAgents: [], show: text => previews.push(text),
        openDraft: () => assert.fail('unexpected draft'),
    });
    const selection = { inspPath: file + ':42:5:button', item: 'orbit' };
    const intent = 'Round corners like @' + file + ' #80';
    const expected = '@' + file + ' #42\n[data-insp-item="orbit"]\n\n' + intent + '\n';
    assert.deepEqual(await api.resolve({ selection }), { ok: true, reference: '@' + file + ' #42' });
    assert.equal((await api.send({ selection, intent, agent: 'clipboard' })).output, expected);
    assert.deepEqual(previews, []);
    assert.equal((await api.send({ selection, intent, agent: 'preview' })).output, expected);
    assert.deepEqual(previews, [expected]);
    const screenshotPaths = ['/Users/作者/Downloads/region.webp', '/Users/作者/Downloads/parent.png'];
    const copy = await api.send({ selection, intent, agent: 'clipboard', screenshotPaths });
    assert.equal(copy.output, expected.replace('\n\n', '\n@' + screenshotPaths.join('\n@') + '\n\n'));
    assert.equal((await api.send({ selection, agent: 'cursor' })).ok, false);
    for (const inspPath of ['index.html:42:5', '/tmp/other.html:1:2', file + ':0:1', file])
        assert.equal((await api.resolve({ selection: { inspPath } })).ok, false);
});

test('file actions launch only the selected supported app and never show an intermediate preview', async () => {
    const file = 'C:/Users/An/Desktop/demo.html';
    const selection = { inspPath: file + ':5:1:main' };
    const launches: string[][] = [];
    const api = createFileApi(file, {
        name: 'preview',
        draftAgents: ['codex-app', 'trae-app', 'cursor-app'],
        show: () => assert.fail('unexpected preview'),
        openDraft: (text, agent, path) => {
            launches.push([text, agent, path]);
            return agent === 'codex-app';
        },
    }, ['codex-app', 'trae-app', 'grok-build', 'unknown']);
    const intent = 'Test & #1';
    const output = '@' + file + ' #5\n\nTest & #1\n';
    assert.deepEqual((await api.agents()).agents.map(info => info.name), ['preview', 'clipboard']);
    assert.deepEqual(launches, []);
    assert.deepEqual(await api.send({ selection, agent: 'codex-app', intent }), { ok: true, agent: 'codex-app' });
    assert.deepEqual(launches, [[`[${file} #5](${file}#5)\n\n${intent}\n`, 'codex-app', file]]);
    for (const agent of ['grok-build', 'clipboard', 'trae-app'])
        assert.deepEqual(await api.send({ selection, agent, intent }), { ok: true, agent: 'clipboard', output });
    for (const agent of ['unknown', 'cursor-app', 'constructor', null])
        assert.equal((await api.send({ selection, agent })).ok, false);
    assert.deepEqual(launches.map(args => args[1]), ['codex-app', 'trae-app']);
});

test('Codex links the primary, actual inline chips and downloads without rewriting typed labels', async () => {
    const file = '/tmp/图 [1]#(A)%.html';
    const label = '/tmp/图 \\[1\\]#(A)%.html';
    const destination = '/tmp/%E5%9B%BE%20%5B1%5D%23%28A%29%25.html';
    const selection = { inspPath: file + ':42:5:button', item: 'orbit' };
    const references = [{ inspPath: file + ':80:2:main' }, { inspPath: file + ':91:4:span' }];
    const chip = '@' + file + ' #80';
    const before = '  📌 保留 ' + chip + '，参考 ';
    const middle = ' 和 ';
    const second = before.length + chip.length + middle.length;
    const intent = before + chip + middle + '@old #1';
    const screenshotPaths = ['/tmp/图 #1.png', '/tmp/other.webp'];
    const inlineReferenceRanges = [[before.length, before.length + chip.length], [second, intent.length]];
    const payload = { selection, references, intent, inlineReferenceRanges, screenshotPaths };
    const drafts: string[] = [];
    const api = createFileApi(file, {
        name: 'preview', draftAgents: ['codex-app'], show: () => assert.fail('unexpected preview'),
        openDraft: text => { drafts.push(text); return true; },
    }, ['codex-app']);
    assert.equal((await api.resolve({ selection: references[0] })).reference, chip);
    assert.equal((await api.send({ ...payload, agent: 'codex-app' })).ok, true);
    assert.deepEqual(drafts, [[
        `[${label} #42](${destination}#42)`,
        '[/tmp/图 #1.png](/tmp/%E5%9B%BE%20%231.png)',
        '[/tmp/other.webp](/tmp/other.webp)',
        '[data-insp-item="orbit"]',
        '',
        `${before.trimStart()}[${label} #80](${destination}#80)${middle}[${label} #91](${destination}#91)`,
        '',
    ].join('\n')]);
    const copy = await api.send({ ...payload, agent: 'clipboard' });
    assert.equal(copy.output, `@${file} #42\n[data-insp-item="orbit"]\n@/tmp/图 #1.png\n@/tmp/other.webp\n\n${intent.trim()}\n`);
});

test('Codex fallback preserves Markdown, rejects foreign chips and leaves invalid offsets in the header', async () => {
    const file = '/tmp/demo.html';
    const api = createFileApi(file, {
        name: 'preview', draftAgents: ['codex-app'], show: () => assert.fail('unexpected preview'),
        openDraft: () => false,
    }, ['codex-app']);
    const payload = { agent: 'codex-app', selection: { inspPath: file + ':5:1:main' } };
    const primary = '[/tmp/demo.html #5](/tmp/demo.html#5)';
    assert.deepEqual(await api.send(payload), { ok: true, agent: 'clipboard', output: primary + '\n' });
    const invalid = { ...payload, intent: 'keep', inlineReferenceRanges: [[0, 20]] };
    const copy = await api.send({ ...invalid, references: [{ inspPath: file + ':8:2:p' }] });
    assert.equal(copy.output, primary + '\n[/tmp/demo.html #8](/tmp/demo.html#8)\n\nkeep\n');
    assert.equal((await api.send({ ...invalid, references: [{ inspPath: '/tmp/other.html:2:1:p' }] })).ok, false);
});

test('file mode retains both instances on one line through copy and Codex fallback', async () => {
    const file = '/tmp/local.html';
    const api = createFileApi(file, {
        name: 'preview', draftAgents: ['codex-app'], show: () => assert.fail('unexpected preview'), openDraft: () => false,
    }, ['codex-app']);
    const inspPath = file + ':55:4:button';
    const references = ['one', 'two'].map(item => ({ inspPath, item }));
    for (const agent of ['clipboard', 'codex-app']) {
        const result = await api.send({
            agent, selection: { inspPath, item: 'three' }, references,
            intent: 'A B', inlineReferenceRanges: [[0, 1], [2, 3]],
        });
        assert.equal(result.agent, 'clipboard');
        assert.match(String(result.output), /item="three"[\s\S]*item="one".*item="two"/);
    }
    const selector = 'body>main:nth-child(1)>button:nth-child(2)';
    const path = encodeURIComponent(file) + '?element=';
    assert.deepEqual(await api.resolve({ selection: { inspPath: path + encodeURIComponent(selector) } }),
        { ok: true, reference: `@${file} ${selector}` });
    assert.equal((await api.resolve({ selection: { inspPath: path + 'body%0Atext' } })).ok, false);
});
