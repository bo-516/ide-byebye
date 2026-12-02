import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { buildCodexAppPrompt } from './agents/codex-app-prompt.js';
import { buildAgentPrompt, withAgentPathRoot } from './agents/launch-prompt.js';

/** Receiving workspace, one level above the editor's package so a rewritten label differs from typed prose. */
const WORKSPACE = path.resolve('prompt-fixture');
/** Inspector root from which the editor produced its original labels. */
const PACKAGE = path.join(WORKSPACE, 'ui');

test('an ambiguous legacy label stays in the text and header while another chip is rebased', () => {
    const prose = 'Keep @view.tsx #4 in the example; compare @view.tsx #4 with ';
    const request = {
        projectRoot: PACKAGE,
        intent: prose + '@menu.tsx #8.',
        references: [
            { selection: { line: 4 }, source: { filePath: path.join(PACKAGE, 'view.tsx') } },
            { selection: { line: 8 }, source: { filePath: path.join(PACKAGE, 'menu.tsx') } },
        ],
    };
    assert.equal(buildAgentPrompt(request, { projectRoot: WORKSPACE }),
        `@ui/view.tsx #4\n\n${prose}@ui/menu.tsx #8.\n`);
    assert.equal(buildCodexAppPrompt(withAgentPathRoot(request, { projectRoot: WORKSPACE })),
        `[ui/view.tsx #4](ui/view.tsx#4)\n\n${prose}[ui/menu.tsx #8](ui/menu.tsx#8).\n`);
});

test('two legacy picks on one source line can each use a different spelling of that destination', () => {
    const file = path.join(PACKAGE, 'view.tsx');
    const absolute = file.split(path.sep).join('/');
    const request = {
        projectRoot: PACKAGE,
        intent: `Compare @view.tsx #4 with @${absolute} #4.`,
        references: [
            { selection: { line: 4, column: 1 }, source: { filePath: file } },
            { selection: { line: 4, column: 7 }, source: { filePath: file } },
        ],
    };
    assert.equal(buildAgentPrompt(request, { projectRoot: WORKSPACE }),
        'Compare @ui/view.tsx #4 with @ui/view.tsx #4.\n');
    assert.equal(buildCodexAppPrompt(withAgentPathRoot(request, { projectRoot: WORKSPACE })),
        'Compare [ui/view.tsx #4](ui/view.tsx#4) with [ui/view.tsx #4](ui/view.tsx#4).\n');
});

test('a longer filename in legacy prose leaves the actual screenshot in the header', () => {
    const request = {
        projectRoot: PACKAGE,
        intent: 'Keep @screen.webp.bak for comparison.',
        screenshot: { filePath: path.join(PACKAGE, 'screen.webp') },
    };
    assert.equal(buildAgentPrompt(request, { projectRoot: WORKSPACE, artifactPathStyle: 'relative' }),
        `@ui/screen.webp\n\n${request.intent}\n`);
    assert.equal(buildCodexAppPrompt(withAgentPathRoot(request, { projectRoot: WORKSPACE })),
        `[ui/screen.webp](ui/screen.webp)\n\n${request.intent}\n`);
});

test('a supplementary chip for the primary selection renders its destination exactly once', () => {
    const primary = { selection: { line: 4 }, source: { filePath: path.join(PACKAGE, 'view.tsx') } };
    const label = '@view.tsx #4';
    const beforeChip = `Keep ${label} in the example; edit `;
    const request = {
        projectRoot: PACKAGE,
        ...primary,
        references: [primary],
        intent: beforeChip + label,
        inlineReferenceRanges: [[beforeChip.length, beforeChip.length + label.length]] as const,
    };
    assert.equal(buildAgentPrompt(request, { projectRoot: WORKSPACE }),
        `${beforeChip}@ui/view.tsx #4\n`);
    assert.equal(buildCodexAppPrompt(withAgentPathRoot(request, { projectRoot: WORKSPACE })),
        `${beforeChip}[ui/view.tsx #4](ui/view.tsx#4)\n`);
});

test('a pinned primary does not count as a second legacy chip when the label also appears in prose', () => {
    const primary = { selection: { line: 4 }, source: { filePath: path.join(PACKAGE, 'view.tsx') } };
    const intent = 'Keep @view.tsx #4 in the example. Edit @view.tsx #4.';
    const request = { projectRoot: PACKAGE, ...primary, references: [primary], intent };
    assert.equal(buildAgentPrompt(request, { projectRoot: WORKSPACE }), `@ui/view.tsx #4\n\n${intent}\n`);
});
