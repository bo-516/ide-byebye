import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { DialogAgentPicker } from './dialog-agent-picker.js';
import { Dialog } from './dialog.js';
import type { AgentAvailability } from './dialog-types.js';

/** Desktop destination with a setup notice. The CLI has a different id and no notice. */
const WORKBUDDY = 'workbuddy-app';

/**
 * Purpose: exercise the picker and the notice's real hidden flag in Node.
 * Boundary: storage and detached elements are the only browser APIs these paint paths need.
 * @param {TestContext} t Owning test, which restores the globals after its last assertion.
 * @returns {DialogAgentPicker} Picker targeting WorkBuddy, before its first availability check.
 */
function makePicker(t: TestContext): DialogAgentPicker {
    const prefs = new Map<string, string>();
    const localStorage = {
        getItem: (key: string) => prefs.get(key) ?? null,
        setItem: (key: string, value: string) => prefs.set(key, value),
    };
    const createElement = () => Object.assign(new EventTarget(), { setAttribute() {}, append() {} });
    for (const [key, value] of Object.entries({ window: { localStorage }, document: { createElement } })) {
        const previous = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, value });
        t.after(() => {
            if (previous)
                Object.defineProperty(globalThis, key, previous);
            else
                Reflect.deleteProperty(globalThis, key);
        });
    }
    return new DialogAgentPicker({
        config: () => ({ enabledAgents: [WORKBUDDY] }),
        getLastAgent: () => WORKBUDDY,
        rememberAgent() {},
    });
}

test('the WorkBuddy notice waits for a positive result for this destination', async (t) => {
    const picker = makePicker(t);
    const card = picker.renderNotice();
    picker.refresh();
    assert.equal(card.hidden, true);
    assert.equal(picker.current()?.unavailable, false);
    await Dialog.prototype.loadAgents.call({
        dialogEl: document.createElement('div'),
        api: { agents: async () => { throw new Error('Discovery failed'); } },
        picker,
    });
    picker.refresh();
    assert.equal(card.hidden, true);
    picker.setAvailability([{ name: 'codex-app', available: true }]);
    assert.equal(card.hidden, true);
    picker.setAvailability([{ name: WORKBUDDY }]);
    assert.equal(card.hidden, true);
    picker.setAvailability([{ name: WORKBUDDY, available: false }]);
    assert.equal(card.hidden, true);
    picker.setAvailability([{ name: WORKBUDDY, available: true }]);
    assert.equal(card.hidden, false);
    picker.notice.dismissOnce();
    picker.refresh();
    assert.equal(card.hidden, true);
});

test('a new dialog waits for its own check even if the previous dialog showed the notice', async (t) => {
    const picker = makePicker(t);
    const previous = picker.renderNotice();
    const replies: Array<(result: { agents: AgentAvailability[] }) => void> = [];
    const dialog = {
        api: { agents: () => new Promise<{ agents: AgentAvailability[] }>((resolve) => replies.push(resolve)) },
        dialogEl: document.createElement('div'),
        picker,
        refreshDestination: () => picker.refresh(),
    };
    picker.setAvailability([{ name: WORKBUDDY, available: true }]);
    assert.equal(previous.hidden, false);
    const previousCheck = Dialog.prototype.loadAgents.call(dialog);
    dialog.dialogEl = document.createElement('div');
    const current = picker.renderNotice();
    picker.refresh();
    assert.equal(current.hidden, true);
    const currentCheck = Dialog.prototype.loadAgents.call(dialog);
    replies[0]({ agents: [{ name: WORKBUDDY, available: true }] });
    await previousCheck;
    assert.equal(current.hidden, true);
    replies[1]({ agents: [{ name: WORKBUDDY, available: true }] });
    await currentCheck;
    assert.equal(current.hidden, false);
    picker.notice.dismissForever();
    picker.notice.rearm();
    picker.refresh();
    assert.equal(current.hidden, true);
});
