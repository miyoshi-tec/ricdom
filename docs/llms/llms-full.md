<!--
llms-full.txt の原稿。書き出すのは scripts/build-llms.mjs (npm run build:llms)。直下の llms-full.txt は手で直さない。
印の意味は scripts/build-llms.mjs の先頭に、載せたコードの検査は scripts/checkLlms.mjs (npm run check:llms) にある。
誤りの例は、js wrong と印を付けたコードブロックに書く (検査で飛ばし、書き出すときに印を外す)。
-->
# ricdom {{version}}: complete reference for code generation

> ricdom is a small JavaScript UI library for web pages and Electron apps. You build the UI with plain functions, `f(props?, ...children)`, and change it by assigning to state. No build step is needed: one HTML file with two `<script>` tags is a complete app. `ricdom/ui` adds ready-made accessible components and themes.

This file is enough to write an app. You do not need the source code or other documents. It describes version {{version}} only. ricdom is in alpha and the API can change before 2.0.0, so always use the exact version in URLs. This text stays at `https://cdn.jsdelivr.net/npm/ricdom@{{version}}/llms-full.txt`. Do not combine it with a document, a search result or code for another version: names changed between the alpha versions.

## 1. Rules to follow

1. Load ricdom from the CDN with the URLs in §2. Never paste the library's code into the HTML.
2. Use only the public API described in this file. Do not guess other names, and do not use internals that you find in the source code. ricdom is not React, Vue or VanJS: there is no JSX, `h()`, `useState`, `ref()`, `van.state`, `className`, `onClick` or `htmlFor`.
3. Everything is called the same way: `f(props?, ...children)`. Content goes in the arguments, not in a `children` prop.
4. Change the screen only by assigning to state, through the `s` that `render` receives or the `app` that `createApp` returns. Change an object or array on the first level in place (`s.items.push(x)`, `s.board[i] = 1`), without copying it. One level deeper, assign the entry again (`s.items[i] = { ...s.items[i], done: true }`) (§4).
5. The name says how to use a component. `ui…`: a function, called in `render` where it shows. `create…` (`createDialog`, `createMenu`, `createPopover`, `createToast`, `createTheme`): put it on the first level of the state, with its settings and content (`{ dlg: createDialog({ title: 'Rename' }, …) }`); it has no place on the page, so `render` never calls it. `createUi…` (`createUiTabs`, `createUiSplitter`, `createUiTooltip`, …): put it on the first level of the state, and call it in `render` where it shows (`s.tabs()`). A button of yours opens a dialog (`s.dlg.open = true`) or a menu or popover (`s.menu.openAt(e.currentTarget)`). Props are read and written like an object's: `s.dlg.open = true` in a handler, `s.dlg.open` to read (§6).
6. For ordinary UI (buttons, forms, dialogs, tabs, menus, layout) use `ricdom/ui` and its theme before writing HTML and CSS of your own. Write your own elements for what is special to the app: a game board, a chart, a drawing.
7. Give every item of a list that can change a stable, unique `key`.
8. Event handlers are lowercase DOM names: `onclick`, `oninput`, `onchange`, `onkeydown`, `onpointerdown`.
9. Run the result in a browser before you say it works (§13).

## 2. Setup

### One HTML file, no build (recommended)

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Starter</title>
<link rel="stylesheet" href="{{cdn}}/ricdom-ui.css">
<style>
  /* your own CSS comes after ricdom-ui.css */
  body { margin: 0; min-height: 100vh; font-family: system-ui, sans-serif; }
  main { max-width: 48rem; margin: 0 auto; padding: 16px; }
</style>
</head>
<body>
<main id="app"></main>
<script src="{{cdn}}/ricdom.iife.js"></script>
<script src="{{cdn}}/ricdom-ui.iife.js"></script>
<script>
  const { createApp, component, tags } = ricdom;
  const { createTheme, createToast, bindInput, uiButton, uiPanel, uiRow, uiText } = ricdomUI;

  createApp('#app', { name: '', toast: createToast(), theme: createTheme({ palette: 'light' }) }, (s) => uiPanel(
    uiText({ variant: 'title' }, `Hello, ${s.name || 'stranger'}`),
    uiRow(
      bindInput(s, 'name', { placeholder: 'Your name', 'aria-label': 'Your name' }),
      uiButton({ variant: 'primary', onclick: () => s.toast.show(`Saved ${s.name}`, { variant: 'success' }) }, 'Save'),
    ),
  ));
</script>
</body>
</html>
```

Start from this page. Order: the stylesheet, then your CSS; `ricdom.iife.js`, then `ricdom-ui.iife.js`, then your script at the end of `<body>`.

| File under `{{cdn}}/` | Global | Contents |
|---|---|---|
| `ricdom.iife.js` | `ricdom` | the core. Enough by itself if you write all elements and CSS yourself |
| `ricdom-ui.iife.js` | `ricdomUI` | components and themes |
| `ricdom-ui.css` | | the styles of all components, 6 KB gzipped |
| `ricdom-md-editor.iife.js` | `ricdomMdEditor` | optional Markdown textarea (§8.6) |

- These files are the development build: the same behaviour as the production build, plus warnings in the console about common mistakes. Every message starts with `ricdom: `; §13 explains the common ones. Write and test with these files until the console shows no `ricdom: ` message.
- To publish, add `.min` to each script name: `ricdom.iife.min.js` (5.3 KB gzipped), `ricdom-ui.iife.min.js` (24 KB gzipped), `ricdom-md-editor.iife.min.js`. Nothing else changes. The `.min` files do not print the warnings.
- Always write `ricdom@{{version}}` in the URL. During the alpha `ricdom@2` does not resolve, and `ricdom@latest` would change under your app.
- `ricdom/icons` has no `<script>` build. Copy the icon data you need from §8.5.

### With a bundler or ES modules

```sh
npm install --save-exact ricdom@{{version}}
```

```js
import { createApp, component, tags } from 'ricdom';
import { createTheme, uiButton } from 'ricdom/ui';
import { createUiMdEditor } from 'ricdom/md-editor';
import { plus, trash2 } from 'ricdom/icons';
// and once, in an entry file that your bundler handles: import 'ricdom/ui.css';
```

The globals and the modules have the same members. Without a bundler, `https://esm.sh/ricdom@{{version}}` works as a module URL. For an app that must run offline (Electron, kiosk), or when the CDN cannot be reached where you test, copy the files out of `node_modules/ricdom/dist/` and load them with relative paths. The GitHub repository does not contain `dist/`: in a clone, run `npm ci && npm run build` first.

### Facts

- License: MIT. Most bundled icons (`ricdom/icons`) and the chevron of `ricdom/ui` come from Feather (MIT) and Lucide (ISC); their notices are in `THIRD_PARTY_NOTICES.md`. Runtime dependencies: none. The types are included. Publisher: Miyoshi Seisakusyo.
- Environment: a browser or Electron. ES2020. There is no server-side rendering. The automated tests run in Chromium, Firefox and WebKit. `ricdom-ui.css` needs Chrome or Edge 123, Firefox 120 or Safari 17.5 (it uses `light-dark()`, `color-mix()` and relative colors; in Firefox before 128 and Safari before 18 the text on the accent color is white).
- `ricdom` (core): tags, `component`, `createApp`, state, diffing. `ricdom/ui`: functions that return the same plain objects, plus CSS. The core does not know `ricdom/ui`.

## 3. Writing the UI

### Tags

`tags` has one function per HTML and SVG tag. Custom elements: `tags['my-element']`.

```js
const { a, button, div, input, label, li, ul } = tags;

div('text only');                                  // props can be left out
div({ class: 'bar', id: 'top' }, 'a', button('b')); // props first, then any number of children
input({ type: 'checkbox', checked: true });         // no children
ul(['x', 'y'].map((t) => li({ key: t }, t)));       // an array is one argument; no spread needed
```

- The first argument is the props if it is an object, not an array, and has no string `tag`. Every other argument is a child.
- A child is a string, a number, a node, an array of children (flattened at any depth), or `null` / `undefined` / `false`, which show nothing. `0` and `''` are shown. `true` is not a valid child.
- Text is always text: strings are never parsed as HTML. For trusted HTML use the `innerHTML` prop on an element without children. Only for HTML that you trust: ricdom does not clean it.

### Props

| Prop | Value |
|---|---|
| `class` | `'a b'`, `['card', s.open && 'open']` (`false`, `null` and `undefined` in the array are left out) or `{ active: s.on, big: false }`. Not `className` |
| `style` | an object: `{ marginTop: '8px', '--size': 3 }`. Numbers get no `px`; write the unit. (A string works in JavaScript, but is a type error in TypeScript and slower) |
| `onclick`, `oninput`, … | `(ev) => void`. Lowercase. A new function on every render is fine |
| `key` | string or number; identity among siblings (§5) |
| `ref` | string; the element is then `app.refs.get('name')` |
| `island` | `true`: ricdom builds the element once and never touches its content again (§5) |
| `id`, and any HTML / SVG attribute | the name as in HTML: `for`, `readonly`, `tabindex`, `viewBox`, `stroke-width` |

- In `style`, a value of `false`, `null` or `undefined` is the same as not written: `style: { color: s.error && 'red' }`.
- `true` writes an attribute without a value, `false`, `null` and `undefined` remove it: `disabled: s.busy`.
- `aria-*` needs a string: `'aria-expanded': s.open ? 'true' : 'false'`. The same for `draggable` and `spellcheck`; `translate` is `'yes' | 'no'`.
- `value`, `checked`, `selected`, `disabled`, `innerHTML`, `textContent`, `innerText`, `scrollTop` and `scrollLeft` are set as DOM properties.
- `on…` works for events that have a handler property in the DOM. For `compositionend` or custom events, use `addEventListener` on an element from `app.refs`.

### Conditions and lists

```js
div(
  s.user ? span(s.user.name) : button({ onclick: save }, 'Log in'),
  s.items.length === 0 && p('Nothing yet.'),
  ul(s.items.map((item) => li({ key: item.id }, item.title))),
);
```

Use `s.items.length > 0 && …`, not `s.items.length && …`, which would show `0`.

### Your own components

A component is a function that returns nodes. Use `component()` so that it is called like everything else:

```js
const card = component(({ heading, ...attrs }, children) => section(
  { ...attrs, class: 'card' },
  h2(heading),
  children,
));

card({ heading: 'Settings', id: 'settings' }, p('First'), p('Second'));
```

- `render` receives the props (`{}` if left out) and the children as one flat array without invisible values.
- A component has no state or lifecycle of its own. Keep the state in the app and pass values and callbacks.
- A part without children can be a plain function: `const row = (s, item) => li({ key: item.id }, item.title);`
- A prop cannot be called `tag` or `children`.

