import assert from 'node:assert/strict';
import test from 'node:test';
import { referenceDirectory, suggestedDownloads } from './file-downloads.js';

test('default screenshot paths follow the macOS or Windows profile containing the open HTML', () => {
    assert.equal(suggestedDownloads('/Users/作者/Desktop/样例.html', false), '/Users/作者/Downloads');
    assert.equal(suggestedDownloads('C:/Users/An Li/Desktop/a.html', true), 'C:/Users/An Li/Downloads');
    assert.equal(suggestedDownloads('D:/projects/demo.html', true), '%USERPROFILE%/Downloads');
    assert.equal(suggestedDownloads('/Volumes/share/Users/sample/a.html', false), '~/Downloads');
});

test('custom screenshot references accept local, drive and share paths but reject relative locations', () => {
    assert.equal(referenceDirectory('C:\\Users\\王\\下载\\'), 'C:/Users/王/下载');
    assert.equal(referenceDirectory('\\\\server\\share\\'), '//server/share');
    assert.equal(referenceDirectory('/Users/作者/Downloads #1/'), '/Users/作者/Downloads #1');
    for (const invalid of [null, 42, 'relative/path', '/Users/作者/\nother', 'file:///tmp'])
        assert.equal(referenceDirectory(invalid), '');
});
