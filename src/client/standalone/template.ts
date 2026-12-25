import { stampDocument } from '../../../scripts/standalone/stamp.js';
import { INSP_ORIGIN_ATTR, INSP_PATH_ATTR, PLUGIN_NODE_ATTR } from '../../shared/constants.js';
import { isEscapedTag } from '../../shared/stamp-edits.js';

/** A raw, explicitly authored body fragment. Never mount arbitrary scripts or remote documents. */
const TEMPLATE = 'script[type="text/html"][data-insp-template]';
/** Require the marker in the adjacent inline script, before other application code. */
const MOUNT_CALL = /^\s*IdeByebye\.mount\(\)/;
/** Preserve the original line breaks of text/html scripts including multiline start tags. */
const BREAK = /\n/g;

/**
 * Locate the end of an authored fragment from its inline caller in the current HTML document.
 * Boundary: browsers strip layout whitespace from parsed tags. Only count raw script text and
 * whitespace between the two scripts. Unsupported stack formats fall back to DOM references.
 * @param stack Browser call stack captured synchronously by the mount function.
 * @param href Current document URL. External script frames cannot supply the anchor.
 * @param source Unparsed local body fragment. Normalized LF is provided by the HTML parser.
 * @param gap Whitespace between the template and the inline call, including leading script space.
 * @returns Lines before the fragment or null if a trustworthy anchor is unavailable.
 */
export function templateOffset(stack: string | undefined, href: string, source: string, gap: string): number | null {
    const url = href.split('#')[0];
    const caller = stack?.split('\n').reverse().find(frame => frame.includes(url + ':'));
    const position = caller?.slice(caller.lastIndexOf(url) + url.length).match(/^:(\d+):\d+\)?\s*$/);
    if (!position || gap.trim())
        return null;
    const offset = Number(position[1]) - 1 - ((source + gap).match(BREAK)?.length ?? 0);
    return Number.isSafeInteger(offset) && offset >= 0 ? offset : null;
}

/**
 * Materialize the page author's explicit HTML template before Vue compiles it.
 * Boundary: accept only the adjacent static text/html script, never a URL, file path or caller
 * string. Parsing happens in an inert document. The template contains body markup only.
 * @returns Nothing. Without the opt-in pair the original page remains untouched.
 */
export function mountTemplate(): void {
    const caller = document.currentScript;
    const template = caller?.previousElementSibling;
    const prefix = caller?.textContent?.match(MOUNT_CALL)?.[0];
    if (!caller || !template?.matches(TEMPLATE) || !prefix || caller.hasAttribute('src'))
        return;
    const raw = template.textContent ?? '';
    const siblings = document.createRange();
    siblings.setStartAfter(template);
    siblings.setEndBefore(caller);
    const gap = siblings.toString();
    const offset = templateOffset(new Error().stack, location.href, raw, gap + prefix.slice(0, prefix.indexOf('IdeByebye')));
    const body = '<body>' + raw;
    const source = offset === null ? body : stampDocument(body, offset);
    const parsed = new DOMParser().parseFromString(source, 'text/html');
    template.replaceWith(...Array.from(parsed.body.childNodes));
}

/**
 * Give ordinary unstamped HTML stable structural references without guessing original source lines.
 * Boundary: run before in-DOM Vue compilation. Only generate tag names and child indexes, never
 * include arbitrary attributes or page text. Save the structure alongside exact stamps for pin restoration.
 * @param root Page body or template content. An absent body must wait for parsing.
 * @param file Absolute open document path. Never copied from another node.
 * @param parent Structural path from the body. Omitted for the outermost fragment.
 * @returns Nothing. Attributes stay in memory and travel with Vue clones.
 */
export function mapUnstamped(root: ParentNode, file: string, parent = 'body'): void {
    Array.from(root.children).forEach((node, index) => {
        const tag = node.localName;
        if (!(node instanceof HTMLElement) || node.hasAttribute(PLUGIN_NODE_ATTR) || !/^[a-z][a-z0-9-]*$/.test(tag))
            return;
        const path = `${parent}>${tag}:nth-child(${index + 1})`;
        if (node instanceof HTMLTemplateElement) {
            mapUnstamped(node.content, file, path);
            return;
        }
        if (node.hasAttribute(INSP_PATH_ATTR) && !node.hasAttribute(INSP_ORIGIN_ATTR))
            node.setAttribute(INSP_ORIGIN_ATTR, path);
        if (!isEscapedTag(tag) && !node.hasAttribute(INSP_PATH_ATTR) && !node.hasAttribute(':' + INSP_PATH_ATTR)
            && !node.hasAttribute('v-bind:' + INSP_PATH_ATTR))
            node.setAttribute(INSP_PATH_ATTR, encodeURIComponent(file) + '?element=' + encodeURIComponent(path));
        if (node.childElementCount)
            mapUnstamped(node, file, path);
    });
}
