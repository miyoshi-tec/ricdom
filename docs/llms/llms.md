<!--
llms.txt の原稿。書き出すのは scripts/build-llms.mjs (npm run build:llms)。直下の llms.txt は手で直さない。
書式は https://llmstxt.org/ の v2.1。三好製作所のサイトに写しても切れないように、リンクは全部、絶対 URL で書く。
-->
# ricdom

> ricdom is a small JavaScript UI library for web pages and Electron apps. You build the UI with plain functions, `f(props?, ...children)`, and change it by assigning to state. No build step: one HTML file with two `<script>` tags is a complete app. `ricdom/ui` adds accessible components and themes. MIT license, no dependencies, TypeScript types included. Current version: {{version}} (alpha).

**To write an app, read [llms-full.txt](https://miyoshi-tec.github.io/ricdom/llms-full.txt).** That one file has every function, every component with its props, complete examples, common mistakes and how to test. Nothing else is needed. What follows is only the shortest summary.

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="{{cdn}}/ricdom-ui.css">
<style>body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; }</style>
<div id="app"></div>
<script src="{{cdn}}/ricdom.iife.min.js"></script>
<script src="{{cdn}}/ricdom-ui.iife.min.js"></script>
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

- Load it from the CDN with the exact version, as above. Do not copy the library into the page.
- HTML tags (`tags.div`), components (`uiButton`) and your own (`component(render)`) are all called as `f(props?, ...children)`. The props can be left out. Content is never a `children` prop.
- Attribute and event names are those of HTML: `class`, `for`, `onclick`. `style` is an object.
- An assignment to the state draws again: `s.count += 1`, `s.user.name = 'x'`, `s.items.push(x)`, `s.items[0] = x`. Deeper changes (`s.items[0].done = true`) and changes inside `Map` and `Set` do not: assign a new array or object.
- The name says how to use a component. `ui…` is a function called in `render`. `create…` (dialog, menu, popover, toast, theme) and `createUi…` (tabs, splitter, tooltip, …) keep settings and state of their own: put each one on the first level of the state, `{ dlg: createDialog({ title: 'Settings' }, 'Body') }`. `render` calls a `createUi…` one where it shows (`s.tabs()`) and never calls a `create…` one: it has no place on the page. A button of yours opens a dialog with `s.dlg.open = true`, and a menu or a popover with `s.menu.openAt(button)`. Props are read and written like an object's, anywhere else: `s.dlg.open = true`, `s.dlg.open`. A function `(s) => …` given as a prop or child is called at every draw.
- The theme is such a component: `theme: createTheme({ palette: 'light' })` in the state themes the app and its dialogs; `s.theme.palette = 'dark'` changes it.
- Items of a list need a stable `key`.
- ricdom is not React, Vue or VanJS, and RicDOM v1 (names with `_`) is a different library.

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
- [All samples](https://miyoshi-tec.github.io/ricdom/examples/index.html): 17 pages that run in the browser, always with the latest version

## Project

- [Source code](https://github.com/miyoshi-tec/ricdom): repository and issues
- [npm package](https://www.npmjs.com/package/ricdom): published under the `alpha` tag