### Nodes are plain objects

`div({ class: 'x' }, 'hi')` returns `{ class: 'x', tag: 'div', children: ['hi'] }`. You can write, store, copy or load such objects yourself and mix them with function calls; `children` is a property in this form only:

```js
const saved = { tag: 'p', class: 'note', children: ['From a file'] };
div(saved, { ...saved, class: 'note new' }, p('From a function'));
```

Do not draw objects that come from users or the network without checking them: they can contain `innerHTML` or `onclick`.

## 4. State

```js
const app = createApp('#app', { count: 0 }, (s) => div(s.count));
app.count += 1; // draws again
```

`createApp` draws once, synchronously, before it returns. After that, an assignment to the state schedules one draw of the whole app in the next frame; several assignments in a row make one draw. `s` in `render` and the returned `app` are the same state; assigning to the object you passed in draws nothing. Functions that run during a draw (`render`, and a `(s) => …` given to a component) use their `s`: the first draw happens inside `createApp`, before `app` exists. Functions that run later (events, timers, after `await`) may use either.

### What causes a new draw

| Code | Draws? |
|---|---|
| `s.count = 1`, also for a new key, the same value, or `delete s.count` | yes |
| `s.user.name = 'Rin'`: one level into an object | yes |
| `s.items.push(x)`, `s.items[0] = x`, `s.items.splice(i, 1)`, `s.items.sort()`: one level into an array | yes |
| `s.user.address.city = 'Kyoto'`: deeper | **no** → `s.user = { ...s.user, address: { ...s.user.address, city: 'Kyoto' } }` |
| `s.items[0].done = true`: deeper | **no** → `s.items[0] = { ...s.items[0], done: true }` |
| `s.picked.add(id)` on a `Set` or `Map` | **no** → `s.picked = new Set(s.picked).add(id)` |
| `state.count = 1` on the object that was passed to `createApp` | **no** → assign to `app` or `s` |
| a local variable | no |
| anything under `s.ignore` | no, on purpose: a place for caches |

The common updates (`crypto.randomUUID()` exists only on https, localhost and `file:`, so the examples make their ids like this):

```js
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
s.items.push({ id: newId(), title: 'New', done: false });                         // add
s.items = s.items.filter((it) => it.id !== id);                                  // remove
const i = s.items.findIndex((it) => it.id === id);
s.items[i] = { ...s.items[i], title: 'x' };                                       // change one
s.items.splice(i, 1);                                                             // remove by index
s.board[2 * 8 + 3] = 1;                                                           // a board of 8 columns as one flat array: row 2, column 3
s.items.sort((x, y) => x.title.localeCompare(y.title));                          // sort
Object.assign(s, { page: 'home', error: null });                                  // several at once
```

- Copying is cheap: with 10,000 entries about 0.1 ms for an array or `Set` and 0.4 ms for a `Map`. Only for much larger data that changes many times a second, change it in place and assign it to itself, which also draws: `s.picked.add(id); s.picked = s.picked;`
- Compute derived values inside `render`; do not store them. There is no `computed`, `watch` or `effect`. Do side effects (saving, fetching) in the event handler that changes the state.
- Never assign to state inside `render`: every draw would schedule the next one.
- Values that nothing on the screen shows (a timer id, the drag in progress) belong in a local variable, not in the state.
- `s.x` is a Proxy when `x` is an object, an array or a function placed directly in the state, not the object you assigned: after `s.target = file`, `s.target === file` is `false`, so compare ids. Anything deeper is the object you put there (`s.items.indexOf(obj)`, `===` work). What you assign is stored as it is: `s.hist.push(s.cur)` and `s.hist = [...s.hist, s.cur]` both store the Proxy. To store a plain object, store a copy: `s.hist = [...s.hist, { ...s.cur }]`.
- To hand data to `structuredClone`, `postMessage` (a Worker), IndexedDB or Electron IPC, pass the object you passed to `createApp` (`const state = {…}; createApp('#app', state, …); save(state.items)`). These refuse a Proxy at any depth, so this works only if you never stored `s.x` itself (above). A spread copy is shallow and keeps a Proxy stored inside. `JSON.parse(JSON.stringify(x))` always gives plain data, but only for JSON data: `Date`, `Map`, `Set`, typed arrays, `undefined` change or vanish, `BigInt` and circular references throw.

### Async

Assign after `await` as usual. Guard against answers that arrive in the wrong order:

```js
let latest = 0;
const search = async (query) => {
  const id = ++latest;
  Object.assign(s, { loading: true, error: null });
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const results = await res.json();
    if (id === latest) s.results = results;
  } catch (e) {
    if (id === latest) s.error = e.message;
  } finally {
    if (id === latest) s.loading = false;
  }
};
```

## 5. How drawing works

`render` returns the whole tree. ricdom compares it with the previous one and changes only the DOM that differs. Elements that stay keep their identity, focus, scroll position and running transitions.

### Keys

- Siblings with a `key` are matched by key; they keep their element when the list is sorted, filtered or extended. Use an id from the data, unique among siblings, not the array index and not `Math.random()`.
- Siblings without any `key` are matched by position. If an element appears **before** another one, the ones after it are built again. An input that is built again loses focus and its typed text. So give a `key` to inputs (or to the row around them) that follow something conditional:

```js
div(
  s.error && p({ key: 'error', role: 'alert' }, s.error),
  uiInput({ key: 'email', value: s.email, oninput: (ev) => { s.email = ev.target.value; } }),
);
```

- Changing `key` (or the tag) on purpose builds a new element. That restarts a CSS animation or resets an element.
- When siblings appear or disappear, the keyed ones that stay are not touched. An element whose place among its siblings changes is moved: it is the same element and keeps focus. In a browser without `Element.moveBefore` (Safari), and everywhere for the one element that has the focus in it, its scroll position goes back to 0 and a text composition (IME) in it ends.

### Inputs and focus

- `value` and `checked` follow the state on every draw. If you set `value` without updating the state in `oninput`, the typed text is lost at a later draw. Use the `bind*` functions (§8.2).
- **While an input, textarea or select has focus, the state does not overwrite its `value`.** So clearing the state after Enter does not clear the field. Change the element too:

```js
s.draft = '';
app.refs.get('draft').value = '';
```

- A draw that moves the focused element keeps the focus.

### Elements, refs and other libraries

- `app.refs.get('name')` gives the element with `ref: 'name'` after a draw. Use it for `focus()`, `scrollIntoView()`, measuring, or a canvas.
- Inline styles named in `style` may be written again at any draw, so do not change them from outside. Other styles, classes or attributes that your code adds to an element stay.
- For content that another library or your own code manages, use an island. ricdom creates it once and keeps it:

```js
const app = createApp('#app', { zoom: 1 }, (s) => div(
  label('Zoom', bindRange(s, 'zoom', { min: 1, max: 4 })),
  canvas({ key: 'view', ref: 'view', island: true, width: 600, height: 400 }),
));
const ctx = app.refs.get('view').getContext('2d'); // the first draw is already done
```

### Size

A draw costs time in proportion to the whole tree: about 2 ms for 3,000 elements and 15 ms for 30,000 on a desktop PC. Show a page or a window of long lists (a few hundred rows) instead of all rows. Keep pointer-move handlers small; assignments within one frame are already combined.

If `render` throws, the previous screen stays and the error appears in the console. On the first draw the error comes out of `createApp`.

## 6. Core API (`ricdom`)

### `createApp(target, state, render, options?)` → `App`

Starts an app and draws it. `target`: a CSS selector or an element; its content is managed by ricdom from then on. `state`: a plain object; its first level can hold `create…` components (below). `render(s)`: returns a node. It does not throw for a wrong argument: it logs an error and returns an app that does nothing.

:::type CreateAppOptions
portalTo: where dialogs, menus and toasts are placed; the default is an element that ricdom adds inside `target`. The element may have other content, and several apps can share it
:::

The returned `App` is the state plus these members. Do not use their names as state keys:

| Member | Meaning |
|---|---|
| `app.refs` | `ReadonlyMap<string, Element>` of the elements with a `ref` |
| `app.renderNow()` | draws now, synchronously. For measuring right after a change. Called while the app is drawing (from an event the drawing caused, such as a blur), it draws right after that drawing ends, not inside it |
| `app.nextRender()` | a promise for the next draw. If none is scheduled, it waits until there is one; `unmount()` ends it too |
| `app.render` | assign a new render function to replace the screen |
| `app.unmount()` | stops the app, disposes its components and removes what it drew from the page |

Several apps can run on one page; each has its own state.

### Components that keep their own state (`create…`, `createUi…`)

A component made by a `create…` or `createUi…` function keeps its settings and its state (open or closed, the current tab, a size). The name says whether `render` calls it: a `createUi…` component shows in a place on the page and is called there; a `create…` component (dialog, menu, popover, toast, theme) has no place and is never called in `render`. Four rules, the same for all of them:

**1. Put it on the first level of the state.** That registers it. There is no other way.

```js
createApp('#app', {
  name: 'report.txt',
  rename: createDialog(
    { title: 'Rename', actions: (s) => [uiButton({ variant: 'primary', onclick: () => { s.rename.open = false; } }, 'OK')] },
    (s) => bindInput(s, 'name'),
  ),
}, (s) => uiRow(
  uiText(s.name),
  uiButton({ onclick: () => { s.rename.open = true; } }, 'Rename'),
)); // createDialog has no place on the page: render does not call it
```

- Later: `app.help = createDialog(…)`. Assigning another value to the key, `delete app.help` and `app.unmount()` dispose it.
- Made inside `render`, or placed deeper (`{ ui: { dlg: createDialog() } }`), it is not registered: it logs one error and draws nothing. One component cannot be in two apps.
- One component is one place on the screen. For two dialogs, make two. Exceptions: one `createToast()` serves the whole app, one `createUiTooltip()` can serve many targets (§8.3), one `createMenu()` all rows of a list (§8.4), one `createUiCollapseBox()` many boxes with a `key` each (§8.6).

**2. Make and draw with the call `f(props?, ...children)`. Read and change its props like an object's.**

| When | You write | What happens |
|---|---|---|
| make | `createDialog(props, ...children)` | required props must be given here |
| draw, inside `render`, where it shows on the page | `s.tabs()`: `createUi…` components only | returns the node. Props and children given here count for this draw at this place only; the component does not keep them |
| change, outside `render` (handlers, timers, after `await`) | `s.rename.open = true` | the app draws again. The children are changed the same way: `s.rename.children = […]` replaces them, also with an empty array |
| read | `s.rename.open` | what it has now. A prop given as a function `(s) => …` reads as its value |

