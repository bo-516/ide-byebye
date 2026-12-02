import path from 'node:path';
import { relativeRefPath } from './prompt-paths.js';
import { assertPathInsideRoot } from './security.js';
import { normalizeScopePath } from './sessions/project-scope.js';

/**
 * Split a raw `data-insp-path` value into its file and source line.
 *
 * Boundary: mirrors the client `parseInspPathLite` shape — supports `file:line:column`, `file?line=..&column=..`,
 * `file:line`, and bare `file`, stripping any `file://` prefix. The line lets the reference point the agent at the exact
 * source line; a missing/invalid line is returned as 0 so the caller can omit it.
 *
 * @param {string} raw Raw insp-path string.
 * @returns {{ file: string, line: number }} File path portion (possibly absolute) and 1-based line (0 when unknown).
 */
function inspPathParts(raw: string) {
    const value = raw.trim().replace(/^file:\/\//, '');
    if (!value) {
        return { file: '', line: 0 };
    }
    const query = value.indexOf('?');
    if (query !== -1) {
        let file: string;
        try {
            file = decodeURIComponent(value.slice(0, query));
        }
        catch {
            file = value.slice(0, query);
        }
        const line = Number(new URLSearchParams(value.slice(query + 1)).get('line'));
        return { file, line: Number.isInteger(line) && line > 0 ? line : 0 };
    }
    const withColumn = value.match(/^(.*?):(\d+):(\d+)(?::.*)?$/);
    if (withColumn) {
        return { file: withColumn[1], line: Number(withColumn[2]) };
    }
    const withLine = value.match(/^(.*?):(\d+)$/);
    if (withLine) {
        return { file: withLine[1], line: Number(withLine[2]) };
    }
    return { file: value, line: 0 };
}

/**
 * Purpose: format stamped style nodes using the same directory boundaries as validated source links.
 * Boundary: only the two server-owned directories are canonicalized on disk. The page-supplied file must pass
 * the Inspector's guard before its suffix can be displayed relative to the recipient's working directory.
 *
 * @param inspectorRoot Server root of the inspected page. A missing root suppresses all references.
 * @param agentRoot Working directory used to display links. An absent root keeps allowed references absolute.
 * @param pathStyle Absolute mode preserves the full validated path for every node.
 * @returns A formatter producing a source reference for each stamped node, or empty text for invalid stamps.
 */
function createStyleRefFormatter(inspectorRoot: string, agentRoot: string, pathStyle: 'relative' | 'absolute') {
    const canonicalRoot = inspectorRoot && normalizeScopePath(inspectorRoot);
    const displayRoot = agentRoot === inspectorRoot ? canonicalRoot : agentRoot && normalizeScopePath(agentRoot);
    return (inspPath: unknown): string => {
        if (typeof inspPath !== 'string' || !inspectorRoot)
            return '';
        const { file, line } = inspPathParts(inspPath);
        if (!path.isAbsolute(file))
            return '';
        try {
            const absolute = assertPathInsideRoot(file, inspectorRoot);
            const suffix = path.relative(inspectorRoot, absolute);
            const comparable = path.join(canonicalRoot, suffix);
            const relative = pathStyle === 'relative' && displayRoot ? relativeRefPath(comparable, displayRoot) : undefined;
            const ref = relative ?? absolute.split(path.sep).join('/');
            return line ? `@${ref}:${line}` : `@${ref}`;
        }
        catch {
            return '';
        }
    };
}

/** Node shape `buildStyleContextLines` walks. A missing `parent` is a root. */
type RenderedStyleNode = {
    label?: string;
    inspPath?: string;
    styles?: Record<string, string> | null;
    parent?: number;
    selected?: boolean;
};

/** Normalized capture, or a partial request that still has a scope and a node list. */
type RenderedStyleCapture = {
    scope: 'self' | 'children' | 'ancestors' | 'both';
    nodes: RenderedStyleNode[];
    properties?: string[];
};

/** Intent request fields the style block reads. Other prompt fields are ignored. */
type StyleContextRequest = {
    /** Receiving agent's cwd for relative prompt links. */
    projectRoot?: string;
    /** Original server root used to validate browser-supplied stamps when the recipient cwd differs. */
    inspectorRoot?: string;
    styles?: RenderedStyleCapture | null;
    intent?: unknown;
};

/**
 * Pick the header line describing which nodes a style capture covers.
 *
 * @param {'self' | 'children' | 'ancestors' | 'both'} scope Normalized capture scope.
 * @returns {string} Header line.
 */
function styleContextHeader(scope: 'self' | 'children' | 'ancestors' | 'both') {
    if (scope === 'ancestors') {
        return 'Rendered styles (selected element and ancestors):';
    }
    if (scope === 'children') {
        return 'Rendered styles (selected element and descendants):';
    }
    if (scope === 'both') {
        return 'Rendered styles (selected element, ancestors and descendants):';
    }
    return 'Rendered styles (selected element):';
}

/**
 * Build the rendered-styles context lines appended to a generated prompt.
 *
 * Boundary: returns an empty array when the request carries no normalized styles, so prompt formatters can splice it in
 * without changing output for requests that never attached styles. Nodes are rendered as an indented tree using each
 * node's `parent` index (2 spaces per depth level, styles indented one step further) so the agent can see which element
 * nests inside which — a flat list loses that. The selected element is tagged ` [selected]`. Each label carries a
 * validated `(@path)` source reference formatted for the agent's cwd when the node has an Inspector stamp. A
 * node without a `parent` (partial/un-normalized request) is treated as a root, so a flat capture still renders.
 *
 * @param request Normalized intent and server-owned roots. A missing node list yields no lines.
 * @param pathStyle Source reference style. Relative mode keeps files outside the recipient cwd absolute.
 * @returns {string[]} Prompt context lines (possibly empty).
 */
export function buildStyleContextLines(request: StyleContextRequest | null | undefined, pathStyle: 'relative' | 'absolute' = 'relative') {
    const styles = request?.styles;
    if (!styles || !Array.isArray(styles.nodes) || !styles.nodes.length) {
        return [];
    }
    const projectRoot = typeof request?.projectRoot === 'string' ? request.projectRoot : '';
    const styleNodeRef = createStyleRefFormatter(request?.inspectorRoot ?? projectRoot, projectRoot, pathStyle);
    const nodes: RenderedStyleNode[] = styles.nodes;
    // Invalid or missing parents form roots, so partial captures still render.
    const childrenByParent = new Map<number, number[]>();
    const roots: number[] = [];
    nodes.forEach((node, index) => {
        const parent = Number.isInteger(node?.parent) ? node.parent! : -1;
        if (parent < 0 || parent >= nodes.length || parent === index) {
            roots.push(index);
            return;
        }
        const siblings = childrenByParent.get(parent);
        if (siblings) {
            siblings.push(index);
        }
        else {
            childrenByParent.set(parent, [index]);
        }
    });
    const lines = [styleContextHeader(styles.scope)];
    const seen = new Set<number>();
    const emit = (index: number, depth: number) => {
        if (seen.has(index)) {
            return;
        }
        seen.add(index);
        const node = nodes[index];
        // Guard each node's `styles` object: normalizeStyles guarantees it, but a partial/un-normalized request must not
        // throw on `Object.entries(undefined)`. A node without renderable styles contributes no line, yet its children
        // still render (kept at the same depth) so a valid subtree is not lost.
        const entries = node && node.styles && typeof node.styles === 'object' ? Object.entries(node.styles) : [];
        const children = childrenByParent.get(index) ?? [];
        if (!entries.length) {
            for (const child of children) {
                emit(child, depth);
            }
            return;
        }
        const indent = '  '.repeat(depth);
        const label = node.label || `node ${index + 1}`;
        const ref = styleNodeRef(node?.inspPath);
        const marker = node?.selected === true ? ' [selected]' : '';
        // Space before `(` is required: a Tailwind arbitrary-value class makes labels end in `]` (e.g.
        // `div.mb-[1.05rem]`), and `]` directly followed by `(@path)` is Markdown link syntax `[text](url)`, which a
        // Markdown-rendering client would turn into a link labelled with the bracket contents. The space breaks it.
        lines.push(`${indent}- ${label}${ref ? ` (${ref})` : ''}${marker}`);
        for (const [key, value] of entries) {
            lines.push(`${indent}    ${key}: ${value}`);
        }
        for (const child of children) {
            emit(child, depth + 1);
        }
    };
    for (const root of roots) {
        emit(root, 0);
    }
    nodes.forEach((_, index) => emit(index, 0));
    return lines;
}
