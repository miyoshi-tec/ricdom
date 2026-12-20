<!--
llms.txt の原稿。書き出すのは scripts/build-llms.mjs (npm run build:llms)。直下の llms.txt は手で直さない。
書式は https://llmstxt.org/ の v2.1。三好製作所のサイトに写しても切れないように、リンクは全部、絶対 URL で書く。
-->
# ricdom

> ricdom is a small JavaScript UI library for web pages and Electron apps. You build the UI with plain functions, `f(props?, ...children)`, and change it by assigning to state. No build step: one HTML file with two `<script>` tags is a complete app. `ricdom/ui` adds accessible components and themes. MIT license, no dependencies, TypeScript types included. Current version: {{version}} (alpha).

**To write an app, read [llms-full.txt](https://miyoshi-tec.github.io/ricdom/llms-full.txt).** That one file has every function, every component with all its props, complete examples, common mistakes and how to test. This page is the short version, enough for an ordinary app: the rules, the names of all components, and two complete apps.

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="{{cdn}}/ricdom-ui.css">
<style>body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; }</style>
<div id="app"></div>
<script src="{{cdn}}/ricdom.iife.js"></script>
<script src="{{cdn}}/ricdom-ui.iife.js"></script>
<script>
  const { createApp, tags } = ricdom;
  const { bindInput, createTheme, createToast, uiButton, uiPanel, uiRow } = ricdomUI;
  const { li, ul } = tags;
  createApp('#app', { text: '', items: [], toast: createToast(), theme: createTheme({ palette: 'light' }) }, (s) => uiPanel(
    uiRow(
      bindInput(s, 'text', { 'aria-label': 'New item' }),
      uiButton({ variant: 'primary', onclick: () => {
        s.items = [...s.items, { id: Date.now(), text: s.text }];
        s.text = '';
        s.toast.show('Added');
      } }, 'Add'),
    ),
    ul(s.items.map((it) => li({ key: it.id }, it.text))),
  ));
</script>
```

- Load it from the CDN with the exact version, as above; the globals are `ricdom` and `ricdomUI`. Do not copy the library into the page. `ricdom.iife.js` and `ricdom-ui.iife.js` are the development build: the same behaviour, plus warnings in the console that start with `ricdom: `. Write and test until there is none. To publish, add `.min` to both names (`ricdom.iife.min.js`, `ricdom-ui.iife.min.js`); nothing else changes.
- HTML tags (`tags.div`, `tags.button`, any tag), components (`uiButton`) and your own (`const card = component((props, children) => …)`) are all called as `f(props?, ...children)`. The props can be left out. Content is never a `children` prop. A child is a string, a number, a node, an array of children, or `null` / `undefined` / `false`, which show nothing: `s.busy && 'Saving…'`.
- Attribute and event names are those of HTML, in lowercase: `class`, `for`, `onclick`. A handler gets the DOM event. `true` writes an attribute without a value and `false` removes it (`disabled: s.busy`); `value`, `checked` and `selected` are set as DOM properties; `aria-*` takes a string. `style` is an object, with the units written out: `{ marginTop: '8px' }`.
- An assignment to the state draws again: `s.count += 1`, `s.user.name = 'x'`, `s.items.push(x)`, `s.items[0] = x`. Deeper changes (`s.items[0].done = true`) and changes inside `Map` and `Set` do not: assign a new array or object. Several assignments make one draw, in the next frame, and only what differs is changed in the page. `createApp` returns the same state, for code outside `render`: `const app = createApp(…); app.count += 1;`.
- Items of a list need a stable `key`.
- The name says how to use a component. `ui…` is a function called in `render`. `create…` and `createUi…` keep settings and state of their own: put each one on the first level of the state, `{ dlg: createDialog({ title: 'Settings' }, 'Body') }`. `render` calls a `createUi…` one where it shows (`s.tabs()`) and never calls a `create…` one, which has no place on the page. Their props are read and written like an object's, in `render` and in handlers: `s.dlg.open = true`, `s.tabs.value`.
- A value given to a component is fixed: it does not follow the state. A function `(s) => …` is called at every draw; every prop except the `on…` handlers, and every child, can be one. So content that shows state is a function: `createDialog({ title: 'Edit' }, (s) => bindInput(s, 'name'))`.
- `ui…`: {{names ui}}. Each also takes the attributes and events of its HTML element (`id`, `class`, `aria-label`, `onclick`). The `variant` of `uiButton` is `{{union UiButtonVariant}}`. `uiRow` is horizontal and does not wrap, `uiCol` is vertical.
- `bind…(s, 'key', props?)`: {{names bind}}. Each shows `s[key]` and assigns to it at every change by the user (a text field: at every keystroke); the props go to the control (`type`, `placeholder`, `id`, `onchange`). `bindSelect` and `bindRadiobutton` take `options: ['a', { value: 'b', label: 'B' }]`; a checkbox gets its label after the props: `bindCheckbox(s, 'done', props?, 'Done')`. The first argument is the state, an object directly in it (`s.form`) or a component (`s.theme`). Without binding, the same controls are `uiInput({ value, oninput })` and so on.
- `create…`: {{names create}}. `createDialog({ title, actions }, ...content)` is modal: the focus moves into it and back, and Escape and its ✕ button close it; `s.dlg.open = true` opens it, `false` closes it. `createMenu(...items)`: an item is `uiButton({ variant: 'ghost', onclick }, 'Label')`; `s.menu.openAt(e.currentTarget)` opens it under that button, the arrow keys move in it, and choosing an item closes it. `createPopover(...content)` is opened with `openAt` too; it takes any content and stays open until a click outside or Escape. `s.toast.show('Saved', { variant: 'success' })` shows a message, which screen readers announce.
- `createUi…`: {{names createUi}}. `createUiTabs({ items: [{ key: 'a', label: 'A' }] })`: `s.tabs()` draws the row of tabs, and `s.tabs.value` is the key of the current one. When the user changes a component, it changes its own prop, and calls `onOpenChange` or `onValueChange` if you gave one.
- The theme is such a component: `theme: createTheme({ palette: 'light' })` in the state themes the element that the app is mounted on (`#app`), with its dialogs, menus and toasts; `s.theme.palette = 'dark'` changes it. `palette` is `{{union ThemeName}}` (`'auto'` follows the system's light or dark), and `ricdomUI.palettes` is the list of these names, for a selection; `style` is written on that element: `style: { '--ric-color-accent': '#be185d' }`. The components take the font size of the page; for smaller controls write `style: { fontSize: '.85em', '--ric-space': '.25em' }` on a row or on the theme. Your own CSS follows the theme with `var(--ric-color-fg)`, `var(--ric-color-bg)`, `var(--ric-color-border)` and `var(--ric-color-accent)`.
- Tables, charts, boards and drawings have no component: write them with `tags` and your own CSS.
- ricdom is not React, Vue or VanJS, and RicDOM v1 (names with `_`) is a different library.

