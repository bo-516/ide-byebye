/**
 * Purpose: bound the optional rendered-style capture supplied by the page.
 * Boundary: labels and property values remain plain text. The prompt renderer validates node paths at delivery.
 */
export { buildStyleContextLines } from './style-context.js';

/**
 * Max captured nodes kept (tree scopes are already capped client-side, this is a server-side backstop). Sits above the
 * client `MAX_NODE_LIMIT` (16) with headroom for the `both` scope, which can emit `maxNodes + 1` nodes, so a legitimate
 * capture is never clipped here.
 */
const MAX_NODES = 20;
/** Max distinct property names recorded for the header summary. */
const MAX_PROPERTIES = 120;
/** Max characters kept for a single computed value. */
const MAX_VALUE_LENGTH = 240;
/** Max characters kept for a node label. */
const MAX_LABEL_LENGTH = 200;
/** Control characters (CR/LF/TAB and friends) collapsed to a space so a value cannot forge extra prompt lines. */
// eslint-disable-next-line no-control-regex -- deliberate: sanitizes control characters out of untrusted values.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]+/g;

/** One browser node before normalization. Fields are untrusted client JSON. */
type RawStyleNode = {
    label?: unknown;
    inspPath?: unknown;
    /** Computed style map. Non-objects are dropped before `Object.entries`. */
    styles?: Record<string, unknown> | null;
    parent?: unknown;
    selected?: unknown;
};

/**
 * Untrusted `payload.styles` object.
 * Boundary: `scope`, `properties`, and `nodes` are checked before use. Other client fields are ignored.
 */
type RawStyleCapture = {
    scope?: unknown;
    properties?: unknown;
    nodes?: RawStyleNode[] | null;
};

/** One node kept after dropping empty or non-object style maps, still keyed by its original index. */
type CleanedStyleNode = {
    entry: {
        label: string;
        inspPath?: string;
        styles: Record<string, string>;
        selected?: boolean;
    };
    originalIndex: number;
    /** `Number.isInteger` does not narrow, so this stays `unknown` until the index remap. */
    originalParent: unknown;
};

/**
 * Collapse control characters in an untrusted client string into single spaces.
 *
 * Boundary: the captured `styles` payload is arbitrary client JSON (only the normal flow fills it from
 * `getComputedStyle`), so a crafted value containing a newline would otherwise render as a second, forged
 * `key: value` prompt line. Collapsing control chars keeps each captured value on one line.
 *
 * @param {string} value Raw client-supplied string.
 * @returns {string} Single-line string with control characters replaced by spaces.
 */
function oneLine(value: string) {
    return value.replace(CONTROL_CHARS, ' ');
}

/**
 * Normalize the browser-supplied `styles` payload into a safe, bounded shape.
 *
 * Boundary: returns `null` for missing, malformed, or empty captures so the request simply omits styles. Non-string
 * keys/values are dropped and oversized values are truncated; the scope is clamped to the two supported modes.
 *
 * @param {RawStyleCapture | null | undefined} raw Raw `payload.styles` value from the client. Non-objects and captures with no usable nodes return null.
 * @returns {{ scope: 'self' | 'children' | 'ancestors' | 'both', properties: string[], nodes: Array<{ label: string, inspPath?: string, styles: Record<string, string>, parent: number, selected?: boolean }> } | null} Normalized capture, or null.
 */
export function normalizeStyles(raw: RawStyleCapture | null | undefined) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    const scope: 'self' | 'children' | 'ancestors' | 'both' = raw.scope === 'ancestors' || raw.scope === 'children' || raw.scope === 'both' ? raw.scope : 'self';
    const properties = Array.isArray(raw.properties)
        ? raw.properties.filter((property) => typeof property === 'string' && property).slice(0, MAX_PROPERTIES)
        : [];
    const rawNodes: RawStyleNode[] = Array.isArray(raw.nodes) ? raw.nodes.slice(0, MAX_NODES) : [];
    const cleaned: CleanedStyleNode[] = [];
    rawNodes.forEach((node, originalIndex) => {
        if (!node || typeof node !== 'object' || !node.styles || typeof node.styles !== 'object') {
            return;
        }
        const styles: Record<string, string> = {};
        for (const [key, value] of Object.entries(node.styles)) {
            if (typeof key !== 'string' || typeof value !== 'string') {
                continue;
            }
            const clean = oneLine(value);
            styles[oneLine(key)] = clean.length > MAX_VALUE_LENGTH ? clean.slice(0, MAX_VALUE_LENGTH) : clean;
        }
        if (!Object.keys(styles).length) {
            return;
        }
        const entry: CleanedStyleNode['entry'] = {
            label: typeof node.label === 'string' ? oneLine(node.label).slice(0, MAX_LABEL_LENGTH) : '',
            inspPath: typeof node.inspPath === 'string' ? node.inspPath : undefined,
            styles,
        };
        if (node.selected === true) {
            entry.selected = true;
        }
        cleaned.push({ entry, originalIndex, originalParent: Number.isInteger(node.parent) ? node.parent as number : -1 });
    });
    if (!cleaned.length) {
        return null;
    }
    // Re-map parent references onto the compacted array so a dropped or truncated node cannot leave a dangling index; a
    // parent that did not survive (or was never present) becomes a tree root (-1).
    const newIndexByOriginal = new Map<unknown, number>(cleaned.map((item, newIndex) => [item.originalIndex, newIndex]));
    const nodes = cleaned.map((item) => ({
        ...item.entry,
        parent: newIndexByOriginal.has(item.originalParent) ? newIndexByOriginal.get(item.originalParent)! : -1,
    }));
    return { scope, properties, nodes };
}
