# ai-inspector demo

Multi-app / multi-bundler playground for **ide-byebye**.

| App | Bundler | Command | Port |
| --- | --- | --- | --- |
| **React** (`react/`) | Vite | `pnpm dev` / `pnpm dev:react` | 5300 |
| **React** (`react/`) | webpack | `pnpm dev:react:webpack` | 5400 |
| **React** (`react/`) | rspack | `pnpm dev:react:rspack` | 5500 |
| **Vue 3** (`vue/`) | Vite | `pnpm dev:vue` | 5600 |
| **Vue 3** (`vue/`) | webpack | `pnpm dev:vue:webpack` | 5700 |
| **Svelte 5** (`svelte/`) | Vite | `pnpm dev:svelte` | 5800 |
| **Solid** (`solid/`) | Vite | `pnpm dev:solid` | 5810 |
| **Preact** (`preact/`) | Vite | `pnpm dev:preact` | 5820 |
| **React** (`rsbuild/`) | Rsbuild | `pnpm dev:rsbuild` | 5830 |
| **React** (`esbuild/`) | esbuild | `pnpm dev:esbuild` | 5840 |
| **React** (`farm/`) | Farm | `pnpm dev:farm` | 5850 |
| **Next.js 16** (`next/`) | Turbopack | `pnpm dev:next` | 5860 |
| **Next.js 16** (`next/`) | webpack | `pnpm dev:next:webpack` | 5870 |
| **Nuxt 4** (`nuxt/`) | Vite | `pnpm dev:nuxt` | 5880 |
| **SvelteKit 2** (`sveltekit/`) | Vite | `pnpm dev:sveltekit` | 5890 |
| **Angular 22** (`angular/`) | Angular CLI | `pnpm dev:angular` | 5900 |

React and Vue keep the todo pages, plus a row of portal / Teleport cases under the list. Next.js adds an overlay that portals into `<body>`. Every other app is a title plus one Ping button. Trigger the inspector by **holding ⌘ (Command) and clicking any element** (or `Alt+Shift+I` then click).

> Vue source mapping comes from the built-in stamper (`data-insp-path` on rendered DOM). Prompt context for `.vue` SFCs comes from the project's `@vue/compiler-dom`, so the `@file #range` handed to the agent is the picked element's exact span.

## Double-clickable HTML demo

Open [Forma.html](standalone/dist/Forma.html) directly from disk. Vue loads from cdnjs, then jsDelivr
and UNPKG if needed. The exporter pins all three scripts to the installed Vue version and SHA-384 digest.
For a disconnected browser, open [Forma.offline.html](standalone/dist/Forma.offline.html) with Vue embedded.
Both files include the inspector and all artwork. Neither requires a local web server.

Hold ⌘ or Ctrl and click an element, then choose a destination
beside the send arrow. The default is Codex App until you pick another destination.

Enter or Send requests an app draft directly. Your browser may ask before opening an external app.
This file cannot detect installed apps or list existing sessions. OpenCode links target Desktop 1.x.
Manual destinations and oversized drafts copy the full text for pasting. Only **预览提示词** opens a
local preview. No terminal launcher or background send runs in the file.

Optionally select screenshot scopes before sending, previewing or copying. The browser downloads each selected
capture once. Check its download list if it prompts for multiple downloads or a destination. The editable
screenshot folder affects the prompt only. Its default is the profile’s Downloads folder inferred from
the HTML path. When the profile is unknown, replace `~/Downloads` or `%USERPROFILE%/Downloads` with
your absolute download location. Each new selection starts with screenshots off.

The inspector gets the absolute path from the open file URL on each load, including after a move or rename.
Check the path before sharing copied text. Each file embeds the published standalone runtime and an editable
`text/html` template. Save edits inside that template and reload to update source lines. Keep its adjacent
`IdeByebye.mount()` call first in the inline script. If the browser omits the inline caller position, the
inspector uses structural references. Repeated rows use public `data-insp-item` keys for the primary selection,
inline chips and pin restoration. Missing or ambiguous instances cannot become screenshot targets.

To regenerate both files from [the template](standalone/index.html), run `pnpm demo:file` from the repository
root after `pnpm install`. This overwrites both generated copies, including any edits made directly in them.

## Standalone HTML preview with a local server

From the **repository root**, run `pnpm install` and `pnpm demo:html`. Open the local URL printed in the terminal.
The preview serves Vue 3's global build locally and stamps the HTML response before Vue mounts. No app bundler runs.
The first launch builds the inspector client if needed.

Try ⌘-click (Ctrl-click on Windows or Linux) on a poster. **Codex App** is selected by default, and the
picker remembers your last choice. To preview a prompt locally without sending it to an app, select
**预览提示词** before pressing Enter. Reorder the gallery and pick the same poster again. The template line and the
primary selection's `data-insp-item` key stay the same. Use only public identifiers for these keys.

Edit [standalone/index.html](standalone/index.html) to reload the preview. This demo serves only that trusted
fixture and supplies its labels, palette and Vue runtime. Opening it directly via `file://` skips those steps.

## Run