- `bind…` helpers work on components: `bindSelect(s.tabs, 'value', { options: ['list', 'chart'] })`.
- A wrong prop name (`s.rename.opne = true`) is reported in the development build. Methods (`s.toast.show`) cannot be assigned.
- `{ ...s.rename }` is a copy of the props: the ones you gave, and the values the component changes by itself (those with an `onXChange`: `open`, `value`, `size`, `openFolders`), which are there from the start. A prop you did not give is `undefined`, even if the component has a default: give the props you read (`createTheme({ palette: 'light' })`). Not the children, not the methods. A shallow copy: assigning to it changes nothing, but an array in it is the component's own array; do not change it in place (`push`), assign a new one.
- Several props: assign one after the other, `s.rename.title = 'x'; s.rename.open = true;`. They make one draw. `onOpenChange` is called at the assignment of `open`, so assign the prop that has an `onXChange` last.

**3. A value stays as it was when you gave it. A function is called at every draw; a closed component does not call the functions of its content.** Every prop except the `on…` handlers and the `open` of a menu or popover, and every child, can be a function `(s) => …`; it gets the app's state. Content that shows state must be a function. In the example above, `bindInput(s, 'name')` without `(s) =>` would not even have an `s`; and `title: 'Rename ' + state.name` would keep the first name forever, while `title: (s) => 'Rename ' + s.name` follows it.

**4. When the user changes something, the component changes its own prop and calls `onXChange(next, detail)`.** `x` is `open`, `value`, `size` or `openFolders`. `detail` is an object, the same for every component: `detail.reason` is `'user'`, or `'api'` when your code changed it (rule 2). A dialog says what was used in place of `'user'` (`'close-button'`, `'escape'`, `'overlay'`); an accordion adds `detail.key`, a tweak panel `detail.path`.

The component holds the value, and you read it where you need it: `s.tabs.value === 'chart'` in `render`, `app.split.size` when you save. Your state needs no copy of it, and no handler to keep a copy up to date: `createUiTabs({ value: 'list', items })` is all. Only when your state must decide (the same value is also changed from other places), give the prop as a function and write the state in the handler; then the component never changes it by itself:

```js
const app = createApp('#app', {
  page: 'list',
  tabs: createUiTabs({
    value: (s) => s.page,
    onValueChange: (next) => { app.page = next; },
    items: [{ key: 'list', label: 'List' }, { key: 'chart', label: 'Chart' }],
  }),
}, (s) => div(s.tabs(), s.page === 'list' ? uiText('The list') : uiText('The chart')));
```

A handler written in the state literal has no `s`. Inside a function prop or child, use the `s` that the function gets (`actions: (s) => [...]` above); in an `on…Change` handler, use the `app` that `createApp` returns (it runs later, when `app` exists).

The same names in every component:

| Name | Meaning | Components |
|---|---|---|
| `open` (`true` / `false`) | shown or hidden. A menu and a popover open with `openAt(element or point)`; `open = false` closes them | dialog, menu, popover, collapse box, the side area of the splitter |
| `value` | what is selected | tabs (one key), accordion (array of the open keys) |
| `size` | px | splitter |
| `onOpenChange`, `onValueChange`, `onSizeChange` | called with the complete new value | the same, except the collapse box (only your code changes its `open`) |
| `placement` | on which side | tooltip, splitter |
| `variant` | the kind of look | `uiButton`, `uiText`, tabs, `toast.show` |
| `items: [{ key, label, children }]` | sections | tabs, accordion |
| children | the main content | all that have content |

- Do not give `open`, `value` or `size` as a plain value inside `render` (`s.tabs({ value: 'list' })` at every draw): the app is then in charge of the value, and a click only calls `onValueChange`.
- One-time actions are methods, not props: `s.toast.show(…)`, `s.menu.openAt(…)`, `s.pane.scrollToBottom()`.
- `JSON.stringify(app)` leaves the components out, so saving the state works as before. To save what a component holds, save `{ ...app.theme }` and load it with `Object.assign(app.theme, saved)`.
- Functions as values are a rule of `create…` components only. Plain elements and `ui…` functions are called inside `render` and take values: `uiButton({ disabled: s.busy })`, not `disabled: (s) => s.busy`.

### Other exports

| Name | Meaning |
|---|---|
| `tags` | the tag functions (§3) |
| `component(render)` | makes a component (§3) |
| `version` | `'{{version}}'`. `ricdomUI.version` must be the same |


## 7. Which component for what

| You want | Use |
|---|---|
| a button, a text-like button | `uiButton`, `uiButton({ variant: 'link' })` |
| an icon button | `uiButton({ variant: 'ghost', 'aria-label': 'Delete' }, uiIcon(TRASH))` |
| text field, number, date, password, search | `bindInput` / `uiInput` with `type` |
| multi-line text | `bindTextarea` with `autoResize` |
| on/off | `bindCheckbox` |
| one of a few | `bindRadiobutton`, or `createUiTabs({ variant: 'pill' })` without panels |
| one of many | `bindSelect` |
| a number by dragging, a color | `bindRange`, `bindColor` |
| headings, labels, muted text | `uiText` |
| things in a row, in a column, in a responsive grid | `uiRow`, `uiCol`, `uiGrid({ columns: 'auto-fit 240px' })` |
| a card or a framed area | `uiPanel` |
| to ask, confirm or edit in front of the page | `createDialog` |
| a short message after an action | `createToast` |
| a menu of commands, a right-click menu, a "⋯" menu per row | `createMenu` |
| filters or any other content that opens from a button | `createPopover` |
| a hint on hover and focus | `createUiTooltip` |
| switch between views | `createUiTabs` |
| sections that open and close | `createUiAccordion`; one animated area with your own button: `createUiCollapseBox` |
| a sidebar with a movable border | `createUiSplitter` |
| a log or chat that follows new lines | `createUiScrollPane` |
| progress, busy | `uiProgress`; without `value` it shows "busy" |
| show Markdown, code or JSON | `uiMdPre`, `uiCodePre` |
| edit Markdown | `createUiMdEditor` |
| a panel of parameters from an object | `createUiTweakPanel` |
| focus a field when something happens | no component: in the code that changes the state, `app.renderNow(); app.refs.get('name')?.focus()`. In a dialog, `autofocus: true` on the field |
| tables, charts, boards, drawings, drag and drop, a date picker other than `<input type="date">` | your own elements with `tags`; there is no component |

## 8. Components (`ricdom/ui`)

Conventions:

- "plus every attribute and event of `<x>`" means that `id`, `class`, `style`, `key`, `ref`, `data-*`, `aria-*`, `onclick`, … are accepted and go to that element. Your `class` is added to the component's own.
- `uiCheckbox`, `uiRange`, `uiColor` and `createUiMdEditor` have a box around the field: `class`, `style`, `key` and `title` go to the box, everything else (`id`, `aria-label`, `ref`, `name`, `onclick`, …) to the field itself. `uiRadiobutton` has several fields: handlers go to each of them, the other attributes to the box, a `role="radiogroup"` (`aria-label` names the group); one option takes attributes like a checkbox. `title` is a hint for the mouse: name a checkbox without text with `aria-label`. Give a slider or color picker its name with a label around it, `label('Volume', bindRange(s, 'volume'))`, or with `aria-label`.
- `uiInput`, `uiTextarea` and `uiSelect` are the `<input>`, `<textarea>` and `<select>` themselves, so `id` with `uiText({ variant: 'label', for: id }, …)` names them.
- A component with "children" takes the content as arguments. The others take props only.
- In the types of the `create…` components, every prop except the `on…` handlers and the `open` of a menu or popover, and every child, can also be a function `(s) => …` that returns that type (§6, rule 3). It is called at every draw. The content of a closed component is not drawn and its functions are not called (§8.3, closed content).
- A value prop always needs its handler, as with plain inputs.
- For CSS and tests, the outermost element of a component has the class `.ric-` + its name (`uiButton` → `.ric-button`, `createUiTweakPanel` → `.ric-tweak-panel`, `createMenu` → `.ric-menu`); inside it `__name` (`.ric-dialog__title`, `.ric-tabs__tab`, `.ric-toast__item`), kinds and states `--name` (`.ric-button--primary`, `.ric-dialog--open`, `.ric-tabs__tab--active`). SPEC.md §11 lists them all.

### 8.1 Layout and text

**`uiRow(props?, ...children)`**: a horizontal flex box. Children are centered vertically and wrap to the next line when they do not fit. In a row, inputs, ranges, color inputs and progress bars share the free width, and a select is as wide as its content. Add `style: { flexWrap: 'nowrap' }`, `justifyContent: 'space-between'` or `alignItems: 'stretch'` as needed.

:::type UiRowProps
gap: space between the children; a number is px. Default: from the theme
:::

**`uiCol(props?, ...children)`**: a vertical flex box.

:::type UiColProps
gap: as in `uiRow`
:::

**`uiGrid(props?, ...children)`**: a CSS grid.

:::type UiGridProps
columns: `3` = three equal columns; `'auto-fit 240px'` = as many columns of at least 240px as fit; `'200px 1fr'` = as in CSS
rows: the same for rows
gap: as in `uiRow`
:::

**`uiPanel(props?, ...children)`**: a framed surface with padding.

:::type UiPanelProps
layout [='col']: direction of the children
disabled [=false]: makes everything inside inert and dimmed
:::

**`uiText(props?, ...children)`**: `'title'` is an `<h2>`, `'label'` a `<label>` (use `for`), the others are a `<span>`-like text. For other heading levels use `tags.h1`, `tags.h3`.

:::type UiTextProps
variant [='default']:
:::

**`uiSeparator(props?)`**: a horizontal line, `<hr>`. `UiSeparatorProps` has no props of its own.

**`uiProgress(props?, ...children)`**: a progress bar. Children are a detail line under the bar.

:::type UiProgressProps
value: from 0 to 1, not percent. Leave it out (or `null`) for "busy, unknown length"
label: what is going on; read aloud by screen readers when it changes
barLabel: accessible name of the bar if `label` is not a string
showPercent [=true]: 
action: for example a cancel button, at the bottom right
:::

```js
uiProgress(
  { value: s.done / s.total, label: 'Uploading…', action: uiButton({ onclick: save }, 'Cancel') },
  `${s.done} of ${s.total} files`,
);
```

**`uiMdPre(props?, ...children)`**: shows Markdown (headings, lists, tables, links, images, code). The children are strings. `javascript:` links are removed.

