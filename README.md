# ricdom

[![CI](https://github.com/miyoshi-tec/ricdom/actions/workflows/ci.yml/badge.svg)](https://github.com/miyoshi-tec/ricdom/actions/workflows/ci.yml)
[![npm (alpha)](https://img.shields.io/npm/v/ricdom/alpha?label=npm)](https://www.npmjs.com/package/ricdom)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Build UI from plain functions and objects. Assign to state. The real DOM updates.**

- **One way to call everything.** No JSX, no template compiler, no DSL to learn. An HTML tag, a
  component of `ricdom/ui` and a component of your own are all called as `f(props, ...children)`,
  and each returns a plain object (`{ tag: 'div', children: [...] }`). In TypeScript the calls are
  type-checked and autocompleted; in plain JavaScript they run as they are.
- **Assign to state, and the screen follows.** `app.count += 1` re-renders. No store, no
  reducer, no subscription to wire up by hand.
- **No build step for your app.** One `<script>` tag or one `import` and it runs. ricdom
  itself is written in TypeScript, but your app does not have to be.

**[See it running](https://miyoshi-tec.github.io/ricdom/)**: [18 samples, sorted by component](https://miyoshi-tec.github.io/ricdom/examples/index.html),
and the [7 themes](https://miyoshi-tec.github.io/ricdom/examples/08-themes.html).

日本語版: [README.ja.md](README.ja.md)

**Where to start**

- **Try it in your own HTML** → [Quick start](#quick-start), right below.
- **Add it to an existing app** → [Which way to load ricdom](docs/GUIDE.md#which-way-to-load-ricdom)
  in the guide, then [Two rules to know first](#two-rules-to-know-first).
- **Have an AI write the app** → copy the instruction from [the site](https://miyoshi-tec.github.io/ricdom/#ai),
  or give it <https://miyoshi-tec.github.io/ricdom/llms.txt> together with your idea. That page has the rules,
  all components and two complete apps, and is short enough for an AI to read in one go.
  [llms-full.txt](https://miyoshi-tec.github.io/ricdom/llms-full.txt) adds every prop, but many AI tools read
  only its beginning. Both always describe the latest version; the text fixed to one version is at
  <https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/llms.txt>.
- **Move an app from RicDOM v1** → v2 is not source-compatible with v1. The
  [guide](docs/GUIDE.md) notes what differs from v1 where it matters, and
  [CHANGELOG.md](CHANGELOG.md) lists every change. v1 and v2 side by side:
  [docs/V1_VS_V2.ja.md](docs/V1_VS_V2.ja.md) (in Japanese).

## Quick start

Save this as an `.html` file and open it in a browser. It shows a counter: press **+** and
`0` becomes `1`. There is nothing to install and nothing to build.

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Counter</title>
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom.iife.js"></script>
<script>
  const { button, div, output } = ricdom.tags;

  ricdom.createApp('#app', { count: 0 }, (s) => div(
    button({ onclick: () => { s.count -= 1; } }, '-'),
    output(s.count),
    button({ onclick: () => { s.count += 1; } }, '+'),
  ));
</script>
```

`ricdom/ui` (components and themes) is a second script and a stylesheet:

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hello</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-ui.css">
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom.iife.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-ui.iife.js"></script>
<script>
  const { bindInput, createDialog, createTheme, uiButton, uiRow } = ricdomUI;

  ricdom.createApp('#app', {
    theme: createTheme({ palette: 'light' }), // or dark, teal, cyber, aqua, glass, glass-dark, auto
    name: '',
    dialog: createDialog({ title: 'Hello' }, (s) => `Nice to meet you, ${s.name}.`),
  }, (s) => uiRow(
    bindInput(s, 'name', { placeholder: 'Your name' }),
    uiButton({ variant: 'primary', onclick: () => { s.dialog.open = true; } }, 'Greet'),
  ));
</script>
```

Both pages load the **development build** (`ricdom.iife.js`, `ricdom-ui.iife.js`). It behaves
the same as the production build and also warns in the console about common mistakes; every
message starts with `ricdom: `. When you publish the page, add `.min` to the two file names
(`ricdom.iife.min.js`, `ricdom-ui.iife.min.js`): smaller files, without the warnings.

With a bundler, install the package and import it:

```sh
npm install ricdom@alpha
```

```js
import { createApp, tags } from 'ricdom';

const { button, div, output } = tags;
```

Native ES modules work without a bundler too:

```js
import { createApp, tags } from 'https://esm.sh/ricdom@2.0.0-alpha.58';
```

**ricdom is in alpha, so write the full version** in a CDN URL, as above. A range such as
`ricdom@2` does not match a pre-release; it starts to work with `2.0.0`. On npm, the alphas
are published under the `alpha` tag (`ricdom@alpha`).

**Which one to use.** The CDN line is the quickest way to try ricdom. For an app that has to
work offline, or that should not depend on a CDN (an Electron app, a kiosk, an intranet tool),
install the package and copy the files from `node_modules/ricdom/dist/` into your app. The
guide's [Which way to load ricdom](docs/GUIDE.md#which-way-to-load-ricdom) compares the options.

### From source

To run the sample pages in [examples/](examples/), or to work on ricdom itself, get the source
and build it once. Building needs [Node.js](https://nodejs.org/) 22.12 or newer (the version
the build tools require; CI runs Node.js 22). This is only for building from source: using the
published package needs no Node.js in the browser, and its `ricdom-icon` command runs on
Node.js 18 or newer.

```sh
git clone --depth 1 https://github.com/miyoshi-tec/ricdom.git
cd ricdom
npm ci
npm run build
```

This creates the `dist/` folder, which the sample pages load. Open **`examples/01-hello.html`**
in a browser (double-clicking the file is enough): the same counter appears. The default
branch always holds the latest released alpha. To pin an exact version instead, add
`--branch v2.0.0-alpha.N` with a tag from the
[tags page](https://github.com/miyoshi-tec/ricdom/tags).

## Where ricdom sits

| | UI tree | Reactivity | gzip | No build step | TS types | Distribution |
|---|---|---|---|---|---|---|
| VanJS | function calls (`tags.div(...)`) | own state (`.val`) | ~1KB | yes | yes | npm/CDN |
| Alpine.js | HTML attributes (`x-data`) | Proxy | 7–15KB | yes | partial | CDN-first |
| petite-vue | HTML attributes (`v-`/`@`/`:`) | Vue 3-style Proxy | ~6KB | yes | yes | CDN |
| htmx | HTML attributes (`hx-*`) | none (server-driven) | ~14KB | yes | partial | CDN/npm |
| Lit | tagged templates + Web Components | `@property` decls | 5–6KB | mostly | first-class | npm/CDN |
| Preact + htm | tagged templates | VDOM diff (+ Signals) | ~4KB | yes | yes | npm/CDN |
| Solid.js | JSX | signals (no VDOM) | ~7.6KB | **no** | first-class | npm |
| Mithril | `m(sel, attrs, children)` → vnode | VDOM diff, manual redraw | ~8.8KB | yes | bundled | npm/CDN |
| **ricdom** | **function calls (`tags.div(...)`) that return plain objects** | **Proxy (shallow)** | **~5.6KB (core)** | yes | first-class | npm/jsDelivr (alpha) |

What ricdom combines: a UI tree made of plain objects (you can also write, store or load the
objects themselves), state you change by plain assignment, and no required build step. (ricdom is in alpha: on npm it
is published under the `alpha` tag — see [Quick start](#quick-start).)

## What's in the box

- **`ricdom`** — the core: plain-object tree → real DOM, the tag functions (`tags`) and
  `component()`, shallow-Proxy reactivity, a
  render scheduler with an rAF+timeout backstop, islands for externally-managed subtrees.
  The core bundle is about 5.6KB gzipped.
- **`ricdom/ui`** — 30 components (buttons, inputs, layout, markdown/code display, dialog,
  menu, popover, toast, tooltip, splitter, tabs, accordion, a dat.GUI-style tweak panel,
  and more). The interactive ones follow the WAI-ARIA APG patterns (focus trap, roving
  tabindex, keyboard navigation), and that behavior is tested in a real browser. The styles
  are distributed as one CSS file (`ricdom-ui.css`). 7 themes, incl. frosted glass for transparent Electron windows,
  and `auto`, which follows the light or dark setting of the operating system. Controls take
  their size from the text. The stylesheet needs Chrome or Edge 123, Firefox 120 or Safari 17.5.
- **`ricdom/icons`** + `ricdom-icon` CLI — a small bundled icon set as tree-shakable
  named exports, plus a CLI that fetches and converts any [Lucide](https://lucide.dev/)
  icon on demand. Icon path data is never meant to be hand-written.
- **`ricdom/md-editor`** — opt-in, own IIFE, adds nothing to `ricdom/ui`'s bundle.
  `createUiMdEditor` gives a `uiTextarea` that colors Markdown syntax as you type.
- Not in the box: an LZ self-extracting build. For single-file distribution
  without gzip, use the separate MIT tool
  [ricdom-lz](https://github.com/miyoshi-tec/ricdom-lz) (needs `'unsafe-eval'` in CSP;
  the IIFE bundles assign `globalThis.ricdom`/`ricdomUI` explicitly so they survive
  function-scoped `eval`).

## Status

`2.0.0-alpha` — the main features are in place and under active testing, but the API can
still change before `2.0.0`: an alpha may rename or remove something. Pin an exact version;
[CHANGELOG.md](CHANGELOG.md) lists what changed. From `2.0.0-alpha.41`, each alpha is
published to npm under the `alpha` tag and is also an annotated git tag (`v2.0.0-alpha.N`).

This is the successor to [RicDOM v1](https://github.com/miyoshi-tec/RicDOM-v1) (now in
maintenance mode), rebuilt in TypeScript with camelCase APIs, keyboard and focus behavior
that is tested in a real browser, and a CI pipeline that runs those tests. It is not
source-compatible with v1 — see [CHANGELOG.md](CHANGELOG.md) for the breaking changes if
you're migrating an existing v1 app.

License: [MIT](LICENSE). Every `.js` and `.css` file in `dist/` starts with a one-line notice
(name, version, license, copyright holder). Of the 36 bundled icons, 23 derive from Feather (MIT)
and 5 from Lucide (ISC), and the chevron of the accordion and the tweak panel is Feather's; their
notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Author and contact

ricdom is developed and maintained by **Miyoshi Seisakusyo** (三好製作所).
Contact: <support@miyoshi-seisakusyo.jp>.

For bugs and questions, please use
[GitHub issues](https://github.com/miyoshi-tec/ricdom/issues). For a suspected security
vulnerability, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Two rules to know first

Most "why did this not work" questions come down to one of these two. The
[guide](docs/GUIDE.md) (chapters 3 and 5) and [SPEC.md](docs/SPEC.md) (§3 and §6) have the
details.

**1. State is tracked two levels deep. Below that, replace the parent.**

```js
app.count = 1;              // tracked: re-renders
app.user.name = 'Rin';      // tracked: one level into an object
app.todos.push({ title: 'Tea', done: false });  // tracked: one level into an array
app.user.address.city = 'Kyoto';   // NOT tracked: nothing re-renders
app.todos[0].done = true;          // NOT tracked: the third level

// To change something deeper, assign a copy of the parent:
app.user = { ...app.user, address: { ...app.user.address, city: 'Kyoto' } };
```

**2. The name says how to use a component.**

| Name | Where it goes | Called in `render`? |
|---|---|---|
| `ui…` (`uiButton`, `uiInput`, …) | nowhere: it is a function | yes, where it shows |
| `create…` (`createDialog`, `createMenu`, `createPopover`, `createToast`, `createTheme`) | the first level of the app's state | no: it has no place on the page |
| `createUi…` (`createUiTabs`, `createUiSplitter`, `createUiTooltip`, …) | the first level of the app's state | yes, where it shows |

A component whose name starts with `create` keeps state of its own, such as open or closed. Put
each one directly in the state you give to `createApp`, with its settings and content; anywhere
else (made inside `render`, or nested deeper in the state) it draws nothing and logs one error:

```js
ricdom.createApp(
  '#app',
  { toast: ricdomUI.createToast() },
  (s) => ricdomUI.uiButton({ onclick: () => s.toast.show('Saved!') }, 'Save'),
);
```

Making and drawing such a component are the same call, `f(props?, ...children)`:
`createUiTabs({ items })` makes it and `s.tabs()` draws it inside `render`. Changing it is an
assignment: `s.dialog.open = true` in an event handler, and
`s.dialog.open` reads what it holds now — its props are read and written like those of an
object, so `bindSelect(s.theme, 'palette', …)` works on a component too. A value you give stays as it was; a function `(s) => …` is called at every draw, so
content that reads the state is given as a function. A dialog, a menu and a popover are opened
by a button of your own: `s.dialog.open = true`, or `s.menu.openAt(button)` for a menu or a
popover, which opens below that button.

## Learn more

- [TUTORIAL.md](docs/TUTORIAL.md) — the introduction: from the first button to data binding, with live code
- [GUIDE.md](docs/GUIDE.md) — task-oriented chapters: components, themes and CSS, Electron, moving from v1
- [SPEC.md](docs/SPEC.md) — the full contract: diffing rules, reactivity, every
  component's props and ARIA behavior
- [examples/](examples/) — 18 numbered sample pages. Build ricdom once ([From source](#from-source)); after that
  each page opens straight from your clone with no further build. On GitHub these links show
  the page source, not the running page — open `examples/index.html` from your clone.
- [llms.txt](llms.txt) — what an AI needs to write an ordinary app; [llms-full.txt](llms-full.txt) adds every prop and more examples
- [CHANGELOG.md](CHANGELOG.md) — release history
- [CONTRIBUTING.md](CONTRIBUTING.md) — developing ricdom itself
