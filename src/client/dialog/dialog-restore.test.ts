import assert from 'node:assert/strict';
import test from 'node:test';
import { refreshFileDraft, restoredTarget } from './dialog-restore.js';
import { INSP_PATH_ATTR } from '../../shared/constants.js';

/** Simulate a DOM query returning multiple clones of one template in arbitrary order.
 * @returns A query-only root and mutable rows for moving and duplicating keys.
 */
function listFixture() {
    const oldPath = '/tmp/forma.html:40:7:button';
    const newPath = '/tmp/forma.html:42:7:button';
    const rows = ['orbit', 'grove', 'tide'].map(item => ({
        closest: () => ({ getAttribute: () => item }),
        getAttribute: (name: string) => name === INSP_PATH_ATTR ? newPath : null,
    }));
    const query = { querySelectorAll: () => rows };
    return { oldPath, newPath, rows, root: query as unknown as ParentNode };
}

test('restoring a pinned template follows keys and refreshed lines, never an arbitrary sibling', t => {
    const { oldPath, newPath, rows, root } = listFixture();
    const selection = { inspPath: oldPath, item: 'grove', origin: 'slot' };
    const token = { t: 'ref', selection: { ...selection, item: 'tide' }, label: '@old' };
    const draft = { selection, content: [token] };
    const css = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
    Object.defineProperty(globalThis, 'CSS', { configurable: true, value: { escape: String } });
    t.after(() => {
        if (css)
            Object.defineProperty(globalThis, 'CSS', css);
        else
            Reflect.deleteProperty(globalThis, 'CSS');
    });
    const primary = restoredTarget(root, oldPath, selection, true);
    assert.equal(primary, rows[1]);
    refreshFileDraft(draft, root, primary);
    assert.equal(draft.selection.inspPath, newPath);
    assert.equal(token.selection.inspPath, newPath);
    assert.equal(token.label, '@/tmp/forma.html #42');
    assert.equal(restoredTarget(root, oldPath, null, false), null);
    assert.equal(restoredTarget(root, oldPath, { item: 'missing' }, false), null);
    assert.equal(restoredTarget(root, '/tmp/other.html:40:7:button', selection, true), null);
    rows.push(rows[1]);
    assert.equal(restoredTarget(root, oldPath, selection, true), null);
});