The second app uses the components that live in the state: tabs, a dialog with a form, one menu for all rows, and the theme.

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Members</title>
<link rel="stylesheet" href="{{cdn}}/ricdom-ui.css">
<style>body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; }</style>
<div id="app"></div>
<script src="{{cdn}}/ricdom.iife.js"></script>
<script src="{{cdn}}/ricdom-ui.iife.js"></script>
<script>
  const { createApp, tags } = ricdom;
  const { bindCheckbox, bindInput, bindSelect, createDialog, createMenu, createTheme, createUiTabs, palettes, uiButton, uiCol, uiPanel, uiRow, uiText } = ricdomUI;
  const { li, ul } = tags;
  const save = (s) => {
    s.members = s.members.map((m) => (m.id === s.draft.id ? s.draft : m)); // a new array
    s.edit.open = false;
  };
  createApp('#app', {
    members: [{ id: 1, name: 'Aoi', role: 'admin', active: true }, { id: 2, name: 'Ren', role: 'member', active: false }],
    draft: null, // a copy of the row that the menu and the dialog work on
    theme: createTheme({ palette: 'light' }),
    tabs: createUiTabs({ items: [{ key: 'all', label: 'All' }, { key: 'active', label: 'Active' }] }),
    edit: createDialog(
      { title: 'Edit member', actions: (s) => [uiButton({ variant: 'primary', onclick: () => save(s) }, 'Save')] },
      (s) => s.draft && uiCol( // a function, because it shows state
        bindInput(s.draft, 'name', { 'aria-label': 'Name' }),
        bindSelect(s.draft, 'role', { 'aria-label': 'Role', options: ['admin', 'member'] }),
        bindCheckbox(s.draft, 'active', 'Active'),
      ),
    ),
    menu: createMenu(
      (s) => uiButton({ variant: 'ghost', onclick: () => { s.edit.open = true; } }, 'Edit…'),
      (s) => uiButton({ variant: 'ghost', onclick: () => { s.members = s.members.filter((m) => m.id !== s.draft.id); } }, 'Delete'),
    ),
  }, (s) => uiPanel(
    uiRow(s.tabs(), bindSelect(s.theme, 'palette', { 'aria-label': 'Theme', options: palettes })),
    ul(s.members.filter((m) => s.tabs.value === 'all' || m.active).map((m) => li({ key: m.id }, uiRow(
      m.name,
      uiText({ variant: 'muted' }, m.role),
      !m.active && uiText({ variant: 'muted' }, '(inactive)'),
      uiButton({ variant: 'ghost', 'aria-label': `Actions for ${m.name}`, onclick: (e) => { s.draft = { ...m }; s.menu.openAt(e.currentTarget); } }, '⋯'),
    )))),
  ));
</script>
```

## Documentation

- [llms-full.txt](https://miyoshi-tec.github.io/ricdom/llms-full.txt): everything needed to write an app with the latest version, in one file
- [llms-full.txt of exactly this version](https://cdn.jsdelivr.net/npm/ricdom@{{version}}/llms-full.txt): the same text, fixed to {{version}}. It is also in the npm package
- [Guide](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/docs/GUIDE.md): longer explanations by task, Electron, moving from RicDOM v1
- [Specification](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/docs/SPEC.md): exact behavior of the core and of every component. Long; search it for one name
- [Tutorial](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/docs/TUTORIAL.md): an introduction for people
- [Changelog](https://miyoshi-tec.github.io/ricdom/CHANGELOG.md): what changed in each version

## Examples

- [JSON editor](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/14-json-editor.html): tree and text views of the same data
- [AI chat](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/15-ai-chat.html): streamed answers, Markdown, a pane that follows
- [SVG editor](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/16-svg-editor.html): drawing, dragging, resizing, undo
- [Board game](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/17-board-game.html): CSS transitions, and waiting until they have ended
- [Animation](https://raw.githubusercontent.com/miyoshi-tec/ricdom/v{{version}}/examples/18-animation.html): twelve small apps, one per use (appear, hide, leave, reorder, view transitions, with the components)
- [All samples](https://miyoshi-tec.github.io/ricdom/examples/index.html): 18 pages that run in the browser, always with the latest version

## Project

- [Source code](https://github.com/miyoshi-tec/ricdom): repository and issues
- [npm package](https://www.npmjs.com/package/ricdom): published under the `alpha` tag
