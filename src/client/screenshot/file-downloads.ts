import { el, readJsonStore, writeJsonStore } from '../dialog/dialog-utils.js';
import { t } from '../lib/i18n.js';
import type { ScreenshotPayload } from './screenshot.js';

/** Only an explicitly corrected reference folder is remembered. Never used to write files. */
const REFERENCE_FOLDER_KEY = 'code-intent-inspector:file-download-folder';
/** Common macOS and Windows profile roots. A file elsewhere cannot reveal the user's home. */
const PROFILE = /^(\/Users\/[^/]+|[a-z]:\/Users\/[^/]+)\//i;
/** Browser canvas formats supported by the local screenshot renderer. */
const IMAGE_DATA = /^data:image\/(webp|png);base64,/;

/**
 * Suggest a reference directory from the current document's absolute path.
 * Boundary: a browser does not report its actual download location. Leave the home symbolic
 * when an external drive or shared folder gives no reliable account name.
 * @param file Decoded file URL path with forward slashes. Other paths use the platform fallback.
 * @param windows Whether to use a Windows profile placeholder if no profile root matches.
 * @returns Directory for display and clipboard text only.
 */
export function suggestedDownloads(file: string, windows: boolean): string {
    const home = PROFILE.exec(file)?.[1];
    return (home ?? (windows ? '%USERPROFILE%' : '~')) + '/Downloads';
}

/**
 * Normalize a manually supplied reference directory without resolving it against the page.
 * @param value User input or saved preference. Relative paths and non-strings are ignored.
 * @returns Slash-separated directory or an empty string when no usable path was supplied.
 */
export function referenceDirectory(value: unknown): string {
    if (typeof value !== 'string' || /[\r\n\0]/.test(value))
        return '';
    const path = value.trim().replace(/\\/g, '/').replace(/\/+$/, '');
    return /^(?:\/|[a-z]:\/)/i.test(path) || /^[a-z]:$/i.test(path) ? path : '';
}

/**
 * Generate a filename from an internal canvas payload, without incorporating page text.
 * @param capture Rendered image. A missing or unsupported data URL must never become a navigation.
 * @returns Unique Windows-safe basename matching the actual image format.
 */
function screenshotName(capture: ScreenshotPayload): string {
    const format = IMAGE_DATA.exec(capture.dataUrl)?.[1];
    if (!format)
        throw new Error(t('screenshot.error.renderFailed'));
    const scope = ['selection', 'parent', 'viewport'].includes(capture.scope) ? capture.scope : 'image';
    const stamp = capture.capturedAt.replace(/\D/g, '');
    return `inspector-${scope}-${stamp}.${format}`;
}

/**
 * Per-document downloads for the offline inspector. A captured image gets a single browser
 * download request even if the user copies the prompt repeatedly before opening its preview.
 * Boundary: the browser decides where files go. The editable folder only affects references.
 */
export class ScreenshotDownloads {
    /** Original suggestion, restored when the user clears an override. */
    private readonly suggested: string;
    /** Current dialog field, recreated on every open. */
    private field?: HTMLInputElement;
    /** Capture identity survives Copy and is released when its dialog drops the image. */
    private readonly requested = new WeakMap<ScreenshotPayload, string>();

    /**
     * @param file Open document's decoded absolute path. Outside a profile, show the home placeholder.
     */
    constructor(file: string) {
        this.suggested = suggestedDownloads(file, /^win/i.test(navigator.platform));
    }

    /**
     * Explain the download gesture and let the user align prompt paths with browser preferences.
     * @returns A field displayed only alongside selected screenshots.
     */
    render(): HTMLElement {
        const label = el('label', 'cii-download-folder');
        const input = el('input');
        input.value = referenceDirectory(readJsonStore<unknown>(REFERENCE_FOLDER_KEY, null)) || this.suggested;
        input.placeholder = this.suggested;
        input.spellcheck = false;
        input.setAttribute('aria-label', t('screenshot.folder'));
        this.field = input;
        label.append(el('span', undefined, t('screenshot.folder')), input, el('small', undefined, t('screenshot.downloadHint')));
        return label;
    }

    /**
     * Request browser downloads and build matching references at preview or copy time.
     * Boundary: the folder never enters the download attribute. A rejected or redirected
     * download is invisible to page scripts, so the displayed folder is only a suggestion.
     * @param captures Selected captures in prompt order. Empty lists trigger no downloads.
     * @returns Paths for the local prompt, without any image data.
     */
    references(captures: readonly ScreenshotPayload[]): string[] {
        if (!captures.length)
            return [];
        const input = this.field?.value.trim();
        const override = input === this.suggested ? '' : referenceDirectory(input);
        if (input && input !== this.suggested && !override)
            throw new Error(t('screenshot.invalidFolder'));
        writeJsonStore(REFERENCE_FOLDER_KEY, override);
        return captures.map(capture => {
            const name = this.requested.get(capture) ?? screenshotName(capture);
            if (!this.requested.has(capture)) {
                const link = el('a');
                link.download = name;
                link.href = capture.dataUrl;
                link.click();
                this.requested.set(capture, name);
            }
            return `${override || this.suggested}/${name}`;
        });
    }
}
