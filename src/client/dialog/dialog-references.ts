import { DialogReferencePicker } from './dialog-reference-picker.js';
import { el, sourceReferenceLabel } from './dialog-utils.js';
import { t } from '../lib/i18n.js';

/**
 * Page selection for one extra reference. Source and public instance together identify one chip; the index signature matches the dialog's
 * `ElementSelection` so the host callback accepts this object.
 */
interface PageSelection {
    inspPath?: string;
    [key: string]: unknown;
}

/**
 * Config forwarded to the picker. `enabledAgents` is unused here; it is declared so the dialog's config object
 * (which has that field and not `maxDomSnippetLength`) is still assignable.
 */
interface ReferenceConfig {
    enabledAgents?: unknown;
    maxDomSnippetLength?: number;
}

/**
 * Dialog hooks this controller calls.
 *
 * Boundary: `reposition` is part of the object the dialog passes but is not called here — the editor's own change
 * callback repositions. Optional hooks are skipped when missing. `insertReference`'s parameter is exactly the shape
 * the dialog's `ReferenceInsert` accepts; a wider selection type would fail that callback (function params are
 * checked contravariantly).
 */
interface ReferenceHost {
    captureIntentCursor?: () => Range | null;
    insertReference?: (item: { label: string; selection: PageSelection; range?: Range | null }) => void;
    hasReference?: (selection: PageSelection) => boolean;
    resolveReferenceText?: (selection: PageSelection) => Promise<string | undefined>;
    setBackdropHidden: (hidden: boolean) => void;
    focusIntent: () => void;
    isOpen?: () => boolean;
    showError?: (message: string) => void;
    reposition?: () => void;
}

/**
 * Coordinates picking extra `@code` references for the dialog mention editor.
 *
 * Boundary: this owns the footer button and the one-shot page picker. Picked references are handed to the editor via
 * `host.insertReference`, which inserts an inline mention at the captured cursor; the editor (not this controller) is the
 * single source of truth for reference order and the outgoing payload. Server-side source resolution stays authoritative
 * for the final prompt.
 */
export class DialogReferenceController {
    picker: DialogReferencePicker;
    host: ReferenceHost;
    /** Footer button. Unset until `renderButton`; the assertion erases so it stays undefined, not null, until then. */
    button!: HTMLButtonElement | null;
    /** Caret captured when the user starts a pick, restored as the chip's insertion point. */
    pendingRange: Range | null = null;
    /**
     * @param {ReferenceConfig} config Browser config forwarded to the picker.
     * @param {object} overlay Shared page overlay. The dialog types it as `object`; the picker casts it.
     * @param {ReferenceHost} host Dialog callbacks that hide the backdrop and insert the mention.
     */
    constructor(config: ReferenceConfig, overlay: object, host: ReferenceHost) {
        this.host = host;
        this.picker = new DialogReferencePicker(config, overlay, {
            onStart: () => this.setPicking(true),
            onCancel: () => this.setPicking(false),
            onSelect: (selection) => void this.addSelection(selection),
        });
    }

    /**
     * Reset transient picking state for a newly opened dialog.
     *
     * Boundary: reference data now lives in the editor, so this only drops the pending cursor handoff; persisted
     * preferences are untouched because references are always per intent.
     *
     * @returns {void}
     */
    reset() {
        this.pendingRange = null;
    }

    /**
     * Cancel hidden picking when the dialog closes.
     *
     * Boundary: `restore: false` prevents a hidden dialog from being shown again after close.
     *
     * @returns {void}
     */
    clear() {
        this.picker.cancel({ restore: false });
        this.pendingRange = null;
    }