:::type UiMdPreProps
transformText: changes plain text, for example to add links. Gets a string, returns a string or an array of nodes (type `MdTransformText`)
transformImageSrc: `(src, alt) => src` (type `MdTransformImageSrc`)
:::

**`uiCodePre(props?, ...children)`**: shows code. Colored if the page has loaded highlight.js (`window.hljs`); otherwise plain, with one notice in the console.

:::type UiCodePreProps
obj: a value to show as formatted JSON instead of children
lang [='auto']: language name for highlight.js
maxHeight: for example `'200px'`; scrolls beyond that
:::

```js
uiCol(uiMdPre('# Title\n\nSome **bold** text.'), uiCodePre({ lang: 'js' }, 'const a = 1;'), uiCodePre({ obj: { a: 1 } }));
```

### 8.2 Controls

**`uiButton(props?, ...children)`**. Inside a `<form>` a button submits; write `type: 'button'` for the others.

:::type UiButtonProps
variant [='default']: `'primary'` for the main action, `'ghost'` without a frame, `'link'` like text
:::

A button has the size of its text, like every control: one-line controls side by side are equally high. For a smaller button write `style: { fontSize: '.85em' }`; for a smaller row, `uiRow({ style: { fontSize: '.85em', '--ric-space': '.25em' } }, …)`. There is no `size` prop.

**Two-way binding.** Every `bind…(obj, key, props?)` function shows `obj[key]` and assigns to it when the user changes it. `obj` must be the state or an object directly in it (`s`, or `s.form`), because deeper assignments do not draw (§4).

```js
uiCol(
  bindInput(s, 'name', { placeholder: 'Name' }),                         // string
  bindInput(s, 'birthday', { type: 'date' }),                            // string
  bindInput(s, 'age', { type: 'number', min: 0 }),                       // number; NaN while the field is empty
  bindTextarea(s, 'note', { autoResize: { minRows: 3, maxRows: 10 } }),  // string
  bindCheckbox(s, 'agree', 'I agree'),                                   // boolean; the label is a child
  bindSelect(s, 'size', { options: ['S', 'M', 'L'] }),                   // string
  bindSelect(s, 'columns', { options: [2, 3, { value: 4, label: 'Four' }] }), // number: the value as you wrote it
  bindRadiobutton(s, 'plan', { name: 'plan', options: [{ value: 'a', label: 'Plan A' }, { value: 'b', label: 'Plan B' }] }),
  label('Volume', bindRange(s, 'volume', { min: 0, max: 10, step: 1 })), // number
  label('Color', bindColor(s, 'color')),                                 // '#rrggbb' or 'rgba(r,g,b,a)'
);
```

`bind…` reads `value` (`checked`) from the state and stores the new value on `oninput` (`onchange` for `bindCheckbox`, `bindSelect`, `bindRadiobutton`). **A handler of the same name that you pass is called after that, with the state already new.** All other props go through (`id`, `ref`, `onkeydown`). A `value` you pass (`checked` for `bindCheckbox`) is not used. `bindInput` writes a number for `type: 'number'` and `'range'`, and a string for every other type. An empty or unfinished number field is `NaN`: test it with `Number.isNaN(s.age)`, and start with `NaN` for an empty field. `JSON.stringify` writes `NaN` as `null`.

To do something more on a change, pass the handler:

```js
bindSelect(s, 'lang', {
  options: ['en', 'ja'],
  onchange: () => { localStorage.setItem('lang', s.lang); },
});
bindCheckbox(s, 'hints', { onchange: save }, 'Show hints'); // props, then the label: f(props?, ...children) as everywhere
```

The handler cannot stop the value from being stored. For anything else (an item of an array, checks, conversion), use the `ui…` function with `value` and a handler:

```js
uiInput({
  type: 'number',
  value: it.price,
  // an empty field is '' and Number('') is 0, so say what an empty field means
  oninput: (ev) => { const i = s.items.findIndex((x) => x.id === it.id); s.items[i] = { ...s.items[i], price: ev.target.value === '' ? null : Number(ev.target.value) }; },
});
```

**`uiInput(props?)`** — `UiInputProps` is the attributes of `<input>`: `type` (default `'text'`), `value` (default `''`), `placeholder`, `min`, `max`, `step`, `required`, `disabled`, `oninput`, `onkeydown`, …

**`uiTextarea(props?)`**

:::type UiTextareaProps
autoResize: the height follows the text, between `minRows` (1) and `maxRows` (no limit). Type `UiTextareaAutoResize`
:::

**`uiCheckbox(props?, ...children)`**: the children are the label. `onchange: (ev) => … ev.target.checked`.

:::type UiCheckboxProps
checked [=false]:
disabled [=false]:
:::

**`uiRadiobutton(props)`**: `onchange: (ev) => … ev.target.value`.

:::type UiRadiobuttonProps
name: must be different for every group on the page. `bindRadiobutton` makes one if you leave it out
value: the chosen value
options: values (string, number or boolean), or `UiRadiobuttonOption` = `{ value, label?, disabled? }` plus the attributes and events of `<input>`
disabled [=false]:
:::

**`uiSelect(props?)`**: in `onchange: (ev) => …`, `ev.target.value` is the DOM's, always a string. `bindSelect` and `bindRadiobutton` store the value as you wrote it in `options`.

:::type UiSelectProps
options: values (string, number or boolean), or `UiSelectOption` = `{ value, label?, disabled? }` plus the attributes of `<option>`
value: the chosen value. Nothing is chosen while it is `''`, `null` or left out
placeholder: shown while nothing is chosen; cannot be chosen
:::

**`uiRange(props?)`**: a slider with its value. `oninput: (ev) => … Number(ev.target.value)`; use only `ev.target.value`.

:::type UiRangeProps
value [=0]:
min [=0]:
max [=100]:
step [=1]:
disabled [=false]:
:::

**`uiColor(props?)`**: a color picker; with an alpha slider if `value` is `rgba(…)`. `oninput: (ev) => … ev.target.value`.

:::type UiColorProps
value [='#000000']: `'#rrggbb'` or `'rgba(r,g,b,a)'`
disabled [=false]:
:::

**`uiIcon(descriptor, props?)`**: see §8.5.

### 8.3 Dialog, toast, tooltip

All names from here that start with `create` follow the four rules of §6. A `create…` one has no place on the page and is never called in `render`; a `createUi…` one is called where it shows. The examples show the state and the `render` of a small app.

**`createDialog(props?, ...children)`**: a modal dialog. The children are its body. Focus moves into it and back; Escape, the ✕ button and the backdrop close it. A button of yours opens it; that button needs no ARIA attribute.

```js
const app = createApp('#app', {
  name: 'report.txt',
  editing: null,
  // 1. A button of yours opens it: s.rename.open = true
  rename: createDialog(
    {
      title: 'Rename',
      actions: (s) => [uiButton({ variant: 'primary', onclick: () => { save(); s.rename.open = false; } }, 'OK')],
    },
    (s) => bindInput(s, 'name'),
  ),
  // 2. Your state decides: it is open while s.editing is set
  edit: createDialog(
    { title: 'Edit', open: (s) => s.editing !== null, onOpenChange: (next) => { if (!next) app.editing = null; } },
    (s) => s.editing && bindInput(s.editing, 'title'),
  ),
}, (s) => uiRow(
  uiButton({ onclick: () => { s.rename.open = true; } }, 'Rename'),
  uiButton({ onclick: () => { s.editing = { title: 'Draft' }; } }, 'Edit'),
));
// 3. From your own code, anywhere outside render
app.rename.open = true;
```

A dialog has no place on the page: do not call it in `render` (the development build warns: `…has no place on the page`). Give its props and content when you make it; functions follow the state. The content is built the first time it opens and stays in the page, as it was, while it is closed; its functions are not called then. Opening it draws the content with the state of that moment. Do not write `(s) => s.dlg.open && …`: it is not needed, and it does not take the content out. The buttons in `actions` do not close it by themselves. There is no `alert` or `confirm` helper.

**Closed content.** The same holds for a menu, a popover, a collapse box, an accordion item, the side panel of a splitter and a folder of the tweak panel: the content is built the first time the component opens, stays in the page as it was while it is closed, and is drawn with the current state when it opens again.
- Read values from the state, not from a `<form>`: inside a form, the fields of a component opened once and closed are submitted with their values from the moment it closed, and an empty `required` field there stops the submission. A component never opened has no fields in the page.
- A video or sound in the content keeps playing after closing in Chromium: pause it in `onOpenChange`.
- To take the content out of the page: stop drawing the component in `render` (`s.showBox && s.box()`), or put a new dialog, menu or popover in the state (`app.dlg = createDialog(…)`).

:::type DialogProps
title:
actions: buttons at the bottom right
open: default `false`
onOpenChange: `detail.reason` says what was used: `'close-button'`, `'escape'`, `'overlay'`, or `'api'` when your code changed `open`
width: number in px or a CSS length; the dialog is that wide (at most `90vw`). Default: as wide as its content, from `min(22em, 90vw)` to `min(60ch, 90vw)`
returnFocus: where the focus goes after closing. Default: the element that had it before. Focus is moved back only if it is in the dialog or on the page body when it closes. An element is used for the next closing only and then forgotten; `false` (do not move the focus) stays
closeLabel: what a screen reader says for the ✕ button. Default `'Close'`; in an app in another language give it in that language (`'閉じる'`)
:::

To focus a certain field when a dialog opens, give that field `autofocus: true`.

**`createToast(props?)`** → `s.toast.show(message, options?)`, `s.toast.clear()`. One is enough for the whole app. It has no place on the page: do not call it in `render`.

:::type ToastProps
closeLabel: what a screen reader says for the ✕ button of each message. Default `'Close'`; in an app in another language give it in that language (`createToast({ closeLabel: '閉じる' })`)
:::

:::type ToastShowOptions
variant [='default']:
duration [=3000]: milliseconds; `0` = until closed by hand
:::

:::type ToastInstance
show: the message is a string
clear: closes every message that is shown, as its ✕ does: it moves out, then it is removed. A message that is already closing goes on. There is no way to close one message alone
:::

**`createUiTooltip(props?, ...children)`**: wraps the children in a `<span>` and shows `content` on hover and on focus. One tooltip can serve many targets: give `content` and the target each time you draw it.

:::type TooltipProps
content:
placement [='auto']:
:::

```js
createApp('#app', { tip: createUiTooltip() }, (s) => uiRow(
  s.tip({ content: 'Delete the selected rows' }, uiButton('Delete')),
  s.tip({ content: 'Copy the selected rows' }, uiButton('Copy')),
));
```

What you give in `render` counts for that draw at that place. A prop that you leave out is the one given in `createUiTooltip({ … })`, or the default.

