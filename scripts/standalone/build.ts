import path from 'node:path';
import { build } from 'rolldown';
import { TRAE_URI_QUERY_LIMIT } from '../../src/server/agents/trae-route.js';
import { createCssTemplateMinifyPlugin } from '../client-css-minifier.js';
import { draftTemplates, FOLDER, TEXT } from './drafts.js';
import { DEFAULT_DEMO_AGENT, PREVIEW } from './host.js';

/** Public classic script served directly from the npm tarball. */
export const STANDALONE_FILE = 'standalone.js';

/**
 * Bundle a separate file-only runtime with the same styles and native routes as the plugin.
 * Boundary: only URL templates cross from Node. No Node adapters, tokens or project paths ship.
 * @param root Repository root. An incorrect directory fails entry resolution.
 * @param css Absolute module names from the regular client build. Omission loses CSS compaction.
 * @returns Resolves when the portable browser artifact is ready to pack.
 */
export async function buildStandalone(root: string, css: string[]) {
    const metadata = {
        links: draftTemplates(), text: TEXT, folder: FOLDER, traeLimit: TRAE_URI_QUERY_LIMIT,
        preview: PREVIEW, defaultAgent: DEFAULT_DEMO_AGENT,
    };
    await build({
        input: path.join(root, 'src/client/standalone/entry.ts'),
        platform: 'browser',
        transform: { define: { __CII_DRAFTS__: JSON.stringify(metadata) } },
        plugins: [createCssTemplateMinifyPlugin(css)],
        output: {
            file: path.join(root, 'dist', STANDALONE_FILE),
            format: 'iife', minify: true, comments: false,
        },
    });
}
