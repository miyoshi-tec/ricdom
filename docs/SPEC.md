# ricdom SPEC

This document states the **contract** of `ricdom` (core), `ricdom/ui`, `ricdom/icons` and
`ricdom/md-editor`:
what is guaranteed to be true, and what is guaranteed to stay true across patch/minor
releases. It contains facts, not recipes — for an introduction see
[TUTORIAL.md](TUTORIAL.md), for task-oriented walkthroughs [GUIDE.md](GUIDE.md); for design rationale see the (Japanese) internal design
record `docs/DESIGN.ja.md`.

Everything here describes **current, released behavior**. Where v1 (`RicDOM`) behaved
differently, that is noted only when it helps someone migrating — this is not a changelog.

- [1. Node representation](#1-node-representation)
- [2. Diffing (patch) rules](#2-diffing-patch-rules)
- [3. Reactivity](#3-reactivity)
- [4. Scheduler](#4-scheduler)
- [5. `createApp`](#5-createapp)
- [6. Parts and the component contract](#6-parts-and-the-component-contract)
- [7. Portals](#7-portals)
- [8. Themes](#8-themes)
- [9. CSS distribution](#9-css-distribution)
- [10. Components](#10-components)
- [11. Class names](#11-class-names)
- [12. Icons](#12-icons)
- [13. `ricdom/md-editor` (opt-in subpath)](#13-ricdommd-editor-opt-in-subpath)
- [14. What stays compatible](#14-what-stays-compatible)

---

## 1. Node representation

A UI tree is plain data: objects, arrays, strings and numbers. There is no JSX, no template
compiler, no build step required to author it. The tag functions of [§1.1](#11-tags) build these
objects for you; a tree made with them and the same tree written as object literals are equal, and
the rest of this document applies to both.

```ts
type RicNode = string | number | null | false | undefined | RicElementNode | RicNode[];
```

- `string` / `number` render as a text node.
- `null`, `false`, `undefined`, and empty arrays render as nothing (**invisible**). Arrays
  are flattened at any depth, and their invisible members are dropped before diffing
  (`2.0.0-alpha.42`; before, only one level was flattened and the elements of a deeper array
  silently disappeared).
- `RicElementNode` is a discriminated union keyed by `tag`. For a known HTML/SVG tag name,
  the object's allowed attributes are inferred from `HTMLElementTagNameMap` /
  `SVGElementTagNameMap` (so `{ tag: 'input', value: '' }` type-checks and
  `{ tag: 'input', href: '' }` does not). Unknown tags (custom elements) fall back to a
  generic attribute set (primitive IDL properties + `data-*`/`aria-*`).
- Where an HTML and an SVG tag share a name (`a`, `title`, `script`, `style`), the HTML
  attribute types win.
- `tag` is **required** at the type level — `{}` is a type error. If a non-TypeScript
  caller passes a node without a string `tag` at runtime, `ricdom` logs a `console.error`
  and treats the node as invisible; it never throws.

### `BaseNodeProps` (present on every element node)

| Key | Type | Meaning |
|---|---|---|
| `id` | `string` | DOM `id` |
| `class` | `string \| (string \| false \| null \| undefined)[] \| Record<string, boolean>` | Concatenated / filtered into a class list. In an array, `false`, `null`, `undefined` and `''` are left out, so `['card', s.open && 'open']` works like `cond && node` in `children` (the type accepts this since `2.0.0-alpha.52`; the `ui…` components left out these values only from `2.0.0-alpha.52` on, before that they wrote a class named `false`) |
| `style` | `Record<string, string \| number>` | Inline style. Write an object; see the FACT below for strings |
| `children` | `RicNode \| RicNode[]` | Child nodes. v1 called this `ctx`; v2 always calls it `children` |
| `island` | `true` (or omitted) | See [§2.5](#25-islands) |
| `key` | `string \| number` | Reconciliation identity, see [§2.2](#22-key-based-reconciliation) |
| `ref` | `string` | Registers the rendered DOM element under `app.refs.get(name)` (backed by a `data-ricdom-ref` attribute) |

Any other key is either an event handler (`on*`, assigned as a DOM property), a
`data-*`/`aria-*` attribute, or a tag-specific IDL property/attribute — see §2.1.

### 1.1 `tags`

```ts
import { tags } from 'ricdom'; // `ricdom.tags` with the <script> build
const { button, div } = tags;

div({ class: 'bar' }, 'Hello', button({ onclick: save }, 'Save'));
// → { class: 'bar', tag: 'div', children: ['Hello', { onclick: save, tag: 'button', children: ['Save'] }] }
```

Every function follows the **call convention** `f(props?, ...children)` (`2.0.0-alpha.42`):

- The first argument is the props when it is an object that is neither an array nor an element
  node (an object with a string `tag`). Otherwise there are no props, and every argument is a child.
- Every other argument is a child. Arrays of children are flattened at any depth, and invisible
  children (`null`, `undefined`, `false`) are left out. `0` and `''` stay.
- With no children left, the returned object has no `children` key.
- `children` written inside the attributes is a type error. If it gets there anyway (plain JavaScript,
  or an object from elsewhere), its content becomes the first children; it is not dropped.
- `tags[name]` is the function of the tag `name`, for **any** name: `tags['my-element']`. The name
  is not checked against a list at run time; TypeScript knows the HTML and SVG tags and accepts any
  name with a hyphen (a custom element), so a misspelled tag is an error there. Not
  tags: symbols, `then`, `toJSON`, and the members every object has (`toString`, `constructor`, …).
- `tags.div === tags.div`: each function is made once, on first use.
- **FACT: write `items.map((x) => li(x))`, not `items.map(li)`.** `map` calls its function with the
  item, the index and the whole array, and all three are valid children, so `li` would show all
  three. Types cannot catch this; a development build warns once per function. The same holds for
  every component that takes children.

### 1.2 `component(render)`

Makes a component of your own that is called in the same way. `render` receives the props
(`{}` when they were left out) and the children as one flat array:

```ts
import { component, tags, type AttrsOf } from 'ricdom';
const { h2, section } = tags;

const card = component<AttrsOf<'section'> & { heading: string }>(({ heading, ...attrs }, children) =>
  section(attrs, h2(heading), children),
);
card({ heading: 'Settings', id: 'settings' }, 'First', 'Second');
```

- If the props type has a required key, leaving the props out is a type error; otherwise
  `card('First')` is allowed.
- The second type parameter narrows what a child may be: `component<{ lang?: string }, string>(…)`.
- A prop cannot be called `tag` or `children` (a type error): an object with a string `tag` is an
  element node, and `children` is the content.
- `component()` only sorts the arguments. It keeps no state, has no lifecycle and leaves no mark
  in the tree. The tag functions and the components of `ricdom/ui` that take children are made with it.
- A component that takes no children does not need it: a plain function that returns a node is enough.

### 1.3 FACT: attribute types

The attributes of a tag have **one** definition, `AttrsOf<K>` (exported). Element nodes, the tag
functions and the props of `ricdom/ui` are all derived from it (`2.0.0-alpha.42`).

- **Names are the ones written in HTML / SVG**: `for` (not `htmlFor`, which wrote a meaningless
  `htmlfor` attribute), `http-equiv`, `accept-charset`, `class`. HTML names are not case sensitive, so
  `readOnly` and `readonly` both type-check. SVG names are case sensitive: `viewBox` only.
- **`aria-*` takes a string or a number, not a boolean.** A boolean toggles the presence of an
  attribute (§2.1), so `true` would write `aria-expanded=""`, which is not a valid value. Write
  `'true'` / `'false'`. For the same reason `draggable` and `spellcheck` are `'true' | 'false'`,
  `translate` is `'yes' | 'no'` and `autocorrect` is `'on' | 'off'`.
- **`null` removes an attribute**, and every attribute accepts it, except `id`, `class` and `style`
  (leave those out, or pass `undefined`).
- **SVG**: each tag accepts the attributes the DOM exposes for it (`cx`, `viewBox`, `gradientUnits`,
  …), all presentation attributes (`fill`, `stroke-width`, `text-anchor`, …), and the attributes
  that the DOM types do not list (`d`, `points`, `orient`, those of filters and animation). Write
  `href`, not `xlink:href`: the latter needs a namespace, and as a plain attribute it has no effect.
- Event handlers are typed with the event of the DOM; `ev.target` stays `EventTarget | null`, as in
  the DOM itself.

### FACT: a `style` string works, and the development build asks for an object (`2.0.0-alpha.43`)

The form of `style` is an object, and the TypeScript types accept nothing else. A string that reaches
ricdom at run time (`style: 'color: red; margin-top: 4px'`, from JavaScript or from data) is turned into
that object before anything else looks at it, in tag functions, in hand-written nodes and in the props of
components. The development build then logs one `console.info` per page with the object it made, so that
you can paste it. `!important` in such a string is dropped: an inline style already wins over every
ordinary rule. Before `2.0.0-alpha.43` a string threw an exception in the browser.

### FACT: empty object is not invisible

v1 treated `{}` as invisible (no `ctx` key at all was its own signal for "island"). In v2,
`island` is an explicit flag (§2.5) and `{}` does not type-check without a `tag`, so an
empty object is never a meaningful "invisible" input at the type level. At the
`normalizeNode` level, only `null`/`undefined`/`false`/`[]` are invisible.

---

## 2. Diffing (patch) rules

`ricdom` builds real DOM nodes from a tree and, on every render, diffs the previous tree
against the next one in place — there is no virtual DOM retained between renders beyond
the plain-object tree itself.

### 2.1 Attribute application

- Keys in `DOM_PROPERTY_KEYS` (`value`, `checked`, `selected`, `disabled`, `innerHTML`,
  `textContent`, `innerText`, `scrollTop`, `scrollLeft`) are assigned as DOM **properties**
  (`el.value = x`), not via `setAttribute`.
- `on*` keys are assigned as DOM event-handler properties (`el.onclick = fn`). A new
  function reference on every render is expected and cheap — the handler is simply
  reassigned each patch, so closures over fresh render-scoped variables work correctly.
- Boolean values for any other key toggle the attribute's presence
  (`el.setAttribute(key, '')` / `el.removeAttribute(key)`).
- `null`/`undefined` values remove the attribute.
- Everything else is stringified and set via `setAttribute`.
- `class` on an SVG element is written via `setAttribute('class', …)` (SVG's `className`
  is an `SVGAnimatedString`, not a plain string — direct assignment silently no-ops).
- CSS custom properties (style keys starting with `--`) are written via
  `style.setProperty()`/`removeProperty()` — bracket assignment is a silent no-op for
  these on `CSSStyleDeclaration`.
- `style` keys are camelCased automatically (`background-color` and `backgroundColor` are
  equivalent); `--custom-property` keys are left untouched.

### FACT: `on*` only fires for events with a native IDL handler attribute

`on*` keys are assigned as an element **property** (`el.onclick = fn`, §2.1) — this is a
DOM property assignment, not `addEventListener`. It only does anything observable for
event types the browser itself exposes as an IDL event-handler attribute (`onclick`,
`oninput`, `onscroll`, …). For an event type with no such attribute — most notably
`compositionstart`/`compositionupdate`/`compositionend`, and any custom event
(`el.dispatchEvent(new CustomEvent('my-event'))`) — assigning `el.oncompositionend = fn`
merely creates an inert expando property; it is never invoked, and `ricdom` has no way to
detect this at render time (the assignment itself never throws). Passing
`oncompositionend` as a prop to any component is therefore silent dead code, in both v1
and v2 — this was not a regression introduced by any specific release, just an inherent
limitation of the "reassign a property every patch" mechanism.

Wire these events with `addEventListener` yourself instead, after the element exists —
via `app.refs.get(name)` (§5) once a render has put the element there, or from inside a
part (§6) that already holds a reference to its own DOM node. `ricdom/md-
editor`'s `createUiMdEditor` (§13) is the in-tree example: it needs a `compositionend`
safety net for its mirror sync and does so via `textarea.addEventListener('compositionend',
handler)`, attached/detached whenever the observed `<textarea>` element changes (the same
place its `ResizeObserver` is attached) — not via an `oncompositionend` prop.

### FACT: a function value on a non-`on*` key is never applied (2.0.0-alpha.15; DOM properties `2.0.0-alpha.45`)

A key that does not match the event-handler pattern (`/^on[a-z]/`) but receives a `function`
value is **never** written to the element — neither stringified into the DOM via
`setAttribute`, nor assigned as a DOM property when the key is one of `DOM_PROPERTY_KEYS`
(`disabled`, `value`, `checked`, …). Nothing is set, in the first build and in every patch
(existing behavior for other values, e.g. `null`/`undefined`, is unaffected). This is a
deliberate guard, not a stringification edge case: a function is never a meaningful HTML
attribute value, and assigned to a property it would act as `true` (`el.disabled = fn`
disables the button for good). A caller who reaches this path either mistyped an
event-handler or component-prop name (the reported case: v1's snake_case
`transform_image_src` instead of v2's camelCase `transformImageSrc`; note that
`on_resize_end` also lands here, since it fails `/^on[a-z]/`), or expected the function to
be called:

```js
uiButton({ disabled: (s) => s.busy }, 'Save')   // the function is NOT called; `disabled` is not set
uiButton({ disabled: s.busy }, 'Save')          // write the value: render runs again when the state changes
```

**"A function is called when it is drawn" is a rule of parts only** (§6, rule 3): it holds for
the props and children of the `create…()` parts, not for plain elements, tag functions or the
stateless `ui…` functions, which are called anew on every render anyway.

In a dev build (`isDevMode()`/`bakedDevMode`; §3, "Which build prints the development
warnings"), this fires
`console.warn` once per key (deduped across renders, not per element) naming the
offending key; the warning — and the `Set` tracking which keys have already warned — is
dead-code-eliminated from production builds via the same `bakedDevMode ?? isDevMode()`
convention as the rest of `src/dom.ts`.

### FACT: `on*` handling of `null`/`undefined` (v1→v2 parity audit #16)

An `on*` key's value that isn't a function is **not** simply "removed" the same way a
plain attribute is — the exact behavior differs by phase, and (confirmed by reading both
`src/dom.ts` and v1's `src/ricdom.js`) is **identical between v1 and v2** in both phases:

- **Initial build**: a `function` value assigns the handler property; `null` explicitly
  assigns `null` to the property; `undefined` is skipped entirely — the property is never
  touched (no handler ends up present either way, so `null` and `undefined` are
  observably the same at build time).
- **Patch (re-render)**: every `on*` key present on the next node has its property
  unconditionally reassigned as `typeof val === 'function' ? val : null` — this means an
  `undefined` value on a re-render **actively clears a previously assigned handler**,
  unlike a plain attribute where `undefined` is treated the same as `null` (removed).
  This is not new v2 behavior — v1's patch function (`_patch_attributes`) has the exact
  same `el[key] = (typeof val === 'function') ? val : null;` line.
- If an `on*` key is present on the previous node but absent from the next node entirely
  (not just `undefined` — the key itself is gone), the handler is also nulled out (both
  versions).

Net effect: `onclick: undefined` and omitting `onclick` altogether behave the same on the
very first render, but differ from `onclick: undefined` on a later render replacing an
`onclick: fn` from an earlier one — the later render **does** clear the handler. This
asymmetry exists in both v1 and v2, so no behavior change was needed; it is documented
here because it was flagged as unconfirmed during the v1→v2 parity audit
(`docs/V1_PARITY_AUDIT.ja.md` #16) and is easy to assume works like a plain attribute.

### 2.2 Key-based reconciliation

If **any** sibling in either the previous or the next children list has a non-null `key`,
the whole sibling list is reconciled by key:

- A next child with a `key` reuses the previous DOM node that had the same `key` **and the
  same tag** (regardless of position), and is attribute/child-patched in place. With the same
  `key` and another tag, the previous node is removed and a new one is built.
- A next child without a `key` is matched against previous **unkeyed** siblings in order,
  by same-tag/same-kind, first-available.
- Unmatched previous entries are removed from the DOM **first**; then the next children are put
  in order: unmatched next entries are built fresh and inserted at the correct position, and a
  reused node is moved only if it is not already there.

#### FACT: which elements a render takes out of the document (`2.0.0-alpha.44`, `2.0.0-alpha.52`)

Moving a DOM node (`insertBefore`) takes it out of the document for a moment. The element stays
the same object, but the browser resets what depends on being connected: the scroll position of
the element and of everything in it goes back to 0, focus is dropped (ricdom puts it back, see
the next FACT), a text composition (IME) in progress is committed, an `<iframe>` reloads, a CSS
animation restarts and a CSS transition in progress jumps to its end.

Since `2.0.0-alpha.52` a reused node is moved with `Element.moveBefore()` where the browser has
it (Chrome 133, Firefox 144; not Safari as of 2026-12). That call moves the node without taking
it out: measured in Chromium 140, the scroll position stays, an `<iframe>` does not reload, and
CSS animations and transitions continue. Two cases are still moved with `insertBefore`, with
the resets above:

- a browser without `moveBefore`;
- a node that contains the element with keyboard focus. In Chromium 140, `moveBefore` on such a
  node keeps the focus but loses the caret of an `input`/`textarea`: typing does nothing until
  the selection is set again (Chromium 156 keeps the caret; the versions in between were not
  measured). So that one node goes the old way, and focus and caret come back as described in
  the next FACT.

Not measured: `moveBefore` in Firefox, and a text composition (IME) in a node that is moved.

So it matters which nodes a render moves:

| Change in the sibling list | Nodes that are moved |
|---|---|
| siblings are removed and/or new ones appear, the rest keeps its order | none |
| one sibling moves to another place | that one (for two neighbours that swap: one of the two) |
| the same `key` gets another tag | none; that node is replaced by a new one |
| any other reorder (a sort, a shuffle) | some of them; not always the smallest possible number |

Up to `2.0.0-alpha.43` every sibling **after** a removed one was moved (the removed node was
taken away last, and the others were moved in front of it one by one), and a sibling that moved
towards the end made all the ones it passed move. A `<textarea>` below a message that disappears
lost its scroll position and committed the composition. Also up to `2.0.0-alpha.43`, a keyed node
was reused when the tag changed: the element kept its old tag and only got the new attributes
and children.

#### FACT: `key` must be unique among siblings

`key` must be unique within a single sibling list (both in the previous and the next
children array). A duplicate `key` is treated as **unkeyed** starting from its second
occurrence: it is matched against previous unkeyed siblings in order, by same-tag/same-kind
(the same rule as a key-less child, §2.2 above) — it does **not** get a fresh DOM node built
on every render, but it also loses key-based identity (position-based reuse only). A first
occurrence of a `key` that is genuinely new (not present in the previous list, and not a
repeat within the current pass) is unaffected and is still built fresh as usual — duplicate
handling never steals a DOM node from an unrelated, legitimately-new keyed sibling. In a
dev build (`NODE_ENV !== 'production'`), a duplicate `key` triggers one `console.warn` per
render (per parent element) identifying the problem; production builds stay silent (#13,
fixed in 2.0.0-alpha.4 — this bug was inherited from v1's identically-named algorithm).

#### FACT: a render keeps keyboard focus when it moves elements (`2.0.0-alpha.38`)

Reordering keyed siblings moves their DOM nodes with `insertBefore`, and a browser drops
focus from an element when it (or an ancestor) is moved. Which nodes get moved depends on the
reorder (see the FACT above; until `2.0.0-alpha.43` moving one row to the end moved every other
row). So before `2.0.0-alpha.38` any reorder could send focus to `<body>` — after choosing "pin" in a row menu,
or while typing in a list that re-sorts — even when the focused row had not logically moved.

Each render now remembers `document.activeElement` before it patches and, after it has patched,
focuses that element again (`focus({ preventScroll: true })`) when all of these hold:

- focus is on `<body>` now (if the app or a component moved focus to another element during
  the render, that choice is kept);
- it was on some other element before;
- that element is still in the document (an element the render removed is not focused again,
  and focus stays on `<body>` as before).

The text selection inside an `input`/`textarea` survives, because the element keeps it. The
editing guard (§2.4) treats the remembered element as focused during the patch, so text the
user is typing in a moved row is not overwritten by state. What is **not** kept is what the
browser resets on a move regardless of focus: in the moved node an `<iframe>` reloads and a CSS
animation restarts (the node with focus is moved with `insertBefore` in every browser, see the
FACT above). The events of the move also still happen: in Chromium the element gets `blur` /
`focusout` when it is moved (preceded by `change`, if it is an input with text typed since it
got focus) and then `focus` / `focusin` when focus is put back. Handlers that act on `blur` or
`change` (for example "commit on blur") run when their row is reordered.

### 2.3 Position-based reconciliation

If no sibling has a `key`, children are reconciled by index. To avoid two different
element types at the same index being patched into each other's DOM node, a **duplicate
tag detector** first finds any tag that appears more than once (in either list) and gives
those siblings a per-tag serial key (`div@0`, `div@1`, …) purely for the "did the type
change at this position" check — this is not the same mechanism as an explicit `key` and
does not enable reordering.

### 2.4 `FORCE_REAPPLY`

`value`, `checked`, `selected`, `scrollTop`, and `scrollLeft` are re-applied to the DOM on
every render **even when the previous and next VDOM values are equal**, because the user
(typing, checking a box, scrolling) can make the live DOM drift from the last-rendered
value without ricdom knowing. This mirrors the "controlled input" convention used by
React, Preact, and other major VDOM libraries. It also applies to subtrees where the
parent's children list is structurally unchanged (`isJsonEqual` short-circuits the
subtree, but a dedicated walker still re-applies these five keys).

### FACT: the editing guard

While an `input`/`textarea`/`select` element **is** `document.activeElement`, its `value`
is exempted from `FORCE_REAPPLY`. This prevents an unrelated state change elsewhere in the
app from re-rendering and clobbering what the user is mid-typing (this was a real,
user-visible bug in v1 that only had a local fix inside one widget; in v2 it is a core
rule that applies everywhere). The exemption is scoped to `value` only — `checked`,
`selected`, and scroll position are still force-reapplied, since drift there does not
destroy in-progress keystrokes. Once the element loses focus, the next render re-syncs
`value` normally. An element that had focus when the render began, and lost it only because
the render moved it, still counts as focused for this rule (`2.0.0-alpha.38`, §2.2).
A render that puts `inert` on an element that contains the focused element calls `blur()` on it
at the end of that render, after the page is updated (`2.0.0-alpha.54`, §10.3 closed content); only
elements whose `inert` changed from the previous render are checked.

**Consequence for programmatic insertion while focused (App-C, one of pilots 5-7,
2.0.0-alpha.8)**: because the guard makes the live DOM authoritative for `value` while an
element is focused, a state-driven write to that element's `value` (e.g. pasting an image
→ inserting Markdown, or a drag-and-drop handler that wants to splice text in) has no
effect as long as focus stays there — the next render sees the guard and skips reapplying
`value`, so nothing appears to happen. This isn't a bug to work around; it follows directly
from the rule above. Do the insertion against the **element**, not the state — e.g.
`el.setRangeText(text, start, end, 'end')` or `el.value = ...` plus restoring
`el.selectionStart`/`el.selectionEnd` — and write the same resulting value into state at
the same time, so state and DOM already agree. The guard will not clobber it on the next
render (it's exempting `value` precisely because the DOM is already right), and once the
element blurs, state and DOM must already match — there is no separate blur-time
reconciliation step.

**Interaction with dialog initial focus (App-E, pilot 8, 2.0.0-alpha.9)**: for a dialog whose
body starts with a focusable `textarea`/`input`/`select`, §10.3.1c's default initial focus
lands there the instant it opens, so this guard is already active from that first render —
a state-driven write to that field's `value` is silently skipped until it loses focus.

### 2.5 Islands

`div({ island: true }, ...)` (as an object: `{ tag: 'div', island: true, children: [...] }`) tells ricdom to build the element once and
never look at its descendants again on any subsequent render — no diff, no patch, no
`FORCE_REAPPLY` walk. This is for embedding externally-managed DOM (a `<canvas>` driven by
your own animation loop, a third-party widget) inside a ricdom tree without ricdom fighting
it for control of that subtree. v1 used *omitting* the `ctx` key as an implicit island
signal; v2 requires the explicit `island: true` flag, because in a typed tree simply
forgetting to write `children` would otherwise silently turn a node into an island.

An element can stop and start being an island (`2.0.0-alpha.53`). While it is one, its children
stay as ricdom last drew them, and the `children` given with `island: true` are not drawn. When it
stops being one, ricdom compares the new children with the ones it drew before the element became
an island; an element built as an island is compared with none. ricdom-ui's closed parts use this
for their content (§10.3, closed content). Up to `2.0.0-alpha.52`, an element that stopped being
an island was compared with the `children` given while it was one.

### 2.6 `<select>`

Because a browser ignores a `<select>`'s `value` assignment until it has at least one
`<option>` child, `value` is re-applied a second time immediately after all child
`<option>` elements exist in the DOM — in **both** the build path (`buildDomNode`, after
appending children) and the patch path (after `patchChildren` has grown or changed the
option list, at both patch call sites — keyed and positional reconciliation). This matters specifically for a render
that both adds new `<option>`s *and* points `value` at one of them in the same render: the
patch path applies attributes before children, so the first `value` assignment is ignored
(the option doesn't exist yet); without the post-`patchChildren` re-apply, the browser is
left as if `value` had never been set at all (falling back to its own "select the first
option" default, or staying on the previously selected option) — fixed in 2.0.0-alpha.15.
Consumers never need to work around option/value construction order themselves, in either
path. As with any other `value` write, this re-apply still honors the editing guard (§2.4):
while the `<select>` is `document.activeElement`, it is not force-corrected.

**`<selectedcontent>` is kept current (`2.0.0-alpha.35`).** `<selectedcontent>` is the standard
HTML element into which the browser copies the content of the selected `<option>` (the content
of the closed box of an `appearance: base-select` select; `uiSelect` uses it, §10.1). The
browser copies when the selection changes and when `value`/`selectedIndex` is assigned — *not*
when the content of the selected option is changed afterwards. Where ricdom re-assigns `value`
(above), that assignment makes the browser copy again. Where it does not — the select has focus
(editing guard), or the node has no `value` key — ricdom compares the copy with the selected
option after patching the children and, **only if they differ**, assigns
`select.selectedIndex = select.selectedIndex`. That assignment makes the browser copy again and
changes nothing else: the selection stays where it is (also with several options sharing one
`value`, where re-assigning `value` would move it to the first), no event fires, focus and an
open list are left alone. A render that does not change the selected option's content assigns
nothing. `multiple` selects are skipped (the assignment would collapse a multiple selection),
and so are browsers that do not know the element (Chromium before 135, Firefox, Safari — there
is nothing to refresh).

### 2.7 SVG

An element whose tag is `svg` establishes the SVG namespace for itself and is inherited by
all of its descendants (`document.createElementNS`), regardless of how deep. An `<svg>`
nested inside an already-SVG-namespaced tree stays in that namespace (namespace, once
entered, is never re-derived from a nested `svg` tag — the inherited one wins for tags
other than `svg` itself).

---

## 3. Reactivity

`createApp(target, state, render)` wraps `state` in a **shallow** `Proxy`: the `s` that `render`
receives and the `app` that `createApp` returns are that Proxy. One rule says what is
tracked: **`s.x = …` and `s.x.y = …`**. An object or an array placed directly in the state
is wrapped too, and nothing below it is:

```
s.count = 1               // tracked → triggers a render
s.user.name = 'x'         // tracked → user itself is a Proxy'd child, its set trap fires
s.list[0] = 'x'           // tracked → the same for an array placed directly in the state
s.list.push('x')          // tracked → push assigns an element and length
s.user.address.city = 'x' // NOT tracked → nothing renders
s.users[0].name = 'x'     // NOT tracked → users[0] is two levels in
s.grid[1][1] = 0          // NOT tracked → a board as an array of rows is two levels in
```

Every method that changes an array in place (`push`, `pop`, `shift`, `unshift`, `splice`, `sort`,
`reverse`, `fill`, `copyWithin`) and assigning `length` are tracked on an array placed directly in
the state, because they assign through the same Proxy. Reading (`map`, `filter`, `indexOf`, `for…of`,
`JSON.stringify` …) is not a change. The elements themselves are not wrapped: `s.users[0]` is the
object you put there, so `indexOf`, `includes`, `===`, a `Set` or `Map` key and `structuredClone`
work with it, in both builds (`2.0.0-alpha.49`; the FACT below).

Changed in `2.0.0-alpha.47`: until `2.0.0-alpha.46` an array placed directly in the state was the one
exception, and nothing inside it was tracked (`s.list.push(x)` and `s.list[0] = x` rendered
nothing). Code written for that rule renders the same as before: it assigned something tracked
after changing an array (the canon below). Two things changed for it. Reading a large array placed
directly in the state goes through the Proxy (about 70 ns more per element in Chromium, about 7 ms
for 100,000 elements read once per render). And `structuredClone(s.list)` throws in the
production build as well (the FACT below). Put a large array that the screen does not change in place under `ignore`, or one
level deeper (`s.chart.points`), to read it at full speed. `Map`, `Set`, `Date`, DOM elements and other built-in objects
are stored as they are: their methods work, and a change made through them is not tracked, so
replace the value (`s.picked = new Set(s.picked).add(id)`). Until `2.0.0-alpha.41` calling a
method of one, such as `s.picked.has(id)`, threw a `TypeError`. An instance of your own class is
tracked like a plain object, one level deep. Assigning a property always schedules a render, also
when the value is the same.

### Canon: shallow-copy replacement

To change something two or more levels deep, replace the shallow-copied parent:

```js
app.user = { ...app.user, address: { ...app.user.address, city: 'x' } };
app.users[i] = { ...app.users[i], name: 'x' };   // one row of a list (2.0.0-alpha.47)
```

This is the canon for deep updates — there is no `watch()` /
`effect()` helper, no deep-Proxy mode and no option to set the depth (an option was measured and
not adopted in `2.0.0-alpha.47`: wrapping the elements of an array breaks `indexOf` and `===` on
them). It keeps the reactivity system's cost bounded
regardless of state shape, and keeps "why didn't this re-render" answerable by one rule.

### FACT: every message starts with `ricdom: ` and is in English (`2.0.0-alpha.46`)

Everything ricdom writes to the console starts with `ricdom: ` and is written in English, like
the documents: the errors, which both builds print, and the warnings, which only the development
build prints. Two warnings are the exception and print in every build: `ricdom-ui.css does not seem
to be loaded` (§9) and the highlight.js hint of `uiMdPre` / `uiCodePre` (§10.4). A test or a log
filter can pick ricdom's messages by that prefix. The wording of a
message is not part of the API and can change between versions.

Up to `2.0.0-alpha.45` most messages were in Japanese, and three prefixes were in use (`RicDOM:`,
`RicDOM UI:`, `ricdom:`). The command line tool `ricdom-icon` and the errors thrown by
`svgToDescriptor` (prefix `svgToDescriptor:`) are in English too.

### FACT: what you read and what you store (`2.0.0-alpha.49`)

Two rules, the same in the development and the production build:

1. **`s.x` is ricdom's Proxy when `x` is an object, an array or a part placed directly in the
   state**: it is how `s.x.y = …` is noticed. Two reads give the same Proxy (`s.x === s.x`), and it
   is not the object you put there (`s.x !== state.x`). Everything below the first level is the
   object you put there.
2. **What you assign is stored as it is.** ricdom does not replace a value you assign. A value read
   as `s.x` and put somewhere else is the Proxy there too:

```js
s.hist.push(s.cur);                  // s.hist[0] is the Proxy of cur
s.hist = [...s.hist, s.cur];         // the same
s.box = { inner: s.cur };            // the same, one level further in
s.hist = [...s.hist, { ...s.cur }];  // a copy: a plain object, no Proxy
```

A write through such a stored Proxy is tracked like `s.cur.y = …`, at any depth (`s.hist[0].y = 1`
schedules a render). It keeps doing so after `cur` has left the state, until `unmount()`: that
render draws from the current state, so the screen stays right and the render is wasted. A write
through the plain object (`state.cur.y = 1`, or an element read below the first level) is not
tracked.

The same holds for a library. A library that writes into the object it is given (a chart that
marks its data, a physics engine that moves its bodies) schedules a render on every write when it
is given `s.x`, and one that writes while `render` runs makes the renders follow each other without
end. Give it the plain object (next FACT).

Changed in `2.0.0-alpha.49`: until then the development build returned what is below the first
level wrapped in a second Proxy, to warn about an assignment there that no render followed
(`…was not followed by a redraw in the same task`), and it unwrapped every assigned value, at every
depth, back to the original objects. `s.users.indexOf(obj)`, `s.users[0] === obj` and
`structuredClone(s.users[0])` therefore gave different results in the two builds, and an assignment
in the development build took time in proportion to its size (47 ms for an array of 100,000
objects). The production build replaced a Proxy by its original only when the Proxy itself was
assigned (from `2.0.0-alpha.47`: `s.hist.push(s.cur)` stored `cur`, `[...s.hist, s.cur]` stored the
Proxy). All of this is gone. An assignment below the first level is plain JavaScript that does not
reach ricdom; the rule is the one at the top of this section.

### FACT: handing data outside the app

`structuredClone()`, `postMessage()` (a Web Worker, another window), IndexedDB, `history.pushState()`
and Electron's IPC (`ipcRenderer.invoke`, functions exposed with `contextBridge`) copy data with the
structured clone algorithm, which refuses a Proxy at any depth with a `DataCloneError` ("An object
could not be cloned").

| What you hand over | Can be cloned |
|---|---|
| `s.x` (an object, array or part placed directly in the state) | no: it is the Proxy |
| a value read below the first level (`s.list[0]`, `s.note.meta`) | yes, unless a Proxy was stored inside it |
| a spread copy (`{ ...s.note }`, `[...s.list]`) | the copy itself is plain, but a spread is shallow: a Proxy stored inside is copied as it is |
| the object you passed to `createApp` (`state.list`) | yes, unless a Proxy was stored inside it |
| `JSON.parse(JSON.stringify(x))` | yes, with Proxies or not, but it is right for JSON data only (below) |

A Proxy gets into the data in one way only: a value read as `s.x` is stored somewhere (rule 2
above). So the rule for data that leaves the app is a rule for storing: **do not store `s.x`
itself; store a copy, or the original (`state.x`)**. Then the object you passed to `createApp`, and
every part of it, can be handed over as it is. Sample 14 (the JSON editor) keeps its Undo history
this way.

A JSON round trip is right only for JSON data: objects and arrays of strings, finite numbers,
booleans and `null`. Anything else changes or fails, also inside a plain object or array: a `Date`
becomes a string; a `Map` and a `Set` become `{}`, and a typed array (`Float64Array`, …) a plain
object; `undefined` and functions are dropped (in an array they become `null`); `NaN` and `Infinity`
become `null`; a `BigInt` and a circular reference throw a `TypeError`; two references to one object
become two separate copies. For such data, keep Proxies out of it as above and hand over the
original.

The handle itself is a Proxy as well: `structuredClone(app)` throws, with or without parts in the
state. `JSON.stringify(app)` works and leaves the parts out (§6, "saving the state").

### Which build prints the development warnings

The development build prints warnings (a prop that does not exist, two siblings with the same key,
…); the production build prints none of them and does not contain their code (except the two in
the FACT above). Which build counts as the development build depends on the distribution format
(`2.0.0-alpha.10`, fixing a gap found while auditing the shipped `.iife.min.js`):

- **`dist/ricdom.iife.min.js`** (the production `<script src>` build) has a build-time
  constant `__RICDOM_DEV__` statically inlined to `false`, which removes the warnings by
  dead-code elimination — they cost nothing in the shipped bundle. Before
  2.0.0-alpha.10, only `process.env.NODE_ENV` was inlined, but the surrounding
  `typeof process === 'undefined'` guards were not — so in a plain browser with no
  `process` global (the primary target of a `<script src>` build), those guards stayed true
  at runtime and the warning code shipped active in "production" despite the intent.
- **`dist/ricdom.iife.js`** (the dev `<script src>` build, alongside the minified one) has
  `__RICDOM_DEV__` inlined to `true`, so the warnings are always active — this is the build to
  use while you write a page with `<script>` tags, and the one the examples in the documents
  load (`2.0.0-alpha.51`). To publish, add `.min` to the file name; the behaviour is the same.
- **Two files of different versions** (`2.0.0-alpha.51`): when `ricdom.iife.js` or
  `ricdom-ui.iife.js` is loaded, it compares `ricdom.version` with `ricdomUI.version` and, if
  both are there and differ, warns once: `ricdom: ricdom is 2.0.0-alpha.50 and ricdom/ui is
  2.0.0-alpha.51. Load the same version of both files.` The check runs in the file that is
  loaded second. So two development files are reported in either order, and so is a development
  file loaded after a `.min` file. Not reported: a `.min` file loaded after a development file,
  and two `.min` files (the code is not in them). The ESM/CJS builds do not check: both come
  from one package. `ricdom-md-editor` has no `version` and is not compared.
- **ESM/CJS** (the `import`/`require` entry points) do not inline `__RICDOM_DEV__`; they
  defer to whatever `process.env.NODE_ENV` your bundler (Vite, webpack, etc.) substitutes,
  matching the convention used by React and other major libraries.
- Loading the ESM build directly with **no bundler** (a plain `<script type="module">` import
  of `dist/index.js`, or from `esm.sh` or another CDN) has neither `__RICDOM_DEV__` nor a `process`
  global, so it falls back to dev mode (warnings on) — the library treats "can't tell" as
  dev mode rather than silently hiding the problem.

Reading and assigning cost the same in both builds (`2.0.0-alpha.49`). Until then every read below
the first level went through a second Proxy in the development build (40,000 such reads took about
24 ms with `.iife.js` and 9.5 ms with `.iife.min.js` in jsdom).

### `ignore`

A property literally named `ignore` (`s.ignore = {...}`) is never wrapped, never
tracked, and mutating anything under it never schedules a render. The name counts one level
down as well: `s.x.ignore = …` and `delete s.x.ignore` schedule no render. Use it for large caches
or non-reactive scratch space that lives alongside reactive state.

### FACT: mutating the original `state` object does nothing

```js
const state = { count: 0 };
const app = createApp('#app', state, (s) => div(s.count));
state.count = 1;       // does NOT re-render — `state` is not the Proxy
app.count = 1;          // DOES re-render — `app` (and the render callback's `s`) are the Proxy
```

`createApp` never replaces or proxies the reference you passed in — it wraps it. Only the
returned `app` handle (and the `s` parameter your `render` function receives, which is the
same object) is reactive. This is true in v1 as well, but it is easy to trip over,
especially when refactoring state setup into its own function and holding onto the
original local variable by habit — the fix is always "use the handle you got back from
`createApp`, not the object you built."

---

## 4. Scheduler

Every render request (a `Proxy` `set`, or a part (§6) calling `host.notify()`) goes
through a scheduler that arms **both** `requestAnimationFrame` and `setTimeout(fn, 200)` at
once; whichever fires first performs the render, and the other is cancelled. This exists
because `requestAnimationFrame` does not fire reliably in every environment ricdom targets
— a backgrounded/hidden browser tab, an Electron window with `backgroundThrottling`, a
kiosk mid-transition — and a render that silently never happens is worse than one that is
merely ~200ms late. Multiple render requests within one scheduling window collapse into a
single render.

### `renderNow()` vs `nextRender()`

- `app.renderNow()` cancels any pending scheduled render and renders **synchronously,
  immediately**. Use it when you need "definitely rendered by the time this line returns"
  and don't care whether anything was actually pending. A `renderNow()` called while the app is
  drawing (from an event that the drawing caused, such as a `blur`) draws right after that drawing
  ends, not inside it (`2.0.0-alpha.54`; up to `2.0.0-alpha.53` it drew inside it, and the page
  could stay out of step with the state). If every drawing calls it again (a `renderNow()` in
  `render`), ricdom draws 10 times in a row, then leaves the rest to the next frame and warns in
  the development build.
- `app.nextRender()` returns a `Promise<void>` that resolves once the **next scheduled
  render actually completes**. If no render is currently scheduled, the promise waits until
  there is one — it observes a render, it does not force one. `app.unmount()` ends it too, and a
  call after `unmount()` ends soon (`2.0.0-alpha.56`; before, both waited forever). Use it in tests/E2E code
  that needs to await "the DOM has caught up with a state change I just made," not as a
  general-purpose "wait a tick."

### FACT: hidden tabs throttle both halves of the backstop

A hidden/backgrounded tab (or any document where `document.hasFocus() === false`) does not
just stop `requestAnimationFrame` — most browsers also throttle `setTimeout` in that state,
typically to no faster than about once per second. The 200ms backstop described above is
still armed and will still eventually fire, but "eventually" can mean up to ~1s in a hidden
tab, not 200ms. A test (or any code) that needs the DOM to reflect a state change
immediately, regardless of tab visibility/focus, should call `app.renderNow()` rather than
waiting on a timer — `nextRender()`/a bare `setTimeout` wait is not reliable under
throttling.

### FACT: the "2 rAF rule"

A `requestAnimationFrame` callback firing does **not** mean the browser has laid out or
painted the DOM mutations that callback just made — it means a new frame has *started*.
If your own code needs to measure post-patch layout (element size, scroll position) you
generally need to wait for a *second* `requestAnimationFrame` after the one in which the
DOM mutation happened, not just one. This is a browser platform fact, not a ricdom API;
several `ricdom/ui` components that measure the DOM after opening (menu/popover
positioning) account for it internally.

---

## 5. `createApp`

```ts
function createApp<S extends object>(
  target: string | Element,
  state: S,
  render: (state: S) => RicNode,
  options?: { portalTo?: Element },
): App<S>;
```

`render` is a required, separate third argument — not a property placed inside `state` (a
form v1 also supported). This is the only signature; there is no overload. Keeping `render`
out of `state` lets `S` be inferred cleanly from the `state` argument, so the `s` parameter
your `render` callback receives is fully typed with no manual type annotation and no
self-referential generic. `portalTo` (§7) is the only option.

### FACT: an option `createApp` does not have is reported (`2.0.0-alpha.45`)

`options` is not passed on anywhere, so a name it does not have would do nothing at all. The
development build logs one `console.warn` per such name, with the names that exist
(`portalTo`). `portalTo` must be a DOM element: for anything else (a selector string, say)
`createApp` logs `console.error` — in both builds — and uses the auto portal (§7); it does not
throw.

### FACT: parts in `state` are registered before the first render (`2.0.0-alpha.45`)

A part (§6: a dialog, a toast, …) placed on the first level of `state` is registered **once,
immediately before the first render** — after the app and its portal (§7) exist, but before
`render` is called for the first time. The first `render` call can therefore draw it, and what
it puts into the portal (a dialog made with `open: true`) is on the page when `createApp`
returns — no placeholder branch, no second render:

```js
const app = createApp(
  '#app',
  { tabs: createUiTabs({ items: [{ key: 'a', label: 'A', children: 'First' }] }) },
  (s) => s.tabs(),
);
```

A part assigned to the app after that (`app.dlg = createDialog(…)`) is registered at once and
appears with the next render. Parts are **not** registered when `createApp` returns a NOOP app
(invalid `target`/`state`/`render`) — there is no app/portal to register them with.

### Target resolution

- `target` may be a CSS selector string or an `Element`.
- If it resolves immediately, `createApp` performs a **synchronous first render** before
  returning — there is no `await`, no next-tick delay, no flash of unstyled/empty content
  window.
- If it is a selector string that does not currently match anything, and
  `document.readyState === 'loading'`, `createApp` waits for `DOMContentLoaded` **once**
  and retries resolution then (this covers the common case of a `<script>` running in
  `<head>` before `<body>` has parsed). While waiting, the returned handle already behaves
  like a normal `App<S>` for reading/writing state (backed by a temporary Proxy over your
  state object) — `render`, `renderNow()`/`unmount()` are no-ops and `nextRender()` never
  resolves, until the target resolves. Parts in the state (§6) are registered at that moment,
  including those assigned while waiting; until then they are unregistered parts, and calling
  one logs the error described in §6.
- If the target still cannot be resolved (already past `DOMContentLoaded`, or resolution
  fails after waiting), `createApp` logs `console.error` and returns a **NOOP app**.

### NOOP app

`createApp` never throws. On any invalid argument (`target` not a string/Element, `state`
not an object, `render` not a function) or unresolvable target, it logs a descriptive
`console.error` and returns an object that structurally satisfies `App<S>` — every
property read returns itself, every method call is a no-op that returns itself, every
property write succeeds silently. Calling code can chain `app.count`, `app.renderNow()`,
`app.dlg.open = true` etc. against a NOOP app without adding a branch to check "did this actually
work," matching the project's "never let a wiring mistake cascade into a crash of unrelated
code" stance. The trade-off is explicit: prefer catching setup mistakes via `console.error`
during development over hard failures in front of end users.

### `App<S>`

The value returned by `createApp` (and the `s` argument to `render`) is `state` itself,
Proxy-wrapped, with these additional members layered on top (they are reserved property
names — assigning to `app.render`, `app.renderNow`, etc. either performs the documented
special behavior or logs `console.error` and refuses):

| Member | Type | Behavior |
|---|---|---|
| `render` | `(state: S) => RicNode` | Current render function. Assigning a new function replaces it and renders synchronously right away |
| `renderNow()` | `() => void` | See §4 |
| `nextRender()` | `() => Promise<void>` | See §4 |
| `unmount()` | `() => void` | Disposes the parts, stops the scheduler, clears `refs`, and removes what the app drew from `target` and from its portal. Nothing renders again after this. FACT below |
| `refs` | `ReadonlyMap<string, Element>` | Every element with a `ref: 'name'` in the last-rendered tree, keyed by that name; recomputed after each render, **including elements inside the portal** (§7) |

**The reserved names are exactly these five**: `render`, `renderNow`, `nextRender`, `unmount`,
`refs`. Assigning to one of the last four logs `console.error` and changes nothing; `delete` on any
of the five is ignored. Every other name is an ordinary state key (`2.0.0-alpha.45`). The app
has no method for registering parts: a part is registered by placing it in the state (§6).

### FACT: `unmount()` removes what the app drew (`2.0.0-alpha.45`)

`app.unmount()` does four things, in this order: it cancels a scheduled render; calls `dispose()`
on every part in the state (they stop listening on `document`, and a dialog gives the elements it
had made `inert` back); clears `app.refs`; and removes the app's DOM — everything it rendered
into `target`, including the auto portal and what is open in it, and with `portalTo` the app's
own container inside that element (§7).

- **Why it removes**: the parts no longer listen after `unmount()`. A dialog left on the page
  would cover it with its overlay, with no `Escape`, no click and no close button that still
  works.
- `target` itself stays, empty. The `portalTo` element stays too, and whatever else is in it (your
  own content, the portal content of other apps) is not touched.
- Afterwards the handle still stores what you assign (`app.count = 1` is kept), but nothing
  renders, `renderNow()` does nothing, and calling a part logs the "not registered" error of §6.
- A new `createApp` on the same `target` works.
- **Called while the app is drawing** (in `render`, in a function given to a component, or in a
  `blur` that the drawing caused), `unmount()` takes effect when that drawing ends, and leaves the
  same as any other `unmount()` (`2.0.0-alpha.56`; before, the rest of the drawing put elements,
  listeners and theme attributes back). A tree that `render` returns after calling it is not drawn.
  A `createApp` on the same `target` before that is done starts drawing right after it, in the same
  task; until then the new handle only stores what you assign.
- It also removes the passive `touchstart` listener that `createApp` put on `target` (and, with
  `portalTo`, on the app's container) so that iOS applies `:active` (`2.0.0-alpha.55`, §10.1,
  pressed parts).

### FACT: `app.render = fn` is a sanctioned two-stage wiring pattern (2.0.0-alpha.8)

Passing `() => null` as `createApp`'s third argument and reassigning `app.render` right
after is not a workaround — it is the canon way to break a circular dependency between "the
handle" and "what it renders". This comes up when the render function is built by code that
needs the `App` handle itself (a module that takes the app and returns its view), which you
don't have until `createApp` returns:

```js
const app = createApp(target, state, () => null); // initial render: nothing yet
app.render = buildView(app);                      // sanctioned reassignment,
                                                  // renders synchronously right away
```

Parts do not need this: they are in `state`, registered before the first render (above), and
`render` reaches them through its argument (`s.tabs()`).

There is no separate "lenient mode" where omitting `render` (or passing a nullish value)
skips the initial synchronous render — `createApp`'s render argument is required and
called immediately either way (§5, "a **synchronous first render**"); `() => null` is
just an ordinary render function that happens to render nothing yet. Once `app.render` is
reassigned, the next render reflects it, synchronously, same as any other reassignment (see
table above).

### FACT: portal `ref`s are collected in the same render they first appear

`refs` collection runs *after* the portal has been patched for that render (not before),
so a `ref` on an element returned from a part's `renderPortal()` (a dialog
body input, say) is already present in `app.refs` by the time that render's `nextRender()`
promise resolves — there is no "wait one extra render" step. So `app.renderNow()` followed by
`app.refs.get(name)?.focus()` (§10.3.2) works on the very render a dialog opens.

---

## 6. Parts and the component contract

A **part** is what a `create…()` function returns: `createDialog`, `createMenu`,
`createPopover`, `createUiTooltip`, `createToast`, `createUiTabs`, `createUiAccordion`,
`createUiCollapseBox`, `createUiSplitter`, `createUiScrollPane`, `createUiTweakPanel`,
`createTheme` (`ricdom/ui`, §8, §10.3 and §10.6) and `createUiMdEditor`
(`ricdom/md-editor`, §13). A part keeps something between renders — whether it is open, which
tab is selected, a scroll position, a timer, the theme — and may draw into the portal (§7). All
of them follow the same four rules (`2.0.0-alpha.45`), and their props are read and written like
the properties of an object (`2.0.0-alpha.46`), so what you learn from one holds for the others.
A test reads the rules off the published types.

```js
const app = createApp(
  '#app',
  {
    name: 'Ann',
    dlg: createDialog(                                 // rule 1: on the first level of the state
      {
        title: (s) => 'Edit ' + s.name,                // rule 3: a function is called on every draw
        onOpenChange: (next, detail) => { console.log(next, detail.reason); },   // rule 4
      },
      (s) => bindInput(s, 'name'),                     // rule 3, for the children
    ),
  },
  (s) => [
    uiButton({ onclick: () => { s.dlg.open = true; } }, 'Edit'),          // rule 2: change
    // rule 2: draw. createDialog has no place on the page (its name has no `Ui`): render does not call it
  ],
);
app.dlg.open;                                                             // rule 2: read
```

### Rule 1: a part is placed on the first level of the app's state

Placing it there is the registration, and the only one. There is no method to call.

- A part in the `state` given to `createApp` is registered before the first render (§5). A part
  assigned later (`app.dlg = createDialog(…)`) is registered at once and drawn from the next
  render on.
- **The part is disposed when its key goes away**: when the key is assigned another value
  (another part included), on `delete app.dlg`, and on `app.unmount()`. A disposed dialog that
  was open disappears with the next render and gives back the elements it had made `inert`.
- **When the number of parts is not known in advance**, use computed keys:
  `app['editor-' + id] = createUiMdEditor(…)`, and `delete app['editor-' + id]` when the document is
  closed.
- The same part under two keys is disposed when the last of them goes away (`app.b = app.a;
  delete app.a;` leaves it working).
- **One part belongs to one app.** Placing the same part in a second app logs `console.error`;
  make one per app.

```ts
interface Part {
  (...args: any[]): unknown;       // a part is a function …
  attach: (host: Host) => void;    // … that has `attach`: this is how the app tells it from other state
  dispose?: () => void;
  renderPortal?: () => RicNode;
}
interface Host {
  notify(): void;                  // request a render, same scheduler as a state assignment
  portal: Element;                 // this app's portal element (§7)
  roots: readonly Element[];       // where this app draws: its target, and its own container inside `portalTo` (§7)
  app: App<any>;                   // the app the part was placed in
  readonly rendering: boolean;     // true only while the app's render function is being called
}
```

The app calls `part.attach(host)` when the part is placed, draws what `part.renderPortal?.()`
returns into the portal after every render, and calls `part.dispose?.()` when the key goes away.
A value on the first level is a part exactly when it is a function with an `attach` property; a
function without one, or an object with one, is ordinary state. `Part` and `Host` are exported
from `ricdom`, so a part of your own follows the same contract.

### FACT: a part that is not on the first level of the state does nothing, on purpose

A part made inside `render` (`createUiTabs({ … })()`), kept in a variable only, or placed deeper
(`{ page: { dlg: createDialog() } }`) has no `Host` and therefore no way to notify or to reach
the portal. Every part detects this and, **the first time only**, logs a `console.error`
explaining the fix, then returns `null`/renders nothing on every subsequent call — it does
not throw, and it does not spam the console (a part made anew on every render is a new part
each time, so it logs on every render). `toast.show()` on such a toast logs the same error and
shows nothing. Parts of an app whose target is not in the document yet (§5, deferred mount)
and parts of an unmounted app are in the same situation. There is exactly one way to
register a part, so "I forgot to wire this up" surfaces immediately in the console instead
of failing silently.

### Rule 2: make and draw by a call `f(props?, ...children)`, change by assignment

| | You write | What happens |
|---|---|---|
| make | `createDialog({ title: 'Confirm' }, 'Really?')` | The part starts with these props and children. Required props (`items` of tabs) are given here |
| change | `s.dlg.open = true`, outside `render` | The prop is stored and a render is requested. It stays until the next assignment. `s.dlg.children = [...]` replaces the children, also with an empty array |
| draw | `s.tabs()`, inside `render`, where the part shows on the page | Returns the node to place in the tree. Props and children given here are used for this draw, at this place, and nowhere else: the part does not keep them. A part with no place on the page is not called (below) |
| read | `s.dlg.open` | The prop the part holds now |

"Outside `render`" means an event handler, a timer, a promise, or module code after `createApp`
— through `s` in a handler written inside `render`, through `app` elsewhere.

- **Drawing never changes what a part holds** (`2.0.0-alpha.57`). What is drawn is, in this order:
  the value given to the call in `render`, the value the part holds, the default. A prop that the
  next draw leaves out is back to the value the part holds; `undefined` is the same as leaving it
  out, as for the `ui…` functions, and `null` is a value. `s.tabs.variant` reads the value the part
  holds, never the one given to a draw. Until `2.0.0-alpha.56` a prop or child given in `render` was
  stored and stayed for later draws, also at the other places of the same part.
- **What the part holds stays until you assign**, settings and state alike. A `title` given once is
  used by every later draw.
- **A call with props or children where nothing is drawn is an error and changes nothing**
  (`2.0.0-alpha.57`): outside `render` (`s.dlg({ open: true })` in a handler, logged at every call),
  and in `render` for a part that has no place on the page (logged once per part). Both builds log
  `a createDialog() component was called with props or children outside render. Nothing changes. To
  change it, assign: s.key.prop = …`. Until `2.0.0-alpha.56` such a call changed the part (deprecated
  since `2.0.0-alpha.50`). A call without arguments outside `render` does nothing.
- **The name says whether `render` calls a part** (`2.0.0-alpha.48`). A `createUi…` part
  (tabs, accordion, collapse box, splitter, scroll pane, tweak panel, tooltip, Markdown editor)
  shows in a place on the page, so `render` calls it there, as it writes `uiButton(…)` where the
  button goes. A `create…` part without `Ui` (`createDialog`, `createMenu`, `createPopover`,
  `createToast`, `createTheme`) has no place on the page and is not called: a dialog, a menu and a
  popover draw their body in the portal (§7), and a button of the app opens them
  (`s.dlg.open = true`, `s.menu.openAt(button)`). Such a part works without the call: at every
  render the app asks each registered part for its portal content (`renderPortal`), and that is
  where a dialog or menu calls its function props and children, notices that it should open or
  start to close, and binds its keys. The development build logs one `console.warn` per part when
  `render` calls one (`render calls a createDialog() component that has no place on the page`), and the
  call draws nothing. Until
  `2.0.0-alpha.47` the names did not say this: a dialog, popup or dropdown could take a `trigger`
  button and was then called where the button went, and a dialog or popup had to be called at every
  render also without `trigger` (a dialog that was not called did not open, a popup opened with
  `openAt()` showed an empty body). `trigger` was removed in `2.0.0-alpha.48` (§10.3.1a).
- **Children are replaced when you write a child argument, even an empty one** (`2.0.0-alpha.47`).
  `s.box(items)` with `items = []`, `s.box(null)`, `s.box({ children: [] })` and
  `s.box.children = []` give no children. Writing none (`s.box()`, `s.box({ open: true })`) draws the
  children the part holds. A spread of an empty array writes none: `s.pane(...rows)` with no rows is
  `s.pane()`, which draws the children given when the part was made or assigned — none, if there
  were none. Until `2.0.0-alpha.56` it drew the children of the previous draw, so the rows that
  were removed stayed on the page. Until `2.0.0-alpha.46` an empty child argument and
  `children = []` were ignored silently.
- **Props are read and written like the properties of an object** (`2.0.0-alpha.46`). Assigning
  a prop (`s.dlg.open = true`, `s.tabs.value = 'about'`) is a change; `delete s.dlg.width` removes a prop, so the part uses its default again. So `bind…()`
  works on a part as on any object: `bindSelect(s.tabs, 'value', { options })`,
  `bindSelect(s.theme, 'palette', { options })`.
- **A wrong name is reported, whichever way it is given.** Assigning a name the part does not have
  (`s.dlg.opne = true`) or a value of the wrong shape logs the same `console.warn` as giving it to
  `createDialog(…)` or to a draw (development build, FACT below); the value is stored. Assigning to a method
  (`s.menu.openAt = …`) logs `console.error` and changes nothing.
- **Names are looked up in this order**: the part's methods (`openAt`, `show`, …), then its props.
  A part is a function, but its own `name` and `length` are hidden: `s.ed.name` is the `name` prop
  of an md editor, and `undefined` when there is none. No method has the name of a prop; a test
  keeps it so.
- **A prop is there only when given — except the values the part changes by itself.** Those are
  the props with an `onXChange` (rule 4): `open` of dialog, menu, popover and splitter, `size` of
  splitter, `value` of tabs, accordion and md editor, `openFolders` of the tweak panel. They are there from the
  moment the part is made, with their default: after `createDialog()`, `open` is `false`; after
  `createUiSplitter()`, `size` is `240`; after `createUiTabs({ items })`, `value` is the key of the first
  item. Every other prop is `undefined` until given, even when the part has a default for it: after
  `createTheme()`, `palette` is `undefined` and the theme draws with `'light'`; after
  `createUiCollapseBox()`, `open` is `undefined` and the box is closed. Not given and `''` are
  different: `''` is a value that was given. The default is worked out each time it is read, not
  stored: as long as nothing has chosen a tab, `value` is the key of the item that is first now.
  Tabs whose `items` is a function need the state to know the first item, so their `value` is
  `undefined` until the part is registered with an app (the same when `items` is empty, and when
  `items` is given only in `render`, because the part does not hold it).
- **Several props at once: `Object.assign`.** Outside `render`,
  `Object.assign(s.dlg, { title: 'Saved', open: true })` gives one draw at the next frame
  (requests for a draw are merged, §4), and one `onXChange` for each value that changed. It
  assigns one prop after the other, so an `onOpenChange` called for `open` sees the props that
  are written before `open` (here `title`) and not the ones after it. An assignment in `render`
  requests another draw, like an assignment to the state there: do not write it there.
- **A value given in `render` belongs to the app.** `s.tabs({ value: s.tab })` shows `s.tab` at
  every draw, so a click on another tab shows nothing unless `onValueChange` writes `s.tab`. The
  part does not store the user's choice then (rule 4), exactly as with `value: (s) => s.tab`
  (rule 3) given when making the part. Use the call for a part drawn at several places (§10.3,
  tooltip and collapse box), and `(s) => …` for the others.
- `createToast(props?)` holds one prop, `closeLabel`, and is used through `toast.show(…)` (§10.3).
  Until `2.0.0-alpha.49` it took no arguments and the development build warned if given any.
- **One-time operations are methods**, and their arguments count for that call only:
  `toast.show(message, options)`, `menu.openAt(pointOrElement)`, `popover.openAt(pointOrElement)`,
  `scrollPane.scrollToBottom()` / `scrollToTop()`. There are no methods that read or change a
  value the part holds (`open`, `value`, `size`, `openFolders`): that is the prop itself.

### A snapshot of a part: `{ ...s.dlg }` (`2.0.0-alpha.46`)

`{ ...s.dlg }`, `Object.keys(s.dlg)` and `for…in` follow one rule for every part:

- **What is listed**: the props the part holds — those given when it was made and those assigned,
  not the ones given to a draw — and the values the part changes by itself (`open`, `size`, `value`,
  `openFolders`; rule 2), which are there even when not given. Nothing else: a prop that was not
  given is not listed, even when the part has a default for it (`createTheme()` lists nothing). A
  prop given as `''` is listed as `''`; `delete s.dlg.width` takes it out again. `children` and
  methods are not listed (`s.dlg.children` reads the children).
- **The values are what reading gives** (rule 3): a prop given as a function is listed as the
  value it returns for the app's state now; `on…` handlers are listed as the functions.
- **It is a shallow copy.** The snapshot is a new object, and assigning its properties changes
  nothing in the part. The values in it are not copied: an array or an object in the snapshot is
  the one the part holds (`{ ...s.acc }.value === s.acc.value`). Changing it in place
  (`snapshot.value.push('b')`) changes the part's value without a draw and without `onValueChange`,
  as for an array two levels into the state (§3): give a new one (`s.acc.value = [...s.acc.value, 'b']`). A
  value that a function returned is the object the function returned. The snapshot keeps the values
  of the moment it was taken.
- **Assigning a snapshot back** (`Object.assign(s.theme, saved)`) assigns each prop in it: a prop
  that was given as a function is replaced by the value it had when the snapshot was taken, and
  stops following the state. Assign back only the props you want to restore
  (`Object.assign(s.theme, { palette: saved.palette })`).
- **A part is a function, so it is not JSON**: `JSON.stringify(s.theme)` is `undefined`, and
  `JSON.stringify(app)` leaves the parts out ("Saving the state" below). Make the JSON of a part
  from its snapshot: `JSON.stringify({ ...s.theme })`.
- `createUiMdEditor` and `createUiScrollPane` take the attributes of a `<textarea>` and a `<div>`
  (§13, §10.3): they list what was given. `value` of an md editor is there from the start, like
  `value` of tabs (`2.0.0-alpha.57`; before, only when given).

### Rule 3: a value stays as given; a function follows the app's state

A prop or a child given as a value is what it was when you gave it. Given as a function
`(s) => …`, it is called with the app on every draw, so it shows the state of that moment. A closed
part does not call the functions of its content, and opening it draws the content with the state
of that moment (§10.3, closed content; `2.0.0-alpha.53`). Up to `2.0.0-alpha.52` the content of a
closed dialog was built at every draw and then not put in the page.
Reading such a prop (`s.tabs.value`) calls the function too and gives the value for the state of
that moment; the part keeps the function. Before the part is placed in an app there is no state
to call it with, and reading gives the function.

```js
tabs: createUiTabs({
  value: (s) => s.tab,                                    // follows s.tab
  onValueChange: (next) => { app.tab = next; },
  items: [
    { key: 'list', label: 'List', children: (s) => s.rows.map((r) => li(r)) },
    { key: 'about', label: 'About', children: 'Static text' },
  ],
}),
```

- A function works for the children, for every prop except the `on…` handlers (a handler is a
  function already, and is called when its event happens), and for the `children` of each entry
  of `items` (tabs, accordion).
- **A value that reads the state goes stale.** `createDialog({ title: 'Edit ' + state.name })`
  shows the name of the moment the dialog was made, for good; nothing warns, because a constant
  title is written the same way. Whatever reads the state is given as a function.
- **Exception: `open` of `createMenu` and `createPopover` takes `true`/`false` only** (§10.3,
  FACT). A function there is a type error and, in the development build, a `console.warn`.
- **This is a rule of parts.** A function given to an attribute or a DOM property of a plain
  element, a tag function or a stateless `ui…` function is not called (§2.1).

### Rule 4: when the user changes a value, the part writes its prop and calls `onXChange(next, detail)`

A click on a tab, `Escape` in a dialog, a drag of a splitter: the part stores the new value in
its prop, asks for a render, and calls the handler named after the prop — `onOpenChange`,
`onValueChange`, `onSizeChange`, `onOpenFoldersChange`. `next` is always the complete next value.
Without a handler the part simply works; the handler is for copying the value into your state
or reacting to it. When the app gives the value, the part only calls the handler:

| | The part holds the value | The value is given in `render`, or is a function |
|---|---|---|
| the user changes it | stored, `onXChange` | not stored, `onXChange` only |
| your code assigns it (`s.tabs.value = 'b'`) | stored, `onXChange` | stored, `onXChange`. A place that is given the value in `render` still draws the given one |
| your code reads it (`s.tabs.value`) | the value held | the value held (a function is called) |
| the next draw does not give it | – | the value held is drawn again |

An `onXChange` given in `render` belongs to its place as well: the handler of the place the user
acted at is called. An assignment has no place; it calls the one given last in the latest render,
or else the one the part holds.

- **The second argument is always an object, `detail`, and `detail.reason` says what changed
  the value**: `'api'` for your code, `'user'` for the user. Every `onXChange` of every part
  gets it, so one way of writing the handler fits all of them.

  | Changed by | `detail` |
  |---|---|
  | your code, outside `render` | `{ reason: 'api' }` |
  | the user: tabs, splitter, menu, popover | `{ reason: 'user' }` |
  | the user: accordion | `{ reason: 'user', key }` — `key` of the header that was pressed |
  | the user: tweak panel | `{ reason: 'user', path }` — path of the folder that was pressed |
  | the user: dialog | `{ reason }` — what was used: `'close-button'`, `'escape'`, `'overlay'` (`'trigger'` until `2.0.0-alpha.47`) |

  A dialog has several ways to be opened and closed and apps treat them differently (ignore the
  backdrop, confirm on `Escape`), so it names the way in place of `'user'`. A menu closes itself
  in many ways that an app does not tell apart, and reports `'user'` for all of them — also
  when it closes because another menu opened.
- **A change by your code calls the same handler**: `app.tabs.value = 'about'` calls
  `onValueChange('about', { reason: 'api' })`. This happens when the new value differs by `!==` from
  the one the part held, or from the one given in `render`, and is not a function (an array with the
  same content is a different value). A menu or popover does not open from `open: true` (it opens at a
  place, with `openAt()`, which reports `(true, { reason: 'user' })`).
- **A prop given as a function is not overwritten.** With `open: (s) => s.show` the part calls
  `onOpenChange(false, { reason: 'escape' })` and leaves the function in place: the dialog closes when the
  handler writes `s.show = false`, and stays open if it does not. This is how an app decides
  about a change itself (confirm before closing, limit a size). Assigning a value
  (`s.dlg.open = true`) replaces the function by that value.

### Saving the state

`JSON.stringify(app)` gives the data and leaves the parts out (a part is a function, and JSON
skips functions), which is what a saved state should contain. To load, assign the data keys
back (`app.doc = saved.doc`); the parts stay where they are. To save a part's props too, save a
snapshot (`JSON.stringify({ ...app.theme })`) and assign back the props you want restored
(`app.theme.palette = saved.palette`, or `Object.assign(app.theme, saved)`). A snapshot holds
values, so assigning it back replaces a prop given as a function by its value. `structuredClone(app)` throws
`DataCloneError` (§3) — copy with `JSON.parse(JSON.stringify(app.doc))`.

### FACT: TypeScript — a function prop in the state reads `s`, not `app`

`const app = createApp('#app', { tab: 'a', tabs: createUiTabs({ items, value: () => app.tab }) }, …)`
is an error (TS7022): the type of `app` is inferred from its own initializer, and the return
type of that function is part of it. The same holds for a `render` that reads `app` instead of
its argument. Use the `s` the function receives — `value: (s) => s.tab` (typed `any`; annotate
it to have it checked) — or declare the state type:
`const app: App<State> = createApp<State>(…)`.

Handlers are not affected, because nothing in the type depends on what a handler returns:
`onValueChange: (next) => { app.tab = next; }` and
`onclick: () => { app.dlg.open = false; }` compile as written. In JavaScript every form runs.

### The call convention of components

Every component is called as `f(props?, ...children)`, the convention of the tag functions (§1.1),
whether it keeps state or not (`2.0.0-alpha.42`). For a part this one form makes it, changes it
and draws it (rule 2 above):

```js
uiButton({ variant: 'primary' }, 'Save')
createDialog({ title: 'Confirm' }, 'Really?')
createMenu({ closeOnSelect: false }, uiButton('Rename'), uiButton('Delete'))
```

- **The main content is the children. A second place for content has a name and stays a prop**:
  `actions` of a dialog, `side` of a splitter, `content` of a
  tooltip, `label` and `action` of a progress bar. So do lists of data: `items` of tabs and
  accordion, `options` of a select. In an entry of `items`, `label` and `children` can be a function
  `(s) => …`, called when the component is drawn (`label` since `2.0.0-alpha.56`).
- Components without a main content (`uiInput`, `uiSelect`, tabs, accordion, …) take props only;
  passing a child to them is a type error.
- A function that needs some data first takes it in front, and follows the convention after that:
  `uiIcon(descriptor, props?)`, `bindInput(s, key, props?)`, `bindCheckbox(s, key, props?, ...children)`.
- Up to `2.0.0-alpha.41` the content was the `children` prop. In TypeScript that is now an error; at
  run time such a call still shows the same content (§1.1).

### The names of parts (`2.0.0-alpha.45`)

The same word means the same thing in every part. A test reads the names off the published types.

| Name | Meaning | Parts |
|---|---|---|
| `open` (`true` / `false`) | shown or hidden. A menu and a popover open at a place with `openAt()`; their `open = false` closes them | dialog, menu, popover, collapse box, splitter (its side panel) |
| `value` | what is selected, or the text | tabs (one key), accordion (the array of open keys), md editor (the text of the field) |
| `size` | a size in px | splitter |
| `openFolders` | the paths of the open folders | tweak panel |
| `onXChange(next, detail)` | the value `x` changed (rule 4) | `onOpenChange`, `onValueChange`, `onSizeChange`, `onOpenFoldersChange` |
| `placement` | the side something is placed on | tooltip, splitter |
| `variant` | the kind of look | tabs, the options of `toast.show()` (and `uiButton`, `uiText`) |
| `palette` / `style` | colors and shapes / CSS variables and properties written on the element | theme (and `applyTheme`) |
| `title` / `actions` / `side` / `content` | heading / buttons at the bottom / content of the side panel / content of the hint | dialog / dialog / splitter / tooltip |
| `items: { key, label, children }[]` | a list of entries | tabs, accordion |
| children | the main content | dialog, menu, popover, collapse box, scroll pane, splitter (the main area), tooltip (the target) |
| names that exist in HTML | as in HTML (`disabled`, `class`, `onclick`, `aria-label`) | all |

- **The values a part holds are `open`, `value`, `size` and `openFolders`, and `palette` and
  `style` of a theme.** A value the part changes itself, on a user action, has its
  `onXChange`. `open` of a collapse box and the two values of a theme are changed only by your
  code, so they have none.
- **`open` always means one `true`/`false`.** Where several things can be open the value is an
  array under another name: `value` of an accordion, `openFolders` of a tweak panel.
- **There is no `defaultX`.** The first value is the `x` given to `create…()`.
- **A part inside a part is passed as it is**: `actions: [uiButton({ variant: 'primary' }, 'OK')]`.
- `createUiTooltip`, `createUiScrollPane` and `createToast` hold no value an app needs to read.

### FACT: the development build reports settings that would be ignored (`2.0.0-alpha.43`)

In TypeScript a wrong name or a wrong value is a compile error. In plain JavaScript nothing would
tell you. The development build logs one `console.warn` per part and name, whether the prop is
given when the part is made, assigned or drawn:

- a prop the part does not have, with the list of those it has;
- a value of the wrong shape (`value: 'a'` for an accordion instead of `['a']`); a function is
  accepted wherever rule 3 allows one;
- a child given to a part that takes none (tabs, accordion, tweak panel);
- a function as `open` of a menu or popover, and `open = true` on them (they open at a place:
  `openAt()`, `2.0.0-alpha.48`);
- an option `toast.show()` does not have (`2.0.0-alpha.45`);
- `render` calling a part that has no place on the page: `createDialog`, `createMenu`,
  `createPopover`, `createToast`, `createTheme` (§6, rule 2, `2.0.0-alpha.48`. It replaces the warning, from
  `2.0.0-alpha.45`, about a dialog, popup or dropdown that was open in a render that did not draw it);
- an option `createApp` does not have (§5, `2.0.0-alpha.45`);
- a `value` or `checked` passed to `bind…()`, which reads these from the state (until
  `2.0.0-alpha.48` also an event handler of the same name; it is now called, §10.3).

Components that pass extra props on to an element (§10.5), `createUiScrollPane` and `createUiMdEditor` cannot tell an
unknown name from an attribute and do not report it. A prop whose value is `undefined` is not reported.

### Stateless components are plain functions

Anything without internal state — `uiButton`, `uiInput`, layout (`uiCol`/`uiRow`/`uiGrid`/
`uiPanel`), `uiText`, `uiIcon`, markdown/code display, `bind*` — is just a
function that returns a `RicNode`. There is nothing to place in the state and no `Host`; call it
directly in your render tree. Its props are plain values, read from the state in `render`
(rule 3 is for parts).

---

## 7. Portals

Every `App` created without `options.portalTo` gets its own portal element: `createApp`
appends a `<div data-ricdom-role="portal">` as the last child of `target`, marked
`island: true` (so ricdom's own diffing never descends into it structurally — only the
portal's own dedicated patch cycle touches its contents) and given a fixed `key` so
key-based reconciliation always finds the same DOM node across renders even when the rest
of the tree's visible/invisible shape changes from render to render.

On every render, `createApp` collects `renderPortal()` from every part in the state (§6)
and diffs that combined list against the portal's previous content — this is
a pull, not a push: nothing can "queue up and never drain," because the content is always
"whatever every part's `renderPortal()` returns right now."

### `portalTo`

```js
createApp('#app', state, render, { portalTo: document.getElementById('my-portal') });
```

Passing `portalTo` draws the portal content (dialogs, toasts) into that element instead of an
auto-generated one — useful for anchoring it to a specific place in the DOM regardless of where
`target` itself lives. When `portalTo` is set, no portal element is added to `target`'s child
list. `portalTo` takes an element, not a selector string (§5).

### FACT: with `portalTo`, the app draws into a container of its own inside that element (`2.0.0-alpha.45`)

The app appends one `<div style="display:contents">` to the `portalTo` element and draws its
portal content there. It never touches the element's other children.

- **The element may contain other things** — your own markup, before or after the app is
  created. They stay as they are.
- **Several apps may share one element.** Each app has its own container, in the order the apps
  were created.
- **`unmount()` removes only that app's container** (§5). The element and what else is in it
  stay.
- **The container makes no box** (`display: contents`), and everything the parts draw into it is
  `position: fixed`, so the layout is the same as if the content were direct children of your
  element. A CSS child selector (`#my-portal > .ric-dialog`) does not match, though: the
  content is one level deeper.
- **`host.portal`, which the parts receive, is still the `portalTo` element itself**, not the
  container. A dialog makes the *siblings of that element* `inert` while it is open (§10.3) —
  so the other content of the element, and the dialogs and toasts other apps draw into it, stay
  usable, and what should be blocked must be outside the element.
- `ref`s inside the container are collected into `app.refs` like those of the auto portal (§5).
  Only the container is searched: refs that other apps draw into the same element are not
  collected (`2.0.0-alpha.46`; before, the whole element was searched).
- **The app's theme (`createTheme`, §8) is applied to the container too**, so what the app draws
  there has the app's theme. The element itself is not themed (`2.0.0-alpha.46`). Together with
  the target, the container is `Host.roots` (§6).

### FACT: the auto portal is lifted into the top layer, so floating surfaces ignore the app's ancestors (`2.0.0-alpha.26`)

Dialogs, menus, popovers, toasts and tooltips each place themselves with
`position: fixed`. CSS resolves a fixed element against the viewport **unless** an ancestor
has `transform`, `filter`, `backdrop-filter`, `contain`, `perspective` or a matching
`will-change` — then that ancestor becomes the containing block. ricdom-ui therefore lifts
the app's own portal element into the browser's **top layer** with the Popover API: when a
floating component is registered with the app (put in the state), the portal gets
`popover="manual"` and `showPopover()`, and each render of such a component checks it again.

- **What this guarantees**: wherever you mount the app (a frosted-glass header, a
  `transform`ed card, a `glass`-themed panel, a scroll container with `overflow: hidden`),
  a dialog is centred in the viewport with its overlay covering the whole viewport, a menu,
  popover or tooltip sits next to the element it opened from, and toasts are drawn above every element on the page,
  whatever its `z-index`.
- **What does not change**: the portal stays where it is in the DOM, so it still inherits the
  theme's CSS variables and `color` from the app; a dialog still makes the portal's siblings
  `inert`; focus order, `Escape`, outside-click dismissal and the order of the floating components
  among themselves (next FACT) do not depend on the top layer. The Popover API's own behaviors
  (light dismiss, `Escape`) do not apply to `popover="manual"`.
- **Why not native `<dialog>.showModal()`**: a modal `<dialog>` makes everything outside
  itself `inert`, including a popover or menu opened from inside the dialog (those render
  into the same portal, outside the dialog element) — they would show but not take clicks.
- **The portal is a 0×0 box** (`ricdom-ui.css` resets the popover user-agent styles with a
  zero-specificity `:where()` rule): it never intercepts pointer events, and its children,
  which are all `position: fixed`, are not clipped (`overflow: visible`). The existing
  `[data-ricdom-role="portal"]:empty { display: none }` still hides it while empty.
- **Only the auto portal is lifted.** An element you pass as `portalTo` is left alone: you
  chose where it lives, and a `popover` attribute would apply the user-agent popover styles
  to your element. ricdom recognizes its own portal by `data-ricdom-role="portal"`, an attribute that is
  reserved for it (§11): an element of yours that carries it is lifted and styled like the auto portal.
- **Several apps on one page**: each app's portal enters the top layer when its first floating
  component is registered. When floating components of different apps are open together, the portal
  of the front one is raised, so the order is the one of the next FACT across apps too
  (`2.0.0-alpha.56`). The toasts of the other apps are then behind it. Elements given as `portalTo`
  are not raised: between them the page's own stacking decides.
- **No Popover API** (jsdom, browsers before 2024): nothing is lifted and the behavior is the
  one described in the containing-block FACT under §10.3.
- **Before `2.0.0-alpha.26`** (and in v1), the portal was an ordinary element inside `target`.
  Mounting an app inside an element with one of the properties above pushed its dialogs off
  screen (reported against the docs site: a dialog opened from a `backdrop-filter` nav bar
  resolved `top: 50%` against the 52px bar), and toasts lost to any page element with a
  higher `z-index`.

### FACT: the floating component opened last is in front and gets the keys (`2.0.0-alpha.56`)

One rule for `createDialog`, `createMenu` and `createPopover`, whatever their kind, their place in
the state, and the app they belong to:

- **Order**: they stack in the order they were opened. Two opened by the same render stack in the
  order of the state. One that is closed and opened again comes to the front.
- **Keys**: only the front one receives them, so one `Escape` closes one component. Keys pressed
  while an input method is composing (`isComposing`) belong to the input method: `Escape` cancels
  the composition and closes nothing.
- **`Tab`** cycles inside the front dialog together with a menu or popover opened above it.
  The page behind stays `inert` until the last dialog closes.
- **Focus**: each one returns the focus to where it was when it opened. If a component closes before
  something that was opened from inside it, the latter returns the focus to where the closed one
  would have.
- **A tooltip** is above everything that is open when it appears; what opens later covers it.
  **Toasts** are in front of all of these within their app.
- The order is a `z-index` in the element's `style`, so a class rule needs `!important` to change it.
- Up to `2.0.0-alpha.55` the order was fixed by kind (dialog over menu, popover and tooltip) and every
  open component received every key: a menu opened from a dialog was hidden behind it, and one
  `Escape` closed both.

### One portal per app

Multiple independent `createApp()` calls each get their own portal — the auto portal inside
their `target`, or their own container inside the `portalTo` element (which several apps may
share, FACT above). There is no global/shared portal registry, and one app never draws into,
or removes, the portal content of another.

### FACT: Electron — floating surfaces stay clickable over a draggable title bar (`2.0.0-alpha.28`)

In a frameless Electron window, the title bar's `-webkit-app-region: drag` area belongs to the
OS: a click there is taken as a window drag before the page sees it, even when a dialog, menu, popover,
toast or tooltip is drawn on top of it. `ricdom-ui.css` therefore gives **every element inside
the auto portal** `-webkit-app-region: no-drag` (a zero-specificity `:where()` rule, so your CSS
can override it). Floating surfaces over the title bar take clicks with no app CSS at all. The
property means nothing outside Electron (and PWA window-controls-overlay windows).

- **Changed in `2.0.0-alpha.28`.** Earlier versions of this FACT told you to add
  `[data-ricdom-role="portal"] { -webkit-app-region: no-drag; }` and claimed the property was
  "inherited independently of the box model". Both were wrong: `-webkit-app-region` is **not
  inherited** (the popup body and its items computed `none` under a `no-drag` portal), and since
  `2.0.0-alpha.26` the portal is a 0×0 box, so `no-drag` on the portal itself removed nothing
  from the drag area. Measured by App-B in Electron 32 on Windows 11 with OS-level clicks
  (`SendInput`): with the portal-only rule, a popup item over the title bar received no
  `pointerdown`; with `no-drag` on the portal's descendants, it worked. If you added the old
  one-line rule, it is harmless and can be removed.
- **Test with OS clicks, not CDP.** `Input.dispatchMouseEvent` (Playwright/CDP) injects events
  straight into the renderer and bypasses the OS hit test that implements drag regions, so a
  CDP-driven test passes with or without `no-drag`.
- A menu that flips upward over the title bar also covers the window's minimize / maximize /
  close buttons while it is open; they work again once it closes.

### FACT: Electron — hidden windows throttle both `requestAnimationFrame` and the `setTimeout` backstop (2.0.0-alpha.9)

When an Electron `BrowserWindow` is hidden (minimized, on an inactive workspace, or an
off-screen/background window used for pre-rendering), `document.visibilityState` becomes
`'hidden'` and Chromium stops firing `requestAnimationFrame` entirely — the same throttling
a background browser tab gets. This is not unique to ricdom: the core scheduler's
rAF-and-200ms-`setTimeout`-backstop double-up (§4) exists precisely because rAF can stop,
and `createUiScrollPane`'s follow-scroll (2.0.0-alpha.9, §10) has the same
rAF-or-200ms shape for the same reason. But in a hidden window, Chromium *also* clamps
`setTimeout`/`setInterval` to fire no more than about once per second — so the backstop
itself is throttled, not just rAF. The practical consequence: rendering (and with it a
dialog, menu or popover opening or closing, which happens in the render that changes the
state), a toast's auto-dismiss timer and `createUiScrollPane` catching up to newly-added
content can lag up to roughly 1 second behind in a hidden Electron window, instead of the
usual ~16ms (rAF) or 200ms (backstop) upper bound. This is confirmed unchanged from v1 (a
pilot app ran the same scenario against v1 and v2 side by side and saw the same ~1s lag in
both) — it is a Chromium/Electron platform behavior, not a ricdom regression.

From `2.0.0-alpha.53` the parts do not wait for the end of an animation and have no safety
timer of their own (§10.3); only the core scheduler's backstop remains. A toast is the one
part that waits: a closed toast is taken out of the page when the element's own animations
finish. A hidden window does not run animations, so a toast that closes there is taken out
when the window is shown again. Up to `2.0.0-alpha.52` the dialog, menu, popover and toast
waited for `animationend` with a 700ms `setTimeout` backstop (`ANIMATION_FALLBACK_MS`), which
was clamped the same way.

If your E2E tests drive a window that starts hidden, is backgrounded during the test, or
runs against `nativeWindowOpen`/multiple `BrowserWindow`s where only one has focus, set
`webPreferences: { backgroundThrottling: false }` on that `BrowserWindow` — this disables
the throttling described above (both rAF and the `setTimeout` clamp) so timing in tests
matches what a focused, visible window would do.

### FACT: the portal element always exists, and can add to flex/grid gaps while empty (2.0.0-alpha.6)

The auto-generated portal element (`[data-ricdom-role="portal"]`) is appended to `target`
unconditionally, whether or not your app's state ever holds a part with `renderPortal()`. For
an app that never uses a portal-backed component (dialog/menu/toast/tooltip/popover),
this div sits there empty for the app's entire lifetime. If `target` happens to be a flex
or grid container with a `gap`, an empty block-level child still counts as a layout
participant — it contributes one extra `gap` to the total, even though it renders nothing
visible.

If you load `ricdom-ui.css` (directly or via `injectStyles`), this is already handled: the
stylesheet includes `[data-ricdom-role="portal"]:empty { display: none; }`, so the portal
element is removed from flow entirely while empty and rejoins normally the moment a part
renders something into it. If you use ricdom's core only (no `ricdom-ui.css`), add the same
one-line rule to your own CSS, or sidestep the auto-generated portal altogether with
`portalTo`.

---

## 8. Themes

```ts
interface ThemeProps {
  palette?: 'light' | 'dark' | 'teal' | 'cyber' | 'aqua' | 'glass' | 'glass-dark' | 'auto';   // default 'light'
  style?: Record<string, string | number>;   // written on the element, like an element's `style`
}
createTheme(props?: ThemeProps): ThemeInstance;      // a part: the theme of an app (§6)
applyTheme(el: Element, opts?: ThemeProps): void;    // the same, on one element, once
palettes: readonly ThemeName[];                      // the names that `palette` takes (`2.0.0-alpha.50`)
```

`palettes` is `['light', 'dark', 'teal', 'cyber', 'aqua', 'glass', 'glass-dark', 'auto']`, in this
order. The list and the names in the warning for an unknown `palette` come from one list in the
source, so they cannot differ. The array is frozen (`2.0.0-alpha.57`): to offer other names, make
another one (`palettes.filter(…)`).

A theme is a part (`2.0.0-alpha.46`). Placed in the state, it themes the app:

```js
const app = createApp('#app', { theme: createTheme({ palette: 'light' }) }, (s) => [
  bindSelect(s.theme, 'palette', { options: palettes }),
  uiButton({ onclick: () => { s.theme.palette = s.theme.palette === 'light' ? 'dark' : 'light'; } }, 'Switch'),
]);
```

A theme writes two things on an element (`2.0.0-alpha.55`): the attribute
`data-ricdom-theme="<palette>"`, and the keys of `style` as inline style (CSS variables and
ordinary properties, camelCase or kebab-case). The values of each palette are rules in
`ricdom-ui.css` that the attribute selects (`:where([data-ricdom-theme="teal"]) { … }`), and the
defaults of every variable are in one rule, `:where(:root)`. There is no `:root` write and no
global singleton theme: different elements on the same page — different apps, or nested
containers — each carry their own theme, and CSS custom-property inheritance carries the values
down to descendants normally. Up to `2.0.0-alpha.54` a theme wrote about 30 variables from tables
in JavaScript as inline style.

### FACT: `createTheme` themes the app's target, and the dialogs and menus of the app (`2.0.0-alpha.46`)

- **Where**: the app's target element, and, with `portalTo`, the container the app draws into
  inside that element (§7) — `Host.roots`. The auto portal is inside the target, so dialogs,
  menus, toasts and tooltips get the theme too: they are lifted into the top layer (§7), and CSS
  variables follow the DOM tree, not the layer. The `portalTo` element itself is not themed (other
  apps may draw into it). **`document.body` is never touched**, so two apps on one page keep
  their own themes.
- **The page around the target is not painted.** To paint the whole page, let the target fill
  it (`#app { min-height: 100vh }`), or call `applyTheme(document.body, …)` yourself.
- **It works without being drawn**, like `createToast`: placing it themes the app at once (before
  the first paint, since `createApp` draws before it returns), and every render applies it again,
  so a prop given as a function (`palette: (s) => s.dark ? 'dark' : 'light'`,
  `style: (s) => ({ fontSize: s.size })`) follows the state. An unchanged theme writes nothing
  (FACT below).
- **A prop that is not given is not there** (§6, like any setting): after `createTheme()`,
  `s.theme.palette` is `undefined` and the theme draws with `'light'`. Give the props you want to
  read or bind (`createTheme({ palette: 'light' })`).
- **One theme per app.** A second `createTheme` in the same app logs `console.error` once and
  does not apply. To change the theme, change its props.
- **Removing it restores the target.** On `app.unmount()`, `delete app.theme` and when another
  theme is assigned to the key, the elements go back to what they were before the theme was
  applied: each inline property the theme wrote gets back the value (and `!important`) it had
  before the theme first wrote it, or is removed if there was none, and the `data-ricdom-theme`
  attribute comes back as it was. Inline properties the theme never wrote are not touched.

`applyTheme(el, props)` applies the same thing to one element, once. Use it for an element that
no app owns (a page shell, a nav bar). It is not a part: nothing calls it again and nothing
removes it.

### The variables (`2.0.0-alpha.55`)

| Variable | Default | Read by |
|---|---|---|
| `--ric-color-fg` | `light-dark(#111827, #e5e7eb)` | the text of the themed element, dialogs, menus, toasts |
| `--ric-color-bg` | `light-dark(#f9fafb, #111318)` | the background of the themed element, and of dialogs, menus, popovers, toasts, the opened list of a select |
| `--ric-color-accent` | `light-dark(#2563eb, #60a5fa)` | primary button, selected tab, focus ring, progress fill, checkbox and radio (`accent-color`), links |
| `--ric-color-success` / `-warning` / `-danger` | `#22c55e` / `#f59e0b` / `#ef4444` | the edge of a toast of that variant (and `**strong**` in the md editor, `-warning`) |
| `--ric-space` | `.5em` | the padding of controls; twice it between the items of rows, columns, grids and panels. Inside `createUiTweakPanel` half of it is used (`2.0.0-alpha.57`; until then a fixed `.25em`, which a value on the theme did not change) |
| `--ric-radius` | `.5em` | corners |
| `--ric-duration` / `--ric-easing` | `.2s` / `ease` | every motion of the components (hover colors take half of it) |
| `--ric-shadow` | `0 .3em 1.2em rgb(0 0 0 / .18)` | dialogs, menus, popovers, toasts, the opened list of a select |
| `--ric-blur` | `none` | `backdrop-filter` of the floating surfaces, panels, the tweak panel, the accordion |
| `--ric-color-border` | `color-mix(in srgb, currentColor 16%, transparent)` | lines and frames |
| `--ric-color-fg-muted` | `color-mix(in srgb, currentColor 64%, transparent)` | secondary text, placeholders. Made from the text color of the element that uses it, so muted text inside muted text is fainter still (64% of 64%): give the inner one `color: inherit` |
| `--ric-color-control` | `light-dark(#fff, color-mix(in srgb, currentColor 7%, transparent))` | the background of fields, default buttons, panels, the tweak panel, the accordion |
| `--ric-color-accent-fg` | not set | the text on the accent color, when set (FACT below) |

- The last four defaults are made from `currentColor`, which a custom property keeps unresolved:
  they follow the text color of the element that uses them, wherever it is changed.
- `light-dark()` picks by the `color-scheme` of the element that uses the value. Each palette sets
  `color-scheme` (`light`: light, teal, aqua, glass; `dark`: dark, cyber, glass-dark; `auto` and an
  element without a palette: `light dark`, which follows the operating system, live).
- `light` and `dark` set only `color-scheme`. `teal`, `cyber`, `aqua`, `glass` and `glass-dark` set
  some of these variables and paint a background image (a gradient) on the themed element.
- Up to `2.0.0-alpha.54` a theme wrote more variables, among them `--ric-gap`, `--ric-gap-md`,
  `--ric-pad-x`, `--ric-pad-y`, `--ric-control-h`, `--ric-font-size`, `--ric-panel-bg`,
  `--ric-popup-bg`, `--ric-popup-blur`, `--ric-panel-shadow`, `--ric-surface-blur`,
  `--ric-tooltip-bg`, `--ric-tooltip-fg`, `--ric-code-bg`, `--ric-code-fg`, `--ric-scrollbar-thumb`,
  `--ric-scrollbar-thumb-hover`, `--ric-progress-bar`, `--ric-progress-track`, `--ric-theme` and
  eight `--ric-md-*`. They are gone and nothing reads them.

### FACT: sizes come from the text (`2.0.0-alpha.55`)

No control has a fixed height. A one-line control is `line-height` (`round(1.5em, 1px)`) plus
`--ric-space` above and below plus a 1px border; its padding on the sides is `--ric-space` plus
half of the line's extra height, so an icon-only button is square. Buttons, inputs of every type,
selects, checkboxes and radios (with their label), ranges, color inputs, tabs and accordion
headers of one row are equally high (`tests/browser/uiControlHeights.test.ts`, 16 kinds). With the
browser's 16px, a one-line control is 42px high.

A theme has no font size: the components take the font size of the page. Smaller controls are
written with CSS: `style: { fontSize: '.85em', '--ric-space': '.25em' }` on a theme, a `uiRow`, a
panel or any element (a row at 16px: 29px controls). Up to `2.0.0-alpha.54` a theme set 12 / 14 /
16px (`fontSize`, 14px by default) and 36 / 28 / 22px control heights (`density`), and `uiButton` had
`size`. `style: { fontSize: '0.875rem' }` on the theme gives the default size of alpha.54 (14px
text, 37px controls) when the page has the browser's 16px.

### FACT: the text on the accent color is black or white (`2.0.0-alpha.55`)

The text of a primary button, of the selected pill tab, of the selected option of a select and
of the splitter's collapse button under the pointer is chosen where it is drawn from the accent
color's luminance: white when the luminance is below 0.179, black otherwise (the point where both
give the same contrast ratio). For 122 accent colors (oklch lightness .3–.9 × 12 hues, and 14 named
colors), measured in Chromium and WebKit, the choice is always the one with the higher ratio, and the
lowest ratio is 4.62:1 (`#767676`). With white text, as up to `2.0.0-alpha.54`, 70 of them were below
4.5:1. The formula is written
in each rule, not in a variable, so an accent color set by a CSS rule on an inner element gets
its own text color there.

`--ric-color-accent-fg` is optional. When it is set — in a theme's `style`, or by a CSS rule on
any element — it is inherited and used instead of the automatic color. It is not set by any
palette. App CSS that paints its own text on the accent color can use the same rule the components
use (the migration table below); when every supported browser has the standard `contrast-color()`
(Chrome 147, Firefox 146, Safari 26 — public data, not run here), that one function gives the same choice.

A browser without relative colors (`color(from …)`: Firefox before 128, Safari before 18) uses
white, or `--ric-color-accent-fg` when set.

### FACT: text in the accent color is made readable (`2.0.0-alpha.55`)

The text of a `link` button, of the selected underline tab, of links in `uiMdPre`, and of links
and headings in the md editor uses the accent color, darkened (light color scheme) or lightened
(dark color scheme) only as much as needed: in the light scheme its luminance is at most 0.15
(5.25:1 on white), in the dark scheme at least 0.25 (5.3:1 on `#111318`). The hue stays. The
default accents (`#2563eb`, `#60a5fa`) are already readable and stay the same within 2 of 255 per
channel. For the 122 accent colors above, on the page background of `light`, `dark`, `teal`, `cyber`,
`glass` and `glass-dark`, every link text is at least 4.5:1 (lowest 4.51:1); with the accent color as
it is, as up to `2.0.0-alpha.54`, 59 to 76 of them were below. Inside `aqua`, whose background is
translucent over a gradient, the luminance is at most 0.115: over the darkest color of the gradient
(`#7ab8e8`) the lowest is 4.69:1 (3.89:1 with 0.15). Browsers without relative colors use the accent
color as it is.

The text of tabs that are not selected is `--ric-color-fg-muted` mixed 7:3 with the text color, and
is at least 4.5:1 on the darkest background of every palette. `--ric-color-fg-muted` itself
(secondary text, placeholders, quotes) is about 4.1:1 on the darkest part of `aqua`'s gradient.

### FACT: a theme owns only the inline properties it wrote (`2.0.0-alpha.21`, changed in `2.0.0-alpha.55`)

Applying a theme to the same element again removes the inline properties it wrote the last time
that are not in the new `style`, and writes the new ones. Inline properties it did not write
(`el.style.width`, `--app-accent`, any `--ric-*` you set yourself) are not touched.

**`!important` (`2.0.0-alpha.54`).** A theme also replaces a property in its `style` that the
element has with `!important`: it removes that property and writes the theme's value (without
`!important`). Up to alpha.53, WebKit (Safari) kept the `!important` value while the theme was
applied: WebKit does not change a custom property that has `!important` when
`style.setProperty(key, value)` is called without a priority, while Chromium and Firefox replace
it. ricdom's own `style` writes in a render (`style: { '--x': s.v }`) still use `setProperty`
without a priority: they do not remove an `!important` that other code set on the same property
of the same element. In WebKit that value stays; in Chromium and Firefox the render's value
replaces it. ricdom itself never writes `!important`.

### `color-scheme` and native controls

Because each palette sets the `color-scheme` CSS property, native browser chrome inside the
themed subtree — scrollbars, `<select>` dropdowns, checkboxes, date pickers — follows light/dark,
without any ricdom-specific styling of those controls.

### FACT: `glass`/`glass-dark` (frosted glass, `2.0.0-alpha.18`)

`glass` and `glass-dark` set `--ric-blur` (`blur(24px) saturate(…)`), translucent
`--ric-color-bg` and `--ric-color-control`, and a soft shadow with an inset highlight. Dialogs,
menus, popovers, toasts, panels, the tweak panel and the accordion get the blur
(`backdrop-filter: var(--ric-blur)`). Controls (`uiInput` …) stay translucent without the blur,
because the cost of `backdrop-filter` grows with the number of elements using it. Tooltips are an
opaque surface in the text color and are not blurred (`2.0.0-alpha.55`).

**`prefers-reduced-transparency`** is a media query in `ricdom-ui.css` (`2.0.0-alpha.55`): when the
setting is on, `glass`/`glass-dark` drop the blur and use opaque `--ric-color-bg` (since
`2.0.0-alpha.56`), `--ric-color-control` and `--ric-color-border`, and the page follows a change of the setting at once. Up to `2.0.0-alpha.54`
the setting was read once, when the theme was applied.

**Contrast (`2.0.0-alpha.22`).** On the worst wallpaper — white behind `glass-dark`, black behind
`glass` — the text of panels and fields keeps 4.5:1 (`--ric-color-control` is
`rgb(15 23 42 / .72)` in `glass-dark` and `rgb(255 255 255 / .55)` in `glass`;
`tests/browser/uiGlassTheme.test.ts`).

### FACT: a transparent page (Electron transparent windows)

`style: { background: 'transparent' }` makes only the themed element transparent: the paint rule
has zero specificity (below), so the inline `background` wins, and the palette stays as it is.
Dialogs, menus, popovers and toasts keep `--ric-color-bg`, and panels, the tweak panel and fields
keep `--ric-color-control`, so they stay visible over the desktop (App-D, #16, `2.0.0-alpha.20`).
Setting `--ric-color-bg` to `transparent` makes the floating surfaces transparent too
(`2.0.0-alpha.55`; up to alpha.54 they had their own `--ric-popup-bg`).

### Removed in `2.0.0-alpha.46`: `createTheme(base, overrides)`, `createDensity`, `createFontSize`, `exportTheme`, `exportSettings`

`createTheme` is now the part above. The other four functions, and the old `createTheme` that
returned variables, are gone, together with the `theme` option of `applyTheme` (now `palette`).
The functions that returned variables broke the rule that a name starting with `create` makes a
part, and the functions that read variables off an element are not needed once the theme is in
the state: the user's choice is `{ ...s.theme }` (§6).

### Removed in `2.0.0-alpha.55`: `density`, `fontSize`, `vars`, and `size` of `uiButton`

There is no compatibility layer. A development build reports each (FACT below); the value is
not used.

| Up to `2.0.0-alpha.54` | Now |
|---|---|
| `createTheme({ palette: 'dark', vars: { '--ric-color-accent': '#be185d' } })` | `createTheme({ palette: 'dark', style: { '--ric-color-accent': '#be185d' } })` |
| `density: 'compact'` | `style: { '--ric-space': '.25em' }` |
| `fontSize: 'md'` (the default, 14px) | `style: { fontSize: '0.875rem' }`: 14px text and 37px controls when the page has the browser's 16px. `style: { fontSize: '14px' }` gives the same size without following the page |
| `fontSize: 'sm'` (12px) / `'lg'` (16px) | `style: { fontSize: '0.75rem' }` / nothing |
| `density: 'tight'` | `style: { '--ric-space': '1px' }` |
| `uiButton({ size: 'sm' }, …)` | `uiButton({ style: { fontSize: '.85em' } }, …)`, or the row: `uiRow({ style: { fontSize: '.85em', '--ric-space': '.25em' } }, …)` |
| `vars: { '--ric-color-bg': 'transparent' }` (Electron) | `style: { background: 'transparent' }` |
| `var(--ric-color-accent-fg)` in app CSS | the palettes no longer set it, so it has no value unless set (`color: var(--ric-color-accent-fg)` inherits the text color). `var(--ric-color-accent-fg, …)` with a fallback; the components compute `color(from var(--ric-color-accent) xyz-d65 clamp(0, (.179 - y) * 999, .9505) clamp(0, (.179 - y) * 999, 1) clamp(0, (.179 - y) * 999, 1.089))` (black or white) |

The variables that are gone, and what to read instead, are listed in `CHANGELOG.md`
(`2.0.0-alpha.55`, "Migration guide").

### FACT: an unchanged theme writes nothing (`2.0.0-alpha.46`)

A `createTheme` is applied again at every render, and `applyTheme` may be called as often as you
like. Applied with the same props as the last time, a theme changes nothing on the element: an
inline property is written only when its value differs, and `data-ricdom-theme` only when the
name changes (up to `2.0.0-alpha.45` the attribute was written at every call, which a
`MutationObserver` on the element saw).

`applyTheme` only ever touches the one element it's called on — there is no event fired when a
theme is applied, and no registry of themed elements. Elements outside an app that should show
the app's theme (a page shell, a second window) are themed with `applyTheme` from the same place
that changes the theme, or from `render` (with the same props it writes nothing).

### FACT: a theme warns on an invalid `palette` name (2.0.0-alpha.7) and an unknown option (2.0.0-alpha.46)

A `palette` that isn't one of the names in `palettes` logs one `console.warn` each time the theme
is applied, naming the invalid value and the valid names; the theme draws with `light`. Omitting
the option never warns. An option `applyTheme` does not have (`theme`, the name up to
`2.0.0-alpha.45`; `density`, `fontSize` and `vars`, up to `2.0.0-alpha.54`) is reported with the
names it has (`palette, style`); on a `createTheme`, a wrong prop name is reported like on any
part (§6). Since `2.0.0-alpha.57` every prop that takes one of a few fixed values is checked the same
way, once for each wrong value (the next FACT). `uiButton` with `size` logs once per page: `ricdom: uiButton has no prop "size" …`,
with what to write instead. Like the other `ricdom/ui` warnings (all but the two that print in
every build, §3), these are dev-build only. "Dev build" for `ricdom/ui` follows the same
per-distribution-format rule as the core (§3, "Which build prints the development warnings"):
`dist/ricdom-ui.iife.min.js` has `__RICDOM_DEV__` inlined to `false` and the warnings are removed
by dead-code elimination (2.0.0-alpha.10), `dist/ricdom-ui.iife.js` always warns, ESM/CJS defer
to the consumer's bundler's `process.env.NODE_ENV`, and a no-bundler ESM import falls back to dev
mode.

### FACT: a value that a prop does not have is reported (`2.0.0-alpha.57`)

Some props take one of a few fixed strings. TypeScript checks them; in JavaScript another value
(`uiButton({ variant: 'secondary' })`) used to draw the default look without a word. A development
build now says

`ricdom: "variant" of uiButton must be 'default', 'primary', 'ghost' or 'link', not "secondary".`

The props are `variant` (`uiButton`, `uiText`, `createUiTabs`, `toast.show`), `layout` (`uiPanel`),
`direction` (`createUiCollapseBox`), `follow` (`createUiScrollPane`), `placement` (`createUiSplitter`,
`createUiTooltip`), `highlight` (`createUiMdEditor`) and the `type` of a row in `keys` of
`createUiTweakPanel`; `palette` has the message above. `undefined` is "not given" and is not reported;
`null` is. The component draws as before: only the message is new. The same value is reported once
(for each component that you make; for `uiButton`, `uiText`, `uiPanel`, `createUiScrollPane` and
`toast.show`, once on the page).

### FACT: `ricdom-ui.css` is a base layer — load it before app CSS (documented 2.0.0-alpha.15)

Component rules in `ricdom-ui.css` (`.ric-input`, `.ric-textarea`, `.ric-button`,
`.ric-select`, …) are ordinary class selectors. They include properties an app commonly
overrides — `font: inherit`, `.ric-select { inline-size: 100% }`, button colors. There is no
`@layer`; the variable defaults, the theme paint, the palettes, the scrollbar rule, the press rule
(§10) and the two portal rules of §7 are zero-specificity (`:where()`), so **an app rule of equal
specificity wins only if it comes later in source order**. Load `ricdom-ui.css` before the app's
own stylesheet. `injectStyles()` appends its `<style>` to the end of `<head>` at call time, so
with that path call it before the app's stylesheets are parsed (or use `<link>`). Reported by
App-C (pilot #5): v1's `css_for(...)` injected only the requested component families, so apps
that never requested the input/textarea/button families had nothing to collide with; v2's single
sheet always carries those base rules.

### FACT: a theme paints `background`/`color` on the element (2.0.0-alpha.3)

`ricdom-ui.css` has a rule for the themed element itself (not its descendants):
`:where([data-ricdom-theme]) { color-scheme: light dark; background-color: var(--ric-color-bg);
color: var(--ric-color-fg); }`, and the palettes with a gradient add a `background-image`.
Without it, a theme would only ever set variables — the element stays visually transparent and
colorless, and only its descendants end up looking themed. This mirrors v1's `create_ui_page`.

- A themed element inside another themed element (a nested "island") paints its own background
  and color over its ancestor's — intentional, matching v1.
- **Zero specificity (2.0.0-alpha.8)**: any rule of yours, including a bare element selector
  (`body { background: … }`), wins without `!important` (App-I, one of pilots 5-7).
- **No font size (`2.0.0-alpha.55`)**: from 2.0.0-alpha.6 to alpha.54 the rule also painted
  `font-size` (14px by default). Now the themed element keeps the page's font size.
- **The attribute's value is the palette name** (`data-ricdom-theme="glass"`); `light` when none
  is given.

### `[data-ricdom-theme]` and page-wide scrollbar styling

`ricdom-ui.css` styles the *standard* scrollbar properties, scoped to
`:where([data-ricdom-theme])` and its descendants:

```css
:where([data-ricdom-theme]), :where([data-ricdom-theme]) * {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, currentColor 30%, transparent) transparent;
}
```

**This changes the visual appearance of scrollbars for any element inside whatever you
call `applyTheme` on** — including elements that are not `ricdom/ui` components — since the
selector is attribute-scoped, not class-scoped. Restyle `scrollbar-width`/`scrollbar-color`
(any selector at all, since specificity here is zero) to opt out for a subtree. Up to
`2.0.0-alpha.54` the thumb color was the variable `--ric-scrollbar-thumb`.

#### FACT: standard properties only, `::-webkit-scrollbar*` removed (`2.0.0-alpha.21`)

Before 2.0.0-alpha.21, the rule above also carried `::-webkit-scrollbar*` pseudo-element rules.
In Chromium 121+ (Electron 28+) and current Firefox that block was dead code: when an element
has `scrollbar-width` or `scrollbar-color` set to anything other than `auto`, Chromium ignores
`::-webkit-scrollbar*` rules on that element (reported by App-B, pilot #6, with device-pixel
measurements). Chromium <121, Electron <28 and Safari <18.2 fall back to their native scrollbar.
There is no standard-CSS scrollbar-thumb hover color. `createUiScrollPane`'s `.ric-scroll-pane`
follows the same rule. No `::-webkit-scrollbar*` rule remains anywhere in `ricdom-ui.css`.

---

## 9. CSS distribution

`ricdom/ui`'s styles ship as **one stylesheet** covering every component — there is no
per-component or per-instance CSS collection. This is a deliberate simplification over
v1, where forgetting to route a mount through the right composition point could produce
correctly-structured, silently-unstyled DOM that still passed DOM-shape tests. In v2, the
CSS either is loaded (everything is styled) or is not (nothing is, obviously) — there is
no partially-styled state to fall into by accident.

Load it either way (from the CDN as shown, or the same file from your own copy of `dist/`;
ricdom is in alpha, so the URL carries the full version):

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.58/dist/ricdom-ui.css">
```

or, for a build-free `<script>`-only page that never adds a `<link>`:

```js
ricdomUI.injectStyles(); // idempotent — inserts a <style data-ricdom-role="styles"> once per Document
```

`injectStyles(doc?)` defaults to `document`, checks for its own marker attribute before
inserting anything (so calling it repeatedly, or once per component library user, is
harmless), and returns immediately if a matching `<style>` is already present. If neither
`<link>` nor `injectStyles()` has run by the time a part is first registered (placed in an
app's state, §6), `ricdom/ui` logs one `console.warn` (not per-component, once total) pointing at both fixes
— unstyled output is possible, it is just never silent about it.

Selectors are simple single-class rules (`.ric-button`, `.ric-dialog__header`, …) — no ID
selectors, no compounded specificity beyond what a given component
strictly needs (e.g. `.ric-tabs__tab--active`). Two rules use `!important`:
`.ric-select > button { all: unset !important; display: contents !important }` (§10.1, the
`uiSelect` FACT) and, under `prefers-reduced-motion: reduce`, `* { --ric-duration: 0s !important }`
(§10.3, reduced motion). Up to `2.0.0-alpha.54` the items of a menu had
`display: flex !important`. Overriding any other rule from your own
stylesheet loaded after `ricdom-ui.css` (or after the `<style>` that `injectStyles()` inserts)
needs no more specificity than the rule itself.

The colors under the pointer and while pressed have the strength of one class too (`2.0.0-alpha.58`;
until then they needed up to four classes). So a `background` that you give to a control with one class
stays while the pointer is on it and while it is pressed, and the control then shows no color change of
its own; it still moves down by 1px while pressed. For a color change, write it: `.danger:hover { … }`
and `.danger:active { … }`, in this order.

### FACT: the browsers that `ricdom-ui.css` needs (`2.0.0-alpha.55`)

Chrome and Edge 123, Firefox 120, Safari 17.5 or later. The limit is `light-dark()` (the light and
dark values of the colors); the CSS also uses `color-mix()` and the `lh` unit, which these versions
have. Some features have a fallback in the versions that lack them:

- **Relative colors** (`color(from …)`; not in Firefox 120–127 and Safari 17.5–17.x): the text on
  the accent color is white (or `--ric-color-accent-fg`), a tooltip's text is `--ric-color-bg`, and
  text in the accent color is the accent color as it is (an `@supports not` block). These
  fallbacks have not been run in those versions.
- `round()` (Chrome 125): without it the line height is `1.5` and is not rounded to a whole pixel.
- `appearance: base-select`: without it the opened list of a select is the system's (§10.1).
- `@starting-style` (Firefox 129) and transitions of `display` (§10.3), `Element.moveBefore` (§2.2), `field-sizing` (§10.1),
  `scrollbar-color` (§8) and `backdrop-filter`: without them the motion, the blur or the look is
  missing, and nothing else changes.

The tests run in Chromium 140, Firefox 141 and WebKit 26 (CI). The core (`ricdom`) uses ES2020 and
no CSS.

---

## 10. Components

Every component below is exported from `ricdom/ui`. "Stateless" means a plain function you
call directly; "stateful" means a part: made with `create…()` and placed on the first level of
the app's state (§6). How they are called is in §6 — the four rules for parts, and
"The call convention of components". Every component accepts
the props type of the same name shown here (e.g. `uiButton`'s props are `UiButtonProps`) —
consult the type for the exhaustive, exact field list; this table summarizes intent and
the accessibility contract, which is FACT that is easy to miss by reading types alone.

### 10.1 Stateless — control

| Component | Notes |
|---|---|
| `uiButton(props?, ...children)` | `variant`: `'default' \| 'primary' \| 'ghost' \| 'link'` (`'link'` restored from v1 in 2.0.0-alpha.8, pilots 5-7/App-B — no background, no border and no padding above and below, for a text-like button, e.g. breadcrumbs/inline links; its text is the accent color made readable, §8). A button is as large as its text (§8): for a smaller one write `style: { fontSize: '.85em' }`. `size` (`'sm' \| 'md' \| 'lg'`) was removed in `2.0.0-alpha.55`; a development build reports it once (§8). While pressed, its content sinks 1px and its box stays (§10.1 "pressed" FACT). Rest-spread contract (§10.5) |
| `uiInput(props)` | Text input, controlled. For a value that is only shown, write `readonly: true` as in HTML: the text keeps its full contrast and can be selected and copied. `disabled: true` draws the control at 45% opacity (all disabled controls, `2.0.0-alpha.55`) and takes it out of the `Tab` order. `value` is always emitted (even `''`) so it participates in `FORCE_REAPPLY`/the editing guard |
| `uiTextarea(props)` | `autoResize?: { minRows?, maxRows? }` grows/shrinks height to content, clamped, with overflow scrolling past `maxRows`. The height follows the value however it changes — typing, an assignment from state, a long initial `value` (`2.0.0-alpha.36`; FACT below). **IME note**: a controlled textarea can have its value overwritten mid-composition before IME confirmation — consider driving updates from `onchange` instead of `oninput` for CJK-heavy input |
| `uiCheckbox(props?, ...children)` | Renders `<label><input type=checkbox>…</label>`; `checked`/`onchange` are isolated to the inner `<input>` (rest props too, §10.5) |
| `uiRadiobutton(props)` | `options: (string \| { value, label, disabled, ...attrs })[]` (`label` defaults to `value`). The outer `<div>` has `role="radiogroup"`, so an `aria-label` or `aria-labelledby` you pass names the group (`2.0.0-alpha.57`). Where the attributes and handlers go, also those of one option: §10.5. The browser treats radios with the same `name` as one group, so give every independent group its own `name`; when two groups share one, only one of them shows its selection, and a development build reports it (`2.0.0-alpha.56`). `bindRadiobutton` without a `name` makes one that is unique to the object and the key (`kind-1`; `kind` before `2.0.0-alpha.56`): pass `name` when a form or a test uses it |
| `uiSelect(props)` | Native `<select>`; `options: (string \| { value, label, disabled, ...attrs })[]` (`label` defaults to `value`; the other props are attributes of that `<option>`, `2.0.0-alpha.57`), optional non-selectable `placeholder` option. A long selected label is cut with "…" on one line (FACT below) |
| `uiRange(props)` | Slider + live value display; a vertical mouse wheel over the control steps the value by `step`, except while it is disabled (also by a `<fieldset disabled>`), when the page scrolls as usual (`2.0.0-alpha.56`). `oninput` receives the native event for a drag or key press, but **for a wheel step it receives a minimal object `{ target }`** (there is no native `input` event to forward) — read `ev.target` only; it is the real `<input>` |
| `uiColor(props)` | Accepts and emits either `#rrggbb` hex or `rgba(r,g,b,a)`, auto-detected from `value`; rgba mode adds an alpha slider. In rgba mode `oninput` and `onchange` of either field receive a minimal object `{ target: { name, value } }` with the combined `rgba(...)` string (two native inputs make one value) — read `ev.target.value` only. With a `name`, a form submits one value, the same string as `value` (`2.0.0-alpha.57`; until then `onchange` got the raw value of the field that changed) |
| `uiSeparator(props)` | `<hr>` |
| `uiProgress(props?, ...children)` | Progress bar: `value` 0–1 (omit for indeterminate), `label`, children (detail line), `action`. FACT below (`2.0.0-alpha.33`) |
| `uiText(props?, ...children)` | `variant`: `'default' \| 'muted' \| 'title' (h2) \| 'label' (<label>)` |
| `uiIcon(descriptor, props?)` | See §12 |
| `uiMdPre(props?, ...children)` | See §10.4 |
| `uiCodePre(props?, ...children)` | See §10.4 |

`bindInput`/`bindTextarea`/`bindCheckbox`/`bindSelect`/`bindRange`/`bindRadiobutton`/`bindColor`
are two-way-binding sugar: `bindInput(s, 'name', props)` is exactly
`uiInput({ ...props, value: s.name, oninput: (ev) => { s.name = ev.target.value; props.oninput?.(ev); } })`
— `props` is applied *before* the computed `value` and handler, so it can never override the
binding. A handler of the same name in `props` is called after the new value is in the state
(`2.0.0-alpha.49`; until then it was ignored with a warning): `oninput` for `bindInput`,
`bindTextarea`, `bindRange` and `bindColor`, `onchange` for `bindCheckbox`, `bindSelect` and
`bindRadiobutton`. It gets the same argument as the `ui…` function's handler (for `bindRange` on
a wheel step, `{ target }`; for `bindColor` in rgba mode, `{ target: { name, value } }`). It cannot stop the value from
being stored; to check or convert a value first, use the `ui…` function. A state change in that
handler joins the same scheduled redraw. If it changes the same key again, the state holds what
the handler wrote, but a focused field keeps showing what was typed (FACT: the editing guard).

### FACT: `bindInput` with `type: 'number'` or `'range'` holds a number (`2.0.0-alpha.57`)

The `type` in the call decides what `bindInput` writes into the state: a number for `'number'` and
`'range'`, a string for every other type. TypeScript reports a `number` key without one of these
two types, and a `string` key with one of them. Until `2.0.0-alpha.56` it was always a string.

- **An empty or unfinished field (`-`, `1e`) is `NaN`**, not `0` and not the previous number: a sum
  with it is `NaN`, so a missing entry cannot pass for a number. `Number.isNaN(s.age)` tells whether
  it is filled in. In the other direction, `NaN`, `undefined`, `null`, `''` and text that is not a
  number show an empty field.
- **JSON has no `NaN`**: `JSON.stringify` writes it as `null`, and `null` counts as 0 in a sum. After
  loading saved data the field is empty as before; the value is `null` until the user types.
- `min`, `max` and `step` are the browser's: they limit the arrows and the form check, not what is
  typed. The value in the state can be outside of them.
- `createUiTweakPanel` differs: it adjusts values that always exist, so an empty or unfinished field
  leaves the previous number in `data`.

### FACT: `uiTextarea` `autoResize` sizes the field with CSS (`2.0.0-alpha.36`)

A textarea with `autoResize` gets the class `ric-textarea--auto`, which sets
`field-sizing: content`: the browser makes the field as tall as its content, so the height is
right in the same render whenever the value changes — typing, a value assigned from state
(a chat input emptied after sending shrinks back), or a long initial value.

- `minRows`/`maxRows` become the inline custom properties `--ric-textarea-min-rows` /
  `--ric-textarea-max-rows`, used by `min-height`/`max-height` in `lh` units. Past `maxRows` the
  field scrolls. The heights are outer (border-box) heights: rows × line height + vertical
  padding + border.
- The manual resize handle is off (`resize: none`): the height belongs to the content, a
  dragged height would be undone by the next change.
- **Browsers without `field-sizing`** (Chromium before 123, e.g. Electron 28 and older;
  Firefox before 152; check yours with `CSS.supports('field-sizing', 'content')`) keep the
  previous behavior: the height is recomputed in script on `input` events only, so a value
  changed from state keeps the old height until the user next types. That was the behavior
  everywhere before `2.0.0-alpha.36`.

### FACT: every control inherits the page's font (`2.0.0-alpha.24`)

`.ric-button`, `.ric-input`, `.ric-textarea` and `.ric-select` all carry
`font-family: inherit; font-size: 1em`, and so does every other native form element ricdom-ui
draws text in: the `<button>`s of `.ric-accordion__header`, `.ric-tabs__tab`,
`.ric-splitter__toggle`, `.ric-dialog__close`,
`.ric-toast__close` and `.ric-tweak-folder__header` (whose label and summary inherit from it)
carry `font-family: inherit` with their own `font-size`. ricdom-ui never chooses a typeface:
set `font-family` once on `<body>` (or on the element you theme) and every control
follows it, the same way labels, panels and text do. The `--ric-*` tokens carry colors, radii, shadows and
spacing — no font family and no font size, on purpose (`2.0.0-alpha.55`; up to alpha.54 a theme also set the font size).

- **Why this is a FACT and not the browser default**: the user-agent stylesheet gives
  `<button>`/`<input>`/`<select>`/`<textarea>` their own `font` (Chromium on Windows: Arial
  13.33px), a leftover of 1990s native widgets that browsers keep for compatibility.
  normalize.css, modern-normalize, Tailwind's preflight and Bootstrap's reboot all reset it
  with exactly this rule; native desktop UIs use one typeface for text and controls alike.
- **Changed in `2.0.0-alpha.24`**: before this release only `.ric-textarea` and `.ric-select`
  had `font-family: inherit`; `.ric-button` and `.ric-input` were left at the user-agent
  default (so was v1's RicUI). In an app without a CSS reset, on Windows, that meant the Latin
  letters and digits in buttons and text inputs rendered in Arial while the select and
  textarea next to them used the page font (Japanese glyphs mostly looked the same, because
  Arial has none and the browser fell back to the OS Japanese font — on a non-Japanese OS
  that fallback can be a Chinese typeface). Apps that already reset `button, input { font-family:
  inherit }` see no change.
- **Changed in `2.0.0-alpha.29`**: alpha.24 covered the four controls above but not the
  component-internal `<button>`s listed after them, which stayed at the user-agent font
  (tweak folder headers, accordion headers, tabs, the dropdown triggers of that time, the splitter's collapse
  button and the ✕ of dialogs and toasts). A browser contract test now walks every form
  element ricdom-ui renders (in the app and in the portal), so a new component cannot miss it.
- **Changed in `2.0.0-alpha.32` — weight, style and letter spacing follow the page too.** The
  user-agent stylesheet also gives form controls `font-weight: 400`, `font-style: normal` and
  `letter-spacing: normal`, so a page that sets `letter-spacing` or a weight on `<body>` reached
  ricdom-ui's text but not its inputs and buttons — and a `base-select` `<select>` *does* inherit
  letter spacing, so an input and the select next to it differed. All the controls listed above
  now share one rule (`font-family`, `font-weight`, `font-style`, `letter-spacing`: `inherit`;
  `box-sizing: border-box`), placed before the component rules. A component that sets its own
  weight keeps it (`.ric-button` 500, accordion and tweak folder headers, the active tab).
  **Not inherited, on purpose**: `line-height` (one-line controls set `round(1.5em, 1px)`, so a
  page's line height does not change their height; up to `2.0.0-alpha.54` it stayed `normal`), and `text-transform`,
  `text-indent`, `text-align`, `text-shadow`, `word-spacing` (the user-agent reset keeps
  paragraph styling out of inputs and buttons, which is what you want).
- **Code blocks.** The `<code>` inside `uiCodePre` and inside a Markdown fence inherits the font
  of its `<pre>` (`.ric-code-pre`, `.ric-md-pre__fence`). Before `2.0.0-alpha.32` it kept the
  user-agent `font-family: monospace`, so the font list declared on the `<pre>` — and an app
  override such as `.ric-code-pre { font-family: "JetBrains Mono" }` — never reached the text.
- **Opting out** is one line of app CSS after `ricdom-ui.css`: `.ric-button { font-family:
  ...; }` — same single-class specificity, later wins (see the base-layer FACT in §8).

### FACT: a size you set is the outer size (`2.0.0-alpha.32`)

Every ricdom-ui rule that sets a width or height (including `min-*`/`max-*`) on an element that
also has padding or a border is `box-sizing: border-box`. A unit test scans the whole stylesheet
for the combination, so a new rule cannot miss it. In practice:

- `createDialog`'s `width` is the width of the card including its border — `width: 300` gives a
  300px card, not 302px (at most `90vw`). Without `width`, the card is as wide as its content,
  between `min(22em, 90vw)` and `min(60ch, 90vw)` (`2.0.0-alpha.55`; up to alpha.54 it was
  `min(360px, 90vw)`).
- `uiCodePre({ maxHeight })` limits the outer height (it used to add padding and border on top:
  `maxHeight: '100px'` gave 126px).
- A toast is at most `min(40ch, 90vw)` wide, a tooltip at most `30ch`, a menu or popover body
  at least `10em` — all measured at the border (`2.0.0-alpha.55`; up to alpha.54: toast 220–360px,
  tooltip 200px, menu 160px).
- The same holds for sizes you set yourself on these elements in app CSS.

Earlier releases fixed this one report at a time (alpha.25: full-width controls; alpha.31:
height-limited menus); v1 had it for free through a universal `border-box` reset that v2
deliberately does not ship (it would style elements ricdom did not create).

### FACT: ricdom-ui does not leave its look to browser defaults (`2.0.0-alpha.32`)

Besides the two FACTs above, the alpha.32 audit rendered every component and compared each
element's computed style with a bare element of the same tag and with a neutral `<div>`, to find
values that were only the user-agent default. What it changed:

- Range inputs (`uiRange`, the alpha slider of `uiColor`) have `margin: 0` (the user-agent 2px
  made them 2px smaller than their slot on every side).
- The dialog and toast ✕ buttons do not keep the user-agent padding (`1px 6px` in Chromium). Up
  to `2.0.0-alpha.54` they were 20–24px boxes with `padding: 0`; since `2.0.0-alpha.55` their
  padding is half of `--ric-space` and their size follows the text.
- `createUiTooltip`: the wrapper `<span class="ric-tooltip">` is `display: inline-flex`, so its box
  is the box of what it wraps and the popup keeps its 8px gap from it (v1 had this rule; it was
  lost in the port, and the popup overlapped a button by 2px because an inline `<span>`'s box is
  the line box). The popup wraps at its maximum width instead of `white-space: nowrap`, which
  let text longer than its maximum width run out of the box.

### FACT: controls that stretch to `width: 100%` are `border-box` (`2.0.0-alpha.25`)

`.ric-input`, `.ric-textarea`, `.ric-select`, `.ric-button`, `.ric-menu__item`,
`.ric-accordion__header` and `.ric-tweak-folder__header` declare `box-sizing: border-box`.
A full-width control's outer box is exactly its container's content width: padding and the
1px border sit *inside* the 100%, never outside it.

- **ricdom-ui does not ship a universal reset.** v1 had `.ric-page *, *::before, *::after
  { box-sizing: inherit }` under a `border-box` page; v2 never styles elements it did not
  create, so each rule states its own `box-sizing` instead. Your own elements keep whatever
  your CSS (or the browser) gives them.
- **Changed in `2.0.0-alpha.25`**: before this release none of these rules declared
  `box-sizing`, so they took the user-agent default — `content-box` for `<input>` and
  `<textarea>`, `border-box` for `<select>` and `<button>`. A block-level `uiTextarea` (or a
  `uiInput` outside a shrinking flex row) was therefore `100% + padding + border` wide and
  overflowed its container (light theme: 29px in the `03-forms` sample). Apps with their own
  `*, *::before, *::after { box-sizing: border-box }` reset see no change in width.
  `.ric-input` also had `height: var(--ric-control-h)` then, so its outer height lost the 2px of
  its border at the same time and became the same as `.ric-select` (38px → 36px). Since
  `2.0.0-alpha.55` no control has a fixed height (§8).
- **The script that sizes a `uiTextarea` with `autoResize` reads the computed `box-sizing`**
  and converts its target
  height (rows × line-height + vertical padding) into the right `style.height` for either
  model, so the outer height is always rows × line-height + padding + border. Since
  `2.0.0-alpha.36` this script runs only in browsers without `field-sizing` (the `autoResize`
  FACT above); elsewhere CSS sizes the field. Before
  `2.0.0-alpha.25` it wrote the padding-box height as-is: `content-box` textareas grew by
  their vertical padding (an empty band under the last line; 16px in the light theme), and
  apps that had reset textareas to `border-box` clipped the last line by the border width.
- Setting `.ric-textarea { box-sizing: content-box }` after `ricdom-ui.css` is supported
  (the `autoResize` script and `ricdom/md-editor`'s mirror measure rather than assume), but the
  control then overflows a `width: 100%` slot again.

### FACT: `uiSelect` shows the selected text on one line, cut with an ellipsis (`2.0.0-alpha.30`)

`uiSelect` renders `<select class="ric-select">` whose **first child is
`<button><selectedcontent></selectedcontent></button>`**, followed by the `<option>`s.
`.ric-select` is drawn with `appearance: base-select`; in that mode the first child `<button>`
is the content of the closed box and the browser copies the selected option's content into
`<selectedcontent>`. ricdom-ui styles that element as a shrinking, single-line box
(`white-space: nowrap; overflow: hidden; text-overflow: ellipsis`), so a label longer than the
select is cut with "…" and the arrow stays visible. The outer height is the height of a one-line
control (§8; up to `2.0.0-alpha.54`, `--ric-control-h`). The opened list is not truncated; it grows to the widest option.

- **Why the extra elements**: with `base-select` the selected text is laid out as ordinary text
  and wraps when the select is too narrow (the OS-drawn select clips to one line), so before
  `2.0.0-alpha.30` a long label became 2–3 lines and spilled above and below the fixed-height
  box — in a tweak panel row (select about 100px wide) with labels as short as
  `S45C（炭素鋼）`. CSS on `.ric-select` alone cannot fix it: the text is clipped without an
  ellipsis and the arrow is pushed out of the box (measured).
- **What your code sees**: `select.options`, `select.value`, `selectedIndex` and the
  `change`/`input` events are unchanged. `select.children[0]` / `firstElementChild` is now the
  `<button>`, not the first option — use `select.options[0]`. Keyboard focus and the
  accessibility tree are unchanged (the browser exposes one combobox; the button is not a tab
  stop).
- **`<selectedcontent>` is an `island`**: its content is written by the browser, never by
  ricdom. It holds a copy of the selected option's content, so `select.textContent` (and
  `innerText`) now contains the selected label twice — once in the box, once in the option.
  Read the choice with `select.value` or `select.selectedOptions[0].textContent`.
- **Testing whether a label is cut**: the select itself no longer overflows, so
  `select.scrollHeight > select.clientHeight` is always false and proves nothing about the
  text. Check the text box instead: `sc = select.querySelector('selectedcontent')`,
  truncated when `sc.scrollWidth > sc.clientWidth`.
- **Browsers without `base-select`** (Chromium before 135 — e.g. Electron 32 — Firefox,
  Safari) ignore non-option children of `<select>` and draw the native control as before, which
  already clips to one line.
- **The shown text follows `.ric-select`, not your page's `button` rules** (`2.0.0-alpha.35`).
  The inner `<button>` is a container the HTML standard requires; it draws nothing
  (`display: contents`), but inherited properties (font size, family, weight, color, letter
  spacing, …) would still pass through it to the shown text. A page rule such as
  `button { font-size: 1.2rem; }` or `.toolbar button { … }` therefore changed the text in the
  closed box — and only there, not in the opened list (`2.0.0-alpha.30`–`34`). ricdom-ui now
  pins that button with `all: unset !important; display: contents !important`, so the shown text
  inherits from the `<select>` whatever the page says about buttons. To style the shown text on
  its own, target the text box: `.ric-select selectedcontent { … }`.
  The one page rule that still gets through is one that is itself `!important`, at least as
  specific as `.ric-select > button` (0,1,1), and loaded after `ricdom-ui.css` — for example
  `.ric-dialog__footer button { font-size: 1.05em !important; }`. A select placed
  where such a rule matches shows its text at that size. Narrow the page rule so it leaves the
  select's button out: `… button:not(.ric-select > button) { … }`.
- **A click in the opened list happens inside the `<select>`, even where the list is drawn
  outside it.** Where the browser supports `appearance: base-select`, the opened list is made of
  the select's own `<option>` elements, drawn in the top layer, so a click on one has that
  option as its target. Code that decides "outside" with `element.contains(event.target)` sees
  it as inside: ricdom's popover, menu and dialog do this, and a select inside them can be used
  without closing them, also when the list extends past their box (checked with real clicks).
  Code that decides "outside" by the pointer position against a box would see it as outside.
  Without `base-select` the list is drawn by the operating system and no pointer event reaches
  the page at all.
- **A label change of the selected option shows in the same render, focused or not**
  (`2.0.0-alpha.35`; a known limit in `2.0.0-alpha.30`–`34`, where a focused select kept the old
  label until a render after focus had left). Typical case: a language picker that translates
  its own option labels. The core does this (§2.6); `select.value`, the selection and focus are
  not touched.

### FACT: `uiProgress` — a stateless progress bar (`2.0.0-alpha.33`)

```js
uiProgress(
  {
    value: s.done / s.total, // 0–1, clamped. Omit (or null / NaN) for "indeterminate"
    label: 'Analysing…', // what is happening; announced when it changes
    action: uiButton({ onclick: cancel }, 'Cancel'), // optional, bottom right
  },
  `${s.elapsed}s elapsed`, // optional detail line under the bar; not announced
)
```

- **Markup**: `div.ric-progress` → an optional head row (`.ric-progress__label` with
  `role="status"`, and `.ric-progress__percent`), the bar (`.ric-progress__track` with
  `role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax="100"` and `aria-valuenow`, containing
  `.ric-progress__fill`), and an optional foot row (`.ric-progress__detail` for the children,
  `.ric-progress__action`). Rest props, `class` and `style` go to the outer `div`.
- **Not a `<progress>` element.** Its look is the browser's, and so is its indeterminate animation
  and whether that respects `prefers-reduced-motion`. ricdom-ui draws the bar itself (see the
  "browser defaults" FACT above) and follows the WAI-ARIA progressbar pattern.
- **Indeterminate**: no `aria-valuenow`, no percentage, `.ric-progress__track--indeterminate`; the
  fill slides across the track. Under `prefers-reduced-motion: reduce` nothing moves and nothing
  blinks: the whole track is filled with still diagonal stripes, which read as "working, amount
  unknown" without motion, and the width transition of a determinate bar is off too
  (`2.0.0-alpha.55`; up to alpha.54 the filled track stood still at half opacity). A spinning icon
  (`spin`) stops turning and fades around its circle instead (a CSS `mask`), like a still frame of
  the spin. The role and the ARIA attributes are the same either way.
- **Screen readers**: the label is a live region (`role="status"`), so a new label is read once.
  The percentage is `aria-hidden` and outside that region — progress is exposed through
  `aria-valuenow`, which assistive technology reads at its own pace; putting the number in the
  live region would interrupt on every step. The detail line has no role, so it can change every
  second without being read. The bar's accessible name is `barLabel`, or `label` when that is a
  string.
- **Colors** come from the theme: fill `--ric-color-accent`, track `--ric-color-border`. To change
  them, set those variables on the bar (`style: { '--ric-color-accent': '#16a34a' }`) or write CSS
  for `.ric-progress__fill` / `.ric-progress__track` (`--ric-progress-bar` and
  `--ric-progress-track` were removed in `2.0.0-alpha.55`).
- **No built-in clock.** `uiProgress` does not count elapsed or remaining time. ricdom re-renders
  an app as a whole, so a component ticking every second would cost exactly what a one-line
  `setInterval` updating your state costs, and how to estimate the remaining time differs per
  app. Compute the text and pass it as a child.

### FACT: a part you press sinks 1px while it is pressed (`2.0.0-alpha.55`)

Buttons of every variant (icon-only too), `uiSelect`, the swatch of `uiColor`, `uiCheckbox` and
`uiRadiobutton` (the whole label), tabs (both variants), menu items, the accordion header, the
tweak panel's folder header, the splitter's collapse button and the ✕ of dialogs and toasts show
their content 1px lower while they are pressed (`:active`), and come back when released. Not
pressed parts: `uiRange` and the splitter's divider (they are dragged), fields (`uiInput`,
`uiTextarea`).

- **Only what is drawn inside moves** (text, icon, check mark, the select's arrow, the color
  swatch). The part's box — its border, background, size and position — stays where it is, so the
  area you can press does not move either, and neither do the neighbours. While pressed, the part
  has 1px more padding above its content and 1px less below (the total is the same). The `link`
  button, which has no padding above and below, does the same with its transparent border; the
  splitter's collapse button moves its arrow (a `span`) with `translate`. When the padding is
  smaller than 1px (`--ric-space: 0`), the content moves only as far as the padding allows.
- Because the pressable area does not move, pressing a part within its top pixel row and
  releasing there clicks that part (`tests/browser/uiPressSink.test.ts`). Up to the first
  alpha.55 build the whole box moved and a separate 2px band kept the pointer on it.
- It has no transition, so it is the same with reduced motion. It does not touch `transform`,
  `scale` or `translate` of the floating surfaces (their opening animation, the dialog's
  centering). An app that writes its own padding on one of these parts turns the sink off for it
  (the size stays what the app wrote).
- A disabled part (`disabled`, `aria-disabled="true"`, a disabled checkbox or radio) does not sink,
  and neither does a part inside `inert`: Chromium and WebKit make a disabled `<button>` `:active`
  too, so the rule excludes it.
- **Keyboard**: in Chromium and WebKit (measured), a `<button>` is `:active` while Space is held,
  so a button, a tab, a menu item and a header sink with Space. Enter activates on key down and
  never makes the element `:active`, so nothing sinks with Enter. For a checkbox or a radio, the
  `<input>` is `:active` while Space is held, and the label sinks through `:has()`. A `<select>`
  opened with the keyboard is not `:active`. Firefox does not make a `<button>` `:active` while
  Space is held (Mozilla bug 68851; seen in Firefox 141 in CI), so buttons and tabs do not sink
  with Space there; releasing Space still clicks. ricdom does not imitate `:active` with script.
- **Touch**: iOS Safari applies `:active` on touch only when the touched element or an ancestor
  has a `touchstart` listener (from public data; not measured — iOS cannot be run here).
  `createApp` adds one listener that does nothing, `{ passive: true }` (it never delays
  scrolling), to the mount element and, with `portalTo`, to the app's own box inside it — never to
  `document` or `window`, so other apps on the page are not touched — and removes it on
  `unmount()`. It is in the core, not in ricdom/ui, so an app that writes its own `:active` styles
  gets them on iOS too. Other mobile browsers apply `:active` while a finger is down.

### 10.2 Stateless — layout

| Component | Notes |
|---|---|
| `uiCol(props?, ...children)` | Vertical flex container. `gap?: string \| number` (a number is px) writes to `style.gap`. No color/background of its own — inherits theme from an ancestor `applyTheme`d element |
| `uiRow(props?, ...children)` | Horizontal flex container. Same `gap` as `uiCol`. Children are vertically centered (`align-items: center`) and wrap to the next line when they do not fit (`flex-wrap: wrap`, `2.0.0-alpha.55`; up to alpha.54 they did not wrap). In a row, inputs, ranges, color inputs and progress bars share the free width (`flex: 1 1 8em`), and a select is as wide as its content. Anything else is plain CSS in `style` (`alignItems: 'stretch'`, `flexWrap: 'nowrap'`, `justifyContent`) |
| `uiGrid(props?, ...children)` | CSS grid. `columns`/`rows`: a number expands to `N` × `1fr`; a string passes through to `grid-template-*` as-is; `'auto-fit 200px'`/`'auto-fill 120px'` expand to `repeat(auto-fit, minmax(200px, 1fr))`. `gap` is the same as `uiCol`/`uiRow` |
| `uiPanel(props?, ...children)` | Surface/background/border container. `layout: 'col' \| 'row'`. `disabled: true` sets the native `inert` attribute (disables focus, click, and text selection on every descendant) — dims via `.ric-panel[inert]` CSS, not inline style |

### 10.3 Stateful — dialog / menu / toast / tooltip / popover

All of these are parts: place them on the first level of the app's state (§6). They do not wait
for the end of an animation (`2.0.0-alpha.53`). A closed dialog, menu, popover or tooltip stays in
the page: the render that closes it drops its `--open` class (`ric-dialog--open`,
`ric-menu--open`, `ric-popover--open`, `ric-tooltip__popup--open`) and puts `inert` on the closed dialog, menu
and popover, so they take no focus, no click and no key and are not read out. The CSS
(`transition` with `display … allow-discrete`, and `@starting-style`) animates the change and
hides the element when the animation ends. The state is settled in that render, so opening and
closing work the same without `ricdom-ui.css` or with `--ric-duration: 0s`; only the animation is
missing. A toast is the one part that waits: a closed toast (`ric-toast__item--out`, `inert`) is
taken out of the page when the element's own finite running animations (`getAnimations()`)
finish — at once when it has none. No part has a safety timer. A test looks for an open dialog with
`[role="dialog"]:not([inert])` or `.ric-dialog--open`, not for the presence of the element. Up to
`2.0.0-alpha.52` the parts waited for `animationend` (`transitionend` for the collapse box), with
a 700ms `setTimeout` safety timer, and took a closed dialog, menu or popover out of the page.

**The closing animation depends on the browser** (`2.0.0-alpha.54` states it; the behavior is that
of `2.0.0-alpha.53`). The dialog, its overlay, the menu, the popover and the tooltip are hidden
with `display: none`, kept visible to the end of the closing animation by
`transition: … display … allow-discrete`. Browsers that do not transition `display` (supported
from Chrome and Edge 117 and Safari 17.4; not in Firefox, 141 included, Mozilla bug 1834877 —
from public data) hide them in the render that closes them: there is no closing animation. The
opening animation (`@starting-style`) still plays, and the state, `inert`, the focus and the keys
are the same as in the other browsers, since none of them waits for the animation. The same holds
for an app's own element hidden with `display … allow-discrete`. The toast (taken out of the page
after its own animations), the collapse box, the accordion, the splitter and the tweak panel's
folders do not use `display` and close with the animation in these browsers too. Hiding with
`visibility` instead was tried and not taken (§85.6 of the design notes): the content of closed
parts would keep its styles computed, so changing the theme or the font size took 23–35 ms
(Chromium) and 67–93 ms (WebKit) instead of under 1 ms with 40 closed parts of 500 nodes, and the
content's `@keyframes` would no longer restart each time a dialog opens.

**One motion for every floating surface** (`2.0.0-alpha.55`). A dialog, a menu, a popover, a
tooltip and a toast fade in and grow from `scale: .96`, and a closing one fades out and shrinks the
same way (the dialog's overlay and the opened list of a select only fade), all in `--ric-duration` with
`--ric-easing`. Up to `2.0.0-alpha.54` a toast slid in from the side and a menu grew downward.

**Reduced motion is built in.** `ricdom-ui.css` ends with
`@media (prefers-reduced-motion: reduce) { * { --ric-duration: 0s !important } }`: with the OS
setting on, every part opens and closes without moving, and so does an app's own CSS that uses
`--ric-duration`. The app writes nothing.

| Component | ARIA / a11y contract |
|---|---|
| `createDialog(props?, ...children)` | Modal. `role="dialog"` + `aria-modal="true"` + `aria-labelledby`/`aria-describedby`. Opening moves focus to body → footer → close-button → root, in that priority order (visible-element–filtered, `[autofocus]` wins over all of it — §10.3.1c); `Tab`/`Shift+Tab` are trapped inside (plain DOM order, unaffected by the above); `Escape` closes and returns focus to the element that had it when the dialog opened; every sibling of the portal is set `inert` while open. Props: `title`, `actions`, `open`, `onOpenChange(next, detail)`, `width`, `returnFocus`, `closeLabel`; the children are the body. `closeLabel` is the `aria-label` of the ✕ button (default `'Close'`, `2.0.0-alpha.50`; until then it was fixed). It has no place on the page: `render` does not call it, and a button of the app opens it with `s.dlg.open = true` (§6, rule 2; `trigger` was removed in `2.0.0-alpha.48`, §10.3.1a). The button that opens it needs no ARIA attribute. `reason` is `'overlay' \| 'close-button' \| 'escape' \| 'api'`, the last for a change by your code. `s.dlg.open` is `false` as soon as it starts to close. `returnFocus` (§10.3.1) controls where focus goes on close |
| `createMenu(props?, ...children)` | `role="menu"` menu, a list of commands (named `createPopup` until `2.0.0-alpha.47`). It has no place on the page: `render` does not call it, and the app's button opens it with `s.menu.openAt(button)`. That button carries `aria-haspopup="menu"` + `aria-expanded`, written by the app (the menu button pattern of the APG); every menu child is auto-wrapped with `role="menuitem"`, its `class` merged (not replaced) with `.ric-menu__item`. `ArrowUp`/`ArrowDown`/`Home`/`End` move focus among items; `Escape` closes and restores focus to the element it opened from. Activating a menuitem (click; for a `<button>` item, `Enter`/`Space` fire a native click) closes the menu and returns focus there too (APG menu button pattern) — set `closeOnSelect: false` to opt out (checkbox-style menus); a `disabled: true`/`aria-disabled="true"` item, or one whose `role` was overridden away from `'menuitem'` (e.g. a separator), never triggers this regardless of `closeOnSelect` (§10.3.1d). `openAt(element)` opens it under that element (above it when it does not fit below and there is more room above), and the same element again closes it; one menu serves a "⋯" button on every row (§10.3.1f, `2.0.0-alpha.27`). `openAt({x,y} \| MouseEvent)` opens at a point — the same close-on-select behavior applies to menus opened this way. `open` takes `true`/`false` only and reads as the menu's state at that moment; `s.menu.open = false` closes it, `s.menu.open = true` does nothing (it needs a place; the development build warns); `onOpenChange(next)` reports every opening and closing (FACT below). Menu-open state is exclusive with `createPopover` within the same app (opening one closes any other open menu or popover) |
| `createToast(props?)` | One prop: `closeLabel`, the `aria-label` of the ✕ button of every message (default `'Close'`, `2.0.0-alpha.50`; until then `createToast()` took no arguments). `toast.show(msg, { variant, duration })` queues a notification; `variant` is `'default' \| 'success' \| 'error' \| 'warning' \| 'info'`; `variant: 'error'` renders `role="alert"`/`aria-live="assertive"`, everything else `role="status"`/`aria-live="polite"`. `duration` is in ms (default 3000); `duration: 0` disables auto-dismiss (manual close only). `toast.clear()` (`2.0.0-alpha.54`) closes every message that is shown the way its ✕ does: the message gets `ric-toast__item--out` and `inert` in the next render and is taken out of the page when its animations finish; a message already closing is left as it is, and one shown after `clear()` in the same task stays. No argument and no return value; there is no way to close one message alone (the development build warns when `clear` gets an argument). With the focus on a message's ✕, the focus leaves it as it does when the ✕ is pressed (FACT: the editing guard, §2: the focus in an element that becomes `inert` is released at the end of the render; it goes to `<body>`). Never steals focus |
| `createUiTooltip(props?, ...children)` | Props: `content` (what the hint shows), `placement`; the children are the target. `aria-describedby` is put on the **first element child** (the element that takes focus; a value you set there is kept and the tooltip id appended), or on the wrapper `<span>` when the children are text only. Shown on hover or when focus enters the wrapper (keyboard `Tab` included), dismissed when focus leaves, on mouseleave, and on `Escape` — also when it was shown by hover alone. FACT below (`2.0.0-alpha.36`). `placement: 'auto' \| 'top' \| 'bottom' \| 'right' \| 'left'`, `'auto'` picks a side that fits the viewport. One tooltip part serves any number of targets (FACT below) |
| `createPopover(props?, ...children)` | Generic popover, not a menu (named `createDropdown` until `2.0.0-alpha.47`): a click inside does not close it; body content's semantics are entirely up to you. It has no place on the page and opens like a menu: `openAt(element)` under the app's button (the same button closes it), or `openAt(point)`. The app's button carries `aria-expanded`. Opened from an element, the body is never narrower than that element, nor than 160px. `open` and `onOpenChange(next)` as for `createMenu`. Shares `openAt`, position-flip logic and the exclusive-open registry with `createMenu` |

### FACT: closed content (`2.0.0-alpha.53`)

The content of a dialog, a menu, a popover, a collapse box, an accordion item, the side panel
of a splitter and a folder of a tweak panel (from `2.0.0-alpha.54`) is built the first time the
part opens, and stays in the page when it closes. While the part is closed, its content is not
drawn: the functions of the content (`(s) => …` as a child, the `children` of an accordion item,
`side` of a splitter, the rows of a folder with its `keys[k].get` and `keys[k].rows`) are not
called or not drawn, and the content stays as it was when the part closed — it is also what shows during the closing animation. Opening the
part draws the content again with the state of that moment. A tooltip's `content` is drawn while
hidden too: it is the description its target refers to.

- **Never opened, nothing in the page.** Before the first opening there are no fields, ids,
  images or iframes of the content in the page.
- **Opened once, as it was at closing.** The fields of the content keep their values from the
  moment the part closed, also when the state changed since. Inside a `<form>`, they are
  submitted with those values and take part in validation: an empty `required` field in a closed
  part stops the submission, as in a closed `<details>`, and the browser cannot show it. So the
  same state submits nothing for a part never opened, and the values at closing for one opened
  once. Read the values from the state, not from the form (measured in Chromium 140 and WebKit 26).
- **Media keeps playing.** A video or sound started in the content and not paused keeps playing
  after the part closes in Chromium (WebKit pauses it). Pause it in `onOpenChange`.
- **Taking the content out.** A part the render no longer draws (`s.showBox && s.box()`) leaves the
  page with its content, and comes back without content. A dialog, menu or popover put in the
  state again (`app.dlg = createDialog(…)`) starts without content. Writing
  `(s) => s.dlg.open && …` as the content does not take it out: a closed part does not call it.
- **The content may hold parts.** A collapse box, tabs or an accordion inside a dialog, a menu or a
  popover is drawn there. Up to `2.0.0-alpha.52` such a part was taken for a call outside render
  and drew nothing.
- **Focus leaves a closing part at once** (`2.0.0-alpha.54`). When a draw puts `inert` on an
  element (a part closes) and the focus is inside it, ricdom removes the focus at the end of that
  draw, after the page is updated (the browser does it at the next frame). A field closed with the
  focus in it is then not taken as being edited (§2.4, the editing guard), so changing its value
  and opening the part again in the same task shows the new value. The field gets its `blur`
  event at that point, as when the user leaves it; the handler may change the state and call
  `app.renderNow()`. Up to `2.0.0-alpha.53` only a dialog did this, in the middle of the draw; in
  the other parts the field kept the old value.

Up to `2.0.0-alpha.52`, a closed dialog, menu, popover and collapse box had no content in the page,
the content of a closed dialog was built at every draw and dropped, and a closed accordion item
and splitter side panel were drawn with the state of every draw. Up to `2.0.0-alpha.53`, the rows
of a tweak folder were in the page from the start and drawn at every draw, also while the folder
was closed.

### FACT: a floating part keeps its own elements (`2.0.0-alpha.53`)

A dialog, menu, popover, tooltip and toast are put in the app's floating layer in the order they
are in the state, each with a key of its own. When one of them adds or removes an element (a
toast shows a message) or is replaced in the state, the others keep their elements. Up to
`2.0.0-alpha.52` they were compared by position: showing a toast placed before an open dialog in
the state built the dialog again, and the text being typed in it and the focus were lost.

### FACT: a part appears where `render` calls it (`2.0.0-alpha.45`)

`render` calls a `createUi…` part where it shows: a tooltip where its target is, tabs where the tabs
go (§6, rule 2, `2.0.0-alpha.48`). A dialog, a menu, a popover and the toast have no place on the
page and are not called: they open, follow the state and close without the call. If the element a
menu opened from leaves the page while the menu is open, the menu stays open with its content until
it closes the usual way (a click outside, Escape, scrolling).

### FACT: `open` of `createMenu` and `createPopover` takes a value only (`2.0.0-alpha.45`)

Everywhere else a prop may be a function that follows the app's state (§6, rule 3). `open` of a
menu may not: `createMenu({ open: (s) => s.menuOpen })` is a type error, and the development
build logs `console.warn` and the menu stays closed.

- **Why**: whether a menu is open is not decided by one boolean of the app. A menu needs a place
  to open at — the point or element given to `openAt()` — and it closes by
  itself: on a press outside, on scrolling, on `Escape`, when an item is chosen, and when
  another menu opens. With a function as `open`, each of these would only *report* (§6, rule 4),
  and the menu would stay open until the app writes its state: a menu that does not close on an
  outside press is broken as a menu. HTML draws the same line: a popover has no `open`
  attribute, the element holds the state and reports it with the `toggle` event, while
  `<dialog open>` has the attribute.
- **What an app does instead**: copy the state with `onOpenChange: (next) => { app.menuOpen = next; }`,
  open it with `s.menu.openAt(button)`, close it with `s.menu.open = false`, read it with
  `s.menu.open` (`true` from the moment it opens until it starts to close).
- `onOpenChange(next, detail)` gets `{ reason: 'user' }` for the menu's own openings and
  closings and for `openAt()`, and `{ reason: 'api' }` for `s.menu.open = false` (§6, rule 4).
- `s.menu.open = true`, and `open: true` given to `create…()`, do nothing: there is no place to
  open at. The development build warns (`createMenu() opens at a place: use s.key.openAt(element)
  …`). Until `2.0.0-alpha.47` they opened the menu at its `trigger`.

### FACT: one tooltip part serves many targets; a collapse box needs a `key` per place (`2.0.0-alpha.45`)

A tooltip used once is written like every part:
`tip: createUiTooltip({ content: 'Save the file' }, uiButton('Save'))`, drawn with `s.tip()`. To
give hints to many targets, make one part and pass the props and the child where it is drawn:

```js
// state: { tip: createUiTooltip(), … }
uiRow(
  s.tip({ content: 'Save the file', placement: 'top' }, uiButton('Save')),
  s.tip({ content: 'Delete it', placement: 'bottom' }, uiButton('Delete')),
)
```

- **The tooltip remembers `content` and `placement` per place.** Places are numbered in the order
  they are drawn in one render (`data-ricdom-tooltip-site` on the wrapper), and the hint that
  appears uses the props of the place the pointer or focus is at. No `key` is needed.
- **A prop left out at one place is the one the part holds**, given in `createUiTooltip({ … })`, or
  the default (`2.0.0-alpha.57`, §6, rule 2). Until `2.0.0-alpha.56` it was the one the place drawn
  before had given.
- **A collapse box at several places needs `key`** (§10.3.3): `s.box({ key: id, open: … }, …)`.
  The key gives each place its own `id` (`s.box.idFor(key)`, for `aria-controls`), and the order
  of the places may change (a list is sorted, a row is removed), so the draw order cannot
  identify them. Up to `2.0.0-alpha.52` the box also tied its running animation to the key.

### FACT: keyboard and focus behavior of the floating components (`2.0.0-alpha.36`)

- **`createUiTooltip` appears on keyboard focus.** The component listens for `focusin`/`focusout`
  on `document` while it is registered and shows the tooltip when focus is inside its wrapper.
  Before `2.0.0-alpha.36` it put `onfocus`/`onblur` on the wrapper `<span>`; those events do not
  bubble, the focused element is the child, and so the tooltip never appeared for keyboard users
  (hover only), although this table said "hover or focus".
- **`Escape` dismisses a tooltip however it was shown** — a `keydown` listener on `document`
  exists only while the tooltip is visible. It does not stop the event: an open dialog around it
  closes on the same `Escape`, as before.
- **`aria-describedby` goes on the element that takes focus** (see the table). Screen readers
  announce the description of the focused element only, so the attribute on the wrapper was
  never read.
- **Arrow keys in a `createMenu` menu skip natively `disabled` items.** A `disabled`
  `<button>` cannot take focus; before `2.0.0-alpha.36` `ArrowDown` stopped in front of it and the
  items after it could not be reached with the arrow keys. `Home`/`End` go to the first/last
  focusable item. An `aria-disabled="true"` item takes focus and is still visited (and still
  does not close the menu, §10.3.1d).
- **Closing a menu or popover from your code (`s.menu.open = false`) returns focus when it
  would otherwise be lost.** If focus is inside the body at that moment (the usual case: a button
  in the body closes it), focus goes back to the element that opened the body, as `Escape` does.
  If focus is elsewhere, closing does not move it.
- **A closed `createMenu` / `createPopover` does not handle keys.** From `2.0.0-alpha.53` the
  closed body stays in the page with `inert` (§10.3), and the menu stops handling keys the moment
  it closes, while its closing animation is still running. `ArrowUp`/`ArrowDown`/`Home`/`End` and
  `Escape` are left alone, so they reach whatever has focus now — for example an input that the
  chosen item has just opened. From `2.0.0-alpha.40` to `2.0.0-alpha.52` the body stayed in the
  DOM until its closing animation ended, and a "closing" state kept the keys away from it during
  that time. In `2.0.0-alpha.39` and earlier the closing menu still
  took them: the arrow keys, `Home` and `End` moved focus into the closing menu (and the caret in
  the input did not move), and `Escape` pulled focus back to the element that had opened it.
- **The toast is not called in `render`: it has no place on the page.** Placing it in the state
  (`toast: createToast()`) is enough for `s.toast.show()`. The call form `s.toast()` exists only for
  symmetry with the other parts and renders nothing; in `render`, the development build warns
  (§6, rule 2).

### FACT: `createMenu`/`createPopover` horizontal position rule

Both flip below/above the element they open from (the element given to `openAt`) based on available
vertical space (as before), and
resolve their horizontal position in the same three steps once the body's width is known:
1. If it fits starting at the element's left edge (`rect.left`), that's where it goes.
2. Otherwise, align it to the element's **right edge** instead (`rect.right - width`) — this
   keeps the body visually anchored under/over the element rather than jumping to an
   unrelated part of the screen.
3. If even that overflows the viewport (content wider than the viewport itself), the
   position is clamped into `[8px, innerWidth - width - 8px]` as a last resort.

Before the body's width has been measured (the first paint of an open, pre-`requestAnimationFrame`,
body rendered `visibility: hidden`), the body is placed at `left: 8px` — the same margin steps 2/3
clamp into — rather than at the element's own position (`rect.left`, or `x` for `openAt`); the real
position from steps 1–3 replaces this placeholder once measured (`2.0.0-alpha.5`, #14). This keeps
the width available to the body during measurement close to the full viewport width regardless of
where the element sits, so `offsetWidth` reflects what the content actually needs — anchoring the
placeholder near the element instead (`2.0.0-alpha.4` and earlier) constrained that available width
to `innerWidth - rect.left`, so an element near the viewport's right edge measured a falsely small
`offsetWidth` for wrappable content, which steps 2/3 then anchored flush against the right edge
with no margin to spare.

### FACT: menu/popover positioning is viewport-based, with no containing-block search (v1→v2 parity audit #14)

The three steps above (and the below/above flip) are computed purely from
`window.innerWidth`/`innerHeight` and the element's `getBoundingClientRect()` — there is
no search up the DOM tree for a `position: fixed`'s actual containing block. v1's
`_popup_utils.js` had this search (`_get_portal_cb`, walking ancestors of `.ric-page` for
a `backdrop-filter`/`transform`/`filter` that would change what a `position: fixed`
descendant is actually positioned relative to) plus `_get_expand_ref` (finding a "logical
container" to decide which way an icon-mode menu should expand). Neither is ported to v2:
there is no `.ric-page` concept to search from, and `createMenu`/`createPopover` already
treat the viewport as ground truth. **Since `2.0.0-alpha.26` that assumption always holds**:
the app's portal is in the top layer (§7 FACT), so a `position: fixed` element inside it is
positioned relative to the viewport no matter which `backdrop-filter`/`transform`/`filter`
the app's ancestors carry. Before that release (and in browsers without the Popover API,
where nothing is lifted) the popup's left/top were off by the offset of the nearest such
ancestor — e.g. ~300px below the element for an app inside a `transform`ed box 300px down the
page (measured in `tests/browser/uiTopLayer.test.ts`).

### 10.3.1 FACT: dialog focus-return control (`returnFocus`)

By default, closing a dialog returns focus to whatever `document.activeElement` was
**at the moment it opened** (the APG-recommended behavior) — usually the button whose handler
set `s.dlg.open = true`. This is not always what you
want: if the dialog was opened from a non-focusable element (a `<span>`
click handler, say), "whatever happened to be focused right before that click" can be an
unrelated element (e.g. a number input the user was last typing into) — restoring focus
there can surface as spurious `focusin` events to app-level focus listeners.

Pass `returnFocus` when you make the dialog, or assign it — together with the opening,
`Object.assign(s.dlg, { returnFocus: el, open: true })`, or while it is open.

`returnFocus` accepts:
- omitted (default): APG behavior, restore focus to the pre-open `activeElement`.
- `false`: do not restore focus at all. No element is focused programmatically — once the
  closed dialog is `inert` (up to `2.0.0-alpha.52`: once its DOM was removed), the browser's
  own default (moving focus to `document.body`) takes over. This is "do nothing," not
  "explicitly focus `document.body`."
- an `Element`: restore focus to that element specifically, regardless of what was focused
  when the dialog opened.

**FACT: the target is decided when the dialog closes, and an element counts once (`2.0.0-alpha.45`).**

- In the render that closes the dialog (the one that follows `s.dlg.open = false` or a close by
  the user), focus goes to the `returnFocus` element if it is still in
  the document; otherwise to the element that had focus when the dialog opened, if that is
  still in the document; otherwise focus is not moved. An element that was removed while the
  dialog was open (a row redrawn, a list reloaded) therefore never receives a `focus()` call.
  "The element" is the DOM node: among siblings without `key`, a node is reused by position
  (§2.3) and may by then show another item — give `key`s to rows whose buttons open dialogs.
  Up to `2.0.0-alpha.52` this happened when the closing animation ended.
- **Focus is returned only when it is inside the dialog or on `document.body`** at that moment
  (`2.0.0-alpha.53`, as the browser's own popover does). If your code moved focus somewhere
  else before the dialog closed, closing leaves it there.
- "When the dialog opened" is the render that performs the opening — the one that follows
  `s.dlg.open = true` (§4) — not the assignment itself.
- **An `Element` given as `returnFocus` is used for one closing and then forgotten**: it is
  deleted from the props (`'returnFocus' in s.dlg` is `false` afterwards), and the next
  closing uses the default again. A DOM element belongs to the moment; it is the only prop
  that does not stay (§6, rule 2). `returnFocus: false` is a setting and stays until you give
  something else.

### 10.3.1c FACT: dialog initial focus (`[autofocus]` / already-focused)

When a dialog opens, it decides where to send focus in this order:

1. **Already focused, do nothing.** If `document.activeElement` is already inside the
   dialog's root when the initial-focus step runs, it is left alone — this lets a
   `focus()` from your code (or anything else that focuses something during the
   same open) win, instead of being overridden a moment later by the dialog's own
   initial-focus step. (If focus is on the dialog root element itself — the fallback target
   of step 3 below — this case is skipped and the search continues to steps 2/3, rather than
   being treated as "already focused.")
2. **`[autofocus]`.** The first visible focusable descendant (searched across the whole
   dialog, DOM order) carrying the standard HTML `autofocus` attribute (`{ autofocus:
   true }` on a `RicNode` — same idea as native `<dialog>`'s focusing steps) wins over
   everything below — so an autofocus target anywhere in the dialog still beats the
   header's close button or the body's own first focusable.
3. **Body, then footer, then the close button, then the dialog root.** Falls back, in
   order, to: the first visible focusable descendant *inside* the dialog's children (the
   `dialog-body` region); if none, the first one *inside*
   `actions` (the `dialog-footer` region); if none, the header's close button
   (`.ric-dialog__close`); and if that isn't present either, the dialog root itself.
   Changed in 2.0.0-alpha.9 (App-E #4) — before that, this step was simply "first
   focusable in DOM order," which always landed on the header's close button (DOM order
   is header → body → footer) even though the close button is rarely what a dialog's
   opener actually wants focused first. The `Tab`/`Shift+Tab` trap's cycle order is
   unaffected by this change — it is still plain DOM order (`[close, ...body,
   ...footer]`); only which element receives focus *the moment the dialog opens* moved.

This runs once per opening, right after the render that opens the dialog (in a microtask after
that render's DOM update, `2.0.0-alpha.53`), so code that runs in the same task as that render —
for example `s.dlg.open = true; app.renderNow(); input.focus()` — is seen by step 1. It does not
wait for the entrance animation: the opened dialog is displayed from its first frame. Up to
`2.0.0-alpha.52` it ran when the entrance animation ended (`animationend`) or after a 700ms safety
timer, so for 0.2 s (0.6 s in the aqua theme) after opening, focus was nowhere in the dialog.

### 10.3.1a FACT: the button that opens a dialog, a menu or a popover is the app's (`2.0.0-alpha.48`)

`createDialog`, `createMenu` and `createPopover` have no place on the page and no button of their
own. `render` does not call them; a button the app writes opens them:

```js
// state: dlg: createDialog({ title: 'Delete the file?' }, …), menu: createMenu(…), filter: createPopover(…)
uiButton({ variant: 'primary', onclick: () => { s.dlg.open = true; } }, 'Delete…'),
uiButton(
  { variant: 'ghost', 'aria-label': 'Actions', 'aria-haspopup': 'menu', 'aria-expanded': String(s.menu.open),
    onclick: (e) => s.menu.openAt(e.currentTarget) },
  uiIcon(MORE),
),
uiButton({ 'aria-expanded': String(s.filter.open), onclick: (e) => s.filter.openAt(e.currentTarget) }, 'Filter'),
```

- `openAt(button)` does what the part's own button did: the menu or popover opens under the
  button (above it when it does not fit below and there is more room above), the same button closes it, a press on that button does
  not count as a press outside, and closing with `Escape` or an item puts the focus back on it. A
  popover is never narrower than the button.
- ARIA on the button is the app's. A menu button carries `aria-haspopup="menu"` and
  `aria-expanded` (the APG menu button pattern); a popover button `aria-expanded`; a dialog button
  needs neither. Without them the button still works; a screen reader then announces an ordinary
  button. The development build does not check them.
- From `2.0.0-alpha.43` to `2.0.0-alpha.47` the three parts took the button as a `trigger` node,
  added these attributes and the click to it, and `render` called the part where the button went.
  Few apps used it for a dialog, and with it the name of a part did not say whether `render` calls
  it (§6, rule 2). `trigger` was removed in `2.0.0-alpha.48`; given anyway, it is reported as a prop
  the part does not have (development build) and ignored.

### 10.3.1b FACT: `createUiTabs` panel-less mode

If no `TabItem` in `items` has a `children` field, `createUiTabs` renders only the tab list
(no `tabpanel`, and no `aria-controls` on the tab buttons) — for segmented-control-style
usage where selecting a tab doesn't reveal an associated content panel. If even one item in
`items` has `children`, the panel is rendered as before (for every item — items without
`children` simply show an empty panel when active).

**Aligning the tabs in the bar.** `.ric-tabs` is `width: 100%` and `.ric-tabs__bar` is a flex row
that fills it, with the tabs at the start. To centre them, set it on the bar in app CSS after
`ricdom-ui.css`: `.ric-tabs__bar { justify-content: center; }` (the pill variant's bar shrinks
to its tabs, so use `.ric-tabs--pill .ric-tabs__bar { align-self: center; }` there). Setting
`justify-content` on an element *around* the tabs has no effect, because `.ric-tabs` already
fills that element.

**Tabs wrap (`2.0.0-alpha.36`).** When the tabs do not fit the width of `.ric-tabs`, the bar
wraps them onto further rows (both variants; the pill bar is also limited to the available
width). Before `2.0.0-alpha.36` the bar never wrapped and the tabs ran out of their container —
inside a dialog, which clips its content, the last tabs could not be reached. When they fit,
nothing changes.

### 10.3.1d FACT: `createMenu`'s `closeOnSelect` (menu close-on-activate)

By default (`closeOnSelect` omitted or `true`), activating a menuitem closes the menu and
restores focus to the element it opened from — this is implemented by wrapping the item's own `onclick`
(not by listening for a `click` event on the menu body), so it still closes even if the
item's `onclick` calls `ev.stopPropagation()`. The wrapped handler always calls the item's
original `onclick` first, then closes.

- `closeOnSelect: false` disables this entirely — useful for checkbox-style menus where
  selecting an item should toggle its state without dismissing the menu.
- An item is never treated as "activated" for this purpose if it is `disabled: true`
  (native `disabled`, which also means the browser itself won't dispatch `click` for it) or
  `aria-disabled="true"` (a soft/visual disable — `click` still fires, but the menu won't
  close on it), or if its `role` was explicitly overridden to something other than
  `'menuitem'` (e.g. a `role: 'separator'` divider you pass as one of the children).
- Applies identically regardless of how the menu was opened — `openAt(element)` or
  `openAt(point)`.
- **A child whose `role` is not an item role is not an item at all** (`2.0.0-alpha.28`). Children
  are menu items when their `role` is omitted (it becomes `'menuitem'`) or is `'menuitem'`,
  `'menuitemcheckbox'` or `'menuitemradio'`. Any other `role` — a divider
  `div({ role: 'separator', class: 'ric-menu__sep' })`, a `'group'`, `'none'` — is passed
  through untouched: no `tabIndex`, no `.ric-menu__item`.
  Arrow keys / Home / End therefore skip it, and it keeps its own look. Before this release
  every child got those three, so focus stopped on dividers and dividers picked up the item
  border and hover color (an app reported overriding them by hand).

### 10.3.1e FACT: `createMenu`/`createPopover` light dismiss (2.0.0-alpha.12)

Both close on an outside `pointerdown` — and, unlike a click landing on the overlay
in earlier versions, that same pointerdown/click is **not** consumed: it reaches whatever
element is actually under the pointer. This mirrors HTML's `popover="auto"` light-dismiss
behavior rather than a modal backdrop.

- The overlay element (`.ric-menu__overlay`, `.ric-popover__overlay`) is still rendered while
  open — CSS/E2E selectors that target it for styling or visibility keep working — but it is
  `pointer-events: none` and carries no `onclick`; it exists purely as a visual/role marker,
  not a click target. Before 2.0.0-alpha.12 it was `pointer-events: auto` (the default) with
  an `onclick` that closed the popup/dropdown, and because it covers the full viewport it
  swallowed the click entirely — a second click on the actually-intended target was required
  (reported as a 30-second Playwright actionability timeout on "open a dropdown, then click a
  different button" — the overlay intercepted the click, so the target button was never
  considered actionable).
- The close is driven by a single `document` `pointerdown` listener (capture phase),
  registered only while open and removed on close/`dispose()` (no listener leak — same
  bind/unbind pattern already used for the `Escape` listener). It closes with
  **no** forced focus restore (unlike `Escape` or menuitem activation, which both close and
  restore focus) whenever the event's target is outside both the rendered body and
  the element passed to `openAt(element)`.
- A click landing back on that element is deliberately excluded from this check and left to
  its own `onclick`, which calls `openAt` again (the open/close toggle) — the two mechanisms
  never both fire for the same click, so a second click on the button closes exactly once and
  still restores focus to it.
- A menu opened at a point (`openAt({ x, y })`, `openAt(mouseEvent)`) has no such element: every
  `pointerdown` outside the rendered body counts as "outside".
- `createDialog`'s own `.ric-dialog__overlay` is unaffected by this — it stays a modal
  backdrop (`pointer-events: auto`, closes on click, `reason: 'overlay'`) by design; a dialog
  is not meant to let clicks fall through to whatever is behind it.

### 10.3.1f Canon: a "⋯" menu on every row is one `createMenu()` opened with `openAt(element)` (`2.0.0-alpha.27`)

A list whose rows each carry a "⋯" button does not make one menu per row. Place one
`createMenu(…)` in the state (it has no place on the page, so `render` does not call it, §6
rule 2), keep "which row" in state, and open it from the row's button:

```js
const app = createApp(
  '#app',
  {
    rows: [{ id: 1, name: 'a.txt' }, { id: 2, name: 'b.txt' }],
    menuRow: null,
    menu: createMenu((s) => [
      uiButton({ key: 'rename', onclick: () => { rename(s.menuRow); } }, 'Rename'),
      uiButton({ key: 'delete', onclick: () => { remove(s.menuRow); } }, 'Delete'),
    ]),
  },
  (s) => [
    ...s.rows.map((row) => uiRow(
      { key: row.id },
      row.name,
      uiButton(
        {
          'aria-haspopup': 'menu',
          'aria-expanded': String(s.menu.open && s.menuRow === row.id),
          onclick: (e) => { s.menuRow = row.id; s.menu.openAt(e.currentTarget); },
        },
        '⋯',
      ),
    )),
  ],
);
```

- The items are a function child, so they are built from the state at each draw (§6, rule 3) and
  can depend on the row: `(s) => itemsFor(s.menuRow)`.

- `openAt(element)` places the menu under the element's
  bottom edge, or above its top edge when it does not fit below and there is more room above
  (it never covers the button),
  aligned to the element horizontally and clamped into the viewport. The point forms,
  `openAt({ x, y })` / `openAt(mouseEvent)`, are unchanged and remain the right choice for a
  right-click context menu.
- Calling `openAt` with the element the menu is already open on closes it (the toggle of a
  menu button). Calling it with another element moves the menu there in the same
  click, even while the previous one is still animating closed. Focus returns to that element
  when the menu closes via `Escape` or by choosing an item.
- The menu also gets the top layer (§7), arrow-key navigation, light dismiss (no document
  listener of your own) and the exclusive "one menu open at a time" rule. Set
  `aria-haspopup="menu"` and `aria-expanded` on the row buttons, as on every menu button
  (§10.3.1a).
- **Give the items `key`s when the content depends on the row.** One menu serves every row,
  so when it reopens on a different row, its item list is diffed against the previous row's.
  Without keys, items are matched by position: the DOM node that was "Cut" becomes "Chrome".
  A click already in flight on the closing menu (an end-to-end test that grabbed the element a
  moment earlier) then lands on the wrong action. `key: 'act:cut'`, `key: 'launch:chrome'`, …
  keep each action on its own node.
- **It closes when the row scrolls.** The menu stays where it was opened (`position: fixed`),
  so if the list scrolled under it, it would sit next to another row while still acting on the
  first one — "Move to trash" on the wrong file. Since `2.0.0-alpha.28` any scroll of an element
  that contains the anchor element, or of the page, closes it (§10.3.1g).

### 10.3.1g FACT: menus and popovers close on scroll, and shrink to fit (`2.0.0-alpha.28`)

Both stay at the spot where they opened (`position: fixed`), so two situations used to leave
them in the wrong place:

- **Scroll.** A `scroll` of the page (document), or of any element that contains the element the
  menu was placed against (the element passed to `openAt(element)`), closes the
  menu. Scrolling inside the menu itself (see below) does not. A menu opened at a point with
  `openAt({ x, y })` has no anchor element and closes only when the page scrolls, so an
  unrelated region that scrolls by itself (a log pane following its end) does not close a
  context menu. A wheel scroll is not a `pointerdown`, which is why light dismiss (§10.3.1e) did
  not cover this.
- **Too tall for either side.** The menu opens below its anchor, or above when it does not fit
  below and there is more room above (§10.3.1f). When the measured height fits neither, the body gets a `max-height` that keeps
  it 8px inside the viewport on the chosen side and scrolls internally (`overflow-y: auto`), so
  every item stays reachable. Before `2.0.0-alpha.28` it overflowed the viewport (in a 100px-tall
  window, 6 of 7 items of an upward theme menu were above the top edge).
- **The 8px is measured to the outer edge.** `.ric-menu` and `.ric-popover` are
  `box-sizing: border-box`, so `max-height` (and their `min-width: 160px`) include padding and
  border. In `2.0.0-alpha.28`–`30` they were `content-box`: the limited body was taller than its
  `max-height` by its padding and border and ended past the viewport edge (popup 2px, dropdown
  18px in the light theme), and the minimum width was 160px plus padding and border. If your CSS
  sets a `width`/`min-width`/`max-height` on these bodies, it now means the outer size.

### 10.3.2 FACT: moving the focus (`createFocusWhen` removed in `2.0.0-alpha.48`)

ricdom has no component for moving the focus. Two things that already exist do it:

```js
const app = createApp(
  '#app',
  { editing: false, title: 'Untitled' },
  (s) => (s.editing
    ? bindInput(s, 'title', { ref: 'title', onblur: () => { s.editing = false; } })
    : uiButton({
      onclick: () => {
        app.editing = true;                 // 1. change the state
        app.renderNow();                    // 2. draw now: the input exists after this line
        app.refs.get('title')?.focus();     // 3. focus it
      },
    }, s.title)),
);
```

- **Focus in the code that changes the state**, after `app.renderNow()` (§4): it draws at once, and
  `app.refs` (§5) holds every element drawn with `ref: name`, also inside the portal, by the time
  it returns. `s` in a handler written inside `render` is the same object as `app`, so
  `s.renderNow()` works in JavaScript; in TypeScript the type of `s` has only the state's keys, so
  write `app`.
- **A field inside a dialog: `autofocus: true`.** The dialog looks for it when it opens (§10.3.1c).
- **Outside a dialog, do not use `autofocus` to move the focus later.** On an element drawn after
  the page has loaded it does nothing in Chromium; WebKit (Safari) may focus it (measured in
  Chromium 140 and WebKit 26, `2.0.0-alpha.53`). Focus through `app.refs` as above.
- **Code that runs after an `await`** (the end of a fetch, of a streamed reply) may find that the
  user has put the focus elsewhere meanwhile. Focus only if it was lost:
  `if (document.activeElement === document.body || document.activeElement.disabled) app.refs.get('chat')?.focus();`
  (an element that is disabled while it has the focus loses it).
- Do not focus from inside `render`: `render` runs at every draw, so the focus would be taken at
  every draw.
- **Until `2.0.0-alpha.47`**: `createFocusWhen()` in the state, and `s.fw(refName, condition)` in
  `render`, which focused when `condition` turned from false to true. To move to the form above,
  put the focus where `condition` becomes true.

### 10.3.3 Stateful — layout/composite (2.0.0-alpha.3 docs addition)

All are parts, placed in the state like the rest of §10.3. These were implemented in Phase 3b/3c but missed
the initial docs pass (§20 of the design doc) — added here with the same FACT-only
treatment as the rest of this table.

| Component | ARIA / a11y contract |
|---|---|
| `createUiTabs(props)` | `role="tablist"`/`"tab"`/`"tabpanel"`, `aria-selected`, roving `tabindex` (active tab `0`, others `-1`). **Automatic activation**: `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown` move focus *and* switch the active tab in the same step (not focus-only); `Home`/`End` jump to the first/last tab. Props: `items` (required), `value`, `onValueChange(next)`, `variant`; no children. `value` is the key of the selected tab (§6), by default the first one. A `value` that is not in `items` shows the first tab, and `s.tabs.value` stays as given. `variant: 'line' \| 'pill'`. See §10.3.1b for the panel-less (no `TabItem.children`) mode |
| `createUiSplitter(props?, ...children)` | Two-pane resizable layout: `side` is the content of the panel that has a size, the children are the rest, `placement: 'left' \| 'right' \| 'top' \| 'bottom'` is where the side panel goes. The divider is `role="separator"` + `aria-orientation` + `aria-valuenow`/`aria-valuemin`/`aria-valuemax` (the last omitted without `maxSize`) + `tabIndex: 0`; resizes by dragging with a mouse, a finger or a pen (pointer events; the divider has `touch-action: none`, `2.0.0-alpha.47` — before, a finger did not move it) or with the arrow keys (10px per keypress, in the direction that grows the side panel). Values: `size` in px (default 240) and `open`, whether the side panel is shown (default `true`) (§6). `onSizeChange(next)` fires once per drag (on `pointerup` or `pointercancel`) or once per keypress, never during a drag, and only when the size really changed; if `size` is a function of your state and the handler does not take the new size, the panel goes back. The size shown is always between `minSize` (60) and `maxSize`; when `maxSize` is smaller than `minSize`, `minSize` wins; `s.split.size` is the value as given (FACT below). The collapse button (`collapsible: false` removes it) gets `aria-label: 'Expand' \| 'Collapse'` and reports through `onOpenChange(next)` |
| `createUiScrollPane(props?, ...children)` | A scrollable container that auto-follows new content at the `follow: 'bottom' \| 'top' \| 'none'` edge (within `threshold` px) unless the user has scrolled away from it — no ARIA role of its own (it's a plain `overflow: auto` region, not a live-region announcer). All other props go to its `<div>`. The children are the content; content that grows with the state is given as a function (`createUiScrollPane({ follow: 'bottom' }, (s) => s.messages.map(…))`, §6 rule 3). `s.pane.scrollToBottom()`/`scrollToTop()` force a scroll regardless of the current follow state |
| `createUiCollapseBox(props?, ...children)` | Headless animated show/hide container (`open`, default `false`; `direction: 'vertical' \| 'horizontal' \| 'both'`) with **no trigger of its own** — unlike `createUiAccordion`, it has no button to hang `aria-expanded` on, so *you* put `aria-expanded` + `aria-controls: s.box.idFor(key)` on your own trigger to satisfy the APG disclosure pattern (`idFor(key)`, key optional, gives the stable `id` the box renders with), and your handler opens it: `s.box.open = true`. Having no button, it has no `onOpenChange`. One part can be drawn at several places, told apart by a `key` prop given at each place together with `open` and the children (§10.3 FACT). That `key` is also the element key of the box drawn there (`2.0.0-alpha.54`; it is compared with the keys of its siblings like any key, §2.2): in a list, a new row's box is a new element and does not take the element of a sibling without a key. Up to `2.0.0-alpha.53` the `key` was used only for the `id`, so a box added before a sibling without a key could take that sibling's element and appear open without the animation. It grows and shrinks like the accordion: a CSS grid row (column for `'horizontal'`) from `0fr` to `1fr` around an inner `.ric-collapse-box__inner`, with nothing measured (`2.0.0-alpha.53`). The time and easing are the theme's `--ric-duration` / `--ric-easing`; for another time, set `--ric-duration` on an outer element. A closed box stays in the page with its content (built the first time it opens and not drawn while closed, §10.3 closed content): it has `inert`, height (width) 0 and, after the closing animation, `visibility: hidden`; `.ric-collapse-box--open` marks an open one, and `data-ricdom-visible` is `'true'` / `'false'` as `open` is. A box drawn open as a new element opens with the animation (CSS `@starting-style`): a new row's box, and every open box at the app's first render, so at page load an open box grows from 0 (so since `2.0.0-alpha.53`; written down in `2.0.0-alpha.54`). An app that does not want that motion at page load sets the time to 0 inside its own mount element for the first render and lets the browser compute the styles before it sets the time back: with the CSS `.starting * { --ric-duration: 0s !important; }`, `el.classList.add('starting')` on the mount element `el`, then `createApp(el, …)`, then `el.offsetHeight` (the browser computes the styles there, so the transitions start with the time 0), then `el.classList.remove('starting')`. `createApp` and the theme do not touch the `class` of the mount element. Boxes opened or added later still move, and other apps on the page keep their motion. Removing the class without the forced style, or in the next animation frame, does not work in Chromium (the transitions start after the time is back); `!important` is needed because a theme writes `--ric-duration` on the mount element. Nothing waits for the animation to end. Up to `2.0.0-alpha.52` it measured the content, wrote the height inline, waited for `transitionend` with a 700ms safety timer, took a closed box's content out of the page, and had `duration`, `easing` and `isAnimating()` (removed in `2.0.0-alpha.53`) |
| `createUiAccordion(props)` | Each item's header is a real `<button aria-expanded aria-controls>` (so `Enter`/`Space` activation is native, no extra keydown handling needed); its panel is `role="region"` + `aria-labelledby`, and gets the `inert` attribute while closed (excluding it from keyboard focus and the accessibility tree — the CSS `grid-template-rows` close animation still runs visually, since `inert` does not affect rendering; see §10.3.3b). It does **not** get `hidden` (as of `2.0.0-alpha.23`). Props: `items` (required), `value`, `onValueChange(next, detail)`, `multi`; no children. `value` is the array of the keys of the open items, by default `[]` (§6, §10.3.3a). `multi: false` makes it single-open (exclusive, closes any other open panel) instead of the default multi-open |

### FACT: `size` of a splitter is the value as given (`2.0.0-alpha.45`)

The splitter keeps the size inside `minSize`…`maxSize` when it draws, not when it stores:
after `s.split.size = 10` with `minSize: 60`, the panel is 60px wide, `aria-valuenow` is
`60`, and `s.split.size` is still `10` (`onSizeChange(10, { reason: 'api' })` gets the same value). A
size the user sets by dragging or with the arrow keys is already inside the limits when it is
stored and reported. To learn the size that is shown, use what `onSizeChange` reports for the
user's changes, or clamp the value you give yourself.

### FACT: a splitter does not wait for its collapse animation (`2.0.0-alpha.53`)

The side panel always has a CSS `transition` on `flex-basis` (`--ric-duration`, `--ric-easing`;
not during a drag), so a size change by the arrow keys or by your code is animated too. Collapsing or expanding changes `flex-basis` in the render that changes
`open`, and the browser animates it; nothing waits for the end. A collapsed side panel has
`inert`, `overflow: hidden` and, after the animation, `visibility: hidden`; an expanded one has
`overflow: auto` from the render that expands it, so content larger than the panel can be
scrolled at once, whatever the duration.

Up to `2.0.0-alpha.51` the panel kept `overflow: hidden` and an inline `transition` until
`transitionend`, which does not come for a duration of `0s`: after collapsing and expanding once
with `--ric-duration: 0s`, the content could no longer be scrolled. `2.0.0-alpha.52` added a
700ms safety timer; `2.0.0-alpha.53` removed the waiting and the timer.

### FACT: `createUiScrollPane` stops following as soon as the user scrolls away (`2.0.0-alpha.36`)

"Following" means: when a render adds content and the pane was at its `follow` edge, the pane is
scrolled to that edge again one frame later.

- **Any scroll away from the edge stops following, at once** — one wheel notch, one `ArrowUp`
  (40px), a drag of the scrollbar. The pane watches its own `scroll` events for movement away
  from the edge; it does not only compare the position with `threshold` at render time.
- **Scrolling back to within `threshold` px of the edge resumes following**, as do
  `scrollToBottom()` (for `follow: 'bottom'`) and `scrollToTop()` (for `follow: 'top'`).
- Content that shrinks, so that the browser pushes the scroll position back to the edge, does
  not count as scrolling away.
- An `onscroll` you pass is still called.
- **Before `2.0.0-alpha.36`** the pane decided at render time ("within `threshold` of the edge?")
  and wrote the scroll position a frame later. While content kept arriving — a streamed chat
  reply — a slow scroll was undone every frame: a wheel notch landed between the measurement
  and the write, and steps smaller than `threshold` always measured as "still at the edge".
  The user could only get away with a large jump (`PageUp`, dragging the scrollbar).

### FACT: `createUiCollapseBox` opened with no content shows content added later at once (`2.0.0-alpha.36`)

An open box is sized by its content (a grid row of `1fr`), so children added in a later render
are visible in that render, also when the box was opened empty. Since `2.0.0-alpha.53` nothing
is measured. Before `2.0.0-alpha.36` a box opened with no content stayed in its "opening" state
with `height: 0px` until a 700ms safety timer — content added in that window was invisible
(opening an empty folder, then adding an item to it); from `2.0.0-alpha.36` to
`2.0.0-alpha.52` a measured size of 0 ended the opening at once.

### 10.3.3a FACT: several things open — `value` of `createUiAccordion`, `openFolders` of `createUiTweakPanel` (`2.0.0-alpha.45`)

These two have several things to open, so the value is an array of what is open:
`value: ['general']` holds the `key`s of the open items of an accordion, `openFolders: ['shadow', 'shadow.color']`
the paths of the open folders of a tweak panel (a nested folder is `'outer.inner'`). What is not in the array is
closed; the order in the array means nothing. `open` is not used here: it always means one `true`/`false` (§6).

- `onValueChange(next, detail)` / `onOpenFoldersChange(next, detail)` get the complete next array, so
  `onValueChange: (next) => { app.sections = next; }` is all you need to copy it into your state.
  `detail.key` / `detail.path` is the item or folder that was pressed; it is absent when your code
  changed the value (`detail.reason` is `'api'` then; §6, rule 4).
  With `multi: false`, `next` is `[key]`, or `[]` when the open item was pressed.
- **Change it from outside by assigning the prop**: `s.acc.value = ['general']`,
  `s.tweak.openFolders = []` (or by calling the part with it). Read it with `s.acc.value`. Give a new array; a changed
  array that is the same object is not noticed as a change.
- **`next` is computed from the value at the moment of the press.** With `value: (s) => s.sections` that is
  your state as it is then, not the value of the last render, so two presses that land before the next
  render both count.

### 10.3.3b FACT: a closed accordion panel / tweak folder body is `inert`, not `hidden` (2.0.0-alpha.23)

Applies to `createUiAccordion` panels (`.ric-accordion__body`) and `createUiTweakPanel` folder
bodies (`.ric-tweak-folder__body`), both `role="region"`. While closed, the body carries the
`inert` attribute (`inert=""`; removed when open) and **no** `hidden` attribute.

- The body keeps `display: grid` while closed: the close animation is a
  `grid-template-rows: 1fr → 0fr` transition, so it must stay laid out. Its computed height
  is `0`, but the controls inside it still have layout boxes (non-zero width/height of their
  own, clipped by the zero-height `overflow: hidden` inner wrapper). Because the body is
  `inert`, those controls are excluded from keyboard focus (`Tab` from the closed header
  moves on to whatever follows the component) and from the accessibility tree.
- Consequence for tests: an E2E step that fills an input inside a *closed* folder no longer
  reaches it — open the folder (click the header, wait for `inert` to clear) before
  interacting, exactly as a user would (App-M rewrote three such steps when adopting
  `2.0.0-alpha.23`). From `2.0.0-alpha.54`, a folder never opened has no rows in the page at
  all, so a step that looks for its field finds nothing; a nested folder is reached by opening
  its parent first.
- Why not `hidden`: the library's own `display: grid` rule is an author rule and outranks
  the user-agent `[hidden] { display: none }`, and `hidden` has no accessibility semantics
  of its own — so through `2.0.0-alpha.22` a closed body was still rendered, its inputs were
  still reachable with `Tab`, and they were still listed in the accessibility tree (measured by
  the App-M pilot in Chromium 140 and 154; earlier versions of this document claimed
  the opposite). If you select closed bodies in CSS or tests, use `[inert]` (or
  `aria-expanded="false"` on the header), not `[hidden]`.
- From `2.0.0-alpha.53`, an accordion item's content is built the first time it opens, and is not
  drawn while the item is closed (§10.3, closed content): a test that fills an input of an item
  opens it first. A tweak folder is the same from `2.0.0-alpha.54`: its rows are built the first
  time it opens and keep the values from the moment it closed. Up to `2.0.0-alpha.53` a folder's
  fields were in the page from the start and carried the values of the state at every draw, also
  inside a closed folder.

### 10.4 Stateless — text

| Component | Notes |
|---|---|
| `uiMdPre(props?, ...children)` | Renders a practical Markdown subset (headings, bold/italic, inline code, fenced code blocks with `` ``` ``/`~~~`, bullet and ordered lists with a `start` attribute, blockquotes, tables with alignment, horizontal rules, links, images) to a `RicNode` tree — no external parser dependency. `href` values with a `javascript:`/`data:`/`vbscript:` scheme (case-insensitively, after stripping control characters) are rendered without an `href` attribute at all; every other scheme (including custom ones like `app://`) passes through unmodified — this is a blocklist, not a whitelist, by design. `transformText(str)` post-processes plain-prose text nodes only (never code); `transformImageSrc(src, alt)` rewrites image sources before they're used. Both hooks fall back to the untransformed input and log `console.error` if they throw or return the wrong type — a broken hook degrades the rendered output, it does not break the page |
| `uiCodePre(props?, ...children)` | `<pre><code>` for a code string or (`obj` prop) a `JSON.stringify`'d object. Its background is the text color at 8% over the page, and its text is the page's text, so it follows every palette (`2.0.0-alpha.55`; up to alpha.54 the theme's `--ric-code-bg`/`--ric-code-fg`). If `window.hljs` (highlight.js) is present, output is syntax-highlighted; if not, one `console.warn` per session explains how to enable it, and plain text is shown |

**Unknown fence languages (`2.0.0-alpha.36`).** `uiMdPre` (the language after `` ``` ``) and
`uiCodePre` (`lang`) ask `hljs.getLanguage(name)` first and show plain text when highlight.js
does not know the name. Before `2.0.0-alpha.36` they called `hljs.highlight()` and caught its
exception, but highlight.js writes a `console.error` before it throws — once per render, and
also for every partial name while a reply is streamed (`` ```js `` passes through `` ```j ``).
`createUiMdEditor` (`ricdom/md-editor`) colours fences with the same check since
`2.0.0-alpha.37`; in `2.0.0-alpha.36` and before, its mirror still wrote that error on the
first render and on every keystroke while the text held a fence in an unknown language.

### 10.5 Where the props go

**Attributes and handlers go to the element the user operates; `class`, `style`, `key` and `title` go
to the outermost element** (`2.0.0-alpha.58`). For most components that is one element. These have an
element around the field:

| Component | Attributes and handlers | `class`, `style`, `key`, `title` |
|---|---|---|
| `uiCheckbox`, `uiRange`, `uiColor` | the `<input>` | the box around it |
| `uiColor` with an `rgba(…)` value | attributes: the color field. Handlers: both fields. `name`: a hidden field that holds the whole color. The alpha field is named after your `aria-label` + ` α` | the box around it |
| `createUiMdEditor` | the `<textarea>` | the box around it, also with `highlight: 'none'` |
| `uiRadiobutton` | handlers, `name` and `disabled`: every `<input>`. Other attributes: the `role="radiogroup"` box, which is what they describe (`aria-label` names the group) | the `role="radiogroup"` box |
| one option of `uiRadiobutton` | the `<input>` of that option | the `<label>` of that option |

So `aria-label`, `id`, `name`, `required`, `onfocus` and `onclick` work on a checkbox as on an
`<input>`, a click on its text calls `onclick` once, and `ref` gives the `<input>`. Until
`2.0.0-alpha.56` they went to the outer element: `aria-label` did not name the field, `name` was not
submitted, and `onclick` ran twice for a click on the text.

`title` is on the outermost element so that the browser shows it wherever the pointer is on the
component, also on the text of a checkbox or of a radio option (in `2.0.0-alpha.57` it was on the
`<input>` and showed on the box or circle only). It does not name or describe a field that has a
text. **Name a checkbox without text, a slider and a color field with `aria-label`**, and give a
description that a screen reader should read as `aria-description`; both go to the field.

- When a group of radio buttons and one of its options both have the same handler, both are called,
  the group's first. An option can be `disabled` by itself; a disabled group disables all of them.
- `hidden` and `inert` are attributes, so they affect the field only. To hide the whole component,
  do not draw it.
- A click on the text of a checkbox is a click on its `<label>`, which the browser follows with a
  click on the `<input>`. `ev.stopPropagation()` in `onclick` stops the second one only; the first
  still reaches the elements around the checkbox, as with any `<label>`. To keep a row's `onclick`
  out of it, put the checkbox in an element that stops the click:
  `div({ onclick: (ev) => ev.stopPropagation() }, uiCheckbox(…))`.

What the component itself decides always wins over what you pass (`type`, `checked`, …).
Your `class` is added to the component's own (`mergeClass`). `tag` is not a
prop: an object with a string `tag` is an element node (§1.1).
In TypeScript, the props of a component are its own props plus `AttrsOf<K>` (§1.3) of the element
that receives the extra props: `UiButtonProps` has the attributes of a `<button>`, `UiPanelProps`
those of a `<section>`. Anything else is an error, so `uiButton({ varient: 'primary' })` and
`uiButton({ disabeld: true })` are caught (`2.0.0-alpha.42`; before, the props types accepted any
key with any value).

### 10.6 Stateful — `createUiTweakPanel`

Also a part (§6). Builds a parameter panel from a `data` object in three
tiers: `data` alone infers a row per property from its runtime type (Tier 1); `keys`
overrides individual rows or folders by property name (Tier 2); `rows`/a folder's
`keys[k].rows` append hand-built `RicNode`s (Tier 3).

```js
const app = createApp(
  '#app',
  {
    params: { size: 10, shadow: { blur: 4, color: '#000000' } },
    tweak: createUiTweakPanel({ title: 'Parameters', data: (s) => s.params }),
  },
  (s) => s.tweak(),
);
```

Props: `title`, `data`, `keys`, `rows`, `width`, `style`, `class`, `openFolders`,
`onOpenFoldersChange(next, detail)`; it takes no children. `data` read from the state is given as a
function (§6, rule 3), so each draw shows the object the state holds then — also after the app
has replaced it (`app.params = loaded`).

#### FACT: `keys[k].get`/`set` — rows that don't read/write `data`

A `keys` entry may carry `get?: () => unknown` and/or `set?: (v: unknown) => void`. When
either is present, that row's value comes from `get()` (not `data[k]`) and writes go to
`set()` (not `data[k] = v`) — `data[k]` is never touched for that row. This is how you
expose a value that doesn't live in `data` at all (e.g. a center distance derived from a
module/teeth pair): give `keys` an entry for a property name that doesn't exist in `data`,
with a `get`. Rows declared this way (key present in `keys`, absent from `data`) render
*after* all of `data`'s own rows, in the order they appear in `keys`. If `get` (or `set`)
throws, `createUiTweakPanel` logs `console.error` and continues rendering (`get` falls back
to `undefined` for that render) — a broken hook degrades one row, it does not break the
panel. A `get` of a row inside a closed folder is not called (`2.0.0-alpha.54`, §10.3 closed
content); it is called at each draw while the folder is open.

#### FACT: `keys[k].rows` — per-folder Tier 3

A folder-shaped `keys` entry (the property's value is a plain object) may also carry its
own `rows: RicNode[]`, appended at the end of that specific folder's body — distinct from
the panel-level `rows` prop, which only ever appends to the very end of the whole panel.
Use this to put a hand-built row (e.g. a "reset this section" button) inside a particular
folder rather than at the panel's outer edge. Like the other rows, they are drawn only while the
folder is open; while it is closed they stay as they were at closing (`2.0.0-alpha.54`).

#### FACT: a folder is a `<button aria-expanded>` + `<div role=region inert>`, not `<details>` (v1→v2 parity audit #15)

v1's `ui_tweak.js` rendered a folder as a native `<details>`/`<summary>` pair. v2 renders
`tweak-folder-header` as a `<button aria-expanded aria-controls>` and `tweak-folder-body`
as a `<div role="region">` that carries `inert` while closed (matching the same
open/close-state pattern as `createUiAccordion`, §10.3.3; the `inert` vs `hidden` FACT is in
§10.3.3b — through `2.0.0-alpha.22` the body carried `hidden`, which had no effect). Functionally
these are equivalent for click-to-toggle and for screen readers, but `<details>` carries one
behavior v2's markup doesn't reproduce: a browser's in-page find (Ctrl+F) can automatically
expand a closed `<details>` to reveal a match inside it (browsers that support it treat
`<details>` specially for this purpose); a closed folder body is not revealed by in-page find,
same as any other collapsed content. No consumer has reported this as a problem in practice.
Re-examine if a consumer requests find-in-page support for closed tweak folders — the fix
would be `hidden="until-found"` (the modern hidden-content-that-find-can-reveal attribute,
which would have to replace `inert` for the closed state) rather than reverting to
`<details>`, since `<details>` doesn't compose with the folder's own
`aria-expanded`/animation model as cleanly.

#### FACT: `keys[k].summary` — a one-line summary on a closed folder (2.0.0-alpha.23)

A folder-shaped `keys` entry may carry `summary?: string | RicNode`. While the folder is
**closed**, the header renders it between the label and the chevron:
`<span class="ric-tweak-folder__summary" aria-hidden="true">`.
It is not rendered while the folder is open, nor when `summary` is `null`/`undefined`/`''`;
on a leaf row (a non-folder `keys` entry) it is ignored. Layout: the label keeps its natural
width, and the summary takes all the remaining header width left-aligned (`white-space:
nowrap`, `overflow: hidden`, `text-overflow: ellipsis`), so a long summary is clipped with an
ellipsis while the label and the chevron stay fully visible. It is `aria-hidden` because it
duplicates information that is available once the folder is opened — it does not become part of
the header button's accessible name.
The header, with its summary, is drawn with the state of every draw also while the folder is
closed (the rows are not, §10.3 closed content).

#### FACT: which folders are open

Folders follow §6 and §10.3.3a: `openFolders` is the array of the paths of the open folders (by
default `[]`, every folder closed), and `onOpenFoldersChange(next, { path })` reports a press on a
folder header. A path is the dot-joined key chain, the same as in `data-ricdom-tweak-key` below:

```js
// the panel keeps it
tweak: createUiTweakPanel({ data: (s) => s.params, openFolders: ['shadow', 'shadow.color'] }),

// it follows your state
tweak: createUiTweakPanel({
  data: (s) => s.params,
  openFolders: (s) => s.folders,
  onOpenFoldersChange: (next) => { app.folders = next; },
}),
```

From outside: `s.tweak.openFolders = []` closes every folder, `s.tweak.openFolders`
reads the array.

#### FACT: every folder carries `data-ricdom-tweak-key` (2.0.0-alpha.23)

The folder container (`div.ric-tweak-folder`) now carries
`data-ricdom-tweak-key="<path>"` with the same dot-joined key chain as a leaf row
(`"outer.inner"` for a folder nested one level deep) — and the same path `openFolders`/`onOpenFoldersChange`
use. A folder and a leaf row can be told apart by their class (`ric-tweak-folder` vs
`ric-tweak-row`); `[data-ricdom-tweak-key="x"] > .ric-tweak-folder__header` reaches a folder's
header. A folder nested in a folder that was never opened is not in the page (`2.0.0-alpha.54`).

#### FACT: every leaf row is a `.ric-tweak-row` with `data-ricdom-tweak-key`

Every leaf row (number/range/checkbox/text/select/radiobutton/color, and the `get`/`set`
computed rows above) has its outer container marked with the class `ric-tweak-row` and
`data-ricdom-tweak-key="<path>"`, where `<path>` is the dot-joined key chain from the
panel's root (`"outer.inner"` for a property nested one folder deep) — a stable hook for
E2E tests or custom CSS that doesn't depend on row order or DOM structure. The checkbox row
is the one exception to the usual row shape: because `uiCheckbox` renders its own
`<label>` internally, the checkbox row has no separate `.ric-tweak-row__label` `<span>`
(every other row type does) — the role/key attributes are still present on its container.
A row inside a folder that was never opened is not in the page (`2.0.0-alpha.54`); open the
folder (and its parent folders) first.

#### FACT: when a number row writes to `data` (2.0.0-alpha.56)

- `data` changes only when the user types: every readable number that is typed goes into `data`
  at once, also one outside `min` / `max`. When the user then leaves the field, the value is put
  inside `min` / `max`. Touching a field without typing never changes the value.
- On leaving, the field shows the current value of `data`. So an empty field or a lone `-` goes
  back to the last number that was typed, and a row without a `set` shows its computed value.
- A value that is not a finite number (`undefined`, `null`, `NaN`, `''`) shows as an empty field,
  not as `0`.
- Going to another window or tab, or out of the `<iframe>`, is not leaving the field: nothing is
  written, and typing goes on where it was. (The browser sends a `blur` then too, but
  `document.activeElement` is still the field. A handler of your own that commits on `blur` needs
  the same check.)
- Rows have a `key` made from their path, so a row that appears or disappears while the user is
  typing does not move the typing into another row.
- If the field disappears while the user is in it (its row goes away, `unmount`), the last number
  typed stays in `data` as it was typed, also outside `min` / `max`.

---

## 11. Class names

**The outermost element of a component has the class `.ric-<name>`**, where the name is that of the
function without `ui`, `createUi` or `create`: `uiButton` → `.ric-button`, `createUiTweakPanel` →
`.ric-tweak-panel`, `createMenu` → `.ric-menu`. An element inside it is `__name`; a kind or a state is
`--name`. (`uiRadiobutton` is two elements: the group `.ric-radiogroup` and one `.ric-radio` for each
option.)

The names in this table are part of the API: CSS and tests can rely on them, and a change is listed in
the changelog as breaking.

| Component | Classes |
|---|---|
| `uiButton` | `ric-button` (`--primary` `--ghost` `--link`) |
| `uiInput`, `uiTextarea`, `uiSelect`, `uiColor`, `uiSeparator`, `uiProgress` | `ric-input`, `ric-textarea`, `ric-select`, `ric-color`, `ric-separator`, `ric-progress` |
| `uiCheckbox` | `ric-checkbox` (`--disabled`) |
| `uiRadiobutton` | `ric-radiogroup`; each option `ric-radio` (`--disabled`), `ric-radio__label` |
| `uiRange` | `ric-range`, `ric-range__value` |
| `uiText`, `uiIcon` | `ric-text` (`--muted` `--title` `--label`), `ric-icon` (`--spin`) |
| `uiCol`, `uiRow`, `uiGrid`, `uiPanel` | `ric-col`, `ric-row`, `ric-grid`, `ric-panel` (`--row`) |
| `uiMdPre`, `uiCodePre` | `ric-md-pre`, `ric-code-pre` |
| `createUiScrollPane`, `createUiCollapseBox` | `ric-scroll-pane`, `ric-collapse-box` (`--open` `--horizontal` `--both`) |
| `createUiSplitter` | `ric-splitter` (`--horizontal` `--vertical` `--collapsed`), `__side` (`--collapsed`), `__main`, `__divider`, `__toggle` |
| `createUiTabs` | `ric-tabs` (`--pill`), `__bar`, `__tab` (`--active`), `__panel` |
| `createUiAccordion` | `ric-accordion`, `__item`, `__header` (`--open`), `__title`, `__body` (`--open`) |
| `createUiTweakPanel` | `ric-tweak-panel`, `ric-tweak-panel__title`; a row `ric-tweak-row`, `ric-tweak-row__label`; a folder `ric-tweak-folder`, `__header` (`--open`), `__label`, `__summary`, `__body` (`--open`) |
| `createUiMdEditor` | `ric-md-editor`, `__input` (the `<textarea>`), `__mirror` |
| `createUiTooltip` | `ric-tooltip` (around the target), `ric-tooltip__popup` (`--open`), the hint |
| `createDialog` | `ric-dialog` (`--open`), `__overlay` (`--open`), `__header`, `__title`, `__close`, `__body`, `__footer` |
| `createMenu` | `ric-menu` (`--open`), `__overlay` (`--open`), `__item`; `ric-menu__sep` is for your own separator (§10.3.1d) |
| `createPopover` | `ric-popover` (`--open`), `__overlay` (`--open`) |
| `createToast` | `ric-toast` (around all messages), `__item` (`--success` `--warning` `--info` `--error`), `__msg`, `__close` |

- **Everything else is internal** and can change in any release: classes that are not in the table
  (`…__body-inner`, `ric-md-pre__…`, `ric-md-…`), how the elements are nested, `z-index` numbers.
  Reach the content of a part by its HTML element (`.ric-md-pre table`), and give your own `class` to
  what you style often.
- The prefixes `ric-` (classes), `--ric-` (CSS variables) and `data-ricdom-` (attributes) are reserved
  for ricdom.
- **Attributes that are part of the API**: `data-ricdom-role="portal"` on the container of the floating
  parts (§7) and `data-ricdom-role="styles"` on the injected `<style>` (§9), `data-ricdom-theme` (§8),
  `data-ricdom-tweak-key` (§10.6). Until `2.0.0-alpha.56` every component also carried a
  `data-ricdom-role` (`button`, `dialog-title`, …), a second name for the same element, sometimes a
  different one (`tooltip` was the hint, `.ric-tooltip` is the element around the target). The
  changelog of `2.0.0-alpha.57` has the table from roles to classes.

---

## 12. Icons

An icon is data, not markup: `{ v?: string; s?: number | null; p?: string | string[] }`
(`v` = viewBox, default `'0 0 24 24'`; `s` = stroke width, omitted → 2, a number → that
width, `null` → filled/no-stroke mode; `p` = one or more SVG path `d` strings).
`uiIcon(descriptor, props?)` (`ricdom/ui`) turns a descriptor into an `<svg>` `RicNode` —
`size` (without it the icon is 1em wide and, with `ricdom-ui.css`, one line high (`1lh`), so an
icon-only button is as high as a button with text; with it, the width is `size` and the height at
least `size`. Up to `2.0.0-alpha.54` the default was `1em` × `1em` with
`vertical-align: -0.125em` inline), `label` (present →
`role="img"` + `aria-label`; absent → `aria-hidden="true"` for a purely decorative icon
next to text), `spin` (adds a CSS spin animation), `strokeWidth` (overrides
`descriptor.s`). Icon color always follows `currentColor`.

### FACT: never hand-write a descriptor's `p` value

Path data is opaque, dense, and easy to get subtly wrong in a way that renders "close
enough to look right" while missing a sub-path — this has shipped broken icons in
practice. Get a descriptor one of two ways:

- `import { check, chevronDown, /* … */ } from 'ricdom/icons'` — 36 bundled descriptors as
  individual named exports (tree-shakable: importing one does not pull in the other 35).
  `ICON_NAMES` maps the camelCase export name back to Lucide's original kebab-case name;
  `ICONS_BY_NAME` maps kebab-case → descriptor.
- `npx ricdom-icon <name> [--json] [--search TERM] [--names]` — returns a bundled
  descriptor instantly, or fetches and converts one from Lucide if not bundled. Paste the
  output directly into your own code; nothing has to be imported from `ricdom/icons`. This
  is also how `ricdom/icons` itself is generated/verified.
  - In a project that has ricdom installed, `npx ricdom-icon` runs the installed copy.
  - Anywhere else, name the package: `npx --package=ricdom@alpha ricdom-icon <name>`.
    **FACT**: without ricdom installed, a bare `npx ricdom-icon` makes npm look for a
    separate package called `ricdom-icon`. That name is not ricdom's; the command ships
    inside the `ricdom` package.

`ricdom/icons` also exports `svgToDescriptor(svg)`, converting an arbitrary SVG string's
`circle`/`rect`/`polygon`/`line`/`ellipse`/`path` shapes into a single descriptor's path
data — the tool behind both the bundled set and the CLI's Lucide conversion.

`ricdom/icons` has **zero runtime dependency** on `ricdom` or `ricdom/ui` (data-only
package) and ships no IIFE build — a no-bundler consumer is expected to use the CLI and
paste the resulting literal directly into their own code, rather than adding another
`<script>` tag for 36 icons they mostly won't use.

Of the 36 bundled icons, 23 derive from Feather (MIT license), 5 from Lucide (ISC license),
and 8 are original to this project. The chevron drawn by `createUiAccordion` and `createUiTweakPanel`
is Feather's `chevron-down`. `THIRD_PARTY_NOTICES.md` lists the origin of each icon (and how it
was checked) and has the full license texts. The output of `npx ricdom-icon` starts with a
notice comment when it holds at least one icon from Feather or Lucide, bundled or fetched.

---

## 13. `ricdom/md-editor` (opt-in subpath)

`createUiMdEditor()` is a "`uiTextarea` with Markdown syntax colors". The element the user types in
is a real `<textarea>`: every attribute and event you give (`ref`, `placeholder`, `onkeydown`,
`onpaste`, `ondrop`, `spellcheck`, …) and `autoResize` land on it, `app.refs.get(ref)` resolves to it,
and the caret, IME composition, undo history, spellcheck, and screen-reader behavior are
all the browser's native textarea behavior, untouched. `class`, `style` and `title` go to the box
around it (§10.5).

Added as a **separate subpath** (`import { createUiMdEditor } from 'ricdom/md-editor'`), not
as part of `ricdom/ui` — a consumer who never imports it pays nothing: `ricdom/ui`'s own
bundle (`dist/ricdom-ui.iife.min.js`) does not contain `createUiMdEditor`/`tokenizeMarkdown`
(verified by grepping the built bundle). It ships its own IIFE
(`dist/ricdom-md-editor.iife.min.js`, `globalName: ricdomMdEditor`) that is self-contained
at the JS level (it bundles its own copy of `uiTextarea` and the shared `ricdom/ui`
internal helpers it needs) — but its component's CSS (`.ric-md-editor*`, `.ric-md-*` token
classes) lives in the single `ricdom-ui.css` stylesheet (§9), per the "CSS ships as one
file" policy, so a consumer still needs `ricdom-ui.css` loaded for it to look like
anything.

It is a part like `createUiScrollPane` — place it on the first level of the app's state (§6):

```js
const app = createApp(
  '#app',
  {
    md: createUiMdEditor({ value: '# Title' }),
  },
  (s) => s.md(),
);

app.md.value;          // the text now
app.md.value = '';     // changes it
```

- **`value` belongs to the part, like `value` of tabs** (`2.0.0-alpha.57`): what the user types is
  stored in it, and `onValueChange(next, { reason })` reports it (`'user'`, or `'api'` for an
  assignment, §6, rule 4). To keep the text in your state instead:
  `value: (s) => s.body, onValueChange: (next) => { app.body = next; }`. `oninput` is still an event
  of the `<textarea>`; it is called after `value` has changed. Until `2.0.0-alpha.56` the part did
  not store the text, and `oninput` had to copy it into the state.
- **While the field has the focus, a render does not write its text** (§2, the editing guard), so an
  assignment to `value` shows when the focus leaves, as in `uiTextarea`. This is also why a render
  during an IME composition does not break it.
- It takes no children. Props it does not know go to the `<textarea>`, so an unknown name is
  not reported by the development build (§6).
- **One editor per document, number not known in advance**: use computed keys,
  `app['editor-' + id] = createUiMdEditor({ … })`, drawn with `s['editor-' + id]()`, and
  `delete app['editor-' + id]` when the document is closed (§6, rule 1).

### Mechanism: a transparent textarea over a colored mirror

The rendered tree is as follows. The mirror is there when `highlight` is not `'none'` and the value
is under the size cap (see below):

```
div.ric-md-editor[data-ricdom-md-editor-id]  (+ your class and style)
├── textarea.ric-textarea.ric-md-editor__input  (+ your attributes)
└── pre.ric-md-editor__mirror[aria-hidden=true][island]
```

The `<pre>` mirror sits behind the `<textarea>` (absolute-positioned; the `<textarea>` has
`z-index: 1`) and renders the same text with `<span class="ric-md-*">` wrapping each colored
region. While there is a mirror, the text and the background of the `<textarea>` are transparent
(`-webkit-text-fill-color`), so only its caret and native selection highlight are visible — the
colored text you see is entirely the mirror underneath. The mirror is `island: true`, so `ricdom`'s own diff/patch
never touches its children; `createUiMdEditor` owns and rebuilds that DOM directly.

### Props table (in addition to every `uiTextarea` prop)

| Key | Type | Meaning |
| --- | --- | --- |
| `value` | `string` | Default `''`. The text (above) |
| `onValueChange` | `(next, { reason }) => void` | Called when `value` changes |
| `highlight` | `'markdown' \| 'none'` | Default `'markdown'`. `'none'`: no colors — see the FACT below |
| `maxHighlightLength` | `number` | Default `200_000`. Longer texts are not colored — see the FACT below |

`wrapperClass` and `wrapperStyle` were removed in `2.0.0-alpha.57`: `class` and `style` do what they
did. CSS for the `<textarea>` itself is written from the box: `.my-editor textarea { … }`.

The box is a flex column. Without a height of its own it is as high as the `<textarea>` (`rows`,
`autoResize`); with one (`style: { height: '240px' }`, or as a flex item) the `<textarea>` fills it.

### FACT: without colors there is no mirror, and nothing else changes

With `highlight: 'none'`, and while `value` is longer than `maxHighlightLength` (default `200_000`),
the mirror is not drawn and the text of the `<textarea>` is not transparent. The box, your `class`
and `style`, and the `<textarea>` element are the same, so the focus, the caret and a composition
survive when a text grows past the limit or an app switches `highlight` (`2.0.0-alpha.57`; until then
both drew a bare `uiTextarea` without the box, a new element).

The limit is there because tokenizing the text and rebuilding the mirror is O(document size) work
done synchronously on every keystroke.

### Sync triggers

The mirror is kept in sync with the textarea's value, scroll position, and layout at these
points:

- **`input`**: rebuilds the mirror synchronously from `event.target.value`, then stores `value`
  and calls `onValueChange`, then your own `oninput` (if given).
- **`compositionend`**: rebuilds the mirror again as a safety net. Not strictly required for
  Chromium (which already fires `input` events during IME composition, so the mirror
  already tracks composing text) — see the IME FACT below. Wired via
  `textarea.addEventListener('compositionend', …)`, **not** an `oncompositionend` prop —
  browsers have no IDL handler attribute for this event, so a prop-based `on*` assignment
  would silently never fire (§2's core FACT on this).
- **`scroll`**: copies `scrollTop`/`scrollLeft` onto the mirror, before calling your own
  `onscroll` (if given).
- **After every render this instance was called in**: schedules a layout re-sync via the
  same rAF + 200ms `setTimeout` backstop double-up used by `createUiScrollPane` (§10.3.3) —
  whichever fires first wins, so this still works in a hidden/throttled window where rAF
  doesn't fire.
- **When the editor's elements are created again** (the same part drawn in another place, or not drawn
  for a while and then drawn again): the new mirror is filled at the next sync, also when the text did not
  change. Fixed in `2.0.0-alpha.43`: before, only the text was compared, the new mirror stayed empty, and
  because the textarea's own text is transparent the editor looked blank until the next keystroke.
- **`ResizeObserver`** on the textarea itself (attached on first sync, disconnected in
  `dispose()`): re-runs the layout sync whenever the textarea's own box size changes (a
  splitter drag, dragging its native `resize: vertical` handle, or any other layout change
  that isn't a `render` call).

### FACT: the mirror copies the textarea's computed font metrics — your CSS is honored

Each layout sync copies `font-family`/`font-size`/`font-weight`/`font-style`/`line-height`/
`letter-spacing`/`word-spacing`/`tab-size`/`text-indent`/padding (4 sides)/border-width (4
sides, applied as a transparent border so the box math matches)/`text-align`/`direction`/
`overflow-wrap` from the textarea's `getComputedStyle()` onto the mirror, and sets the
mirror's `width`/`height` from the textarea's `clientWidth`/`clientHeight` (plus
horizontal/vertical border widths) — the textarea's own scrollbar gutter is excluded from
the mirror's wrap width this way. Any CSS you apply to the textarea (a `style` prop, a
class targeting `.ric-md-editor__input`, a page-level font override) therefore reaches the
mirror automatically; there is nothing to configure separately for the mirror's own
appearance.

### FACT: the mirror is always `box-sizing: border-box`, regardless of the textarea's own box-sizing

The textarea's own `box-sizing` is **not** copied to the mirror — the mirror is always
forced to `box-sizing: border-box` (both in `MD_EDITOR_CSS`, as a static default, and by
`applyLayout` on every sync, which wins). The textarea itself is `border-box` by default
(`.ric-textarea`, §10.1), and your CSS may set it back to `content-box`; the mirror does not
follow that. With the mirror pinned to `border-box`, its
declared `width` (`textarea.clientWidth` + horizontal border) minus its padding and border
always equals `textarea.clientWidth` minus its padding — which is the textarea's actual
content width, in either box-sizing mode (`clientWidth` itself is defined as "content +
padding," independent of `box-sizing`). Copying the textarea's own `box-sizing` onto the
mirror instead (an earlier bug, since fixed) breaks this identity specifically in the
common `content-box` case: the mirror's declared width would then equal its own content
width directly, over-counting by exactly the horizontal padding — a real-page measurement
of it showed the mirror's content area 29px wider than the textarea's for a 14px `--ric-
pad-x`, enough to make `mirror.scrollHeight` diverge from `textarea.scrollHeight` on
wrapped multi-line content.

### FACT: highlighting never changes glyph widths — this is why `**strong**` isn't bold

Every `.ric-md-*` token class (`cssTemplates.ts`'s `MD_EDITOR_CSS`) uses only `color`,
`background-color`, `text-decoration`, `text-shadow`, `opacity`, and `border-radius` —
never `font-weight`/`font-style`/`font-family`/`font-size`/`letter-spacing`/`padding`. If a
token's color class changed how wide its characters render, the mirror's line-wrapping
would diverge from the textarea's (they share the same width and font metrics, per the FACT
above, specifically so wrapping stays in lockstep) — a 1px divergence there is enough to
misalign the highlighted text under the caret. `**strong**` is therefore rendered with
`text-shadow: 0 0 0.6px currentColor` (a same-width "fake bold" effect) rather than a real
`font-weight` change.

### FACT: IME composition — no special freezing, `input` fires during composition

Chromium fires `input` events while an IME composition is still in progress (not only on
`compositionend`), so the mirror already tracks composing text through the ordinary
`input`-triggered sync — `createUiMdEditor` does not add any composition-specific freezing or
buffering logic. The `compositionend` handler exists only as a cheap extra safety net (one
more synchronous rebuild once composition finishes), matching `uiTextarea`'s own existing
IME caveat (§10.1) about controlled `value`/`oninput` and IME confirmation timing. As
documented in §2's core FACT on `on*` handling, this handler is wired with
`textarea.addEventListener('compositionend', …)` — not an `oncompositionend` prop —
because browsers expose no IDL handler attribute for this event; a consumer-supplied
`oncompositionend` prop would still land on the textarea like any other prop, but (per that
same FACT) would never actually fire.

### `tokenizeMarkdown(src)` (exported, pure, no DOM)

```ts
interface MdToken { text: string; cls: string | null; lang?: string | null; fenceBody?: boolean }
const tokenizeMarkdown: (src: string) => MdToken[]
```

A practical, line-based Markdown subset (front matter, ATX headings, fenced code with a
language hint, blockquotes, bulleted/ordered/task lists, tables, horizontal rules, inline
`code`/`**strong**`/`*em*`/`~~strike~~`/links/images/autolinks/raw HTML tags) — not full
CommonMark. **Invariant**: `tokens.map(t => t.text).join('') === src` for every input,
including unterminated fences/emphasis, CRLF, tabs, and astral characters — a token with
`cls: null` is untouched plain text, never a dropped or rewritten character. This is what
lets the mirror be built purely from `createTextNode`/`createElement` (no `innerHTML`,
except the one exception below) while staying byte-identical to the textarea's value.

Fenced code bodies with a language hint are run through `window.hljs.highlight(code, {
language })` if `window.hljs` exists (the same optional integration as `uiCodePre`/`uiMdPre`,
§10.4) — this is the one place `innerHTML` is used, on that single `<span>`. Unlike
`uiMdPre`/`uiCodePre`, **`createUiMdEditor` never warns when `hljs` is missing** — plain,
un-highlighted color is the expected default here (a Markdown-colored textarea is still
useful without a syntax-highlighting library loaded), not a degraded state worth flagging.
*(2.0.0-alpha.17)* Because of this asymmetry, an app using both `uiMdPre`/`uiCodePre` and
`createUiMdEditor` together (e.g. a live Markdown preview next to the editor) can end up with
colored fences in the preview but plain ones in the editor if the `hljs` `<script>` loads
*after* `createUiMdEditor`'s first render: `uiMdPre`/`uiCodePre` are plain functions
re-evaluated on every render, so they pick up `window.hljs` the next time anything triggers
a re-render regardless of whether the Markdown text itself changed, but the mirror only
re-tokenizes on a discrete trigger (`input`/`compositionend`/an actual value change caught
by the layout re-sync) — if the text hasn't changed since `hljs` became available, the fence
stays in its original plain-color tokenization until the user types again. Load the `hljs`
script before both components render to avoid the mismatch entirely.



### Colors (`2.0.0-alpha.55`)

The colors of the editor are made from the theme's variables (§8), so they follow every palette:
headings and links are the accent color made readable (§8), `**strong**` and `*em*` are
`--ric-color-warning` mixed with the text color, markers, URLs, quotes and the metadata are
`--ric-color-fg-muted`, and code has the text color at 8% behind it. Up to `2.0.0-alpha.54` each
palette had eight `--ric-md-*` variables (`--ric-md-heading`, `--ric-md-emphasis`, `--ric-md-link`,
`--ric-md-url`, `--ric-md-code-bg`, `--ric-md-quote`, `--ric-md-marker`, `--ric-md-meta`); they are
gone.

---

## 14. What stays compatible

From `2.0.0` on, a change to one of these is a breaking change (a new major version):

- the import paths `ricdom`, `ricdom/ui`, `ricdom/ui.css`, `ricdom/md-editor` and `ricdom/icons`,
  the functions and types they export, and the props, methods and events of the components;
- the files that a page loads from `dist/`: `ricdom.iife.min.js`, `ricdom-ui.iife.min.js`,
  `ricdom-md-editor.iife.min.js` (and the same names without `.min`, the development builds) and
  `ricdom-ui.css`, and the globals `ricdom`, `ricdomUI` and `ricdomMdEditor`;
- the names and the meaning of the CSS variables and of the palettes in §8;
- the class names and the attributes listed in §11.

Not covered: everything marked internal in §11, the exact colors, spacing and sizes of the default
look, the wording of warnings, and the size of the files. Code that relies on an error the
development build reports is not covered either.
