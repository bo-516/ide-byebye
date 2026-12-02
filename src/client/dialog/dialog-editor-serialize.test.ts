import assert from 'node:assert/strict';
import test from 'node:test';
import { serializeEditorTokens } from './dialog-editor-serialize.js';

test('chip offsets follow normalized editor text and distinguish identical typed labels', () => {
    const label = '@app.jsx #1-20';
    const first = { inspPath: 'dir1/app.jsx:1:1' };
    const second = { inspPath: 'dir2/app.jsx:1:1' };
    const { intent, inlineReferenceRanges, references } = serializeEditorTokens([
        { t: 'text', v: '  📌\t@app.jsx #1-20\n\n\n' },
        { t: 'ref', label, selection: first },
        { t: 'ref', label, selection: second },
        { t: 'text', v: '\n  完成。 ' },
    ]);
    assert.equal(intent, '📌 @app.jsx #1-20\n\n@app.jsx #1-20 @app.jsx #1-20\n完成。');
    assert.deepEqual(references, [first, second]);
    assert.equal(inlineReferenceRanges[0][0], intent.indexOf(label, intent.indexOf(label) + 1));
    assert.equal(inlineReferenceRanges[1][0], intent.lastIndexOf(label));
    assert.deepEqual(inlineReferenceRanges.map(([start, end]) => intent.slice(start, end)), [label, label]);
});
