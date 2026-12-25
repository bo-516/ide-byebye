import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import test from 'node:test';
import { stampDocument } from '../../../scripts/standalone/stamp.js';
import { templateOffset } from './template.js';

test('the published classic script contains the bootstrap and is inert on hosted pages', () => {
    const bundle = readFileSync(new URL('../../../dist/standalone.js', import.meta.url), 'utf8');
    assert.doesNotMatch(bundle, /__CII_DRAFTS__|<\/script\b/i);
    const window = {};
    new Script(bundle).runInNewContext({ location: { href: 'https://example.org' }, window, URL, TextDecoder, TextEncoder });
    assert.deepEqual(window, {});
});

test('raw template coordinates follow edits before and inside multiline Vue markup', () => {
    const href = 'file:///Users/test/a%20b.html';
    for (const extra of [0, 2, 10]) {
        const template = '\n<main\n class="list">' + '\n'.repeat(extra) + '\n<button>+</button>\n</main>\n';
        const stack = 'Error\n    at mount (https://cdn.example/standalone.js:4:2)\n    at ' + href + ':' + (12 + extra * 2) + ':10';
        const offset = templateOffset(stack, href + '#app', template, '\n');
        assert.equal(offset, 5 + extra);
        const stamped = stampDocument('<body>' + template, offset);
        assert.ok(stamped.includes(`index.html:${9 + extra * 2}:1:button`));
    }
    assert.equal(templateOffset(undefined, href, '', ''), null);
    assert.equal(templateOffset('at https://other.test:11:1', href, '', ''), null);
});