### 8.4 Menu and popover

**`createMenu(props?, ...children)`**: a menu, a list of commands. Every child is a menu item, normally a `uiButton` with `variant: 'ghost'`. Arrow keys, Escape, clicks outside and scrolling are handled; choosing an item closes it. It has no place on the page: a button of yours opens it with `s.menu.openAt(e.currentTarget)`, below that button (above if there is no room); the same button closes it, and closing it with that button, Escape or an item puts the focus back on it. Give that button `'aria-haspopup': 'menu'` and `'aria-expanded'`.

```js
createApp('#app', {
  dirty: false,
  menu: createMenu(
    uiButton({ variant: 'ghost', onclick: save }, 'Save'),
    div({ role: 'separator', class: 'ric-menu__sep' }),
    (s) => uiButton({ variant: 'ghost', disabled: !s.dirty, onclick: save }, 'Save as…'),
  ),
}, (s) => uiRow(
  uiButton(
    { variant: 'ghost', 'aria-haspopup': 'menu', 'aria-expanded': String(s.menu.open), onclick: (e) => s.menu.openAt(e.currentTarget) },
    'File',
  ),
));
```

:::type MenuProps
open: read it to know whether the menu is open; `false` closes it. `true` does nothing (the development build warns): opening needs a place, use `openAt`. A value only, never a function: a menu closes itself (a click outside, Escape, scrolling, choosing an item, another menu), and tells you with `onOpenChange`
onOpenChange:
closeOnSelect [=true]: `false` for menus with check marks
:::

:::type MenuInstance
openAt: an element opens the menu under it, and the same element again closes it; a mouse event or `{ x, y }` (`OpenAtPoint`) opens it at that point
:::

One menu for all rows of a list: remember the row in the state, open the same menu at the row's button. A right-click menu works the same way with `oncontextmenu: (ev) => { ev.preventDefault(); s.target = it; s.menu.openAt(ev); }`.

```js
createApp('#app', {
  files: [{ id: 1, name: 'a.txt' }, { id: 2, name: 'b.txt' }],
  target: null,
  menu: createMenu(
    (s) => uiButton({ key: 'delete', variant: 'ghost', onclick: () => { s.files = s.files.filter((f) => f.id !== s.target.id); } }, 'Delete'),
  ),
}, (s) => div(
  ul(s.files.map((file) => li(
    { key: file.id },
    file.name,
    uiButton({ variant: 'ghost', 'aria-label': `Actions for ${file.name}`, 'aria-haspopup': 'menu', 'aria-expanded': String(s.menu.open && s.target?.id === file.id), onclick: (ev) => { s.target = file; s.menu.openAt(ev.currentTarget); } }, '⋯'),
  ))),
)); // the menu has no place on the page: render does not call it
```

**`createPopover(props?, ...children)`**: any content (checkboxes, a small form) that opens from a button. It stays open while you use the content, and it is never narrower than the button. It opens as a menu does, with `openAt`; its button gets `'aria-expanded'` (not `'aria-haspopup': 'menu'`: it is not a menu).

:::type PopoverProps
open: as for `createMenu`
onOpenChange:
:::

:::type PopoverInstance
openAt: as for `createMenu`
:::

```js
createApp('#app', {
  showDone: true,
  showOld: false,
  filter: createPopover((s) => [bindCheckbox(s, 'showDone', 'Show done'), bindCheckbox(s, 'showOld', 'Show old')]),
}, (s) => uiRow(
  uiButton({ 'aria-expanded': String(s.filter.open), onclick: (e) => s.filter.openAt(e.currentTarget) }, 'Filter ▾'),
));
```

### 8.5 Icons

`uiIcon(descriptor, props?)` draws an icon in the color and size of the text around it. A descriptor (`IconDescriptor`) is data: `{ p, v?, s? }` = path or paths, viewBox, stroke width. **Do not invent path data.** Use these, the names exported by `ricdom/icons`, or `npx --package=ricdom@{{version}} ricdom-icon <lucide-name>`, or use a text character.

:::type UiIconOptions
size: width, and the least height. Without it: 1em wide, one line high (as high as the text of a button)
label: accessible name. Leave it out if there is text beside the icon
spin [=false]: for a loading icon
strokeWidth:
:::

```js
const ICONS = {
{{icons}}
};
uiButton({ variant: 'primary' }, uiIcon(ICONS.plus), 'Add');
uiButton({ variant: 'ghost', 'aria-label': 'Delete' }, uiIcon(ICONS.trash2));
```

With a bundler, `import { plus } from 'ricdom/icons'`. It exports: {{iconNames}}. Also `ICONS_BY_NAME` (kebab-case name → descriptor), `ICON_NAMES` (export name → kebab-case name) and `svgToDescriptor(svgText)` (an SVG string → descriptor).

### 8.6 Larger components

**`createUiTabs(props)`**. Without `children` in any item, only the row of tabs is drawn (a switch), and you draw the rest from your state. With `children`, only the panel of the current tab is in the page.

:::type TabsProps
items: `TabItem` = `{ key, label, children? }`; `label` and `children` can be functions `(s) => …`
value: the key of the current tab. Default: the first item (readable as `s.tabs.value` from the start; when `items` is a function, once the tabs are in the state of an app)
onValueChange:
variant [='line']:
:::

```js
const app = createApp('#app', {
  rows: [],
  tabs: createUiTabs({
    items: [
      { key: 'list', label: 'List', children: (s) => uiText(`${s.rows.length} rows`) },
      { key: 'chart', label: 'Chart', children: uiText('…') },
    ],
  }),
}, (s) => div(s.tabs()));
app.tabs.value;               // 'list'
app.tabs.value = 'chart';     // switches
```

**`createUiAccordion(props)`**.

:::type AccordionProps
items: `AccordionItem` = `{ key, label, children? }`; `label` and `children` can be functions `(s) => …`
multi [=true]: `false` = only one is open at a time
value: the keys of the open items, for example `['general']`
onValueChange: `next` is the whole array; `detail.key` is the item that was clicked (absent when your code changed `value`)
:::

**`createUiCollapseBox(props?, ...children)`**: shows and hides its content with an animation. It has no button of its own: you write the button and change `open`. The time is the theme's `--ric-duration`; for another time, set `--ric-duration` on an element around it. Its content is built the first time it opens; a closed box keeps it in the page, `inert` and hidden, as it was when it closed. A box that is drawn open as a new element opens with the animation: a new row's box, and every open box at the app's first render (page load). Nothing waits for the animation: no timer is needed to match it.

Without the animation at page load: make the time 0 inside your app's element for its first render, and let the browser take the styles before you set it back. Boxes opened or added later still move, and other apps on the page are not touched. Everything else of this app drawn in the first render that uses `--ric-duration` does not move either (an open dialog, your own `@starting-style`).

```js
// CSS: .starting * { --ric-duration: 0s !important; }
const el = document.querySelector('#app');
el.classList.add('starting');
const app = createApp(el, { more: createUiCollapseBox({ open: true }, p('Details')) }, (s) => s.more());
el.offsetHeight; // the browser takes the first styles here, with the time 0
el.classList.remove('starting');
```

:::type CollapseBoxProps
key: only if one box is drawn at several places: a different key at each place. It is also the key of the drawn element, so each place keeps its own element when rows are added, removed or moved
open [=false]:
id:
direction [='vertical']:
:::

:::type CollapseBoxInstance
idFor: the `id` of the box, for `aria-controls`
:::

```js
createApp('#app', { more: createUiCollapseBox({ open: false }, p('Details')) }, (s) => div(
  uiButton({
    'aria-expanded': s.more.open ? 'true' : 'false',
    'aria-controls': s.more.idFor(),
    onclick: () => { s.more.open = !s.more.open; },
  }, 'More'),
  s.more(),
));
```

**`createUiSplitter(props?, ...children)`**: two areas with a border that can be dragged with a mouse, a finger or a pen, also moved with the arrow keys. `side` is the content of the area that has a size, the children are the rest. It fills its parent, so the parent needs a height (`height: 100vh`).

:::type SplitterProps
side: content of the side area
placement [='left']: where the side area is
size: in px, default `240`. It is kept between `minSize` and `maxSize` when drawn; `s.split.size` is the value as it was given
onSizeChange: after a drag or a key press, not during a drag, and only when the size changed
minSize [=60]:
maxSize: default: no limit. When it is smaller than `minSize`, `minSize` wins
collapsible [=true]: shows a button to fold the side area
open: whether the side area is shown. Default `true`
onOpenChange:
:::

```js
const app = createApp('#app', {
  split: createUiSplitter({ side: uiText('Files'), size: 200, onSizeChange: (px) => localStorage.setItem('side', String(px)) }, uiText('Content')),
}, (s) => div({ style: { height: '100vh' } }, s.split()));
app.split.size = Number(localStorage.getItem('side')) || 200; // set it later, for example a saved size
app.split.open = false;                                       // fold the side area
```

**`createUiScrollPane(props?, ...children)`**: a scrolling area that stays at the end when content is added, until the user scrolls away. Give it a height. If the content is already taller at the first draw, it starts at the top and does not follow: call `app.pane.scrollToBottom()` after `createApp`.

:::type ScrollPaneProps
follow [='bottom']:
threshold [=50]: px from the edge that still count as "at the end"
:::

:::type ScrollPaneInstance
scrollToBottom:
scrollToTop:
:::

```js
createApp('#app', {
  log: [],
  pane: createUiScrollPane({ style: { height: '300px' } }, (s) => s.log.map((entry) => div({ key: entry.id }, entry.text))),
}, (s) => div(s.pane()));
```

**`createUiTweakPanel(props)`**: a form made from an object. It writes the changes back into `data` and draws again. Booleans become checkboxes, numbers number fields, `#rrggbb` and `rgba(r, g, b, a)` strings color pickers (write six digits: `#f00` shows black), other strings text fields, nested objects folders, anything else (`null`, arrays) text that cannot be edited.

:::type TweakPanelProps
title:
data: the object to edit. Give a function, `(s) => s.params`, so that it is the object in the state at every draw
keys: changes to single rows, by property name (`TweakKeys` = `Record<string, TweakKeyOverride | false>`); `false` hides the row or folder
rows: your own rows after the generated ones
width:
style:
class:
openFolders: paths of the open folders, for example `['a', 'a.b']`
onOpenFoldersChange: `next` is the whole array; `detail.path` is the folder that was clicked (absent when your code changed `openFolders`)
:::

