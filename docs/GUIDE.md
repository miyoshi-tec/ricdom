# ricdom GUIDE

A practical, task-oriented guide: components, themes and CSS, Electron, islands, and moving an
app from RicDOM v1.

**How to read the code.** There are two kinds of code block in this guide:

- A block that loads ricdom with `<script src>` (the first one in chapter 1) is a **complete
  page**. Save it as an `.html` file, open it in a browser, and it runs: there is nothing to
  install and no build step.
- Every other block is a **fragment**: it shows only the part being discussed, and most are
  written with ESM `import`s so you can see where each name comes from. To run one in a plain
  HTML page, put it inside the `<script>` of the chapter 1 page, leave the `import` line out,
  and use the globals instead (`ricdom.createApp`, `ricdom.tags`, `ricdomUI.uiButton`); fragments that use
  `ricdom/ui` also need the three lines shown in chapter 4. Chapter 1 explains both forms.

For whole pages that run as they are, see the numbered samples in [`examples/`](../examples/).

New to ricdom? Start with the [tutorial](TUTORIAL.md) ([日本語](TUTORIAL.ja.md)), which
introduces the core from the first button on. For the full contract behind everything shown
here, see [SPEC.md](SPEC.md).

1. [Setup](#1-setup)
2. [Writing a tree](#2-writing-a-tree)
3. [Changing state re-renders — and the one trap](#3-changing-state-re-renders--and-the-one-trap)
4. [Wiring up inputs](#4-wiring-up-inputs)
5. [Components and `use()`](#5-components-and-use)
6. [Theme and CSS](#6-theme-and-css)
7. [Dialog and popup](#7-dialog-and-popup)
8. [The tweak panel](#8-the-tweak-panel)
9. [Islands: coexisting with a `<canvas>`](#9-islands-coexisting-with-a-canvas)
10. [Markdown-colored textarea](#10-markdown-colored-textarea)
11. [Next steps](#11-next-steps)

---

## 1. Setup

One `<script>` tag is enough. Save this as `try.html` and open it in a browser:

```html
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom.iife.min.js"></script>
<script>
  const { div } = ricdom.tags;

  ricdom.createApp('#app', { count: 0 }, (s) => div(`count: ${s.count}`));
</script>
```

Every `<script src>` and `<link href>` in this guide loads from that CDN (jsDelivr, which
serves the files of the npm package). The version is written out in full on purpose: ricdom
is in alpha, and a range such as `ricdom@2` does not match a pre-release.

While developing, load `ricdom.iife.js` instead (the same URL without `.min`) — the unminified
build with dev-mode warnings (deep-assignment misses, duplicate keys, invalid theme names)
enabled. Ship `.iife.min.js`, which has that code removed. The same pair exists for `ricdom-ui`.

With a bundler, install the package (`npm install ricdom@alpha`) and import it
(`import { createApp, tags } from 'ricdom'`). Native ES modules work without a bundler too, from
`https://esm.sh/ricdom@2.0.0-alpha.44`.

For an app that has to work offline, or that should not depend on a CDN, keep your own copy
of the files: see [Which way to load ricdom](#which-way-to-load-ricdom) below.

Both forms give you exactly the same API — `ricdom` (the global) and the module's exports are
the same functions. The code below is written as ESM `import`s to show where each name comes
from. **With the `<script>` tags, leave the `import` line out** and use the `ricdom.` /
`ricdomUI.` global prefix instead (`ricdom.createApp(...)`, `ricdomUI.uiButton(...)`). Where a
fragment calls a tag by its name, such as `div(...)`, it assumes `const { div } = tags;`
(`ricdom.tags` with the `<script>` tags).

### Which way to load ricdom

All of these load the same code. Choose by where the page runs:

| Where it runs | Load it this way |
|---|---|
| Trying it out, a demo, a snippet in a post | **From a CDN**: one `<script>` line, nothing to install |
| An app people rely on: an Electron app, a kiosk, an intranet tool, a site with a strict CSP | **From your own copy**: install from npm, copy the files into the app |
| A project that already uses a bundler (Vite, webpack, esbuild) | **With `import`**: install from npm and import |

A CDN is the quickest start, but the page then needs the network, and the CDN, every time it
opens. An app that has to work offline, or that should keep working when a CDN is slow or
down, should carry its own copy.

**Keeping your own copy.** Install the exact version, then copy the files you load out of
`node_modules/ricdom/dist/`:

```sh
npm install --save-dev --save-exact ricdom@2.0.0-alpha.44
```

| File | What it is |
|---|---|
| `ricdom.iife.min.js` | the core (`ricdom.iife.js` while developing) |
| `ricdom-ui.iife.min.js` and `ricdom-ui.css` | the components (`ricdom-ui.iife.js` while developing) |
| `ricdom-md-editor.iife.min.js` | the Markdown editor (§10) |

Then point `<script src>` and `<link href>` at your copies.

- **Copy with a script, and keep one test that the copies match** the files in
  `node_modules/ricdom/dist/` byte for byte. If you raise the version in `package.json` and
  forget to copy, the app keeps running the old files and nothing tells you. (Where git
  converts line endings, `core.autocrlf=true`, mark the copied files `-text` in
  `.gitattributes`; otherwise the comparison fails after a checkout.)
- **Copy `node_modules/ricdom/LICENSE` too** when you distribute the app. Each `.js` and `.css`
  file starts with a one-line notice (name, version, license, copyright holder), so a copied
  file still says what it is; the full license text is in `LICENSE`. `THIRD_PARTY_NOTICES.md`
  concerns only the bundled icons of `ricdom/icons`.
- `--save-dev` is enough, because the app does not read `node_modules` at run time. In an
  Electron app, it also keeps the packager from shipping `node_modules/ricdom` a second time.
- `--save-exact` writes the version without `^`. Until `2.0.0`, an alpha may rename or remove
  things, so move to a new version on purpose.

**An Electron app without a bundler** can also skip the copy and point at the package
directly (`<script src="../node_modules/ricdom/dist/ricdom.iife.min.js">`). In that case put
ricdom in `dependencies` (`npm install --save-exact ricdom@2.0.0-alpha.44`): packagers such as
electron-builder leave `devDependencies` out of the app.

To run the sample pages in `examples/`, get the source and build it once: see the
README's [From source](../README.md#from-source).

---

## 2. Writing a tree

`tags` has one function per HTML / SVG tag. No JSX, no template syntax: a tree is function calls
inside function calls.

```js
import { createApp, tags } from 'ricdom';

const { li, ul } = tags;

createApp('#app', {}, () => ul(
  li('one'),
  li('two'),
  li('three'),
));
```

- The arguments are the children: strings/numbers become text, `null`/`false`/`undefined` render
  as nothing, and arrays are flattened, so `ul(items.map((x) => li(x)))` works as it is.
- To set attributes, pass an object **first**. Its keys become attributes, properties, or (for
  `on*` keys) event handlers:

```js
button({ class: 'primary', disabled: false, onclick: () => alert('hi') }, 'Click')
```

- Attribute names are the ones you write in HTML or SVG: `for`, `class`, `stroke-width`. In
  TypeScript each tag accepts only its own attributes, so a misspelled name is an error.
- A tag whose name is not a JavaScript identifier is reached with brackets: `tags['my-element']()`.

### One way to call everything

The components of `ricdom/ui` are called in the same way: the props first (they can be left out
where none is required), then the children.

```js
div({ class: 'bar' }, 'Hello')               // a tag
uiButton({ variant: 'primary' }, 'Save')     // a component of ricdom/ui
card({ title: 'Settings' }, p('...'))        // a component of your own
```

To write that last one, wrap a function in `component()`. It receives the props and the children
separately, so it does not have to sort out its arguments:

```ts
import { component, tags } from 'ricdom';

const { h2, p, section } = tags;

const card = component<{ title: string }>(({ title }, children) =>
  section({ class: 'card' }, h2(title), children),
);

card({ title: 'Settings' }, p('First line'), p('Second line'));
```

A part that takes no children needs no wrapper: a plain function that returns a node is enough.

### What these functions return

Each call returns a plain object, and that object is what ricdom draws and compares:

```js
button({ type: 'button' }, 'OK')
// → { tag: 'button', type: 'button', children: ['OK'] }
```

Writing the object yourself means exactly the same thing. Do that when the tree **is** data: shapes
kept in the state (`examples/16-svg-editor.html`), or a screen loaded from JSON. Both forms can be
mixed in one tree.

---

## 3. Changing state re-renders — and the one trap

`createApp(target, state, render)` returns an **app handle**. Assigning to a property of
that handle schedules a re-render:

```js
import { createApp, tags } from 'ricdom';

const { button, div, output } = tags;

const app = createApp('#app', { count: 0 }, (s) => div(
  button({ onclick: () => { app.count -= 1; } }, '-'),
  output(s.count),
  button({ onclick: () => { app.count += 1; } }, '+'),
));
```

Notice the render callback's own parameter, `s`, and the outer `app` handle refer to the
**same reactive object** — you can write to either one (`s.count = 1` inside an event
handler works exactly like `app.count = 1`). What does *not* work is writing to the plain
object you originally passed in:

```js
const state = { count: 0 };
const app = createApp('#app', state, (s) => div(s.count));

state.count = 1;   // ❌ nothing happens — `state` was never made reactive, only wrapped
app.count = 1;      // ✅ this is the reactive handle — re-renders
```

This is the single most common thing people trip on, so it's worth internalizing early:
**`createApp` wraps your object, it does not mutate it.** Only the returned handle (and
the `s` your render function receives) is reactive. Once you're in the habit of reading
and writing through `app`/`s`, this never comes up again.

### One more rule: shallow

The reactive wrapper only tracks the state object's own top-level properties, plus one
level into any object-valued property:

```js
app.user = { name: 'x' };      // ✅ tracked (top level)
app.user.name = 'y';            // ✅ tracked (one level in)
app.user.address.city = 'z';    // ❌ not tracked (two levels in)
```

To update something nested two or more levels deep, shallow-copy the level that changed:

```js
app.user = { ...app.user, address: { ...app.user.address, city: 'z' } };
```

In a development build, writing to an untracked nested path like that still writes the
value — it just won't re-render on its own. If you write the nested value and then, in the
same synchronous task, trigger a render some other way (e.g. `app.user = { ...app.user }`,
matching the shallow-copy pattern above), nothing is logged — the render picks up your
nested write along with everything else. Only if nothing ends up triggering a render does
`console.warn` fire, once per path, at the end of that task — that's the actual bug this
warning is for.

---

## 4. Wiring up inputs

`ricdom/ui` ships plain-function form controls plus `bind*` helpers for the common
two-way case. Add the UI package:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom-ui.css">
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom.iife.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom-ui.iife.min.js"></script>
```

Put the `ricdom-ui.css` `<link>` **before your own stylesheet**. The sheet is a base layer:
it styles inputs, textareas, buttons and selects too (every control has
`font-family: inherit; font-size: 1em`, so they follow your page's font — see SPEC §10.1;
`.ric-select { width: 100% }`, …) at single-class specificity, so an app rule of the same
specificity wins only if it comes later. `injectStyles()` appends a `<style>` at the end of
`<head>`, so if you use it instead of a `<link>`, call it before your own stylesheets load.

```js
import { createApp, tags } from 'ricdom';
import { bindInput, uiText } from 'ricdom/ui';

const { div } = tags;

createApp('#app', { name: '' }, (s) => div(
  bindInput(s, 'name', { placeholder: 'Your name' }),
  uiText(`Hello, ${s.name || 'stranger'}!`),
));
```

`bindInput(s, 'name', props)` is shorthand for wiring `value`/`oninput` yourself:

```js
uiInput({
  value: s.name,
  oninput: (ev) => { s.name = ev.target.value; },
});
```

`bindTextarea`, `bindCheckbox`, `bindSelect`, and `bindRange` follow the same pattern for
their respective controls (`bindCheckbox(s, 'agree', 'I agree')` takes its label as a child). Reach for the plain `uiInput`/`uiCheckbox`/… functions directly
whenever you need custom logic in the handler instead of a straight assignment.

---

## 5. Components and `use()`

Stateless components (everything in the previous chapter) are just functions you call.
Stateful components — ones that hold their own open/closed state and need somewhere to
render into, like a dialog — are different: you register them once with `app.use()`, and
call the returned handle inside `render` every time. `createApp` renders synchronously
before it returns, so register the part in the `setup` option — it runs right before that
first render, so the part is already usable on the very first call:

```js
import { createApp } from 'ricdom';
import { createToast, uiButton } from 'ricdom/ui';

let toast;
const app = createApp(
  '#app',
  {},
  () => {
    return uiButton({ onclick: () => toast.show('Saved!', { type: 'success' }) }, 'Save');
  },
  { setup: (a) => { toast = a.use(createToast()); } },
);
```

A toast draws nothing at the place where you would call it, so this `render` does not call
`toast()` at all: registering it and calling `toast.show()` is enough. Components that do draw
something — a dialog, a menu with its button, a tooltip around a button — are called inside
`render`, as chapter 7 shows.

(Without `setup`, you'd have to make `render` return a placeholder until `use()` has run,
then trigger another render — `setup` exists so you don't have to.)

There's a second sanctioned way to untangle the same circular dependency (the part needs
the app handle; the render function needs the part): pass a render function that renders
nothing yet, and assign the real one to `app.render` once you have what you need. This is
useful when building the render function itself is involved enough that you'd rather do it
outside `createApp`'s call site:

```js
const app = createApp('#app', {}, () => null); // nothing to render yet
const toast = app.use(createToast());
app.render = () => { toast(); return uiButton({ onclick: () => toast.show('Saved!') }, 'Save'); };
```

Assigning to `app.render` re-renders synchronously right away, same as assigning to any
other property on the handle — there's no lenient mode where a missing/placeholder render
function skips the first paint.

**Pitfall (a pilot migration, 2.0.0-alpha.9): `createApp` runs its first render
synchronously, during the call itself** — so if the render function you pass closes over
a `const` declared *after* that `createApp(...)` call in the same module, you hit a
temporal-dead-zone `ReferenceError`, not a `console.error`-and-NOOP like the `use()`
mistake above:

```js
// ❌ ReferenceError: Cannot access 'CONFIG' before initialization.
// createApp's synchronous first render calls the render function immediately,
// and CONFIG's `const` declaration hasn't executed yet at that point.
const app = createApp('#app', {}, () => uiText(CONFIG.title));
const CONFIG = { title: 'Settings' };
```

The fix is the same shape as the two patterns above: either declare `CONFIG` before the
`createApp(...)` call, or use the `() => null` + `app.render = ...` pattern shown above so
the *real* render function (the one referencing `CONFIG`) isn't wired up — and therefore
never executed — until after `CONFIG` exists. This is the same underlying reason v1 code
that assigned `handle.render = render` after building up its dependencies never hit this:
the real render function simply wasn't called until you attached it, same as the `app.render`
pattern above.

If you forget the `app.use(...)` step and call `createToast()()` directly, nothing
crashes — `ricdom/ui` logs one `console.error` explaining the fix and renders nothing.
There's no implicit wiring to get subtly wrong: either a part is registered with `use()`,
or it visibly isn't.

---

## 6. Theme and CSS

`applyTheme` sets a family of `--ric-*` CSS variables (plus the native `color-scheme`
property) as inline style on whatever element you give it — themes are per-element, not
global, so different parts of a page can carry different themes at once:

```js
import { applyTheme } from 'ricdom/ui';

applyTheme(document.getElementById('app'), { theme: 'dark', density: 'compact' });
```

Built-in themes: `light`, `dark`, `teal`, `cyber`, `aqua`, `glass`, `glass-dark`. Densities:
`comfortable` (default), `compact`, `tight`. You can also pass your own
`{ '--ric-color-accent': '#e91e8c', ... }` object as `theme` for a fully custom palette, or
`createTheme('teal', { ... })` to start from a bundled theme and override just a few
variables.

`applyTheme` also paints `background`/`color`/`font-size` on the element itself
(background/color since 2.0.0-alpha.3, font-size added in alpha.6) — with v1's
`create_ui_page` gone, this is what makes the element you called it on actually look
themed, not just its descendants (which pick up the `--ric-*` variables through normal CSS
inheritance either way).

If you skipped the `<link rel="stylesheet">` in chapter 4 (e.g. a pure `<script>`-only
page), call `ricdomUI.injectStyles()` once instead — it inserts the same stylesheet at
runtime and is safe to call more than once.

### Electron: sending state over IPC

`ipcRenderer.invoke('save', s.notes)` works with `ricdom.iife.min.js` and fails with the development build
(`An object could not be cloned`): what you read through the state can be a Proxy, and IPC cannot copy one.
Read from the object you passed to `createApp` instead, or send a plain copy. Both work in both builds
([SPEC.md §3](SPEC.md#3-reactivity) has the details):

```js
const state = { notes: [] };
const app = createApp('#app', state, render);
window.api.save(state.notes);                              // the original object: never a Proxy
window.api.save(JSON.parse(JSON.stringify(app.notes)));    // or a plain copy
```

### Frosted glass over the desktop (Electron)

`glass`/`glass-dark` (`2.0.0-alpha.18`) model Windows 11 Acrylic / iOS translucency:
floating surfaces (dialog, popup, dropdown, toast, tooltip, panel, the tweak panel) get a
`backdrop-filter` blur via the `--ric-surface-blur` token, and controls (`uiInput` etc.)
stay translucent (`rgba()` backgrounds) without the blur itself — see SPEC.md §8 for which
surfaces get it and why controls don't.

In a plain browser, `glass` looks right out of the box because its `--ric-color-bg` is a
built-in gradient. In an Electron app with a transparent window, you want the *real*
desktop behind your UI instead of that gradient — override `--ric-color-bg` to
`'transparent'`:

```js
// main process
const win = new BrowserWindow({
  backgroundMaterial: 'acrylic', // or 'mica' | 'tabbed' — Windows 11 22H2+, Electron 22+
  backgroundColor: '#00000000', // fully transparent — an opaque backgroundColor (even the
  // Electron default) blocks acrylic/mica entirely on Windows, rendering `glass` as solid
  // white instead of translucent. If you already set backgroundColor for another reason,
  // change it to '#00000000' (or drop the option) rather than adding a second one.
  // macOS: vibrancy: 'under-window' (or 'sidebar') instead of backgroundMaterial
  // Linux / other: best effort — transparent: true, frame: false
});
```

```js
// renderer, after the window is created with the options above
document.documentElement.style.background = 'transparent';
document.body.style.background = 'transparent';
applyTheme(document.getElementById('app'), {
  theme: createTheme('glass', { '--ric-color-bg': 'transparent' }),
});
```

This `createTheme('glass', ...)` form keeps the same `prefers-reduced-transparency`
fallback and `data-ricdom-theme="glass"` attribute as passing the plain string `'glass'`
would (`2.0.0-alpha.19`, via the `--ric-theme` marker every bundled palette carries — see
SPEC.md §8) — you don't lose either by overriding `--ric-color-bg`.

This override only clears the *page* background — `--ric-color-bg` is read solely by
`[data-ricdom-theme]`, the paint rule on the element you called `applyTheme` on. Every
floating/container surface (dialog, popup, toast, tooltip, dropdown, `uiPanel`, the tweak
panel) reads its own surface token instead (`--ric-color-control`, `--ric-popup-bg`,
`--ric-panel-bg`, `--ric-tooltip-bg` — see SPEC.md §8), so those keep their own translucent
`glass`/`glass-dark` background and stay visible over whatever desktop shows through. As of
`2.0.0-alpha.20` this is true for `uiPanel`/the tweak panel too — before that, both read
`--ric-color-bg` directly and went fully transparent under this exact recipe (reported by
App-D, #16).

The OS-level window material (`backgroundMaterial`/`vibrancy`/`transparent`) supplies the
blur of the *desktop* behind your whole window; `--ric-surface-blur` adds a second,
per-surface blur on top of that for dialogs/popups/etc., the same way it would over any
other background. Performance note: `backdrop-filter` is not applied to controls
specifically because its cost scales with the number of elements using it — a handful of
floating surfaces is fine, hundreds of inputs would not be.

`prefers-reduced-transparency` is checked once, when `applyTheme` runs — not a live
subscription (SPEC.md §8). To track the setting live, re-apply the theme on change:

```js
matchMedia('(prefers-reduced-transparency: reduce)').addEventListener('change', () => {
  applyTheme(document.getElementById('app'), { theme: 'glass' });
});
```

Be honest about scope: this is a look, not a guarantee — your app still owns its own
background wherever the window itself is transparent (e.g. behind content `glass`'s
surfaces don't cover).

### Frameless + `backgroundMaterial` and a real maximize (reported by App-B, pilot #6)

On Electron 32 / Windows 11, a frameless (`frame: false`) window with `backgroundMaterial`
set turns solid black the moment it's actually maximized — `win.maximize()`, Win+↑, a
title-bar double-click, or dragging to the screen top all trigger it, and it never recovers
even after un-maximizing. This is a Chromium custom-frame issue, not anything `applyTheme`
or `--ric-*` tokens do — `frame: true` windows are unaffected, and none of re-applying
`setBackgroundMaterial`, `setBackgroundColor`, nudging the bounds, hide/show, minimize/
restore, or toggling fullscreen (12 attempts) brings the acrylic back. Working recipe:
disable the real maximize and fake it instead.

```js
// main process
const win = new BrowserWindow({ frame: false, backgroundMaterial: 'acrylic', maximizable: false, /* ... */ });
win.setMaximizable(false); // belt and suspenders — some platforms still expose Win+↑

let restoreBounds = null;
function toggleMaximize() {
  if (restoreBounds) {
    win.setBounds(restoreBounds);
    restoreBounds = null;
  } else {
    restoreBounds = win.getBounds();
    win.setBounds(screen.getDisplayMatching(restoreBounds).workArea); // pseudo-maximize
  }
}
```

Wire your title bar's maximize button to `toggleMaximize()` instead of `win.maximize()`.
Half-snap (Win+←/→), minimize, drag regions, rounded corners, and the window shadow all
keep working normally — just skip persisting bounds while pseudo-maximized. Note
`transparent: true` is not needed alongside `backgroundMaterial` and would break frameless
drag/Aero Snap if added.

### Derived tokens must live on the themed element, not `:root`

`applyTheme` writes `--ric-*` as **inline style on the element you called it on**, and CSS
custom properties only inherit downward — a `:root` rule referencing them (e.g.
`color-mix(in srgb, var(--ric-color-fg) ...)`) sits *above* that element in the DOM and
never sees the values, so it silently resolves to nothing. Scope your own derived tokens to
the same element (or an attribute selector that matches it) instead:

```css
/* wrong: :root is never a descendant of the applyTheme'd element */
:root { --app-hover: color-mix(in srgb, var(--ric-color-fg) 8%, transparent); }
/* right */
[data-ricdom-theme] { --app-hover: color-mix(in srgb, var(--ric-color-fg) 8%, transparent); }
```

### `glass-dark` over a bright wallpaper

If the real desktop behind a transparent window is light-colored, `glass-dark`'s
near-white text can lose contrast against it. Rather than reintroducing an opaque
`--ric-color-bg`, keep the glass look and add back just enough contrast with a translucent
scrim:

```js
applyTheme(el, { theme: createTheme('glass-dark', { '--ric-color-bg': 'rgba(15,23,42,0.35)' }) });
```

(As of `2.0.0-alpha.22` the bundled `glass`/`glass-dark` surface tokens already target AA
contrast against a pure-white/pure-black wallpaper — see the contrast FACT in SPEC.md §8 —
so this scrim is now for extra headroom or a specific known wallpaper, not a baseline fix.)

### Give containers with no background of their own a surface

`ricdom/ui` controls (`uiPanel`, dialogs, popups, …) all read a surface token
(`--ric-panel-bg`, `--ric-popup-bg`, …, see SPEC.md §8) precisely so the Electron
transparent-window recipe above doesn't hollow them out. But plain layout containers you
build yourself — a header bar, a footer, a status bar — have no background of their own
unless you give them one, so under this recipe they sit directly on the wallpaper, not on
`--ric-color-bg`. This is the opposite direction from the advice everywhere else on this
page ("remove opaque backgrounds so the desktop shows through"): here, a container holding
`--ric-color-fg`-colored text needs a surface added back, e.g.
`background: var(--ric-panel-bg)` (or `--ric-color-control`/your own translucent value),
or its text loses contrast against whatever happens to be behind the window — the same
underlying problem the contrast FACT above addresses for the bundled surfaces, just for
containers RicDOM doesn't style for you.

### Acrylic/Mica can fall back to a solid color

Windows 11 itself — not `ricdom`, not your app — swaps `backgroundMaterial: 'acrylic'`/
`'mica'` for a solid color whenever the window isn't the active/focused one (`IsInputActive`
in Windows' own design), and also when transparency effects are turned off in Settings, on
battery saver, over Remote Desktop, or on a weak/unsupported GPU. If your window looks like
`glass` only while focused and turns opaque the moment focus moves elsewhere, that's this —
not a bug to work around in `--ric-*` tokens. `win.blur()` does **not** reliably reproduce
it for local testing; only a real focus change to another window (e.g. actually clicking a
different app) does.

### Theming inline SVG: `var()` works in CSS, not in presentation attributes

If your app draws its own SVG (a chart, a gear outline, crosshairs), note that SVG
*presentation attributes* such as `stroke="…"`/`fill="…"` do not accept `var(--ric-color-fg)`
— the attribute value is parsed as a color, and the `var()` reference is invalid there.
Give the element a class and set the color in CSS instead, where custom properties resolve
normally (reported by the App-K pilot, which themes its crosshair lines this
way across all seven themes):

```css
.gear-crosshair { stroke: var(--ric-color-fg-muted); }
```

```js
line({ class: 'gear-crosshair', x1: 0, y1: -10, x2: 0, y2: 10 })
```

Plain browser apps with no native window still get a complete `glass`/`glass-dark` — the
themes' built-in `--ric-color-bg` gradient is what the frost sits on, so the "transparent
window" steps above simply don't apply (same pilot: a `file://`-opened static page, 7/7
themes, no app-side workarounds).

---

## 7. Dialog and popup

Accessibility (focus trap, `Escape` handling, ARIA roles) is the library's job, not yours
— you just supply content. Call the dialog in `render`, also while it is closed, and open it from a
button of your own:

```js
import { createApp } from 'ricdom';
import { createDialog, uiButton, uiRow } from 'ricdom/ui';

let dlg;
const app = createApp(
  '#app',
  {},
  () => uiRow(
    uiButton({ onclick: () => dlg.open() }, 'Delete item'),
    dlg(
      {
        title: 'Are you sure?',
        actions: [uiButton({ variant: 'primary', onclick: () => { /* ... */ dlg.close(); } }, 'Delete')],
      },
      'This cannot be undone.',
    ),
  ),
  { setup: (a) => { dlg = a.use(createDialog()); } },
);
```

Here the dialog remembers by itself whether it is open. If your own state should decide, pass `open`, and
`onOpenChange` to hear what the user wants:

```js
dlg(
  {
    open: s.showDialog,
    onOpenChange: (next, reason) => { s.showDialog = next; }, // reason: 'overlay' | 'close-button' | 'escape' | 'api'
    title: 'Are you sure?',
  },
  'This cannot be undone.',
);
```

**Every component with a state works this way.** For a state `x` there is `x` (your app decides),
`defaultX` (only the first value; the component decides from then on) and `onXChange(next)`: `open` for
dialogs, accordions and folders, `value` for tabs, `size` and `open` for a splitter
([SPEC.md §6](SPEC.md#6-use-and-the-component-contract)).

**A trap when the dialog body starts with an input (App-E, pilot 8)**: a dialog's default
initial focus (SPEC.md §10.3.1c) can land on the first focusable element in the body, so if
that's a `textarea`/`input`/`select`, the editing guard (§2.4's FACT) is active from the
moment the dialog opens — a button elsewhere in the dialog that writes that field's value
back from state will silently do nothing while the field is still focused. This bites E2E
tests specifically: a plain `el.click()` never moves focus, so a test that opens the dialog
and immediately `.click()`s a "reset from state" button *appears* to pass the guard (the
field was never focused by the test), while a real user's mouse click on that same button
does move focus away from the input first, un-blocking the write. Write the test the way a
real click behaves: `resetBtn.focus(); resetBtn.click();`.

`createPopup` follows the same `use()`-then-call pattern for a `role="menu"` dropdown menu
with arrow-key navigation built in:

```js
let menu;
const app = createApp(
  '#app',
  {},
  () =>
    menu(
      { trigger: uiButton({ variant: 'ghost', 'aria-label': 'Actions' }, '⋯') },
      uiButton({ onclick: () => { /* ... */ } }, 'Rename'),
      uiButton({ onclick: () => { /* ... */ } }, 'Delete'),
    ),
  { setup: (a) => { menu = a.use(createPopup()); } },
);
```

`Escape`, focus trapping/restoration, and outside-click dismissal all work without any
further code on your part. Selecting a menuitem also closes the menu by default (pass
`closeOnSelect: false` for a checkbox-style menu that should stay open).

`trigger` is an ordinary button, with any look and attributes you like; the menu adds the click and the
ARIA attributes. For a plain button, its text is enough: `trigger: 'File'`. `createDropdown`, for content
that is not a menu, takes `trigger` in the same way.

`createAccordion` manages itself if you leave `open` out (`defaultOpen: { a: true }` opens a section at
first). Pass `open` to drive it from your own state — for example, a "Close all" button that no header click could express on its own:

```js
import { createApp } from 'ricdom';
import { createAccordion, uiButton, uiCol } from 'ricdom/ui';

let acc;
const app = createApp(
  '#app',
  { acc: { a: true, b: false } },
  (s) =>
    uiCol(
      uiButton({ onclick: () => { s.acc = { a: false, b: false }; } }, 'Close all'),
      acc({
        items: [
          { key: 'a', label: 'Section A', children: '...' },
          { key: 'b', label: 'Section B', children: '...' },
        ],
        open: s.acc,
        onOpenChange: (next) => { s.acc = next; },
      }),
    ),
  { setup: (a) => { acc = a.use(createAccordion()); } },
);
```

---

## 8. The tweak panel

For quickly exposing a set of parameters to adjust live — useful for prototyping visual
effects, calibrating a simulation, or building an internal debug panel —
`createTweakPanel` turns a plain data object into a full parameter panel automatically:

```js
import { createApp } from 'ricdom';
import { createTweakPanel } from 'ricdom/ui';

let tweak;
const app = createApp(
  '#app',
  { params: { size: 10, color: '#ff0000', spin: true } },
  (s) => tweak({ title: 'Params', data: s.params }),
  { setup: (a) => { tweak = a.use(createTweakPanel()); } },
);
```

This alone produces a number field for `size`, a color picker for `color`, and a checkbox
for `spin` — the row type is inferred from the value's type (booleans → checkbox, numbers
→ number input, hex/`rgba()` strings → color picker, everything else → text). Nest a plain
object to get a collapsible folder. Override individual rows (min/max/step/options/type)
with the `keys` prop, or append your own hand-built rows with `rows` — see
[SPEC.md §10](SPEC.md#10-components) or `examples/10-tweak-panel.html` for the full three-tier API.

A row doesn't have to come from `data`: give a `keys` entry a `get` (and optionally `set`)
function and it renders as its own row without ever reading or writing `data[key]` —
useful for a derived/read-only value (e.g. an area computed from `size`). A folder's
`keys` entry can also carry its own `rows` array, appended at the end of that folder
specifically (the top-level `rows` prop only ever appends to the end of the whole panel).

A folder can show a one-line `summary` in its header while it is closed (it disappears when the
folder opens, and is clipped with an ellipsis if it doesn't fit), and its open/closed state can be
owned by your own state instead of the panel's — pass `open` and `onOpenChange` (as for
`createAccordion`, keyed by the dot path such as `'border'` or `'outer.inner'`):

```js
tweak({
  data: s.params,
  keys: { border: { summary: `${s.params.border.width}px` } },  // shown only while closed
  open: s.folders,                                              // { border: true }
  onOpenChange: (next) => { s.folders = next; },
});
```

---

## 9. Islands: coexisting with a `<canvas>`

Sometimes part of your page is driven by something other than ricdom's own diffing — an
animation loop drawing to a `<canvas>`, a third-party widget. Mark that subtree
`island: true` and ricdom will build it once and never touch its descendants again on any
later render:

```js
const { canvas, div, output } = tags;

createApp('#app', { fps: 0 }, (s) => div(
  output(`${s.fps} fps`),
  canvas({ island: true, width: 400, height: 300, ref: 'canvas' }),
));
```

Grab the canvas element yourself via `app.refs.get('canvas')` and drive it however you
like — ricdom's diffing will never fight you for control of anything inside an island.

### Migrating from v1: the second trap — omitting `children` no longer means "leave this alone"

If you're porting a v1 tree, this is the mirror image of chapter 3's trap and just as easy
to miss. In v1, an element that omitted `ctx` (v1's `children`) was implicitly an island —
ricdom never touched its descendants. In v2, omitting `children` just means **an empty
element** (`island` must be requested explicitly, above). A v1 element that relied on the
old implicit behavior renders correctly on the first paint (it happens to already be
correct DOM) and then goes quietly wrong on the *next* render, when v2 diffs it against an
empty `children` and clears out whatever was there.

Before migrating, grep the v1 codebase for the two shapes most likely to be relying on this
implicit behavior (pilot 5-7 = App-B's report; this doesn't show up as an error, so it has
to be found by inspection, not by running the app):

1. **Elements that carry only a `ref`, no `ctx`/`children`** — almost always a hand-off
   point, e.g. `{ tag: 'canvas', ref: 'chart' }` for a chart library that draws into it
   later. Add `island: true`.
2. **Any host element that some other piece of code writes into directly** — `el.innerHTML
   = ...` from a rich-text editor, a third-party widget's own `.mount(el)`, a canvas
   animation loop — reached via `app.refs.get(name)` or a raw `document.querySelector`.
   Add `island: true` to that element in the tree, not just to the code that touches it
   afterwards.

---

## 10. Markdown-colored textarea

`ricdom/md-editor` is a separate, opt-in subpath — importing `ricdom/ui` alone never pulls
it in. It gives you `createMdEditor()`, which behaves exactly like `uiTextarea` (§4) but
colors the Markdown syntax as you type, VS Code-style:

```js
import { createApp } from 'ricdom';
import { createTweakPanel } from 'ricdom/ui'; // unrelated, just showing ricdom/ui still works
import { createMdEditor } from 'ricdom/md-editor';

let md;
const app = createApp(
  '#app',
  { body: '# Notes\n\nWrite **Markdown** here.' },
  (s) => md({ value: s.body, oninput: (ev) => { s.body = ev.target.value; } }),
  { setup: (a) => { md = a.use(createMdEditor()); } },
);
```

The element you actually get in the DOM is a real `<textarea>` — `ref`, `onkeydown`,
`autoResize`, everything from §4 still works unchanged, because a transparent copy of the
textarea sits on top of a colored, invisible `<pre>` mirror behind it (see
[SPEC.md §13](SPEC.md#13-ricdommd-editor-opt-in-subpath) for the mechanism and every FACT).
Pass `highlight: 'none'` to fall back to a plain, undecorated `uiTextarea` — useful for a
"plain text mode" toggle.

With the IIFE build (no bundler), load it as a third `<script>` tag alongside the core and
`ricdom/ui`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom-ui.css">
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom.iife.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom-ui.iife.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom-md-editor.iife.min.js"></script>
```

`ricdomMdEditor.createMdEditor` is then available as its own global — see
`examples/09-markdown.html` for a full working page. As everywhere, the `ricdom-ui.css`
`<link>` goes **before your own stylesheet**.

---

## 11. Next steps

- [SPEC.md](SPEC.md) — the full contract: diffing rules, reactivity, the scheduler,
  `use()`, portals, themes, every component's props and ARIA behavior.
- [TUTORIAL.md](TUTORIAL.md) — the introduction to the core, if you skipped it.
- [`examples/`](../examples/) — numbered sample pages. Once ricdom is built (chapter 1), each
  one opens straight from your clone with no further build; start from `examples/index.html`.
  (On GitHub that link shows the page sources, not the running pages.)
- [CHANGELOG.md](../CHANGELOG.md) — what changed release to release, and the breaking
  changes from v1 if you're migrating an existing RicDOM v1 app.
- [CONTRIBUTING.md](../CONTRIBUTING.md) — if you want to work on ricdom itself.
