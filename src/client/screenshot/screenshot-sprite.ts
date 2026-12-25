/** SVG namespace for the detached sprite and for rejecting unrelated HTML with matching IDs. */
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
/** Only same-document filter references can be carried into the offline raster. */
const LOCAL_FILTER = /^url\(\s*["']?#([^"'\s)]+)["']?\s*\)$/;

/**
 * Collect local SVG dependencies into a shared work list. External files are never fetched.
 * @param root Detached subtree or a referenced group that can contain additional uses.
 * @param ids Shared set. Adding an already visited ID must not enqueue it again.
 * @returns Nothing. Mutates the work list in place.
 */
function collectReferences(root: Element, ids: Set<string>): void {
    for (const node of [root, ...root.querySelectorAll('use, [filter]')]) {
        if (node.namespaceURI !== SVG_NAMESPACE)
            continue;
        if (node.localName === 'use') {
            const href = node.getAttribute('href') ?? node.getAttribute('xlink:href');
            if (href?.startsWith('#') && href.length > 1)
                ids.add(href.slice(1));
        }
        const filter = LOCAL_FILTER.exec(node.getAttribute('filter') ?? '');
        if (filter)
            ids.add(filter[1]);
    }
}

/**
 * Retain sprite dependencies from outside a parent screenshot's crop, including nested symbols
 * and filters. Iteration over a growing Set visits each ID once even for cyclic references.
 * @param root Detached screenshot subtree. A live node would give incorrect containment checks.
 * @returns Non-painting SVG definitions or null when the crop needs no external symbols.
 */
export function cloneSvgUseDefinitions(root: Element): SVGSVGElement | null {
    const ids = new Set<string>();
    const sprite = document.createElementNS(SVG_NAMESPACE, 'svg');
    const defs = document.createElementNS(SVG_NAMESPACE, 'defs');
    collectReferences(root, ids);
    for (const id of ids) {
        const symbol = document.getElementById(id);
        if (!symbol || symbol.namespaceURI !== SVG_NAMESPACE || root.querySelector(`#${CSS.escape(id)}`))
            continue;
        const copy = symbol.cloneNode(true);
        if (copy instanceof SVGElement) {
            collectReferences(copy, ids);
            defs.append(copy);
        }
    }
    if (!defs.childElementCount)
        return null;
    // Even a zero-sized inline SVG would add a line box and push the capture out of its crop.
    sprite.setAttribute('display', 'none');
    sprite.setAttribute('aria-hidden', 'true');
    sprite.append(defs);
    return sprite;
}