:::type TweakKeyOverride
label:
type: needed for `'range'`, `'select'` and `'radiobutton'`, which are not chosen automatically
min:
max:
step:
options: for select and radiobutton: values, or `{ value, label }`. The chosen value is stored as you wrote it (`true`, not `'true'`)
disabled:
placeholder:
maxlength:
summary: folder: text in the header while it is closed
keys: folder: the same for its properties
rows: folder: your own rows at its end. Drawn only while the folder is open
get: the value of a row that is not in `data`. Not called while its folder is closed. With `get` or `set` the row neither reads nor writes `data`, so give both
set: what to do with a new value
:::

```js
createApp('#app', {
  params: { size: 10, color: '#ff0000', spin: true, kind: 'a' },
  panel: createUiTweakPanel({
    title: 'Shape',
    data: (s) => s.params,
    keys: { size: { type: 'range', min: 1, max: 50 }, kind: { type: 'select', options: ['a', 'b'] } },
  }),
}, (s) => div(s.panel()));
```

**Moving the focus** (there is no component for it): in the code that changes the state, draw at once with `app.renderNow()`, then focus the element through `app.refs`, which holds every element drawn with `ref: name`. Do not focus inside `render`: it runs at every draw. In a dialog, put `autofocus: true` on the field instead; outside a dialog, do not rely on `autofocus` for an element drawn after the page has loaded (Chromium ignores it, Safari may honor it).

```js
const app = createApp('#app', { editing: false, title: '' }, (s) => div(
  uiButton({ onclick: () => { app.editing = true; app.renderNow(); app.refs.get('title')?.focus(); } }, 'Edit'),
  s.editing && bindInput(s, 'title', { ref: 'title' }),
));
```

**`createUiMdEditor(props?)`** (`ricdom/md-editor`, global `ricdomMdEditor`): a `uiTextarea` that colors Markdown while you type. Needs `ricdom-ui.css`. It holds the text itself: read and assign `s.md.value`. To keep the text in your state, give `value: (s) => s.text` and `onValueChange`. Attributes go to the `<textarea>`, `class`, `style` and `title` to the box around it. `tokenizeMarkdown(text)` is the function behind it and returns one flat array of `MdToken`.

:::type MdEditorProps
value [='']: the text
onValueChange:
highlight [='markdown']:
maxHighlightLength [=200000]: longer texts are not colored
autoResize: as in `uiTextarea`
:::

```js
const app = createApp('#app', {
  text: '# Title',
  md: createUiMdEditor({ value: (s) => s.text, onValueChange: (next) => { app.text = next; }, autoResize: { minRows: 8 } }),
}, (s) => div(s.md()));
```

### 8.7 Styles and types

| Name | Meaning |
|---|---|
| `injectStyles(doc?)` | adds the component styles to the page. Only if you cannot use the `<link>` |
| `Component<P, C>`, `Host`, `Part` | types for writing your own stateful component: a function with `attach(host)` and, if needed, `dispose()` and `renderPortal()`. Put on the first level of the state, the app calls `attach`. `host.notify()` requests a draw; `host.rendering` is `true` while the app draws (`render`, and `renderPortal()` of the components). The types of the components are `DialogInstance`, `TabsInstance`, `ThemeInstance`, `AccordionInstance`, `PopoverInstance`, `SplitterInstance`, `TooltipInstance`, `TweakPanelInstance`, `MdEditorInstance`, … |

## 9. Design and layout

### Themes

The theme is a component: `createTheme(props?)` on the first level of the state sets the colors and the look for the app — the element it is mounted on and everything in it, dialogs, menus and toasts included. Change it like any component:

```js
createApp('#app', { theme: createTheme({ palette: 'light' }) }, (s) => uiPanel(
  bindSelect(s.theme, 'palette', { options: palettes, 'aria-label': 'Theme' }), // palettes: every name, from the library
  uiButton({ onclick: () => { s.theme.style = { '--ric-space': '.25em' }; } }, 'Compact'),
));
```

:::type ThemeProps
palette [='light']: the colors and the look. `'auto'` is light or dark as the system is, and changes with it
style: written on the app's element, like `style` of an element: CSS variables and properties, `{ '--ric-color-accent': '#be185d', fontSize: '0.875rem' }`
:::

