# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [2.0.0-alpha.61] — the title and the ✕ of a dialog stay in sight; inline code between several backticks

### Who needs to change code

Nobody. If your CSS sets `grid-template-columns` on `.ric-dialog` against the second problem below,
remove it: with it, a button in `actions` that is wider than the dialog loses the beginning of its label.

### Fixed

- **In a window 320px high or lower (a phone held sideways), a long dialog with buttons in `actions`
  and nothing to focus in its content opened scrolled to the end**, with the title out of sight. It
  opens at its title now: the focus goes to the dialog itself, which is what scrolls there, and the
  arrow keys, `PageDown` and `Tab` work from it. Higher windows got this in `2.0.0-alpha.60`.
- **In such a low window, a line of the content that does not wrap made the row of the title and the
  row of `actions` as wide as itself**: the dialog scrolled sideways, with the ✕ or the beginning of the
  title out of sight. They keep the width of the dialog now, as in higher windows.
- **A long word in the title, such as a file name, did the same**, in a window of any height. The title
  wraps in the middle of the word now. (A button in `actions` that is wider than the dialog still makes
  it scroll sideways, as before.)
- **A dialog scrolled sideways and then closed opened again at that place.** Each opening shows it from
  its beginning now.
- **`uiMdPre`: inline code between two or more `` ` ``** (``` ``a`b`` ```, or ```` ```x``` ```` in a
  sentence, as AI replies often have it) showed part of the `` ` `` as text. As in CommonMark, it ends
  now with as many `` ` `` as it began with, and one space at each end is dropped when both ends have
  one. `createUiMdEditor` colors it by the same rule. Of the code between single `` ` ``, two things
  change: those spaces, and `` `` ``, which does not end it anymore. It is part of the code now or, when
  no single `` ` `` follows, all of it is text.

### Size

Gzip, bytes: `ricdom-ui.iife.min.js` 24,548 → 24,631, `ricdom-ui.css` 6,036 → 6,044,
`ricdom-md-editor.iife.min.js` 5,728 → 5,742. `ricdom.iife.min.js` is the same but for the version number
in it.

## [2.0.0-alpha.60] — numbers stay numbers in a choice; long dialogs keep their title and buttons

### Who needs to change code

Most apps: nothing. Check these if they apply:

- **A `radiobutton` row of `createUiTweakPanel` with the options `'true'` and `'false'`.** They were
  turned into booleans; now the option is stored as you wrote it, here a string. Write the booleans:
  `options: [{ value: true, label: 'On' }, { value: false, label: 'Off' }]`.
- **CSS or tests that scroll `.ric-dialog`.** When a dialog is too tall, `.ric-dialog__body` scrolls.
- **A list of your own with `position: absolute` inside a dialog** (a completion list, for example) is
  cut at the edge of the content now. Use `createPopover`, or give `.ric-dialog__body`
  `overflow: visible` in a dialog that is never tall.
- **CSS that sets the `padding` of `.ric-dialog`.** The space is on its three parts now
  (`.ric-dialog > *`); a padding of the dialog itself is added to it.
- **TypeScript**: `options` of a row of `createUiTweakPanel` is a `readonly` array (build the list before
  you pass it), and a generic function that takes any key of `T` for `bindSelect` needs the key's type
  written out.
- **New warnings in development** (see below). Each of them names something that had no effect before.

### Changed

- **A choice puts the value of the option into the state as it is.** `bindSelect`, `bindRadiobutton`
  and the `select` and `radiobutton` rows of `createUiTweakPanel` take numbers and booleans too:
  `bindSelect(s, 'size', { options: [8, 10, 12] })` keeps `s.size` a number. Until now the state got a
  string (`s.size + 1` was `'101'`), and `options: [8, 10]` showed "undefined". TypeScript asks for
  options of the type of the key. `ev.target.value` in `uiSelect` and `uiRadiobutton` is the DOM's, a
  string as before.
- **A dialog that is too tall for the window keeps its title, its ✕ and its buttons in view**; only
  the content scrolls (in a window lower than 320px, all of it). It opened scrolled to the end, with
  the title out of sight, when the focus went to a button of `actions`. When the content scrolls and
  has nothing to focus, the focus goes to the content, so that the keyboard scrolls it.
- **In `style`, `undefined`, `null` and `false` are the same as not written**, as in `class` and
  the attributes: `style: { color: s.error && 'red' }`. The old value stayed. The same in the `style` of
  `createTheme` and `applyTheme`.

### Added: warnings of the development build

Each is printed once and says what to write. The files for publishing (`.min`) do not contain them.

- `className` and `htmlFor` (write `class`, `for`), and `onClick` (write `onclick`).
- A number in `style` where CSS needs a unit: `marginTop: 8`.
- `render` that assigns to the state in every drawing, which draws again without end.
- A key of the state with a reserved name (`refs`, `render`, …): it cannot be read.
- `bindInput(s, 'nmae')` when the object has `name`; the same for the other `bind…` functions.
- `uiProgress({ value: 40 })`: the value goes from 0 to 1.
- An option and a state value of different types: `'8'` and `8`.

### Fixed

- Checkboxes and radio buttons inside `<fieldset disabled>` are dimmed and do not react to the
  pointer, like the other controls. A disabled checkbox or radio button shows the same cursor
  (`not-allowed`) as they do.
- `await app.nextRender()` ends when `createApp` could not start (for example, a wrong target).
- Assigning to the props of a component while the app waits for its target no longer logs "not
  registered … Nothing is drawn": the value is in the first draw. For a component that is really not in
  the state, the message comes when the page has loaded.
- **An app built for production from the npm package printed the development warnings in its users'
  browsers** (the bundler had set `NODE_ENV` to `production`, but ricdom looked for `process` first).
- `undefined` for `value`, `innerHTML`, `textContent` or `innerText` leaves the field or the element
  empty. The word "undefined" was shown.
- `<text>` in an `<svg>` is drawn when it takes the place of a plain string.

Found by reading the whole source again before the final version. In most of them the first drawing was
right and a later one was not:

- **The content of an element disappeared, or the old one stayed**, when the element changed between
  `innerHTML` (or `textContent`) and children. `uiMdPre` and `uiCodePre` showed an empty code block when
  highlight.js was loaded after the first drawing.
- **An object or array of the state that is given to an element as it is** (`style: s.box`,
  `class: s.classes`, `{ tag: 'ul', children: s.rows }`) is drawn again when its content changes.
- A child that cannot be shown (`true`, a `Date`) no longer stops the updates of the siblings after it.
  A `Date` or a `Promise` as the first argument is reported; it was ignored silently.
- `style`: changing from `backgroundColor` to `background` (or any single property to its shorthand)
  kept neither value.
- `input({ type: 'range', value: 500, max: 1000 })` showed 100, because `value` was written before `max`.
- An element that stops being an island shows its children; what other code put there is removed.
- `undefined` for the `value` of `<progress>` and `<meter>` shows the state without a value. It stopped
  the drawing with an exception.
- The core no longer assigns to `innerHTML` by itself, which a page with Trusted Types refuses (code colored
  by highlight.js still does).
- An app that could not start does not throw when its values are used in a calculation or a text.
- **The buttons that the components draw do not submit a form around them**: the headers of the
  accordion, tabs, the button of the splitter, and the ✕ of dialogs and toasts.
- **`Escape` that closes the list of a `uiSelect` no longer closes the dialog or popover around it.**
- **The focus and `Tab` in a dialog** skip fields that cannot be used (in `<fieldset disabled>` or
  `inert`) and stop at `summary`, `iframe` and `contenteditable`.
- A tooltip hides when the element that showed it is removed. In a list whose rows use the same
  tooltip, it stays with its row when rows above are added or removed.
- Dragging the divider of a splitter goes on over an `<iframe>`, and ends when the button is released.
- Tabs drawn in two places: the arrow keys keep the focus in the row of tabs where it was.
- `uiMdPre` and the md editor: `` ```code``` `` in one line no longer turns the rest of the document
  into code, and a block that begins with four `` ` `` ends with four.
- `openAt` of a menu or popover that is not in the state is reported, like every other use.
- High contrast mode: the bar of `uiProgress`, the divider of a splitter and the selected `pill` tab
  can be seen.

### The files of the package

- **Three files for production builds**: `dist/index.prod.js`, `dist/ui.prod.js` and
  `dist/md-editor.prod.js`, without the code of the warnings. Vite takes them by itself when it builds
  for production (the `production` condition of `exports`); your imports stay as they are. A bundler
  that does not read the condition takes the same files as before.
- **The globals of the `<script>` files are frozen objects.** As before, a name in `ricdom`,
  `ricdomUI` or `ricdomMdEditor` cannot be assigned or deleted; now none can be added either, the same
  as with `import * as ricdom`. Keep your own functions in an object of your own. Replacing the whole
  global (a fake in a test) works as before.
- `ricdom-ui.css`, and the same text in `injectStyles`, is one line without spaces. The rules and
  their order are the same; the developer tools of the browser show it formatted.

### Documentation

- `llms.txt` explains `ref`, texts in several languages, and that `render` must not assign.
- The home page lists all components in plain HTML, for tools that do not run JavaScript.
- Every statement of SPEC, GUIDE and `llms-full.txt` was compared with the running code, and all
  documents, the tutorial and the samples with each other. About 80 places were wrong, incomplete or
  out of date. Among them: `aria-expanded` in the example of a menu for each row was always `false`;
  `var(--ric-…)` does work in `fill` and `stroke` of an SVG; `oninput` of a `uiTextarea` does not disturb
  Japanese input, so the advice to use `onchange` instead is gone; a component is changed by assigning
  to its props, not by calling it (a comment in sample 15).

### Size

Gzip, bytes: `ricdom.iife.min.js` 5,718 → 5,423, `ricdom-ui.iife.min.js` 25,144 → 24,548,
`ricdom-ui.css` 6,187 → 6,036, `ricdom-md-editor.iife.min.js` 5,800 → 5,728. An app that uses
`createApp`, `uiButton`, `uiInput` and `createDialog`, built with Vite: 11,468 → 8,992.

## [2.0.0-alpha.59] — an app made in `<head>` behaves like any other; small fixes

### Who needs to change code

Most apps: nothing. Check these if they apply:

- **`transformText` of `uiMdPre` that returns neither a string nor an array** (`undefined` for "no
  change", or one element). It now logs `console.error` for each text. Return the text itself, or put
  the element in an array.
- **CSS or tests that read `data-ricdom-visible` or `data-ricdom-tooltip-site`.** The attributes are
  still there, but they are internal (SPEC §11). Use the `--open` classes.

### Fixed

- **An app whose target does not exist yet** (a `<script>` in `<head>`; `createApp` waits for
  `DOMContentLoaded`) behaves like a drawn one while it waits. Until now a function assigned to
  `app.render` was lost, `unmount()` did nothing and the app was drawn later, and
  `await app.nextRender()` never ended. None of these was reported. Assigning to a reserved name
  (`app.refs = …`) is now reported there too.
- **A popover is never narrower than the element it opens from.** It was when that element was wider
  than `10em` but at most 160px, for example a 150px button with 14px text. With text above 16px it
  could also become narrower than its own minimum width of `10em`.
- A disabled `uiRange`, and the alpha slider of `uiColor`, are dimmed like every other disabled
  control. The number next to the slider is not dimmed.
- `transformText` of `uiMdPre`: a wrong return value is reported (see above); it was ignored silently.

### Documentation

- SPEC and GUIDE say how things work now; what changed in which alpha is in this file only. About 40
  statements in the SPEC that no longer matched the code are corrected.
- SPEC §14: the command `ricdom-icon` is part of what stays compatible from `2.0.0` on.
- The home page and `llms.txt` say that assigning to the object you passed to `createApp` draws
  nothing: use what `createApp` returns.
- The bundle sizes on the home page, in the tutorial and in `llms-full.txt` were out of date.

### Size

Gzip, bytes: `ricdom.iife.min.js` 5,763 → 5,718, `ricdom-ui.iife.min.js` 25,109 → 25,144,
`ricdom-ui.css` 6,175 → 6,187, `ricdom-md-editor.iife.min.js` 5,800 (unchanged).

## [2.0.0-alpha.58] — `title` on the whole component; your colors stay under the pointer

### Who needs to change code

Most apps: nothing. Check these if they apply:

- **Code that gives `title` to `uiCheckbox`, `uiRange`, `uiColor`, an option of `uiRadiobutton` or
  `createUiMdEditor`** (and their `bind…`). It is on the outermost element, as up to `2.0.0-alpha.56`
  (for `createUiMdEditor` this is new). Check selectors such as `input[title]`. A slider or color
  field that only `title` named needs `aria-label`; a description for screen readers goes in
  `aria-description`.
- **CSS that gives a component its own `background` or `border-color`.** It now also applies under the
  pointer and while pressed, where the component's own color took over before. If you want a color
  change there, write `.my-button:hover { … }` and `.my-button:active { … }`; one class is enough.
  Selectors made longer to win over the component's hover color can be shortened.

### Changed

- **`title` goes to the outermost element, with `class`, `style` and `key`** (SPEC §10.5). On the
  `<input>`, where `2.0.0-alpha.57` put it, the hint showed on the box or circle only and not on the
  text, and it did not name a checkbox without text.
- **The colors under the pointer and while pressed have the strength of one class**, like the other
  rules of a component. They needed up to four, and a button with a red background and white text
  turned white under the pointer. Controls without colors of your own look as before.
  The text color of a tab that is not selected has this strength too, so a `color` you gave to
  `.ric-tabs__tab` now applies.

### Fixed

- The selected item of an open `uiSelect` keeps its accent background while it is pressed; its text
  could not be read (browsers with `appearance: base-select`).
- Focus returns to the page when several floating components close in one draw. It was lost when an
  item of a menu or popover, opened on something that takes no focus (a right click on text in a
  dialog), also closed the dialog, and when two dialogs opened in quick succession closed together.

### Size

Gzip, bytes: `ricdom.iife.min.js` 5,757 → 5,763, `ricdom-ui.iife.min.js` 25,031 → 25,109,
`ricdom-ui.css` 6,160 → 6,175, `ricdom-md-editor.iife.min.js` 5,790 → 5,800.

## [2.0.0-alpha.57] — calling draws, assigning changes; one name per element; number fields hold numbers

The breaking changes planned before `2.0.0`, in one release. What stays compatible from `2.0.0` on is
written in SPEC §14.

### Who needs to change code

- **Code that changes a component by calling it outside `render`** (`s.dlg({ open: true })`). It logs
  an error and changes nothing. Assign: `s.dlg.open = true`, `Object.assign(s.dlg, { … })`,
  `s.dlg.children = […]`.
- **Code that calls a dialog, menu, popover, toast or theme in `render` with props or children.** The
  same error. Give them to `create…({ … }, …children)`; a function `(s) => …` follows the state.
- **Code that gives a prop or children in `render` once and expects later draws to keep them.** They
  count for that draw at that place only. Give them at every draw, or to `create…`.
- **Code that passes attributes or handlers to `uiCheckbox`, `uiRange`, `uiColor` or `uiRadiobutton`**
  (and their `bind…`). They go to the `<input>` now, no longer to the element around it: check
  selectors such as `#my-id input`, and `onclick` with `stopPropagation()` on a checkbox inside a
  clickable row. `class`, `style` and `key` stay on the outer element.
- **Code that uses `bindInput` with `type: 'number'` or `'range'`.** The state holds a number, and
  `NaN` while the field is empty; until now it was a string. Remove the conversion, and replace
  `s.age === ''` with `Number.isNaN(s.age)`. TypeScript reports a key that does not fit the type, and a
  `type` given as a plain `string` variable.
- **Code that uses `createUiMdEditor`.** `class` and `style` go to the box around the `<textarea>`;
  `wrapperClass` and `wrapperStyle` are gone.
- **CSS and tests that use `[data-ricdom-role="…"]` of a component, or one of the renamed classes.**
  Search for `data-ricdom-role`, `ric-popup`, `ric-dropdown`, `ric-toast__container`,
  `ric-splitter__collapse-btn`, and `ric-tweak` followed by a space, a quote or `__title`. CSS that
  is missed stops applying without a message.

  | Until alpha.56 | Now |
  |---|---|
  | role `button` `input` `textarea` `checkbox` `radiogroup` `select` `range` `color` `separator` `progress` `text` `icon` `col` `row` `grid` `panel` `md-pre` `code-pre` `scroll-pane` `collapse-box` `splitter` `accordion` `tabs` `dialog` `toast` `md-editor` `tweak-panel` `tweak-row` `tweak-folder` | `.ric-` + the same name |
  | role `dialog-…`, `tabs-…`, `accordion-…`, `toast-…`, `splitter-…` (`dialog-title`, `tabs-tab`, …) | `.ric-dialog__…`, `.ric-tabs__…`, … (`.ric-dialog__title`, `.ric-tabs__tab`) |
  | role `md-editor-mirror`; `tweak-title`; `tweak-folder-header` `-summary` `-body` | `.ric-md-editor__mirror`; `.ric-tweak-panel__title`; `.ric-tweak-folder__header` `__summary` `__body` |
  | role **`tooltip`** (the hint); `tooltip-trigger` (around the target) | **`.ric-tooltip__popup`**; `.ric-tooltip` |
  | role `popup`, `popup-item`; classes `ric-popup__body` (`--open`), `ric-popup__item`, `ric-popup__sep` | `.ric-menu` (`--open`), `.ric-menu__item`, `.ric-menu__sep` |
  | role `dropdown`; class `ric-dropdown__body` (open: `ric-popup__body--open`) | `.ric-popover` (`--open`) |
  | role `popup-overlay`; class `ric-popup__overlay` | `.ric-menu__overlay` or `.ric-popover__overlay` |
  | class `ric-toast__container` | `.ric-toast` |
  | class `ric-splitter__collapse-btn` | `.ric-splitter__toggle` |
  | classes `ric-tweak`, `ric-tweak__title` | `.ric-tweak-panel`, `.ric-tweak-panel__title` |

  `[data-ricdom-role="portal"]` and `[data-ricdom-role="styles"]` stay.
- **Code that imports `buildStylesheet`, `createNoopApp` or `inferTweakType`.** They are gone. For the
  stylesheet as text read `ricdom/ui.css`; the other two have no replacement.

### Changed

- **Calling a component draws it; assigning changes it.** The value drawn is the one given in this
  draw, else the one the component holds, else the default. `undefined` counts as not given, `null` is
  a value. Drawing never changes what a component holds, so one component drawn at two places no longer
  carries props from one to the other (SPEC §6).
  - While `value` (`open`, `size`, …) is given in `render`, the app owns it: the user's choice is
    reported by `onXChange` and not stored. An assignment that differs from the drawn value is reported
    too, with the reason `'api'`.
  - `value` of `createUiTabs` is the first item until a tab is chosen, also when the items change.
    `s.tabs.value` is `undefined` while `items` is given only in `render`.
  - A splitter drawn at several places: dragging moves only the side of the divider that was grabbed.
- **Attributes and handlers go to the element the user operates; `class`, `style` and `key` to the
  outermost one**, for every component (table in SPEC §10.5).
- **Every element of a component has one name, its class**: `.ric-` + the name of the function, `__name`
  inside it, `--name` for a kind or a state. The classes that stay compatible are listed in SPEC §11.
- **`bindInput` with `type: 'number'` or `'range'` holds a number**, and TypeScript checks that the key
  fits the type.
- `createUiMdEditor` holds `value` and has `onValueChange`, like the other components.
- **A primary button moves away from the color of its text** under the pointer and while pressed, so the
  text gets easier to read (`light`: 5.2:1, then 7.0:1 and 8.9:1; it was 4.0:1 and 3.4:1). A browser
  without relative colors from `currentColor` keeps the colors of alpha.56.
- **A tweak panel uses half of the `--ric-space` around it**, so a value on the theme reaches its rows. It
  was a fixed `.25em`, which is half of the default: without your own `--ric-space` nothing changes. If you
  wrote `--ric-space` on the panel itself, double it.
- `palettes` is frozen.

### Added

- **A value that a prop does not have is reported** (development build): `variant: 'secondary'` on a
  button, `placement`, `direction`, `follow`, the `type` of a tweak panel row and so on. The message
  lists the right ones. The component draws as before.
- An option of `uiSelect` can carry the attributes of its `<option>` (`disabled`, `title`); they were
  dropped.

### Fixed

- Hovering `createUiMdEditor` no longer hides its text (since alpha.55). A second place of one editor was
  blank.
- highlight.js themes no longer add a second padding inside `uiCodePre` and `uiMdPre` (since alpha.55).
- `uiRadiobutton` is a `role="radiogroup"`, and its `aria-label` names the group.
- `uiColor` with `rgba(…)`: a form submits the whole color, and `onchange` gets the whole color.

### Size

Gzip, bytes: `ricdom.iife.min.js` 5,764 → 5,757, `ricdom-ui.iife.min.js` 25,041 → 25,031,
`ricdom-ui.css` 5,969 → 6,160, `ricdom-md-editor.iife.min.js` 5,953 → 5,790.

## [2.0.0-alpha.56] — number fields, stacked dialogs and radio groups corrected; messages say what to fix

### Who needs to change code

Most apps: nothing. Check these if they apply:

- **CSS or tests that count on the `z-index` of a dialog, menu, popover or tooltip.** It is now
  written in the element's `style` and depends on the order of opening (it was 501, 500 and 401 in
  the CSS). A class rule that changes it needs `!important`.
- **Code that reads the default `name` of `bindRadiobutton`** (`input[name="kind"]`, `FormData`). It
  was the key, `kind`; it is now different for each object and key, such as `kind-1`. Give `name`
  when the page needs a fixed one.
- **Tests that look for `a node has no tag` in the console.** The message is replaced (see "Changed").

### Fixed

- **A number row of `createUiTweakPanel` no longer changes the value when the user only looks at it.**
  Leaving the field, or switching to another window while it had the focus, wrote the number back
  from the text of the field: a value the app had changed meanwhile was overwritten, and digits that
  the field did not show were lost. The panel now writes to `data` only when the user types, or when
  a typed value is brought into `min` and `max` on leaving. `uiInput` and `bindInput` did not have
  this fault.
- **Dialogs, menus and popovers that are open together stack in the order they were opened**, and
  only the front one receives keys. A menu opened from a dialog was hidden behind it; one `Escape`
  closed everything; the lower dialog pulled `Tab` back; closing one of two dialogs made the page
  behind usable again. This holds across the apps of one page too (SPEC §7).
- **`Escape` pressed to cancel an input method's composition** (Japanese, Chinese, …) no longer closes
  the dialog, menu, popover or tooltip.
- **`Tab` no longer leaves a dialog whose last control is a radio group.**
- **`app.unmount()` called while the app is drawing** no longer leaves elements, listeners or theme
  attributes on the page. `app.nextRender()` ends when the app is unmounted (it waited forever).
- **Two `bindRadiobutton` groups for the same key of different objects** (rows of a list, two apps) no
  longer act as one group in which only one selection shows.
- **The mouse wheel over `bindRange` / `uiRange`**: a horizontal wheel does not change the value, and a
  slider disabled by a `<fieldset disabled>` lets the page scroll.
- **`glass` and `glass-dark` with the "reduce transparency" setting of the OS**: dialogs, menus and
  toasts are opaque again. `2.0.0-alpha.55` removed the blur only, and the page showed through.
- **The focus ring** of accordion headers, tweak panel folders and the splitter divider is drawn
  inside the element; its sides were cut off (`2.0.0-alpha.55`).
- **The collapse button of a splitter** is at least 20 × 40px again with 14px text; in `2.0.0-alpha.55`
  it was 15 × 27px, small for a finger.
- `style` given as a string works on `uiIcon` and `uiScrollPane`, as on every other component.
- A component used as text (`${s.tabs}`) no longer throws.

### Changed

- **The message for a child that is not a node says what arrived, where, and the fix**, once:
  ``ricdom: a child of <div> is an object { class } without a tag, and is not shown. Props go first: f(props, …children). …``
  It covers objects without a tag, `type` instead of `tag`, functions, components that are not
  called, Promises and `true`. The production build says `ricdom: a child is not a node`.
- **`render` that returns `undefined` because `return` is missing** is reported (development build).
- Two radio groups with the same `name`, and a function as the `label` or `value` of an option, are
  reported (development build).

### Added

- `label` of a tabs or accordion item can be a function `(s) => …`, like `children`, so it can follow
  the language of the app.

### Documentation

- `llms.txt` is at most 12,000 characters, so tools that cut long pages still get all of it, and it
  shows direct updates of arrays on the first level of the state (`s.items.push(…)`,
  `s.board[i] = 1`). `llms-full.txt` and the guide have a section on apps in several languages.
- The site has two buttons that copy a request for an AI assistant: the instruction only, and the
  instruction with the text of `llms.txt`.

### Size

Gzip, bytes: `ricdom.iife.min.js` 5,626 → 5,764, `ricdom-ui.iife.min.js` 24,287 → 25,041,
`ricdom-ui.css` 5,948 → 5,969, `ricdom-md-editor.iife.min.js` 5,927 → 5,953.

## [2.0.0-alpha.55] — the CSS is rebuilt: sizes come from the text, a theme is `{ palette, style }`, pressed controls sink 1px

### Who needs to change code

- **Apps that give `density`, `fontSize` or `vars` to `createTheme` or `applyTheme`.** The three
  options are removed, with no compatibility layer: the value is not used, and the development
  build reports the option. Write `style` instead (see "Migration guide").
- **Apps that give `size` to `uiButton`.** The prop is removed: the button is drawn at the normal
  size, and the development build warns once per page. Make a row of controls smaller with CSS
  (see "Migration guide").
- **Apps whose layout counts on the size of `2.0.0-alpha.54`.** A theme no longer sets the font
  size (it was 14px): the components take the font size of the page. With the browser's 16px a
  one-line control is 42px high (36–37px before). To keep the size of alpha.54, write
  `createTheme({ style: { fontSize: '0.875rem' } })` (14px text, 37px controls).
- **App CSS that reads a variable that is gone** (`var(--ric-panel-bg)`, `var(--ric-surface-blur)`,
  `var(--ric-popup-bg)`, `var(--ric-font-size)`, `var(--ric-gap-md)`, …). Nothing sets these any
  more, so a declaration that reads one without a fallback acts as `unset` (the inherited or
  initial value). The table in "Migration guide" gives the name to read instead.
- **App CSS that reads `var(--ric-color-accent-fg)`** for text on the accent color. The palettes
  no longer set it (the components choose black or white where they draw), so it has no value
  unless the app sets it, and `color: var(--ric-color-accent-fg)` inherits the text color (see
  "Migration guide").
- **App CSS that sets the padding, the height or the font size of a component.** The height of a
  control is no longer fixed: it follows the text and the padding. A rule that changes the padding
  or the font size of a control now changes its height too, and a rule that sets the padding of a
  pressable control stops its 1px press (see "Added").
- **TypeScript**: the types `DensityName`, `FontSizeName`, `ThemeVars` and `UiButtonSize` are
  removed.

### Migration guide

The options of the theme and of `uiButton`:

| Up to `2.0.0-alpha.54` | Now |
|---|---|
| `createTheme({ palette: 'dark', vars: { '--ric-color-accent': '#be185d' } })` | `createTheme({ palette: 'dark', style: { '--ric-color-accent': '#be185d' } })` |
| `fontSize: 'md'` (the default, 14px) | `style: { fontSize: '0.875rem' }` (14px when the page has the browser's 16px). For a size that does not follow the page: `style: { fontSize: '14px' }` |
| `fontSize: 'sm'` (12px) / `fontSize: 'lg'` (16px) | `style: { fontSize: '0.75rem' }` / nothing (the browser's 16px) |
| `density: 'compact'` (28px controls) / `density: 'tight'` (22px) | `style: { '--ric-space': '.25em' }` (30px at 14px) / `style: { '--ric-space': '1px' }` (25px at 14px). On the theme, or on any element: it applies inside that element |
| `uiButton({ size: 'sm' }, …)` on most buttons of a toolbar | once on the row: `uiRow({ style: { fontSize: '.85em', '--ric-space': '.25em' } }, …)`. Buttons, inputs and selects of the row get smaller together and stay equally high (29px at 16px; 26px at 14px. A `sm` button was 22px next to 36px fields) |
| `uiButton({ size: 'sm' }, …)` for one button | `uiButton({ style: { fontSize: '.85em' } }, …)` |
| `vars: { '--ric-color-bg': 'transparent' }` (Electron transparent window) | `style: { background: 'transparent' }` (the page only; dialogs and panels keep their background) |
| `uiIcon(icon, { size: 13 })` inside a small button | nothing: the icon is 1em wide and one line high by default, so it follows the text |

The variables. The ones not listed (`--ric-color-fg`, `--ric-color-bg`, `--ric-color-accent`,
`--ric-color-fg-muted`, `--ric-color-border`, `--ric-color-control`, `--ric-radius`,
`--ric-shadow`, `--ric-duration`, `--ric-easing`) keep their names.

| Gone | Read or write instead |
|---|---|
| `--ric-gap`, `--ric-gap-md`, `--ric-pad-x`, `--ric-pad-y` | `--ric-space` (the padding of controls; the components put twice it between items) |
| `--ric-control-h` | no variable: a one-line control is `calc(1lh + 2 * var(--ric-space) + 2px)` high |
| `--ric-font-size` | `1em` (the components inherit the font size) |
| `--ric-panel-bg` | `--ric-color-control` |
| `--ric-popup-bg` | `--ric-color-bg` |
| `--ric-popup-blur`, `--ric-surface-blur` | `--ric-blur` |
| `--ric-panel-shadow` | no variable: panels have no shadow. Floating surfaces use `--ric-shadow` |
| `--ric-tooltip-bg` / `--ric-tooltip-fg` | `--ric-color-fg` / no variable (black or white, chosen from the background) |
| `--ric-code-bg`, `--ric-md-code-bg` / `--ric-code-fg` | `color-mix(in srgb, currentColor 8%, transparent)` / the text color |
| `--ric-md-heading`, `--ric-md-link` | `--ric-color-accent` (the components darken or lighten it as needed, see "Added") |
| `--ric-md-emphasis` | `color-mix(in oklab, var(--ric-color-warning), currentColor 30%)` |
| `--ric-md-url`, `--ric-md-quote`, `--ric-md-marker`, `--ric-md-meta` | `--ric-color-fg-muted` |
| `--ric-scrollbar-thumb`, `--ric-scrollbar-thumb-hover` | no variable: write `scrollbar-color` (`ricdom-ui.css` uses `color-mix(in srgb, currentColor 30%, transparent) transparent`) |
| `--ric-progress-bar` / `--ric-progress-track` | `--ric-color-accent` / `--ric-color-border`, set on the bar |
| `--ric-theme` (the palette name as a value) | the attribute `data-ricdom-theme` of the themed element |
| `var(--ric-color-accent-fg)` read by app CSS | `var(--ric-color-accent-fg, …)` with a fallback. The rule the components use: `color(from var(--ric-color-accent) xyz-d65 clamp(0, (.179 - y) * 999, .9505) clamp(0, (.179 - y) * 999, 1) clamp(0, (.179 - y) * 999, 1.089))` (black or white). The standard `contrast-color(var(--ric-color-accent))` (Chrome 147, Firefox 146, Safari 26) makes the same choice where it is supported |

What looks different without any change in the app:

- Controls are larger (42px at the browser's 16px, 36–37px before), and one-line controls of every
  kind side by side are equally high. Gaps between items are twice `--ric-space` (16px at 16px; the
  default `--ric-gap-md` was 12px).
- Panels, the tweak panel and the accordion have no shadow, and their background is
  `--ric-color-control` (white in `light`; it was `--ric-color-bg`). In `cyber`, panels lost their
  own gradient and glowing frame.
- Text on the accent color is black or white, whichever reads better: black on the primary button
  of `aqua` (`#0284c7`; white before) and of `dark` (as before).
- Dialogs, menus, popovers, toasts and tooltips open and close with one motion (fade and scale
  from 0.96). A toast no longer slides in from the side, and a menu no longer grows downward.
- A dialog without `width` is as wide as its content, from `min(22em, 90vw)` to `min(60ch, 90vw)`,
  and scrolls past 90% of the screen height (it was `min(360px, 90vw)` wide). With `width`, it is
  exactly `min(width, 90vw)`.
- A `size: 'sm'` button is as large as the other buttons (see above).
- `uiRow` wraps its items when they do not fit (at 360px nothing overflows), and a select in a row
  is as wide as its content.
- The open accordion header has no background of its own; the arrow shows that it is open.

### Added

- **Palette `'auto'`**: light or dark as the operating system is, changing with it
  (`color-scheme: light dark`). `palettes` has eight names: `light`, `dark`, `teal`, `cyber`,
  `aqua`, `glass`, `glass-dark`, `auto`.
- **Pressed controls sink 1px.** While a button (every variant, menu items, icon-only buttons), a
  tab, an accordion or tweak-folder header, the ✕ of a dialog or a toast, the collapse button of a
  splitter, a select and its options, a color input, a checkbox or a radio (with its label) is
  pressed, its content moves down 1px. The box, the hit area and the layout do not move: the top
  padding grows by 1px and the bottom padding shrinks by 1px. It has no duration, so it is the
  same with reduced motion and does not touch the open and close animations. A disabled control,
  an item with `aria-disabled="true"` and anything inside `inert` do not sink. Ranges, the
  splitter's divider (dragged) and text fields do not sink. A control whose padding the app sets
  does not sink (its size stays the app's).
- **Touch on iOS.** `createApp` adds one passive `touchstart` listener that does nothing to the
  element it is mounted on (and, with `portalTo`, to the app's container there), and removes it
  on `unmount()`. iOS Safari applies `:active` only under such a listener, so pressed controls and
  the app's own `:active` rules show while a finger is down. It is not on `document`, so other
  apps on the page are not touched.
- **Text on the accent color is black or white, whichever has the higher contrast**, chosen where
  it is drawn from the accent color's luminance (primary button, selected pill tab, selected
  option of a select, the splitter's collapse button under the pointer; a tooltip does the same
  over the text color). It is computed in each rule, so an accent color set by a CSS rule on an
  inner element gets its own text color. `--ric-color-accent-fg` stays as an optional override:
  set in a theme's `style` or by any CSS rule, it is inherited and wins.
- **Text in the accent color is made readable**: the `link` button, the selected underline tab,
  links in `uiMdPre`, and links and headings of the md editor darken the accent (light color
  scheme) or lighten it (dark color scheme) only as much as needed to reach 4.5:1 on the page
  background. The hue stays; the default accents do not change (within 2 of 255 per channel).
  The text of the tabs that are not selected is also 4.5:1 or more in every palette.
- **`--ric-color-success`, `--ric-color-warning`, `--ric-color-danger`**: the edges of toasts of
  those variants (they were fixed colors) and, for `-warning`, `**strong**` in the md editor.
- **Forced colors** (Windows high contrast): the primary button and the selected tab have a
  `Highlight` frame.

### Changed

- **Sizes come from the text.** No control has a fixed height: a one-line control is its line
  height (`round(1.5em, 1px)`) plus `--ric-space` above and below plus a 1px border, and its side
  padding makes an icon-only button square. Buttons, inputs of every type, selects, checkboxes,
  radios, ranges, color inputs, tabs and accordion headers are equally high (16 kinds, tested in
  Chromium, Firefox and WebKit), and stay so when the font size or `--ric-space` changes. Up to
  alpha.54 they were 28–37px with the default theme.
- **A theme writes two things**: the attribute `data-ricdom-theme="<palette>"` and the keys of
  `style` as inline style. The values of the palettes and the defaults of every variable are rules
  in `ricdom-ui.css` (`:where(:root)` for the defaults, `:where([data-ricdom-theme="…"])` for a
  palette, both with zero specificity). Up to alpha.54 a theme wrote about 30 variables from
  tables in JavaScript. The theme variables went from 41 to 15 (SPEC §8 has the list).
- **`--ric-color-border`, `--ric-color-fg-muted` and `--ric-color-control` are made from the text
  color** (`color-mix()` with `currentColor`) unless a palette or the app sets them, so they follow
  the text color wherever it changes. Light and dark values are chosen with `light-dark()` by the
  `color-scheme` of the element.
- **Floating surfaces have one motion** (opacity and scale from 0.96, in `--ric-duration` with
  `--ric-easing`). The components move with the individual properties `translate`, `scale` and
  `rotate` instead of `transform`, so an app's own `transform` on them adds to the motion instead
  of replacing it.
- **Reduced motion**: a busy `uiProgress()` shows still diagonal stripes over the whole bar, and a
  spinning icon stands still with a ring of graded opacity (`mask-image`). Nothing blinks. Roles
  and ARIA attributes are the same.
- **`prefers-reduced-transparency`** is a media query in `ricdom-ui.css`: `glass` and `glass-dark`
  follow a change of the setting at once (up to alpha.54 it was read when the theme was applied).
- **`uiIcon` without `size`** writes only its width (1em) inline; the CSS makes it one line high.
  An icon-only button is as high as a button with text. With `size`, the width is that size and
  the height at least that size. The inline `vertical-align: -0.125em` and `height` are gone.
- **`createDialog`**: without `width`, the dialog is as wide as its content (see "What looks
  different"); with `width`, the CSS limits are not applied.
- **`uiRow`** wraps (`flex-wrap: wrap`); in a row, inputs, ranges, color inputs and progress bars
  share the free width and a select is as wide as its content.
- **Tooltips** are the text color with black or white text over it (they had their own two
  colors). Code blocks, inline code and the Markdown colors are made from the text, accent and
  warning colors in every palette (they had eight values per palette).
- **Scrollbars** in a themed element are `color-mix(in srgb, currentColor 30%, transparent)`.

### Removed

- `density`, `fontSize` and `vars` of `createTheme` and `applyTheme`; `size` of `uiButton` and the
  classes `ric-button--sm` and `ric-button--lg`.
- The variables `--ric-gap`, `--ric-gap-md`, `--ric-pad-x`, `--ric-pad-y`, `--ric-control-h`,
  `--ric-font-size`, `--ric-panel-bg`, `--ric-popup-bg`, `--ric-popup-blur`, `--ric-panel-shadow`,
  `--ric-surface-blur`, `--ric-tooltip-bg`, `--ric-tooltip-fg`, `--ric-code-bg`, `--ric-code-fg`,
  `--ric-scrollbar-thumb`, `--ric-scrollbar-thumb-hover`, `--ric-progress-bar`,
  `--ric-progress-track`, `--ric-theme` and the eight `--ric-md-*`.
- The types `DensityName`, `FontSizeName`, `ThemeVars` and `UiButtonSize`.
- The shadow of panels, the tweak panel and the accordion, and the gradient and glowing frame of
  `cyber` panels.

### Fixed

- **Controls differed in height between browsers.** In alpha.54, selects and date and time inputs
  were 2px higher in WebKit than in Chromium. Now every one-line control has the same height in
  Chromium, Firefox and WebKit: WebKit's own margin and padding of 1px inside date and time inputs
  are set to 0, the line height is `round(1.5em, 1px)` (WebKit rounds a fractional line height
  down), and the arrow of a select is drawn by the CSS, with the same shape and place in every
  browser.

### Documented

- **Browsers**: `ricdom-ui.css` needs Chrome and Edge 123, Firefox 120 and Safari 17.5 or later
  (`light-dark()`). Firefox 120–127 and Safari 17.5–17.x have no relative colors: there the text on
  the accent color is white (or `--ric-color-accent-fg`), tooltips use the page background color
  for their text, and text in the accent color is the accent color as it is. These fallbacks have
  not been run in those versions.
- **Firefox does not put buttons (and tabs, which are buttons) in `:active` while Space is
  held** (Mozilla bug 68851; Firefox 141 in CI), so they do not sink on Space there; releasing
  Space still clicks. Checkboxes and radios sink. Chromium and WebKit sink on Space. Enter clicks
  at once, with no pressed time, in every browser. ricdom does not imitate `:active` with
  JavaScript.
- **iOS has not been tested.** The `touchstart` listener follows WebKit's documented behavior
  (WebKit bug 138816 and others); its place, `passive` and its removal are tested in jsdom.
- On the darkest part of `aqua`'s gradient, `--ric-color-fg-muted` (secondary text, quotes) is
  about 4.1:1. Links, tabs and the text on the accent color are 4.5:1 or more there.

### Sizes

- gzip: `ricdom.iife.min.js` 5,590 → 5,626 B (+36 B: the `touchstart` listener),
  `ricdom-ui.iife.min.js` 26,278 → 24,287 B (−1,991 B: the palette tables, `density`, `fontSize`,
  `vars` and the per-component CSS are gone; the CSS that the bundle injects now holds the
  palettes), `ricdom-ui.css` 5,529 → 5,948 B (+419 B: the palettes moved from JavaScript into the
  CSS), `ricdom-md-editor.iife.min.js` 5,927 B (no change).

## [2.0.0-alpha.54] — `toast.clear()`, focus and nested drawing fixes, closed tweak folders stop drawing; tests run in Firefox and WebKit

### Who needs to change code

- **End-to-end tests that look for the rows of a closed `createUiTweakPanel` folder.** The rows of
  a folder that was never opened are no longer in the page, and a closed folder keeps the values
  it had when it closed. Open the folder first, or read the value from the state.
- **Tests that count or search controls in the whole page** also find the controls of closed
  components (since `2.0.0-alpha.53`: the ✕ of a closed dialog, the fields of a closed collapse
  box, the ✕ of a closing toast). Exclude them with `:not([inert] *)`: `button:not([inert] *)`.
- **Apps that worked around the `key` of `createUiCollapseBox`** by adding an element key of their
  own to the box (`{ ...s.box({ key }, row), key: 'enter:' + key }`) can remove it: the `key` is
  the element key now (see "Changed"). Keeping it does no harm.
- **Apps that close toasts by clicking their ✕ through the DOM** can call `s.toast.clear()`.

### Added

- **`toast.clear()`** closes every message that is shown, the way its ✕ does: the message gets
  `ric-toast__item--out` and `inert` in the next render and is taken out of the page when its
  own animations finish. A message already closing is left as it is; a message shown after
  `clear()` in the same task stays. No argument, no return value; the development build warns
  when `clear` gets an argument. There is no way to close one message alone.
- **Animation sample** (`examples/18-animation.html`): twelve small apps, one per use (appear,
  hide, leave, reorder, view transitions, a value that changes, a frame loop, with the
  components), each running the code it shows. `llms-full.txt` has a new Animation section with
  the same uses, the theme's `--ric-duration` and `--ric-easing`, and how to wait for the end of
  an animation.

### Changed

- **A closed `createUiTweakPanel` folder stops drawing**, like the dialog, menu, popover, collapse
  box, accordion and splitter (`2.0.0-alpha.53`). The rows of a folder are built the first time it
  opens; while it is closed they are not drawn and its `get` functions are not called, and its
  rows keep the values they had when it closed. Opening it draws them with the current state. A
  nested folder is not built while its parent is closed. The header (label, `summary`,
  `aria-expanded`) is drawn at every draw. With 10 closed folders of 200 rows, a draw took
  16–18 ms and takes 0.1–0.2 ms (Chromium 140, WebKit 26).
- **The `key` of `createUiCollapseBox` is also the key of the element it draws.** In a list, the
  box of a new row is a new element. Up to `2.0.0-alpha.53` the `key` was used only for the `id`,
  so a box added before a sibling without a key could take that sibling's element and appear open
  without the animation.

### Documented

- **A box drawn open as a new element opens with the animation**, also at the app's first render:
  at page load an open collapse box grows from 0. This was so in `2.0.0-alpha.53` too, but not
  written. An app that does not want this motion at page load can make the time 0 for the first
  render inside its own mount element (SPEC, `createUiCollapseBox`; `llms-full.txt`, collapse box):
  `.starting * { --ric-duration: 0s !important; }`, add the class to the mount element,
  `createApp(el, …)`, read `el.offsetHeight`, remove the class. Boxes opened or added later still
  move, and other apps on the same page are not touched.
- **The closing animation of a dialog, menu, popover and tooltip needs a browser that animates
  `display`** (Chrome and Edge 117, Safari 17.4). Firefox does not (141 included): there they
  disappear in the render that closes them. The opening animation plays, and the state, `inert`,
  the focus and the keys are the same. The same holds for an app's own element hidden with
  `display … allow-discrete`. This was so in `2.0.0-alpha.53` too. Toasts, collapse boxes,
  accordions, splitters and tweak folders close with the animation in Firefox.
- `Element.moveBefore()` keeps the animations of moved rows in Chrome and Edge 133 and Firefox 144
  (the Animation section said "Firefox" without the version).

### Fixed

- **The focus stayed in a component that closed until the next frame.** In that time a field of
  the component counted as being edited, so a state change was not written to it: closing an
  accordion item, a collapse box, a tweak folder, a splitter side panel, a menu or a popover with
  the focus in it, changing the value and opening it again in the same task showed the old value.
  Now the render that puts `inert` on an element that contains the focus calls `blur()` on it at
  its end (the dialog did this on its own since `2.0.0-alpha.53`; that code is gone).
- **`renderNow()` called during a render** (from a `blur` or `focus` handler that the render
  caused, for example when a dialog gives the focus back) drew in the middle of that render, and
  the page could disagree with the state. It now draws right after that render. After 10 such
  draws in a row the next one waits for the next frame, and the development build warns
  (`renderNow() was called during every drawing 10 times in a row`); up to `2.0.0-alpha.53`,
  `renderNow()` in `render` overflowed the stack.
- **WebKit: a theme did not replace a `--ric-*` value that the app had written with
  `!important`** on the mount element. `applyTheme` and `createTheme` now remove such a value
  before writing theirs, and give it back (with `!important`) when the theme is removed.
- **Firefox: the text of `createUiMdEditor` was drawn 1px above the caret.** Firefox gives a
  `<textarea>` a margin of 1px at the top and bottom. `.ric-textarea` now has `margin: 0`; every
  form element that `ricdom/ui` draws has a margin of 0 in Chromium, Firefox and WebKit (tested).

### Tests

- The browser tests run in Firefox 141 and WebKit 26 in CI as well as in Chromium. Where a browser
  lacks a feature (`moveBefore`, `appearance: base-select`, `field-sizing`, `scrollbar-color`,
  transitions of `display`, …), the tests are split by that feature, not by the browser's name,
  and a paired test checks the behavior without it.

### Sizes

- gzip: `ricdom.iife.min.js` 5,479 → 5,590 B (+111 B: releasing the focus in closed components,
  drawing after a render instead of inside it), `ricdom-ui.iife.min.js` 26,260 → 26,278 B
  (+18 B: `clear()`, the closed tweak folders and the textarea margin; the dialog no longer
  releases the focus itself), `ricdom-ui.css` 5,526 → 5,529 B,
  `ricdom-md-editor.iife.min.js` 5,927 B (no change).

## [2.0.0-alpha.53] — closed components stay in the page and the browser runs their animations; reduced motion is built in

An app may have to change in three places: an end-to-end test that checks that a closed dialog or
menu has no element, or that fills a field of an accordion item never opened; a `createUiCollapseBox`
given `duration` or `easing` (see "Removed"); and code that reads the fields of a closed component
from the page or a `<form>` (see "Closed content").

### Changed

- **Closed components stay in the page, and nothing waits for the end of an animation.** A
  closed dialog, menu, popover or tooltip keeps its element: the render that closes it drops the
  `--open` class (`ric-dialog--open`, `ric-dialog__overlay--open`, `ric-popup__body--open`,
  `ric-popup__overlay--open`, `ric-tooltip__popup--open`), and a closed dialog, menu or popover
  gets `inert` (no focus, no click, no key, not read out). The CSS animates the change
  (`transition` with `display … allow-discrete`, and `@starting-style`) and hides the element
  when the animation ends. The state and the page agree from the render that changes `open`;
  the components no longer listen for `animationend` / `transitionend`, and the 700ms safety
  timer (`ANIMATION_FALLBACK_MS`) is gone. Opening and closing work the same without
  `ricdom-ui.css` or with `--ric-duration: 0s`.
  - **End-to-end tests**: a test that waited for "no dialog element" after closing must look for
    `[role="dialog"]:not([inert])`, or for the `--open` class (`.ric-dialog--open`,
    `.ric-popup__body--open`), instead.
- **Closed content.** The content of a dialog, menu, popover, collapse box, accordion item and
  splitter side panel is built the first time the component opens and stays in the page when it
  closes. While the component is closed its content is not drawn: the functions of the content are
  not called, and the content stays as it was when the component closed (also during the closing
  animation). Opening it draws the content with the current state. A tooltip's `content` is drawn
  while hidden, as before. Up to `2.0.0-alpha.52`, the content of a closed dialog was built at
  every draw and dropped, and a closed accordion item and splitter side panel were drawn at every
  draw: with ten closed dialogs, popovers, menus and collapse boxes of about 500 elements each,
  opened once, a draw took 7.3 ms in `2.0.0-alpha.52` and takes 2.1 ms now (Chromium 140).
  - `(s) => s.dlg.open && …` as content is no longer needed, and does not take the content out.
  - Inside a `<form>`, the fields of a component opened once and closed are submitted with their
    values from the moment it closed, and an empty `required` field among them stops the
    submission. Read values from the state.
  - To take the content out of the page, stop drawing the component in `render`, or put a new
    dialog, menu or popover in the state.
  - A folder of `createUiTweakPanel` is not changed: its rows are in the page from the start and
    are drawn at every draw, also while the folder is closed.
- **Islands can be switched.** When an element stops being an island (`island: true`), ricdom
  compares its new children with the ones it drew before it became an island (an element built
  as an island: with none). Up to `2.0.0-alpha.52` it compared them with the `children` given
  while it was an island, which it never drew.
- **A toast is taken out of the page when its own animations finish.** A closed toast
  (`ric-toast__item--out`, `inert`) is removed when the element's finite running animations
  (`getAnimations()`) have finished — at once when it has none. No timer. Infinite animations
  and the animations of its children are not waited for. While the page is not shown (a
  background tab, a hidden Electron window) the browser runs no animation, so a toast that
  closes then is removed when the page is shown again. Its entrance is a `transition` from
  `@starting-style`.
- **Dialog focus.** The first focus is set right after the render that opens the dialog, not when
  the entrance animation ends: up to `2.0.0-alpha.52` focus was nowhere in the dialog for 0.2 s
  (0.6 s in the aqua theme). On closing, focus goes back only when it is inside the dialog or on
  `document.body` (as the browser's own popover does): if your code moved focus elsewhere
  before the dialog closed, it stays there.
- **`createUiCollapseBox` works like the accordion**: a CSS grid row (column) from `0fr` to `1fr`
  around a new inner element `.ric-collapse-box__inner`; nothing is measured. The time and the
  easing are the theme's `--ric-duration` / `--ric-easing`. A closed box has `inert`, height
  (width) 0 and, after the animation, `visibility: hidden`; its content stays in the page once
  it has been opened (see "Closed content"). An
  open box has `.ric-collapse-box--open`; `direction: 'horizontal'` and `'both'` add
  `.ric-collapse-box--horizontal` / `--both`. `data-ricdom-visible` is `'true'` / `'false'` as
  `open` is.
- **Splitter**: the `flex-basis` transition is always in the CSS (not during a drag), so a size
  change by the arrow keys or by your code is animated too. The collapsed side panel has `inert`
  and, after the animation, `visibility: hidden`. The FACT of `2.0.0-alpha.52` ("scrollable again
  700ms after the change") no longer applies: an expanded panel can be scrolled from the render
  that expands it, whatever the duration.
- **A tooltip is always in the page** (hidden while not shown), so the element that
  `aria-describedby` points to always exists.
- **Reduced motion is built in.** `ricdom-ui.css` ends with
  `@media (prefers-reduced-motion: reduce) { * { --ric-duration: 0s !important } }`: every
  component, and an app's own CSS that uses `--ric-duration`, stops moving with the OS setting
  on. Apps write nothing. The rule that `llms-full.txt` of `2.0.0-alpha.51` gave
  (`[data-ricdom-theme] { --ric-duration: 0s !important }`) is no longer needed and does no harm.
- `tests/browser/animationInterrupt.test.ts` (25 tests): opening and closing again and again,
  long (2 s) and infinite animations, a theme change and an unmount in the middle of an
  animation, and a duration of 0, for the dialog, menu, popover, toast, tooltip, collapse box,
  accordion and splitter. Each ends by checking that the state, the page and the focus agree.

### Removed

- **`duration`, `easing` and `isAnimating()` of `createUiCollapseBox`.** For another time, set
  `--ric-duration` (and `--ric-easing`) on an element around the box. A timer that an app wrote
  to match the duration (to take content out after the box closed) is no longer needed: nothing
  has to wait. The class `ric-collapse-box--closing` (and `--entering`) is gone; a test that
  waited for it can check `.ric-collapse-box--open` or `[inert]` instead.
- The CSS classes `ric-dialog--out`, `ric-dialog__overlay--out`, `ric-popup__body--out` and
  `ric-toast__item--in`, and the `@keyframes` `ric-dlg-in` / `-out`, `ric-ovl-in` / `-out`,
  `ric-popup-in` / `-out`, `ric-toast-in` / `-out` and `ric-tip-h` / `-v`.

### Fixed

- **An animation longer than 700ms was cut off.** With a theme or app CSS that set
  `--ric-duration` above 0.7 s, the safety timer ended the closing of a dialog, menu, popover,
  toast or collapse box before the animation ended.
- **A collapse box with `--ric-duration: 0s` kept its height for up to 700ms** after it opened
  or closed.
- **A splitter with `--ric-duration: 0s` could be scrolled only 700ms after it expanded**
  (`2.0.0-alpha.52`); now at once.
- **`openAt({ x, y })` did nothing while a menu or popover was still closing.** There is no
  closing state any more: it opens.
- **Showing a toast built an open dialog again.** When the toast was placed before the dialog in
  the state, the dialog lost the text being typed and the focus. The floating components (dialog,
  menu, popover, tooltip, toast) are now told apart by a key of their own, so one of them adding
  or removing an element, or being replaced in the state, leaves the others' elements alone.
- **A component inside a dialog, menu or popover drew nothing.** A collapse box, tabs, an
  accordion or a tooltip in the content of a floating component was taken for a call outside
  `render` (and the development build warned that this form is deprecated). It is drawn now.
- **Closing a dialog with no element to return focus to left the focus inside it** until the next
  frame. In that time a field of the dialog counted as being edited, so a state change was not
  written to it: closing, changing the value and opening again in the same task showed the old
  value. Closing now takes the focus out of the dialog.

### Sizes

- gzip: `ricdom-ui.iife.min.js` 26,762 → 26,260 B (−502 B: the waiting code, the safety timer
  and the collapse box measuring are gone; closed content adds a little), `ricdom-ui.css`
  5,479 → 5,526 B, `ricdom.iife.min.js` 5,342 → 5,479 B (+137 B: switching islands, keys for the
  floating components, drawing components inside them).

## [2.0.0-alpha.52] — keyed elements keep their animations when reordered; fixes for the splitter and for `class` arrays

No app has to change for this version.

### Changed

- **Keyed elements that a render moves keep their state in browsers that have
  `Element.moveBefore()`** (Chrome and Edge 133, Firefox 144; not Safari as of 2026-12). Until
  now a moved element was taken out of the document for a moment (`insertBefore`): its CSS
  animation restarted, a transition in progress jumped to its end, its scroll position went back
  to 0 and an `<iframe>` in it reloaded. With `moveBefore` these continue (measured in
  Chromium 140). Which elements a render moves has not changed.
  - A browser without `moveBefore` moves elements as before.
  - The element that contains the keyboard focus is also moved as before, in every browser. In
    Chromium 140, `moveBefore` on it keeps the focus but loses the caret of an `input`: typing
    does nothing until the selection is set again (Chromium 156 keeps the caret). Focus and
    caret come back as they did (`2.0.0-alpha.38`).
  - Not measured: Firefox (its test browser does not start on the development machine), and a
    text composition (IME) in an element that is moved.
- **`class` takes `false`, `null` and `undefined` in an array**, the same way `children` takes
  `cond && node`: `div({ class: ['card', s.open && 'open'] })`. The core has always left these
  values out at run time; the type (`ClassValue`) did not accept them and the documents did not
  say so. Both do now.

### Fixed

- **The `ui…` components wrote a class named `false` for `class: ['x', cond && 'y']`.** They join
  your class to their own (`ric-button x false`) and did not leave out `false`, `null` and
  `undefined` as the core does. They do now, in every component that takes `class` and in the
  `wrapperClass` of the Markdown editor.
- **A splitter that was collapsed with `--ric-duration: 0s` could not be scrolled afterwards.**
  The side panel keeps `overflow: hidden` while it collapses or expands and waited for
  `transitionend` to take it away. A transition of `0s` does not run, so the event never came:
  after one collapse and one expand, content larger than the panel could not be scrolled. The
  same happened with `transition: none` in the app's CSS. `llms-full.txt` of `2.0.0-alpha.51`
  names this very rule for `prefers-reduced-motion`; an app with a splitter that added it should
  update. The splitter now also ends after 700ms, like the dialog and the collapse box.

### Sizes

- gzip: `ricdom.iife.min.js` 5,318 → 5,342 B, `ricdom.iife.js` 8,577 → 8,608 B,
  `ricdom-ui.iife.min.js` 26,740 → 26,762 B, `ricdom-ui.iife.js` 36,459 → 36,499 B,
  `ricdom-md-editor.iife.min.js` 5,866 → 5,879 B (the `class` fix).

## [2.0.0-alpha.51] — the development build reports the deprecated call and two files of different versions; the examples load the development build

No app has to change for this version. An app that still changes a component by calling it
outside `render` now sees one warning for each such component in the development build.

### Added

- **The development build tells you when `ricdom` and `ricdom/ui` are of different versions.**
  Two `<script>` tags with different versions in their URLs fail in ways that are hard to read
  (something that only the newer file has is `undefined`). `ricdom.iife.js` and
  `ricdom-ui.iife.js` now compare `ricdom.version` with `ricdomUI.version` when they load:

  ```
  ricdom: ricdom is 2.0.0-alpha.50 and ricdom/ui is 2.0.0-alpha.51. Load the same version of both files.
  ```

  The check is one statement at the end of the two development files, and the file that is
  loaded second runs it: two development files are reported in either order, and so is a
  development file loaded after a `.min` file. The `.iife.min.js` files do not have the check,
  so a `.min` file loaded after a development file, and two `.min` files, are not reported. The ESM/CJS builds do not need it: both come
  from one package. `ricdom-md-editor` has no `version` and is not compared.

### Changed

- **The development build warns when a component is changed by calling it outside `render`**
  (deprecated in `2.0.0-alpha.50`), once for each component, and names the assignment to write:

  ```
  ricdom: a createDialog() component was called outside render to change it. This form is deprecated and 2.0.0 removes it. Assign instead: s.key.open = …
  ```

  For several props it names `Object.assign(s.key, { title: …, open: … })`, for children
  `s.key.children = […]`. The call still does what it did; `2.0.0` removes it. Not reported:
  making a component, drawing one in `render` (with or without props), and a call outside
  `render` that passes nothing. A component that is not registered with an app gets the
  "not registered" error as before, not this warning.
- Sizes (gzip): `ricdom-ui.iife.min.js` 26,744 → 26,740 B, `ricdom.iife.min.js` 5,318 B (no
  change). Development files: `ricdom.iife.js` 8,498 → 8,577 B, `ricdom-ui.iife.js`
  36,373 → 36,459 B.

### Documentation

- **Every example loads the development build** (`ricdom.iife.js`, `ricdom-ui.iife.js`), and each
  document says once that you add `.min` to the file names when you publish. One principle for
  all documents, for people and for AI tools: develop with the development build, publish the
  production build. This covers the README (English and Japanese), the guide, the tutorial
  (English and Japanese), the top page of the site, `llms.txt` and `llms-full.txt`. Why: the six
  pages that AIs wrote in the tests all loaded only the `.min` files, because the examples did;
  of 19 pages with a planted mistake, the production build reported 7 and the development build
  13. Both builds behave the same (`2.0.0-alpha.49`), so the file name is the only thing to
  change. The pages of the site itself and the sample pages in `examples/` are published pages
  and keep loading the `.min` files.
- `npm run check:llms` opens every complete page of `llms.txt` and `llms-full.txt` twice: as
  written (development build, no warning allowed) and with `.min` added (the form you publish).
- `llms-full.txt` lists the two new messages under "Messages and causes".
- `llms-full.txt` said that the components respect `prefers-reduced-motion`. Only the progress
  bar does: dialogs, menus, popovers, toasts, tooltips and accordions still move for
  `--ric-duration`, and a collapse box for its `duration` prop. The sentence now says so and
  gives the one CSS rule that stops the first group (checked in Chromium with the setting on:
  0.2s without the rule, 0s with it, and everything still closes). The components themselves
  are not changed in this version.
- The specification still showed the deprecated call in six places (`app.tabs({ value })`,
  `s.dlg({ open: true, returnFocus })`, `s.split({ size })`, `s.tweak({ openFolders })`, and the
  paragraph on several props at once). They now show the assignment.

## [2.0.0-alpha.50] — `palettes`, `closeLabel`; the documents teach assignment; `llms.txt` is enough for an ordinary app

From a second test in which four AIs wrote a Reversi game with `2.0.0-alpha.49`. Three of them made
no mistake in the API and saw no warning; what they reported is below. No app has to change for
this version. An app that changes a component by calling it outside `render` should move to
assignment before `2.0.0` (see "Deprecated").

### Added

- **`palettes`** (`ricdom/ui`, `ricdomUI.palettes`): the names that the `palette` of a theme
  takes, `['light', 'dark', 'teal', 'cyber', 'aqua', 'glass', 'glass-dark']`. In the test, every
  AI that offered a choice of themes copied the seven names from the document by hand, and so
  do four apps that use ricdom. The library knows the names, so it gives the list:

  ```js
  bindSelect(s.theme, 'palette', { options: palettes, 'aria-label': 'Theme' })
  ```

  The list, the names in the warning for an unknown `palette` and the choice of the colors now
  come from one table in the source (the names were written in three places). There is no such
  list for `density` and `fontSize` yet: how sizes are given is being reviewed.
- **`closeLabel` of `createDialog` and `createToast`**: what a screen reader says for the ✕ button.
  It was fixed to `'Close'`, also in an app in another language; these two were the only English
  texts in `ricdom/ui` that an app could not change. The default is still `'Close'`.

  ```js
  createApp('#app', {
    settings: createDialog({ title: '設定', closeLabel: '閉じる' }, …),
    toast: createToast({ closeLabel: '閉じる' }),
  }, render);
  ```

### Changed

- **`createToast(props?)` takes props like every other component.** Until `2.0.0-alpha.49` it was
  the one component without props: `createToast()` took no arguments, and the development build
  warned `createToast() takes no arguments`. Its one prop, `closeLabel`, is read and assigned like
  any prop (`s.toast.closeLabel`). An unknown prop is reported as for the other components
  (`createToast has no prop "…"`). The type `ToastProps` is exported.
- `options` of `uiSelect`, `uiRadiobutton`, `bindSelect` and `bindRadiobutton` accepts a read-only
  array (the type was a mutable array, so `options: palettes` was a type error). Nothing changes
  at run time.
- Sizes (gzip): `ricdom-ui.iife.min.js` 26,748 → 26,744 B, `ricdom.iife.min.js` 5,319 → 5,318 B.

### Deprecated

- **Changing a component by calling it outside `render`**: `s.dlg({ open: true })`,
  `app.split({ size: 200 })`, `app.theme({ palette: 'dark' })` in a handler, a timer or after
  `await`. Write the assignment instead: `s.dlg.open = true`, `app.split.size = 200`,
  `app.theme.palette = 'dark'`; for several props, `Object.assign(app.theme, { palette, density })`
  or one assignment after the other. It still works in this version. The next version will warn
  about it in the development build, and `2.0.0` will remove it. Two of the four reports asked
  for one way to change a component instead of three.
  - Not affected: making a component (`createDialog({ title })`), and drawing a `createUi…`
    component in `render` with or without props (`s.tabs()`, `s.tip({ content: 'Help' }, button)`).
  - The one difference: the call stored all props and then called the `onXChange` handlers;
    assignments call each handler at its own assignment. It shows only when a handler reads
    another prop of the same component. Assign the prop that has an `onXChange` last.

### Documentation

- **`llms.txt` alone is now enough for an ordinary app.** Two apps (a board game with settings, a
  customer list with a form) were written from `llms.txt` of `2.0.0-alpha.49` and nothing else.
  Both ran without a warning, but the customer list needed 13 guesses (form controls, the
  dialog's buttons, the menu), and neither could offer the themes or a font size: the page named
  only `'light'` and `'dark'`. `llms.txt` now has the names of all components, the options of
  the theme (`palette`, `density`, `fontSize`), the `bind…` family with `options`, how a dialog,
  a menu, a popover and tabs are used, what a child and an attribute value can be, and a second
  complete app (tabs, a dialog with a form, one menu for all rows, the theme). The names and the
  options are generated from the source, so they cannot differ from the library. It grew from
  5.2 to 11.3 KB; `llms-full.txt` is still the document with every prop. Written again from
  the new page, the customer list used the tabs, the menu, the `bind…` controls and the theme
  options of the library, and its guesses went from 13 to 8, none of them about how to call
  something. The second app is run
  in a browser by `npm run check:llms` like every complete page of the two documents.
- **The top page of the site shows a `ricdom/ui` app in its static HTML** (the part that tools
  read which do not run JavaScript): the style sheet, the two scripts and the two globals
  `ricdom` and `ricdomUI`. It showed the core only, and one AI that read just that page guessed
  `ricdom.ui` and loaded no CSS. The example is the first one of `llms.txt`; a test fails when
  they differ.
- **A component's props are changed by assignment**: `s.dlg.open = true`, `s.tabs.value = 'b'`,
  `s.split.size = 200`. The AI document, the guide, the tutorials and the samples no longer show
  the call with props outside `render` (`s.dlg({ open: true })`); two of the four reports asked
  for one way instead of three (see "Deprecated" above). For several props, assign one after
  the other and the one that has an `onXChange` last: `s.dlg.returnFocus = el; s.dlg.open = true;`.
- **Waiting for the end of the transitions needs a limit** (the AI document §10 and sample 17).
  The example waited for `finished` of every animation and never returned in two cases, both
  reproduced in a browser: while the page is not shown (a tab in the background, a hidden preview
  pane) the browser runs no animation, and an animation that repeats (`infinite`) never finishes.
  The example now stops waiting after 2 seconds.
- What a component holds is read from the component (`s.tabs.value` in `render`): the state needs
  no copy of it and no handler that keeps the copy up to date. The function prop with
  `onValueChange` is only for a value that the state must decide.
- `bindCheckbox(s, 'hints', { onchange: save }, 'Show hints')`: an example with props and a label
  (one report had to guess the order).

## [2.0.0-alpha.49] — what you assign is stored as it is, the same in both builds; `bind…` calls your handler

### Changed

- **The development and the production build behave the same.** Until `2.0.0-alpha.48` the
  development build returned what is below the first level of the state (`s.users[0]`,
  `s.user.address`) wrapped in a second Proxy, to warn about an assignment there that no render
  followed. So `s.users.indexOf(obj)` was `-1` there and `1` in the production build, and so were
  `===`, a `Set` or `Map` key and `structuredClone(s.users[0])`. That Proxy and its warning
  (`…was not followed by a redraw in the same task`) are removed. An assignment below the second
  level is plain JavaScript that does not reach ricdom, in both builds, as the one rule says.
- **What you assign is stored as it is.** The development build unwrapped every assigned value, at
  every depth, back to the original objects (47 ms for an array of 100,000 objects), and the
  production build did so only for a Proxy assigned directly. Now neither does: `s.hist.push(s.cur)`
  stores the Proxy of `cur`, the same as `s.hist = [...s.hist, s.cur]` (the production build stored
  `cur` itself for the first one since `2.0.0-alpha.47`). **An app that stores `s.x` and later hands
  the data to `structuredClone`, `postMessage`, IndexedDB or Electron IPC gets a `DataCloneError`
  in both builds**: store a copy (`{ ...s.cur }`) or the original (`state.cur`) instead. A write
  through a stored Proxy schedules a render (until `unmount()`). SPEC §3 has the facts, including
  what a spread copy and a JSON round trip keep and lose.
- Sizes (gzip): `ricdom.iife.min.js` 5,359 → 5,319 B, `ricdom.iife.js` 9,693 → 8,500 B.
- **A handler of the same name given to `bind…` is called after the new value is in the state**
  (from a request by an AI writing a sudoku game: run its own code on a change without leaving
  `bind…`, and without a new API).
  `oninput` for `bindInput`, `bindTextarea`, `bindRange` and `bindColor`; `onchange` for
  `bindCheckbox`, `bindSelect` and `bindRadiobutton`. Until `2.0.0-alpha.48` it was ignored, and
  the development build warned `"oninput" given to bindInput is not used`. **A handler that an app
  still passes starts to run.**

  ```js
  bindSelect(s, 'lang', { options: ['en', 'ja'], onchange: () => { localStorage.setItem('lang', s.lang); } })
  ```

  The handler cannot stop the value from being stored; to check or convert a value first, use the
  `ui…` function with `value` and a handler, as before. A state change in the handler joins the
  same redraw. The types accept the handler now; `value` (`checked` for `bindCheckbox`) is still a
  type error, and the development build still warns when it is given.
- Sample 13 is now `examples/13-menu-popover-tooltip.html` (it was `13-popup-dropdown-tooltip.html`,
  the names before `2.0.0-alpha.48`). The old address on the site is gone.

### Fixed

- Sample 14 (the JSON editor) kept `s.json` itself, the Proxy, in its Undo history, and assigned it
  back when an edit changed nothing; after that, the data could not be handed to `structuredClone`.
  It now keeps the original object and assigns only a new document.

### Documentation

- SPEC, the guide, the tutorials, the READMEs and the AI document were checked against the code
  and against each other: the first and second level of the state are named the same way
  everywhere, two warnings that the production build also prints are listed, and the sizes and
  counts are measured again.
- `THIRD_PARTY_NOTICES.md` now also says that the open and close arrow of the accordion and the
  tweak panel in `ricdom/ui` has the same shape as Feather's `chevron-down`.

## [2.0.0-alpha.48] — The name of a component says how to use it; `trigger` and `createFocusWhen` are removed

From a test in which an AI wrote an app with ricdom for the first time: `createTheme` and
`createToast` are not called in `render`, but `createDialog` had to be, and nothing in the names
told why. **This version renames components and removes props: every app has to change** (the
table below is the whole list; all of it is renaming or writing your own button).

### Changed

- **Three prefixes, three ways to use a component.**

  | Name | Where it goes | Called in `render`? |
  |---|---|---|
  | `ui…` | nowhere: it is a function | yes, where it shows |
  | `create…` | the first level of the app's state | no: it has no place on the page |
  | `createUi…` | the first level of the app's state | yes, where it shows |

  `createDialog`, `createMenu`, `createPopover`, `createToast` and `createTheme` are the `create…`
  ones; the components that show in place got `Ui` in their name.
- **Renamed** (the old names are gone; they are not kept as aliases):

  | Until `2.0.0-alpha.47` | From `2.0.0-alpha.48` |
  |---|---|
  | `createPopup` | `createMenu` (a list of commands) |
  | `createDropdown` | `createPopover` (any content; a click inside does not close it) |
  | `createTabs`, `createAccordion`, `createCollapseBox`, `createSplitter`, `createScrollPane`, `createTweakPanel`, `createTooltip` | `createUiTabs`, `createUiAccordion`, `createUiCollapseBox`, `createUiSplitter`, `createUiScrollPane`, `createUiTweakPanel`, `createUiTooltip` |
  | `createMdEditor` (`ricdom/md-editor`) | `createUiMdEditor` |
  | types `PopupProps`, `PopupInstance`, `PopupPoint` | `MenuProps`, `MenuInstance`, `OpenAtPoint` |
  | types `DropdownProps`, `DropdownInstance` | `PopoverProps`, `PopoverInstance` |

  The type names of the other components (`TabsProps`, …), CSS classes and `data-ricdom-role`
  values (`popup`, `dropdown`) are unchanged.
- **A dialog, a menu and a popover are not called in `render`, and work without the call**: they
  open, close (also the closing animation), follow the state with their function props and
  children, take the focus and give it back, and close on Escape. Until `2.0.0-alpha.47` a dialog
  or popup had to be called at every draw: a dialog that was not called did not open, a popup
  opened with `openAt()` showed an empty body. The development build warns when `render` calls a
  `create…` component: `render calls a createDialog() component that has no place on the page`.
  The call still works as a change (props and children given there are merged) and draws nothing.
- **`createPopover` opens with `openAt`**, as `createMenu` does: `openAt(element)` opens it under
  the element (above if there is no room), the same element closes it again, and the panel is
  never narrower than the element; `openAt({ x, y })` or a mouse event opens it at a point.
- **`open = true` on a menu or popover does nothing** (they open at a place). The development
  build warns: `createMenu() opens at a place: use s.key.openAt(element) …`. Until
  `2.0.0-alpha.47` it opened at the `trigger`. Reading `open` and `open = false` are unchanged.
- The warning `…component is open, but render does not draw it` is gone: nothing breaks any more
  when a dialog or menu is not drawn.

### Removed

- **`trigger`** of `createDialog`, `createPopup` and `createDropdown`. Few apps used it on a
  dialog, and with it the same component was called in `render` or not depending on a prop. Write
  the button yourself; it opens the part:

  ```js
  // until 2.0.0-alpha.47
  dlg: createDialog({ trigger: 'Delete…', title: 'Delete?' }, …),   // render: s.dlg()
  menu: createPopup({ trigger: '⋯' }, …),                            // render: s.menu()
  dd: createDropdown({ trigger: 'Filter' }, …),                      // render: s.dd()
  // from 2.0.0-alpha.48: the parts in the state, your buttons in render
  dlg: createDialog({ title: 'Delete?' }, …),
  menu: createMenu(…),
  dd: createPopover(…),
  uiButton({ onclick: () => { s.dlg.open = true; } }, 'Delete…'),
  uiButton({ 'aria-haspopup': 'menu', 'aria-expanded': String(s.menu.open), onclick: (e) => s.menu.openAt(e.currentTarget) }, '⋯'),
  uiButton({ 'aria-expanded': String(s.dd.open), onclick: (e) => s.dd.openAt(e.currentTarget) }, 'Filter'),
  ```

  `openAt(button)` does what the part's own button did (opens under it, closes on a second
  click, gives the focus back to it). The ARIA attributes are now yours: a menu button carries
  `aria-haspopup="menu"` and `aria-expanded`; a popover button `aria-expanded`; a dialog button
  needs neither. The dialog's `onOpenChange` reason `'trigger'` and the roles `dialog-trigger`,
  `popup-trigger` and `dropdown-trigger` are gone with it. Given anyway, `trigger` is reported as a
  prop the part does not have (development build) and ignored.
- **`createFocusWhen`** (and its type `FocusWhenInstance`). Two things that already exist do what
  it did, so ricdom no longer keeps a component for it. In the code that changes the state, draw
  at once and focus the element through `refs`:

  ```js
  // until 2.0.0-alpha.47: fw: createFocusWhen() in the state, and in render
  s.fw('title', s.editing);
  // from 2.0.0-alpha.48: where s.editing becomes true
  app.editing = true;
  app.renderNow();
  app.refs.get('title')?.focus();
  ```

  For a field inside a dialog, put `autofocus: true` on it: the dialog looks for it when it
  opens. Outside a dialog, `autofocus` does nothing on an element drawn after the page has loaded.
  After an `await` (the end of a reply), focus only if the focus was lost:
  `if (document.activeElement === document.body || document.activeElement.disabled) …`.
  Samples 05, 14 and 15 use these forms.

### What to change in an app

1. Rename as in the table above (a search and replace by whole word).
2. Remove `trigger` from dialogs, menus and popovers, and draw your own button where `render`
   called the part (the example above).
3. Remove the calls of `create…` components from `render` (the development build names each one).
   If a menu's items were given only in that call (`s.menu((s) => items)` in `render`), give them
   when you make it: `createMenu((s) => items)`.
4. Replace `createFocusWhen` as shown above.

### Docs

- README, GUIDE, SPEC, TUTORIAL, `V1_VS_V2.ja.md` and `llms.txt` / `llms-full.txt` describe the
  three prefixes, and every example opens dialogs, menus and popovers from its own button. Sample 13
  is now "Menu, popover, tooltip, collapse box" (its file name is unchanged).
- `llms.txt` said that changes inside arrays do not draw. Since `2.0.0-alpha.47`, an array placed
  directly in the state is tracked like an object (`s.items.push(x)`, `s.items[0] = x`).

### Size (gzip, min)

Core unchanged (5,363 bytes). `ricdom/ui` 27,429 → 26,900 (`trigger` and `createFocusWhen`
removed, the popover's `openAt` shared with the menu, the development warnings added),
`ricdom/md-editor` 5,893 → 5,884.

## [2.0.0-alpha.47] — arrays in the state are tracked like objects, and the splitter moves with a finger

From the migration reports of App-K, App-L and App-B (all moved to `2.0.0-alpha.46` with no
problem in the migration itself), and from a test in which an AI wrote a sudoku game.

### Changed

- **An array placed directly in the state is tracked like an object placed there.**
  `s.values[i] = n`, `s.values.push(n)`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`,
  `fill`, `copyWithin` and `s.values.length = 0` now draw. Until `2.0.0-alpha.46` nothing inside an
  array was tracked, and the development build warned `changing an array in place is not tracked`.
  There is now one rule: `s.x = …` and `s.x.y = …` are tracked. Two levels in
  (`s.users[i].name = …`, a board of rows `s.grid[r][c] = …`) is still not tracked, and the
  development build warns as before. The elements are the objects you put there: `indexOf`,
  `includes` and `===` work with them.
- What this changes for an app that showed no warning: the screen is the same. Reading a large array
  placed directly in the state goes through a Proxy, about 70 ns more per element in Chromium
  (about 7 ms for 100,000 elements read once per draw); put such an array under `ignore`, or one
  level deeper (`s.chart.points`). `structuredClone(s.values)`, `postMessage` and Electron IPC
  now refuse `s.values` in the production build too; read from the object you passed to
  `createApp`, or copy it (SPEC §3).
- A value read from the state and put into something placed directly in the state
  (`s.history.push(s.current)`, `s.user.best = s.current`) is stored as the original object in the
  production build too. Before, the object passed to `createApp` could end up holding a Proxy, and
  `structuredClone` of it threw.
- An option for the depth of tracking (`createApp(…, { reactiveDepth })`) was measured and not
  added. Wrapping the elements of an array breaks `indexOf` and `===` on them, and the same line of
  code would work or not depending on an option set elsewhere.

### Fixed

- **A component's children are replaced when you give an empty child.** `s.box([])`,
  `s.box(items)` with `items = []`, `s.box(null)`, `s.box({ children: [] })` and
  `s.box.children = []` now empty the component, at a draw and outside `render` alike. Until
  `2.0.0-alpha.46` they were ignored without a warning, and the previous children stayed (for example
  the items of an open menu whose row had been removed), although the documents said that children
  you give replace the old ones. Writing no child (`s.box()`, `s.box({ open: true })`) keeps the
  children, as before. A spread of an empty array is no argument in JavaScript (`s.box(...[])` is
  `s.box()`), so pass a list that can become empty as the array, or as a function `(s) => items`.
  Reported by App-B.
- **The border of `createSplitter` can be dragged with a finger or a pen.** It listened to mouse
  events only, so on a touch screen it did not move (also in earlier versions). It now uses
  pointer events, and the border has `touch-action: none`, so the browser does not take the drag
  for a scroll. A drag starts with the left mouse button only, and ends on `pointerup` or
  `pointercancel`. If your tests drag the border with `mousedown` / `mousemove` / `mouseup`
  events made in JavaScript, use `pointerdown` / `pointermove` / `pointerup` (real mouse input,
  such as Playwright's `page.mouse`, works as before).

### Docs

- The tracking rule (above) in README, the guide, the tutorial, SPEC §3, `llms-full.txt` §4 and
  §13, and `V1_VS_V2.ja.md`. Chapter 12 of the tutorial (the ToDo list compared with Vue) uses
  `push` and `splice` like the Vue version. Samples 06 and 12 use `push` and `reverse`.
- `llms-full.txt` §13: the theme check looked at `document.body`. The theme is on the app's
  element (`#app`), and it is applied at the next draw: wait for the attribute, or call
  `app.renderNow()` first.
- A function given as a prop or a child is called at every draw, also while the component shows
  nothing (a closed dialog) — SPEC rule 3, `llms-full.txt` §6 and §8, the guide. Keep costly work
  out of it. Returning `null` while a dialog is closed empties it during its closing animation.
- `llms-full.txt` §8: in the types of the `create…` components, every prop except `on…` can also
  be a function. Splitter: when `maxSize` is smaller than `minSize`, `minSize` wins.
- The tutorials said that the name stands for "Rich Control DOM". It is short for
  **Real-time Control DOM**.
- **`THIRD_PARTY_NOTICES.md` said that most bundled icons are original. That was wrong.** Of the
  36 icons, 23 derive from Feather (MIT) and 5 from Lucide (ISC); 8 are original. The chevron
  that `createAccordion` and `uiTweakPanel` draw is Feather's. The file now lists the origin of
  each icon, says how it was checked, and has the full license texts of Feather and Lucide.
  When you distribute an app, copy `THIRD_PARTY_NOTICES.md` together with `LICENSE` (the guide
  said it concerned `ricdom/icons` only).
- `npx ricdom-icon`: the notice comment at the top of the output now covers Feather and Lucide,
  and is also added for bundled icons that come from them (before, only icons fetched from
  Lucide got it). The line that lists them reads `// From Feather or Lucide: …`.

### Size (gzip, min)

Core 5,357 → 5,363 bytes (arrays tracked), `ricdom/ui` 27,296 → 27,429 (the splitter and the
children), `ricdom/md-editor` 5,806 → 5,893 (it carries its own copy of the mechanism for
children).

## [2.0.0-alpha.46] — props read and written like an object's, the theme as a component, messages in English, a board game

From the reports of three AIs that each wrote a reversi game with `2.0.0-alpha.45` and only
`llms-full.txt`. None of them wrote a wrong API name; the changes below are what they found hard.
Two of the three said that the theme is the one thing that does not follow the state. The answer
is not a rule for themes: the theme became a component, and the props of every component became
ordinary properties, so the theme is changed like everything else.

### Changed (breaking)

- **The props of a component are read and written like the properties of an object.**
  `s.dlg.open = true` opens a dialog, `s.dlg.open` reads it, `s.tabs.value = 'b'` switches tabs.
  An assignment is the same as calling the component with that prop outside `render`
  (`s.dlg({ open: true })` still works): the component asks for a new draw, and `onOpenChange`
  gets `{ reason: 'api' }`. `s.dlg.children = […]` replaces the content, `delete s.dlg.returnFocus`
  removes a prop.
  - **`.props` is gone.** Write `s.dlg.open` for `s.dlg.props.open`, and `{ ...s.dlg }` for a copy
    of all of them.
  - **The `bind…` helpers work on components**: `bindSelect(s.tabs, 'value', { options })`.
  - **A prop given as a function reads as its value**: with `value: (s) => s.page`, `s.tabs.value`
    is the page, not the function. `on…` handlers read as functions.
  - **Wrong names are reported**: in the development build, a name the component does not have
    (`s.dlg.opne = true`) logs a warning with the names it has, and assigning to a method
    (`s.toast.show = …`) logs an error. Before, `s.dlg.open = true` only told you that it did
    nothing.
  - **A copy, `{ ...s.dlg }`**: the props you gave, and the values the component changes by
    itself — those with an `onXChange` (`open` of dialog, popup, dropdown and splitter; `size` of
    splitter; `value` of tabs and accordion; `openFolders` of the tweak panel) — which are there
    from creation. A prop that was not given is not there, even when the component has a default
    for it (`createTheme()` lists nothing and draws `light`); `''` is a value that was given.
    Functions are evaluated, `on…` stay functions; no children, no methods. A shallow copy, fixed
    at the time it is taken: an array in it is the component's own, so changing it in place
    changes the component without a draw.
  - **Several props at once**: `s.dlg({ open: true, title })` and
    `Object.assign(s.dlg, { open: true, title })` both draw once and call `onOpenChange` once; the
    call stores every prop before `onOpenChange`, `Object.assign` assigns them one by one.
  - **Components stay out of `JSON.stringify(app)`**, as before: loading saved data with
    `Object.assign(app, saved)` would otherwise replace them. To save what a component holds, save
    `{ ...app.theme }` and load it with `Object.assign(app.theme, saved)`.

- **The theme is a component: `createTheme({ palette, density, fontSize, vars })` in the state.**
  It themes the app: the element it is mounted on, and its dialogs, menus, toasts and tooltips
  (the auto portal, and the app's container inside `portalTo`). It does not touch `document.body`,
  so two apps on one page keep their own themes. `s.theme.palette = 'dark'` and
  `bindSelect(s.theme, 'palette', …)` change it. It is not drawn. Not given, `palette`, `density`
  and `fontSize` are drawn as `'light'`, `'comfortable'` and `'md'`. Removing it (`app.unmount()`, `delete app.theme`, assigning another
  theme) puts back the inline `--ric-*` / `color-scheme` properties and the `data-ricdom-theme`
  attribute that the element had before. A second `createTheme` in the same app logs an error.
  The page around the app's element is not painted: give the element the size of the page, or call
  `applyTheme(document.body, …)` for a page shell.

- **`applyTheme(el, { palette, density, fontSize, vars })`**, for an element no app owns, takes the
  same props as `createTheme`. `theme` is now `palette`, and a variable object goes in `vars`
  (`applyTheme(el, { theme: createTheme('light', overrides) })` →
  `applyTheme(el, { palette: 'light', vars: overrides })`). An option it does not have, such as
  `theme`, is reported in the development build. Its warning for a wrong name starts with
  `ricdom: theme:`. A call with the same options writes nothing: `data-ricdom-theme` was rewritten
  at every call, which a `MutationObserver` saw.

- **`Host.roots`**, for your own components: the elements the app draws into (its target, and its
  container inside `portalTo`). With `portalTo`, `app.refs` collects only the refs in the app's own
  container, not those that other apps draw into the same element.

- **The development build no longer wraps a function found in the state.** Assigning to a property
  of a function (`s.cfg.validate.extra = 1`) is not followed by a draw, in either build; only the
  development build used to say so, and only at the second level. A function read from the state
  is now the same function in both builds.

- **Every message is in English and starts with `ricdom: `.** Most errors and warnings were in
  Japanese, while the documents are in English, and three prefixes were in use (`RicDOM:`,
  `RicDOM UI:`, `ricdom:`). Every message (about 60), the help of `ricdom-icon` and the errors of
  `svgToDescriptor` were rewritten. A test or a log filter that looked for the old text or for
  `RicDOM UI:` has to be changed; pick the messages by the prefix `ricdom: `.

### Removed

- `createTheme(base, overrides)` that returned variables (the name is now the component),
  `createDensity`, `createFontSize`, `exportTheme`, `exportSettings` and the types
  `ApplyThemeOptions` and `ExportedSettings`. Use `vars` to change variables, and the state
  (`{ ...s.theme }`) to save the user's choice. SPEC §8 has a table from the old forms to the new.

### Added

- **Sample 17, a board game** (`examples/17-board-game.html`): reversi with stones that turn over. The
  64 squares stay in the page and only their classes change, so CSS transitions do the animation; the
  next move waits for `getAnimations()` of the board instead of a timer that repeats the CSS durations.
  `llms-full.txt` has the same recipe in §10 (Animation). Two of the three reports had worked around
  this with `setTimeout`.

### Docs

- SPEC §6 (reading, writing and copying the props of a component), §7 (`portalTo` and the theme),
  §8 (the theme component), the guide, the tutorials, the READMEs, `llms.txt`, `llms-full.txt` and
  its examples, and every sample use `s.x.open = …` and `createTheme` in the state. Sample 02's box
  with its own theme is a second app; sample 11 shows that a dialog drawn into `portalTo` keeps its
  app's theme.
- `llms-full.txt`: the table "Messages and causes" quotes the English messages.
- `llms-full.txt` §4 still said `app` in `setup` (removed in `2.0.0-alpha.45`). It now says which one to use: functions that run during a draw use their `s`, because the first draw happens inside `createApp`, before `app` exists; functions that run later may use either. The file says where
  its own fixed copy is (`https://cdn.jsdelivr.net/npm/ricdom@<version>/llms-full.txt`) and not to
  combine it with material for another version. Test with the files without `.min` until the
  console shows no `ricdom:` message, then switch to `.min`. Where the CDN cannot be reached, take
  the files from the npm package; a clone of the repository has no `dist/` until it is built.
- README: the link to `llms-full.txt` on the site is the latest version; the link to the copy fixed
  to one version is next to it.

### Size (gzip, min)

The English text is shorter than the escaped Japanese: core 5,585 → 5,350 bytes, `ricdom/ui`
27,002 → 26,592, `ricdom/md-editor` 5,665 → 5,480. Then the props as properties and the theme
component: core 5,350 → 5,357, `ricdom/ui` 26,592 → 27,296, `ricdom/md-editor` 5,480 → 5,806.

## [2.0.0-alpha.45] — one notation for the components that keep state

The components made by a `create…` function are now written the same way when you make them, change
them and draw them, and they are registered by putting them into the state. **The old notation is gone**
(`setup`, `app.use()`, the methods `open()` / `close()` / `isOpen()` / `getValue()` / …, the `defaultX`
props). An app that uses any `create…` component has to be changed; the table below lists every change.

The aim is that the API can be derived from a few rules instead of being remembered:

1. **Put the component on the first level of the state.** That registers it.
   `createApp('#app', { dlg: createDialog({ title: 'Settings' }, 'Body') }, (s) => s.dlg())`
2. **Make, change and draw are the same call, `f(props?, ...children)`.** Make: `createDialog(props, ...children)`.
   Draw, in `render`: `s.dlg()`. Change, anywhere else: `s.dlg({ open: true })`. Read: `s.dlg.props.open`.
3. **A value stays as it was when you gave it; a function `(s) => …` is called at every draw.** This holds
   for every prop except the `on…` handlers, and for the children.
4. **When the user changes something, the component changes its own prop and calls `onXChange(next, detail)`.**
   `detail` is an object, the same for every component: `detail.reason` is `'user'`, or `'api'` when your
   code changed the prop.

**Updating an app**

1. Load the development build (`ricdom.iife.js` and `ricdom-ui.iife.js`, or your bundler's development
   mode). It warns about `setup`, about every old prop name, and about a component that is not in the
   state. TypeScript reports the old names as errors.
2. Change the code with this table. `x` is the key under which the component is in the state.

| Up to alpha.44 | From alpha.45 |
|---|---|
| `let dlg;` … `createApp(t, state, render, { setup: (app) => { dlg = app.use(createDialog()); } })` | `createApp(t, { …, dlg: createDialog({ … }, …) }, render)` |
| `app.use(part)` after the start | `app.key = part`. `delete app.key` disposes it |
| settings at every draw: `dlg({ title: 'T', actions: […] }, body)` | settings when it is made: `createDialog({ title: 'T', actions: […] }, body)`; draw with `s.dlg()` |
| content that shows state, given at draw | give a function: `createDialog({ title: (s) => s.name }, (s) => bindInput(s, 'name'))` |
| `dlg.open()` / `dlg.close()` / `dlg.isOpen()` | `s.dlg({ open: true })` / `s.dlg({ open: false })` / `s.dlg.props.open` |
| `dlg.open({ returnFocus: el })` | `s.dlg({ open: true, returnFocus: el })` |
| `menu.close()`, `dd.close()`, `menu.isOpen()` | `s.menu({ open: false })`, `s.menu.props.open` |
| `tabs.getValue()` | `s.tabs.props.value`; to switch: `s.tabs({ value: 'b' })` |
| `split.getSize()`, `split.isOpen()`, `split.toggle()` | `s.split.props.size`, `s.split.props.open`, `s.split({ open: !s.split.props.open })`; to set a size: `s.split({ size: 320 })` |
| `acc.isOpen(key)`, `panel.isOpen(path)` | `s.acc.props.value.includes(key)`, `s.panel.props.openFolders.includes(path)` |
| `defaultOpen`, `defaultValue`, `defaultSize` | `open`, `value`, `size` when it is made |
| your state decides: `open: s.shown, onOpenChange: (next) => { s.shown = next; }` at draw | `open: (s) => s.shown, onOpenChange: (next) => { app.shown = next; }` when it is made |
| accordion `open: { a: true }`, `defaultOpen`, `onOpenChange(next, key)` | `value: ['a']` (array of the open keys), `onValueChange(next, { key })` |
| tweak panel `open: { 'a.b': true }`, `defaultOpen`, `onOpenChange(next, path)` | `openFolders: ['a.b']` (array of paths), `onOpenFoldersChange(next, { path })` |
| dialog `onOpenChange(next, reason)` | `onOpenChange(next, { reason })` |
| `toast.show(msg, { type: 'error' })` | `s.toast.show(msg, { variant: 'error' })` |
| types `UsePart`, `DialogOpenOptions`, `ToastType` | `Part`, (none), `ToastVariant` |

Nothing changes for `uiButton` and the other `ui…` functions, `bind…`, tags, `component`, state and keys.
`createToast()` and `createFocusWhen()` still take no arguments; only where they live changes
(`{ toast: createToast() }`, `s.toast.show(…)`).

### Added

- **`trigger` for `createDialog`**, as for popup and dropdown: `createDialog({ trigger: uiButton('Edit'), … })`
  draws the button where you draw `s.dlg()`, and the button opens the dialog.
- **One tooltip for many targets.** A tooltip remembers `content` and `placement` for each place where it is
  drawn: `s.tip({ content: 'Save' }, saveButton)`, `s.tip({ content: 'Copy' }, copyButton)`. Before, every
  place showed the content that was drawn last.
- **`s.split({ size })`** sets the size of a splitter from your code, for example a size that was saved.
- `createApp` warns in the development build about an option it does not know (`setup`), and logs an error
  for a `portalTo` that is not an element (it then uses its own portal instead of throwing).
- **The development build warns when a dialog, popup or dropdown is opened but `render` does not draw it**
  (`s.dlg()` is missing). Before, the dialog stayed invisible and a popup opened by `openAt()` showed an
  empty menu, without a message.
- **Defaults are in `props` from the moment the component is made**: `createDialog().props.open` is `false`,
  `createSplitter().props.size` is `240`, `createTabs({ items }).props.value` is the key of the first item.
- **The second argument of every `onXChange` is one object, `detail`.** `detail.reason` says what changed
  the value: `'api'` for your code, `'user'` for the user. A dialog names what was used in place of `'user'`:
  `'trigger'`, `'close-button'`, `'escape'`, `'overlay'`. An accordion adds `detail.key`, a tweak panel
  `detail.path`, for the item that was pressed. Before, the second argument was a string that meant a
  reason for a dialog, a key for an accordion and a path for a tweak panel, and tabs, splitter, popup and
  dropdown had none; an accordion item with the key `'api'` could not be told from a change by your code,
  a dialog opened by its `trigger` reported `'api'`, and a popup made with `open: true` reported no reason.
  A handler that compares the second argument with a string (`reason === 'escape'`) must read
  `detail.reason` now; nothing can warn about that.

### Changed

- **`app.unmount()` removes what the app drew**, from the target and from the portal. Before, the elements
  stayed in the page: an open dialog kept covering the page with nothing left to close it.
- **`portalTo`: the app draws into a container of its own inside the element you give.** The element may
  have other content, and several apps can share one element. Before, content that was already in the
  element made the app draw nothing there.
- `popup.openAt()` accepts `ev.currentTarget` without a cast in TypeScript (`null` logs an error and opens nothing).
- `use` is an ordinary state key now. The reserved keys are `render`, `renderNow`, `nextRender`, `unmount`, `refs`.

### Fixed

- **Splitter: several arrow keys within one frame moved the border by one step only**, when the size was
  held by the app. Each key press now starts from the size after the previous one, in every way of holding
  the size. (Reported by a consumer app.)
- **A function given to a DOM property** (`uiButton({ disabled: (s) => s.busy })`) made the property true
  without a message. The development build now warns and sets nothing, as it did for attributes.
- **Tweak panel: editing a value inside a folder logged "…再描画が発火されませんでした"** in the development
  build, although the panel had asked for the redraw. A component that asks for a redraw now clears that
  pending warning, as `renderNow()` does. (Also in alpha.44 and before.)
- **`toast.show()` on a toast that is not in the state did nothing, silently.** It logs the same error as
  the other components. Unknown options of `show` are reported in the development build.

### Limits that remain

- `open` of `createPopup` and `createDropdown` takes a value, not a function: a menu closes itself (a click
  outside, Escape, scrolling, choosing an item, another menu) and reports it with `onOpenChange`. A function
  is a type error and a warning in the development build.
- A collapse box that is drawn at several places needs a `key` at each place.
- Tabs whose `items` is a function: `props.value` is `undefined` until the tabs are drawn once, when no
  `value` was given (the first item is known only with the state).
- TypeScript: a function prop that reads `app` (`value: () => app.tab`) makes the type of `app` circular
  (TS7022). Read the state from the argument instead (`value: (s) => s.tab`). Handlers (`on…`) may use `app`.

### Documentation

- README, tutorial, guide, SPEC, the 16 samples, `llms.txt` and `llms-full.txt` use the new notation only.

### Size (gzip, minified)

- core: 5,335 → 5,585 bytes. `ricdom/ui`: 26,500 → 27,002. `ricdom/md-editor`: 5,301 → 5,665
  (it carries its own copy of the mechanism that the components share).

## [2.0.0-alpha.44] — keyed elements that stay are not moved

No names change. Apps do not have to be changed.

### Fixed

- **A keyed element was taken out of the document and put back when a sibling before it disappeared.**
  The element stayed the same, but its scroll position went back to 0, it got `blur` / `focusout`, and a
  text composition (IME) in it was committed. Removing one row of a keyed list did this to every row after
  it. Removed siblings are now taken away first, and the ones that stay are not moved. Present since
  2.0.0-alpha.0. (Reported by a consumer app: a `<textarea>` below an error message that disappears.)
- **A row that moved towards the end made the rows it passed move instead.** Moving the first row of a keyed
  list to the end moved every other row. Now only that row moves. Which nodes a render moves is listed in
  SPEC §2.2.
- **With the same `key` and another tag, the previous element was reused.** A `<div key="x">` that became
  `<span key="x">` stayed a `<div>` and only got the new attributes and children. Now a new element is
  built, as the documentation said and as siblings without a `key` always did. If you put the tag into the
  key to get this (`key: 'body-' + tag`), you can take it out again.

### Documentation

- SPEC §2.2 says which elements a render moves, and what a browser resets when an element is moved.
  `llms-full.txt` §5 has the short form.

### Size (gzip, minified)

- core: 5,276 → 5,335 bytes. `ricdom/ui` and `ricdom/md-editor` are unchanged.

## [2.0.0-alpha.43] — the same names in every component

The components that are registered with `app.use()` now use the same names for the same things, and all
settings are passed in the same place. **The old names are gone.** An app that uses any of these
components has to be changed; the table below lists every change.

**Updating an app**

1. Load the development build (`ricdom-ui.iife.js`, or your bundler's development mode). It logs one
   warning for each old name, with the names that exist. TypeScript reports them as errors.
2. Change the code with this table. `part` is what `app.use(create…())` returns.

| Component | Up to alpha.42 | From alpha.43 |
|---|---|---|
| all | `create…({ … })` | `create…()`; the settings go to `part({ … })` in `render` |
| `createDialog` | `triggerChildren: 'Edit'`, `triggerVariant` | a button of your own: `uiButton({ onclick: () => dlg.open() }, 'Edit')` |
| | `onClose: (reason) => { s.open = false; }` | `onOpenChange: (next, reason) => { s.open = next; }` |
| `createPopup` | `trigger: { icon, label, ghost: true, size }` | `trigger: uiButton({ variant: 'ghost', size }, icon, label)` |
| `createDropdown` | `label`, `icon`, `ghost` | `trigger: uiButton({ variant: 'ghost' }, …)`, or `trigger: 'Filter'` |
| | `chevron: true` | write the arrow into the button: `trigger: 'Filter ▾'` |
| `createTabs` | `active`, `defaultActive`, `onChange` | `value`, `defaultValue`, `onValueChange` |
| | `tabs.active()` | `tabs.getValue()` |
| `createAccordion` | `items: [{ id, title, children }]` | `items: [{ key, label, children }]` |
| | `onToggle: (id, next, map) => { s.open = map; }` | `onOpenChange: (next) => { s.open = next; }` (second argument: the key) |
| | `createAccordion({ defaultOpen })` | `acc({ defaultOpen })` |
| `createCollapseBox` | `visible` | `open` |
| | `createCollapseBox({ direction: 'v', duration, easing })` | `box({ direction: 'vertical', duration, easing })`; `'h'` is `'horizontal'` |
| `createSplitter` | `split({ side, main })` | `split({ side }, main)` |
| | `createSplitter({ side: 'left', size, min, max, collapsible })` | `split({ placement: 'left', defaultSize, minSize, maxSize, collapsible })` |
| | `createSplitter({ onResizeEnd })` | `split({ onSizeChange })` |
| | `split.setSize(px)` | pass `size` |
| | `collapsed`, `onCollapseChange`, `split.collapsed()` | `open`, `onOpenChange`, `split.isOpen()`. **True and false are swapped** |
| `createTooltip` | `dir` | `placement` |
| `createTweakPanel` | `onToggle: (path, next, map) => …` | `onOpenChange: (next, path) => …`; `next` is the whole object |
| | `keys: { shadow: { open: true } }` | `defaultOpen: { shadow: true }` on the panel |
| `createScrollPane` | `createScrollPane({ follow, threshold })` | `pane({ follow, threshold })` |
| `createMdEditor` | `createMdEditor({ maxHighlightLength })` | `md({ maxHighlightLength })` |

Nothing changes for `uiButton` and the other `ui…` functions, `bind…`, `createToast` and `createFocusWhen`.

### Added

- **The same three props for every state**: `x`, `defaultX` and `onXChange(next)`. New through this are
  `defaultOpen` for dialog, splitter and tweak panel, and `size` for the splitter. `onXChange` is now called
  also when the component holds the state itself. SPEC §6.
- **`trigger` takes any button.** Until now some things could not be written, for example a disabled
  dropdown button. SPEC §10.3.1a.
- **The development build reports settings that would be ignored**: unknown names, values of the wrong
  shape, arguments of `create…()`, and a `value` or event handler passed to `bind…()`. SPEC §6.
- **`style` accepts a string** in JavaScript. It is turned into an object, and the development build shows
  that object once, because an object is the better way to write it. Until now a string threw an exception.
  The TypeScript types accept objects only, as before. SPEC §1.

### Changed

- `dropdown.isOpen()` and `popup.isOpen()` are false as soon as closing starts, not after the animation.
- The button of a dropdown is an ordinary `uiButton`. The classes `ric-dropdown__trigger…` and
  `ric-dropdown__chevron` are gone; `data-ricdom-role="dropdown-trigger"` stays.

### Fixed

- **`createMdEditor`: the editor looked blank after its elements were created again** (the same handle
  drawn in another place, or hidden and shown again, with the same text). The text was still in the
  textarea; the colored layer behind it was empty until the next keystroke. Present since `2.0.0-alpha.16`.

### Removed

- **Eight functions for internal use are no longer exported from `ricdom`**: `buildDomNode`,
  `patchChildren`, `createRenderScheduler`, `createReactiveState`, `normalizeNode`, `normalizeStyle`,
  `normalizeClass` and `isJsonEqual`. They were never part of the stable API.
- The types `PopupTriggerObject` and `Create…Options` of the components above. `TooltipDir` is now
  `TooltipPlacement`, `SplitterSide` is `SplitterPlacement`.

### Documentation

- The README links to the running samples at the top, and its examples are complete HTML pages (doctype,
  character set, viewport).
- `llms.txt` and `llms-full.txt` link to the samples and documents of their own version.
- **Passing state to `structuredClone`, `postMessage` or Electron IPC**: SPEC §3 said that a copy made with
  a spread is enough and that it always works in the production build. Neither is true. The section now has a
  table of what works in which build, and two ways that always work. The guide and `llms-full.txt` say the same.

## [2.0.0-alpha.42] — one way to call everything: `f(props, ...children)`

HTML tags, the components of `ricdom/ui` and your own components are now all called in the same
way. The tree is still made of plain objects, and writing those objects yourself still works.

**Updating an app**

- **In JavaScript, code that calls components in the old way keeps working**:
  `uiButton({ children: ['OK'] })` still shows the same content. One thing to look for:
  a component passed directly to `map`, as in `list.map(uiButton)`. `map` also passes the index
  and the array, and these are now children. Write `list.map((x) => uiButton(x))`. The development
  build (`ricdom-ui.iife.js`) warns about it.
- **In TypeScript, the old way is an error**, and the types are stricter (see "Changed"). Move the
  content out of the props: `uiButton({ variant: 'primary', children: ['OK'] })` becomes
  `uiButton({ variant: 'primary' }, 'OK')`.

### Added

- **`tags`: one function per HTML / SVG tag.** `const { div, button } = tags;` and then
  `div({ class: 'bar' }, button({ onclick: save }, 'Save'))`. The attributes can be left out, and
  arrays can be passed as children. Each call returns the plain object you would have written by
  hand. SPEC §1.1.
- **`component(render)`: makes a component of your own that is called in the same way.** `render`
  receives the props and the children separately. SPEC §1.2.
- **Types `AttrsOf<K>`** (the attributes of a tag, for the props of your own components),
  `KnownTag`, `ComponentFn`, `TagFn` and `Tags`.
- **Types of SVG attributes.** Until now most of them were missing (`cx`, `viewBox`, `d`, `fill`,
  `stroke-width`, …), so correct SVG was a type error. Drawing was not affected. SPEC §1.3.

### Changed

- **The content of a component is passed as arguments, not as `children`**: `uiButton`, `uiText`,
  `uiCheckbox`, `uiProgress`, `uiRow`, `uiCol`, `uiGrid`, `uiPanel`, `uiMdPre`, `uiCodePre`, the
  handles of `createDialog`, `createPopup`, `createDropdown`, `createTooltip`, `createCollapseBox`
  and `createScrollPane`, and `bindCheckbox(s, key, props?, ...children)`. Content that has a place
  of its own is still a prop (`actions`, `triggerChildren`, `side`, `main`, `items`, …). SPEC §6.
- **The props types of `ricdom/ui` no longer accept any key.** A component accepts its own props and
  the attributes of its element, so `uiButton({ varient: 'primary' })` is now an error.
- **Attribute types follow HTML.** Types only; what is written to the DOM is the same as before.
  - `for` instead of `htmlFor`, which type-checked but wrote a meaningless `htmlfor` attribute.
    Likewise `http-equiv` and `accept-charset`.
  - `aria-*` no longer accepts a boolean: `true` wrote `aria-expanded=""`, which is not a valid
    value. Write `'true'` / `'false'`. The same goes for `draggable` and `spellcheck`, for
    `translate` (`'yes'` / `'no'`) and for `autocorrect` (`'on'` / `'off'`).
  - `<form>` accepted any attribute name; misspelled ones are now errors.
  - `this` inside an event handler is no longer typed as the element. Use `ev.currentTarget`.
  - Newly accepted: lowercase names (`readonly`, `maxlength`), numbers for `min` / `max` / `step`,
    `null` to remove an attribute, and `list`, `form`, `sandbox`, `sizes`, `popovertarget`.

### Fixed

- **A `Map`, `Set`, `Date` or DOM element in the state threw a `TypeError` when one of its methods was
  called** (`s.picked.has(id)`). They now work as usual. A change made through a method is not
  tracked, as with arrays: assign a new one. SPEC §3.
- **Children in arrays nested more than one level deep silently disappeared.** Arrays are now
  flattened at any depth.
- **`uiCheckbox` and `uiProgress` drew an empty element when their only child was `false`** (as in
  `cond && 'text'`), which added a gap. `null`, `undefined` and `false` now all mean "no child".

### Added (documentation)

- **`llms-full.txt`: one file with everything an AI needs to write an app with ricdom**: every
  function, every component with its props, complete examples, common mistakes and how to test.
  `llms.txt` is the short entry. Both are in the npm package and on the docs site
  (<https://miyoshi-tec.github.io/ricdom/llms-full.txt>).
- The README shows how to load `ricdom/ui` from the CDN.

### Size

- Core 5,241 bytes gzipped (+197), `ricdom/ui` 26,603 (+22).
- With a bundler, importing only some components is much smaller: about 5 KB gzipped less, whichever
  you import (`uiButton` alone: 6,438 → 1,333 bytes). Until now the stylesheet text of every
  component came along with any import from `ricdom/ui`. It is now part of `injectStyles` and
  `buildStylesheet` only.

## [2.0.0-alpha.41] — documentation only: a docs site, a guide, and a safer way to run the icon command

No API was added, renamed or removed, and no code that runs changed: the distributed files
are those of `2.0.0-alpha.40` with the new version number. **If you install from npm, move to
this version**: `2.0.0-alpha.40` is being withdrawn from npm (see "npm" below).

### Fixed (documentation)

- **`npx ricdom-icon <name>` outside a project that has ricdom installed.** There, npm looks
  for a separate package called `ricdom-icon`, and that name is not ricdom's. The
  specification (§12) and the icon page now also give the form that works anywhere:
  `npx --package=ricdom@alpha ricdom-icon <name>`. Inside a project that has ricdom
  installed, `npx ricdom-icon` was and is correct.

- **Node.js version for building from source.** The README said 18 or newer; the build tools
  need 22.12 or newer. This is only about building ricdom itself: the published package and
  its `ricdom-icon` command still run on Node.js 18 or newer.
- **The guide no longer says that every snippet runs when pasted into an `.html` file.** Most
  of its code blocks are fragments written with `import`. The guide and the tutorial now start
  by saying which blocks are complete pages and how to run a fragment.
- **README: the status paragraph.** "API-complete" stood next to "an alpha may still rename or
  remove an API". It now says that the main features are in place and that the API can still
  change before `2.0.0`.

### Added (documentation)

- **README: where to start, and two rules to know first.** Three entry points (try it in your
  own HTML, add it to an existing app, move from RicDOM v1) and a short section with the two
  rules behind most "why did this not work" questions: state is tracked two levels deep, and
  components that keep state are registered with `use()`. CI now runs the README's code.
- **A documentation site**, built from this repository (`site/`, `examples/`, `docs/`): a
  landing page with a "Get started" section, the tutorial in English and Japanese, a guide,
  the specification, an icon browser and 16 numbered sample pages. Every page has a
  plain-HTML entry for readers that do not run JavaScript, and `?lang=en` / `?lang=ja` in the
  URL selects the language.
- **`docs/GUIDE.md`**, a practical guide: which way to load ricdom, components, themes and
  CSS, Electron, moving from RicDOM v1. **`docs/TUTORIAL.ja.md`**, the tutorial in Japanese.
  `docs/TUTORIAL.md` was rewritten as its English counterpart. The README points to all three.

### npm

- `2.0.0-alpha.40` is being withdrawn from npm. Its registry entry recorded the folder it
  had been published from; the package contents were not affected. From this version on, the
  package is published in a way that records no such path.

## [2.0.0-alpha.40] — a license line in every distributed file, no development comments in them, and one fix

**No longer on npm**: withdrawn after `2.0.0-alpha.41` was published (the reason is in that
version's "npm" section). Its git tag stays.

Mostly packaging and documentation. No API was added, renamed or removed. One line of code
that runs changed (the fix below). Nothing to change in an app; upgrading is optional.

### Fixed

- **A closing `createPopup` / `createDropdown` no longer handles keys** (reported by App-B).
  The body stays in the DOM until its closing animation ends (about 0.2 s), and its `keydown`
  listener stayed active for that time. If the chosen item opened an input and the user
  pressed `End`, `Home` or an arrow key right away, focus moved into the closing menu and the
  caret in the input did not move; `Escape` pulled focus back to the element that had opened
  the menu. The outside-click and scroll handlers already ignored a closing menu; the key
  handler now does too. Nothing changes while the menu is open.

### Changed

- **The distributed files no longer contain development comments.** Until now:
  - 12 CSS comments written inside the CSS templates went into `ricdom-ui.css` and into every
    file that carries the CSS, minified or not (minifying does not touch text inside a
    string). They were notes for maintainers.
  - The files that are not minified (ESM, CJS and the `.iife.js` development builds) kept
    more than 100 source comments, the ones the bundler happens to preserve.

  Now a build step removes them and `npm run check:package` verifies it for every file. What
  stays: the license line, `/* @__PURE__ */` marks (bundlers need them to drop unused code)
  and the `// src/…` lines that show which source file a part came from. Comments in the type
  definitions (`.d.ts`) stay as well: those are the descriptions your editor shows. The CSS
  rules are identical to `2.0.0-alpha.39` (compared mechanically, ignoring comments and
  whitespace), and the build compares each file before and after, minified, to prove that only
  comments were removed.
- The marker comment `/*! ricdom-ui */` at the top of the stylesheet is gone. It was never
  used for detection (that looks for the rules themselves). The license line marks
  `ricdom-ui.css`, and the injected `<style>` has `data-ricdom-role="styles"`.

- **Every `.js` and `.css` file in `dist/` starts with a one-line license notice**:
  `/*! ricdom 2.0.0-alpha.40 | MIT License | (c) 2026 Miyoshi Seisakusyo */`. Most apps copy
  only the `<script>` files into their own folder; until now a copied file did not say what
  it was or under which license. The `/*!` form is the one bundlers and minifiers keep. The
  full license text is still `LICENSE`, so copy that too when you distribute an app. The CSS
  injected at run time (`injectStyles()`) does not get the line.
- **Text files in the package use LF line endings.** In `2.0.0-alpha.39`, `LICENSE`, the two
  READMEs and `THIRD_PARTY_NOTICES.md` were published with CRLF (the package was built on
  Windows); `dist/` was already LF. A `.gitattributes` entry now fixes them, so the package no
  longer depends on the machine that builds it. If you compare your copy of `LICENSE` with
  the one in `node_modules`, re-copy it once.

### Repository

- **The git history of this repository was rewritten on `2026-12-07`.** The names of the
  applications that sent reports were replaced by placeholders (`App-A`, `App-B`, …) in
  comments, documents, commit messages and tag messages, and all commits now carry one author
  address. Every commit id and every `v2.0.0-alpha.N` tag object changed. Dates, the order of
  commits and the file names did not, and no line without such a name changed. For this
  version, the package built before and after the rewrite differs only in this file. Packages
  on npm are not affected. If you have a clone, run `git fetch --tags --force` and reset your
  branches, or clone again; a pin to an old commit id no longer resolves.

### Added

- **Tutorial §1, "Which way to load ricdom"**: a CDN to try it, your own copy (installed from
  npm) for an app people rely on — Electron, kiosks, intranet tools, sites with a strict CSP —
  and `import` where a bundler is already in use; with the practical notes that came out of
  eight apps moving to npm (copy with a script and test that the copies match, `LICENSE`,
  `--save-dev`, Electron without a bundler). It replaces the old advice to clone and build
  for offline use. Both READMEs point to it.
- **`CHANGELOG.md` is in the npm package** (`node_modules/ricdom/CHANGELOG.md`), so an app
  moving up from an older version can read what changed where it installed the package,
  without going to GitHub. The package grows from 278 kB to about 346 kB packed.
- An npm version badge in both READMEs.
- `npm run check:package` also checks the license line in every distributed `.js`/`.css`
  file (built from `package.json` and `LICENSE`, so a mismatch stops the publish), every file
  that `npm pack` would include (only expected locations and names, LF line endings, the same
  number of `dist/` files as the build produced), that the first heading of
  `CHANGELOG.md` is the version being published, and that no distributed `.js`/`.css` file
  contains a development comment.
- Unit tests: the version on every `npm install` line in the docs matches `package.json`;
  the new section exists and the READMEs link to it; the old offline advice is gone.

### Sizes

The license line adds about 50 bytes to each bundle; removing the CSS comments takes about
2,000 bytes off the ui bundle and the stylesheet. gzip -9, `2.0.0-alpha.39` → this version:
core IIFE 4,998 → 5,049 B (ceiling 5,200), ui IIFE 28,436 → 26,434 B, md-editor IIFE
4,869 → 4,925 B, `ricdom-ui.css` 7,700 → 5,630 B. Unminified `ui.js` 171 → 151 kB.

## [2.0.0-alpha.39] — the first version published to npm

Packaging and documentation only. The library code is the same as `2.0.0-alpha.38`; no API
was added, renamed or removed. (Versions up to `2.0.0-alpha.38` exist as git tags only.)

This version was withdrawn from npm on `2026-12-07`, after `2.0.0-alpha.40` was published:
its distributed files contained development comments that should not have been published.
Install `2.0.0-alpha.40` or later; the git tag remains.

### Changed

- **ricdom is on npm, under the `alpha` tag.** Install with `npm install ricdom@alpha`, or load a
  file from a CDN with the full version, for example
  `https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.39/dist/ricdom.iife.min.js`. A range such as
  `ricdom@2` does not match a pre-release, so it only starts to work with `2.0.0`.
  `package.json` sets `publishConfig.tag` to `alpha`, so a pre-release cannot be published as
  `latest` by mistake.
- **Source maps are no longer built or shipped.** The package shrinks from 43 files / 4.1 MB
  unpacked to 29 files / 1.1 MB (277 kB packed); 14 `.map` files made up the difference. The
  `//# sourceMappingURL=` line at the end of each bundle is gone as well, so copying a bundle
  somewhere without its map no longer makes browser dev tools report a missing file. To step
  through readable code, load `.iife.js` (or the ESM/CJS files), which are not minified.
- **README (English and Japanese), TUTORIAL and SPEC lead with the CDN and npm forms.** The
  clone-and-build steps moved to a "From source" section; they are still what the demo pages
  in `examples/` need.
- **Contact address.** `SECURITY.md`, `CODE_OF_CONDUCT.md` and the new "Author and contact"
  section of the README use `support@miyoshi-seisakusyo.jp`; `package.json` `author` carries
  the same address.

### Added

- `npm run check:package` (run by `prepublishOnly` and by CI after the build): every file that
  `package.json` points to exists, no source map is in `dist/`, the version baked into the
  bundles matches `package.json`, and the version and the publish tag agree (a pre-release
  needs its tag; a final release must not have one).
- A unit test that every CDN URL in README, TUTORIAL and SPEC names the version in
  `package.json`, and that no "not on npm yet" wording is left.

### Fixed

- `package-lock.json` still recorded the package itself as `2.0.0-alpha.0`.
- `SECURITY.md` linked to the v1 repository under its old name.

### Sizes

Only the source-map comment line is gone from each bundle. Core IIFE (gzip -9) 5,028 →
4,998 B (ceiling 5,200). ui IIFE 28,470 → 28,436 B. md-editor IIFE 4,900 → 4,869 B.

## [2.0.0-alpha.38] — not yet published

A core fix found through an application's report after it took in `2.0.0-alpha.36`
(`2026-11-17`). Only the core bundle changes; `ricdom/ui` and the md-editor are the same as in
`2.0.0-alpha.37`. No API was added, renamed or removed.

### Fixed

- **A render that reordered keyed siblings could send keyboard focus to `<body>`.** Keyed
  reconciliation moves DOM nodes with `insertBefore`, and a browser drops focus from an element
  that is moved (itself or an ancestor). Moving one row to the end moves every other row, so
  focus was lost even when the focused row had not logically moved. Reported for a row menu:
  choosing an item that re-sorts the list left focus on `<body>` after the menu closed.
  Each render now remembers `document.activeElement` before patching and focuses it again
  afterwards (`preventScroll`), but only if focus has fallen to `<body>` and the element is
  still in the document — focus that the app or a component moved on purpose during the
  render is kept, and an element the render removed is not focused again.
- **Text being typed in a moved row was overwritten by state.** The editing guard looked only
  at `document.activeElement`, which is no longer the input at the moment its row is moved. The
  guard now also treats the element that had focus when the render began as focused.

Measured in Chromium (5 keyed rows, focus on the third row's button): moving that row to the
top, moving the first row to the end, and reversing the list all kept focus (all three lost it
before). An input in a moved row keeps its text and caret position, and typing continues.

### Changed (behaviour you may notice)

- When a focused element's row is reordered, the element now gets `focus` / `focusin` again
  after the `blur` / `focusout` (and `change`, for an input with uncommitted text) that the
  browser fires for the move. Before, only the blur side happened and focus stayed lost.

### Sizes

Core IIFE (gzip -9) 4,958 → 5,028 B (ceiling 5,200). ui IIFE 28,469 B and md-editor IIFE
4,900 B unchanged.

## [2.0.0-alpha.37] — not yet published

A fix reported by an application after it took in `2.0.0-alpha.36` (`2026-11-17`). Only the
md-editor bundle changes; the core and `ricdom/ui` are the same as in `2.0.0-alpha.36`.

### Fixed

- **`createMdEditor` wrote a `console.error` for a code fence in a language highlight.js does
  not know** (`` ```unknownlang ``): once on the first render and again on every keystroke,
  because its mirror called `hljs.highlight()` and only caught the exception, while highlight.js
  logs before it throws. `2.0.0-alpha.36` added a `hljs.getLanguage()` check to `uiMdPre` and
  `uiCodePre`, but the editor's mirror has its own call and did not get it. It now uses the same
  check: an unknown language is shown uncoloured, a known one is coloured as before, and a
  `window.hljs` without `getLanguage` is tried as before.
  Verified with the real highlight.js 11.11.1 in Chromium: 1 error on render plus 1 per
  keystroke before, 0 after.

### Documented

- `select.textContent` now contains the selected label twice (the copy in
  `<selectedcontent>` and the option itself, since `2.0.0-alpha.30`); read the choice with
  `select.value` or `select.selectedOptions[0]`.

### Sizes

md-editor IIFE (gzip -9) 4,858 → 4,900 B. Core 4,958 B and ui IIFE 28,469 B unchanged.

## [2.0.0-alpha.36] — not yet published

Fixes found while writing the sample pages (including the two application-sized ones, a JSON
editor and an AI chat) and in a pre-freeze review of the public API (`2026-11-14`). No API was
renamed or removed.

### Fixed

- **`createTooltip` did not appear on keyboard focus.** It put `onfocus`/`onblur` on its wrapper
  `<span>`, but those events do not bubble and the focused element is the child, so tabbing to a
  button never showed its tooltip (hover only) although the spec said "hover or focus". The
  component now listens for `focusin`/`focusout` on `document` while registered.
- **`createTooltip`: `aria-describedby` was on the wrapper, not on the focused element**, so
  screen readers never announced the description. It is now put on the first element child (a
  value you set there is kept, the tooltip id appended); the wrapper keeps it only when the
  children are text.
- **`createTooltip`: `Escape` did nothing when the tooltip was shown by hover** (the handler was
  on the wrapper and needed focus inside). `Escape` now dismisses it however it was shown.
- **`createPopup`: arrow keys stopped in front of a natively `disabled` item** — the items after
  it could not be reached. `ArrowUp`/`ArrowDown`/`Home`/`End` now visit focusable items only;
  `aria-disabled="true"` items are still visited.
- **`dropdown.close()` / `popup.close()` dropped focus on `<body>`** when called from a button
  inside the body (the button disappears with the body). Focus now returns to the element that
  opened it; when focus is elsewhere, `close()` leaves it alone.
- **`createDropdown` label trigger with `chevron`: the text touched the chevron** ("Sort: name⌄").
  The label trigger now has the theme's `--ric-gap` between its children.

- **`createScrollPane`: while content kept arriving, a slow scroll away from the edge was pulled
  back.** In a chat with a streamed reply, one wheel notch or the arrow keys could not leave the
  bottom (measured: 0 of 6 attempts); only a large jump could. The pane measured "at the edge?"
  at render time and wrote the scroll position a frame later, so a scroll in between was
  overwritten, and steps smaller than `threshold` always counted as "at the edge". It now
  watches its `scroll` events and stops following on any movement away from the edge; scrolling
  back to within `threshold` resumes.
- **`uiTextarea` `autoResize` did not follow a value changed from state.** A chat input emptied
  after sending a three-line message stayed three lines tall (81px instead of 39px) until the
  next keystroke; a long initial value was not grown at all. `autoResize` now uses CSS
  `field-sizing: content` (class `ric-textarea--auto`, `min-height`/`max-height` from
  `minRows`/`maxRows`), so the height is right however the value changes. Browsers without
  `field-sizing` (Chromium before 123) keep the script path, on `input` only. The manual resize
  handle of an `autoResize` textarea is gone (`resize: none`).
- **`uiMdPre` / `uiCodePre` with highlight.js: an unknown language name logged a
  `console.error` on every render** (highlight.js logs before it throws), including every
  partial name of a fence that is still being streamed. They now ask `hljs.getLanguage()` first.
- **`createCollapseBox` opened with no content hid content added within 700ms.** With a measured
  size of 0 no transition runs, so the box waited for its safety timer with `height: 0px`. It is
  now open at once when there is nothing to animate.
- **`createTabs`: tabs that did not fit ran out of their container** (and were clipped inside a
  dialog). The bar now wraps; nothing changes when the tabs fit.

### Added (types and packaging; nothing changes at runtime)

- `ricdom/ui` exports the types `UiButtonSize` and `PopupTriggerObject` (they were the types of
  public props but could not be imported by name). `ricdom/md-editor` exports
  `CreateMdEditorOptions`.
- `package.json` `"sideEffects": ["**/*.css"]` (was `false`): a bundler may no longer drop
  `import 'ricdom/ui.css'` as side-effect free.

### Changed (documentation in the published types)

- JSDoc comments, which appear in `.d.ts` and in editor tooltips, no longer carry development
  history (alpha numbers, design-document sections, names of the apps that reported an issue,
  v1 file names). 81 blocks in 29 files; the history moved to ordinary `//` comments. No code
  token changed (verified by re-printing each file's syntax tree without comments).
- Two JSDoc blocks sat on the wrong declaration (`warnIfStylesMissing`, `inferTweakType`).

### Documentation

- SPEC corrections: `uiButton` `'link'` **does** honor `size` (the table said it ignores it;
  neither v1 nor v2 ever did — now covered by a test); `uiCodePre` follows the theme's
  `--ric-code-bg` (the table said "always dark"); two wrong cross references; the intro and
  contents now list `ricdom/md-editor`.
- SPEC additions (existing behavior, previously unwritten): `bindRadiobutton`/`bindColor`;
  `uiTextarea` `autoResize` recomputes on `input` events only; `uiRange` (wheel) and `uiColor`
  (rgba mode) pass `oninput` a minimal `{ target: { value } }` object; `uiRow` centers its
  children and does not wrap; `toast()` need not be called in `render`.

### Tests

- New `tests/browser/uiTooltip.test.ts` (8, real `Tab` and real hover); popup disabled-item
  navigation; dropdown `close()` focus (2) and chevron gap; `'link'` + `size`. All red first
  except two guards. The jsdom tooltip test dispatched a synthetic `focus` on the wrapper — a
  path no browser takes — which is how the bug went unnoticed; it now dispatches `focusin` on the
  child.
- Scroll pane (6, scrolling between the measurement and the write, 40px steps, resuming,
  shrinking content, `follow: 'top'`), textarea (6, heights compared with rows × line height +
  padding + border), collapse box (4), tabs (3), highlight.js (4, with a stand-in that logs and
  throws like the real one). All red first except guards.
- 744 unit and 261 browser tests pass (3 consecutive full browser runs).

### Sizes

- `dist/ricdom.iife.min.js` 4,958B gzip (unchanged). `ricdom-ui.iife.min.js` 27,749 → 28,469B.
  `ricdom-md-editor.iife.min.js` 4,729 → 4,858B (it bundles `uiTextarea`).

## [2.0.0-alpha.35] — not yet published

Two fixes to the text shown in the closed box of `uiSelect` (`2026-11-14`). The first was found
by the owner on the sample site; the second is the known limit of `2.0.0-alpha.30`, fixed in the
core on the owner's decision.

### Fixed

- **A page rule for `button` changed the text shown in a `uiSelect`** (since `2.0.0-alpha.30`).
  The select's inner `<button>` (the container for `<selectedcontent>`) draws nothing, but
  inherited properties passed through it: with `button { font-size: 1.2rem; }` on the page, the
  selected text in the closed box — and only that text — was drawn at 1.2rem (sample
  `01-hello`: 19.2px instead of 12.8px). The same happened with font family, weight, color,
  letter spacing, text transform and cursor, and with stronger selectors such as
  `.toolbar button`. ricdom-ui now pins that button with
  `all: unset !important; display: contents !important`; the shown text inherits from the
  `<select>`. To style the shown text on its own, target `.ric-select selectedcontent`.
- **A focused `<select>` did not show a label change of its selected option** (the known limit
  documented in `2.0.0-alpha.30`; typical case: a language picker that translates its own option
  labels kept the previous language in the closed box until focus left). **Core change**: after
  patching a `<select>`'s children, where `value` is not re-assigned (the select has focus, or
  the node has no `value` key), ricdom compares `<selectedcontent>` with the selected option and,
  only if they differ, assigns `selectedIndex` to itself — which makes the browser copy again
  and changes nothing else. The selection is not moved (also with duplicate `value`s), no event
  fires, focus and an open list are left alone, and a render that does not change the selected
  option's content assigns nothing. `multiple` selects and browsers without `<selectedcontent>`
  are skipped. This also covers a hand-written `<select>` with `<selectedcontent>` and no
  `value` key, which did not follow a label change at all. SPEC §2.6 / §10.1.

### Tests

- `tests/browser/uiSelectOverflow.test.ts` 7 → 16 (all new cases red first): page `button` rules
  by element name and by stronger selectors, styling through `selectedcontent`; label change
  while focused, no assignment when nothing changed (counted), the user's own not-yet-committed
  choice is kept, duplicate `value`s, an open list being navigated by keyboard, a select without
  `value`, `multiple`.
- `uiButtonVariant` asserted a resting background while the pointer left by an earlier test file
  could be over the button (`:hover` color, 1–2 failures in 4 full runs once the file order
  changed; passes alone). New helper `tests/_helpers/pointer.ts` `parkPointer()`.
- 740 unit and 229 browser tests pass (6 consecutive full browser runs).

### Sizes

- `dist/ricdom.iife.min.js` 4,877 → 4,958B gzip (+81B, ceiling 5,200B). `ricdom-ui.iife.min.js`
  27,737 → 27,749B.

## [2.0.0-alpha.34] — not yet published

Internal refactoring (`2026-11-14`, owner-approved). No API or behavior change.

### Changed (internal)

- **`createPopup` and `createDropdown` share one implementation of opening and closing**
  (`src/ui/internal/floatingMenu.ts`). They already shared the position math and the "one open
  at a time" registry, but each kept its own copy of the open/closing/measuring state, the
  `Escape` handler, the outside-`pointerdown` and scroll dismissal, the `document` listener
  bookkeeping and the measure-then-place sequence — ten functions with the same names. alpha.12
  (light dismiss) and alpha.28 (close on scroll, height limit) each had to be written twice.
  The components now keep only what they draw and what is specific to them (the popup's arrow-key
  navigation and `openAt` entry point, the dropdown's label-width minimum).
- `popup.ts` 513 → 326 lines, `dropdown.ts` 284 → 158, the shared module 283 (most of it
  comments). The ui bundle shrinks by 127B gzip (27,864 → 27,737).

### Tests

- No test was changed: the existing 740 unit and 220 browser tests pass as they are, including the
  13 browser test files that exercise popups and dropdowns (placement, flipping, light dismiss,
  scroll dismissal, height limit, row menus, focus return, exclusivity, top layer, z-order).

## [2.0.0-alpha.33] — not yet published

Requested by App-O (`2026-11-14`): a progress bar for computations that take seconds to
minutes. ricdom-ui had no progress, meter or spinner component.

### Added

- **`uiProgress(props)`** — a stateless progress bar (`ricdom/ui`).
  `value` is 0–1 (clamped); omit it, or pass `null`/`NaN`, for an indeterminate bar. `label` says
  what is happening, `children` is an optional detail line under the bar (elapsed time, …),
  `action` an optional control at the bottom right (a cancel button), `showPercent: false` hides
  the number, `barLabel` names the bar for screen readers when `label` is not a string.
  - Drawn by ricdom-ui, not a `<progress>` element, so the look, the indeterminate animation and
    `prefers-reduced-motion` behave the same everywhere: the indeterminate fill slides; with reduced
    motion it stays still and the track is filled at half opacity.
  - Accessible as a WAI-ARIA `progressbar` (`aria-valuenow` 0–100, absent when indeterminate). The
    label is a `role="status"` live region; the percentage is `aria-hidden` and outside it, so a
    screen reader is not interrupted on every step; the detail line is not announced.
  - Colors follow the theme (`--ric-color-accent` on `--ric-color-border`); override with
    `--ric-progress-bar` / `--ric-progress-track`.
  - SPEC §10.1 FACT.

### Not added (decided with the owner)

- **A built-in clock** (elapsed / remaining time updated inside the component). ricdom re-renders
  an app as a whole, so a self-ticking component would cost what a one-line `setInterval` in the
  app costs, and the estimate rule is app-specific. Pass the text as `children`. Revisit on
  feedback from using `uiProgress`, or a second app asking.
- **`createCarousel`** (the other half of the request). One app, already working there as an
  app-side component through `app.use()`, and its two open design questions (relation to
  `createTabs`, how hidden slides are rendered) are not settled. If a second app needs sliding
  panels, design it as a panel mode of `createTabs` rather than a separate component.

### Tests

- `tests/ui/progress.test.ts` (8 cases): percentage, clamping and rounding, indeterminate, live
  region and `aria-hidden`, accessible name, optional rows, rest props.
- `tests/browser/uiProgress.test.ts` (4 cases): fill width follows `value`; theme colors and the two
  override variables, including the dark theme; indeterminate animation and its reduced-motion
  form (emulated through CDP); nothing overflows in a 180px-wide container.

## [2.0.0-alpha.32] — not yet published

An audit instead of waiting for reports (`2026-11-14`, owner-approved). alpha.24, 25, 29, 30 and
31 each fixed one place where a component's look was only the browser's default. This release
rendered every component, compared each element's computed style with a bare element of the same
tag and with a neutral `<div>`, and fixed what that turned up.

### Changed

- **Form controls follow the page's font weight, font style and letter spacing**, as they already
  did for the font family. The user-agent stylesheet resets these on `<button>`, `<input>` and
  `<textarea>`, so a `letter-spacing` or weight set on `<body>` reached ricdom-ui's text but not
  its controls; a `base-select` `<select>` does inherit letter spacing, so an input and the
  select beside it differed. Components that choose a weight keep it (`.ric-button`, accordion
  and tweak folder headers, the active tab). `line-height`, `text-transform`, `text-indent`,
  `text-align`, `text-shadow` and `word-spacing` are deliberately left alone. SPEC §10.1.
  **Visible** only in apps that set one of these on an ancestor.
- The eleven rules for native text controls now share one rule (`font-family`, `font-weight`,
  `font-style`, `letter-spacing`: `inherit`; `box-sizing: border-box`) instead of repeating the
  declarations — the repetition is how alpha.29's seven rules were missed.

### Fixed

- **Code blocks ignored their own font list.** The `<code>` inside `uiCodePre` and inside a
  Markdown fence kept the user-agent `font-family: monospace`, so the list declared on the
  `<pre>` — and an app override on `.ric-code-pre` — never reached the text. It now inherits.
  (On Windows the result is the same Consolas as before; elsewhere the declared list applies.)
- **Sizes are outer sizes.** `box-sizing: border-box` on `.ric-dialog`, `.ric-toast__item`,
  `.ric-tooltip__popup` and `.ric-code-pre`: `createDialog({ width: 300 })` is 300px wide (was
  302), `uiCodePre({ maxHeight: '100px' })` is 100px high (was 126), a toast is at most 360px and
  a tooltip at most 200px wide including padding and border. v1 had this through its universal
  reset; same gap as alpha.25 and alpha.31. SPEC §10.1.
- **Long tooltips ran out of their box.** `.ric-tooltip__popup` was `white-space: nowrap` with
  `max-width: 200px`, so text longer than that continued outside the dark box, unreadable on the
  page (same in v1). It now wraps at the maximum width; short tooltips stay on one line.
- **A tooltip overlapped the button it describes by 2px** instead of leaving 8px. The wrapper
  `<span class="ric-tooltip">` was inline, so its box was the line box, not the button's.
  `.ric-tooltip { display: inline-flex }` existed in v1 and was lost in the port.
- Range inputs (`uiRange`, `uiColor`'s alpha slider) no longer keep the user-agent 2px margin.
- The ✕ of dialogs and toasts and the icon form of a dropdown trigger set `padding: 0` instead of
  inheriting the user-agent `1px 6px` inside their fixed 20–24px box (no visible change expected).

### Docs

- SPEC §10.3.1b: how to centre the tabs in the bar (`.ric-tabs__bar { justify-content: center; }`;
  setting it on an element around the tabs has no effect). Asked by App-O; pinned by a
  browser test for both variants.

### Tests

- `tests/ui/cssBoxSizing.test.ts` (unit): scans every rule of the stylesheet for "a size plus
  padding or border" without `box-sizing: border-box`. Red first with 5 selectors.
- `tests/browser/uiBrowserDefaults.test.ts`, 5 cases, all red first: code font and app override;
  range margin; icon button padding; tooltip wrapping and its 8px gap; outer sizes of the dialog,
  code block, toast and tooltip.
- `tests/browser/uiControlFont.test.ts`: letter spacing and font style for every text control,
  weight for those that do not set their own (red first: 13 elements).
- The audit tool itself is not committed (it is a heuristic with false positives); the cases above
  pin what it found. After the fixes, its remaining differences are all intended (bold headings,
  inputs that draw no text) or artefacts of the probe.
- Checked that no other v1 CSS class was dropped: of v1's 127 `.ric-*` classes, the 11 missing
  from v2 are all intentional (`.ric-page`, `.ric-inline-menu`, the popup trigger classes that
  became dropdown classes, `.ric-button--md`, `.ric-collapse-box--entering`).

## [2.0.0-alpha.31] — not yet published

Maintenance pass (`2026-11-14`): one small bug found while fixing alpha.30, and a real bug that a
"flaky" CI failure from October turned out to be.

### Fixed

- **A height-limited popup or dropdown ended past the edge of the window.** alpha.28 gives a menu
  that fits neither above nor below a `max-height` that should leave 8px to the viewport edge, but
  `.ric-popup__body` and `.ric-dropdown__body` were `content-box`, so padding and border were
  added on top: the popup ended 2px and the dropdown 18px beyond the edge (light theme, 896px-high
  viewport: bottom at 898px / 914px instead of 888px). Both are now `box-sizing: border-box`.
  SPEC §10.3.1g.
- **`{ value: 'x' }` without `label` displayed "undefined"** in `uiSelect` and `uiRadiobutton`
  (`label` is optional in the types, and a tweak panel `options` list goes through the same code).
  A missing label now shows the value, like `<option value="x">` does. `label: 0` and `label: ''`
  are shown as given.

### Changed

- **Visible change**: the minimum width of popup and dropdown bodies is 160px *including* padding
  and border (it was 160px plus 10px for a popup, plus `2 × --ric-gap-md + 2px` for a dropdown).
  v1 had the outer meaning through its universal `border-box` reset; this is the same v1→v2 gap as
  alpha.25, on rules that alpha.25's audit did not cover because it looked for `width: 100%`.

### Tests

- The max-height test passed locally only because of its fixed `setTimeout(150)`: it measured the
  menu during the `scaleY(0.6 → 1)` opening animation, when it is shorter than its final size. A
  slow CI runner waited long enough to see the final state and failed (run of `2026-10-16`,
  dismissed as timing at first). The test now waits for the final state and asserts the 8px
  margin on the outer box; cases for an upward menu and for a dropdown were added. Red first:
  898 and 914 against a limit of 888.5.
- New helper `settled(getElement)` in `tests/_helpers/dom.ts`: resolves when the element exists,
  has left the hidden measuring render and has no running animation. Geometry assertions on
  floating surfaces should use it instead of a fixed wait.
- `tests/browser/uiAccordion.test.ts` waits with `app.nextRender()` instead of `flush(30)` (the
  other test that failed in that CI run; a pure timing failure).
- One-off check: the whole browser suite also passes with every keyframe animation forced to 1ms,
  so no other test depends on measuring mid-animation.
- Unit: one case each in `tests/ui/select.test.ts` and `tests/ui/radiobutton.test.ts` for the
  missing label (red first).

## [2.0.0-alpha.30] — not yet published

Reported by App-K (`2026-11-13`), with a reproduction page and a proposed fix.

### Fixed

- **`uiSelect`: a selected label longer than the select spilled out of the box.** `.ric-select`
  is drawn with `appearance: base-select`, where the selected text is ordinary text and wraps;
  the box has a fixed height (`--ric-control-h`), so a long label became 2–3 lines that overlapped
  the rows above and below (112px-wide select, 26px inner height, 42–45px of content). It showed
  most in tweak panel rows, where a select is about 100px wide and a label like `S45C（炭素鋼）`
  no longer fits. The select now starts with `<button><selectedcontent></selectedcontent></button>`
  — the element the browser copies the selected option into — styled as a shrinking single-line
  box with `text-overflow: ellipsis`. Long labels are cut with "…", the arrow stays visible, the
  height stays `--ric-control-h`, and the opened list still shows every label in full.
  SPEC §10.1 FACT.
- **Not fixable in CSS alone** (tried, as the report did): `white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis` on `.ric-select` clips the text without an ellipsis and pushes the
  arrow out of the box, with `display: flex` or `block`.

### Changed

- `uiSelect`'s first child element is now the `<button>`, not the first `<option>`.
  `select.options`, `value`, `selectedIndex`, events, keyboard focus and the accessibility tree
  are unchanged (checked against Chromium's own AX tree: one combobox, no extra button). Code or
  tests that read `select.children[0]` / `firstElementChild` should use `select.options[0]`.
- Browsers without `base-select` are unaffected: verified in Electron 32 (Chromium 128), where the
  select is drawn natively, the button takes no space and `value`/`change` work as before.

### Known limit

- While a select **has focus**, a render that changes the label of its selected option leaves the
  old label in the closed box until a render after focus has left (the browser does not re-copy on
  a text change, and the editing guard skips the `value` re-assignment that refreshes it for
  unfocused selects). `select.value` stays correct. Typical trigger: a language picker that
  translates its own option labels. Replacing the `<selectedcontent>` element by `key` does not
  help — it is the first child, so it is inserted before the option texts are patched. Fixing it
  needs a change in the core's select handling; left for an owner decision (DESIGN §49).

### Tests

- `tests/browser/uiSelectOverflow.test.ts`, 7 cases, all red first: every option fits in a 112px
  select and a long one is ellipsized with room left for the arrow; no ellipsis at 320px; a tweak
  panel row; picking from the list updates the text and fires `change`; a label change is followed
  (and the focused-select limit is pinned as current behavior); the inner button is not a tab
  stop and the opened list is not truncated; placeholder, replaced options and no options.
- `tests/ui/select.test.ts`: options are read after the leading button; one new case for the
  button node.

## [2.0.0-alpha.29] — not yet published

From App-M's alpha.28 report (`2026-10-16`).

### Fixed

- **Component-internal buttons now follow the page font too.** alpha.24 gave `.ric-button` and
  `.ric-input` `font-family: inherit` but missed the `<button>`s that components draw with their
  own class, which stayed at the user-agent font (Arial on Windows Chromium):
  `.ric-tweak-folder__header` (and the folder label and summary inside it),
  `.ric-accordion__header`, `.ric-tabs__tab`, `.ric-dropdown__trigger` (icon and label
  forms), `.ric-splitter__collapse-btn`, `.ric-dialog__close` and `.ric-toast__close`. All
  seven rules now declare `font-family: inherit`; their font sizes are unchanged. SPEC §10.1.
- **Visible change** for apps without a CSS reset, on Windows: the Latin letters and digits in
  these headers, tabs and triggers move from Arial to the page font, like the buttons and inputs
  did in alpha.24. These rules leave `line-height` at `normal`, which depends on the font, so a
  header can change height by about a pixel (App-M, Segoe UI: tweak folder
  rows 31px → 32px).

### Docs

- alpha.25's visible change was incomplete: `.ric-input` has `height: var(--ric-control-h)`, so
  `border-box` also made it 2px shorter (38px → 36px at the default density), now the same
  height as `.ric-select`. Added to the alpha.25 entry below and to SPEC §10.1.

### Tests

- `tests/browser/uiControlFont.test.ts`: a new case renders every component that draws a native
  form element (accordion, tabs, both dropdown forms, splitter, an open dialog, a toast, a tweak
  folder with a summary, a popup trigger) and checks that every text-drawing `<button>`,
  `<input>`, `<select>` and `<textarea>` in the app and its portal has the page font, instead of
  listing the four controls by hand. Red first: 8 elements reported `Arial`.
- `tests/browser/uiControlBoxSizing.test.ts`: `.ric-input` and `.ric-select` are both exactly
  `--ric-control-h` tall.

## [2.0.0-alpha.28] — not yet published

From App-B's migration report (`2026-10-09`): it moved every "⋯" menu to `createPopup` +
`openAt(element)`, verified the result in Electron, and listed what still went wrong.

### Removed

- **`uiInlineMenu`** (and its `UiInlineMenuProps`/`UiInlineMenuAnchor` types, `.ric-inline-menu`
  CSS and the `inline-menu` role). Deprecated in alpha.27; its only consumer has migrated. Use one
  `createPopup()` without `trigger`, opened with `openAt(element)` — SPEC §10.3.1f.

### Fixed

- **Floating surfaces over an Electron title bar could not be clicked.** The SPEC told apps to put
  `-webkit-app-region: no-drag` on the portal, but the property is not inherited and the portal
  has been a 0×0 box since alpha.26, so the rule removed nothing from the drag area (Electron 32,
  Windows 11, OS-level clicks: zero `pointerdown`). `ricdom-ui.css` now sets `no-drag` on every
  element inside the portal (zero specificity). The old one-line app rule is harmless and can go.
  SPEC §7 FACT rewritten.
- **An open popup or dropdown no longer drifts away from its row on scroll.** It stayed at its
  `position: fixed` spot while the list scrolled underneath, so a row menu could sit next to
  another row while still acting on the first ("Move to trash" on the wrong file). It now closes
  when the page, or any element containing its trigger / `openAt` element, scrolls. Scrolling
  inside the menu does not close it; a point-opened `openAt({ x, y })` menu closes only on page
  scroll. SPEC §10.3.1g.
- **A menu too tall for either side is kept on screen.** It used to overflow the viewport (in a
  100px-tall window, 6 of 7 items of an upward menu were unreachable). It now gets a `max-height`
  8px inside the viewport on the chosen side and scrolls internally. Popup and dropdown.
- **Dividers are no longer menu items.** Children whose `role` is not `menuitem`/
  `menuitemcheckbox`/`menuitemradio` (e.g. `role: 'separator'` with `.ric-popup__sep`) are passed
  through untouched: arrow keys skip them and they no longer get the item border and hover color.

### Added

- **`createPopup` trigger object passes extra attributes through** (`title`, `aria-label`, `id`,
  `data-*`, …) to the trigger button, applied before the component's own `class`, role,
  `aria-haspopup`, `aria-expanded` and `onclick`, which always win. An icon-only trigger can now
  carry a tooltip and an accessible name.
- SPEC §10.3.1f: give row-menu items `key`s when the content depends on the row — one popup
  serves all rows, and without keys the DOM node of "Cut" is reused for "Chrome" when the menu
  reopens elsewhere.

### Tests

- `tests/browser/uiPopupAlpha28.test.ts`, 6 cases, all red first: `no-drag` computed on the popup
  body and items (`none` before), scroll of the container closes an `openAt(element)` menu, page
  scroll closes a dropdown while its own internal scroll does not, a 60-item menu fits the
  viewport and scrolls, a separator is skipped by `ArrowDown` and carries no item attributes, and
  the trigger object passes `title`/`aria-label`/`data-*` without overriding `aria-haspopup`.

## [2.0.0-alpha.27] — not yet published

Owner decision (`2026-10-09`): a "⋯" menu on every row should be built one way only.
Found on the docs site, where a row menu at the bottom of the page opened downward and was cut
off.

### Added

- **`createPopup` without `trigger`.** Omitting `trigger` renders nothing (the call returns
  `null`) and makes the popup an `openAt()`-only menu. Previously `trigger` was required, so an
  `openAt` menu had to render a dummy trigger button and discard it.
- **`popup.openAt(element)`.** Opens the menu anchored to an element exactly like a
  trigger-opened popup: below its bottom edge, or above its top edge when it does not fit (the
  point form `openAt({ x, y })` placed an upward menu over the button). Calling it again with
  the same element closes the menu; calling it with another element moves the menu there in one
  click; focus returns to the element on `Escape` or item selection. The point forms are
  unchanged. Together these make one `createPopup()` the canonical "⋯ on every row" menu, with
  flip, top layer, arrow keys and light dismiss included — SPEC §10.3.1f.

### Deprecated

- **`uiInlineMenu`.** It is placed with `position: absolute` in a fixed `anchor` direction, so it
  is cut off on rows near the bottom of the screen, and it duplicates what `createPopup` +
  `openAt(element)` now does properly. It stays exported, with no runtime warning, until its
  remaining consumer has migrated; it will then be removed.

### Changed (internal)

- The trigger click and `openAt(element)` share one "open anchored to an element" path in
  `popup.ts` instead of the placement code living inside the trigger's `onclick`.
- Tests (red first, `tests/browser/uiPopupRowMenu.test.ts`, 6 cases, plus one unit case): no
  trigger renders nothing; `openAt(element)` opens under the top row's button and flips above the
  bottom row's button without covering it; the same button closes it and focus returns; another
  row's button switches the menu in one click; the point form is unchanged.

## [2.0.0-alpha.26] — not yet published

Reported by the owner (`2026-10-09`): on the docs site, the "Source" dialog opened from the nav
bar had its top half off screen.

### Fixed

- **Floating surfaces were trapped by the app's ancestors.** Dialogs, popups, dropdowns,
  toasts and tooltips place themselves with `position: fixed`, which CSS resolves against
  the nearest ancestor with `transform`/`filter`/`backdrop-filter`/`contain` instead of the
  viewport. An app mounted in such an element (the docs nav bar has `backdrop-filter: blur()`)
  showed its dialog centred on the 52px bar — top at -265px — with an overlay that covered
  only the bar; a popup inside a `transform`ed box appeared ~300px below its trigger; toasts
  lost to any page element with a higher `z-index`. v1 had the same structure (its popups and
  tooltips compensated by searching ancestors; its dialog did not).
- The app's own portal is now lifted into the browser's **top layer** with the Popover API
  (`popover="manual"` + `showPopover()`) the first time a floating component renders. Top-layer
  elements ignore their ancestors' containing blocks, overflow and z-index, while staying at
  the same place in the DOM — theme variables, the dialog's `inert` handling, focus order,
  `Escape`/outside-click behavior and the internal z-index order are unchanged.
  `ricdom-ui.css` resets the popover user-agent styles so the portal is a 0×0 box that never
  intercepts clicks. Not native `<dialog>.showModal()`: a modal dialog would make a dropdown
  opened from inside it inert. SPEC §7 FACT; the §10.3 positioning FACT is updated.
- Unchanged: an element passed as `portalTo` is not lifted. Browsers without the Popover API
  (before 2024) keep the old behavior.
- **Electron consumers with a frameless title bar** (`-webkit-app-region: drag`): the SPEC §7
  rule `[data-ricdom-role="portal"] { -webkit-app-region: no-drag; }` is inherited through the
  DOM, so it should keep working, but it has not been verified in Electron yet — please report
  if a dialog or toast over the title bar stops taking clicks.
- Tests (red first, `tests/browser/uiTopLayer.test.ts`, 8 cases): dialog centring and overlay
  coverage under `backdrop-filter`, `transform` and `filter` ancestors (card centre 146px
  instead of 448px before the fix), popup placement under a `transform`ed box (304px off),
  a toast beating a `z-index: 2147483647` page element, the portal being a 0×0 box that leaves
  app clicks alone, inherited `color`/variables despite the popover UA `color: CanvasText`,
  and `portalTo` elements left untouched.

## [2.0.0-alpha.25] — not yet published

Reported by the owner (`2026-10-09`): in the `03-forms` sample the textarea ran past the right
edge of its panel.

### Fixed

- **Full-width controls overflowed their container.** `.ric-input`, `.ric-textarea` and
  `.ric-select` have `width: 100%` plus padding and a 1px border but declared no
  `box-sizing`, so `<input>` and `<textarea>` used the user-agent `content-box` and became
  `100% + padding + border` wide (measured: 749.3px in a 720px column, 29.3px over). The
  input mostly hid it because it sits in a shrinking flex row; a block-level textarea showed
  it. v1 masked the same gap with a universal `box-sizing: inherit` reset under `.ric-page`,
  which v2 dropped along with the page wrapper. All seven full-width rules
  (`.ric-input`, `.ric-textarea`, `.ric-select`, `.ric-button`, `.ric-popup__item`,
  `.ric-accordion__header`, `.ric-tweak-folder__header`) now declare
  `box-sizing: border-box`; for `<select>` and `<button>` this only makes the existing
  user-agent default explicit. SPEC §10.1 FACT.
- **`uiTextarea({ autoResize })` was 2 × padding too tall** (an empty band under the last
  line: 16px in the light theme) because it wrote the padding-box height into
  `style.height` of a `content-box` element; in apps that reset textareas to `border-box` it
  clipped the last line by the border width instead. It now reads the computed `box-sizing`
  and converts, so the outer height is exactly rows × line-height + padding + border in both
  models.
- **Visible change**: block-level inputs and textareas become `padding + 2px` narrower (they
  now fit), and auto-resizing textareas lose the extra bottom band. `uiInput` is also 2px
  shorter (38px → 36px at the default density; it has a fixed height), the same height as
  `uiSelect` (added in alpha.29). Apps that already use a
  `border-box` reset see only the autoResize change (their last line is no longer clipped).
- Tests (red first, `tests/browser/uiControlBoxSizing.test.ts`): with the alpha.24 CSS the
  input/textarea were `content-box`, `.ric-button` became `content-box` under an app's
  `button { box-sizing: content-box }`, and the autoResize height was 97px instead of 81px
  for three lines (all confirmed failing, then passing). A fourth case pins the conversion
  when an app sets `.ric-textarea { box-sizing: content-box }`.

## [2.0.0-alpha.24] — not yet published

Owner decision (`2026-10-08`), found while giving the docs site one typeface: two of the four
form controls were not following the page font.

### Changed

- **`.ric-button` and `.ric-input` now have `font-family: inherit`**, like `.ric-textarea`
  and `.ric-select` already did (all four also share `font-size: 1em`). ricdom-ui still never
  picks a typeface — set `font-family` once on `<body>` and every control follows it. Rationale
  and the full contract: SPEC §10.1 "FACT: every control inherits the page's font".
- **Visible change** for apps that do not use a CSS reset (normalize.css, modern-normalize,
  Tailwind preflight, Bootstrap reboot all already reset this): on Windows, the Latin letters
  and digits in buttons and text inputs move from the user-agent Arial to the page font, so
  they match the select/textarea next to them. Japanese text is mostly unaffected (Arial has no
  CJK glyphs; the browser was already falling back to the OS Japanese font). To keep a distinct
  control face, add `.ric-button { font-family: ...; }` after `ricdom-ui.css`.
- Test (red first, `tests/browser/uiControlFont.test.ts`): with the alpha.23 CSS the button's
  computed `font-family` was `Arial` under a `"Courier New"` parent (confirmed failing, then
  passing). Also pins `font-size: 1em` for the four controls and that a one-line app rule can
  still override the face.
- `ricdom-ui.css` grows by two declarations; the core bundle is untouched.

## [2.0.0-alpha.23] — not yet published

Reported by App-M (14th consumer, `2026-10-06`, against `alpha.22`): one accessibility
bug in both collapsing components, plus two tweak-panel requests. All three accepted.

### Fixed

- **Closed `createTweakPanel` folder bodies and `createAccordion` panels were still focusable
  and still in the accessibility tree.** The closed body carried the `hidden` attribute, but the
  library's own CSS gives it `display: grid` (for the `grid-template-rows: 0fr` close animation),
  which outranks the user-agent `[hidden] { display: none }` — and `hidden` has no
  accessibility semantics of its own. So the collapsed body was still rendered (height 0), `Tab`
  from the closed header landed on the inputs inside it, and its controls were listed in the
  accessibility tree (measured by the consumer in Chromium 140 and 154; SPEC.md had claimed the
  opposite). Both components now set **`inert`** on the closed body (`inert=""`, removed when
  open). `inert` does not affect rendering, so the close animation is unchanged (the body keeps
  `display: grid`, computed height 0 once settled). The controls inside still have layout boxes —
  that is expected and documented (SPEC §10.3.3b); they are just unreachable.
- Tests (red first, `tests/browser/uiTweakPanel.test.ts` / `uiAccordion.test.ts`): with the
  pre-fix code, `Tab` from a closed header moved focus into the closed body's input instead of the
  button after the component, and `body.inert` was `false` (confirmed failing, then passing).
  New cases also cover `inert` flipping on open/close, `display: grid` being preserved while
  closed, and the height reaching 0 after the transition.

### Added

- **`keys[k].summary?: string | RicNode`** on a folder (`createTweakPanel`): a one-line summary
  shown in the header **only while the folder is closed**, between the label and the chevron
  (`<span class="ric-tweak-folder__summary" data-ricdom-role="tweak-folder-summary"
  aria-hidden="true">`). A long summary is clipped with an ellipsis; the label and chevron stay
  fully visible (checked at a 240px panel width). Ignored on leaf rows. New role
  `UI_ROLE.tweakFolderSummary = 'tweak-folder-summary'`.
- **Controlled `open` / `onToggle` for tweak folders**, the same contract as
  `createAccordion` (`2.0.0-alpha.7`): `TweakPanelProps.open?: Record<string, boolean>` (keyed by
  the dot path, as `isOpen(path)`) makes the folder state external — a missing key is closed,
  `keys[k].open` is ignored — and a header click calls
  `onToggle(path, next, nextMap)` without touching internal state. Omit `open` and nothing
  changes (internal state seeded by `keys[k].open`; `onToggle` is not called, as in
  `createAccordion`). `isOpen(path)` reports the effective state in both modes.
- **`data-ricdom-tweak-key="<path>"` on the folder container** (`div.ric-tweak-folder`), the same
  key leaf rows already carry (and the same key `open`/`onToggle` use). Folders keep
  `data-ricdom-role="tweak-folder"`, so they remain distinguishable from `tweak-row`.
- `examples/tweak.html` now includes a folder with a `summary` (exercised by `npm run
  test:examples`).

### Changed

- **A closed accordion panel / tweak folder body no longer has the `hidden` attribute** (it did
  nothing — see Fixed). Consumers who selected `[hidden]` on `.ric-accordion__body` /
  `.ric-tweak-folder__body` (CSS or tests) should use `[inert]`, or `aria-expanded="false"` on
  the header. `.ric-tweak-folder__label` is now `flex: 0 1 auto` (was `flex: 1`) so a summary can
  take the remaining header width; the chevron is still pushed to the right edge by the header's
  `space-between`.

### Docs

- SPEC.md: new §10.3.3b (the `inert` FACT, replacing the incorrect `hidden` claims in §10.3.3's
  accordion row and the §10.6 folder FACT), §10.6 FACTs for `summary`, controlled
  `open`/`onToggle` and the folder `data-ricdom-tweak-key`, and `tweak-folder-summary` in the §11
  role list. TUTORIAL.md §8: `summary` and controlled `open`/`onToggle` example.

### Sizes

- Measured with `gzip -9 -c FILE | wc -c`: `dist/ricdom-ui.iife.min.js` 26,237 → 26,674
  bytes (+437B: controlled `open`/`onToggle`, `summary`, the folder key attribute, and the
  summary CSS); `dist/ricdom-ui.css` 6,848 → 7,153 bytes (+305B); `dist/ricdom.iife.min.js`
  unchanged at 4,877B.

## [2.0.0-alpha.22] — not yet published

Reported by App-D (pilot #2, follow-up report #2, `2026-09-19`, against `alpha.20`):
`glass-dark`'s default surface alphas failed WCAG AA contrast against a bright (worst-case
white) wallpaper behind a transparent Electron window.

### Changed

- **Raised the `glass`/`glass-dark` translucent surface alphas** (`src/ui/theme.ts`) so the
  worst-case composited color (`glass-dark` over a pure-white backdrop, `glass` over a pure
  black one — `glass` is light-frost/dark-text, so *lighter* backdrops only help it) clears
  WCAG AA (`4.5:1`) against that theme's `--ric-color-fg`. The RGB base of each token
  (`rgb(15,23,42)` for `glass-dark`, `rgb(255,255,255)` for `glass`) is unchanged — only the
  alpha channel moved:

  | theme | token | old α | old ratio | new α | new ratio |
  | --- | --- | --- | --- | --- | --- |
  | `glass-dark` | `--ric-panel-bg` | `0.5` | `3.11:1` | `0.72` | `6.51:1` |
  | `glass-dark` | `--ric-popup-bg` | `0.5` | `3.11:1` | `0.80` | `8.70:1` |
  | `glass-dark` | `--ric-color-control` | `0.45` | `2.68:1` | `0.65` | `5.08:1` |
  | `glass` | `--ric-panel-bg` | `0.45` | `3.73:1` | `0.55` | `5.29:1` |
  | `glass` | `--ric-popup-bg` | `0.5` | `4.46:1` | `0.55` | `5.29:1` |

  (`glass`'s `--ric-color-control` was already `0.55`/`5.29:1` and is unchanged.) See the
  new contrast FACT in SPEC.md §8 for the full method and table.
- Tests: `tests/ui/theme.test.ts` adds a pure-math WCAG contrast contract — composites each
  `glass`/`glass-dark` surface token over its worst-case backdrop (sRGB alpha blend, no
  linearization) and asserts `≥ 4.5:1` via the standard relative-luminance formula, so a
  future palette tweak is graded on the actual ratio rather than a specific alpha value.
  Confirmed this contract fails against the pre-`alpha.22` values (`3.11:1`/`2.68:1`/
  `3.11:1`) before the fix and passes after. Existing literal-value assertions for
  `--ric-panel-bg` (`glass`/`glass-dark`) updated to the new alphas.

### Docs

- SPEC.md §8: new FACT with the contrast table above and the "lower these alphas via
  `createTheme` at your own contrast risk" guidance.
- TUTORIAL.md §6: two additions — containers with no background of their own (a header,
  footer, or status bar you build yourself) sit directly on the wallpaper under the
  transparent-window recipe and need a surface added back (the opposite direction from
  "remove opaque backgrounds" elsewhere on the page); and a note that Windows 11 itself
  (not `ricdom` or your app) falls back Acrylic/Mica to a solid color on an inactive window
  (and under reduced transparency / battery saver / Remote Desktop / a weak GPU) — `win.blur()`
  does not reproduce this for local testing, only a real focus change does.

## [2.0.0-alpha.21] — not yet published

Reported by App-B (pilot #6, `2026-09-17`, against `alpha.20`): `applyTheme(el, { theme:
'cyber' })` followed by `applyTheme(el, { theme: 'dark' })` on the same element left
`cyber`'s `--ric-popup-bg`/`--ric-popup-blur`/`--ric-panel-shadow` behind as inline style,
because `light`/`dark`/`teal` never defined those keys and `applyTheme` only ever
`setProperty`d the new theme's own keys — never removed a key the new theme didn't have.
Result: a `dark`-themed app with `cyber`-colored dialog/popup/toast surfaces. Two
independent gaps, fixed together.

### Fixed

- **All seven bundled palettes now define the same 28-key token set**
  (`src/ui/theme.ts`) — `light`/`dark`/`teal` gained `--ric-popup-bg`/`--ric-popup-blur`/
  `--ric-panel-shadow`, `glass`/`glass-dark` gained `--ric-panel-shadow` (they already had
  the other two). Every added value is a literal copy of what the CSS fallback chain
  (`var(--ric-popup-bg, var(--ric-color-bg))`, `var(--ric-panel-shadow, var(--ric-shadow))`
  — `cssTemplates.ts`) already resolved to for that theme, so rendering is pixel-identical
  to `alpha.20` for all five of those themes — this is a token-completeness fix, not a
  visual change. `cyber`/`aqua`, which already had their own distinct values for these
  three keys, are untouched.
- **`applyTheme` now owns the element's inline `--ric-*` custom properties**
  (`src/ui/theme.ts`) — before setting the new theme's variables it also removes any
  existing inline `--ric-*` property that the new `vars` doesn't include, so a repeated
  `applyTheme` call on the same element never leaves a previous theme's (or a custom
  `ThemeVars` object's) leftover key behind. Only `--ric-*`-prefixed properties are
  touched; a consumer's own non-`--ric-*` inline styles (`--app-x`, `width`, etc.) are left
  alone. Combined with the key-set completion above, `cyber` → `dark` on one element now
  resolves every token to exactly what a fresh `applyTheme(el, { theme: 'dark' })` on a
  blank element would produce.
- Tests: `tests/ui/theme.test.ts` — a union/diff check across all seven themes' `el.style`
  property names (fails if any future palette omits a key another one has), the `cyber` →
  `dark` repro (asserting `dark`'s values, not `cyber`'s or an empty string), a custom
  `ThemeVars` key (`--ric-my-extra`) disappearing after a switch to a theme that doesn't
  carry it, and a non-`--ric-*` inline property (`--app-x`, `width`) surviving two
  `applyTheme` calls untouched.

### Changed

- **Removed the dead `::-webkit-scrollbar*` block from `SCROLLBAR_CSS`**
  (`src/ui/cssTemplates.ts`) — owner decision, `2026-09-17`, following a report from App-B
  (pilot #6) with device-pixel measurements. `ricdom-ui.css` set both the standard
  `scrollbar-width`/`scrollbar-color` *and* `::-webkit-scrollbar`/`-track`/`-corner`/
  `-thumb`/`-thumb:hover` on the same `[data-ricdom-theme]`-scoped selector since v1
  (`v0.4.2`); in Chromium 121+ (Electron 28+) and current Firefox, setting the standard
  properties to a non-`auto` value makes the browser ignore `::-webkit-scrollbar*` on that
  element entirely, so the webkit block never rendered on those engines — App-B measured a
  13 device-px thumb with no corner rounding, the standard `thin` bar's numbers, not the 8px/
  `border-radius: 4px` the removed rule specified. **No visual change on Chromium ≥121 or
  Firefox** — consumers on those engines have been seeing the standard rendering all along.
  Chromium <121, Electron <28, and Safari <18.2 do render the webkit block today, so on
  those specific older engines this is a real (if minor) regression: the themed rounded
  scrollbar becomes the browser's native, theme-untracked one. `--ric-scrollbar-thumb-hover`
  has no standard-CSS equivalent and is no longer read by `ricdom-ui.css`, but the token
  stays defined on all seven bundled palettes (`exportTheme`/`exportSettings` parity) for
  consumers who want their own `::-webkit-scrollbar-thumb:hover` rule (see the SPEC FACT
  below for the precedence caveat). `createScrollPane`'s `.ric-scroll-pane` component is
  unrelated and untouched.
- Tests: `tests/browser/uiScrollbarTheme.test.ts` now also asserts computed
  `scrollbarWidth === 'thin'` (both on the themed element and its descendants, and `'auto'`
  on an un-themed element); `tests/ui/cssTemplates.test.ts` asserts that no `::-webkit-scrollbar*`
  rule remains anywhere in the stylesheet — `createScrollPane`'s `.ric-scroll-pane` had the
  same dead webkit rules next to its own `scrollbar-width: thin` / `scrollbar-color`, and
  they were removed in the same release.

### Docs

- `docs/TUTORIAL.md` §6: three additions reported by App-B (pilot #6) — a frameless +
  `backgroundMaterial` window turning solid black on a real maximize (Electron/Windows 11
  Chromium issue, not `ricdom`) with a `maximizable: false` + pseudo-maximize workaround; a
  reminder that `applyTheme`'s `--ric-*` variables are inline style on the themed element,
  not `:root`, so a derived token in a `:root` rule can't resolve (scope it to
  `[data-ricdom-theme]` or the element itself instead); a translucent `--ric-color-bg`
  scrim recipe for `glass-dark` over a bright wallpaper.
- `docs/SPEC.md` §8: two new FACTs — "every bundled palette defines the same key set"
  (lists all 28 keys, explains why `--ric-duration`/`--ric-easing` are deliberately
  excluded) and "`applyTheme` owns the element's inline `--ric-*` custom properties"
  (describes the stale-key removal and its `--ric-*`-only scope). Updated the "CSS
  variables set by `applyTheme`" list to reflect all seven themes setting
  `--ric-popup-bg`/`--ric-popup-blur`/`--ric-panel-shadow`. Rewrote the "page-wide
  scrollbar styling" section with a new FACT ("standard properties only,
  `::-webkit-scrollbar*` removed") explaining the Chromium 121+ precedence rule, which
  browsers/versions fall back to native, and the `--ric-scrollbar-thumb-hover` opt-back-in
  caveat (cites App-B's recipe as a platform fact, not a `ricdom` recipe).

### Sizes

- Measured with `gzip -9 -c FILE | wc -c`, after both changes above:
  `dist/ricdom-ui.iife.min.js` 26,272 → 26,370 → **26,237** bytes (+98B for the theme
  key-set/stale-clearing fix, −133B net from removing the dead `::-webkit-scrollbar*`
  rules in both the theme scope and `.ric-scroll-pane`); `dist/ricdom-ui.css` 6,973 →
  **6,848** bytes (−125B, the removed pseudo-element rules); `dist/ricdom.iife.min.js`
  unchanged at 4,877B throughout (both changes are `ricdom/ui`-only).

## [2.0.0-alpha.20] — not yet published

Reported by App-D (pilot #2, report #16, `2026-09-17`, against `alpha.19`): the
documented Electron transparent-window recipe (`applyTheme(el, { theme: createTheme('glass',
{ '--ric-color-bg': 'transparent' }) })`, `docs/TUTORIAL.md` §6) hollowed out every
`uiPanel`/tweak-panel surface, not just the page background, because `.ric-panel`/`.ric-tweak`
read `--ric-color-bg` directly instead of a dedicated surface token. On `glass` this happened
to look fine over a light wallpaper; on `glass-dark` the near-white `--ric-color-fg` text
became unreadable over a bright wallpaper. App-D's workaround:
`[data-ricdom-theme="glass"] .ric-panel, [data-ricdom-theme="glass-dark"] .ric-panel {
background: var(--ric-color-control); }`. They also found `BrowserWindow({ backgroundColor:
'#ffffff' })` blocks acrylic entirely (renders solid white) — an opaque `backgroundColor`
(even Electron's own default) does this independent of `--ric-color-bg`.

### Added

- **`--ric-panel-bg` CSS variable** (`src/ui/theme.ts`) — the surface background token for
  `.ric-panel` and the tweak panel (`.ric-tweak`), present on all seven bundled palettes.
  Identical to `--ric-color-bg` on the five pre-`glass` themes (verified by a parity test,
  see Fixed below); an independent translucent value on `glass`/`glass-dark`
  (`rgba(255,255,255,0.45)`/`rgba(15,23,42,0.5)`) so the surface stays visible when a
  consumer clears `--ric-color-bg` for a transparent Electron window.
  `GLASS_REDUCED_TRANSPARENCY` sets it to an opaque color for both glass themes
  (`#f1f5f9`/`#1e293b`, matching `--ric-color-control`'s reduced value).

### Fixed

- **`.ric-panel`/`.ric-tweak` no longer go transparent under the Electron recipe** (#16) —
  both now read `background: var(--ric-panel-bg, var(--ric-color-bg))` instead of
  `--ric-color-bg` directly (`src/ui/cssTemplates.ts`, `PANEL_CSS`/`TWEAK_CSS`). The fallback
  keeps a fully custom `ThemeVars` palette that omits `--ric-panel-bg` working exactly as
  before. Audited every other `${bg}`/`var(--ric-color-bg)` background rule in
  `cssTemplates.ts` for the same class of bug (floating/container surface reading the page
  background token) — `.ric-panel`/`.ric-tweak` were the only two floating surfaces (of the
  eight that get `backdrop-filter` under `glass`) doing this; the rest already read a
  surface token (`--ric-color-control` for popup/dropdown/inline-menu, `--ric-popup-bg` for
  dialog/toast, `--ric-tooltip-bg` for tooltip). The remaining `${bg}` usages
  (`[data-ricdom-theme]`'s own page paint, the splitter collapse button, accordion
  header/body, the tabs pill bar, the tweak JSON preview box, and the tweak folder header)
  are either the intentional page-background paint or in-flow decorative fills outside the
  glass floating-surface set — left unchanged, no consumer report against them.
- **Existing 5 themes render pixel-identically**: measured `--ric-panel-bg === --ric-color-bg`
  for `light`/`dark`/`teal`/`cyber`/`aqua` (`tests/ui/theme.test.ts`), and `.ric-panel`'s
  computed `background-color` unchanged (`tests/browser/uiGlassTheme.test.ts`).
- Tests: `tests/ui/theme.test.ts` — token-completeness (`--ric-panel-bg` added to
  `CORE_TOKEN_KEYS`), the 5-theme parity guard above, an independence check (overriding
  `--ric-color-bg` to `'transparent'` leaves `--ric-panel-bg` untouched), a
  reduced-transparency opacity check, and an `exportTheme` round-trip.
  `tests/browser/uiGlassTheme.test.ts` — a real-browser case rendering a `uiPanel` under
  `createTheme('glass-dark', { '--ric-color-bg': 'transparent' })` and asserting the panel's
  computed `background-color` has `alpha > 0` while the theme root's is
  `rgba(0, 0, 0, 0)` (confirmed RED before the CSS fix, GREEN after), plus the
  light/dark parity check above.

### Docs

- `docs/TUTORIAL.md` §6: added `backgroundColor: '#00000000'` to the `BrowserWindow` snippet
  (an opaque `backgroundColor` blocks acrylic/mica on Windows regardless of
  `--ric-color-bg`), and a paragraph on which surfaces read which token and why the Electron
  recipe only clears the page paint.
- `docs/SPEC.md` §8: documented `--ric-panel-bg`, and added a FACT ("floating/container
  surfaces read a *surface* token, never `--ric-color-bg`") listing which token each surface
  reads and requiring any new floating/container CSS rule to follow the same principle.

### Sizes

- Measured with `gzip -9 -c FILE | wc -c`: `dist/ricdom-ui.iife.min.js` 26,204 → 26,272
  bytes (+68B: the token in seven palettes and the reduced-transparency override);
  `dist/ricdom-ui.css` 6,966 → 6,973 bytes; `dist/ricdom.iife.min.js` unchanged at 4,877B.

## [2.0.0-alpha.19] — not yet published

Found by the maintainer while drafting the consumer letter for `glass`/`glass-dark`
(2026-09-17): the documented Electron recipe (`applyTheme(el, { theme: createTheme('glass',
{ '--ric-color-bg': 'transparent' }) })`, `docs/TUTORIAL.md` §6) silently lost the
`prefers-reduced-transparency` fallback and the `data-ricdom-theme="glass"` attribute,
because both only keyed off the literal string `opts.theme`, not a `createTheme`-derived
`ThemeVars` object.

### Added

- **`--ric-theme` CSS variable** (`src/ui/theme.ts`) — every bundled palette
  (`light`/`dark`/`teal`/`cyber`/`aqua`/`glass`/`glass-dark`) now sets `--ric-theme` to its
  own name. It's a data marker only: nothing in `ricdom-ui.css`/`cssTemplates.ts`
  references it. Because `createTheme(base, overrides)` spreads its base palette,
  `--ric-theme` carries through automatically into any `createTheme(...)`-derived
  `ThemeVars` object, unless your own `overrides` replace it. A fully custom `ThemeVars`
  object may set `--ric-theme` to any string, or omit it.

### Fixed

- **`data-ricdom-theme`'s attribute value** now reflects the resolved `--ric-theme` marker
  instead of always being the empty string — `applyTheme(el, { theme: 'dark' })` and
  `applyTheme(el, { theme: createTheme('dark') })` both now produce
  `data-ricdom-theme="dark"`. `[data-ricdom-theme]` (the paint/scrollbar CSS scope) matches
  on the attribute's *presence*, not a particular value, so this is additive — it doesn't
  change which elements those existing rules match, but consumer CSS or code can now key on
  the value (e.g. `[data-ricdom-theme="dark"] { ... }`, or
  `getComputedStyle(el).getPropertyValue('--ric-theme')`). A fully custom `ThemeVars` theme
  that never sets `--ric-theme` still resolves to `''`, unchanged.
- **`prefers-reduced-transparency` now keys on the resolved `--ric-theme` marker** instead
  of the literal `opts.theme` string — `applyTheme(el, { theme: createTheme('glass', {
  '--ric-color-bg': 'transparent' }) })` (the Electron transparent-window recipe
  `docs/TUTORIAL.md` §6 documents) now gets the same opaque reduced-transparency override
  as passing the plain string `'glass'` would, where before it silently didn't. The
  override set deliberately excludes `--ric-color-bg`, so a consumer's `transparent`
  background survives reduced-transparency unchanged (verified by a new test:
  `tests/ui/theme.test.ts`).
- `tests/ui/theme.test.ts`: extended the token-completeness coverage with a `--ric-theme`
  equality check per theme, `data-ricdom-theme` attribute assertions for the
  string/`createTheme`/custom-object cases, an `exportTheme`/`applyTheme` round-trip
  assertion for `--ric-theme`, and the reduced-transparency + `createTheme`-derived-glass
  regression case above. `tests/browser/uiGlassTheme.test.ts`: added a real-browser case
  confirming `createTheme('glass', { '--ric-color-bg': 'transparent' })` produces
  `data-ricdom-theme="glass"` and an actual `backdrop-filter: blur(...)` on `.ric-dialog`.

### Docs

- `docs/SPEC.md` §8: documented `--ric-theme` (new FACT), and corrected the
  `prefers-reduced-transparency` FACT, which previously said the check only fired for the
  literal `'glass'`/`'glass-dark'` string — it now explains the `--ric-theme`-keyed
  behavior and the fix above. Also updated the `data-ricdom-theme` paint FACT (§8) to note
  the attribute's value is no longer always `''`.
- `docs/TUTORIAL.md` §6: noted that the `createTheme('glass', ...)` Electron recipe keeps
  the reduced-transparency fallback and the `data-ricdom-theme="glass"` attribute.

## [2.0.0-alpha.18] — not yet published

User decision (2026-09-17): added a frosted-glass theme (Windows 11 Acrylic / iOS
translucency), motivated by Electron apps whose window background shows the desktop
through the UI.

### Added

- **`glass` (light frost, `color-scheme: light`) and `glass-dark` (dark frost,
  `color-scheme: dark`) bundled themes** (`ThemeName`, `src/ui/theme.ts`) — 5 → 7 bundled
  themes. Both ship a built-in wallpaper-like `--ric-color-bg` gradient (so the theme looks
  intentional in a plain browser without any consumer setup), translucent `rgba()`
  `--ric-color-control`/`--ric-color-border`/`--ric-popup-bg`, and a soft `--ric-shadow`
  with an inset highlight for a glass edge. Every token key the other five palettes define
  is defined for `glass`/`glass-dark` too (extended the token-set-completeness test in
  `tests/ui/theme.test.ts`).
- **`--ric-surface-blur` token** — the `backdrop-filter` value for `glass`/`glass-dark`
  (e.g. `blur(24px) saturate(160%)`); the other five bundled themes set it to the literal
  `'none'` so the token is always present and round-trips through `exportTheme`/
  `exportSettings` regardless of theme. `ricdom-ui.css` applies
  `backdrop-filter`/`-webkit-backdrop-filter: var(--ric-surface-blur, none)` to every
  floating surface: `.ric-dialog`, `.ric-toast__item`, `.ric-tooltip__popup`,
  `.ric-dropdown__body`, the tweak panel root, and `.ric-inline-menu`. `.ric-popup__body`
  and `.ric-panel` resolve through the existing `--ric-popup-blur` token instead, whose
  fallback chain is now `var(--ric-popup-blur, var(--ric-surface-blur, none))` —
  `glass`/`glass-dark` set `--ric-popup-blur` to the same literal value as
  `--ric-surface-blur` (not a `var()` reference, so both round-trip independently through
  `exportTheme`), the same way `cyber`/`aqua` already set `--ric-popup-blur` on their own.
  Controls (`.ric-input`, `.ric-textarea`, `.ric-button`, `.ric-select`, etc.) are excluded
  on purpose — `backdrop-filter` cost scales with the number of filtered elements, and
  controls can exist in large numbers, unlike the handful of floating surfaces open at
  once; they still look translucent under `glass`/`glass-dark` via `rgba()` backgrounds,
  just without the blur itself. New browser test file `tests/browser/uiGlassTheme.test.ts`
  verifies computed `backdropFilter` on all of the above under `glass` (contains `blur(`)
  and under `light` (`none`), plus that `.ric-input` never gets `backdrop-filter` but does
  get a translucent background.
- **`prefers-reduced-transparency` support in `applyTheme`**: when `theme` is given as the
  literal string `'glass'`/`'glass-dark'` (not a custom `ThemeVars` object) and
  `window.matchMedia('(prefers-reduced-transparency: reduce)').matches` is true, an opaque
  override set is merged in before the variables are applied
  (`--ric-surface-blur`/`--ric-popup-blur` → `'none'`,
  `--ric-color-control`/`--ric-popup-bg`/`--ric-color-border` → opaque colors). An
  environment without `matchMedia` (e.g. `jsdom`) or one where calling it throws is treated
  as "not reduced" rather than failing. **This check happens once, at the moment
  `applyTheme` runs** — not a live subscription; `docs/TUTORIAL.md` §6 shows the
  `matchMedia(...).addEventListener('change', ...)` snippet for consumers who want to
  track the setting live.
- **`examples/glass.html`** — a CSS-only "wallpaper" background (gradients + blurred
  circles, no external assets) demonstrating all 7 themes (defaults to `glass`) with
  dialog, popup, dropdown, toast, tooltip, panel, inputs, and the tweak panel. Registered
  in `examples/index.html` (five → seven examples total; `scripts/examplesSmoke.mjs`
  enumerates `examples/*.html` automatically, no changes needed there).
- `docs/TUTORIAL.md` §6 sub-section "Frosted glass over the desktop (Electron)": the
  `BrowserWindow({ backgroundMaterial: 'acrylic' | 'mica' | 'tabbed' })` /
  `vibrancy: 'under-window'` / `transparent: true` recipe, plus
  `applyTheme(root, { theme: createTheme('glass', { '--ric-color-bg': 'transparent' }) })`
  to let the OS-level window material show through instead of the theme's built-in
  gradient background.
- `docs/SPEC.md` §8: FACTs for `glass`/`glass-dark` and `--ric-surface-blur`, the
  `prefers-reduced-transparency` one-shot behavior, and confirmation that
  `--ric-color-bg: 'transparent'` passes through `applyTheme` unvalidated (the mechanism
  the Electron recipe above relies on).

### Changed

- Nothing user-visible for the five pre-existing themes — `--ric-surface-blur` resolves to
  `'none'` for all of them and `--ric-popup-blur`'s fallback chain is otherwise unchanged
  (`cyber`/`aqua` still set it explicitly; the rest still fall through to `none`), verified
  with the existing browser theme tests (`tests/browser/uiTheme.test.ts`,
  `tests/browser/uiScrollbarTheme.test.ts`) and `npm run test:examples`.

### Docs

- `docs/V1_VS_V2.ja.md`: theme row now notes `glass`/`glass-dark` (and
  `--ric-surface-blur`) are v2-only additions with no v1 counterpart.
- `README.md`/`README.ja.md`: theme count mentioned in the `ricdom/ui` bullet (5 → 7,
  incl. frosted glass for transparent Electron windows) and examples count (5 → 7, the
  stale "five" predated `md-editor.html`'s addition — corrected while touching this line).

### Sizes

- Measured with `gzip -9 -c FILE | wc -c`: `dist/ricdom-ui.iife.min.js` 25,637 → 26,164
  bytes (+527B: two palettes, the `--ric-surface-blur` token in all seven, and the
  `backdrop-filter` declarations on the floating surfaces); `dist/ricdom-ui.css` 6,917 →
  6,966 bytes; `dist/ricdom.iife.min.js` unchanged at 4,877B; `dist/ricdom-md-editor.iife.min.js`
  unchanged at 4,566B.

## [2.0.0-alpha.17] — not yet published

App-C (pilot #5) adopted alpha.16 the same day it was documented and sent back four
small requests (追報 4, 2026-09-17) together with its alpha.16 acceptance record: e2e
102/102, IME confirmed working on Windows 11 with Microsoft IME, and a 177,160-character
document editing at a median 12.5ms per keystroke.

### Added

- **`wrapperClass`/`wrapperStyle` props on `createMdEditor()`** (`MdEditorProps`). Merged
  into the wrapper `div.ric-md-editor`'s `class`/`style`
  (`mergeClass('ric-md-editor', wrapperClass)`) — **not** the inner `<textarea>`'s, which
  keeps receiving its own `class`/`style` exactly as before. Requested by App-C so a
  consumer can size the wrapper itself as a flex item (`wrapperStyle: { height: '100%' }` or
  similar) instead of reaching into the internal `.ric-md-editor` class name from outside.
  Both are stripped from `rest` before it reaches `uiTextarea(...)`, so in the
  `highlight: 'none'` path and the `maxHighlightLength` fallback (where no wrapper is ever
  created) they are silently dropped, by design — documented as part of the existing "byte-
  for-byte identical to `uiTextarea`" FACT in `docs/SPEC.md` §13. Covered by four new tests
  in `tests/mdEditor/mdEditor.test.ts` (wrapper vs. textarea class isolation, wrapper inline
  style, and a deep check that neither prop leaves any trace of itself — nor changes the
  `uiTextarea(rest)`-identity result — in the `'none'` fallback). Measured:
  `dist/ricdom-md-editor.iife.min.js` gzip 4,535 → 4,566 bytes (+31B) — `createMdEditor`'s
  own JS is what changed here, not the shared `ricdom/ui` CSS/bundle (see `Changed` below).

### Changed

- **`.ric-md-editor`'s default `display` changed from `block` to `flex; flex-direction:
  column`.** With `block` (alpha.16, the component's only prior released state), the
  `<textarea>` — an ordinary inline-level-ish flow child — sat below its own inline
  baseline gap inside the wrapper's content box; a consumer who gave the wrapper an explicit
  height (via the new `wrapperStyle` above) and the textarea `style: { height: '100%' }`
  measured the textarea about 18px taller than the wrapper instead of matching it exactly
  (reproduced and confirmed in `tests/browser/uiMdEditor.test.ts` by temporarily reverting
  this CSS change back to `display: block`, which turned that new test red as expected). The
  `<textarea>` itself is **not** forced to `flex: 1` — `rows`/`autoResize` still determine
  its own height inside the flex column unchanged (verified: the existing wrap-parity and
  auto-resize-adjacent browser tests still pass) — `flex-direction: column`'s default
  `align-items: stretch` alone is what removes the baseline gap. This only changes behavior
  for `ricdom/md-editor` consumers (alpha.16 was the only previously released version of
  this component, so there is no earlier baseline to break for anyone else). Measured:
  `dist/ricdom-ui.css` grew by one CSS declaration's worth of text (`block` → `flex;
  flex-direction: column`), 36,271 → 36,296 bytes uncompressed (+25B); `dist/ricdom-ui.iife.min.js`
  gzip stayed at 25,637 bytes (a change this small didn't move the compressed output at
  all). The core (`dist/ricdom.iife.min.js`, gzip unchanged at 4,877B) is unaffected, as
  always, by anything in `ricdom/ui`.

### Docs

- **`docs/SPEC.md` §13**: new props table for `MdEditorProps` (`highlight`, `wrapperClass`,
  `wrapperStyle`); a FACT that the wrapper's stable selector is
  `[data-ricdom-role="md-editor"]` (§11) since class names — including `wrapperClass`'s own
  value — are not a contract; an addition to the existing `highlight: 'none'` FACT stating
  that CSS written against the wrapper (`wrapperClass` or the role selector) is lost
  entirely in `'none'` mode by design, so layout CSS meant to survive both modes belongs on
  the textarea's own `class`/`style` instead; and one new sentence cross-referencing that
  `uiMdPre`/`uiCodePre` `console.warn` once when `window.hljs` is missing but
  `createMdEditor` deliberately never does, so an app using both together can show colored
  fences in the preview but plain ones in the editor if the `hljs` `<script>` loads after
  the editor's first render (load it before both to avoid the mismatch).
- **`examples/md-editor.html`** switched from styling the internal `.ric-md-editor` class
  directly to passing `wrapperClass: 'example-md-editor'` and styling that instead — the
  example now demonstrates the documented way to size the wrapper rather than depending on
  a class name `createMdEditor` doesn't guarantee.

## [2.0.0-alpha.16] — not yet published

### Added

- **`ricdom/md-editor` (new, opt-in subpath)**: `createMdEditor()`, a "`uiTextarea` with
  Markdown syntax colors," requested by App-C (pilot #5, 2026-09-17). The DOM
  element the consumer touches is a real `<textarea>` with the exact same contract as
  `uiTextarea` (value/oninput/selectionStart/setSelectionRange/onpaste/ondrop/onscroll/
  scrollTop/scrollHeight/onkeydown/ref/class/placeholder/spellcheck/autoResize all keep
  working) — a transparent copy of the textarea sits in front of an `aria-hidden`, `island`
  `<pre>` mirror that renders the same text with colored `<span>`s behind it, so the caret,
  IME composition, undo, spellcheck, and screen-reader behavior are all the browser's own,
  untouched. `highlight: 'none'` (or a value over `maxHighlightLength`, default 200,000
  characters) returns byte-for-byte the same node `uiTextarea()` would. The mirror copies
  the textarea's computed font metrics (font/line-height/padding/border) — but **not** its
  `box-sizing`, which the mirror always pins to `border-box` regardless of the textarea's
  own (`.ric-textarea`'s CSS does not set `box-sizing`, so a plain textarea is `content-box`,
  the browser default) — so its line-wrapping stays pixel-identical to the textarea's, and
  re-syncs on `input`/`scroll`/`compositionend` (the last via
  `textarea.addEventListener('compositionend', …)`, not an `on*` prop — see the new core
  FACT below), after every render (rAF + 200ms backstop, like `createScrollPane`), and via a
  `ResizeObserver` on the textarea itself. Also exports
  `tokenizeMarkdown(src)`, the pure line-based tokenizer behind it (front matter, ATX
  headings, fenced code with a language hint passed through `window.hljs` when present,
  blockquotes, lists with task boxes, tables, horizontal rules, inline code/strong/em/
  strike/links/images/autolinks/raw HTML tags) — guaranteed to reconstruct its input
  exactly (`tokens.map(t => t.text).join('') === src`) for any text, including unterminated
  fences/emphasis, CRLF, and astral characters. Token color classes use only
  `color`/`background-color`/`text-decoration`/`text-shadow`/`opacity`/`border-radius` —
  never a property that changes glyph width — since the mirror's wrapping must stay in
  lockstep with the textarea's; `**strong**` is therefore a same-width "fake bold"
  (`text-shadow`) rather than a real `font-weight` change. Ships as its own IIFE
  (`dist/ricdom-md-editor.iife.min.js`, `globalName: ricdomMdEditor`) — importing
  `ricdom/ui` alone does not pull in `createMdEditor`/`tokenizeMarkdown` (verified: 0
  occurrences in `dist/ricdom-ui.iife.min.js`). Eight new `--ric-md-*` theme tokens
  (`--ric-md-heading`/`-emphasis`/`-link`/`-url`/`-code-bg`/`-quote`/`-marker`/`-meta`)
  defined for all five bundled themes, picked up automatically by `exportTheme`/
  `exportSettings`. New roles `md-editor`/`md-editor-mirror` in the `data-ricdom-role`
  registry (§11) — the inner `<textarea>` keeps the plain `textarea` role.

### Fixed

Two defects found in an independent real-Chromium review before this feature merged
(neither was caught by the unit/browser suite as first written — both are now covered by
strengthened `tests/browser/uiMdEditor.test.ts` assertions):

- **Mirror geometry was wrong whenever the textarea was `box-sizing: content-box`** (the
  default — `.ric-textarea`'s CSS never sets `box-sizing`). `applyLayout` copied the
  textarea's own `box-sizing` onto the mirror; with `content-box`, the mirror's declared
  `width` (`clientWidth` + border) was then used directly as its *content* width, instead
  of needing padding subtracted — over-wide by exactly the horizontal padding (measured: a
  233px-content-wide textarea produced a 262px-content-wide mirror, `mirror.scrollHeight`
  814 vs `textarea.scrollHeight` 793, rect width off by 19px+). The original wrapping-parity
  browser test passed anyway because it neither forced a scrollbar nor asserted content
  width directly, and it also never called `applyTheme` (leaving `--ric-pad-x`/
  `--ric-color-border` undefined, which zeroed out the very padding/border the bug depends
  on) — both gaps are now closed. Fixed by no longer copying `boxSizing` and instead pinning
  the mirror to `box-sizing: border-box` unconditionally (`applyLayout`, plus a static
  `box-sizing: border-box` in `MD_EDITOR_CSS` as a defense-in-depth default) — see the new
  SPEC.md FACT.
- **The `compositionend` safety net never fired.** It was wired as an `oncompositionend`
  prop on the textarea node, but browsers expose no IDL event-handler attribute for
  `compositionstart`/`compositionupdate`/`compositionend` (verified:
  `'oncompositionend' in document.createElement('textarea')` is `false` in Chromium), so
  `ricdom`'s `on*` → `el.onxxx = fn` property-assignment mechanism (`src/dom.ts`) created an
  inert expando that was never invoked. The existing IME test passed regardless, because
  Chromium's `input` event (which does work) already covers composing text — it just never
  exercised the `compositionend` path in isolation. Fixed by wiring
  `textarea.addEventListener('compositionend', …)` directly (attached/detached alongside the
  `ResizeObserver`, whenever the observed `<textarea>` element changes) instead of passing
  an `on*` prop; a consumer's own `oncompositionend` prop is no longer special-cased at all
  (it lands on the textarea exactly like any other prop, same as before — it was never
  `createMdEditor`'s to intercept). Documented as a new general core FACT in `docs/SPEC.md`
  §2 (`on*` only fires for events with a native IDL handler attribute), since this
  limitation applies to every `ricdom`/`ricdom/ui` component, not just this one.

### Changed

- **`dist/ricdom-ui.css` and `dist/ricdom-ui.iife.min.js` both grew slightly**, because the
  new component's CSS (`MD_EDITOR_CSS` in `src/ui/cssTemplates.ts`) and its two new
  `UI_ROLE` entries live in the shared `ricdom/ui` module per the existing "CSS ships as one
  file" policy (§9) — even though `createMdEditor`'s own JS is excluded from that bundle
  (see above). Measured: `dist/ricdom-ui.css` 34,778 → 36,271 bytes (uncompressed);
  `dist/ricdom-ui.iife.min.js` gzip 24,994 → 25,637 bytes (+643B, +2.6%). The core
  (`dist/ricdom.iife.min.js`, gzip 4,877B) is unaffected. `dist/ricdom-md-editor.iife.min.js`
  gzip: 4,535B.

## [2.0.0-alpha.15] — not yet published

Two core fixes reported by App-C (pilot #5, alpha.14 report).

### Docs

- **Load `ricdom-ui.css` before the app's own stylesheet.** The sheet always carries base
  rules for inputs, textareas, buttons and selects at single-class specificity (v1's
  `css_for(...)` only injected the requested component families, so apps that never asked
  for those families had nothing to collide with). Placing the `<link>` after the app CSS
  lets equal-specificity library rules win by source order (App-C: monospace body
  font and 14 other rules silently overridden). Documented in TUTORIAL §4, SPEC (FACT), and
  `docs/V1_VS_V2.ja.md`; `injectStyles()` appends to the end of `<head>` and has the same
  ordering caveat.

### Fixed

- **`<select>`'s `value` is now reapplied after the patch path grows `<option>`s, not just
  the build path.** `buildDomNode` already reapplied `el.value` once its children (the
  `<option>`s) had been appended, since a browser ignores a `value` assignment that names an
  option not yet in the DOM — but the patch path called `patchAttributes` (which force-
  reapplies `value` every render) *before* `patchChildren`, so a render that both grows the
  option list and points `value` at one of the new options had its assignment silently
  ignored, and nothing reapplied it afterward. Depending on prior selection state, the value
  either stayed stale or (per a jsdom quirk: appending options while nothing is selected
  re-triggers the browser's own "select the first option" default) snapped back to the first
  option — matching the reporter's exact symptom. Fixed by extracting the existing
  build-path logic into `reapplySelectValue(el, normalized)` (`src/dom.ts`) and calling it
  after `patchChildren` at both patch call sites (`patchChildrenByKey` and
  `patchChildrenByPosition`), still honoring the editing guard (`shouldSkipValueReapply`) so
  a `<select>` the user is actively interacting with is not force-corrected mid-edit.
- **A function value passed to a non-`on*` attribute now warns in dev and is never
  stringified into the DOM**, instead of silently becoming a useless `"function foo() {
  ... }"` attribute string. UI components pass unknown props straight through via
  rest-spread (SPEC §10.5); a consumer migrating from v1's snake_case naming (e.g.
  `transform_image_src` instead of `transformImageSrc`, or `on_resize_end`, which doesn't
  match the `/^on[a-z]/` event-handler pattern either) had the resulting prop silently
  routed to `applyPlainAttr`, which used to just `setAttribute(key, String(fn))` — the hook
  never fired, with no signal anything was wrong. A function is never a meaningful HTML
  attribute value, so `applyPlainAttr` receiving one is now treated as confirmed harm
  (design principle, `docs/DESIGN.ja.md` §29): in dev, `console.warn`s once per attribute
  key (deduped via a module-level `Set<string>` so re-renders don't spam); in both dev and
  production, the attribute is no longer set at all. The warning is baked out of production
  builds via the same `bakedDevMode ?? isDevMode()` dead-code-elimination convention as the
  rest of `src/dom.ts` (verified: 0 occurrences in `dist/ricdom.iife.min.js`, present in
  `dist/ricdom.iife.js`). Core min gzip: 4,831B → ~4,877B (+46B, still well under the
  5,200B ceiling).

## [2.0.0-alpha.14] — not yet published

Result of a v1→v2 parity bulk audit (`docs/V1_PARITY_AUDIT.ja.md`): a systematic,
mechanical cross-check of every v1 (`RicDOM-v1`) inline style, implicit behavior, and
official prop/export against v2, run after all ten pilot migrations completed, since past
gaps of this kind (missing z-index, missing position, missing paint, dropped props,
dropped variants) had only ever surfaced one pilot report at a time. The maintainer triaged
all 17 findings and decided to implement all 8 that were actionable now; the remaining 9
are documentation-only clarifications (see Docs below).

### Added

- **`bindRadiobutton(s, key, options?)` / `bindColor(s, key, options?)`** (`ricdom/ui`):
  the `uiRadiobutton`/`uiColor` counterparts of the existing `bindInput`/`bindCheckbox`/
  `bindSelect`/`bindRange`, restoring v1's `bind_radiobutton`/`bind_color`
  (`ric_ui/control/bind_*.js`), both of which were official v1 APIs that had no v2
  equivalent at all. `bindRadiobutton`'s `name` defaults to `key` (matching v1) and can be
  overridden via `options.name` for the case of two independent groups bound to the same
  `key` (radio inputs sharing a `name` are treated as one group by the browser regardless
  of which component rendered them — a plain HTML constraint, not fixable from userspace,
  documented on `uiRadiobutton` already).
- **`exportSettings(el)`** (`ricdom/ui`): the three-group counterpart of `exportTheme`,
  restoring v1's `export_settings` (`ric_ui/context.js`). Returns `{ theme, density,
  fontSize }` (each a `ThemeVars` object) instead of just the theme-only object
  `exportTheme` returns — `exportSettings(el).theme` always equals `exportTheme(el)`, since
  both use the same variable-name classification. Round-trips directly into
  `applyTheme(el2, exportSettings(el1))`.
- **`version` export** (`ricdom` and `ricdom/ui`): a `string` matching `package.json`'s
  `version` at publish time, restoring v1's `version` export from both `src/ricdom.js` and
  `ric_ui/index.js`. Baked in at build time via a new `__RICDOM_VERSION__` constant
  (`src/env.d.ts`), defined by `tsup.config.ts` for every entry (ESM, CJS, and all four
  IIFE builds) from `package.json`'s `version` field — unlike `__RICDOM_DEV__`, this
  constant is not a dev/prod switch, so it's defined unconditionally rather than left for
  the consumer's own bundler. `vitest.config.ts` defines the same constant (per test
  project, since `test.projects` entries don't inherit a root-level `define`) so
  `version === package.json.version` can be asserted directly in tests without a build
  step. Core min gzip: **4,803B → 4,831B** (+28B, well under the 5,200B ceiling).
- **`DialogProps.triggerVariant?: UiButtonVariant`**: restores v1's `trigger_variant`
  (`ric_ui/popup/create_ui_dialog.js`), applied to the auto-trigger button built from
  `triggerChildren` (the same `ric-button--${variant}` class naming `uiButton` already
  uses). Defaults to `'primary'`, matching v1. Has no effect in controlled mode or when
  `triggerChildren` is omitted (the consumer supplies their own trigger in both cases).
  **Visible change for `2.0.0-alpha.13` and earlier consumers**: the auto-trigger used to
  render as a plain `.ric-button` (v2 carried the v1 key as dead code and never applied
  it), so an existing `triggerChildren` dialog now shows a primary-styled trigger. Pass
  `triggerVariant: 'default'` to keep the plain look. The v1 default was kept on purpose
  (design doc §20: an official v1 behavior is restored by default) rather than freezing
  the accidental alpha look.

### Fixed

- **`createFocusWhen` no longer focuses a `disabled` element**, restoring a guard v1's
  `focus_when.js:45` had (`if (!el.disabled && ...) el.focus();`) that `createFocusWhen`
  never picked up when it was ported. When the `ref`'d element is found but `disabled`, the
  focus call is now skipped — silently, without the "ref not found" `console.warn`, since
  the ref *was* found; `disabled` is an ordinary, consumer-intended state, not a
  misconfiguration.
- **`UiInputProps` now declares `maxlength?: number`**, matching v1's `ui_input.js` (same
  lowercase attribute name, same as `UiTextareaProps.maxlength` already had). The attribute
  itself already worked at runtime (it passed through the existing rest-spread contract
  undeclared), so this is a type-only fix — `uiInput({ maxlength: 10 })` previously worked
  without type errors only because of the props interface's index signature, but wasn't
  discoverable from the type or documented.
- **`internal/hljs.ts`'s `warnHljsMissing` no longer assumes `console`/`console.warn`
  exist**, restoring a guard v1's `_factory_helpers.js:59-69` had
  (`typeof console === 'undefined' || typeof console.warn !== 'function'`) that was lost
  when the helper was ported to v2. In an environment without a usable `console`, the
  function now returns without marking the "already warned once" flag, so a
  `console.warn` still fires the first time it's called after `console` becomes usable
  (rather than a broken `console.warn` call throwing, or a real warning opportunity being
  permanently consumed by an environment that couldn't have received it anyway).

### Docs

- `src/ui/toast.ts`'s header comment claimed `role`/`aria-live` were "already implemented
  in v1, inherited as-is" — false; grepping v1's `create_ui_toast.js` in full confirms it
  has neither attribute. Corrected to state these are new in v2.
- `docs/V1_VS_V2.ja.md`: five clarifications from the audit — (1) `.ric-dropdown__trigger--label`'s
  CSS `width` is `auto` in v2 vs. `100%` in v1, an intentional change three pilots
  (App-D, App-F, App-A) have already confirmed doesn't affect their layouts; (2)
  `watch_outside_click` has no v2 equivalent (it was a five-line internal helper in v1;
  the one-line `document.addEventListener('pointerdown', ...)` replacement is now spelled
  out); (3) `create_ui_panel` (the stateful panel factory) is gone — express the same
  result as a stateless `uiPanel` plus `applyTheme` on the element (a themed "island");
  (4) `class` now additionally accepts a `Record<string, boolean>` truthy-key map, on top
  of the string/array forms v1 had; (5) there is no v2 equivalent of `bind_tabs` — it's
  unnecessary, since `createTabs` itself now handles both controlled and uncontrolled
  modes internally.
- `docs/SPEC.md`: four FACTs added — (1) no built-in mechanism keeps multiple
  `applyTheme`d roots in sync (no `ric-theme-change`-style event exists; the consumer
  calls `applyTheme` on every root itself); (2) popup/dropdown positioning is
  viewport-based only, with no containing-block search up the DOM tree (v1's
  `_get_portal_cb`/`_get_expand_ref` are not ported — could theoretically diverge inside a
  `cyber`/`aqua` `.ric-panel`'s `backdrop-filter`, unconfirmed in practice); (3) `on*`
  handling of `null`/`undefined` is subtle and phase-dependent (build vs. patch) but,
  after reading both `src/dom.ts` and v1's `src/ricdom.js`, turns out to be identical
  between v1 and v2 — documented so it isn't mistaken for v2-only behavior; (4) a tweak
  folder is a `<button aria-expanded>` + `<div role=region hidden>`, not v1's native
  `<details>` — functionally equivalent except for in-page find's automatic-expand
  behavior on closed `<details>`, which the `hidden` `<div>` doesn't reproduce (revisit
  with `hidden="until-found"` if requested).
- `docs/API_AUDIT.ja.md`: addendum for the five new/changed public API surfaces above
  (`bindRadiobutton`, `bindColor`, `exportSettings`, `version`, `DialogProps.triggerVariant`),
  confirming naming-convention compliance.
- `docs/V1_PARITY_AUDIT.ja.md`: table rows #1–#8 updated to record that all eight were
  implemented in this release.

## [2.0.0-alpha.13] — not yet published

A differential-experiment report from the ninth pilot (App-A), confirmed against the code
by the maintainer before implementation: 2.0.0-alpha.11's array dev-warning coverage (above)
broke the very canon pattern it was supposed to make silent.

### Fixed

- **The `app.pages = [...app.pages]` canon corrupted the raw state with dev-only Proxies, a
  2.0.0-alpha.11 regression.** Reading an array through reactive state in dev now returns it
  wrapped for the deep-assignment warning (2.0.0-alpha.11); spreading that wrapped array
  (`[...app.pages]`) reads each element through the wrapper's own `get` trap, which handed
  back a wrapper Proxy for every object element instead of the underlying raw object — and
  the fresh array built from that spread, containing those Proxies, was then written straight
  into the raw state on the top-level assignment. Pilot's differential experiment: before the
  spread, `util.types.isProxy(state.pages[0])` is `false`; after it, `true`. From there it
  compounded — reading `pages[0]` again wrapped an already-wrapped Proxy in a second one
  (`deepWarnProxies`'s cache is keyed by the raw object, so a Proxy passed back in got its own,
  separate cache entry), and the nine mutating array methods apply the real method to
  `target`, which by then was an inner Proxy rather than the raw array — so
  `app.pages[0].nodes.push({})`, which should record exactly one pending warning, recorded
  three (`push()`, plus `nodes[0]` and `nodes.length` from element writes happening *inside*
  `push` now going through that inner Proxy's own `set` trap instead of bypassing it). Spread
  three times in a row and the raw state object itself held nested Proxies deep enough that
  `structuredClone()` on the *raw* state (not a value read from it) started throwing
  `DataCloneError` too. The fix (`src/reactivity.ts`) is two-layered, per the pilot's own
  proposal: (1) every place that wraps a value for the warning (or for the existing one-level
  child-Proxy tracking) first normalizes it back to the raw object if it turns out to already
  be a Proxy this library produced, via a shared `Proxy → raw` `WeakMap`, so wrapping is
  idempotent and a cache lookup by a Proxy always resolves to the same entry as a lookup by
  its raw target; (2) every `set` that can receive a value coming from outside (the top-level
  Proxy, the one-level child Proxy, and the warning Proxy's own `set`) now recursively
  unwraps whatever it's given — plain objects and arrays are walked and any Proxy found
  anywhere inside is replaced with what it wraps — before storing it, so a nested spread like
  `{ ...app.pages[0], nodes: [...app.pages[0].nodes] }` can't leave a Proxy behind either. A
  branch that finds nothing to unwrap returns the exact same reference it was given (no
  incidental copying), and a circular reference is not walked twice. Both of the above are
  dev-only (`bakedDevMode ?? isDevMode()`, same discipline as everywhere else in the file) —
  in production this code path doesn't exist, since state reads there are never wrapped in
  the first place. See `docs/SPEC.md` §3 for the updated FACT.

### Verified

- Unit (jsdom, `tests/arraySpreadProxyLeak.test.ts`, new): confirmed red-first against the
  pre-fix code — `app.pages[0].nodes.push({})` after a deep write + `app.pages =
  [...app.pages]` in a separate task warned 3 times (now 1); `util.types.isProxy(raw.pages[0])`
  was `true` after the spread (now always `false`, checked directly against the object passed
  into `createReactiveState`, not a value read back through it); the nested-spread case left a
  Proxy in `raw.pages[0].nodes`/`.page` (now doesn't); `structuredClone(raw)` after three
  spreads threw `DataCloneError` (now succeeds). Also covers: a `wrapChild` Proxy
  (`app.user`) assigned into a fresh array unwraps to the original raw object (same
  reference, since nothing inside it changed); the same raw object always gets back the same
  cached warning Proxy, before and after a spread that doesn't otherwise touch it; assigning a
  value that contains no Proxy anywhere stores the exact same reference (no copying); in
  production the new unwrap code doesn't run at all (assignment stores the given reference
  unchanged). The existing deferred-warning suites (`tests/deepAssignPendingDiscard.test.ts`'s
  four canon-is-silent cases, one forgot-to-trigger case, and the await-crosses-a-task case;
  `tests/devArrayDeepWarning.test.ts`) are unaffected by this change. 582 unit tests total
  (was 573).
- Core min gzip: **4,801B → 4,803B** (+2B; raw minified byte length 12,140B → 12,141B, +1B).
  Confirmed via `grep` (after decoding `\uXXXX` escapes) that none of the new dev-only code —
  `rawByProxy`, `toRaw`, `isPlainRecursable`, `unwrapDeep` — nor any of their identifying
  calls (`Object.getPrototypeOf`, an extra `Object.keys`, a `WeakSet`) appear anywhere in
  `dist/ricdom.iife.min.js`; `new WeakMap`/`new Proxy` counts are unchanged from the prior
  release. The always-shipped code paths this change touches (`wrapChild`, the top-level
  `set` trap) were deliberately written so their production branch is byte-identical, source
  line for source line, to what shipped before this release — confirmed by pretty-printing
  and diffing both bundles, which shows every changed line is a pure minifier identifier
  rename (same total statement count, 406 lines either way), not new logic. The remaining +2B
  is minifier identifier-slot churn from the larger dev-only source, not a functional
  addition. Dev IIFE gzip: 8,229B → 8,633B (+404B, the actual cost of the new dev-only
  idempotency/unwrap machinery; no ceiling applies to the dev IIFE).

## [2.0.0-alpha.12] — not yet published

A report from the tenth pilot (App-F, an App-B-derived Electron app that migrated
successfully at alpha.9), triaged and verified by the maintainer before implementation.

### Changed

- **`createPopup`/`createDropdown` now light-dismiss on an outside click instead of
  swallowing it.** Before this release, opening either component rendered a full-viewport
  `.ric-popup__overlay` with `pointer-events: auto` and an `onclick` that closed it — since
  the overlay covers the entire viewport, a click meant for anything else underneath it was
  entirely consumed: closing the popup/dropdown was the only effect, and the actually-intended
  target required a *second* click. This surfaced as a 30-second Playwright actionability
  timeout on an "open a dropdown, then click a different button" E2E test (the overlay
  intercepted the click, so the target button was never considered actionable), and as "the
  first click just closes it" for real users. The overlay element is unchanged in every other
  respect (still rendered while open, same `.ric-popup__overlay` class, same `popup-overlay`
  role, same z-index) — it is now `pointer-events: none` and carries no `onclick`, existing
  purely as a visual/role marker. Closing is now driven by a `document` `pointerdown` listener
  (capture phase, bound only while open, unbound on close/`dispose()`) that closes
  (`doClose()`, no forced focus restore) whenever the pointerdown's target is outside both the
  rendered body and the trigger button — a click on the trigger itself is excluded from this
  check and left entirely to the trigger's own existing open/close toggle, so a second click on
  the trigger still closes exactly once and still restores focus to it. This mirrors HTML's own
  `popover="auto"` light-dismiss behavior rather than a modal backdrop; `createDialog`'s
  `.ric-dialog__overlay` is deliberately unaffected (it stays a `pointer-events: auto` modal
  backdrop by design). See SPEC.md §10.3.1e for the full FACT.

### Fixed

- **`DropdownProps.label` was `string`-only** while `PopupTriggerObject.label` (the
  equivalent field on `createPopup`'s trigger object form) had already been `RicNode |
  RicNode[]` since 2.0.0-alpha.2 — a label mixing in a `uiIcon(...)` (e.g. `[uiIcon(ICON),
  ' テーマ']`) could be built for a popup trigger but not for a dropdown trigger, an
  asymmetry with no reason behind it. `DropdownProps.label` is now `RicNode | RicNode[]` to
  match; a plain string still works exactly as before (`string` is a `RicNode`). Type-only
  change, no behavior change: the implementation already just needed
  `Array.isArray(label) ? label : [label]` fed into the label `<span>`'s `children`.

### Docs

- **`docs/V1_VS_V2.ja.md`**: added a note to the machine-conversion section that a vdom
  generator *vendored from an upstream project* (one that still returns v1-shaped `{ tag,
  ctx }` nodes — e.g. App-F syncing App-B's dxf-to-svg generator) should be excluded from a
  repo-wide `ctx`→`children` conversion entirely; convert only at the single boundary where
  its output enters your own tree (a recursive `ctx`→`children` pass in the adapter), and drop
  that boundary conversion once the upstream project itself moves to v2. Also noted, in the
  same section: a conversion script should print how many replacements it made — a past
  incident lost the `\b` word-boundary escape when a regex was piped through a shell heredoc,
  silently reducing the match to zero replacements. `docs/SPEC.md` §10.3.1a gained a short
  paragraph on `label`'s type (both components now share `RicNode | RicNode[]`), §10.3.1e is
  a new FACT for the light-dismiss behavior above, and `docs/API_AUDIT.ja.md` gained a
  post-audit tracking entry for the `DropdownProps.label` type change. §3 gained a FACT (from
  an 11th-pilot report) spelling out that *any* same-task top-level trigger clears the whole
  deep-assignment pending set regardless of path, and the array-mutating-method dev warning's
  parenthetical was corrected (it used to claim mutating methods were undetected, which was
  stale leftover text from before alpha.11 — they are detected and warned on).

### Verified

- Unit (jsdom): `DropdownProps.label` accepting a `RicNode[]` (icon + text) renders both parts
  in the trigger button, label mode still detected via the same truthiness check. 573 unit
  tests total (was 572).
- Real browser: new light-dismiss coverage in `tests/browser/uiPopup.test.ts` (4 tests) and
  `tests/browser/uiDropdown.test.ts` (3 tests) — outside click closes and the same click still
  reaches an unrelated button's own `onclick` (confirmed red against the pre-fix code: a
  `userEvent.click` on the outside button hit a 14-second-plus Playwright actionability
  timeout, `<div class="ric-popup__overlay">... subtree intercepts pointer events`, reproducing
  the reported bug exactly), a click inside the body (dropdown: toggling a checkbox; popup: a
  non-menuitem area) does not close it, a second click on the trigger still closes exactly once
  and still restores focus to it (this assertion catches a regression where the outside-click
  path would otherwise also fire on the trigger's own click and suppress the toggle's focus
  restore), and a popup opened via `openAt()` (no trigger ever clicked) still light-dismisses on
  an outside click. `tests/browser/portalContract.test.ts` gained one more cross-component
  case (popup + dropdown) for the same "closes and the click passes through" contract, using
  the file's existing build/open harness. 139 browser tests total (was 130).
- `npm run test:examples` (production IIFE) unaffected: 0 deep-assignment/console warnings,
  all 6 example pages pass.
- Core min gzip: **unchanged at 4,801B** (no core files touched — `src/*.ts` at the top level
  was not modified, only `src/ui/popup.ts`/`dropdown.ts`/`cssTemplates.ts`). UI IIFE min gzip:
  24,408B → 24,975B (+567B; the `document`-level pointerdown listener, its bind/unbind
  bookkeeping, and the new trigger-marker attributes/queries, duplicated across
  `createPopup`/`createDropdown`).

## [2.0.0-alpha.11] — not yet published

A minimal-repro report from the ninth pilot (App-A), confirmed against the code by the
maintainer before implementation: the dev-mode deep-assignment warning (`src/reactivity.ts`)
never fired for anything reached through an array, at any depth, because the code that wraps
values for the warning skipped arrays outright. Since list-shaped state (`pages[]`, `items[]`)
is exactly the shape most consumers reach for the deepest assignment, this was a real blind
spot in the warning's coverage, not a cosmetic gap.

A second finding from the same pilot, this time as a push-before-merge review rather than a
runtime repro: extending the warning to arrays (below) made an existing problem with its
*timing* much more visible. v1's own documented pattern for a deep update writes the nested
value in place and only afterward triggers the render that will pick it up
(`app.pages[0].page.width = 1; app.pages = [...app.pages];`) — assign first, trigger second.
Warning at the moment of the first line, which is what this warning had always done, fires on
every single instance of that canon-compliant pattern; App-A's codebase had several dozen
call sites in exactly that shape, producing hundreds of runtime warnings and burying the one
case the warning exists to catch. See "Changed" below for the fix.

### Added

- **Dev-mode deep-assignment warning now covers arrays, from the first level down.** Reading
  an array through reactive state in a dev build (`dist/ricdom.iife.js`, or `NODE_ENV !==
  'production'` in ESM/CJS) now returns a read-only-style Proxy of it, matching what already
  happened for plain objects one level deep. Element assignment (`arr[0] = x`), `length`
  assignment, and `delete arr[i]` warn with the element's full path (e.g.
  `"pages[0].page.width"`); reading further into an object or array reached through an index
  keeps recursing through the same wrapping, so `app.pages[0].page.width = 1` now warns
  exactly like `app.o.p.q = 2` already did (subject to the deferred timing described under
  "Changed" below). The nine mutating array methods
  (`push`/`pop`/`shift`/`unshift`/`splice`/`sort`/`reverse`/`fill`/`copyWithin`) queue at most
  one warning per *call*: the wrapped method records one pending entry, then applies the real
  method directly to the underlying (unwrapped) array, so a `sort()` on a five-element array
  doesn't produce five pending entries from element writes happening inside the sort. Every
  non-mutating read — `map`/`filter`/`slice`/`forEach`/`find`/`includes`/`indexOf`/`join`/
  `concat`/`flat`/`entries`/`keys`/`values`/`for...of`/`Array.isArray()`/`JSON.stringify()`/
  `length` reads — stays silent and returns the same values a production build would. **What
  does not change**: arrays remain entirely untracked for render scheduling at any depth
  (`app.list = [...app.list]` is still the one supported replacement pattern) — this release
  only extends the dev *warning*'s coverage to match that existing tracking rule, it does not
  change what gets tracked. Production (`.iife.min.js`, `__RICDOM_DEV__` baked `false`) is
  unaffected: array reads stay the plain, unwrapped array, and the new code is fully removed
  by dead-code elimination (core min gzip essentially unchanged, see below).

### Changed

- **The deep-assignment dev warning no longer fires at the moment of assignment — it is
  deferred to the end of the current task, and only fires if the task ends without anything
  ever triggering a render.** (Push-before-merge finding from the ninth pilot, App-A, see
  above.) A deep `set`/`deleteProperty`/mutating-array-method call now only records its path
  in a small per-`createApp` pending set and schedules a single `queueMicrotask` flush,
  instead of calling `console.warn` immediately. Anything that means "the render will pick
  this up" — a tracked top-level or one-level-deep assignment (i.e. anything that calls
  `notify`), or an explicit synchronous `renderNow()` — clears the entire pending set before
  that microtask runs, because the render it triggers re-reads the whole state tree and
  therefore also picks up the deep write made earlier in the same task, tracked or not. Only
  entries still pending when the microtask actually runs produce a `console.warn`, one per
  distinct path (repeated assignments to the same path within the task collapse into a single
  warning). This makes v1's own canonical deep-update pattern — write deep, then trigger by
  touching something tracked, in the same synchronous task — entirely silent, which it was
  never supposed to warn about in the first place. An assignment that never gets picked up in
  the same task, including one separated from its trigger by an `await` (a `queueMicrotask`
  runs before the next tick resolves, so the flush has already happened by the time execution
  resumes), still warns — this is intentional, not a gap, since state left half-updated across
  an `await` is a real staleness window independent of this warning.

### Docs

- **`docs/SPEC.md` §3** split the previous single "arrays are never wrapped" sentence into
  two separate claims that were being conflated: tracking (unchanged, arrays never
  scheduled a render at any depth) and the dev warning (changed by this release, arrays now
  wrapped from the first level down). Added a FACT: because dev-mode reads return Proxy
  wrappers, passing a value read from state straight into `structuredClone()` or
  `postMessage()` throws `DataCloneError` in dev builds (this was already true for plain
  objects below the first level; it is now also true for arrays from the first level down).
  This is a consequence of the wrapping the warning needs, not a bug — copy the value first
  (`JSON.parse(JSON.stringify(v))` or a spread) if you need to hand it to one of those APIs.
  Rewrote the warning's own description to explain the deferred/`queueMicrotask` timing above,
  including the v1-canon-is-silent and await-crosses-a-task-boundary-and-still-warns FACTs.
  `docs/TUTORIAL.md` §3 updated to match (a couple of sentences, no structural change).

### Verified

- Unit (jsdom): the table of previously-invisible cases (`app.arr[0].x`, `app.arr[0].p.q`,
  `app.pages[0].page.width`, the `app.pages = [...app.pages]` canon staying silent) each
  warn exactly once after a microtask flush (or zero times for the canon replacement, checked
  both immediately after the assignment and after the flush); `push`/`splice`/`sort` each
  warn exactly once per call; `map`/`filter`/`for...of`/`Array.isArray`/`JSON.stringify`/
  `length` produce no warnings; production (`NODE_ENV=production`) leaves the array unwrapped
  (`state.arr === raw.arr`). New: a dedicated suite for the deferred-timing contract
  (`tests/deepAssignPendingDiscard.test.ts`) covers the four App-A-canon cases (deep write
  + array spread in the same task, deep write + unrelated top-level `++`, several deep writes
  batched before one spread, deep write + `renderNow()`) staying silent, plus the
  forgot-to-trigger cases (single path, same path repeated, two distinct paths, a lone
  `push()`) still warning, plus the await-crosses-a-task case warning even though a trigger
  eventually follows. Confirmed red-first against the pre-fix code (commit `99dd2d7`): all
  four App-A-canon cases produced warnings there (1, 1, 2, and 1 respectively) before this
  fix. 572 unit tests total (was 559).
- Real browser (`tests/browser/devIifeWarn.test.ts`): `dist/ricdom.iife.js` warns once for
  `app.pages[0].page.width = 1` alone, after a microtask flush, and stays silent for the same
  write followed by `app.pages = [...app.pages]` in the same task (new tests, both cases);
  `dist/ricdom.iife.min.js` does not warn for the same assignment and does not wrap the array
  (`structuredClone` succeeds); `dist/ricdom.iife.js` throws on `structuredClone(app.arr)`
  (the FACT above, pinned as a regression test). 130 browser tests total (was 129).
  `npm run test:examples` (production IIFE, unchanged) and a one-off dev-IIFE pass over the
  same `examples/*.html` (not checked in — swaps in `ricdom.iife.js`/`ricdom-ui.iife.js` and
  exercises each page's tabs/accordion/collapse/popup triggers) both produced zero deep-
  assignment warnings, confirming the examples and UI components' existing `.map()`-over-
  `items` render code isn't a false positive under the new coverage or the new timing.
- Core min gzip: **4,767B → 4,801B** (+34B; raw minified byte length 12,053B → 12,140B,
  +87B). The only string from this change that survives in `dist/ricdom.iife.min.js` is the
  `pending` property name, reached through `clearPendingDeepWarnings()` — the one function
  `renderNow()` must call unconditionally (across a module boundary, so esbuild can't fold it
  away) to discard pending warnings before its synchronous re-render, the same kind of small,
  always-present exception `isDevMode()` itself already is. Confirmed via `grep` (after
  decoding `\uXXXX` escapes) that none of the other new strings — `pending` context internals
  (`microtask`, `queueMicrotask`, `flushScheduled`, `PendingWarnCtx`, `scheduleFlush`,
  `recordPendingWarning`, `pendingWarnByRawState`) or the new warning wording (`発火されませ
  んでした`) — appear anywhere in the production bundle. Dev IIFE gzip: 7,956B → 8,244B
  (+288B, the actual cost of the new dev-only pending/microtask machinery, which is fine
  since the dev IIFE has no gzip ceiling).

## [2.0.0-alpha.10] — not yet published

Four reports from the ninth pilot migration (App-A = a RicUI theme/component designer,
5,647 lines + 906 tests, distributed as a self-contained HTML bundle built with v1's LZ
self-extraction tool), triaged and verified against the code by the maintainer before
implementation.

### Added

- **`createDensity(base, overrides)` / `createFontSize(base, overrides)`** (`ricdom/ui`):
  the `density`/`fontSize` counterparts of `createTheme`, restoring v1's
  `create_density`/`create_font_size` (`ric_ui/context.js`), which return a plain variable
  map as a value rather than requiring `applyTheme` to be called first. Before this
  release, reading a density/font-size preset's computed CSS variables required calling
  `applyTheme` on a detached element and reading them back off `el.style` — undocumented,
  and dependent on `applyTheme`'s internal (non-public) variable names. Both functions
  accept a bundled name or your own `ThemeVars` object as `base`, merge in `overrides`, and
  return a `ThemeVars` object suitable for passing straight into
  `applyTheme(el, { density: createDensity(...) })` / `applyTheme(el, { fontSize:
  createFontSize(...) })` — this round-trips exactly with what `applyTheme` computes from
  the same name. An invalid string `base` warns using the same rule as `applyTheme`'s
  invalid-name warning (dev builds only), since both reuse the same name-resolution
  helpers.
- **Unminified dev IIFE builds**: `dist/ricdom.iife.js` / `dist/ricdom-ui.iife.js`, built
  without `NODE_ENV` statically inlined to `'production'` and without minification.
  `dist/ricdom.iife.min.js` / `dist/ricdom-ui.iife.min.js` remain the production builds,
  unchanged (still subject to the core gzip ceiling). Before this release, the only IIFE
  builds shipped were the production ones, which meant the dev-mode console warnings
  documented elsewhere in this project (deep-assignment tracking, duplicate keys, etc.)
  could not actually be observed by anyone using the single-`<script>`-tag distribution
  form, contradicting the "dev builds warn" story told everywhere else in the docs. This
  mirrors the development/production split React and other major libraries ship. Use the
  `.iife.js` build during development, `.iife.min.js` for what you ship — see the README
  Quick start.

### Fixed

- **The IIFE builds now assign their global explicitly, so they survive being `eval`'d
  inside a function scope (#App-A)**: esbuild's IIFE output is a bare top-level `var
  ricdom=(()=>{...})();` (same for `ricdomUI`). A normal `<script>` tag executes at global
  scope, where a top-level `var` becomes a `window` property, so this was never a problem
  for ordinary usage — but App-A's self-contained HTML bundle restores its embedded code
  through v1's LZ self-extraction tool, whose decompression wrapper evaluates the restored
  source as `(()=>{ eval(s) })()`, i.e. **inside a function scope**. A `var` declared inside
  a function scope is local to that function and never reaches `window`/`globalThis` at
  all, so after decompression, `window.ricdom` (and `window.ricdomUI`) simply didn't exist
  — even though the exact same code, loaded via a plain `<script src>`, worked fine. v1's
  own LZ-self-extracting builds already carried an explicit global assignment as protection
  against exactly this, and v2's esbuild-based IIFE output never picked up the equivalent —
  an asymmetry nobody had reason to notice until a consumer combined the two independently
  evolving tools. Fixed by adding a `footer: { js: 'globalThis.ricdom=ricdom;' }` (`ricdomUI`
  analogously) to each of the four IIFE entries in `tsup.config.ts` — a statement in the
  same lexical/function scope as the preceding `var` declaration can always read it,
  regardless of how many scopes the whole file itself is nested inside when it runs. New
  tests in `tests/browser/iifeSmoke.test.ts`/`uiIifeSmoke.test.ts` evaluate the built file
  via `new Function(code)` (which, like the LZ tool's `eval`, creates a fresh function
  scope) and assert `globalThis.ricdom`/`globalThis.ricdomUI` end up defined; both were
  confirmed red (the global stayed `undefined`) before the footer was added. Core gzip:
  **5,169B → 5,182B** (+13B, `globalThis.ricdom=ricdom;` on the core build only — the `ui`
  IIFE has no gzip ceiling), still under the 5,200B budget.
- **CSS-loaded detection (`warnIfStylesMissing`) no longer false-positives when the raw CSS
  is inlined directly into a `<style>` tag (#App-A)**: the check only ever looked for
  `injectStyles()`'s own marker (`style[data-ricdom-role="styles"]`) or a
  `link[href$="ricdom-ui.css"]`, so a single-file distribution that embeds
  `ricdom-ui.css`'s text directly inside a plain `<style>` tag (as App-A's self-contained
  HTML bundle does) matched neither, and was warned at as "not loaded" even though the
  styles were, in fact, present and working. Fixed by additionally scanning
  `document.styleSheets` for a `CSSStyleRule` whose selector includes `.ric-button`
  (cross-origin sheets, which throw on `.cssRules` access, are skipped and don't count
  against the check) — checking whether ricdom's rules are actually *in effect* is a more
  direct test than looking for a particular loading mechanism, and covers any future
  loading method the same way. `buildStylesheet()`'s output also now starts with a
  `/*! ricdom-ui */` marker comment (kept by most minifiers due to the `/*!` convention) as
  a human-readable identifier, independent of the `styleSheets` check that actually drives
  the warning. New browser tests in `tests/browser/uiStylesInlineDetect.test.ts` cover:
  inlined raw CSS in a `<style>` (no warning — confirmed red before the fix), nothing
  loaded (warns once), an existing `<link>` (no warning), and an unrelated `<style>` that
  doesn't contain `.ric-button` (still warns).
- **`dist/ricdom.iife.min.js` (production) no longer ships live dev-mode warning code in a
  plain browser with no `process` global** — the primary target of a `<script src>`
  distribution. `isDevMode()` (`src/reactivity.ts`) previously read
  `typeof process === 'undefined' || typeof process.env === 'undefined' ||
  process.env.NODE_ENV !== 'production'`; tsup's `define` only replaces the
  `process.env.NODE_ENV` token, so the first two `typeof` guards stayed live code and
  evaluated `true` whenever `process` didn't exist, making `isDevMode()` return `true` in
  "production" too — the deep-assignment and duplicate-`key` warning code (and their
  strings) shipped active, un-eliminated, in every alpha.9-and-earlier `.iife.min.js`.
  Fixed by introducing a build-time constant `__RICDOM_DEV__` (`declare`d in
  `src/env.d.ts`), baked to `false`/`true` by `tsup.config.ts`'s `define` for the four IIFE
  entries (`.iife.min.js`/`.iife.js`, core and `ui`) and left unset for ESM/CJS. The two
  call sites (`src/reactivity.ts`'s deep-read trap, `src/dom.ts`'s duplicate-`key` check)
  reference the baked constant with it as the **left** operand of `??`/`&&`
  (`bakedDevMode ?? isDevMode()`, dev-flag check before the other condition) rather than
  calling `isDevMode()` directly — esbuild does not propagate a function's constant return
  value across the call boundary, so calling `isDevMode()` directly left the warning code
  physically present (confirmed by direct esbuild experiments during this fix); only a
  bare constant referenced first in the condition gets properly dead-code-eliminated.
  `tests/browser/devIifeWarn.test.ts` no longer shims `window.process` — it now asserts the
  real condition (no `process` global at all) directly. Core gzip: **5,182B → 4,774B**
  (net **−408B**, comfortably under the 5,200B ceiling — the removed dead code was larger
  than the constant-check overhead added).
- **`dist/ricdom-ui.iife.min.js` (production `ui`) no longer ships its three dev-only
  warnings live in a plain browser with no `process` global** — the same root cause as the
  core fix above. `src/ui/internal/pureHelpers.ts` has its own copy of `isDevMode()` (kept
  separate on purpose: `ricdom/ui` has zero runtime dependency on the core), and it had the
  identical `typeof process` guard hole; the `__RICDOM_DEV__` `define` already added to the
  `ui` IIFE entries by the core fix had no effect because this copy never read it. Fixed the
  same way: a `bakedDevMode` top-level constant in `pureHelpers.ts`, and the three call
  sites (`createFocusWhen`'s "ref not found", `uiInlineMenu`'s "parent has no position",
  `applyTheme`'s "invalid theme/density/fontSize name") now reference it as the **left**
  operand (`bakedDevMode ?? isDevMode()`, or `!(bakedDevMode ?? isDevMode())` for the
  early-return form) instead of calling `isDevMode()` directly. Two more esbuild
  observations were made while doing this and are documented in the source comments:
  (1) in one bisection with direct esbuild builds (0.27.7), `bakedDevMode` placed *after*
  the `UI_ROLE` object literal stayed a live variable at every call site and the warnings
  survived, while placing it first in `pureHelpers.ts` let them fold — a second,
  independent set of clean rebuilds could **not** reproduce the failure with the original
  order, so the causal rule is unconfirmed; the constant is kept at the top of the file
  because that ordering is harmless and is the configuration that was verified;
  (2) esbuild's tree shaking decides which declarations to keep from
  parse-time reference counts, before the constant is substituted, so guarding the *call*
  to a separate helper (`if (baked ?? …) scheduleParentPositionCheck()`) removed the call
  but left the helper — and its warning string — in the bundle. `uiInlineMenu` therefore
  puts the check as an early return *inside* `scheduleParentPositionCheck`, which lets
  esbuild fold the whole body (rAF + `getComputedStyle` scan) down to an empty function.
  Verified by escape-aware grep (esbuild emits `\uXXXX` for non-ASCII) that all three
  warning strings are absent from `dist/ricdom-ui.iife.min.js` and present in
  `dist/ricdom-ui.iife.js`. `ui` gzip: **24,970B → 24,472B** (net **−498B**).
  `tests/browser/devIifeWarn.test.ts` gained the `ui` counterpart of the core assertions
  (`applyTheme` with an invalid `density` warns from `.iife.js`, stays silent from
  `.iife.min.js`, in a real browser with no `process` global).

### Docs

- `docs/V1_VS_V2.ja.md`: noted that `density`'s valid values are the same three
  (`comfortable`/`compact`/`tight`) in both v1 and v2 — v1 silently fell back to the
  default for anything else (e.g. `spacious`) too, it just never warned about it; added
  notes on the LZ self-extraction footer fix and the inline-`<style>` CSS-detection fix
  above; noted that `createTabs` is a stateful component (`app.use()` required) where v1's
  `ui_tabs` was a pure function.
- `CHANGELOG.md` (this entry) and `package.json` version bumped to `2.0.0-alpha.10`.
- README (EN/JA): one line after the Quick start snippet pointing at `.iife.js` (dev,
  warnings enabled) vs. `.iife.min.js` (what to ship).
- `docs/SPEC.md` §8 (Themes): documented `createDensity`/`createFontSize`.
- `docs/API_AUDIT.ja.md`: addendum for the two new `ricdom/ui` exports, confirming naming
  convention compliance (`create` + noun, same shape as `createTheme`).
- `docs/SPEC.md` §3 ("Dev-mode warning for untracked deep assignment"): corrected the
  false "dead-code elimination removes this in the shipped bundle" claim to describe the
  actual per-distribution-format behavior (`.iife.min.js` DCE'd via `__RICDOM_DEV__`,
  `.iife.js` always warns, ESM/CJS defer to the consumer's bundler, a no-bundler ESM import
  falls back to dev mode) — see the `isDevMode()` fix above.
- `docs/SPEC.md` §8 (`applyTheme` invalid-name warning FACT) and §10.3.2
  (`createFocusWhen`): replaced the bare `process.env.NODE_ENV !== 'production'` wording
  with the same per-distribution-format rule for `ricdom/ui` (`ricdom-ui.iife.min.js` DCE'd
  via `__RICDOM_DEV__`, `ricdom-ui.iife.js` always warns) — see the `ui` fix above.

## [2.0.0-alpha.9] — not yet published

Five reports from the eighth pilot migration (App-E, an Electron
classic-script + `contextIsolation` app using both `ricdom`/`ricdom/ui` as IIFE globals,
confirmed migrated successfully at `2.0.0-alpha.8`), triaged and verified against the code
by the maintainer before implementation.

### Fixed

- **`createDialog`/`createPopup`/`createDropdown` had no `z-index`, so `createSplitter`'s
  divider could draw on top of them (#1)**: when the CSS layer was split out of inline
  styles into `ricdom-ui.css` classes, the `z-index: 500`/`501` (dialog overlay/body) and
  `z-index: 401` (popup/dropdown overlay/body, tooltip already had it) that v1 held as
  inline styles (`ric_ui/popup/create_ui_dialog.js`, `create_ui_popup.js`,
  `_popup_utils.js`) never made it into the corresponding CSS classes. In practice, any
  other rule that happened to declare a `z-index` — `.ric-splitter__divider { z-index: 1 }`
  being the one that actually surfaced this on a real app — was then the only element with
  a stacking order above `auto`, so it painted over an open modal dialog or an open popup
  menu wherever the two happened to overlap on screen. Fixed by adding
  `.ric-dialog__overlay { z-index: 500 }`, `.ric-dialog { z-index: 501 }`, and
  `.ric-popup__overlay` / `.ric-popup__body` / `.ric-dropdown__body { z-index: 401 }` to
  `src/ui/cssTemplates.ts`, restoring the v1 stacking order (toast 600 > dialog 501 >
  popup/dropdown/tooltip 401) exactly. Giving the portal element itself a stacking context
  was considered and rejected: a consumer using `portalTo` to target their own external
  element (outside `ricdom-ui.css`'s reach) would get no benefit from that, whereas
  per-component `z-index` on the overlay/body classes works regardless of where the portal
  physically lives. New tests in `tests/browser/uiZIndex.test.ts` assert (via
  `document.elementFromPoint()` at the actual overlap coordinates) that an open dialog/popup
  wins over a splitter divider they're made to overlap — both were red before this fix.

### Changed

- **`createDialog`'s default initial focus order is now body → footer → close button →
  root, not "first focusable in DOM order" (#4)**: DOM order for a dialog is header (with
  its `✕` close button) → body → footer, so "first focusable in DOM order" always landed on
  `✕` regardless of what the dialog actually contains — meaning every dialog opened with a
  focus ring on its close button, and a screen reader's first announcement was always
  "Close," ahead of whatever the dialog is actually asking the user to look at or do. `[
  autofocus]` still wins over everything (unchanged); absent that, focus now goes to the
  first focusable inside the body, then the first inside the footer/`actions`, then the `✕`,
  then the dialog root as a last resort. This can change the appearance/behavior of
  existing `2.0.0-alpha.x` consumers whose dialogs have a focusable body or footer — the
  visible focus ring on open moves from `✕` to that element. The `Tab`/`Shift+Tab` focus
  trap's cycle order is unaffected (still plain DOM order); only the one-time initial
  target changed. See SPEC.md §10.3.1c and `src/ui/dialog.ts`'s `focusFirstElement`. Tests
  in `tests/browser/uiDialogFocusOrder.test.ts` cover all four cases (body focusable,
  footer-only, neither, `[autofocus]` still wins) and were red before this fix (asserted
  `document.activeElement` landed on the body/footer target, not `✕`); the pre-existing
  `tests/browser/uiDialog.test.ts` and `uiDialogFocusFilter.test.ts` initial-focus
  assertions were updated to the new order.

### Added

- **`createScrollPane`'s follow-scroll now has the same rAF + 200ms `setTimeout` backstop
  double-up as the core scheduler (#5)**: it previously scheduled its post-render
  `scrollTop` application with a bare `requestAnimationFrame`, which — like the core
  render scheduler this mirrors (`src/scheduler.ts`, §4) — stops firing in a hidden
  Electron window (`backgroundThrottling`, see the new SPEC.md §7 FACT below), silently
  breaking auto-follow there. `src/ui/scrollPane.ts` now races an rAF against a 200ms
  `setTimeout`, whichever fires first applies the scroll position and cancels the other
  (same "first wins, second is a no-op" shape as `src/scheduler.ts`, reimplemented locally
  rather than imported — the state needs to live per scroll-pane instance, and this file is
  outside the `src/*.ts` core). New jsdom unit tests in `tests/ui/scrollPane.test.ts` stub
  a non-firing `requestAnimationFrame` and confirm the 200ms backstop still updates
  `scrollTop` (red before this fix — `scrollTop` never moved), and confirm a healthy rAF +
  the backstop together only apply once.
- **`style?: StyleValue` made explicit on stateless component prop types that were missing
  it** (`uiButton`, `uiInput`, `uiTextarea`, `uiCheckbox`, `uiRadiobutton`, `uiSelect`,
  `uiRange`, `uiColor`, `uiSeparator`, `uiMdPre` — an App-E type-review finding). All of these
  already passed `style` through to the rendered node at runtime via the `[key: string]:
  unknown` rest-spread contract (§10.5); only the TypeScript type was missing it, so `style`
  on these components previously typechecked only by falling through the catch-all index
  signature rather than being a documented, autocompletable prop. No runtime behavior
  change. See SPEC.md §10.5.

### Docs

- **TUTORIAL.md / V1_VS_V2.ja.md**: documented a `createApp` pitfall from the App-E migration
  (#2) — because `createApp` runs its first render synchronously during the call itself, a
  render function that closes over a `const` declared *after* the `createApp(...)` call (in
  the same module) hits a temporal-dead-zone `ReferenceError`, not the `console.error`+NOOP
  of the `use()`-ordering mistake documented alongside it. Cross-referenced with the
  `2.0.0-alpha.8` "`app.render` reassignment" pattern, which is also the fix (the real
  render function isn't called until it's assigned) — the same reason v1 code that assigned
  `handle.render = render` only after wiring up its dependencies never hit this.
- **SPEC.md §7**: added a FACT that a hidden Electron `BrowserWindow` throttles not just
  `requestAnimationFrame` (already documented via the scheduler's backstop, §4) but also
  clamps `setTimeout`/`setInterval` to roughly once per second — so the *backstop itself*
  can lag up to ~1s in a hidden window, not just rAF. Confirmed unchanged from v1 (App-E ran
  the same scenario against both and observed the same ~1s lag in each — a Chromium/Electron
  platform behavior, not a ricdom regression). Recommends
  `webPreferences: { backgroundThrottling: false }` for E2E tests driving a window that
  starts hidden or is backgrounded mid-test.
- **API_AUDIT.ja.md**: noted the `style?: StyleValue` additions above.
- **SPEC.md §2.4 / TUTORIAL.md / V1_VS_V2.ja.md**: documented a second alpha.9 follow-on
  from #4's new default initial focus (App-E, one further finding from the same pilot) — a
  dialog whose body starts with a focusable `textarea`/`input`/`select` has the editing
  guard active from the moment it opens, so a state-driven write to that field is silently
  skipped while it holds focus. This mainly bites E2E tests: `el.click()` never moves focus
  the way a real mousedown does, so a test that opens the dialog and immediately `.click()`s
  a "reset from state" button sees the guard block the write, whereas a real user's click
  would first move focus off the field and unblock it. Not a bug — write such tests as
  `btn.focus(); btn.click();`.

### Tests

- **`tests/browser/uiZIndex.test.ts`** (+1): added a third z-index/divider-vs-dialog
  variant that reproduces App-E's actual DOM shape more closely than the existing two — the
  splitter is *not* routed around via `portalTo` this time, so it ends up as an actual
  sibling of the dialog's own portal, meaning `createDialog`'s `setInert(true)` makes it
  `inert` (the same structure App-E verified with a pixel-diffed `capturePage()`). Since
  `inert` only removes an element from hit-testing and does not affect paint order, the
  test clears `inert` on the splitter right before calling `elementFromPoint()`, so the
  z-index fix is still what's under test rather than the inert side effect. Confirmed red
  against the pre-#1-fix CSS (`elementFromPoint()` returned the divider); also confirmed
  that the same test *without* clearing `inert` stays green against that same pre-fix CSS
  — i.e. that naive shape would have been a false positive, which is why the existing two
  tests route the portal away from the splitter instead of clearing `inert`.

## [2.0.0-alpha.8] — not yet published

Seven cross-cutting reports from pilots 5-7 (App-C, App-B, App-I — three
Electron apps that migrated at the same time), triaged and verified against the code by the
maintainer before implementation.

### Changed

- **`ricdom-ui.css`'s default theme paint and scrollbar rules now have zero specificity**
  (App-I #1): `THEME_PAINT_CSS` (`[data-ricdom-theme] { background; color;
  font-size }`) and `SCROLLBAR_CSS` (`[data-ricdom-theme]`/`[data-ricdom-theme] *` and their
  `::-webkit-scrollbar*` rules) were attribute selectors, specificity (0,1,0) — higher than
  a plain element selector like `body { background: ... }` (0,0,1), so a consumer's ordinary
  rule silently lost to this "default" paint despite alpha.3's docs claiming otherwise
  (`applyTheme` an element, then style `body` by tag name and get the theme's color back,
  not yours). Both are now wrapped in `:where(...)` so their specificity is zero — any rule
  of yours, including a bare element selector, wins. `[data-ricdom-role="portal"]:empty {
  display:none }` is unaffected (not a "default" paint). See SPEC.md §8.

### Added

- **`data-ricdom-role="dialog-title"`** on `createDialog`'s `.ric-dialog__title` span
  (App-I #2), plus a role audit across dialog/popup/dropdown/toast/tooltip/
  tweakPanel for other `ric-*`-classed elements that had no role: `popup-trigger` (popup's
  trigger button — `createDropdown` had `dropdown-trigger`, popup's equivalent didn't),
  `tooltip-trigger` (tooltip's hover/focus wrapper, distinct from the floating `tooltip`
  popup), `toast-msg` (a toast item's message text), `tweak-title` (the tweak panel's
  optional title), and `button` on `createDialog`'s own trigger button (it builds a raw
  `.ric-button` node instead of going through `uiButton()`, so it had silently been the one
  `.ric-button`-styled element with no role). Repeated per-row decorative sub-parts inside
  `createTweakPanel` (row/folder label spans, the JSON-fallback preview) were deliberately
  left unroled — see SPEC.md §11 and `src/ui/tweakPanel.ts`'s `rowHookAttrs` comment for why.
- **`uiButton`'s `variant: 'link'` restored from v1** (App-B): strips background, border,
  and the height constraint for a text-like button (breadcrumbs, inline links); ignores
  `size` the same way it ignores density's height. Per DESIGN.ja.md §20 ("a v1 prop that
  was official is restored by default"), not a new design.

### Docs

- **Two-stage wiring**: documented the second sanctioned way to untangle "the part needs
  the app handle; render needs the part" (v1's handle→wire→render-later order) — pass `()
  => null` to `createApp` and assign the real function to `app.render` afterward, which
  renders synchronously right away (an existing but barely-documented contract). There is
  no lenient mode where a missing render skips the first paint. Worked examples added to
  `docs/V1_VS_V2.ja.md` and `docs/TUTORIAL.md`; SPEC.md §5 gained an explicit FACT.
- **Editing guard + programmatic insertion** (App-C): documented the consequence of
  the "no `value` reapply while focused" core rule for paste/drag-and-drop text insertion —
  do the insertion against the element (`setRangeText()`/`value` + selection), mirror the
  same value into state, and it will not be clobbered on the next render. SPEC.md's editing
  guard FACT gained this as a direct consequence, not a new recipe.
- **`children` omission = empty element** (App-B): added a second TUTORIAL migration trap
  (mirroring chapter 3's) — grep the v1 codebase for `ref`-only elements and hosts that get
  `innerHTML` written into them externally, and add `island: true` before migrating.
- **`tag` required** (App-C): `docs/V1_VS_V2.ja.md`'s mechanical-conversion section
  gained a note that v1's implicit `tag: 'div'` has no v2 equivalent — grep for
  `{ children: [...] }` literals with no `tag` and add it as a second conversion pass.
- **`docs/API_AUDIT.ja.md`**: recorded the public API additions above (`variant: 'link'`,
  the new `UI_ROLE` entries).

### Tests

- **`tests/browser/uiTheme.test.ts`**: replaced the outdated "override wins because
  specificity is low" test (which actually only proved a class selector + `!important`
  wins, true either way) with one that reproduces the bug directly — a bare `body {
  background: ... }` element selector, no `!important`, now wins against the theme paint;
  before this release it did not.
- **`tests/ui/buttonInput.test.ts`** (+1): `variant: 'link'` produces `ric-button
  ric-button--link`.
- **`tests/browser/uiButtonVariant.test.ts`** (new, 2 tests): `variant: 'link'` computes to
  a transparent background/border-color and smaller padding; a default-variant button in
  the same tree keeps its background and is taller.

## [2.0.0-alpha.7] — not yet published

Two reports from the fourth pilot migration (App-J, a classic
`<script>`-tag app migrated through a single adapter file, no portal-based components used)
— both confirmed against the code by the maintainer before implementation.

### Added

- **`createAccordion` controlled mode**: `AccordionProps` gains `open?: Record<string,
  boolean>` and `onToggle?: (id, nextOpen, nextMap) => void`, matching `createTabs`'s
  existing controlled/uncontrolled split. Passing `open` makes the accordion controlled —
  the displayed state always follows `open`, header clicks never touch internal state, and
  `onToggle` receives the complete next `{ [id]: boolean }` map (`multi: false` produces a
  map with every other item closed) so a caller can implement it as `onToggle: (id, next,
  map) => { s.x = map; }`. Omitting `open` keeps the existing uncontrolled behavior
  unchanged. There is deliberately **no `setOpen()`** or other imperative method — see
  `src/ui/accordion.ts`'s file header and SPEC.md §10.3.3a for why (one external-control
  mechanism, matching `createTabs`'s `active` prop). `isOpen(id)` returns the correct value
  in both modes.
- **`applyTheme` warns on an invalid `theme`/`density`/`fontSize` string** (e.g. `density:
  'md'`, which isn't a density name): one `console.warn` per `applyTheme` call naming the
  invalid value and which default it fell back to. The fallback behavior itself is
  unchanged (dev-build only, same convention as `createFocusWhen`/`uiInlineMenu`'s existing
  warnings) — see SPEC.md §8's new FACT.

### Docs

- **`docs/V1_VS_V2.ja.md`**: filled in four migration-guide gaps reported as "the table's
  literal advice breaks on first use": (1) `s.x = create_ui_x()` → `app.use(createX())`
  needs the `setup` option, since `createApp` renders synchronously on construction —
  worked example added; (2) `applyTheme` only paints `background`/`color`/`font-size`, not
  v1 `.ric-page`'s `padding`/`overflow`/`box-sizing` — compensating CSS snippet added; (3)
  the scrollbar defaults are actually identical between v2 and v1 since v0.4.2 (only the CSS
  *scope* changed, `.ric-page` → `[data-ricdom-theme]` — corrected a stale assumption that
  the default value itself had also changed, which was true only for pre-0.4.2 v1); (4) the
  naive `ctx`→`children` regex misses ES2015 shorthand (`{ style, ctx }`) and post-hoc
  assignment (`node.ctx = [...]`) forms, and a caution against running the conversion
  repo-wide when a non-ricdom `ctx`-named variable (e.g. a canvas 2D context) coexists.
  Also recorded the "fold v1 usage into one adapter file before migrating" approach the
  third and fourth pilots both used to keep the mechanical conversion scoped to that one
  file.

### Tests

- **`tests/ui/accordion.test.ts`** (+4): controlled `open` drives display and leaves
  internal state untouched; `onToggle` receives `(id, nextOpen, nextMap)` with `nextMap`
  merged from the current `open` for `multi: true`; `nextMap` closes every other item for
  `multi: false`; a controlled accordion with no `onToggle` does nothing on click.
- **`tests/browser/uiAccordion.test.ts`** (new, 1 test): a real click plus an external
  `open` reassignment both correctly flip `aria-expanded`/`hidden` in a real browser.
- **`tests/ui/theme.test.ts`** (+6): invalid `theme`/`density`/`fontSize` each warn once and
  fall back to the documented default; warns on every call (not memoized to once-ever);
  valid string names and `ThemeVars` objects never warn; omitting an option never warns.

## [2.0.0-alpha.6] — not yet published

Two bug reports from the third pilot migration (App-H, a kiosk/embed
app opened directly via `file://`, confirmed against the code by the maintainer) — a
minimal integration (a single playback panel) that nonetheless surfaced two long-standing
gaps in how the UI CSS layer treats the always-present portal element and `applyTheme`'s
element-painting parity with v1.

### Fixed

- **the auto-generated portal element participates in `target`'s flex/grid layout while
  empty (#1)**: `createApp(target, ...)` always appends a `<div data-ricdom-role="portal">`
  as the last child of `target` when `portalTo` is not given (`src/app.ts`, core, unchanged
  by this release) — apps that never register a portal-backed part (dialog/popup/toast/
  tooltip/dropdown) carry this empty div for their entire lifetime. If `target` is a flex or
  grid container with a `gap`, the empty portal still counts as a layout participant and
  adds one extra `gap` to the total even though it renders nothing. Reproduction: a `target`
  with `display: flex; gap: 16px` and a single 50px-wide child measured 66px wide (50 + the
  16px gap) instead of 50px. Fixed with one CSS rule in `src/ui/cssTemplates.ts`
  (`[data-ricdom-role="portal"]:empty { display: none; }`) so the element is removed from
  flow while it has no content and rejoins automatically the instant a part renders
  something into it (dialog opens, etc.). `display: contents` was considered and rejected:
  an Electron consumer relies on `-webkit-app-region: no-drag` targeting the portal box
  itself (SPEC §7), which `display: contents` would remove by dropping the box altogether,
  and `display: contents` has known accessibility-tree quirks of its own. This fix only
  helps consumers who load `ricdom-ui.css`; SPEC §7 documents the one-line workaround for
  core-only consumers.
- **`applyTheme`'s `fontSize` option had no visible effect on the element itself (#2)**:
  `applyTheme(el, { fontSize })` only ever set the `--ric-font-size` CSS variable — almost
  nothing in `ricdom-ui.css` reads that variable directly (`.ric-panel`/`.ric-md-pre` are the
  exceptions), so the themed element's own font size (and any of its direct text) stayed at
  the browser default (16px) regardless of the `fontSize` option. v1's `.ric-page` painted
  `font-size` alongside `background`/`color`, matching the `background`/`color` parity fix
  from `2.0.0-alpha.3` (#11) that this release extends. Fixed by adding
  `font-size: var(--ric-font-size, 14px);` to `THEME_PAINT_CSS`'s `[data-ricdom-theme]` rule
  in `src/ui/cssTemplates.ts`.

### Changed

- **`applyTheme`d elements now have a visible `font-size` painted on them** (see #2 above).
  This can change the appearance of existing `2.0.0-alpha.x` consumers: text sitting directly
  under an `applyTheme`d element (not itself wrapped in a `ricdom/ui` component with its own
  `font-size`) may go from the browser default (usually 16px) to the theme's `fontSize`
  (default `'md'` → 14px). Opt out per element with `[data-ricdom-theme] { font-size: ...; }`
  in your own CSS (loaded after `ricdom-ui.css`), or set `font-size` directly on your own
  element — this mirrors the existing opt-out path for the `background`/`color` painting from
  `2.0.0-alpha.3`.

### Tests

- **`tests/browser/portalEmptyFlex.test.ts`** (new): a flex+gap `target` with no
  portal-backed parts registered — asserts `target`'s measured width equals its single
  child's width (no extra gap) and the portal's computed `display` is `none`; opening then
  closing a `createDialog` toggles the portal's computed `display` away from and back to
  `none`; a `portalTo`-supplied external element still gets no portal appended to `target`
  (existing behavior, unchanged). Confirmed red against the pre-fix CSS (`git checkout --
  src/ui/cssTemplates.ts`, rebuilt): the flex+gap case measured 66px instead of 50px, and the
  dialog case's portal computed `display: block` instead of `none` before the dialog was even
  opened.
- **`tests/browser/uiTheme.test.ts`**: added a `font-size` parity block alongside the existing
  `#11` background/color block — `fontSize: 'sm'/'md'/'lg'` resolving to computed
  `12px`/`14px`/`16px`, the `'md'` default when `fontSize` is omitted, a `ThemeVars`
  `--ric-font-size` override, and a child `uiButton` (`font-size: 1em`) inheriting the painted
  value. Confirmed red against the pre-fix CSS: all four assertions measured the browser
  default `16px` regardless of the requested `fontSize`.

### Docs

- SPEC.md §7 (Portals): new FACT documenting that the portal element always exists and can
  add to flex/grid gaps while empty, and how `ricdom-ui.css` (or a one-line workaround for
  core-only consumers) prevents it.
- SPEC.md §8 (Themes): the `applyTheme` element-painting FACT (from `2.0.0-alpha.3`) now
  covers `font-size` alongside `background`/`color`, with a note on the `2.0.0-alpha.6`
  visual-appearance change.
- TUTORIAL.md / V1_VS_V2.ja.md: the `applyTheme`/`create_ui_page` parity notes now mention
  `font-size` alongside `background`/`color`.

## [2.0.0-alpha.5] — not yet published

A single bug report from a pilot migration, confirmed against the code by the maintainer.

### Fixed

- **`createPopup`/`createDropdown`: the measuring render under-measured a body's width when
  its trigger sat near the viewport's right edge, so `offsetWidth`-based positioning left no
  right margin (#14)**: both components open by rendering the body once at
  `visibility: hidden` to measure `offsetWidth`/`offsetHeight`, then reposition based on the
  measurement. During that measuring render, the body (`position: fixed`, no explicit
  width — shrink-to-fit) was left at `left: rect.left` (the trigger's own position; `left: x`
  for `createPopup().openAt()`), which constrains the width available to the shrink-to-fit
  algorithm to `innerWidth - rect.left`. A trigger close to the right edge left barely any
  width to measure in, so wrappable content wrapped tighter than it needs to and
  `offsetWidth` came back smaller than the content's real width. Reproduction from a pilot
  consumer at 150% DPI, `innerWidth` 1361: trigger `rect.left` 1213.33 → measured
  `offsetWidth` 224 (true width 417) → final `left` 1011.33 → body `right` 1361.33, flush
  against the viewport edge with none of the usual 8px margin to spare. Fixed by placing the
  body at `left: 8px` (the same margin the final positioning clamps into) for the duration of
  the measuring render only, regardless of the trigger's position — since the render is
  `visibility: hidden`, where it sits on screen during measurement doesn't matter, and this
  gives the shrink-to-fit algorithm close to the full viewport width to measure against. The
  new `measuringLeft()` helper in `src/ui/internal/popupPosition.ts` is shared by all three
  affected call sites (`createDropdown`'s trigger path, `createPopup`'s trigger path and its
  `openAt()` path) rather than reimplemented per component. The final positioning logic
  (`computeAnchoredLeft`/`clampLeft`, the below/above flip) is unchanged — it was already
  correct once given an accurate width.

### Tests

- **`tests/browser/uiDropdown.test.ts`, `tests/browser/uiPopup.test.ts`**: one reproduction
  test each for `createDropdown`'s trigger path and `createPopup`'s trigger path and
  `openAt()` path — a trigger pinned to the viewport's right edge, opening a body with
  wrappable single-line content, asserting the measured `offsetWidth` is within 2px of the
  same content measured from a left-edge trigger (the "true" width) and that the body's
  right edge stays within the viewport's usual 8px margin. Confirmed red against the
  pre-fix code (`git stash` on the three changed `src/ui` files) before the fix: dropdown
  measured 132px narrower than the reference, `createPopup`'s trigger and `openAt` paths
  each measured 30px narrower.
- **`tests/browser/portalContract.test.ts`**: added a second parameterized block (`createPopup`
  trigger path + `createDropdown`) checking the same "measured width matches a left-edge-
  trigger reference" invariant, alongside the existing per-component tests — catching the bug
  class across components rather than one at a time, per the second pilot's earlier test-
  strategy proposal (`2.0.0-alpha.3`, #1).
- **`tests/ui/popupPosition.test.ts`**: unit coverage for the new `measuringLeft()` helper
  (default margin, explicit margin).

### Docs

- SPEC.md: the `createPopup`/`createDropdown` horizontal position rule FACT now describes
  the `left: 8px` placeholder used during the measuring render, and why anchoring it to the
  trigger instead (the pre-`2.0.0-alpha.5` behavior) under-measured wrappable content near
  the viewport's right edge.

## [2.0.0-alpha.4] — not yet published

A single bug report from the second pilot migration (App-D): duplicate `key`s among
siblings caused the affected children to multiply on every render.

### Fixed

- **`patchChildrenByKey`: duplicate sibling `key` caused affected children to multiply on
  every render (#13)**: with a repeated `key` among siblings, the count of DOM children for
  that duplicate would grow every render (5 → 7 → 9 → 11 → 13 for the reproduction case) —
  this bug was inherited unmodified from v1's identically-named algorithm
  (`src/ricdom.js`'s `patch_children_by_key`), so every v1 release up to v0.4.4 has the same
  behavior (v1 gets the same fix, without the warning, as v0.4.5). Root cause: on the "previous" side, building the keyed
  lookup map overwrote the map entry for a repeated `key`, and the overwritten entry's DOM
  node then had no reference left (not in the map, not in the unkeyed pool) to be found by
  the removal pass, so it leaked and stayed in the DOM forever. On the "next" side, once the
  first occurrence of a repeated `key` consumed the map entry, every subsequent occurrence
  found nothing and built a brand-new DOM node from scratch on every render. Fixed by
  treating a duplicate `key` as unkeyed starting from its second occurrence (matched
  position-based against previous unkeyed siblings, same-tag/same-kind) instead of losing
  track of it — see the new SPEC FACT under §2.2. A first occurrence of a genuinely new
  `key` (not a repeat) is unaffected and still built fresh as before; the reconciliation
  logic is careful not to let a legitimately-new keyed sibling steal a DOM node from an
  unrelated unkeyed one (e.g. an `<input>` mid-edit) just because its own `key` wasn't found
  — an earlier, broader version of this fix had exactly that regression, caught during
  cross-checking against v1's behavior before release.
- **dev warning for duplicate sibling `key`s**: `NODE_ENV !== 'production'` builds now emit
  one `console.warn` per render (per parent element) when a duplicate `key` is detected
  among siblings, so the mistake is visible instead of silently degrading to
  position-based-only identity. Production builds stay silent, matching every other dev-only
  warning in this library.

### Notes

- **Core gzip ceiling re-baselined: 5,120B → 5,200B.** The fix alone already exceeded the
  previous ceiling (5,107B baseline → 5,126B, 6B over, even after offsetting with a shared
  `applyPlainAttr` helper for build/patch and short internal-only property names on the
  patch-time working struct `PrevEntry`, which is not part of any public API). The dev
  warning adds more, and its message text turned out to dominate the cost (a long Japanese
  message: 5,215B; the short one shipped: **5,169B**). No further behavior-preserving
  reduction was found without hurting readability or touching code unrelated to #13, so the
  ceiling was raised once, deliberately, to keep the warning — making a silent failure
  visible in dev is a stated design goal, and dropping it to save bytes would defeat the
  fix's purpose. The "no new core features" rule (design doc §13) still stands: this is a bug
  fix plus its visibility, not a feature. README now says "≤ 5.1KB (core)" / "≤ 5,200B".

### Tests

- **`tests/keyReconciliation.test.ts`**: duplicate `key` (string and number) doesn't
  multiply children across repeated renders; the DOM node for a duplicate is reused
  (identity-stable) across renders; removing the duplication in a later render removes the
  now-unmatched extra element; a genuinely new keyed sibling in a keyed/unkeyed mixed list
  does not steal an existing unkeyed sibling's DOM node; the dev warning fires once per
  render with a duplicate present (not on the very first mount, which builds fresh via
  `buildDomNode` and never calls `patchChildrenByKey`), stays silent in production, and
  stays silent for ordinary non-duplicate key-based reconciliation.

### Docs

- SPEC.md §2.2: new FACT that `key` must be unique among siblings, what happens when it
  isn't (unkeyed fallback from the second occurrence on, new keys unaffected), and the dev
  warning.

## [2.0.0-alpha.3] — not yet published

Four bug reports plus a test-strategy proposal from the second pilot migration (App-D, an Electron app), used in production.

### Fixed

- **`createDropdown`: missing `position: fixed` (#9)**: `.ric-dropdown__body` never had
  `position: fixed` (unlike `.ric-popup__body`, which always did), so the inline
  `top`/`left`/`bottom` values `dropdown.ts` computes had nothing to apply to — the body
  stayed in normal document flow inside the portal element. If the mount target was a
  vertical flex/grid container, the dropdown body's own layout height pushed the target's
  other children around while it was open. Added `position: fixed` to match
  `.ric-popup__body`.
- **`createPopup`: menu didn't close on item selection (#10)**: activating a menuitem
  (click; a `<button>` item also gets this via native `Enter`/`Space` → `click`) now closes
  the menu and returns focus to the trigger by default (the APG menu button pattern) —
  previously the menu stayed open until an explicit `Escape`/outside click/`menu.close()`.
  Implemented by wrapping each item's own `onclick` (in `wrapMenuItem`) rather than
  listening for a `click` on the menu body, so it still closes even if the item's `onclick`
  calls `ev.stopPropagation()`. Applies the same way whether the menu was opened from the
  trigger button or via `openAt()`. See `closeOnSelect` under Added for the opt-out.
- **`applyTheme`: didn't paint `background`/`color` on the element (#11)**: `applyTheme`
  only ever set CSS custom properties as inline style — the element it was called on stayed
  visually transparent/colorless (only its descendants looked themed, via normal variable
  inheritance). v1's `create_ui_page` painted `.ric-page` this way; with no `page` component
  in v2, that half of the parity was missing. `ricdom-ui.css` now has a
  `[data-ricdom-theme] { background: var(--ric-color-bg); color: var(--ric-color-fg); }`
  rule (single attribute selector, low specificity — override it yourself to opt a subtree
  out). A nested `applyTheme`d descendant still paints its own background over its
  ancestor's, matching v1.
- **`createDialog`: initial focus stole focus set by the consumer (#12)**: opening a dialog
  always moved focus to the first focusable descendant, even if the consumer had already
  focused something specific inside it during the same open (e.g. via `createFocusWhen`,
  or their own render-time code) — whichever of `animationend`/the 700ms fallback fired
  would override it a moment later. `focusFirstElement` now checks
  `document.activeElement` first and does nothing if it's already inside the dialog's root
  (excluding the root itself, which is a fallback target from a *previous* run of this same
  step, not "already focused" in the sense that matters here). When nothing is focused yet,
  an `[autofocus]` element (`{ autofocus: true }` on a `RicNode`, same idea as native
  `<dialog>`'s focusing steps) is now preferred over DOM order, ahead of the previous
  "first focusable" fallback.

### Added

- **`PopupProps.closeOnSelect`**: opt out of the #10 close-on-activate behavior
  (`closeOnSelect: false`) for checkbox-style menus where selecting an item should toggle
  state without dismissing the menu. A `disabled: true`/`aria-disabled="true"` item, or one
  whose `role` was explicitly overridden away from `'menuitem'` (e.g. a separator), is never
  treated as "activated" regardless of `closeOnSelect`.

### Tests

- **`tests/browser/portalContract.test.ts`**: a parameterized contract shared by
  `createPopup`/`createDropdown`/`createTooltip`/`createToast`/`createDialog` — asserting
  outcomes a consumer would actually observe rather than internal class names or inline
  values: the open body's rect is inside the viewport, its computed `position` is `fixed`,
  a trigger-anchored body sits within 32px of its trigger, and — the #9 reproduction case
  itself — a sibling inside a `display: flex; flex-direction: column; height: 100vh` mount
  target keeps the same rect before and after opening.
- **`tests/browser/uiPopup.test.ts`**: #10's close-on-activate via click/`Enter`/`Space`,
  focus restoration to the trigger, `closeOnSelect: false`, `disabled`/`aria-disabled`
  items not closing the menu, `stopPropagation()` in an item's `onclick` not preventing the
  close, and the same behavior through `openAt()`.
- **`tests/browser/uiTheme.test.ts`**: #11's computed `background-color`/`color` for both a
  bundled theme name and a custom `ThemeVars` object (whose `data-ricdom-theme` attribute
  value is always the empty string — `[data-ricdom-theme]` matches on presence, not value),
  a CSS override winning with no added specificity, and a nested themed descendant painting
  its own background.
- **`tests/browser/uiFocusWhen.test.ts`** / **`tests/browser/uiDialog.test.ts`**: #12's
  "focus already inside the dialog is left alone" (via `createFocusWhen` targeting a `ref`
  inside the dialog, asserted 800ms after open — past the 700ms fallback) and
  "`[autofocus]` wins over an earlier-in-DOM-order close button" (also asserted at 800ms).
- **`scripts/examplesSmoke.mjs`** (`npm run test:examples`, added to CI after the browser
  test step): serves the repo root over a plain Node `http` server and drives every
  `examples/*.html` page with Playwright — zero console errors/`pageerror`s, every
  `button[aria-haspopup]` opens a `[data-ricdom-role="popup"|"dropdown"|"dialog"]` body
  whose rect is inside the viewport, and `Escape` closes it. Requires a build first
  (`pretest:examples` runs `npm run build`).

### Docs

- SPEC.md: `createPopup`'s row documents close-on-activate + `closeOnSelect`, plus new FACT
  sections for it (§10.3.1d), dialog's initial-focus order (§10.3.1c), and `applyTheme`'s
  background/color paint (§8). Added the missing §10.3.3 component table for
  `createTabs`/`createSplitter`/`createScrollPane`/`createCollapseBox`/`createAccordion`
  (implemented in Phase 3b/3c, never added to this table).
- V1_VS_V2.ja.md / TUTORIAL.md: one-line notes on `create_ui_page`'s removal now having
  full parity (`applyTheme` paints background/color, alpha.3~) and the trigger-look prop
  shape difference between `createPopup` (inside the `trigger` object) and `createDropdown`
  (top-level props).

## [2.0.0-alpha.2] — not yet published

Ten fixes/additions from feedback on the second pilot migration (App-D, an Electron
app).

### Fixed

- **`createPopup` trigger-path horizontal clamp**: opening a popup from a trigger near the
  right edge of the viewport could render the body partially off-screen — the trigger path
  only ever positioned at `rect.left`, with no fallback, while `openAt` already clamped
  correctly. Position calculation (below/above flip, horizontal placement) is now shared
  via `internal/popupPosition.ts`'s `computeAnchoredLeft`, used by both `createPopup`'s
  trigger path and `createDropdown`: fits at `rect.left` when possible, aligns to the
  trigger's right edge when it doesn't, and falls back to `clampLeft` only if the content
  is wider than the viewport.
- **Core: portal `ref`s available one render late**: `createApp`'s render cycle collected
  `data-ricdom-ref` elements (`registerRefs`) *before* patching the portal, so a `ref`
  inside a dialog/popup/toast — anything mounted through `renderPortal()` — wasn't visible
  via `app.refs.get()` until the *next* render. `registerRefs` now runs after the portal
  patch, and collects from both `target` and an external `portalTo` element.
- **`wrapMenuItem` (popup menu items) dropped non-string `class`**: an array- or
  boolean-map-form `class` on a menu item was silently discarded instead of being merged
  with `.ric-popup__item`. Now uses the same `mergeClass` every other component uses.
- **`.ric-popup__item` icon/text vertical alignment**: the item wrapper's
  `display: flex !important` had no `align-items`, so it fell back to the CSS default
  (`stretch`) — an icon of fixed height next to text could appear vertically off-center.
  Added `align-items: center` and `gap`. (`.ric-dropdown`/`.ric-inline-menu` don't
  auto-wrap arbitrary content the way `createPopup` does, so they weren't affected.)

### Added

- **`uiRow`/`uiCol`: `gap` prop**: v1's `ui_row({ gap })` was a first-class prop; in v2 it
  fell through the rest-spread and became a stray `gap` DOM attribute instead of
  `style.gap` — a silent regression hit in 25+ places during the pilot. `gap?: string |
  number` (a number is treated as px) now writes to `style.gap`, matching `uiGrid`'s
  existing `gap`.
- **`createPopup`: object-form `trigger`**: `trigger` now also accepts
  `{ icon?, label?, ghost?, size?, class?, style? }` in addition to the existing
  `RicNode | RicNode[]` form — v1's icon+ghost round trigger button couldn't be
  reproduced through the plain-children form, so consumers were overriding it with
  structural CSS selectors. The object form renders a `uiButton`-equivalent look
  (`.ric-button` + `--ghost`/`--sm`/`--lg`). `aria-haspopup`/`aria-expanded` are set either
  way. `createDropdown`'s existing `label`/`icon`/`ghost` props already cover the same
  ground for that component.
- **`createTabs`: panel-less mode**: if no `item` in `items` has `children`, `createTabs`
  renders no `tabpanel` and omits `aria-controls` from the tab buttons — for
  segmented-control-style usage where tabs don't drive a content panel. Any single item
  with `children` restores the previous (panel) behavior for all items.
- **`createFocusWhen`** (`ricdom/ui`), the v1 `focus_when` successor: a stateful helper
  (`app.use(createFocusWhen())`) called as `fw(refName, condition)` during `render` that
  moves focus to `app.refs.get(refName)` on the false→true rising edge of `condition`,
  once that render has committed (implemented via a synchronous `host.app.nextRender()`
  call during `render`, which resolves at the end of that same render per the `nextRender`
  contract). Continuing `true` doesn't refocus; a missing ref logs one `console.warn` in
  dev and does nothing otherwise. One instance tracks each `refName`'s previous condition
  independently, so a single `createFocusWhen()` can drive multiple refs. Fills a gap
  `createDialog`'s own initial-focus-first-focusable behavior doesn't cover: focusing a
  *specific* element, or focusing outside of a dialog-open event entirely.
- **`data-ricdom-role` on portal sub-parts**: dialog (`dialog-overlay`, `dialog-header`,
  `dialog-body`, `dialog-footer`, `dialog-close`), popup/dropdown (`popup-overlay`,
  shared), toast (`toast-item`, `toast-close`) — extending the existing per-component root
  role to their sub-parts for stable E2E/CSS targeting. (Tooltip's single sub-part already
  carried `data-ricdom-role="tooltip"`.)

### Changed

- Core gzip size: **5,107B** (was 5,091B), still under the 5,120B budget. The only core
  change is the portal-ref fix above; the registerRefs implementation was written to
  minimize the increase.
- SPEC.md: documents the popup/dropdown position rule (fit → right-align to trigger →
  clamp), the portal-ref collection timing, `gap`, the new `data-ricdom-role`s, the two
  `trigger` forms, panel-less tabs, `createFocusWhen`, and an Electron-specific footnote:
  give portal elements `-webkit-app-region: no-drag` (`[data-ricdom-role="portal"] {
  -webkit-app-region: no-drag; }`) or interactive UI mounted under a draggable
  `-webkit-app-region: drag` titlebar region becomes unclickable.

## [2.0.0-alpha.1] — not yet published

Five fixes/additions from feedback on the first pilot migration (App-K).

### Added

- **`createApp(target, state, render, { setup })`**: `setup(app)` runs once, immediately
  before the first render (after the app and its portal exist). Anything registered with
  `app.use()` inside `setup` is already attached by the time the first `render` call
  references it, removing the "return a placeholder until `use()` has run, then force a
  render" two-step that was otherwise required on first render. `setup` is skipped for a
  NOOP app, and an exception thrown by `setup` is caught, logged via `console.error`, and
  does not prevent the first render.
- **`createTweakPanel`: `keys[k].get`/`keys[k].set`**: a `keys` entry can now read/write a
  row through `get()`/`set()` instead of `data[k]` — `data[k]` is never touched for that
  row, and the key doesn't even need to exist in `data` (useful for a value derived from
  other fields, e.g. a center distance computed from a module/teeth pair). Rows declared
  this way render after `data`'s own rows, in `keys` order. A throwing `get`/`set` is
  caught and logged, degrading only that row.
- **`createTweakPanel`: `keys[k].rows`**: a folder-shaped `keys` entry can carry its own
  `rows: RicNode[]`, appended at the end of *that* folder's body — the existing top-level
  `rows` prop only ever appends to the end of the whole panel.
- **`createTweakPanel`: stable row hooks**: every leaf row (number/range/checkbox/text/
  select/radiobutton/color, and the new `get`/`set` rows) carries
  `data-ricdom-role="tweak-row"` and `data-ricdom-tweak-key="<dot.path>"` for E2E/CSS
  targeting independent of row order.
- **`uiButton({ size })`**: `'sm' | 'md' | 'lg'`, default `'md'` (adds `.ric-button--sm`/
  `.ric-button--lg`; `'md'` is the core button's own size, so it adds no class).
- **`createDialog`: `returnFocus`**: `dlg.open({ returnFocus })` (uncontrolled) or
  `DialogProps.returnFocus` (controlled) controls where focus goes when the dialog closes.
  Default is unchanged (APG behavior — restore to the pre-open `activeElement`); `false`
  skips focus restoration entirely (the dialog's DOM is simply removed, and the browser's
  own default takes over — no explicit `document.body` focus call); an `Element` restores
  focus there specifically. Fixes a case where opening a dialog from a non-focusable
  trigger returned focus to an unrelated element that merely happened to be focused right
  before the click.

### Changed

- Core gzip size: **5,091B** (was 5,030B), still under the 5,120B budget — the increase is
  entirely the new `setup` option.
- SPEC.md: added a FACT that a hidden/unfocused tab throttles `setTimeout` (not just
  `requestAnimationFrame`), so the scheduler's 200ms backstop can take up to ~1s there;
  code needing an immediate render regardless of tab state should call `app.renderNow()`.

## [2.0.0-alpha.0] — not yet published

Initial alpha of ricdom 2, a from-scratch TypeScript successor to
[RicDOM v1](https://github.com/miyoshi-tec/RicDOM). Not source-compatible with v1 — see
[Breaking changes from v1](#breaking-changes-from-v1) below if migrating an existing app.

### Added — Core (`ricdom`)

- `createApp(target, state, render, options?)`: resolves `target` (CSS selector or
  `Element`) and performs a synchronous first render. An unresolved selector is retried
  once after `DOMContentLoaded`; if it still cannot be resolved, or any argument is
  invalid, `createApp` logs `console.error` and returns a type-safe NOOP `App` instead of
  throwing.
- Node representation: `{ tag, class, style, children, ref, key, island, ...attrs }`,
  fully typed by tag name (`RicElementNode`). `tag` is required at the type level.
- Diffing: position-based and key-based reconciliation, `FORCE_REAPPLY` for
  `value`/`checked`/`selected`/`scrollTop`/`scrollLeft`, an editing guard that exempts a
  focused input/textarea/select's `value` from `FORCE_REAPPLY`, `<select>` value/option
  construction-order handling, SVG namespace inheritance, `data-ricdom-ref` for named
  element references.
- Islands: `island: true` elements are built once and never diffed again — an explicit
  opt-out from ricdom's diffing for externally-managed subtrees (e.g. a `<canvas>` driven
  by your own render loop).
- Reactivity: a shallow `Proxy` over `state` (top level, plus one level into
  object-valued properties). `state.ignore` is never tracked. In non-production builds,
  assigning through an untracked (two-or-more-levels-deep) path logs `console.warn`
  explaining the shallow-copy pattern, without changing the assignment's effect.
- Scheduler: every render request arms both `requestAnimationFrame` and a
  `setTimeout(200ms)` backstop; whichever fires first renders, covering environments where
  rAF does not fire reliably (backgrounded tabs, Electron background throttling, kiosk
  transitions).
- `app.renderNow()` (synchronous, forced) and `app.nextRender()` (a `Promise` that
  resolves on the next *scheduled* render's completion — it does not resolve if nothing is
  pending).
- `app.refs`: a `ReadonlyMap<string, Element>` of every `ref`-named element in the last
  render.
- `app.use(part)`: registers a stateful component (see below), returning it unchanged.
- `app.unmount()`: disposes all registered parts and stops future renders/timers.
- Component contract (`app.use(part)`): `UsePart` (`attach(host)` / `dispose()` /
  `renderPortal()`), where `Host = { notify(), portal, app }` is only ever handed to a
  part through `use()` — a part called without going through `use()` has no way to
  request a render or a place to portal into, and detects this itself (see
  `ricdom/ui`, below).
- Portals: `createApp` auto-generates a `<div data-ricdom-role="portal">` as the last
  child of `target` (an `island: true`, stably-keyed sentinel node, so it is never
  mis-diffed even when the rest of the tree's visible/invisible shape varies render to
  render) and, each render, collects every registered part's `renderPortal()` output into
  it. `options.portalTo` replaces the auto-generated portal with an element you supply.
  Each `createApp` instance owns exactly one portal — there is no cross-app portal
  registry.
- Build: tsup produces ESM (`dist/index.js`), CJS (`dist/index.cjs`), and an IIFE
  (`dist/ricdom.iife.min.js`, global `ricdom`) plus a single `.d.ts`. Consumers never need
  a build step. Core gzip size: **5,030B**, under the 5,120B budget.
- Tests: Vitest (jsdom) unit tests, type-level tests (`expect-type`/`@ts-expect-error`),
  and real-browser tests (`@vitest/browser` + Playwright/Chromium) covering rAF-backstop
  rendering, `<select>` construction order, the editing guard against real `badInput`, and
  IIFE-build smoke tests. GitHub Actions CI runs typecheck → unit → browser → build on
  every push/PR.

### Added — `ricdom/ui`

- **Theming**: `applyTheme(el, { theme, density, fontSize })` writes `--ric-*` CSS custom
  properties (and the native `color-scheme` property, so native controls — scrollbars,
  `<select>`, checkboxes, date pickers — follow light/dark automatically) as inline style
  on any element — themes are per-element, not global, so multiple differently-themed
  mounts can coexist on one page. Five bundled themes (`light`/`dark`/`teal`/`cyber`/
  `aqua`), three densities, three font sizes, or a fully custom `Record<string,string>`.
  `createTheme(base, overrides)` and `exportTheme(el)` round-trip a theme for persistence.
  `applyTheme` also marks its element `data-ricdom-theme`, which scopes the page-wide
  scrollbar styling described below.
- **CSS distribution**: one stylesheet (`ricdom-ui.css`) covers every component — no
  per-instance CSS collection to route through correctly. Load it via `<link>` or, for a
  build-free `<script>`-only page, `injectStyles()` (idempotent, warns once if a
  stateful component is used before either has happened).
- **Component contract**: `Component<P>` (`(props) => RicNode` + `attach(host)` +
  `dispose()` + optional `renderPortal()`), the `ricdom/ui`-side shape of the core's
  `UsePart`. Every stateful component below detects being called without `app.use()` and
  logs one `console.error` (not spammed on every call) instead of doing anything silently
  wrong.
- **Stateless controls** (plain functions, no `app.use()` needed): `uiButton`, `uiInput`,
  `uiTextarea` (`autoResize`), `uiCheckbox`, `uiRadiobutton`, `uiSelect`, `uiRange`,
  `uiColor` (hex/`rgba()` auto-detected), `uiSeparator`, `uiText` (`variant`), `uiIcon`
  (see Icons, below). All follow a rest-spread contract: extra props merge onto the
  rendered root without being able to override the component's own computed attributes,
  and (where a component wraps an inner element, like `uiCheckbox`'s `<input>`) the props
  that belong to that inner element never leak into the outer wrapper's rest spread.
- **`bindInput`/`bindTextarea`/`bindCheckbox`/`bindSelect`/`bindRange`**: two-way-binding
  sugar over a state property, e.g. `bindInput(s, 'name', options)`. Caller-supplied
  `options` is always applied before the computed `value`/`on*` handlers, so it can never
  silently override the binding.
- **Layout**: `uiCol`, `uiRow`, `uiGrid` (`columns`/`rows` accept a number, a raw CSS
  track string, or `'auto-fit 200px'`/`'auto-fill 120px'` shorthand), `uiPanel`
  (`layout: 'col' | 'row'`, `disabled` sets the native `inert` attribute).
- **Text**: `uiMdPre` (a practical Markdown subset — headings, bold/italic, inline code,
  fenced code blocks with `` ``` ``/`~~~`, ordered lists with a `start` attribute,
  bulleted lists, blockquotes, aligned tables, horizontal rules, links, images —
  `transformText`/`transformImageSrc` hooks, and a blocklist, not a whitelist, for
  dangerous `href` schemes so custom protocols like `app://` still work), `uiCodePre`
  (code or `JSON.stringify`'d object display, always dark-themed, optional
  `window.hljs`-powered syntax highlighting if present).
- **Stateful dialog/popup/toast/tooltip/dropdown** (`app.use()` required): `createDialog`
  (modal, `role="dialog"` + `aria-modal`, focus trap, `Escape`-to-close with focus
  restoration, background `inert`, controlled/uncontrolled modes, optional auto-rendered
  trigger), `createPopup` (`role="menu"` dropdown menu with arrow-key/Home/End navigation
  and automatic `role="menuitem"` wrapping, plus `openAt({x,y})` for non-trigger-anchored
  opening), `createToast` (`role="status"`/`role="alert"` queue, never steals focus),
  `createTooltip` (`aria-describedby`, hover/focus-triggered, viewport-aware direction),
  `createDropdown` (a generic Popover — `aria-haspopup="dialog"` — for label/icon-mode
  triggers whose body semantics are entirely up to the caller; shares position-flip and
  exclusive-open logic with `createPopup`). All animate open/close on real CSS events
  (`animationend`) with a 700ms `setTimeout` fallback, so a state transition always
  eventually completes even if `ricdom-ui.css` never loaded.
- **Stateful composite components** (`app.use()` required): `createSplitter`
  (drag-to-resize two-pane layout, `role="separator"` + `aria-valuenow/min/max`, arrow-key
  resizing, collapsible), `createScrollPane` (auto-follow-to-bottom/top scroll region for
  chat/log UIs, with a `threshold` for "is the user currently looking elsewhere"),
  `createCollapseBox` (an animated open/close container primitive; supports multiple
  simultaneous keyed instances for sparse-list animation; completion is detected via
  `transitionend` with a 700ms `setTimeout` fallback, since a dynamic per-instance
  height/width cannot be expressed as a fixed `@keyframes` animation), `createAccordion`
  (`<button aria-expanded aria-controls>` header + `role="region"` panel, closed panels
  get `hidden` to drop out of the accessibility tree while keeping their CSS open/close
  transition working), `createTabs` (`role="tablist"/"tab"/"tabpanel"`, roving tabindex,
  arrow-key/Home/End navigation, controlled or uncontrolled active-tab state).
- **`uiInlineMenu`**: a lightweight, portal-free absolutely-positioned popover (a plain
  function — no `app.use()`), for cases where a full `createPopup` instance per row would
  be too heavy (e.g. an ellipsis menu on every row of a long list). Warns in development
  if its parent element isn't a positioned ancestor.
- **`createTweakPanel`**: a dat.GUI-style parameter panel. Pass `data` alone for full
  auto-generated rows (row type inferred from each value's type — booleans → checkbox,
  numbers → number input, hex/`rgba()` strings → color picker, nested plain objects →
  collapsible folders); `keys` partially overrides individual rows (type/min/max/step/
  options/label/open); `rows` appends hand-built `RicNode`s after the generated ones. The
  editing guard (core) means typing a decimal into a number row survives an unrelated
  re-render mid-keystroke without being clobbered.
- **`ricdom/icons`**: 36 bundled icon descriptors (`{ v?, s?, p }`) as individual,
  tree-shakable named exports (`import { check, chevronDown } from 'ricdom/icons'`),
  Lucide-style kebab-case names converted to camelCase (`chevron-down` → `chevronDown`).
  `ICON_NAMES` (camelCase → kebab) and `ICONS_BY_NAME` (kebab → descriptor) provide the
  reverse/direct lookups. `svgToDescriptor(svg)` converts an arbitrary SVG's
  `circle`/`rect`/`polygon`/`line`/`ellipse`/`path` shapes into descriptor path data.
  `IconDescriptor` (used by `ricdom/icons`) and `uiIcon`'s descriptor parameter (
  `ricdom/ui`) are the same type — `ricdom/ui` imports it type-only, with zero runtime
  dependency on `ricdom/icons`.
- **`ricdom-icon` CLI** (`npx ricdom-icon <name> [--json] [--search TERM] [--names]`):
  returns a bundled descriptor instantly, or fetches and converts one from Lucide if not
  bundled — the tool a no-bundler consumer uses to get an icon's path data without ever
  hand-writing it. stdout carries only the requested data; diagnostics go to stderr.
- **`data-ricdom-role`** is set on every component's rendered root — including the portal
  root of `createDialog`/`createPopup`/`createToast`/`createTooltip`/`createDropdown` —
  as a stable selector for E2E tests and CSS overrides, independent of class names or DOM
  structure. See [SPEC.md §11](docs/SPEC.md#11-class-names) for the full
  list of values.
- Build: `dist/ui.js`/`dist/ui.cjs` (`ricdom/ui` subpath, ESM+CJS+`.d.ts`) and
  `dist/ricdom-ui.iife.min.js` (global `ricdomUI`) — `ricdom/ui` has **zero runtime
  dependency on `ricdom`** (only type-only imports of `RicNode`/`App`/`Host`), so the two
  IIFE builds are a logical pairing, not a bundler-level dependency.

### Fixed

- A portal sentinel node lacking a stable `key` could be misdiffed as a different element
  when the surrounding render's top-level visibility toggled between a node and
  `null`/`false` across renders (the sentinel's array index would shift), causing the
  cached portal DOM reference to become detached from the live document while later
  `renderPortal()` patches kept targeting it. Fixed by giving the portal sentinel a fixed
  `key`, which routes it through key-based (not position-based) reconciliation.

### Changed

- License: MIT, for the whole v2 codebase, from the first commit — a clean slate that
  does not inherit v1's noncommercial-with-exceptions license.

### Breaking changes from v1

If you're migrating an existing [RicDOM v1](https://github.com/miyoshi-tec/RicDOM) app,
expect all of the following to require code changes — there is no source compatibility:

- **Naming**: snake_case → camelCase everywhere (`create_RicDOM` → `createApp`,
  `create_ui_dialog` → `createDialog`, `ctx` → `children`, `data-ric-role` →
  `data-ricdom-role`, …).
- **`createApp(target, state, render)`** takes `render` as a required third argument,
  never nested inside `state`.
- **Stateful components require `app.use()`.** v1's implicit wiring (assigning a
  factory's return value to a specific place in `state` silently activated a hidden Proxy
  trap) does not exist in v2 — every stateful component (dialog/popup/toast/tooltip/
  dropdown/splitter/scrollPane/collapseBox/accordion/tabs/tweak panel) must be registered
  via `app.use(create...())` first.
- **`style` is object-only.** v1's string/array/object style forms are reduced to one:
  a plain `Record<string, string | number>`.
- **Islands are explicit**: `island: true`, not "omit `children`."
- **Portals are per-app**, not routed through a page component — there is no v2
  equivalent of v1's `create_ui_page`. `applyTheme(el)` applies directly to any element;
  CSS ships as one stylesheet regardless of what wraps a given mount.
- **`createPopup` is menu-only** (`role="menu"`); v1's combined label/icon/chevron
  dropdown modes are `createDropdown` in v2.
- Checked/selected values are passed as plain booleans — v2's core always assigns
  `checked`/`selected` as DOM properties, so the `1`/`0` numeric-conversion workaround v1
  components needed is gone.
