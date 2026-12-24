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
5. [Components that keep state](#5-components-that-keep-state)
6. [Theme and CSS](#6-theme-and-css)
7. [Dialog, menu and popover](#7-dialog-menu-and-popover)
8. [The tweak panel](#8-the-tweak-panel)
9. [Islands: coexisting with a `<canvas>`](#9-islands-coexisting-with-a-canvas)
10. [Markdown-colored textarea](#10-markdown-colored-textarea)
11. [Next steps](#11-next-steps)

---

## 1. Setup

One `<script>` tag is enough. Save this as `try.html` and open it in a browser:

```html
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom.iife.js"></script>
<script>
  const { div } = ricdom.tags;

  ricdom.createApp('#app', { count: 0 }, (s) => div(`count: ${s.count}`));
</script>
```

Every `<script src>` and `<link href>` in this guide loads from that CDN (jsDelivr, which
serves the files of the npm package). The version is written out in full on purpose: ricdom
is in alpha, and a range such as `ricdom@2` does not match a pre-release.

The examples in this guide load the **development build**, `ricdom.iife.js`: it behaves the same
as the production build and also warns in the console about common mistakes (a prop that does
not exist, duplicate keys, invalid theme names, two files of different versions). Every message
starts with `ricdom: `. When you publish, load `ricdom.iife.min.js` (the same URL with `.min`),
which has that code removed. The same pair exists for `ricdom-ui` and `ricdom-md-editor`.

With a bundler, install the package (`npm install ricdom@alpha`) and import it
(`import { createApp, tags } from 'ricdom'`). Native ES modules work without a bundler too, from
`https://esm.sh/ricdom@2.0.0-alpha.58`.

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
npm install --save-dev --save-exact ricdom@2.0.0-alpha.58
```

| File | What it is |
|---|---|
| `ricdom.iife.js` | the core (`ricdom.iife.min.js` when you publish) |
| `ricdom-ui.iife.js` and `ricdom-ui.css` | the components (`ricdom-ui.iife.min.js` when you publish) |
| `ricdom-md-editor.iife.js` | the Markdown editor, §10 (`ricdom-md-editor.iife.min.js` when you publish) |

Then point `<script src>` and `<link href>` at your copies.

- **Copy with a script, and keep one test that the copies match** the files in
  `node_modules/ricdom/dist/` byte for byte. If you raise the version in `package.json` and
  forget to copy, the app keeps running the old files and nothing tells you. (Where git
  converts line endings, `core.autocrlf=true`, mark the copied files `-text` in
  `.gitattributes`; otherwise the comparison fails after a checkout.)
- **Copy `node_modules/ricdom/LICENSE` and `THIRD_PARTY_NOTICES.md` too** when you distribute
  the app. Each `.js` and `.css` file starts with a one-line notice (name, version, license,
  copyright holder), so a copied file still says what it is; the full license text is in
  `LICENSE`. `THIRD_PARTY_NOTICES.md` has the notices of Feather (MIT) and Lucide (ISC): most
  bundled icons of `ricdom/icons` and the chevron of `ricdom/ui` come from them.
- `--save-dev` is enough, because the app does not read `node_modules` at run time. In an
  Electron app, it also keeps the packager from shipping `node_modules/ricdom` a second time.
- `--save-exact` writes the version without `^`. Until `2.0.0`, an alpha may rename or remove
  things, so move to a new version on purpose.

**An Electron app without a bundler** can also skip the copy and point at the package
directly (`<script src="../node_modules/ricdom/dist/ricdom.iife.js">`, and `.iife.min.js` in the
app you package). In that case put
ricdom in `dependencies` (`npm install --save-exact ricdom@2.0.0-alpha.58`): packagers such as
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

The reactive wrapper tracks two levels: the state object's own properties (the first level),
and one level into any object or array placed there (the second level):

```js
app.user = { name: 'x' };      // ✅ tracked (first level)
app.user.name = 'y';            // ✅ tracked (second level)
app.items.push('y');            // ✅ tracked (second level, in an array; also items[i] = …)
app.user.address.city = 'z';    // ❌ not tracked (third level)
app.items[0].done = true;       // ❌ not tracked (third level)
```

An array follows the same rule as an object since `2.0.0-alpha.47`; before that, nothing inside
an array was tracked. Elements read through the state are the objects you put there, so `indexOf`,
`includes` and `===` work with them, in both builds. Nothing reports an assignment on the third
level: it is plain JavaScript that does not reach ricdom (`2.0.0-alpha.49`; until then the
development build warned, and returned the elements wrapped).

To update something on the third level or deeper, shallow-copy the level that changed:

```js
app.user = { ...app.user, address: { ...app.user.address, city: 'z' } };
app.items[0] = { ...app.items[0], done: true };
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
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-ui.css">
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom.iife.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-ui.iife.js"></script>
```

Put the `ricdom-ui.css` `<link>` **before your own stylesheet**. The sheet is a base layer:
it styles inputs, textareas, buttons and selects too (every control has
`font-family: inherit; font-size: 1em`, so they follow your page's font — see SPEC §10.1;
`.ric-select { width: 100% }`, …) at single-class specificity, so an app rule of the same
specificity wins only if it comes later. That includes the colors under the pointer: a button with
your own `background` keeps it there, and `.my-button:hover { … }` changes it (SPEC §10).
`injectStyles()` appends a `<style>` at the end of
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

With `type: 'number'` or `'range'` the state holds a number, otherwise a string. While the field is
empty or unfinished (`-`), the number is `NaN`, so a missing entry does not count as 0:

```js
bindInput(s, 'width', { type: 'number', min: 1 }),
uiText(Number.isNaN(s.width) ? 'Enter a width' : `Area: ${s.width * s.height}`),
```

Start such a value with a number, or with `NaN` for an empty field. JSON writes `NaN` as `null`.

`bindTextarea`, `bindCheckbox`, `bindSelect`, `bindRange`, `bindRadiobutton` and `bindColor`
follow the same pattern for their respective controls (`bindCheckbox(s, 'agree', 'I agree')`
takes its label as a child).

To do more on a change, pass the handler of the same name. It is called after the new value is
in the state (`oninput`; `onchange` for `bindCheckbox`, `bindSelect` and `bindRadiobutton`):

```js
bindSelect(s, 'lang', {
  options: ['en', 'ja'],
  onchange: () => { localStorage.setItem('lang', s.lang); },
});
```

Reach for the plain `uiInput`/`uiCheckbox`/… functions when the value must not go into the
state as it is: a check, a conversion, or an item of an array.

---

## 5. Components that keep state

Stateless components (everything in the previous chapter) are just functions you call.
Components whose name starts with `create` are different: each one keeps settings and a
state of its own (open or closed, the selected tab, a size), and some need somewhere to
render into, like a dialog. `ricdom/ui` has eleven of them — `createDialog`, `createMenu`,
`createPopover`, `createUiTooltip`, `createUiTabs`, `createUiAccordion`, `createUiCollapseBox`,
`createUiSplitter`, `createUiScrollPane`, `createUiTweakPanel`, `createToast` —
plus `createTheme` (chapter 6), and `ricdom/md-editor` adds `createUiMdEditor` (chapter 10).
All of them are written by the same four rules.

The name says how `render` uses one:

| Name | Where it goes | Called in `render`? |
|---|---|---|
| `ui…` | nowhere: it is a function | yes, where it shows |
| `create…` (dialog, menu, popover, toast, theme) | the first level of the app's state | no: it has no place on the page |
| `createUi…` (tabs, accordion, collapse box, splitter, scroll pane, tweak panel, tooltip, Markdown editor) | the first level of the app's state | yes, where it shows |

A dialog, a menu and a popover have no button of their own: a button you write opens them
(`s.dlg.open = true`, `s.menu.openAt(button)`). ([SPEC.md §6](SPEC.md#6-parts-and-the-component-contract) calls them *parts*
and has the full contract.)

### Rule 1: put it on the first level of the app's state

```js
import { createApp } from 'ricdom';
import { createToast, uiButton } from 'ricdom/ui';

createApp(
  '#app',
  { toast: createToast() },
  (s) => uiButton({ onclick: () => { s.toast.show('Saved!', { variant: 'success' }); } }, 'Save'),
);
```

Putting the component there is what registers it with the app. There is no other step, and no
other way to register one.

A toast has no place on the page, so this `render` does not call `s.toast()` at all (the
development build warns if it does): having it in the state and calling `s.toast.show()` is enough. Components
that show in a place on the page — the `createUi…` ones, such as tabs — are called inside
`render`, as rule 2 shows.

- **Adding one later** is an assignment: `app.menu = createMenu({ … }, …)`.
- **It is disposed** (its listeners are removed) when you assign another value to the key, when
  you `delete app.menu`, and when you call `app.unmount()`, which also removes from the page
  what the app drew.
- **A number of components that is not known in advance** (one editor per open document) uses
  computed keys: `app['editor-' + id] = createUiMdEditor({ … })`, and `delete app['editor-' + id]`
  when the document closes.
- **A component that is not on the first level logs one `console.error` and draws nothing.**
  That is the case for one made inside `render` (a new one at every draw, which could not keep
  a state anyway) and for one placed deeper (`{ ui: { dlg: createDialog({ … }) } }`). Nothing
  crashes, and there is no implicit wiring to get subtly wrong: a component either is in the
  state or visibly is not. One component placed in two apps is an error too; make one per app.
- **Saving the state still works.** `JSON.stringify(app)` skips the components, because they
  are functions. When you load the data back, assign the data keys only (`app.notes = saved.notes`).
  To save what a component holds (the user's theme, say), save a copy of its props:
  `JSON.stringify({ ...app.theme })`, and assign back what you want: `Object.assign(app.theme, saved)`.

### Rule 2: a component is made and drawn by a call, and changed by assignment

A component is made and drawn by a call, `f(props?, ...children)`, like a tag. It is changed and
read like an object:

| | You write | What happens |
|---|---|---|
| Make | `createDialog(props, ...children)`, in the state | The component starts with these settings and this content. Props that are required are required here (the types say which) |
| Draw | `s.tabs()`, inside `render`, where it shows on the page | Returns the node to put in the tree, from what the component holds. Settings given to this call count for this draw only. Only a `createUi…` component has a place on the page; a `create…` one is not called in `render` |
| Change | `s.dlg.open = true`, outside `render` (an event handler, a timer, a `fetch` callback) | The prop is stored and the component asks for a new draw. Several props at once: `Object.assign(s.dlg, { title: 'About', open: true })`. `s.dlg.children = [...]` replaces the content, and an empty array empties it. Calling the component with props outside `render` (`s.dlg({ open: true })`) logs an error and changes nothing (since `2.0.0-alpha.57`) |
| Read | `s.dlg.open`, `s.tabs.value` | What it holds now |

```js
import { createApp } from 'ricdom';
import { createDialog, createUiTabs, uiButton, uiText } from 'ricdom/ui';

createApp(
  '#app',
  {
    dlg: createDialog({ title: 'About' }, 'ricdom is a small UI library.'),       // make
    tabs: createUiTabs({ items: [                                               // make
      { key: 'home', label: 'Home', children: (s) => [
        uiButton({ onclick: () => { s.dlg.open = true; } }, 'About…'),          // change: opens the dialog
        uiText(s.dlg.open ? 'The dialog is open' : 'The dialog is closed'),     // read
      ] },
      { key: 'help', label: 'Help', children: 'Nothing here yet.' },
    ] }),
  },
  (s) => s.tabs(),                                                              // draw: the tabs show here
);
```

Inside an event handler you already have `s`, so the component is reached as `s.dlg`. Outside
every render function, use the handle that `createApp` returned: `app.dlg.open = true`.

The props of a component are read and written like the properties of any object. So the `bind…`
helpers work on a component too: `bindSelect(s.tabs, 'value', { options: ['a', 'b'] })` shows and
changes the selected tab. A name the component does not have (`s.dlg.opne = true`) is reported in
the development build, with the names it has. `{ ...s.dlg }` is a copy of what it holds: the props
you gave, and the values it changes by itself (those with an `onXChange`: `open`, `value`, `size`,
`openFolders`), which are there from the start. A prop you did not give is not there, even if the
component has a default for it: give the props you want to read. The copy is shallow: an array in
it is the component's own array, so do not change it in place.

**Calling draws, assigning changes.** Props given to the drawing call (`s.tabs({ … })` inside
`render`) count for that draw, at that place; the component does not keep them, and `s.tabs.value`
reads what it holds, not what a draw was given. That is for a component drawn at several places
(see "One component at several places" below); for everything else, give the settings when you
make it and draw with `s.x()` where it shows on the page.

One-time operations are methods, and their arguments belong to that one call:
`s.toast.show(message, { variant, duration })` / `s.toast.clear()`, `s.menu.openAt(pointOrElement)`,
`s.pane.scrollToBottom()` / `scrollToTop()`.

### Rule 3: a value stays as you gave it; a function is called at every draw

A component in the state literal is made once, before the first render. So a value you give it
is the value of that moment, and it stays. To give something that follows the app's state,
give a function instead: `(s) => …` is called every time the component is drawn, with the
app's state as its argument.

```js
import { createApp } from 'ricdom';
import { bindInput, createDialog, uiButton } from 'ricdom/ui';

createApp(
  '#app',
  {
    name: 'Rin',
    dlg: createDialog(
      { title: (s) => `Edit ${s.name}` },        // a function: follows s.name
      (s) => bindInput(s, 'name'),               // a function: this is how content reaches `s`
    ),
  },
  (s) => uiButton({ onclick: () => { s.dlg.open = true; } }, 'Edit'),
);
```

This works for the children, for every prop except the `on…` handlers, and for the `children`
of an entry of `items` (tabs, accordion). It is plain JavaScript: a value is evaluated where
you write it, a function when it is called.

### Rule 4: when the user changes something, the component changes its own prop and tells you

When the user closes a dialog, picks a tab or drags a splitter, the component writes the new
value into its own props and calls `onOpenChange(next, detail)` / `onValueChange(next, detail)` /
`onSizeChange(next, detail)` if you gave one. `next` is the new value. `detail` is an object, the
same for every component: `detail.reason` is `'user'`, or `'api'` when your code changed the prop
outside `render` (`s.tabs.value = 'b'`). A dialog says what was used in place of `'user'`
(`'close-button'`, `'escape'`, `'overlay'`); an accordion adds `detail.key`, a tweak
panel `detail.path`, for the item that was pressed.

If your own state should decide, give the prop as a function and write the state in the
handler. The component then does not overwrite the prop; it only calls the handler:

```js
import { createApp } from 'ricdom';
import { createUiTabs } from 'ricdom/ui';

const app = createApp(
  '#app',
  {
    page: 'two',
    tabs: createUiTabs({
      value: (s) => s.page,                              // the app's state decides
      onValueChange: (next) => { app.page = next; },     // the user picked a tab: write the state
      items: [
        { key: 'one', label: 'One', children: 'First page' },
        { key: 'two', label: 'Two', children: (s) => `Second page (page is "${s.page}")` },
      ],
    }),
  },
  (s) => s.tabs(),
);

app.page = 'one';   // switches the tab, like any other assignment to the state
```

(`onValueChange` is a handler, so it is not called with the state. It reaches the app through
the handle `createApp` returned, which exists by the time a user can click. In TypeScript this
is fine for handlers. A function prop such as `value` reads the state from its argument,
`(s) => s.page`, not from `app`: TypeScript cannot infer the type of `app` from a function that
returns a part of it.)

### The same names everywhere

| Name | Meaning | Components |
|---|---|---|
| `open` (`true` / `false`) | shown or hidden. A menu and a popover open at a place, so they open with `openAt(element or point)`; `open = false` closes them | dialog, menu, popover, collapse box, splitter (its side area) |
| `value` | what is selected | tabs (one key), accordion (an array of the open keys) |
| `size` | pixels | splitter |
| `onOpenChange` / `onValueChange` / `onSizeChange` | called when it changes | as above. The tweak panel has `openFolders` (an array of paths) and `onOpenFoldersChange` |
| `placement` | on which side | tooltip, splitter |
| `variant` | the kind of look | `uiButton`, `uiText`, tabs, and the option of `toast.show(message, { variant })` |
| `title`, `actions`, `side`, `content` | heading and footer buttons (dialog), side area (splitter), hint (tooltip) | |
| `items: [{ key, label, children }]` | a list of sections | tabs, accordion |

Attributes and DOM events keep their HTML names (`class`, `disabled`, `aria-label`, `onclick`).
`createToast` has one prop, `closeLabel`, and the methods `show()` and `clear()` (closes every message shown). `createUiMdEditor` has
`value` and `onValueChange`, like tabs.

### One component at several places

One component is one place, with two exceptions:

- **A tooltip** remembers `content` and `placement` for each place it is drawn, so one tooltip
  serves every button: `s.tip({ content: 'Save' }, saveButton)`,
  `s.tip({ content: 'Print' }, printButton)`.
- **A collapse box** used for many rows needs a `key` for each place:
  `s.box({ key: row.id, open: row.open }, content)`.

What you give at one place does not reach the others. A prop you leave out is the one given in
`createUi…({ … })`, or the default.

### Common mistakes

Each of these runs without an exception, so it helps to know them. The development build
(`ricdom.iife.js`, `ricdom-ui.iife.js`) warns about the ones marked *(dev warning)*.

- **Content given as a value reads the state once.** `createDialog({ title: 'Hi' }, 'Hello ' + name)`
  shows the name as it was when the dialog was made, and never changes. Give a function:
  `(s) => 'Hello ' + s.name`. Nothing can warn about this one, because a value is a legitimate
  choice.
- **Passing `open` / `value` / `size` as a plain value at every draw** (`s.tabs({ value: 'a' })`
  inside `render`) puts the app in charge of it: the component calls `onValueChange` and does not
  move by itself, so the tab stays where it is. Give the first value when you make the component. To
  let the app's state decide, give a function and the matching `onXChange` when you make it (rule 4).
- **A function given to an attribute or property of a tag or of a `ui…` function is not
  called** *(dev warning)*. `uiButton({ disabled: (s) => s.busy }, 'Save')` sets nothing. "A
  function is called at every draw" is a rule of the `create…` components only. In a tree, write
  the expression: `uiButton({ disabled: s.busy }, 'Save')`.
- **`open` of a menu or a popover takes a value, not a function** *(dev warning, and a type
  error)*. A menu closes itself (a press outside, a scroll, `Escape`, selecting an item, another
  menu opening), so the component decides, and your app hears of it through `onOpenChange`.
- **`s.menu.open = true` does not open a menu or a popover** *(dev warning)*. It opens at a
  place: `s.menu.openAt(button)`.
- **Calling a `create…` component in `render`** (`s.dlg()`, `s.toast()`) *(dev warning)*. It has
  no place on the page; only `createUi…` components are called in `render`.
- **A prop the component does not have, or a value of the wrong shape** (`value: 'a'` for an
  accordion, which takes an array of keys) *(dev warning)*. The same goes for an option that
  `toast.show()` does not have. The production build says nothing.
- **`s.split.size` is the value as you gave it.** The splitter clamps it to `minSize` /
  `maxSize` when it draws (`minSize` wins when `maxSize` is smaller), so `s.split.size = 9999`
  reads back as `9999`. After the user
  drags the border, `onSizeChange` receives the size on screen.

### `createApp` renders once before it returns

**`createApp` runs its first render synchronously, during the call itself** — so if the render
function you pass closes over a `const` declared *after* that `createApp(...)` call in the same
module, you hit a temporal-dead-zone `ReferenceError`:

```js
// ❌ ReferenceError: Cannot access 'CONFIG' before initialization.
// createApp's synchronous first render calls the render function immediately,
// and CONFIG's `const` declaration hasn't executed yet at that point.
const app = createApp('#app', {}, () => uiText(CONFIG.title));
const CONFIG = { title: 'Settings' };
```

Either declare `CONFIG` before the `createApp(...)` call, or pass a render function that
renders nothing yet and assign the real one to `app.render` once you have what you need:

```js
const app = createApp('#app', { toast: createToast() }, () => null); // nothing to render yet
const CONFIG = { title: 'Settings' };
app.render = (s) => uiButton({ onclick: () => { s.toast.show('Saved!'); } }, CONFIG.title);
```

Assigning to `app.render` re-renders synchronously right away — there's no lenient mode where a missing/placeholder render
function skips the first paint. This is the same underlying reason v1 code that assigned
`handle.render = render` after building up its dependencies never hit the pitfall: the real
render function simply wasn't called until you attached it.

The same holds for a function you give to a component, such as `(s) => …` children: it is first
called during that first render, so what it uses must be declared before the `createApp(...)`
call. Handlers (`onclick`, `onValueChange`) run later, so they may use the `app` that
`createApp` returns.

---

## 6. Theme and CSS

The theme is a component too. Put it in the state, and change it like any other component:

```js
import { createApp } from 'ricdom';
import { bindSelect, createTheme, palettes, uiButton, uiRow } from 'ricdom/ui';

createApp('#app', { theme: createTheme({ palette: 'auto' }) }, (s) => uiRow(
  bindSelect(s.theme, 'palette', { options: palettes, 'aria-label': 'Theme' }), // the names of all palettes
  uiButton({ onclick: () => { s.theme.style = { fontSize: '18px' }; } }, 'Larger text'),
));
```

- **It themes the app**: the element the app is mounted on, and the dialogs, menus, toasts and
  tooltips of the app. It does not touch `document.body` or other apps, so two apps on one page
  keep their own themes. The page around the app's element is not painted: give the element the
  size of the page (`#app { min-height: 100vh }`) if the theme should fill it.
- **Removing it** (`app.unmount()`, `delete app.theme`) puts the element back as it was.
- `palette`: `light` (default), `dark`, `teal`, `cyber`, `aqua`, `glass`, `glass-dark`, and `auto`
  (light or dark as the operating system is, following it when it changes). The values of each
  palette are in `ricdom-ui.css`; the theme writes `data-ricdom-theme="<name>"` on the element.
- `style` is written on the element like an element's `style`: CSS variables and properties,
  `createTheme({ palette: 'teal', style: { '--ric-color-accent': '#e91e8c' } })`.
  The theme has no font size and no density: the controls take the font size of the page, and their
  padding is `--ric-space`. With the browser's 16px a one-line control is 42px high. For smaller
  controls: `style: { fontSize: '.85em', '--ric-space': '.25em' }` (on the theme, or on one `uiRow`).
  A tweak panel is packed twice as tight: it uses half of `--ric-space`.
  One-line controls side by side are equally high. The size of `2.0.0-alpha.54` (14px text, 37px
  controls) is `style: { fontSize: '0.875rem' }`; `'14px'` gives the same size without following
  the page.
- To save the user's choice, save `{ ...app.theme }` and assign it back:
  `Object.assign(app.theme, saved)`.

For an element that no app owns (a page shell around several apps), `applyTheme(el, props)` takes
the same props and applies them once:

```js
import { applyTheme } from 'ricdom/ui';

applyTheme(document.body, { palette: 'dark', style: { '--ric-space': '.25em' } });
```

A theme also paints `background`/`color` on the element itself — this is what makes
the element look themed, not just its descendants (which pick up the `--ric-*` variables through
normal CSS inheritance either way).

If you skipped the `<link rel="stylesheet">` in chapter 4 (e.g. a pure `<script>`-only
page), call `ricdomUI.injectStyles()` once instead — it inserts the same stylesheet at
runtime and is safe to call more than once.

### Electron, Web Workers, IndexedDB: handing data over

`ipcRenderer.invoke('save', s.notes)` fails (`An object could not be cloned`), and so do
`postMessage` to a Worker and IndexedDB: an object or array placed directly in the state, read as
`s.notes`, is a Proxy, and these copy data in a way that refuses a Proxy.
Hand over the object you passed to `createApp`:

```js
const state = { notes: [] };
const app = createApp('#app', state, render);
window.api.save(state.notes);                              // the original object
```

That works as long as no Proxy was stored inside it, and ricdom stores what you assign as it is.
So do not store `s.x` itself anywhere; store a copy or the original:

```js
app.history = [...app.history, app.current];          // stores the Proxy of current
app.history = [...app.history, { ...app.current }];   // stores a plain copy
```

A spread copy is shallow: a Proxy stored inside is copied as it is. `JSON.parse(JSON.stringify(x))`
always gives plain data, but only JSON data survives it (a `Date` becomes a string, a `Map` or a
typed array loses its contents or type, a `BigInt` or a circular reference throws).
[SPEC.md §3](SPEC.md#3-reactivity), "handing data outside the app", has the details.

### Frosted glass over the desktop (Electron)

`glass`/`glass-dark` (`2.0.0-alpha.18`) model Windows 11 Acrylic / iOS translucency:
floating surfaces (dialog, menu, popover, toast, panel, the tweak panel) get a
`backdrop-filter` blur via the `--ric-blur` variable, and controls (`uiInput` etc.)
stay translucent without the blur itself — see SPEC.md §8 for which
surfaces get it and why controls don't.

In a plain browser, `glass` looks right out of the box because it paints a built-in gradient
behind the app. In an Electron app with a transparent window, you want the *real*
desktop behind your UI instead of that gradient — make the element's background transparent
with the theme's `style`:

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
const app = createApp('#app', {
  theme: createTheme({ palette: 'glass', style: { background: 'transparent' } }),
}, render);
```

The theme paints the element with a zero-specificity rule, so the inline `background` wins and the
palette (`data-ricdom-theme="glass"`, its variables, the `prefers-reduced-transparency` fallback)
stays as it is.

This clears only the *page* background. Dialogs, menus, popovers and toasts are painted with
`--ric-color-bg`, and `uiPanel`, the tweak panel and the fields with `--ric-color-control`, so they
keep their translucent `glass`/`glass-dark` background and stay visible over whatever desktop shows
through (App-D, #16, `2.0.0-alpha.20`). Do not set `--ric-color-bg` to `transparent` for this: the
floating surfaces would become transparent too.

The OS-level window material (`backgroundMaterial`/`vibrancy`/`transparent`) supplies the
blur of the *desktop* behind your whole window; `--ric-blur` adds a second,
per-surface blur on top of that for dialogs/menus/etc., the same way it would over any
other background. Performance note: `backdrop-filter` is not applied to controls
specifically because its cost scales with the number of elements using it — a handful of
floating surfaces is fine, hundreds of inputs would not be.

`prefers-reduced-transparency` is a media query in `ricdom-ui.css`: when the setting is on,
`glass`/`glass-dark` drop the blur and use opaque surfaces, and the page follows the setting when it
changes (`2.0.0-alpha.55`; before that it was read once when the theme was applied).

Be honest about scope: this is a look, not a guarantee — your app still owns its own
background wherever the window itself is transparent (e.g. behind content `glass`'s
surfaces don't cover).

### Frameless + `backgroundMaterial` and a real maximize (reported by App-B, pilot #6)

On Electron 32 / Windows 11, a frameless (`frame: false`) window with `backgroundMaterial`
set turns solid black the moment it's actually maximized — `win.maximize()`, Win+↑, a
title-bar double-click, or dragging to the screen top all trigger it, and it never recovers
even after un-maximizing. This is a Chromium custom-frame issue, not anything the theme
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

A palette sets its `--ric-*` values on the themed element (the app's element, through
`[data-ricdom-theme="<name>"]` and the theme's `style`), and a CSS custom property that uses
`var()` gets its value where it is declared — a `:root` rule deriving from them (e.g.
`color-mix(in srgb, var(--ric-color-fg) ...)`) sits *above* that element in the DOM and only sees
the defaults, never the palette's values. Scope your own derived tokens to
the same element (or an attribute selector that matches it) instead:

```css
/* wrong: :root is never a descendant of the themed element */
:root { --app-hover: color-mix(in srgb, var(--ric-color-fg) 8%, transparent); }
/* right */
[data-ricdom-theme] { --app-hover: color-mix(in srgb, var(--ric-color-fg) 8%, transparent); }
```

### `glass-dark` over a bright wallpaper

If the real desktop behind a transparent window is light-colored, `glass-dark`'s
near-white text can lose contrast against it. Rather than reintroducing an opaque
background, keep the glass look and add back just enough contrast with a translucent
scrim:

```js
createTheme({ palette: 'glass-dark', style: { background: 'rgba(15,23,42,0.35)' } })
```

(As of `2.0.0-alpha.22` the bundled `glass`/`glass-dark` surface tokens already target AA
contrast against a pure-white/pure-black wallpaper — see the contrast FACT in SPEC.md §8 —
so this scrim is now for extra headroom or a specific known wallpaper, not a baseline fix.)

### Give containers with no background of their own a surface

`ricdom/ui` controls (`uiPanel`, dialogs, menus, …) all have a background of their own
(`--ric-color-control`, `--ric-color-bg`, see SPEC.md §8) precisely so the Electron
transparent-window recipe above doesn't hollow them out. But plain layout containers you
build yourself — a header bar, a footer, a status bar — have no background of their own
unless you give them one, so under this recipe they sit directly on the wallpaper, not on
`--ric-color-bg`. This is the opposite direction from the advice everywhere else on this
page ("remove opaque backgrounds so the desktop shows through"): here, a container holding
`--ric-color-fg`-colored text needs a surface added back, e.g.
`background: var(--ric-color-control)` (or your own translucent value),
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
gradient that the palette paints on the themed element (a `background-image`) is what the frost
sits on, so the "transparent
window" steps above simply don't apply (same pilot: a `file://`-opened static page, 7/7
themes, no app-side workarounds).

---

## 7. Dialog, menu and popover

Accessibility (focus trap, `Escape` handling, ARIA roles) is the library's job, not yours
— you just supply content. A dialog has no place on the page, so `render` does not call it
(the development build warns if it does). A button of yours opens it with
`s.dlg.open = true`, and the dialog itself appears in front of the page:

```js
import { createApp } from 'ricdom';
import { createDialog, uiButton } from 'ricdom/ui';

createApp(
  '#app',
  {
    dlg: createDialog(
      {
        title: 'Are you sure?',
        actions: (s) => [
          uiButton({ variant: 'primary', onclick: () => { /* ... */ s.dlg.open = false; } }, 'Delete'),
        ],
      },
      'This cannot be undone.',
    ),
  },
  (s) => uiButton({ onclick: () => { s.dlg.open = true; } }, 'Delete item'),
);
```

`actions` is given as a function so that its button reaches the dialog through `s` (chapter 5,
rule 3). The button that opens it is an ordinary button of yours; it needs no ARIA attribute.
Anything else can open the dialog in the same way — a menu item, a keyboard shortcut, the answer
of a `fetch`. The dialog opens, follows the state and closes without being called in `render`.
Its content is built the first time it opens and stays in the page when it closes. While it is
closed, its content functions are not called and the content stays as it was; opening it draws
the content with the state of that moment (SPEC.md §10.3, closed content). The same holds for a
menu, a popover, a collapse box, an accordion item, the side panel of a splitter and a folder of
the tweak panel. Inside a
`<form>`, read the values from the state, not from the form: the fields of a part opened once and
closed are submitted with their values from the moment it closed, an empty `required` field there
stops the submission, and a part never opened has no fields at all.

```js
s.dlg.open = true;         // opens it (outside `render`); `false` closes it
s.dlg.open;                // true while it is open
```

When the dialog closes, the focus goes back to the element that had it before. To send it
somewhere else, assign that element before you open: `s.dlg.returnFocus = el; s.dlg.open = true;`
(it is used once, at the next close); `returnFocus: false` leaves the focus alone.

A screen reader announces the ✕ button as "Close". In an app in another language, give the name
in that language: `createDialog({ title: '設定', closeLabel: '閉じる' }, …)`, and the same prop for
the toast, `createToast({ closeLabel: '閉じる' })`.

The dialog remembers by itself whether it is open. To hear when that changes, give
`onOpenChange`. If your own state should decide, give `open` as a function as well:

```js
createDialog(
  {
    title: 'Are you sure?',
    open: (s) => s.showDialog,
    onOpenChange: (next, detail) => { app.showDialog = next; }, // detail.reason: 'close-button' | 'escape' | 'overlay' | 'api'
  },
  'This cannot be undone.',
)
```

**Every component that keeps a state works this way.** The component holds `open`, `value` or
`size`; you change it with `s.x.open = …` and read it as `s.x.open`; `onOpenChange` /
`onValueChange` / `onSizeChange` tell you when it changes; and a function in its place lets
your app's state decide (chapter 5, and
[SPEC.md §6](SPEC.md#6-parts-and-the-component-contract)).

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

`createMenu` is a list of commands: a `role="menu"` menu with arrow-key navigation built in.
Its children are the menu items. It has no place on the page either; it opens at a place you
give: `s.menu.openAt(button)` opens it below that button (above it if there is no room), and the
same button closes it again. The button is yours. A menu button says so to screen readers:
give it `'aria-haspopup': 'menu'` and `'aria-expanded'`:

```js
import { createApp } from 'ricdom';
import { createMenu, uiButton } from 'ricdom/ui';

createApp(
  '#app',
  {
    menu: createMenu(
      uiButton({ onclick: () => { /* ... */ } }, 'Rename'),
      uiButton({ onclick: () => { /* ... */ } }, 'Delete'),
    ),
  },
  (s) => uiButton(
    {
      variant: 'ghost',
      'aria-label': 'Actions',
      'aria-haspopup': 'menu',
      'aria-expanded': String(s.menu.open),
      onclick: (e) => s.menu.openAt(e.currentTarget),
    },
    '⋯',
  ),
);
```

`Escape`, focus trapping/restoration (the focus goes back to the button), and outside-click
dismissal all work without any further code on your part. Selecting a menuitem also closes the
menu by default (pass `closeOnSelect: false` for a checkbox-style menu that should stay open).

`createPopover` is for content that is not a menu (checkboxes, a small form): a click inside
does not close it, and it is never narrower than the button it opens from. It opens in the same
way, with `openAt`; its button gets `'aria-expanded'` but not `'aria-haspopup': 'menu'`.
Both close by themselves, so their `open` is read and closed only: `s.menu.open` tells whether
it is open, `s.menu.open = false` closes it from your code, and `onOpenChange` tells you when that
changes. Opening needs a place, so `s.menu.open = true` does nothing (the development build
warns). `openAt` also takes a point: `s.menu.openAt(event)` for a context menu. One menu can
serve every row of a list: each row's "…" button calls `s.menu.openAt(e.currentTarget)`.

`createUiAccordion` keeps the keys of its open sections in `value` (`value: ['a']` opens section A
at first). Your code changes it like any other prop — for example, a "Close all" button that
no header click could express on its own:

```js
import { createApp } from 'ricdom';
import { createUiAccordion, uiButton, uiCol } from 'ricdom/ui';

createApp(
  '#app',
  {
    acc: createUiAccordion({
      value: ['a'],
      items: [
        { key: 'a', label: 'Section A', children: '...' },
        { key: 'b', label: 'Section B', children: '...' },
      ],
    }),
  },
  (s) => uiCol(
    uiButton({ onclick: () => { s.acc.value = []; } }, 'Close all'),
    s.acc(),
  ),
);
```

To keep the open sections in your own state (to save them with the rest of the state, say),
give `value: (s) => s.sections` and `onValueChange: (next) => { app.sections = next; }`, as
for the tabs in chapter 5.

### An app in more than one language

ricdom has no translation function, because rule 3 of chapter 5 is enough: a component in the
state keeps what you give it, so give it functions; `ui…` and `bind…` are called at every draw,
so give them the text itself. Then `s.lang = 'ja'` changes every text on the screen, and a dialog
that is open stays open, with what was typed in it.

```js
const words = {
  en: { rename: 'Rename', name: 'File name', ok: 'OK', close: 'Close', list: 'List' },
  ja: { rename: '名前を変える', name: 'ファイル名', ok: '決定', close: '閉じる', list: '一覧' },
};
const t = (key) => (s) => words[s.lang][key]; // t('ok') is a function (s) => text

createApp('#app', {
  lang: 'en',
  name: 'a.txt',
  dlg: createDialog(
    { title: t('rename'), closeLabel: t('close') },          // kept in the state: the function
    (s) => bindInput(s, 'name', { 'aria-label': t('name')(s) }), // called in a draw: the text
  ),
  tabs: createUiTabs({ items: [{ key: 'list', label: t('list') }] }),
}, (s) => uiRow(
  s.tabs(),
  uiButton({ onclick: () => { s.dlg.open = true; } }, t('rename')(s)),
  bindSelect(s, 'lang', {
    'aria-label': 'Language',
    options: [{ value: 'en', label: 'English' }, { value: 'ja', label: '日本語' }],
    onchange: () => { document.documentElement.lang = s.lang; },
  }),
));
```

Where a setting is a list whose entries take no functions (`options`, `actions`, the `keys` of
the tweak panel), make the whole setting a function: `actions: (s) => [uiButton(t('ok')(s))]`.
A toast keeps the text it was shown with.

Put the `lang` attribute on `<html>`, or on the element the app is mounted on. On an element that
`render` returns, it does not reach dialogs, menus and toasts: they are drawn outside that element.
Languages written from right to left are not fully covered yet: the splitter and the arrow keys of
the tabs work the wrong way round, and the text of a select can lie under its arrow. The splitter's
collapse button is announced in English ("Collapse" / "Expand") in every language.

---

## 8. The tweak panel

For quickly exposing a set of parameters to adjust live — useful for prototyping visual
effects, calibrating a simulation, or building an internal debug panel —
`createUiTweakPanel` turns a plain data object into a full parameter panel automatically:

```js
import { createApp } from 'ricdom';
import { createUiTweakPanel } from 'ricdom/ui';

createApp(
  '#app',
  {
    params: { size: 10, color: '#ff0000', spin: true },
    tweak: createUiTweakPanel({ title: 'Params', data: (s) => s.params }),
  },
  (s) => s.tweak(),
);
```

`data` is given as a function, so the panel reads the app's state at every draw and writes
through it: changing a row re-renders the app. This alone produces a number field for `size`, a color picker for `color`, and a checkbox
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
The rows of a folder are built the first time it opens and are drawn only while it is open:
a `get` inside a closed folder is not called, and the closed folder keeps the rows as they were
when it closed (the same as the closed content of a dialog, chapter 7).

A folder can show a one-line `summary` in its header while it is closed (it disappears when the
folder opens, and is clipped with an ellipsis if it doesn't fit). The panel keeps the folders
that are open in `openFolders`, an array of dot paths such as `'border'` or `'outer.inner'`, and
calls `onOpenFoldersChange(next, detail)` when the user opens or closes one (`detail.path` is that folder). As for
`createUiAccordion`, give `openFolders` as a function to keep it in your own state:

```js
createUiTweakPanel({
  data: (s) => s.params,
  keys: (s) => ({ border: { summary: `${s.params.border.width}px` } }),  // shown only while closed
  openFolders: (s) => s.folders,                                          // ['border']
  onOpenFoldersChange: (next) => { app.folders = next; },
})
```

`keys` is a function here because the summary reads the state.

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
it in. It gives you `createUiMdEditor`, a `uiTextarea` (§4) that
colors the Markdown syntax as you type, VS Code-style:

```js
import { createApp } from 'ricdom';
import { createUiTweakPanel } from 'ricdom/ui'; // unrelated, just showing ricdom/ui still works
import { createUiMdEditor } from 'ricdom/md-editor';

const app = createApp(
  '#app',
  {
    body: '# Notes\n\nWrite **Markdown** here.',
    md: createUiMdEditor({ value: (s) => s.body, onValueChange: (next) => { app.body = next; } }),
  },
  (s) => s.md(),
);
```

It keeps a state of its own, so it goes in the app's state like the components of chapter 5.
Here the text is in `body`: `value` is a function because it follows the state, and
`onValueChange` writes through `app`. Without them the component holds the text itself:
`createUiMdEditor({ value: '# Notes' })`, then read or assign `app.md.value`.

The element you actually get in the DOM is a real `<textarea>` — `ref`, `onkeydown`,
`autoResize`, everything from §4 still works unchanged, because the textarea itself sits
on top with transparent text, and a colored `<pre>` mirror behind it shows the text (see
[SPEC.md §13](SPEC.md#13-ricdommd-editor-opt-in-subpath) for the mechanism and every FACT).
`class`, `style` and `title` go to the box around it. Pass `highlight: 'none'` for no colors —
useful for a "plain text mode" toggle.

With the IIFE build (no bundler), load it as a third `<script>` tag alongside the core and
`ricdom/ui`:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-ui.css">
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom.iife.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-ui.iife.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-md-editor.iife.js"></script>
```

`ricdomMdEditor.createUiMdEditor` is then available as its own global — see
`examples/09-markdown.html` for a full working page. As everywhere, the `ricdom-ui.css`
`<link>` goes **before your own stylesheet**.

---

## 11. Next steps

- [SPEC.md](SPEC.md) — the full contract: diffing rules, reactivity, the scheduler,
  the component contract, portals, themes, every component's props and ARIA behavior.
- [TUTORIAL.md](TUTORIAL.md) — the introduction to the core, if you skipped it.
- [`examples/`](../examples/) — numbered sample pages. Once ricdom is built (chapter 1), each
  one opens straight from your clone with no further build; start from `examples/index.html`.
  (On GitHub that link shows the page sources, not the running pages.)
- [CHANGELOG.md](../CHANGELOG.md) — what changed release to release, and the breaking
  changes from v1 if you're migrating an existing RicDOM v1 app.
- [V1_VS_V2.ja.md](V1_VS_V2.ja.md) — RicDOM v1 and ricdom v2 side by side, for moving an app (in Japanese).
- [CONTRIBUTING.md](../CONTRIBUTING.md) — if you want to work on ricdom itself.