- `palettes` (`ricdom/ui`, `ricdomUI.palettes`) is the list of the names that `palette` takes, in the order above. Offer the choice from it; do not copy the names into your app. To offer only some, filter it: `palettes.filter((name) => !name.startsWith('glass'))`.
- It has no place on the page: do not call `s.theme()` in `render`. One per app.
- It does not touch `document.body`. With `ricdom-ui.css` the app's element gets the theme's background and text color; to fill the window, give it the height: `#app { min-height: 100vh }`. `body` needs a `margin: 0`.
- `app.unmount()` and `delete app.theme` remove the theme and put back what the element had before.
- Light palettes: `light`, `teal` (green, soft gradient), `aqua` (blue, very round), `glass` (frosted). Dark palettes: `dark`, `cyber` (neon, square), `glass-dark`. For business tools use `light`, `dark` or `auto`, perhaps with your own accent color in `style`. The text on the accent color (a primary button) is black or white, whichever is readable on it; links and the selected tab use the accent color made dark enough (or light enough) to read.
- The theme does not choose a font family or a font size. Set them on `body`; the components inherit them (with the browser's 16px, one-line controls are 42px high).
- Follow the system: `createTheme({ palette: 'auto' })`.
- Save the user's choice: `localStorage.theme = JSON.stringify({ ...app.theme })`; load it with `Object.assign(app.theme, JSON.parse(localStorage.theme))`.
- A transparent page (an Electron window with a transparent background): `style: { background: 'transparent' }`. Only the page is transparent; dialogs, panels and fields keep their background.
- `applyTheme(element, props?)` applies the same props once to an element that no app owns, such as `document.body` of a page with several apps.

Use the variables in your own CSS, so that it follows the theme:

| Variable | Use |
|---|---|
| `--ric-color-fg`, `--ric-color-fg-muted` | text |
| `--ric-color-bg` | the background of the page, and of dialogs, menus and toasts |
| `--ric-color-control` | the background of panels and fields |
| `--ric-color-border`, `--ric-radius`, `--ric-shadow` | frames |
| `--ric-color-accent` | selection and main action |
| `--ric-color-accent-fg` | not set by the theme, so `var(--ric-color-accent-fg)` in your CSS has no value unless you set it (`color: var(--ric-color-accent-fg)` then inherits the text color). Set it to choose the text color on the accent yourself; without it, the components choose black or white. For your own text on the accent, write the components' rule: `color: color(from var(--ric-color-accent) xyz-d65 clamp(0, (.179 - y) * 999, .9505) clamp(0, (.179 - y) * 999, 1) clamp(0, (.179 - y) * 999, 1.089))` |
| `--ric-space` | spacing: the padding of controls, and twice it between the items of rows, columns and panels; half of it inside `createUiTweakPanel` |
| `--ric-duration`, `--ric-easing` | the time and the curve of the motion |
| `--ric-color-success`, `--ric-color-warning`, `--ric-color-danger` | the edge of a toast of that variant. They are not made readable as text; check the contrast if you write text in them |

A `background` you give a component with one class stays under the pointer and while pressed. For a
color change there, write `.my-button:hover { … }` and `.my-button:active { … }`.

### Page structure

- A simple tool: a centered `main` with `max-width`, one or more `uiPanel`s in a `uiCol`.
- An application: `height: 100vh`, a header `uiRow`, and below it a `createUiSplitter` or a CSS grid with a sidebar.
- A dashboard: `uiGrid({ columns: 'auto-fit 240px' })` of `uiPanel`s.
- Spacing comes from `gap` on `uiRow` / `uiCol` / `uiGrid` and from the theme. Avoid margins on components. `uiInput`, `uiSelect`, `uiTextarea` are as wide as their parent; limit the parent, or set `style: { maxWidth: '12rem' }`.
- Override a component with an ordinary class rule in your CSS after `ricdom-ui.css`: `.ric-button { text-transform: uppercase; }`. No `!important` is needed.

### Phones and small windows

- Keep `<meta name="viewport" …>`.
- Use `auto-fit` grids, `uiRow` (it wraps) or `flexWrap: 'wrap'` on your own toolbars, and `@media` rules in your CSS. In a CSS grid write `minmax(0, 1fr)`, so that wide content does not push the page wider.
- If the structure itself differs, put the width class in the state: `const mq = matchMedia('(max-width: 640px)'); mq.onchange = () => { app.narrow = mq.matches; };`
- For touch, keep the controls large (the browser's 16px font gives 42px), use pointer events instead of mouse events, and `touch-action: none` on areas where the user drags.

### Keyboard and accessibility

The components bring roles, focus handling and keys with them. You add: a label for every field (`uiText({ variant: 'label', for: 'id' }, …)` or `aria-label`), `aria-label` on icon-only buttons, real `button` elements for everything clickable, `role="alert"` for error messages, and `alt` for images. In an app that is not in English, also `closeLabel` for each dialog and for the toast (their ✕ is announced as "Close"). For shortcuts use `window.addEventListener('keydown', …)` once, outside `render`.

### More than one language

ricdom has no translation function; the rules of §6 are enough. A `create…` or `createUi…` component keeps what you give it, so give it functions `(s) => text`. `ui…` and `bind…` are called at every draw, so give them the text itself. Then one assignment, `s.lang = 'ja'`, changes everything on the screen, and an open dialog stays open.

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

- In a list of settings that has no functions inside (`options`, `actions`, the `keys` of the tweak panel), make the whole prop a function: `actions: (s) => [uiButton(t('ok')(s))]`.
- Put `lang` on `<html>` (or on the element of the app). On an element that `render` returns it does not reach dialogs, menus and toasts, which are drawn outside it.
- A toast keeps the text it was shown with.

## 10. SVG and animation

SVG works like HTML. An `svg` tag switches to SVG, so never use `document.createElementNS`.

```js
svg(
  { viewBox: '0 0 100 100', role: 'img', 'aria-label': 'Two points', style: { width: '200px' } },
  line({ x1: 10, y1: 90, x2: 90, y2: 10, stroke: 'currentColor', 'stroke-width': 2 }),
  s.points.map((pt) => circle({
    key: pt.id, cx: pt.x, cy: pt.y, r: 4,
    class: { picked: pt.id === s.picked },
    onclick: () => { s.picked = pt.id; },
  })),
);
```

- Names are exactly as in SVG and case-sensitive: `viewBox`, `stroke-width`, `text-anchor`, `gradientUnits`. Not `strokeWidth`.
- `var(--ric-…)` works in `fill`, `stroke`, `stroke-width` and `opacity`, not in a size or a position such as `r` or `x`.
- HTML elements inside `foreignObject` do not show. Make the `foreignObject` an island and put the HTML there yourself.
- `href`, not `xlink:href` (attributes with a namespace are not supported).
- From pointer to SVG coordinates: `new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svgElement.getScreenCTM().inverse())`.
- For dragging: `setPointerCapture` in `onpointerdown`, then `onpointermove` and `onpointerup` on the `svg`. See the SVG editor in §12.

### Animation

ricdom has no animation API. The state says what is on the screen; CSS and the browser move it.

- An element with the same `key` stays the same element, so a `transition` runs when its class or style changes, and a change in the middle continues from the current position. A new `key` makes a new element, which plays its `@keyframes` and `@starting-style` once; a draw with the same `key` does not restart them.
- An element that is removed from the tree disappears in that draw, without an exit animation.
- Write the times with the theme's `var(--ric-duration)` and `var(--ric-easing)` (longer: `calc(var(--ric-duration) * 2)`). Your motion then has the time and the curve of the components, changes with the palette (`cyber` 80ms, `aqua` 600ms, the others 200ms), and stops when the system asks for less motion.

| use | how to write it |
|---|---|
| something appears | `transition` on the element and its first values in `@starting-style { .card { opacity: 0; } }`. No JavaScript |
| something opens and closes | Keep the element and change a class: `class: { note: true, open: s.open }`, `.note:not(.open) { display: none; opacity: 0; }`, and `display var(--ric-duration) allow-discrete` in its `transition`. Hidden, it cannot be reached with Tab |
| open to the height of the content | `createUiCollapseBox`, `createUiAccordion`. Your own: `display: grid; grid-template-rows: 0fr` ↔ `1fr`, the child with `min-height: 0; overflow: hidden`, and `inert: !s.open` |
| an item leaves, then it is removed | A class with `animation: out var(--ric-duration) var(--ric-easing) forwards`, `await settled(el)` (below), then remove the item from the data |
| rows are reordered, added, removed | A view transition around the change (below). Rows with a `key` and `view-transition-name: match-element` |
| hundreds of rows are reordered | Measure every row (`getBoundingClientRect`), change the state, `app.renderNow()`, measure again, then `el.animate([{ translate: … }, {}], …)` from the old place |
| the view changes | `key: s.view` on the container, `@keyframes` for the entrance |
| a value changes (a bar, a number) | The value in `style` (`` style: { scale: `${done / total} 1` } ``) and a `transition` on that property. A number that counts: `@property --n { syntax: '<integer>'; inherits: false; initial-value: 0; }`, `transition: --n …`, `counter-reset: n var(--n)` with `content: counter(n)`, the real value in `aria-label` |
| flash when a value changes | The value as the `key` of an element with `@keyframes` |
| point at one event (a wrong code) | `el.animate(…)` on the spot. The state does not change. Say it in words too |
| loading | `uiProgress()` without `value`. Bars in place of the content with `@keyframes … infinite`. `aria-busy` on the region |
| follow the pointer | Assign the position to the state in `onpointermove`, with `transition: none` while dragging (`class: { chip: true, dragging: s.dragging }`). Arrow keys do the same |
| a simulation, a game | A `requestAnimationFrame` loop that assigns to the state. Add the elapsed time instead of counting frames, so that pausing and slow frames do no harm. Keep the frame id outside the state and cancel it when you stop. For hundreds of moving things use a `canvas` island |

Each use, as a small app with its code: [sample 18](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/18-animation.html).

**Going on after the motion** (the next turn of a board game, removing a row that has left): do not repeat the CSS durations in a timer. Draw, then wait for the animations that the browser is running:

```js
const settled = (element, limit = 2000) => {
  app.renderNow(); // the new classes are in the page now, so the transitions have started
  const ended = Promise.allSettled(element.getAnimations({ subtree: true }).map((a) => a.finished));
  return Promise.race([ended, new Promise((go) => setTimeout(go, limit))]); // never wait without a limit, see below
};
const play = async (board) => {
  app.board = board; // the squares stay; only their classes change
  app.busy = true; // ignore input meanwhile
  await settled(app.refs.get('board'));
  app.busy = false;
};
const remove = async (id) => {
  const el = app.refs.get(`row-${id}`);
  el.inert = true; // no click and no focus while it leaves
  el.style.height = `${el.offsetHeight}px`; // a height in px can move to 0
  el.classList.add('leaving');
  await settled(el);
  app.rows = app.rows.filter((row) => row.id !== id);
};
```

- The limit is needed: while the page is not shown (a tab in the background, a hidden preview pane) the browser runs no animation, and `finished` does not come until the page is shown again. And an animation that repeats (`infinite`) never finishes: keep it out of the element you wait for, or every wait lasts the whole limit.
- With a time of 0 there is nothing to wait for, and `settled` returns at once.

**View transitions.** The browser compares the screen before and after a function and moves the difference, so draw inside the function. Start it from an element of your app where the browser has `element.startViewTransition` (Chrome, Edge): the motion then takes the app's theme, and the rest of the page can still be clicked. Otherwise start it from `document`: the motion is above the whole page, nothing can be clicked meanwhile, and the app's theme does not reach it, so the values after the comma are used. Without view transitions the screen changes without motion. Never write the theme on `<html>` to reach it: the page may hold other apps.

```js
const animated = (change) => {
  const run = () => { change(); app.renderNow(); }; // without renderNow nothing moves, and nothing warns
  const list = app.refs.get('list'); // an element of your app
  const from = list.startViewTransition ? list : document;
  if (from.startViewTransition) from.startViewTransition(run); else run();
};
animated(() => { app.rows = [...app.rows].reverse(); });
```

```css
.row { view-transition-name: match-element; }
::view-transition-group(*) { animation-duration: var(--ric-duration, 0.2s); animation-timing-function: var(--ric-easing, ease); }
```

**With the components.**

- The components move with the same two variables. Set them on an element (`style: { '--ric-duration': '0.5s' }`) to change the time of everything inside it. The hover and press colors of buttons, inputs and tabs change in half of `--ric-duration`. While a button, tab, checkbox, radio, select or menu item is pressed, its content sits 1px lower (no time); its box and the area you can press stay where they are, and disabled ones do not change. On iPhone and iPad, `createApp` adds a passive `touchstart` listener to the mount element so that `:active` applies to a finger, and removes it on `unmount()`.
- Nothing waits for an animation: the state, the page and the focus agree from the render that opens or closes a component. A closed dialog, menu, popover or tooltip stays in the page without its `--open` class, and a closed dialog, menu, popover or collapse box is `inert`. In a test, look for `[role="dialog"]:not([inert])` or `.ric-dialog--open`, not for the element. A page-wide query also finds the controls inside closed components (the ✕ of a closed dialog or of a closing toast); `:not([inert] *)` excludes them: `button:not([inert] *)`. While the closing animation runs, a closed component is still visible, so waiting for a *visible* text or button (the default of Playwright) can find the one that is closing: search inside the open one, `.ric-dialog--open`.
- The content of a dialog, menu, popover, collapse box and accordion item is built the first time it opens and stays in the page while it is closed. Your CSS may animate it: `.line { animation: rise var(--ric-duration) var(--ric-easing) backwards; }` plays each time the dialog opens.
- `@media (prefers-reduced-motion: reduce)` is built in: `ricdom-ui.css` sets `--ric-duration` to `0s` everywhere under it, so the components open and close without moving; the busy `uiProgress()` shows still diagonal stripes and a spinning icon stands still, faded around its circle (nothing blinks). Write nothing for them. Motion you wrote with `var(--ric-duration)` stops too, view transitions with the CSS above included. A time of your own (`animation: pop 450ms`, `infinite`, `el.animate`) is yours to stop: `@media (prefers-reduced-motion: reduce) { .badge { animation: none; } }`, or `if (!matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate(…)`.
- A closing animation that ends in `display: none` needs a browser that animates `display` (Chrome and Edge 117, Safari 17.4; not Firefox, 141 included). In other browsers a dialog, menu, popover or tooltip disappears at once when it closes, and so does your own element hidden with `display … allow-discrete`. The opening animation still plays, and the state, `inert` and the focus are the same. A collapse box, an accordion and a splitter do not use `display` and close with the animation in every browser.
- When a keyed list changes its order, some elements are moved in the DOM. In browsers with `Element.moveBefore` (Chrome and Edge 133, Firefox 144) their CSS animations and transitions continue. In Safari, in older browsers, and for the one element that contains the keyboard focus, the animations restart and the transitions jump to their end. Where that matters, place moving things with `transform` instead of changing their order.

## 11. TypeScript

```ts
import { component, createApp, tags, type App, type AttrsOf, type RicNode } from 'ricdom';
import { bindInput, createDialog, uiButton, type DialogInstance, type UiButtonProps } from 'ricdom/ui';

interface Item { id: string; title: string }
interface State { items: Item[]; draft: string; picked: string | null; confirm: DialogInstance }

// attributes of <section> + your own props
type CardProps = AttrsOf<'section'> & { heading: string };
const card = component<CardProps>(({ heading, ...attrs }, children) => tags.section(attrs, tags.h2(heading), children));

// building on a component
const dangerButton = component<UiButtonProps>((props, children) => uiButton({ ...props, class: 'danger' }, children));

const row = (s: State, item: Item): RicNode => tags.li({ key: item.id, onclick: () => { s.picked = item.id; } }, item.title);

const state: State = {
  items: [],
  draft: '',
  picked: null,
  confirm: createDialog(
    { title: 'Clear the list?', actions: [uiButton({ variant: 'primary', onclick: () => { app.items = []; app.confirm.open = false; } }, 'Clear')] },
    (s: State) => `${s.items.length} items will be removed.`,
  ),
};
const app: App<State> = createApp('#app', state, (s) => card(
  { heading: 'Items' },
  bindInput(s, 'draft', { onkeydown: (ev) => { if (ev.key === 'Enter') s.draft = ''; } }),
  tags.input({ oninput: (ev) => { s.draft = (ev.currentTarget as HTMLInputElement).value; } }),
  tags.ul(s.items.map((item) => row(s, item))),
  dangerButton({ onclick: () => { s.confirm.open = true; } }, 'Clear'),
));
app.items = [{ id: '1', title: 'First' }];
```

- `s` gets its type from the state. Declare the state type if it starts with `null` or empty arrays, as above, or if a value is one of a fixed set of names: `{ palette: 'light' }` alone is a `string`, which `createTheme` does not take; write `interface State { palette: ThemeName }`.
- A handler (`on…`) inside the state may use `app`. A function prop or child reads the state from its argument (`value: (s) => s.tab`), not from `app`: with `value: () => app.tab` TypeScript cannot infer the type of `app` (TS7022). The same holds for `render`: use its `s`.
- A function given to a component as a prop or child gets `s` as `any`. Write `(s: State) => …` to have it checked.
- Types of the core: `RicNode` (anything that can be drawn), `RicElementNode` (one element object), `App`, `RenderFn`, `CreateAppOptions`, `AttrsOf<'tag'>`, `KnownTag`, `ClassValue`, `StyleValue`, `ComponentFn<P, C, R>`, `TagFn`, `Tags`, `Part`, `Host`. Each component exports its props: `UiButtonProps`, `DialogProps`, `DialogInstance`, …
- Found by the type checker: unknown attributes and props (`uiButton({ varient: … })`), attributes of the wrong tag, wrong option values, `children` inside props, children for components that take none, a missing required prop, `true` for `aria-*`.
- Event types come from the DOM: `onclick` gets a mouse event, `onkeydown` a `KeyboardEvent`. `ev.target` and `ev.currentTarget` are `EventTarget | null` and need a cast, as in the DOM.
- SVG attributes are typed per element for names; values are `string | number`, so a wrong value (`fill: 'bleu'`) is not found. All presentation attributes are allowed on every SVG element. For tags that exist in HTML and SVG (`a`, `title`, `style`, `script`) the HTML types are used.
- Not found by the type checker: an assignment that does not draw (§4), a missing `key`, `items.map(li)`, a `create…` component that is not on the first level of the state.

## 12. Complete examples

Each one is a whole file. Save it as `.html` and open it.

### Counter (core only)

```html
{{include examples/counter.html}}
```

### To-do list: list, keys, filter, localStorage

```html
{{include examples/todo.html}}
```

### Form: validation, all controls, dialog, toast, async

```html
{{include examples/form.html}}
```

### Themes and responsive layout

```html
{{include examples/themes.html}}
```

### Animation: transition, and a frame loop that can be paused

```html
{{include examples/animation.html}}
```

### JSON editor: nested data, recursion

```html
{{include examples/json-editor.html}}
```

### SVG editor: drawing, dragging, undo, tweak panel

```html
{{include examples/svg-editor.html}}
```

Larger samples of this version, with comments: [JSON editor](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/14-json-editor.html), [AI chat](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/15-ai-chat.html), [SVG editor](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/16-svg-editor.html), [board game](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/17-board-game.html), [animation, one small app per use](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/18-animation.html).

## 13. Common mistakes, and checking the result

```js wrong
// WRONG                                             // RIGHT
s.items = [...s.items, x];                           s.items.push(x);                   // draws too, but the copy is not needed
s.items[0].done = true;                              s.items[0] = { ...s.items[0], done: true };   // two levels in
s.grid[r][c] = 1;                                    s.board[r * COLS + c] = 1;         // rows are two levels in: use one flat array
ul(items.map(li))                                    ul(items.map((x) => li(x)))        // map also passes the index and the array
uiButton({ children: ['OK'] })                       uiButton('OK')
uiButton('OK', { onclick })                          uiButton({ onclick }, 'OK')        // props come first
button({ onClick: f, className: 'x' }, 'OK')         button({ onclick: f, class: 'x' }, 'OK')
button({ onclick: save() }, 'OK')                    button({ onclick: () => save() }, 'OK')
render: (s) => createUiTabs({ items })()               { tabs: createUiTabs({ items }) } in the state, s.tabs() in render   // make it once
{ ui: { dlg: createDialog() } }                      { dlg: createDialog() }            // first level of the state only
dlg.open()   dlg.close()   dlg.isOpen()              s.dlg.open = true   s.dlg.open = false   s.dlg.open
s.dlg.props.open                                     s.dlg.open
applyTheme(document.body, { theme: 'dark' })         { theme: createTheme({ palette: 'dark' }) } in the state
createDialog({ title: 'Edit ' + state.name })        createDialog({ title: (s) => 'Edit ' + s.name })   // a value is fixed when made
s.tabs({ value: s.tab })  at every draw              createUiTabs({ items, value: (s) => s.tab, onValueChange: (next) => { app.tab = next; } })
createMenu({ open: (s) => s.menuOpen })             createMenu({ onOpenChange: (next) => { app.menuOpen = next; } })   // a menu holds `open` itself
uiButton({ disabled: (s) => s.busy })                uiButton({ disabled: s.busy })     // functions as values: create… components only
toast.show('Failed', { type: 'error' })              s.toast.show('Failed', { variant: 'error' })
label({ htmlFor: 'a' }, 'A')                         label({ for: 'a' }, 'A')
const [n, setN] = useState(0)                        createApp('#app', { n: 0 }, render)
uiInput({ value: s.name })                           bindInput(s, 'name')               // a value needs a handler
bindInput(s.items[0], 'title')                       uiInput({ value, oninput })        // too deep to be tracked
uiProgress({ value: 40 })                            uiProgress({ value: 0.4 })
bindSelect(s, 'size', { options: ['8', '10'] })      bindSelect(s, 'size', { options: [8, 10] })     // when s.size is a number
li({ style: { marginTop: 8 } })                      li({ style: { marginTop: '8px' } })
s.sorted = [...s.items].sort()  in render            const sorted = [...s.items].sort()  in render   // an assignment draws again, without end
createApp('#app', { refs: [] }, render)              another name: render, renderNow, nextRender, unmount, refs are reserved
document.querySelector('#n').textContent = s.n       output(s.n)                        // let render do it
el.innerHTML = '<b>' + name + '</b>'                 strong(name)
state.count++  (the object given to createApp)       app.count++
```

Also wrong:

- A helper that `render` uses is declared with `const` **after** `createApp(...)`. The first draw runs inside `createApp`, so this is a `ReferenceError`. Declare first, start the app last. (Functions that only handlers use may come later.)
- Names of the old RicDOM v1, which is a different library: `create_RicDOM`, `create_ui_page`, `ui_button`, `ctx`, or any name with `_`. Also names that never existed: a data table, card, modal, switch, date picker, `alert`, `confirm`, `h`, `mount`.
- Copying the library into the page, or a CDN URL without the exact version.
- Writing CSS for buttons, inputs and dialogs that `ricdom/ui` already styles; fixed colors that do not follow the theme.

### Check the result in a browser

Do not report that an app works because the code looks right. Open it, and check in this order:

1. **Loaded**: no failed request in the network panel; `ricdom.version` and `ricdomUI.version` both give `{{version}}`.
2. **Started**: `document.querySelector('#app').children.length > 0`, and no error or warning in the console. The files without `.min` (§2) print the `ricdom: ` warnings (a prop that does not exist, two siblings with the same key); the `.min` files do not. Switch to the `.min` files to publish, when the console shows no `ricdom: ` message.
3. **State → screen, events**: click and type, and look at the text that should change.
4. **Focus**: type several letters into each field. If the focus is lost after one letter, the field is built again: give it a stable `key`.
5. **Theme**: after switching, the app's element (`#app`) has `data-ricdom-theme` with the new name, and all text is readable. The theme is applied at the next draw, like every change: wait for the attribute to change, or call `app.renderNow()` first.
6. **Width**: at 360px, `document.documentElement.scrollWidth <= innerWidth`.

With Playwright:

```js
import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
await page.goto(new URL('./app.html', import.meta.url).href);

await page.getByRole('button', { name: '+' }).click();
await page.getByText('1', { exact: true }).waitFor(); // a draw happens in the next frame, so wait for the result
await page.setViewportSize({ width: 360, height: 700 });
if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push('wider than the screen');
await page.screenshot({ path: 'app.png' });
console.log(problems.length ? problems : 'OK');
await browser.close();
```

### Messages and causes

| What you see | Cause |
|---|---|
| `ricdom is not defined`, `ricdomUI is not defined` | a script did not load, or your script runs before it. Check the URL, the version and the order |
| `target "…" was not found` | no element matches the selector: the `id` is missing |
| `two siblings have the same key` | two siblings have the same `key` |
| `a child of <div> is …, and is not shown`, `what render returned is …, and is not shown` | the value is not a node. The message says what arrived and the fix: props that are not the first argument, an object of data (pass one of its values), a node written with `type` instead of `tag`, a function or a component that is not called, a Promise, `true` |
| `render returned undefined, and nothing is shown` | `render` has a body in braces and no `return` |
| `.map(li) also passes the index and the array…` | write `.map((x) => li(x))` |
| `"…" received a function and has no effect` | a function was given to something that is not an event, for example `click:` instead of `onclick:`. A misspelled `onclik:` gives no message |
| `… has no prop "…"` | a prop that the component does not have; the message lists the right ones |
| `"variant" of uiButton must be 'default', …, not "…"` (also `placement`, `direction`, …) | a value that the prop does not have; the message lists the right ones |
| `…component is not registered with an app` | a `create…` component is not on the first level of the state, or was made inside `render` |
| `render calls a …() component that has no place on the page` | `render` calls a `create…` component (dialog, menu, popover, toast, theme). Remove the call: give props and content when you make it; open a dialog with `s.x.open = true`, a menu or popover with `s.x.openAt(button)` |
| `…() opens at a place: use s.key.openAt(…)` | `open = true` was given to a menu or popover. Open it with `s.x.openAt(e.currentTarget)` |
| `one …() component is in two apps` | make one component per app |
| `…component was called with props or children …. Nothing changes.` | calling draws, assigning changes: `s.dlg({ open: true })` in a handler, or a dialog, menu, popover, toast or theme called in `render`, does nothing. Assign: `s.dlg.open = true`, `Object.assign(s.dlg, { title, open: true })`, `s.dlg.children = […]` |
| `ricdom is … and ricdom/ui is …. Load the same version of both files.` | the two `<script>` URLs have different versions. Write the same `ricdom@{{version}}` in both, and in the stylesheet URL |
| `open of …() must be true or false, not a function` | a function was given as `open` of a menu or popover |
| components without styles | `ricdom-ui.css` is missing. Without colors only: there is no `createTheme` in the state |
| `uiMdPre and uiCodePre highlight the syntax when window.hljs…` | only a notice: highlight.js is not loaded, code is shown without colors |
| `DataCloneError`, `An object could not be cloned` | a value read through `s` was passed to `structuredClone`, `postMessage` or Electron IPC (§4) |
| the screen does not change, no message | an assignment to a deep place, `s.items[0].done = true`: no build reports it. Assign a new object (§4). Or the `.min` files are loaded, which do not warn: load the files without `.min` |
| a field does not clear after Enter | it has focus (§5): set the element's `value` too |
| `Cannot access '…' before initialization` | a `const` below `createApp` |