    /**
     * Render the footer button that starts selecting another source reference.
     *
     * Boundary: the button captures the editor cursor, hides the dialog, and enters page-picking mode; Escape cancels
     * and restores the dialog.
     *
     * @returns {HTMLButtonElement} Footer icon button.
     */
    renderButton() {
        const button: HTMLButtonElement = el('button', 'cii-icon-btn cii-reference-btn');
        this.button = button;
        button.type = 'button';
        button.dataset.ciiTip = t('reference.add.title');
        button.setAttribute('aria-label', t('reference.add.title'));
        button.append(el('span', 'cii-code-ref-icon'));
        button.addEventListener('click', (event: MouseEvent) => {
            event.stopPropagation();
            // Remember where the caret is so the picked reference lands inline at that spot after the dialog re-appears.
            this.pendingRange = this.host.captureIntentCursor?.() ?? null;
            this.picker.start();
        });
        return button;
    }

    /**
     * Disable or enable the reference button during busy states.
     *
     * Boundary: active hidden picking is not canceled here; the dialog only disables the visible control while resolving
     * or sending.
     *
     * @param {boolean} disabled Whether the reference button should be disabled.
     * @returns {void}
     */
    setDisabled(disabled: boolean) {
        if (this.button)
            this.button.disabled = disabled;
    }

    /**
     * Report whether the hidden page picker is currently active.
     *
     * Boundary: this mirrors the underlying one-shot picker state so the dialog can avoid closing on Escape while a
     * reference pick should merely be canceled.
     *
     * @returns {boolean} True while the page picker owns events.
     */
    isPicking() {
        return this.picker.isActive();
    }

    /**
     * Hide or restore the dialog while the user picks a page element.
     *
     * Boundary: the backdrop is hidden rather than destroyed so editor content and screenshots survive the pick.
     *
     * @param {boolean} active True while hidden picking is active.
     * @returns {void}
     */
    setPicking(active: boolean) {
        this.host.setBackdropHidden(active);
        if (this.button) {
            this.button.classList.toggle('cii-icon-btn-active', active);
            this.button.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        if (!active)
            this.host.focusIntent();
    }

    /**
     * Resolve the chip label for one selected reference.
     *
     * Boundary: the browser only knows `file:line` from `data-insp-path`; the server resolves the AST range and
     * project-relative path, so normal labels become `@src/Button.jsx #12-45`. Empty resolver results fall back to the
     * compact browser-derived label; thrown errors are handled by `addSelection()`.
     *
     * @param {Record<string, unknown>} selection Browser selection collected by the reference picker.
     * @param {number} index Zero-based fallback index.
     * @returns {Promise<string>} Prompt-facing reference label inserted into the editor.
     */
    async resolveLabel(selection: PageSelection, index: number): Promise<string> {
        const fallback = sourceReferenceLabel(selection, index);
        const label = await this.host.resolveReferenceText?.(selection);
        const text = String(label || '').trim();

        return text || fallback;
    }

    /**
     * Add a selected page element as an inline `@code` mention.
     *
     * Boundary: only duplicates of the same source and instance are ignored. The dialog is restored before
     * insertion so the editor regains focus, then the mention is dropped at the captured cursor in the typed text.
     *
     * @param {Record<string, unknown>} selection Browser selection collected by the reference picker.
     * @returns {Promise<void>}
     */
    async addSelection(selection: PageSelection) {
        if (!selection?.inspPath) {
            this.setPicking(false);
            return;
        }
        if (this.host.hasReference?.(selection)) {
            this.setPicking(false);
            return;
        }
        let label: string;
        try {
            label = await this.resolveLabel(selection, 0);
        }
        catch (err) {
            if (this.host.isOpen?.() !== false) {
                this.setPicking(false);
                this.host.showError?.(err instanceof Error ? err.message : String(err));
            }
            return;
        }
        if (this.host.isOpen?.() === false)
            return;
        if (this.host.hasReference?.(selection)) {
            this.setPicking(false);
            return;
        }

        const range = this.pendingRange;
        this.pendingRange = null;
        this.setPicking(false);
        this.host.insertReference?.({ label, selection, range });
    }
}