```sh
pnpm install

pnpm dev                     # react + vite          5300
pnpm dev:react               # react + vite          5300
pnpm dev:react:webpack       # react + webpack       5400
pnpm dev:react:rspack        # react + rspack        5500
pnpm dev:vue                 # vue + vite            5600
pnpm dev:vue:webpack         # vue + webpack         5700
pnpm dev:svelte              # svelte + vite         5800
pnpm dev:solid               # solid + vite          5810
pnpm dev:preact              # preact + vite         5820
pnpm dev:rsbuild             # react + rsbuild       5830
pnpm dev:esbuild             # react + esbuild       5840
pnpm dev:farm                # react + farm          5850
pnpm dev:next                # next + turbopack      5860
pnpm dev:next:webpack        # next + webpack        5870
pnpm dev:nuxt                # nuxt + vite           5880
pnpm dev:sveltekit           # sveltekit + vite      5890
pnpm dev:angular             # angular + cli         5900
```

Or with explicit flags:

```sh
node dev.mjs --app vue --bundler vite
node dev.mjs --app react --bundler rspack
node dev.mjs --app next --bundler webpack
```

From the package root, `npm test` boots each row on ports 35300–35315 and checks injection plus source location. Stop these dev servers first.

## How to test

1. **Hold ⌘** and move the mouse — the hovered element gets a highlight preview.
2. **⌘ + click** any element (heading, button, card, input, list item…).
3. The intent dialog opens with that element's **source location and context**.
4. Type your change request (e.g. "make this button rounded").
5. Click a footer agent: `Codex App` / `Claude App` / `Cursor` / `Grok Build` / `Claude Code CLI` / `OpenCode` / `Devin` / `Antigravity IDE` / `Antigravity`.

> After editing a bundler config the dev server restarts — **refresh the browser**.

### Portal cases

Open a case from the row under the task list, then ⌘ + click it. Each one should land on its own file, with the mount chain beside the chip:

| App | Case | ⌘ + click | Expected location |
| --- | --- | --- | --- |
| React | Dialog (via `ModalHost` in `App.jsx`) | the mask | the mask's line in `PortalDemo.jsx`, chip followed by `‹ App.jsx ‹ main.jsx` |
| React | Tight dialog | panel padding | the wrapper's line in `PortalDemo.jsx` |
| React | Card | card padding | the card, not the container above the buttons |
| React | Badge | the badge | the `<LibBadge>` line in `PortalDemo.jsx` |
| React | Library dialog (`LibDialog.jsx`, unstamped) | the mask | the `<LibDialog>` line in `PortalDemo.jsx` |
| Vue | Dialog (hand-written `<Teleport>`) | the mask | the mask's line in `TeleportDemo.vue`, chip followed by `‹ App.vue` |
| Vue | Library dialog (`LibDialog.vue`, unstamped) | the title bar | the `<LibDialog>` line in `TeleportDemo.vue` |
| Next.js | Open overlay (`LibOverlay.tsx`, unstamped) | the mask | the `<LibOverlay>` line in `app/PortalCase.tsx`, not `app/layout.tsx` |

## Key config

Every app uses zero-config inspector registration. Vite-family configs register `inspector()` before the framework plugin:

```js
// Vite (react/vite.config.js, vue/vite.config.js, svelte, solid, preact)
import inspector from 'ide-byebye'; // demo uses ../../dist/index.js
plugins: [inspector(), react() /* or vue() / svelte() / solid() / preact() */]
```

```js
// webpack
import inspector from 'ide-byebye/webpack';
plugins: [new HtmlWebpackPlugin(...), inspector()]
```

```js
// rspack
import inspector from 'ide-byebye/rspack';
plugins: [new rspack.HtmlRspackPlugin(...), inspector()]
```

```js
// rsbuild — demo/rsbuild/rsbuild.config.mjs
import inspector from 'ide-byebye/rsbuild';
plugins: [inspector()]
```

```js
// esbuild — demo/esbuild/dev.mjs rewrites a copy of index.html, not the source file
import inspector from 'ide-byebye/esbuild';
plugins: inspector({ htmlFiles: ['./dist/index.html'] })
```

```js
// Farm — farm() returns [stamp, inspector]
import inspector from 'ide-byebye/farm';
plugins: [...inspector()]
```

```js
// Next.js — demo/next/next.config.mjs
import withIdeByebye from 'ide-byebye/next';
export default withIdeByebye(nextConfig);
```

See the package root `../README.md` for the full option list (agents, recording, locale…).

## How it's wired

This demo imports the built plugin from `dist/` (not TypeScript source):

```js
import codeIntentInspectorPlugin from '../../dist/index.js';
```

In a real project, install the package and import the matching adapter:

| Bundler | Import |
| --- | --- |
| Vite | `ide-byebye` or `ide-byebye/vite` |
| webpack | `ide-byebye/webpack` |
| rspack | `ide-byebye/rspack` |
| rsbuild | `ide-byebye/rsbuild` |
| esbuild | `ide-byebye/esbuild` |
| Farm | `ide-byebye/farm` |
| Turbopack (Next) | `ide-byebye/next` (`withIdeByebye`) |
| Angular CLI | `ide-byebye/angular` (`angularProxy` + dev `scripts`) |
| Mako (Umi) | `ide-byebye/mako` *(data-insp-path only)* |
