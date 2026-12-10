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
- [6. `use()` and the component contract](#6-use-and-the-component-contract)
- [7. Portals](#7-portals)
- [8. Themes](#8-themes)
- [9. CSS distribution](#9-css-distribution)
- [10. Components](#10-components)
- [11. `data-ricdom-role` registry](#11-data-ricdom-role-registry)
- [12. Icons](#12-icons)
- [13. `ricdom/md-editor` (opt-in subpath)](#13-ricdommd-editor-opt-in-subpath)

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
| `class` | `string \| string[] \| Record<string, boolean>` | Concatenated / filtered into a class list |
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
- A part that takes no children does not need it: a plain function that returns a node is enough.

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
via `app.refs.get(name)` (§5) in a `setup`/effect-style callback, or from inside a
stateful `use()` part that already holds a reference to its own DOM node. `ricdom/md-
editor`'s `createMdEditor` (§13) is the in-tree example: it needs a `compositionend`
safety net for its mirror sync and does so via `textarea.addEventListener('compositionend',
handler)`, attached/detached whenever the observed `<textarea>` element changes (the same
place its `ResizeObserver` is attached) — not via an `oncompositionend` prop.

### FACT: a function value on a non-`on*` key is never set as an attribute (2.0.0-alpha.15)

A key that is not one of `DOM_PROPERTY_KEYS` and does not match the event-handler pattern
(`/^on[a-z]/`) but receives a `function` value is **never** stringified into the DOM via
`setAttribute` — the attribute is simply not set (existing behavior for other keys, e.g.
`null`/`undefined`, is unaffected). This is a deliberate guard, not a stringification
edge case: a function is never a meaningful HTML attribute value, so a caller who reaches
this path almost certainly mistyped an event-handler or component-prop name (the reported
case: v1's snake_case `transform_image_src` instead of v2's camelCase
`transformImageSrc`; note that `on_resize_end` also lands here, since it fails
`/^on[a-z]/`). In a dev build (`isDevMode()`/`bakedDevMode`, §3.3), this fires
`console.warn` once per attribute key (deduped across renders, not per element) naming the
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

#### FACT: which elements a render takes out of the document (`2.0.0-alpha.44`)

Moving a DOM node (`insertBefore`) takes it out of the document for a moment. The element stays
the same object, but the browser resets what depends on being connected: the scroll position of
the element and of everything in it goes back to 0, focus is dropped (ricdom puts it back, see
the next FACT), a text composition (IME) in progress is committed, an `<iframe>` reloads and a
CSS animation restarts. So it matters which nodes a render moves:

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
browser resets on a move regardless of focus: an `<iframe>` reloads and a CSS animation
restarts. The events of the move also still happen: in Chromium the element gets `blur` /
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

`createApp(target, state, render)` wraps `state` in a **shallow** `Proxy` (one level deep,
plus one more for object-valued top-level properties):

```
state.count = 1            // tracked → triggers a render
state.user.name = 'x'       // tracked → user itself is a Proxy'd child, its set trap fires
state.user.address.city = 'x' // NOT tracked → nothing renders
```

Arrays are not tracked inside: `state.list.push(x)` and `state.list[0] = x` render nothing;
`state.list = [...state.list, x]` does. `Map`, `Set`, `Date`, DOM elements and other built-in objects
are stored as they are: their methods work, and a change made through them is not tracked, so
replace the value (`state.picked = new Set(state.picked).add(id)`). Until `2.0.0-alpha.41` calling a
method of one, such as `state.picked.has(id)`, threw a `TypeError`. An instance of your own class is
tracked like a plain object, one level deep. Assigning a property always schedules a render, also
when the value is the same.

### Canon: shallow-copy replacement

To change something two or more levels deep, replace the shallow-copied parent:

```js
app.user = { ...app.user, address: { ...app.user.address, city: 'x' } };
```

This is the one and only supported pattern for deep updates — there is no `watch()` /
`effect()` helper and no deep-Proxy mode. It keeps the reactivity system's cost bounded
regardless of state shape, and keeps "why didn't this re-render" answerable by one rule.

### Dev-mode warning for untracked deep assignment

In a non-production build, reading a nested object through the reactive state returns it
wrapped in a second, read-only-style Proxy that detects any `set`/`deleteProperty` reached
through it, then still performs the assignment (so dev and production observe the same
final data — dev additionally may warn, later, once it is clear the assignment was never
picked up by a render).

**The warning is deferred to the end of the task, not fired at the moment of assignment
(2.0.0-alpha.11, changed from firing immediately).** v1's own documented pattern for a deep
update is to write into the nested object in place and *then* trigger the render that will
pick it up, by touching something tracked afterward:

```js
app.pages[0].page.width = 1;   // deep write — not tracked by itself
app.pages = [...app.pages];    // trigger — the render this schedules re-reads the whole
                                // state tree, so the deep write above reaches the screen
                                // through it regardless of whether it was itself "tracked"
```

Warning at the moment of the first line fires on every single instance of this
canon-compliant pattern — which is what 2.0.0-alpha.10 and earlier did, surfaced by a pilot
whose codebase had several dozen call sites in this exact shape, firing hundreds of runtime
warnings and drowning out the one case the warning exists to catch: a deep assignment that
truly never gets picked up because nothing tracked is ever touched afterward.

The fix: a deep `set`/`deleteProperty`/array-mutating-method call no longer calls
`console.warn` immediately. It records the path in a small per-`createApp` pending set and
schedules one `queueMicrotask` flush. Anything that means "the render will pick this up" —
a tracked top-level or one-level-deep assignment (i.e. anything that calls `notify`), or an
explicit synchronous `renderNow()` — clears the entire pending set before that microtask
runs. Only entries still pending when the microtask actually runs (meaning nothing in the
same task ever triggered a render) produce a `console.warn`, one per distinct path
(repeated assignments to the same path within the task collapse into a single warning).

**FACT — the clear is unconditional: any top-level trigger in the same task discards the
whole pending set, regardless of path.** The pending set holds paths, but what clears it does
not consult them — *any* tracked top-level assignment, *any* one-level-deep assignment, or
`renderNow()`, no matter which key it touches, discards every pending entry. This is correct
rather than a loophole: a render re-reads the entire state tree regardless of what triggered
it, so even an unrelated top-level write still carries the deep change to the screen. This is
what a consumer pattern like `mutate(() => { app.pages[0].page.width = 1; }); app.render_tick++`
(bumping an unrelated tracked counter purely to trigger a render after a batch of deep writes)
relies on — `render_tick` has nothing to do with `pages`, and the warning still stays silent.

**FACT — an `await` between the deep write and the trigger defeats this.**
`queueMicrotask` callbacks run as soon as the current task finishes, which is before the
continuation after an `await` runs:

```js
app.pages[0].page.width = 1;
await something();             // the pending flush already ran here — too late
app.pages = [...app.pages];    // this trigger no longer has anything to clear; the
                                // warning already fired
```

This still warns, and that is intentional rather than a gap in the deferral: state left
half-updated across an `await` is a real staleness window in its own right (a render
triggered by something else between the two lines above would see the old value), and the
warning is incidentally also catching that.

Arrays are a separate axis from this and the two halves must not be conflated:

- **Tracking (render scheduling): arrays are never tracked, at any depth** (matches v1,
  unchanged by 2.0.0-alpha.11 below). `state.list.push(x)` never schedules a render, no
  matter how the array was reached. Replacing the array is the one supported pattern —
  `app.list = [...app.list, x]` — because it is an ordinary top-level (or one-level-deep)
  assignment and is tracked like any other.
- **Dev warning: arrays ARE wrapped, from the first level down (2.0.0-alpha.11)**. Before
  2.0.0-alpha.11, the same code path that wraps nested objects for the warning above skipped
  arrays entirely, which meant any assignment reached through an array element — the shape
  most list-like state takes (`state.pages[0].page.width = 1`, `state.items[i].x = 1`) —
  was invisible to the dev warning at any depth, even though it was exactly as untracked as
  the plain-object case the warning exists to catch. Reading an array through reactive state
  in dev now returns a read-only-style Proxy of it (`Array.isArray()` still reports `true`,
  since it's a Proxy *of* the array): element assignment (`arr[0] = x`), `length` assignment,
  and `deleteProperty` warn like the object case; the nine mutating methods
  (`push`/`pop`/`shift`/`unshift`/`splice`/`sort`/`reverse`/`fill`/`copyWithin`) warn once per
  call (not once per element moved internally — the call runs directly against the
  underlying array, bypassing the Proxy's own `set` trap, specifically so `sort()` doesn't
  produce one warning per swap); every non-mutating read (`map`/`filter`/`slice`/`forEach`/
  `find`/`includes`/`indexOf`/`join`/`concat`/`flat`/`entries`/`keys`/`values`/`for...of`/
  `JSON.stringify`/`length` reads) stays silent and returns the same values as production.
  Production (`.iife.min.js`, `__RICDOM_DEV__` baked `false`) is unaffected: arrays read
  from state are the plain, unwrapped array, identical to before this change.

**FACT — a value read through the state cannot be structured-cloned; the object you passed to
`createApp` always can.** `structuredClone()`, `postMessage()`, IndexedDB and Electron's IPC
(`ipcRenderer.invoke`, functions exposed with `contextBridge`) refuse a Proxy with a `DataCloneError`
("An object could not be cloned").

| Read through `s` / `app` | development build | production build |
|---|---|---|
| an object directly in the state (`s.note`) | throws | throws (it is the Proxy that tracks `s.note.title = …`) |
| an array, or anything deeper (`s.list`, `s.list[0]`, `s.note.meta`) | throws (the Proxy behind the warning above) | works |
| a copy made with a spread (`{ ...s.note }`, `[...s.list]`) | throws as soon as it contains an object or array | works |

So code that saves `s.list` over IPC works with `.min.js` and fails with the development build. Two ways work
in both builds:

- read from the original object: `const state = { … }; const app = createApp('#app', state, …);` and then
  `save(state.list)`. That object never contains a Proxy (next paragraph) and always has the current data;
- or make a plain copy: `JSON.parse(JSON.stringify(s.list))` (this loses `Date`, `Map`, `Set` and `undefined`).

Corrected in `2.0.0-alpha.43`: this paragraph said that a spread was enough and that every such call succeeds
in production. Both were wrong, as the table shows (measured in Chromium).

**Invariant — the raw state object never contains a Proxy, in dev or production, no matter
how many times the canon spread pattern above runs.** A value read from state is wrapped in
dev (unchanged from the FACT above), but writing that same value back into state — directly,
or nested inside a fresh object/array built with a spread (`app.pages = [...app.pages]`,
`{ ...app.pages[0], nodes: [...app.pages[0].nodes] }`) — always unwraps it back to the
identical raw value before it is stored, recursively, in both `createApp`'s `state` and
`app.use()`'s parts. dev and production therefore always hold the same underlying data; only
what a *read* returns differs between them. This closes a 2.0.0-alpha.11 regression
(2.0.0-alpha.13, found by a pilot's differential experiment): reading an array through its
dev-mode wrapper and spreading it (the canon pattern itself) fed the wrapper Proxies for its
elements back into a fresh array, which was then stored as-is — after enough repeated spreads
this left the raw state object holding nested Proxies, at which point `structuredClone()` on
the *raw* object (not a value read from it) also started throwing, and further reads
downstream re-wrapped an already-wrapped Proxy instead of the original value. Neither of
those is possible now: writing a value that turns out to be (or to contain) a proxy the
library itself produced always substitutes the original raw value it was wrapping instead,
so the array-replacement canon never leaves anything but plain data behind in `state`.

Which build counts as "dev" depends on the distribution format (2.0.0-alpha.10, fixing a
gap found while auditing the shipped `.iife.min.js`):

- **`dist/ricdom.iife.min.js`** (the production `<script src>` build) has a build-time
  constant `__RICDOM_DEV__` statically inlined to `false`, which removes this entire code
  path by dead-code elimination — it costs nothing in the shipped bundle. Before
  2.0.0-alpha.10, only `process.env.NODE_ENV` was inlined, but the surrounding
  `typeof process === 'undefined'` guards were not — so in a plain browser with no
  `process` global (the primary target of a `<script src>` build), those guards stayed true
  at runtime and the warning code shipped active in "production" despite the intent.
- **`dist/ricdom.iife.js`** (the dev `<script src>` build, alongside the minified one) has
  `__RICDOM_DEV__` inlined to `true`, so the warning is always active — this is the build to
  use locally when you want to see these warnings from a no-bundler `<script>` tag.
- **ESM/CJS** (the `import`/`require` entry points) do not inline `__RICDOM_DEV__`; they
  defer to whatever `process.env.NODE_ENV` your bundler (Vite, webpack, etc.) substitutes,
  matching the convention used by React and other major libraries.
- Loading the ESM build directly with **no bundler** (a plain `<script type="module">` import
  of `dist/index.js`, or from `esm.sh` or another CDN) has neither `__RICDOM_DEV__` nor a `process`
  global, so it falls back to dev mode (warnings on) — the library treats "can't tell" as
  dev mode rather than silently hiding the problem.

### FACT: dev mode costs a Proxy trap per nested read; production costs nothing

In dev mode every nested read through the reactive handle (`app.items[i].field`,
`app.map[key].score`, …) goes through the deep-warning Proxy's `get` trap plus a `WeakMap`
lookup. On a hot loop this is measurable: 40,000 nested reads took ~24ms on the dev IIFE vs
~9.5ms on the production IIFE in a jsdom measurement, and a pilot app (a scanner sorting 800
records every 60s) saw 1–1.8s long tasks when it was unknowingly running the pre-alpha.10
`.iife.min.js` in dev mode (see the paragraph above). Production builds have none of this
code, so: **measure performance against `.iife.min.js`, never against `.iife.js`**, and if a
no-bundler ESM deployment is performance-sensitive, bundle it with `NODE_ENV=production`
instead. A dev-only optimization (e.g. not wrapping reads that happen during `render`) is
deliberately not attempted until a consumer reports the dev build itself becoming unusable.

### `ignore`

A property literally named `ignore` (`state.ignore = {...}`) is never wrapped, never
tracked, and mutating anything under it never schedules a render. Use it for large caches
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

Every render request (a `Proxy` `set`, or `app.use()`'s part calling `host.notify()`) goes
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
  and don't care whether anything was actually pending.
- `app.nextRender()` returns a `Promise<void>` that resolves once the **next scheduled
  render actually completes**. If no render is currently scheduled, the promise never
  resolves — it observes a pending render, it does not force one. Use it in tests/E2E code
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
several `ricdom/ui` components that measure the DOM after opening (popup/dropdown
positioning) account for it internally.

---

## 5. `createApp`

```ts
function createApp<S extends object>(
  target: string | Element,
  state: S,
  render: (state: S) => RicNode,
  options?: { portalTo?: Element; setup?: (app: App<S>) => void },
): App<S>;
```

`render` is a required, separate third argument — not a property placed inside `state` (a
form v1 also supported). This is the only signature; there is no overload. Keeping `render`
out of `state` lets `S` be inferred cleanly from the `state` argument, so the `s` parameter
your `render` callback receives is fully typed with no manual type annotation and no
self-referential generic.

### `options.setup`

`setup(app)` runs **once, immediately before the first render** — after the app and its
portal (§7) exist, but before `render` is called for the first time. Anything registered
with `app.use()` inside `setup` is therefore already attached (has a `Host`) by the time
the first `render` call references it — no placeholder-then-`renderNow()` two-step needed:

```js
let dlg;
const app = createApp(
  '#app',
  {},
  () => [uiButton({ onclick: () => dlg.open() }, 'Open'), dlg({ title: 'Confirm' }, 'Really?')],
  { setup: (a) => { dlg = a.use(createDialog()); } },
);
```

Without `setup`, `render` would have to guard the first call (`dlg ? dlg(...) : null`)
because `createApp` itself performs the first render synchronously, before the line that
calls `app.use()` has had a chance to run — `setup` exists specifically so that placeholder
branch is never necessary. If `setup` throws, the exception is caught, logged via
`console.error`, and the first render proceeds normally (never throws, per project
convention). `setup` is **not** called when `createApp` returns a NOOP app (invalid
`target`/`state`/`render`) — there is no app/portal for it to receive.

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
  state object) — `render`, `renderNow()`/`unmount()` are no-ops, `nextRender()` never
  resolves, and `use()` returns the part unchanged, until the target resolves.
- If the target still cannot be resolved (already past `DOMContentLoaded`, or resolution
  fails after waiting), `createApp` logs `console.error` and returns a **NOOP app**.

### NOOP app

`createApp` never throws. On any invalid argument (`target` not a string/Element, `state`
not an object, `render` not a function) or unresolvable target, it logs a descriptive
`console.error` and returns an object that structurally satisfies `App<S>` — every
property read returns itself, every method call is a no-op that returns itself, every
property write succeeds silently. Calling code can chain `app.count`, `app.renderNow()`,
`app.use(part)` etc. against a NOOP app without adding a branch to check "did this actually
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
| `use(part)` | `<T extends UsePart>(part: T) => T` | See §6. Idempotent — registering the same part object twice is a no-op |
| `unmount()` | `() => void` | Disposes all registered parts, stops the scheduler, clears refs. Nothing renders again after this |
| `refs` | `ReadonlyMap<string, Element>` | Every element with a `ref: 'name'` in the last-rendered tree, keyed by that name; recomputed after each render, **including elements inside the portal** (§7) |

### FACT: `app.render = fn` is a sanctioned two-stage wiring pattern (2.0.0-alpha.8)

Passing `() => null` as `createApp`'s third argument and reassigning `app.render` right
after is not a workaround — it's one of exactly two canon ways to break a circular
dependency between "the handle" and "what it renders" (the other is `options.setup`, §5).
This comes up whenever building the render function needs the `App` handle itself (e.g. a
part built with `app.use(...)` that the render function then calls), which you don't have
until `createApp` returns:

```js
const app = createApp(target, state, () => null); // initial render: nothing yet
const panel = app.use(createTweakPanel());          // now you have the handle
app.render = (s) => panel({ title: 'Params', data: s }); // sanctioned reassignment,
                                                          // renders synchronously right away
```

There is no separate "lenient mode" where omitting `render` (or passing a nullish value)
skips the initial synchronous render — `createApp`'s render argument is required and
called immediately either way (§5, "a **synchronous first render**"); `() => null` is
just an ordinary render function that happens to render nothing yet. Once `app.render` is
reassigned, the next render reflects it, synchronously, same as any other reassignment (see
table above).

### FACT: portal `ref`s are collected in the same render they first appear

`refs` collection runs *after* the portal has been patched for that render (not before),
so a `ref` on an element returned from a stateful component's `renderPortal()` (a dialog
body input, say) is already present in `app.refs` by the time that render's `nextRender()`
promise resolves — there is no "wait one extra render" step. This is what makes
`createFocusWhen` (§10.3.2) usable on the very render a dialog opens.

---

## 6. `use()` and the component contract

Stateful UI components (dialog, popup, toast, tooltip, and the other `ricdom/ui` widgets
that hold internal state or need a place to portal into) must be registered via
`app.use()` before they will do anything:

```js
const dlg = app.use(createDialog());
// render:
[uiButton({ onclick: () => dlg.open() }, 'Open'), dlg({ title: 'Confirm' }, 'Really?')]
```

```ts
interface UsePart {
  attach?: (host: Host) => void;
  dispose?: () => void;
  renderPortal?: () => RicNode;
}
interface Host {
  notify(): void;   // request a render, same scheduler as a state assignment
  portal: Element;   // this app's portal element (§7)
  app: App<any>;      // the app instance this part was registered on
}
```

`app.use(part)` calls `part.attach?.(host)` and returns `part` unchanged (so
`const dlg = app.use(createDialog())` reads naturally). `app.unmount()` calls
`part.dispose?.()` on every registered part.

### FACT: calling a stateful component without `use()` does nothing, on purpose

If you call `createDialog()()` directly, without ever passing it through `app.use()`, the
component has no `Host` and therefore no way to notify or portal. Every `ricdom/ui`
stateful component detects this and, **the first time only**, logs a `console.error`
explaining the fix, then returns `null`/renders nothing on every subsequent call — it does
not throw, and it does not spam the console. This replaces v1's implicit wiring (assigning
a factory's return value to a specific place in `state` silently activated a hidden
`Proxy` trap); in v2 there is exactly one way to register a part, so "I forgot to wire this
up" surfaces immediately in the console instead of failing silently.

### The call convention of components

Every component is called as `f(props?, ...children)`, the convention of the tag functions (§1.1),
whether it keeps state or not (`2.0.0-alpha.42`):

```js
uiButton({ variant: 'primary' }, 'Save')
dlg({ title: 'Confirm' }, 'Really?')          // dlg = app.use(createDialog())
menu({ trigger: '⋯' }, uiButton('Rename'), uiButton('Delete'))
```

- **The main content is the children. A second place for content has a name and stays a prop**:
  `actions` of a dialog, `trigger` of a popup, `side` of a splitter, `label` and `action`
  of a progress bar. So do lists of data: `items` of tabs and accordion, `options` of a select.
- Components without a main content (`uiInput`, `uiSelect`, tabs, accordion, …) take props only;
  passing a child to them is a type error.
- A function that needs some data first takes it in front, and follows the convention after that:
  `uiIcon(descriptor, props?)`, `bindInput(s, key, props?)`, `bindCheckbox(s, key, props?, ...children)`.
- Up to `2.0.0-alpha.41` the content was the `children` prop. In TypeScript that is now an error; at
  run time such a call still shows the same content (§1.1).

### The names of stateful components (`2.0.0-alpha.43`)

All components that are registered with `app.use()` follow the same rules, so what you learn from one
holds for the others. A test reads them off the published types.

1. **`create…()` takes no arguments.** Everything is passed when you draw: `split({ defaultSize: 240 })`.
2. **A state `x` has three props and one method**: `x`, `defaultX`, `onXChange(next, …)`, and `isX()` or `getX()`.

   | | You pass | Who holds the state |
   |---|---|---|
   | nothing to do with it | nothing, or `defaultX` for the first value | the component |
   | your app decides | `x` from your state, and `onXChange: (next) => { s.x = next; }` | your app |

   - `onXChange` is called in **both** cases, for changes by the user and by the methods of the handle
     (`dlg.open()`, `split.toggle()`). `next` is always the complete next value.
   - While you pass `x`, the component never changes by itself. Without `onXChange` nothing happens on a click.
   - `defaultX` counts once, the first time the component is drawn with it.
   - `isX()` / `getX()` are right in both cases.
3. **What opens, unfolds or shows is called `open`**: dialog, accordion, collapse box, tweak panel folders,
   and the side panel of a splitter. With several of them it is an object, `{ [key]: true }`.
4. **Lists are `items: { key, label, children }[]`, the side something is placed on is `placement`.**
5. **A part inside a part is passed as it is**: `trigger: uiButton({ variant: 'ghost' }, 'Menu')`.

| Component | States |
|---|---|
| `createDialog` | `open` |
| `createTabs` | `value` (the key of the tab) |
| `createAccordion`, `createTweakPanel` | `open` (an object) |
| `createSplitter` | `open`, `size` |
| `createCollapseBox` | `open`, always held by your app: it has no button, so there is nothing to call back about |

`createPopup`, `createDropdown` and `createTooltip` always hold their state themselves. `createScrollPane` and
`createMdEditor` have none that an app needs.

### FACT: the development build reports settings that would be ignored (`2.0.0-alpha.43`)

In TypeScript a wrong name or a wrong value is a compile error. In plain JavaScript it used to do nothing
at all. The development build now logs one `console.warn` per component and name:

- a prop the component does not have, with the list of those it has;
- a value of the wrong shape (`open: 'a'` for an accordion instead of `{ a: true }`);
- an object passed to `create…()`;
- a `value`, `checked` or event handler passed to `bind…()`, which sets these itself.

Components that pass extra props on to an element (§10.5), `createScrollPane` and `createMdEditor` cannot tell an
unknown name from an attribute and do not report it. A prop whose value is `undefined` is not reported.

### Stateless components are plain functions

Anything without internal state — `uiButton`, `uiInput`, layout (`uiCol`/`uiRow`/`uiGrid`/
`uiPanel`), `uiText`, `uiIcon`, markdown/code display, `bind*` — is just a
function that returns a `RicNode`. There is nothing to register and no `Host`; call it directly
in your render tree.

---

## 7. Portals

Every `App` created without `options.portalTo` gets its own portal element: `createApp`
appends a `<div data-ricdom-role="portal">` as the last child of `target`, marked
`island: true` (so ricdom's own diffing never descends into it structurally — only the
portal's own dedicated patch cycle touches its contents) and given a fixed `key` so
key-based reconciliation always finds the same DOM node across renders even when the rest
of the tree's visible/invisible shape changes from render to render.

On every render, `createApp` collects `renderPortal()` from every currently-registered
part and diffs that combined list against the portal element's previous content — this is
a pull, not a push: nothing can "queue up and never drain," because the content is always
"whatever every registered part's `renderPortal()` returns right now."

### `portalTo`

```js
createApp('#app', state, render, { portalTo: document.getElementById('my-portal') });
```

Passing `portalTo` uses that element instead of auto-generating one — useful for anchoring
portal content (dialogs, toasts) to a specific place in the DOM regardless of where
`target` itself lives. When `portalTo` is set, the portal element is **not** managed as
part of `target`'s child list (it is not a sentinel node inside the app's own tree).

### FACT: the auto portal is lifted into the top layer, so floating surfaces ignore the app's ancestors (`2.0.0-alpha.26`)

Dialogs, popups, dropdowns, toasts and tooltips each place themselves with
`position: fixed`. CSS resolves a fixed element against the viewport **unless** an ancestor
has `transform`, `filter`, `backdrop-filter`, `contain`, `perspective` or a matching
`will-change` — then that ancestor becomes the containing block. ricdom-ui therefore lifts
the app's own portal element into the browser's **top layer** with the Popover API: the first
time a floating component renders, the portal gets `popover="manual"` and `showPopover()`.

- **What this guarantees**: wherever you mount the app (a frosted-glass header, a
  `transform`ed card, a `glass`-themed panel, a scroll container with `overflow: hidden`),
  a dialog is centred in the viewport with its overlay covering the whole viewport, a popup
  or tooltip sits next to its trigger, and toasts are drawn above every element on the page,
  whatever its `z-index`.
- **What does not change**: the portal stays where it is in the DOM, so it still inherits the
  theme's CSS variables and `color` from the app; a dialog still makes the portal's siblings
  `inert`; focus order, `Escape`, outside-click dismissal and the `toast > dialog >
  popup/dropdown/tooltip` z-index order inside the portal are exactly as before. The Popover
  API's own behaviors (light dismiss, `Escape`) do not apply to `popover="manual"`.
- **Why not native `<dialog>.showModal()`**: a modal `<dialog>` makes everything outside
  itself `inert`, including a dropdown or popup opened from inside the dialog (those render
  into the same portal, outside the dialog element) — they would show but not take clicks.
- **The portal is a 0×0 box** (`ricdom-ui.css` resets the popover user-agent styles with a
  zero-specificity `:where()` rule): it never intercepts pointer events, and its children,
  which are all `position: fixed`, are not clipped (`overflow: visible`). The existing
  `[data-ricdom-role="portal"]:empty { display: none }` still hides it while empty.
- **Only the auto portal is lifted.** An element you pass as `portalTo` is left alone: you
  chose where it lives, and a `popover` attribute would apply the user-agent popover styles
  to your element.
- **Several apps on one page**: each app's portal enters the top layer the first time one of
  its floating components renders, and a later entry is drawn above an earlier one. Two apps
  showing modal dialogs at the same time therefore stack by that order, not by which dialog
  opened last. Re-examine if a consumer reports this.
- **No Popover API** (jsdom, browsers before 2024): nothing is lifted and the behavior is the
  one described in the containing-block FACT under §10.3.
- **Before `2.0.0-alpha.26`** (and in v1), the portal was an ordinary element inside `target`.
  Mounting an app inside an element with one of the properties above pushed its dialogs off
  screen (reported against the docs site: a dialog opened from a `backdrop-filter` nav bar
  resolved `top: 50%` against the 52px bar), and toasts lost to any page element with a
  higher `z-index`.

### One portal per app

Multiple independent `createApp()` calls each get (or are given) their own portal — there
is no global/shared portal registry and no cross-app portal stacking order to reason
about.

### FACT: Electron — floating surfaces stay clickable over a draggable title bar (`2.0.0-alpha.28`)

In a frameless Electron window, the title bar's `-webkit-app-region: drag` area belongs to the
OS: a click there is taken as a window drag before the page sees it, even when a dialog, popup,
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
- A popup that flips upward over the title bar also covers the window's minimize / maximize /
  close buttons while it is open; they work again once it closes.

### FACT: Electron — hidden windows throttle both `requestAnimationFrame` and the `setTimeout` backstop (2.0.0-alpha.9)

When an Electron `BrowserWindow` is hidden (minimized, on an inactive workspace, or an
off-screen/background window used for pre-rendering), `document.visibilityState` becomes
`'hidden'` and Chromium stops firing `requestAnimationFrame` entirely — the same throttling
a background browser tab gets. This is not unique to ricdom: the core scheduler's
rAF-and-200ms-`setTimeout`-backstop double-up (§4) exists precisely because rAF can stop,
and every `ricdom/ui` part that waits on an entrance/exit CSS `animationend` (dialog,
popup, toast, tooltip, `createScrollPane`'s follow-scroll as of 2.0.0-alpha.9 — see §10)
has the same 200ms-or-`ANIMATION_FALLBACK_MS`-backstop shape for the same reason. But in a
hidden window, Chromium *also* clamps `setTimeout`/`setInterval` to fire no more than about
once per second — so the backstop itself is throttled, not just rAF. The practical
consequence: rendering and every animation-driven state transition (a dialog finishing its
open/close, a toast auto-dismissing, `createScrollPane` catching up to newly-added
content) can lag up to roughly 1 second behind in a hidden Electron window, instead of the
usual ~16ms (rAF) or 200ms (backstop) upper bound. This is confirmed unchanged from v1 (a
pilot app ran the same scenario against v1 and v2 side by side and saw the same ~1s lag in
both) — it is a Chromium/Electron platform behavior, not a ricdom regression.

If your E2E tests drive a window that starts hidden, is backgrounded during the test, or
runs against `nativeWindowOpen`/multiple `BrowserWindow`s where only one has focus, set
`webPreferences: { backgroundThrottling: false }` on that `BrowserWindow` — this disables
the throttling described above (both rAF and the `setTimeout` clamp) so timing in tests
matches what a focused, visible window would do.

### FACT: the portal element always exists, and can add to flex/grid gaps while empty (2.0.0-alpha.6)

The auto-generated portal element (`[data-ricdom-role="portal"]`) is appended to `target`
unconditionally, whether or not your app ever registers a part with `renderPortal()`. For
an app that never uses a portal-backed component (dialog/popup/toast/tooltip/dropdown),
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
applyTheme(el: Element, opts?: {
  theme?: 'light' | 'dark' | 'teal' | 'cyber' | 'aqua' | 'glass' | 'glass-dark' | Record<string, string>;
  density?: 'comfortable' | 'compact' | 'tight' | Record<string, string>;
  fontSize?: 'sm' | 'md' | 'lg' | Record<string, string>;
}): void;
```

`applyTheme` computes a set of CSS custom properties (plus the plain `color-scheme`
property) and writes them as **inline style** on `el` via `style.setProperty()`, then
marks `el` with `data-ricdom-theme` (an attribute, not a class — used by the scrollbar CSS
scope, see §9). There is no `:root` write and no global singleton theme: different
elements on the same page — different `createApp` mounts, or nested containers — can each
carry their own theme, and CSS custom-property inheritance carries the values down to
descendants normally.

### CSS variables set by `applyTheme`

Color/theme (from the `theme` option — one of the seven bundled names, or your own
`Record<string, string>` of the same keys):

`--ric-color-fg`, `--ric-color-fg-muted`, `--ric-color-bg`, `--ric-color-control`,
`--ric-color-border`, `--ric-color-accent`, `--ric-color-accent-fg`, `--ric-tooltip-bg`,
`--ric-tooltip-fg`, `--ric-code-bg`, `--ric-code-fg`, `--ric-shadow`, `--ric-radius`,
`--ric-surface-blur` (new in `2.0.0-alpha.18`, see below), `--ric-theme` (new in
`2.0.0-alpha.19`, see below), `--ric-panel-bg` (new in `2.0.0-alpha.20`, see below),
`--ric-popup-bg`, `--ric-popup-blur`, `--ric-panel-shadow`, `color-scheme` — **all seven**
bundled palettes set all of these (see the "same key set" FACT below; before
`2.0.0-alpha.21` the last three were only set by `cyber`/`aqua`/`glass`/`glass-dark`,
`light`/`dark`/`teal` fell back to the CSS defaults baked into `ricdom-ui.css`).
`cyber`/`aqua` additionally set `--ric-duration`/`--ric-easing` as literal palette values
(other themes still fall back to `computeThemeVars`'s own defaults for those two — see
"Computed regardless of options" below — so this one pair is deliberately *not* part of the
uniform key-set guarantee).

Density (from the `density` option): `--ric-gap`, `--ric-pad-x`, `--ric-pad-y`,
`--ric-control-h`.

Font size (from the `fontSize` option): `--ric-font-size`.

Computed regardless of options, if not already supplied by the resolved theme/overrides:
`--ric-color-fg-muted`, `--ric-color-border` (both `color-mix()` derived from
`--ric-color-fg` when a custom `theme` object omits them), `--ric-scrollbar-thumb`,
`--ric-scrollbar-thumb-hover`, `--ric-gap-md` (`calc(var(--ric-gap) * 2)`),
`--ric-duration` (`200ms`), `--ric-easing` (`ease`).

### FACT: `glass`/`glass-dark` (frosted glass, `2.0.0-alpha.18`) and `--ric-surface-blur`

Two new bundled themes, `glass` (light frost, `color-scheme: light`) and `glass-dark`
(dark frost, `color-scheme: dark`), model Windows 11 Acrylic / iOS translucency: a
built-in gradient `--ric-color-bg` (so the theme looks intentional in a plain browser
out of the box), translucent `rgba()` `--ric-color-control`/`--ric-color-border`/
`--ric-popup-bg`, and a soft `--ric-shadow` with an inset highlight for a glass edge.

`--ric-surface-blur` is the new public token holding the actual `backdrop-filter` value
for `glass`/`glass-dark` (e.g. `blur(24px) saturate(160%)`); the other five bundled
themes set it to the literal string `'none'` so the token is always present (`exportTheme`
round-trips it regardless of theme). `ricdom-ui.css` applies
`backdrop-filter: var(--ric-surface-blur, none)` (plus the `-webkit-` prefix) to every
**floating** surface: `.ric-dialog`, `.ric-toast__item`, `.ric-tooltip__popup`,
`.ric-dropdown__body`, and the tweak panel root (`.ric-tweak`).
`.ric-popup__body` and `.ric-panel` instead resolve through the existing `--ric-popup-blur`
token, whose CSS fallback chain is now `var(--ric-popup-blur, var(--ric-surface-blur,
none))` — `glass`/`glass-dark` set `--ric-popup-blur` to the same literal value as
`--ric-surface-blur` (not a `var()` reference, so both are independently readable via
`exportTheme`), matching how `cyber`/`aqua` already set `--ric-popup-blur` on their own.
**Controls are excluded on purpose**: `.ric-input`, `.ric-textarea`, `.ric-button`,
`.ric-select`, `.ric-checkbox`, `.ric-radio`, tables, etc. never receive `backdrop-filter`
— its rendering cost scales with the number of filtered elements, and controls can exist
in large numbers, unlike the handful of floating surfaces open at once. Controls still look
translucent under `glass`/`glass-dark` because `--ric-color-control`/`--ric-color-border`
are `rgba()` values, just without the blur itself.

Because the five pre-`glass` themes all resolve `--ric-surface-blur` to `'none'`, and
`--ric-popup-blur`'s fallback chain is unchanged for them (`cyber`/`aqua` still set it
explicitly; the rest still fall through to `none`), their rendering is unaffected —
verified with the existing browser theme tests and the examples smoke test.

### FACT: `--ric-theme` is a data marker, not a rendered value (`2.0.0-alpha.19`)

Every bundled palette (`light`/`dark`/`teal`/`cyber`/`aqua`/`glass`/`glass-dark`) sets
`--ric-theme` to its own name as a plain string. `ricdom-ui.css` never reads it — no rule
references `var(--ric-theme, ...)` anywhere — it exists purely so `applyTheme` (and, if you
want, your own code) can tell which bundled theme a resolved set of vars came from, even
after it has passed through `createTheme(base, overrides)`. Because `createTheme` spreads
its base palette before applying `overrides`, a theme built with `createTheme('glass', {
'--ric-color-bg': 'transparent' })` carries `--ric-theme: 'glass'` automatically, unless
your own `overrides` explicitly replace it.

Two things key off `--ric-theme`, both previously keyed off the literal string you passed
as `opts.theme` (which meant they silently didn't apply to a `createTheme(...)`-derived
`ThemeVars` object — see the next two FACTs, fixed in `2.0.0-alpha.19`):

- **`data-ricdom-theme`'s attribute value.** `applyTheme` now sets
  `el.setAttribute('data-ricdom-theme', resolvedThemeName)` where `resolvedThemeName` is
  `vars['--ric-theme']` if it's a string, else `''`. A bundled name (string or
  `createTheme`-derived) resolves to that name (e.g. `data-ricdom-theme="glass"`); a fully
  custom `ThemeVars` object that never sets `--ric-theme` still resolves to `''`, unchanged
  from before. Since `[data-ricdom-theme]` (used by the paint/scrollbar rules, see below)
  matches on the attribute's *presence*, not a particular value, this is purely additive —
  it doesn't change which elements those rules match. It does let your own CSS or code key
  on the value, e.g. `[data-ricdom-theme="dark"] { ... }`, or read it back with
  `getComputedStyle(el).getPropertyValue('--ric-theme')`.
- **The `prefers-reduced-transparency` override** — see the next FACT.

A custom palette that never sets `--ric-theme` (or sets it to your own string) is not an
error — `applyTheme` doesn't validate it, the same as any other `--ric-*` value.

### FACT: `prefers-reduced-transparency` is applied once, at `applyTheme` call time

Theme variables are written as **inline style** by `applyTheme` (see above), so a
stylesheet `@media (prefers-reduced-transparency: reduce)` rule cannot override them.
Instead, `applyTheme` checks `window.matchMedia('(prefers-reduced-transparency: reduce)')`
itself: if the *resolved* `--ric-theme` marker (see above) is `'glass'` or `'glass-dark'`
and the media query matches, an opaque override set is merged in before the variables are
applied — `--ric-surface-blur`/`--ric-popup-blur` become `'none'` and
`--ric-color-control`/`--ric-popup-bg`/`--ric-color-border` become opaque colors.
**`--ric-color-bg` is deliberately excluded** from this override set, so the Electron
transparent-window recipe below (`--ric-color-bg: 'transparent'`) survives
reduced-transparency unchanged. Since the check keys on `--ric-theme` rather than on
whatever you literally passed as `opts.theme`, it applies equally whether `theme` is the
bundled string `'glass'`/`'glass-dark'` or a `createTheme('glass', overrides)`-derived
`ThemeVars` object — **before `2.0.0-alpha.19` it only fired for the literal string**, so a
`ThemeVars` object built with `createTheme` silently lost this accessibility fallback (a
real gap, since `createTheme('glass', { '--ric-color-bg': 'transparent' })` is exactly the
form this file's own Electron recipe below recommends). A fully custom `ThemeVars` object
that never sets `--ric-theme` still never triggers this override — there's no way to infer
the right opaque set for an arbitrary custom theme. An environment without `matchMedia`
(e.g. `jsdom`) or one where calling it throws is treated as "not reduced" — the theme
renders translucent as normal, rather than failing.

**This check happens once, at the moment `applyTheme` runs** — it is not a live
subscription. An app that wants to react to the user changing this OS setting while the
page is open must re-call `applyTheme` itself, e.g. from a
`matchMedia(...).addEventListener('change', ...)` handler (see
[GUIDE.md §6](GUIDE.md#6-theme-and-css) for a snippet).

### FACT: `--ric-color-bg: transparent` works, for Electron's transparent-window themes

`applyTheme` does not validate the value of any `--ric-*` variable — a `theme` object (or
`createTheme(base, overrides)` result) with `--ric-color-bg: 'transparent'` passes straight
through to `style.setProperty` like any other value, and `[data-ricdom-theme]`'s only other
paint is `color`/`font-size` (§ below) — there is no other opaque background declared on
the attribute selector that would block it. This is the mechanism a `glass`/`glass-dark`
consumer uses to let an Electron `BrowserWindow`'s own transparency (`backgroundMaterial:
'acrylic'`/`'mica'`, `vibrancy`, or `transparent: true`) show through instead of the
theme's built-in wallpaper-gradient `--ric-color-bg` — see GUIDE.md §6. `backgroundColor`
must also be transparent (e.g. `'#00000000'`) — an opaque `backgroundColor` on the
`BrowserWindow` (even Electron's own default) blocks acrylic/mica outright on Windows,
independent of anything `--ric-color-bg` does.

### FACT: floating/container surfaces read a *surface* token, never `--ric-color-bg`
(`--ric-panel-bg`, `2.0.0-alpha.20`)

The FACT above means `--ric-color-bg` overriding to `'transparent'` only clears the *page*
paint (`[data-ricdom-theme]`). Every floating or container surface in `ricdom-ui.css` is
designed to keep its own opacity regardless of what the page background is set to, by
reading a dedicated surface token instead: `.ric-dialog`/`.ric-toast__item` read
`var(--ric-popup-bg, var(--ric-color-bg))`, `.ric-popup__body`/`.ric-dropdown__body`
read `--ric-color-control`, `.ric-tooltip__popup` reads
`--ric-tooltip-bg`, and — new in `2.0.0-alpha.20` — `.ric-panel`/the tweak panel
(`.ric-tweak`) read `var(--ric-panel-bg, var(--ric-color-bg))`. `--ric-panel-bg` is a new
public token, present on all seven bundled palettes (`exportTheme`/`exportSettings` round-trip
it like any other `--ric-*` key): identical to that theme's `--ric-color-bg` value on the
five pre-`glass` themes (`light`/`dark`/`teal`/`cyber`/`aqua`), so their rendering is
pixel-unchanged; an independent translucent value on `glass`/`glass-dark`
(`rgba(255,255,255,0.55)` / `rgba(15,23,42,0.72)`, raised from the original `0.45`/`0.5` in
`2.0.0-alpha.22` — see the contrast FACT below) so the panel keeps a visible surface over
a transparent page background. `GLASS_REDUCED_TRANSPARENCY` (see the
`prefers-reduced-transparency` FACT below) also sets an opaque `--ric-panel-bg` for both
glass themes, matching `--ric-color-control`'s reduced value.

Before this fix, `.ric-panel`/`.ric-tweak` read `--ric-color-bg` directly — so the Electron
recipe two FACTs up (which exists specifically to make `--ric-color-bg` transparent) hollowed
out every panel's surface along with the page, leaving only its `backdrop-filter` blur. On
`glass-dark` this made the near-white `--ric-color-fg` text unreadable over a bright
wallpaper (reported by App-D, pilot #2, report #16, `2026-09-17`). Any *new*
floating/container CSS rule must follow this same principle: read a surface token
(`--ric-color-control`, `--ric-popup-bg`, `--ric-panel-bg`, or a dedicated token like
`--ric-tooltip-bg`), never `--ric-color-bg`/`${bg}` directly — see the comment above
`PANEL_CSS` in `src/ui/cssTemplates.ts`.

### FACT: the bundled `glass`/`glass-dark` surface alphas target WCAG AA against a
pure-white/pure-black backdrop (`2.0.0-alpha.22`)

A translucent `rgba()` surface's *effective* color depends on what sits behind it — for
`glass`/`glass-dark` (see the two FACTs above) that's whatever the desktop wallpaper (or
page content) happens to be, which `applyTheme` cannot know in advance. The bundled
defaults are chosen so that the worst realistic case — a pure white wallpaper behind
`glass-dark`, a pure black one behind `glass` (`glass` is light-frost/dark-text, so it only
gets *more* readable against a lighter backdrop; `glass-dark` is the opposite) — still
clears WCAG AA (`4.5:1`, normal-size body text) between `--ric-color-fg` and the composited
surface color. Measured by compositing `rgba(r,g,b,a)` directly over the backdrop in sRGB
space (no linearization) and then computing WCAG 2.x contrast from the two colors'
relative luminance:

| theme | token | old α (< `2.0.0-alpha.22`) | old ratio | new α | new ratio |
| --- | --- | --- | --- | --- | --- |
| `glass-dark` | `--ric-panel-bg` (over white) | `0.5` | `3.11:1` (fail) | `0.72` | `6.51:1` |
| `glass-dark` | `--ric-popup-bg` (over white) | `0.5` | `3.11:1` (fail) | `0.80` | `8.70:1` |
| `glass-dark` | `--ric-color-control` (over white) | `0.45` | `2.68:1` (fail) | `0.65` | `5.08:1` |
| `glass` | `--ric-panel-bg` (over black) | `0.45` | `3.73:1` (fail) | `0.55` | `5.29:1` |
| `glass` | `--ric-popup-bg` (over black) | `0.5` | `4.46:1` (fail, just under) | `0.55` | `5.29:1` |
| `glass` | `--ric-color-control` (over black) | `0.55` | `5.29:1` (pass, unchanged) | `0.55` | `5.29:1` |

(reported by App-D, pilot #2, follow-up report #2, `2026-09-19`; the RGB base of each
token — `rgb(15,23,42)` for `glass-dark`, `rgb(255,255,255)` for `glass` — is unchanged,
only the alpha channel moved). `tests/ui/theme.test.ts` fixes this as a contract: it
composites every `glass`/`glass-dark` surface token over its worst-case backdrop and asserts
`≥ 4.5:1`, independent of the literal alpha values above (so a future palette tweak that
keeps the ratio above AA doesn't need a matching test change).

If you lower these alphas via `createTheme('glass'|'glass-dark', { '--ric-panel-bg': ... })`
(or the other surface tokens) for a more transparent look, you take on the contrast risk
yourself — `applyTheme` does not validate `--ric-*` values, and there is no dynamic
per-wallpaper contrast check (RicDOM has no way to sample what's actually behind the
window).

### FACT: every bundled palette defines the same key set (`2.0.0-alpha.21`)

All seven bundled palettes (`light`/`dark`/`teal`/`cyber`/`aqua`/`glass`/`glass-dark`) set
exactly the same 28 color/theme keys — no palette defines a key another one omits, and
`tests/ui/theme.test.ts` asserts this by computing the union of every palette's `el.style`
property names after `applyTheme` and diffing each palette against it, so a future
imbalance fails immediately rather than surfacing as a rendering difference. The 28 keys:
`--ric-color-fg`, `--ric-color-fg-muted`, `--ric-color-bg`, `--ric-panel-bg`,
`--ric-color-control`, `--ric-color-border`, `--ric-color-accent`, `--ric-color-accent-fg`,
`--ric-tooltip-bg`, `--ric-tooltip-fg`, `--ric-code-bg`, `--ric-code-fg`, `--ric-popup-bg`,
`--ric-popup-blur`, `--ric-panel-shadow`, `--ric-shadow`, `--ric-radius`,
`--ric-surface-blur`, `--ric-theme`, `color-scheme`, and the eight `--ric-md-*` tokens
(`--ric-md-heading`, `--ric-md-emphasis`, `--ric-md-link`, `--ric-md-url`,
`--ric-md-code-bg`, `--ric-md-quote`, `--ric-md-marker`, `--ric-md-meta` —
`ricdom/md-editor`'s tokens). `--ric-duration`/`--ric-easing` are deliberately excluded from
this guarantee: `cyber`/`aqua` set them as literal palette values, the other five don't and
instead pick up `computeThemeVars`'s own defaults (`200ms`/`ease`, see "Computed regardless
of options" above) — the *rendered* result is still consistent across all seven, just via a
different mechanism for two of them.

Before this release, `--ric-popup-bg`/`--ric-popup-blur`/`--ric-panel-shadow` were the
exception: only `cyber`/`aqua`/`glass`/`glass-dark` set them, so `light`/`dark`/`teal` (and,
for `--ric-panel-shadow` specifically, `glass`/`glass-dark` too) relied on the CSS
fallback chain (`var(--ric-popup-bg, var(--ric-color-bg))` etc., `cssTemplates.ts`) to look
right. Reachable in isolation this is harmless, but it interacted badly with the next FACT
(switching themes on one element) — see below. The fix added the missing keys with literal
values equal to what the CSS fallback already resolved to for each of those themes (e.g.
`light`'s `--ric-popup-bg` is now `'#f9fafb'`, the same string as its `--ric-color-bg`), so
rendering is pixel-identical to before; only `cyber`/`aqua`, which already had their own
distinct (non-fallback) values for these three keys, are unaffected by this change (reported
by App-B, pilot #6).

### FACT: `applyTheme` owns the element's inline `--ric-*` custom properties (`2.0.0-alpha.21`)

Calling `applyTheme` on the same element more than once — to switch themes — clears any
inline `--ric-*` custom property that the *new* call's resolved `vars` doesn't include,
in addition to setting the ones it does. Concretely: `applyTheme(el, { theme: 'cyber' })`
followed by `applyTheme(el, { theme: 'dark' })` leaves `el` with `dark`'s
`--ric-popup-bg`/`--ric-popup-blur`/`--ric-panel-shadow` (not `cyber`'s stale values, and
not `cyber`'s values mixed with `dark`'s — every key resolves to exactly what a *fresh*
`applyTheme(el, { theme: 'dark' })` on a blank element would produce). Before this release
`applyTheme` only ever called `style.setProperty()` for the new theme's own keys, so a key
present in an old theme but absent from the new one (e.g. `cyber`'s `--ric-popup-bg` before
`dark` had its own — see the previous FACT) stayed behind as a leftover, and the page
rendered a mix of two themes' surfaces. Now, all seven bundled palettes define the same key
set, so this specific case can no longer occur between bundled themes — but the ownership
rule still matters for a custom `ThemeVars` object (or `createTheme(base, overrides)`) that
carries a key none of the bundled palettes use: that key is cleared the next time
`applyTheme` runs on the same element with a `theme` that doesn't include it.

**Only inline properties whose name starts with `--ric-` are touched.** A non-`--ric-*`
inline property you set yourself (`el.style.setProperty('--app-accent', ...)`,
`el.style.width = '10px'`, etc.) is left alone. If you want a custom variable to survive a
later `applyTheme` call on the same element, pass it through `createTheme(base, overrides)`
(so it becomes part of `vars` every time) rather than setting it directly on `el` — a value
set directly on `el` before or after `applyTheme` that happens to *not* start with `--ric-`
survives; one that does start with `--ric-` does not, once a later `applyTheme` call omits
it.

### `color-scheme` and native controls

Because `applyTheme` sets the `color-scheme` CSS property (not just a `--ric-*` variable),
native browser chrome inside the themed subtree — scrollbars, `<select>` dropdowns,
checkboxes, date pickers — automatically follows light/dark, without any ricdom-specific
styling of those controls.

### `createTheme` / `createDensity` / `createFontSize` / `exportTheme` / `exportSettings`

- `createTheme(base, overrides)` returns a plain `ThemeVars` object (a merge of a base
  theme's color variables with your overrides) suitable for passing back into
  `applyTheme(el, { theme: createTheme(...) })`.
- `createDensity(base, overrides)` / `createFontSize(base, overrides)` are the `density`/
  `fontSize` counterparts of `createTheme`, added in `2.0.0-alpha.10` (a straight port of
  v1's `create_density`/`create_font_size` from `ric_ui/context.js`, which return the same
  kind of plain variable map). Each defaults its `base` to the same bundled default
  `applyTheme` uses (`'comfortable'` / `'md'` respectively), merges in `overrides`, and
  accepts either one of the bundled names or a `ThemeVars` object as `base` (in which case
  it's used as-is, bypassing name resolution). The result is a plain `ThemeVars` object,
  suitable for passing straight into `applyTheme(el, { density: createDensity(...) })` /
  `applyTheme(el, { fontSize: createFontSize(...) })` — including the round-trip case where
  the values you get back exactly match what `applyTheme` would have computed from the same
  name. Before this release, `ricdom/ui` had no way to *read* a density/font-size preset's
  computed variables without calling `applyTheme` on a detached element and reading them
  back off `el.style` — undocumented, and dependent on the exact (non-public) variable
  names `applyTheme` happens to use.
- `exportTheme(el)` reads the current `--ric-*`/`color-scheme` inline-style values off
  `el` (density/font-size variables are excluded) — round-trips with `applyTheme`, e.g.
  for persisting a user's theme choice to `localStorage`. `--ric-theme` round-trips the
  same way as any other `--ric-*` variable (no special-casing in `exportTheme`), so
  `applyTheme(el2, { theme: exportTheme(el1) })` reproduces `el1`'s `data-ricdom-theme`
  attribute value on `el2` too, not just its CSS variables.
- `exportSettings(el)`, added in `2.0.0-alpha.14` (a port of v1's `export_settings` from
  `ric_ui/context.js`, flagged as missing by the v1→v2 parity audit, #2), reads the same
  inline styles as `exportTheme` but returns all three groups separately: `{ theme,
  density, fontSize }`, each a plain `ThemeVars` object. `exportSettings(el).theme` always
  equals `exportTheme(el)` (both use the same variable-name classification internally) —
  use `exportTheme` if you only ever persist the color theme, `exportSettings` if you also
  want to save/restore a user's density and font-size choice. The result round-trips
  directly into `applyTheme(el2, exportSettings(el1))`.

### FACT: no built-in mechanism keeps multiple `applyTheme`d roots in sync (v1→v2 parity audit #12)

`applyTheme` only ever touches the one element it's called on — there is no event (no
`ric-theme-change` or equivalent) fired when a theme is applied, and no registry of
previously-themed elements. If an app calls `applyTheme` on more than one root (e.g. a
main window and a detached popout, or a host page plus an embedded island with its own
theme), keeping them showing the same theme is entirely the consumer's responsibility:
call `applyTheme` on each root yourself whenever the theme choice changes. v1 had an
internal `ric-theme-change` `window` event (`create_ui_page`, not part of its public API)
that some of its own internal components listened for; v2 has no page component and no
equivalent — a consumer that needs cross-root sync should call `applyTheme` on every root
it owns from the same place it decides to change the theme (e.g. a single `state.theme`
setter that loops over a list of root elements).

### FACT: `applyTheme` warns on an invalid `theme`/`density`/`fontSize` name (2.0.0-alpha.7)

If `theme`, `density`, or `fontSize` is given as a string that isn't one of the bundled
names (`light`/`dark`/`teal`/`cyber`/`aqua`/`glass`/`glass-dark`; `comfortable`/`compact`/
`tight`; `sm`/`md`/`lg`
respectively), `applyTheme` logs one `console.warn` per call naming the invalid value, the
valid names, and which default it fell back to — before this release, a typo (e.g.
`density: 'md'`, which isn't a density name) silently fell back to the default with no
indication anything was wrong. **The fallback behavior itself is unchanged** — this only
adds a warning; a typo'd `applyTheme` call still renders with the same default it always
did. Passing a `ThemeVars` object (your own CSS-variable map) or omitting the option
entirely never warns, in either case, since neither represents a mistyped name. Like
`createFocusWhen`'s "ref not found" warning,
this is dev-build only. "Dev build" for `ricdom/ui` follows the same
per-distribution-format rule as the core (§3, "Dev-mode warning for untracked deep
assignment"): `dist/ricdom-ui.iife.min.js` has `__RICDOM_DEV__` inlined to `false` and
all three warnings are removed by dead-code elimination (2.0.0-alpha.10 — before that, the
`ui` production IIFE shipped them live in a plain browser with no `process` global, for the
same reason as the core bug), `dist/ricdom-ui.iife.js` always warns, ESM/CJS defer to the
consumer's bundler's `process.env.NODE_ENV`, and a no-bundler ESM import falls back to dev
mode.

### FACT: `ricdom-ui.css` is a base layer — load it before app CSS (documented 2.0.0-alpha.15)

Component rules in `ricdom-ui.css` (`.ric-input`, `.ric-textarea`, `.ric-button`,
`.ric-select`, …) are ordinary single-class selectors, specificity (0,1,0). They include
properties an app commonly overrides — `.ric-textarea { font-family: inherit }`,
`.ric-select { width: 100% }`, control `font-size`, button colors. There is no `@layer`
and no `:where()` on component rules (only the theme paint and scrollbar rules are
zero-specificity, see below), so **an app rule of equal specificity wins only if it comes
later in source order**. Load `ricdom-ui.css` before the app's own stylesheet.
`injectStyles()` appends its `<style>` to the end of `<head>` at call time, so with that
path call it before the app's stylesheets are parsed (or use `<link>`). Reported by App-C (pilot #5): v1's `css_for(...)` injected only the requested component families, so
apps that never requested the input/textarea/button families had nothing to collide with;
v2's single sheet always carries those base rules.

### FACT: `applyTheme` paints `background`/`color`/`font-size` on the element (2.0.0-alpha.3, font-size added in alpha.6)

`ricdom-ui.css` has a rule scoped to the `[data-ricdom-theme]` attribute itself (not its
descendants): `background: var(--ric-color-bg); color: var(--ric-color-fg); font-size:
var(--ric-font-size, 14px);`. Without it, `applyTheme` would only ever set CSS custom
properties — the element it's called on stays visually transparent/colorless/at the
browser's default font size, and only its descendants (which inherit the variables
normally) end up looking themed, which is not what "apply a theme to this element" implies.
This mirrors v1's `create_ui_page`, which painted `.ric-page` the same way (including
`font-size`).

- If a themed element has descendants that are themselves `applyTheme`d (a nested "island"
  with its own theme), the nested element paints its own `background`/`color`/`font-size`
  over its ancestor's — this is intentional, matching v1.
- **Changed in 2.0.0-alpha.8**: the selector is wrapped in `:where(...)` —
  `:where([data-ricdom-theme])` — so its specificity is **zero** (`:where()`'s contents
  never count toward specificity). Before this release the selector was a bare
  `[data-ricdom-theme]` attribute selector, specificity (0,1,0); that is *higher* than a
  plain element selector like `body { background: ... }` (0,0,1), so a consumer's ordinary
  element-selector rule silently lost to this "default" paint unless they added
  `!important` or extra specificity — a real bug (App-I, one of pilots 5-7, all
  Electron apps migrating at the same time). Any rule of yours, including a bare element
  selector, now wins — no `!important` or extra specificity needed.
- **Changed in `2.0.0-alpha.19`**: the attribute's value is the resolved `--ric-theme`
  marker (a bundled theme name, e.g. `data-ricdom-theme="glass"`) rather than always the
  empty string — see the `--ric-theme` FACT above. A fully custom `ThemeVars` object that
  never sets `--ric-theme` still gets `''`, matching every release before this one.
  `[data-ricdom-theme]` matches on the attribute's *presence*, not a particular value, so
  this rule (and the scrollbar rule below) behave identically regardless of the value —
  this change is additive for anyone who wants to key their own CSS or code off the value.
- **Changed in 2.0.0-alpha.6**: before this release, `font-size` was not painted — only
  `background`/`color` were. If you relied on the themed element (or its direct text)
  staying at the browser's default font size (16px) regardless of the `fontSize` option
  (default `'md'` → 14px), this is a visible change. Override with
  `[data-ricdom-theme] { font-size: ...; }` in your own CSS, or set `font-size` directly on
  your own element, to opt out.

### `[data-ricdom-theme]` and page-wide scrollbar styling

`ricdom-ui.css` styles the *standard* scrollbar properties, scoped to
`:where([data-ricdom-theme])` and its descendants:

```css
:where([data-ricdom-theme]), :where([data-ricdom-theme]) * {
  scrollbar-width: thin;
  scrollbar-color: var(--ric-scrollbar-thumb) transparent;
}
```

**This changes the visual appearance of scrollbars for any element inside whatever you
call `applyTheme` on** — including elements that are not `ricdom/ui` components — since the
selector is attribute-scoped, not class-scoped. Override `--ric-scrollbar-thumb` yourself,
or restyle `scrollbar-width`/`scrollbar-color` (any selector at all, since specificity here
is zero as of 2.0.0-alpha.8 — see above), to opt out for a subtree.

#### FACT: standard properties only, `::-webkit-scrollbar*` removed (`2.0.0-alpha.21`)

Before this release, the rule above also carried
`::-webkit-scrollbar`/`-track`/`-corner`/`-thumb`/`-thumb:hover` pseudo-element rules on the
same selector (an 8px rounded thumb, using `--ric-scrollbar-thumb`/
`--ric-scrollbar-thumb-hover`). **In Chromium 121+ (Electron 28+) and current Firefox, that
block was dead code**: when an element has `scrollbar-width` or `scrollbar-color` set to
anything other than `auto`, Chromium ignores `::-webkit-scrollbar*` rules on that same
element entirely — a platform behavior, not anything specific to `ricdom-ui.css`. Since
`ricdom-ui.css` always sets both `scrollbar-width: thin` and `scrollbar-color` on the same
selector, the `::-webkit-scrollbar*` block never rendered on those browsers; what consumers
actually saw was always the standard thin scrollbar (reported by App-B, pilot #6, with
device-pixel measurements: a measured thumb width of 13 device px and no visible corner
rounding — the standard `thin` scrollbar's numbers, not the 8px/`border-radius: 4px` the
removed rule specified). This has been true since the styling was ported from v1
(`v0.4.2`) — no consumer-visible change on Chromium ≥121 or Firefox results from removing
it.

**What does change**: Chromium <121, Electron <28, and Safari <18.2 don't yet ignore
`::-webkit-scrollbar*` the same way, so on those specific old engines the themed
`::-webkit-scrollbar*` styling was the one actually rendering — removing it means those
older engines now fall back to their native (theme-untracked) scrollbar instead. There is
no standard-CSS equivalent for a scrollbar-thumb hover color, so
`--ric-scrollbar-thumb-hover` has no effect on anything `ricdom-ui.css` itself renders as of
this release — the token is kept in all seven bundled palettes (and in `exportTheme`/
`exportSettings` round-trips) for parity, and remains available to a consumer who wants to
style their own `::-webkit-scrollbar-thumb:hover` rule. Doing so only takes effect on an
element where the *standard* properties are not set to a non-`auto` value (per the platform
rule above) — e.g. reset them first: `scrollbar-width: auto; scrollbar-color: auto;` before
adding your own `::-webkit-scrollbar-thumb:hover { background: var(--ric-scrollbar-thumb-hover); }`
(a fact about the platform's precedence rule, not a `ricdom` recipe).

`createScrollPane`'s `.ric-scroll-pane` follows the same rule: it sets `scrollbar-width: thin`
and `scrollbar-color` on itself, and its former `::-webkit-scrollbar*` rules (dead for the
same reason) were removed in the same release. No `::-webkit-scrollbar*` rule remains
anywhere in `ricdom-ui.css`.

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
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.44/dist/ricdom-ui.css">
```

or, for a build-free `<script>`-only page that never adds a `<link>`:

```js
ricdomUI.injectStyles(); // idempotent — inserts a <style data-ricdom-role="styles"> once per Document
```

`injectStyles(doc?)` defaults to `document`, checks for its own marker attribute before
inserting anything (so calling it repeatedly, or once per component library user, is
harmless), and returns immediately if a matching `<style>` is already present. If neither
`<link>` nor `injectStyles()` has run by the time a stateful component is first `use()`d,
`ricdom/ui` logs one `console.warn` (not per-component, once total) pointing at both fixes
— unstyled output is possible, it is just never silent about it.

Selectors are simple single-class rules (`.ric-button`, `.ric-dialog__header`, …) — no
`!important`, no ID selectors, no compounded specificity beyond what a given component
strictly needs (e.g. `.ric-tabs__tab--active`). Overriding any rule from your own
stylesheet loaded after `ricdom-ui.css` (or `injectStyles()`, which runs at `use()` time)
needs no more specificity than the rule itself.

---

## 10. Components

Every component below is exported from `ricdom/ui`. "Stateless" means a plain function you
call directly; "stateful" means `app.use(create...())` first (§6). How they are called is in §6,
"The call convention of components". Every component accepts
the props type of the same name shown here (e.g. `uiButton`'s props are `UiButtonProps`) —
consult the type for the exhaustive, exact field list; this table summarizes intent and
the accessibility contract, which is FACT that is easy to miss by reading types alone.

### 10.1 Stateless — control

| Component | Notes |
|---|---|
| `uiButton(props?, ...children)` | `variant`: `'default' \| 'primary' \| 'ghost' \| 'link'` (`'link'` restored from v1 in 2.0.0-alpha.8, pilots 5-7/App-B — strips background/border/height-constraint for a text-like button, e.g. breadcrumbs/inline links). `size`: `'sm' \| 'md' \| 'lg'`, default `'md'` (`'md'` adds no size class — it *is* the core `.ric-button` size; `'link'` with no `size` has no fixed height at all, not even the density's; an explicit `size` applies to `'link'` exactly as to any other variant — corrected in `2.0.0-alpha.36`, earlier versions of this table said `'link'` ignores `size`, which neither v1 nor v2 ever did). Rest-spread contract (§10.5) |
| `uiInput(props)` | Text input, controlled. `value` is always emitted (even `''`) so it participates in `FORCE_REAPPLY`/the editing guard |
| `uiTextarea(props)` | `autoResize?: { minRows?, maxRows? }` grows/shrinks height to content, clamped, with overflow scrolling past `maxRows`. The height follows the value however it changes — typing, an assignment from state, a long initial `value` (`2.0.0-alpha.36`; FACT below). **IME note**: a controlled textarea can have its value overwritten mid-composition before IME confirmation — consider driving updates from `onchange` instead of `oninput` for CJK-heavy input |
| `uiCheckbox(props?, ...children)` | Renders `<label><input type=checkbox>…</label>`; `checked`/`onchange` are isolated to the inner `<input>` (rest props go on the outer `<label>`) |
| `uiRadiobutton(props)` | `options: (string \| { value, label, ...attrs })[]` (`label` defaults to `value`). Per-option extra attributes are forwarded to that option's `<label>`. **Known browser constraint**: `name` groups radios natively — give every independent group its own `name`, or they will merge |
| `uiSelect(props)` | Native `<select>`; `options: (string \| { value, label })[]` (`label` defaults to `value`), optional non-selectable `placeholder` option. A long selected label is cut with "…" on one line (FACT below) |
| `uiRange(props)` | Slider + live value display; mouse wheel over the control steps the value by `step`. `oninput` receives the native event for a drag or key press, but **for a wheel step it receives a minimal object `{ target: { value } }`** (there is no native `input` event to forward) — read `ev.target.value` only |
| `uiColor(props)` | Accepts and emits either `#rrggbb` hex or `rgba(r,g,b,a)`, auto-detected from `value`; rgba mode adds an alpha slider. In rgba mode `oninput` receives a minimal object `{ target: { value } }` carrying the combined `rgba(...)` string (two native inputs make one value) — read `ev.target.value` only |
| `uiSeparator(props)` | `<hr>` |
| `uiProgress(props?, ...children)` | Progress bar: `value` 0–1 (omit for indeterminate), `label`, children (detail line), `action`. FACT below (`2.0.0-alpha.33`) |
| `uiText(props?, ...children)` | `variant`: `'default' \| 'muted' \| 'title' (h2) \| 'label' (<label>)` |
| `uiIcon(descriptor, props?)` | See §12 |
| `uiMdPre(props?, ...children)` | See §10.4 |
| `uiCodePre(props?, ...children)` | See §10.4 |

`bindInput`/`bindTextarea`/`bindCheckbox`/`bindSelect`/`bindRange`/`bindRadiobutton`/`bindColor`
are two-way-binding sugar: `bindInput(s, 'name', props)` is exactly
`uiInput({ ...props, value: s.name, oninput: (ev) => { s.name = ev.target.value; } })`
— `props` is applied *before* the computed `value`/`on*` so it can never accidentally
override the binding.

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
- **Browsers without `field-sizing`** (Chromium before 123, e.g. Electron 28 and older; check
  yours with `CSS.supports('field-sizing', 'content')`) keep the previous behavior: the height
  is recomputed in script on `input` events only, so a value changed from state keeps the old
  height until the user next types. That was the behavior everywhere before `2.0.0-alpha.36`.

### FACT: every control inherits the page's font (`2.0.0-alpha.24`)

`.ric-button`, `.ric-input`, `.ric-textarea` and `.ric-select` all carry
`font-family: inherit; font-size: 1em`, and so does every other native form element ricdom-ui
draws text in: the `<button>`s of `.ric-accordion__header`, `.ric-tabs__tab`,
`.ric-splitter__collapse-btn`, `.ric-dialog__close`,
`.ric-toast__close` and `.ric-tweak-folder__header` (whose label and summary inherit from it)
carry `font-family: inherit` with their own `font-size`. ricdom-ui never chooses a typeface:
set `font-family` once on `<body>` (or on the element you `applyTheme`) and every control
follows it, the same way labels, panels and text do. The `--ric-*` tokens carry colors, radii, shadows, density
and font *size* — no font family, on purpose.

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
  (tweak folder headers, accordion headers, tabs, dropdown triggers, the splitter's collapse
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
  **Not inherited, on purpose**: `line-height` (it stays `normal`; inheriting it would change
  the height of tabs and headers with the page's line height), and `text-transform`,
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

- `createDialog`'s `width` (default `min(360px, 90vw)`) is the width of the card including its
  border — `width: 300` gives a 300px card, not 302px.
- `uiCodePre({ maxHeight })` limits the outer height (it used to add padding and border on top:
  `maxHeight: '100px'` gave 126px).
- A toast is between 220px and 360px wide, a tooltip at most 200px wide, a popup or dropdown body
  at least 160px wide — all measured at the border.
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
- Fixed-size icon buttons (dialog and toast ✕) have
  `padding: 0` instead of the user-agent `1px 6px` (Chromium), which ate into the 20–24px box.
- `createTooltip`: the wrapper `<span class="ric-tooltip">` is `display: inline-flex`, so its box
  is the box of what it wraps and the popup keeps its 8px gap from it (v1 had this rule; it was
  lost in the port, and the popup overlapped a button by 2px because an inline `<span>`'s box is
  the line box). The popup wraps at its maximum width instead of `white-space: nowrap`, which
  let text longer than 200px run out of the box.

### FACT: controls that stretch to `width: 100%` are `border-box` (`2.0.0-alpha.25`)

`.ric-input`, `.ric-textarea`, `.ric-select`, `.ric-button`, `.ric-popup__item`,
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
  `.ric-input` also has `height: var(--ric-control-h)`, so its outer height lost the 2px of
  its border at the same time: it is now exactly `--ric-control-h`, the same as `.ric-select`
  (default `comfortable` density: 38px → 36px).
- **`uiTextarea` `autoResize` reads the computed `box-sizing`** and converts its target
  height (rows × line-height + vertical padding) into the right `style.height` for either
  model, so the outer height is always rows × line-height + padding + border. Before
  `2.0.0-alpha.25` it wrote the padding-box height as-is: `content-box` textareas grew by
  their vertical padding (an empty band under the last line; 16px in the light theme), and
  apps that had reset textareas to `border-box` clipped the last line by the border width.
- Setting `.ric-textarea { box-sizing: content-box }` after `ricdom-ui.css` is supported
  (both `autoResize` and `ricdom/md-editor`'s mirror measure rather than assume), but the
  control then overflows a `width: 100%` slot again.

### FACT: `uiSelect` shows the selected text on one line, cut with an ellipsis (`2.0.0-alpha.30`)

`uiSelect` renders `<select class="ric-select">` whose **first child is
`<button><selectedcontent></selectedcontent></button>`**, followed by the `<option>`s.
`.ric-select` is drawn with `appearance: base-select`; in that mode the first child `<button>`
is the content of the closed box and the browser copies the selected option's content into
`<selectedcontent>`. ricdom-ui styles that element as a shrinking, single-line box
(`white-space: nowrap; overflow: hidden; text-overflow: ellipsis`), so a label longer than the
select is cut with "…" and the arrow stays visible. The outer height is always
`--ric-control-h`. The opened list is not truncated; it grows to the widest option.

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
  `[data-ricdom-role="dialog-footer"] button { font-size: 1.05em !important; }`. A select placed
  where such a rule matches shows its text at that size. Narrow the page rule so it leaves the
  select's button out: `… button:not(.ric-select > button) { … }`.
- **A click in the opened list happens inside the `<select>`, even where the list is drawn
  outside it.** Where the browser supports `appearance: base-select`, the opened list is made of
  the select's own `<option>` elements, drawn in the top layer, so a click on one has that
  option as its target. Code that decides "outside" with `element.contains(event.target)` sees
  it as inside: ricdom's dropdown, popup and dialog do this, and a select inside them can be used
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
  fill slides across the track. Under `prefers-reduced-motion: reduce` nothing moves: the whole
  track is filled at half opacity, and the width transition of a determinate bar is off too.
- **Screen readers**: the label is a live region (`role="status"`), so a new label is read once.
  The percentage is `aria-hidden` and outside that region — progress is exposed through
  `aria-valuenow`, which assistive technology reads at its own pace; putting the number in the
  live region would interrupt on every step. The detail line has no role, so it can change every
  second without being read. The bar's accessible name is `barLabel`, or `label` when that is a
  string.
- **Colors** come from the theme: fill `--ric-color-accent`, track `--ric-color-border`. Override
  with `--ric-progress-bar` / `--ric-progress-track` (in `createTheme` overrides or app CSS);
  they are not palette keys, so themes that do not set them use the defaults.
- **No built-in clock.** `uiProgress` does not count elapsed or remaining time. ricdom re-renders
  an app as a whole, so a component ticking every second would cost exactly what a one-line
  `setInterval` updating your state costs, and how to estimate the remaining time differs per
  app. Compute the text and pass it as a child.

### 10.2 Stateless — layout

| Component | Notes |
|---|---|
| `uiCol(props?, ...children)` | Vertical flex container. `gap?: string \| number` (a number is px) writes to `style.gap`. No color/background of its own — inherits theme from an ancestor `applyTheme`d element |
| `uiRow(props?, ...children)` | Horizontal flex container. Same `gap` as `uiCol`. Children are vertically centered (`align-items: center`) and do not wrap; anything else is plain CSS in `style` (`alignItems: 'stretch'`, `flexWrap: 'wrap'`, `justifyContent`) |
| `uiGrid(props?, ...children)` | CSS grid. `columns`/`rows`: a number expands to `N` × `1fr`; a string passes through to `grid-template-*` as-is; `'auto-fit 200px'`/`'auto-fill 120px'` expand to `repeat(auto-fit, minmax(200px, 1fr))`. `gap` is the same as `uiCol`/`uiRow` |
| `uiPanel(props?, ...children)` | Surface/background/border container. `layout: 'col' \| 'row'`. `disabled: true` sets the native `inert` attribute (disables focus, click, and text selection on every descendant) — dims via `.ric-panel[inert]` CSS, not inline style |

### 10.3 Stateful — dialog / popup / toast / tooltip / dropdown

All of these must be `app.use()`d (§6). All animate their open/close transitions on real
CSS (`animationend`/`transitionend`) with a 700ms `setTimeout` fallback in case the CSS
never loaded — a state transition (dialog closing, toast disappearing) always eventually
completes even without `ricdom-ui.css` present, it just skips the animation.

| Component | ARIA / a11y contract |
|---|---|
| `createDialog()` | Modal. `role="dialog"` + `aria-modal="true"` + `aria-labelledby`/`aria-describedby`. Opening moves focus to body → footer → close-button → root, in that priority order (visible-element–filtered, `[autofocus]` wins over all of it — §10.3.1c); `Tab`/`Shift+Tab` are trapped inside (plain DOM order, unaffected by the above); `Escape` closes and returns focus to the triggering element; every sibling of the portal is set `inert` while open. The call draws nothing in place: open it from a button of your own, with `dlg.open()` or through your state (`open`, `defaultOpen`, `onOpenChange(next, reason)`, §6). `reason` is `'overlay' \| 'close-button' \| 'escape' \| 'api'`, the last for `dlg.open()`/`dlg.close()`. `isOpen()` is false as soon as it starts to close. `returnFocus` (§10.3.1) controls where focus goes on close |
| `createPopup()` | `role="menu"` dropdown. Trigger gets `aria-haspopup="menu"` + `aria-expanded`; every menu child is auto-wrapped with `role="menuitem"`, its `class` merged (not replaced) with `.ric-popup__item`. `ArrowUp`/`ArrowDown`/`Home`/`End` move focus among items; `Escape` closes and restores focus to the trigger. Activating a menuitem (click; for a `<button>` item, `Enter`/`Space` fire a native click) closes the menu and returns focus to the trigger too (APG menu button pattern) — set `closeOnSelect: false` to opt out (checkbox-style menus); a `disabled: true`/`aria-disabled="true"` item, or one whose `role` was overridden away from `'menuitem'` (e.g. a separator), never triggers this regardless of `closeOnSelect` (§10.3.1d). `openAt({x,y} \| MouseEvent)` opens at an arbitrary point instead of a trigger button — the same close-on-select behavior applies to menus opened this way. `trigger` is the button (§10.3.1a); omitting `trigger` renders nothing (an `openAt`-only menu), and `openAt(element)` opens anchored to that element like a trigger — the canon for a "⋯" menu on every row (§10.3.1f, `2.0.0-alpha.27`). Menu-open state is exclusive with `createDropdown` within the same app (opening one closes any other open popup/dropdown) |
| `createToast()` | `toast.show(msg, { type, duration })` queues a notification; `type: 'error'` renders `role="alert"`/`aria-live="assertive"`, everything else `role="status"`/`aria-live="polite"`. `duration: 0` disables auto-dismiss (manual close only). Never steals focus |
| `createTooltip()` | `aria-describedby` is put on the **first element child** (the element that takes focus; a value you set there is kept and the tooltip id appended), or on the wrapper `<span>` when the children are text only. Shown on hover or when focus enters the wrapper (keyboard `Tab` included), dismissed when focus leaves, on mouseleave, and on `Escape` — also when it was shown by hover alone. FACT below (`2.0.0-alpha.36`). `placement: 'auto' \| 'top' \| 'bottom' \| 'right' \| 'left'`, `'auto'` picks a side that fits the viewport |
| `createDropdown()` | Generic popover (not a menu): trigger gets `aria-haspopup="dialog"` + `aria-expanded`; body content's semantics are entirely up to you. `trigger` is the button (§10.3.1a). The body is never narrower than the trigger, nor than 160px. Shares position-flip logic and the exclusive-open registry with `createPopup` |

### FACT: keyboard and focus behavior of the floating components (`2.0.0-alpha.36`)

- **`createTooltip` appears on keyboard focus.** The component listens for `focusin`/`focusout`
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
- **Arrow keys in a `createPopup` menu skip natively `disabled` items.** A `disabled`
  `<button>` cannot take focus; before `2.0.0-alpha.36` `ArrowDown` stopped in front of it and the
  items after it could not be reached with the arrow keys. `Home`/`End` go to the first/last
  focusable item. An `aria-disabled="true"` item takes focus and is still visited (and still
  does not close the menu, §10.3.1d).
- **`popup.close()` / `dropdown.close()` return focus when it would otherwise be lost.** If focus
  is inside the body when `close()` is called (the usual case: a button in the body calls it),
  focus goes back to the element that opened the body, as `Escape` does. If focus is elsewhere,
  `close()` does not move it.
- **A closing `createPopup` / `createDropdown` does not handle keys.** The body stays in the DOM
  until its closing animation ends (about 0.2 s). During that time `ArrowUp`/`ArrowDown`/`Home`/
  `End` and `Escape` are left alone, so they reach whatever has focus now — for example an input
  that the chosen item has just opened. In `2.0.0-alpha.39` and earlier the closing menu still
  took them: the arrow keys, `Home` and `End` moved focus into the closing menu (and the caret in
  the input did not move), and `Escape` pulled focus back to the element that had opened it.
- **`toast()` need not be called in `render`.** Registering with `app.use(createToast())` is
  enough for `toast.show()`; the call form exists only for symmetry with the other components
  and renders nothing.

### FACT: `createPopup`/`createDropdown` horizontal position rule

Both flip below/above the trigger based on available vertical space (as before), and
resolve their horizontal position in the same three steps once the body's width is known:
1. If it fits starting at the trigger's left edge (`rect.left`), that's where it goes.
2. Otherwise, align it to the trigger's **right edge** instead (`rect.right - width`) — this
   keeps the body visually anchored under/over the trigger rather than jumping to an
   unrelated part of the screen.
3. If even that overflows the viewport (content wider than the viewport itself), the
   position is clamped into `[8px, innerWidth - width - 8px]` as a last resort.

Before the body's width has been measured (the first paint of an open, pre-`requestAnimationFrame`,
body rendered `visibility: hidden`), the body is placed at `left: 8px` — the same margin steps 2/3
clamp into — rather than at the trigger's own position (`rect.left`, or `x` for `openAt`); the real
position from steps 1–3 replaces this placeholder once measured (`2.0.0-alpha.5`, #14). This keeps
the width available to the body during measurement close to the full viewport width regardless of
where the trigger sits, so `offsetWidth` reflects what the content actually needs — anchoring the
placeholder near the trigger instead (`2.0.0-alpha.4` and earlier) constrained that available width
to `innerWidth - rect.left`, so a trigger near the viewport's right edge measured a falsely small
`offsetWidth` for wrappable content, which steps 2/3 then anchored flush against the right edge
with no margin to spare.

### FACT: popup/dropdown positioning is viewport-based, with no containing-block search (v1→v2 parity audit #14)

The three steps above (and the below/above flip) are computed purely from
`window.innerWidth`/`innerHeight` and the trigger's `getBoundingClientRect()` — there is
no search up the DOM tree for a `position: fixed`'s actual containing block. v1's
`_popup_utils.js` had this search (`_get_portal_cb`, walking ancestors of `.ric-page` for
a `backdrop-filter`/`transform`/`filter` that would change what a `position: fixed`
descendant is actually positioned relative to) plus `_get_expand_ref` (finding a "logical
container" to decide which way an icon-mode menu should expand). Neither is ported to v2:
there is no `.ric-page` concept to search from, and `createPopup`/`createDropdown` already
treat the viewport as ground truth. **Since `2.0.0-alpha.26` that assumption always holds**:
the app's portal is in the top layer (§7 FACT), so a `position: fixed` element inside it is
positioned relative to the viewport no matter which `backdrop-filter`/`transform`/`filter`
the app's ancestors carry. Before that release (and in browsers without the Popover API,
where nothing is lifted) the popup's left/top were off by the offset of the nearest such
ancestor — e.g. ~300px below the trigger for an app inside a `transform`ed box 300px down the
page (measured in `tests/browser/uiTopLayer.test.ts`).

#### 10.3.1 FACT: dialog focus-return control (`returnFocus`)

By default, closing a dialog returns focus to whatever `document.activeElement` was
**at the moment it opened** (the APG-recommended behavior). This is not always what you
want: if the dialog was opened via `dlg.open()` from a non-focusable trigger (a `<span>`
click handler, say), "whatever happened to be focused right before that click" can be an
unrelated element (e.g. a number input the user was last typing into) — restoring focus
there can surface as spurious `focusin` events to app-level focus listeners.

Pass `returnFocus` as a prop, or for one opening as `dlg.open({ returnFocus })`, which wins over the prop.

`returnFocus` accepts:
- omitted (default): APG behavior, restore focus to the pre-open `activeElement`.
- `false`: do not restore focus at all. No element is focused programmatically — once the
  dialog's DOM is removed, the browser's own default (moving focus to `document.body`)
  takes over. This is "do nothing," not "explicitly focus `document.body`."
- an `Element`: restore focus to that element specifically, regardless of what was focused
  when the dialog opened.

### 10.3.1c FACT: dialog initial focus (`[autofocus]` / already-focused)

When a dialog opens, it decides where to send focus in this order:

1. **Already focused, do nothing.** If `document.activeElement` is already inside the
   dialog's root when the initial-focus step runs, it is left alone — this lets a
   `createFocusWhen` call (or any other consumer code that focuses something during the
   same open) win, instead of being overridden a moment later when the dialog's own
   entrance-animation/700ms-backstop timer fires. (If focus is on the dialog root element
   itself — the fallback target from a *previous* run of this same step, see 3 below — this
   case is skipped and the search continues to steps 2/3, rather than being treated as
   "already focused.")
2. **`[autofocus]`.** The first visible focusable descendant (searched across the whole
   dialog, DOM order) carrying the standard HTML `autofocus` attribute (`{ autofocus:
   true }` on a `RicNode` — same idea as native `<dialog>`'s focusing steps) wins over
   everything below — so an autofocus target anywhere in the dialog still beats the
   header's close button or the body's own first focusable.
3. **Body, then footer, then the close button, then the dialog root.** Falls back, in
   order, to: the first visible focusable descendant *inside* the dialog's children (the
   `dialog-body` region, §14 filtering applies); if none, the first one *inside*
   `actions` (the `dialog-footer` region); if none, the header's close button
   (`.ric-dialog__close`); and if that isn't present either, the dialog root itself.
   Changed in 2.0.0-alpha.9 (App-E #4) — before that, this step was simply "first
   focusable in DOM order," which always landed on the header's close button (DOM order
   is header → body → footer) even though the close button is rarely what a dialog's
   opener actually wants focused first. The `Tab`/`Shift+Tab` trap's cycle order is
   unaffected by this change — it is still plain DOM order (`[close, ...body,
   ...footer]`); only which element receives focus *the moment the dialog opens* moved.

This runs on both the CSS `animationend` path and the 700ms fallback timer (§10.3, whichever
fires first; the other is a no-op) — step 1 makes both of those safe to skip when something
else already moved focus in the meantime.

### 10.3.1a FACT: `trigger` is your button (`2.0.0-alpha.43`)

`createPopup` and `createDropdown` take the button that opens them as a node:

```js
menu({ trigger: uiButton({ variant: 'ghost', 'aria-label': 'Actions' }, uiIcon(MORE)) }, …)
dd({ trigger: 'Filter' }, …)
```

- The first `<button>` in `trigger` gets `aria-haspopup`, `aria-expanded`, `data-ricdom-role` and the click that
  opens and closes. Everything else on it stays: variant, size, `class`, `disabled`, `title`, `data-*`. Your own
  `onclick` runs first. It is also found inside a wrapper, for example a tooltip around the button.
- Without a `<button>` in it (text, an icon, a list of both) `trigger` becomes the content of an ordinary `uiButton`.
- The node you passed is not changed, so the same object may be passed on every render.
- Up to `2.0.0-alpha.42` the look was described with settings: an object `{ icon, label, ghost, size }` for
  `createPopup`, the props `label`/`icon`/`ghost`/`chevron` for `createDropdown`, `triggerChildren`/`triggerVariant`
  for `createDialog`. They are gone. For an arrow, put an icon or a `▾` into the button.

### 10.3.1b FACT: `createTabs` panel-less mode

If no `TabItem` in `items` has a `children` field, `createTabs` renders only the tab list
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

### 10.3.1d FACT: `createPopup`'s `closeOnSelect` (menu close-on-activate)

By default (`closeOnSelect` omitted or `true`), activating a menuitem closes the menu and
restores focus to the trigger — this is implemented by wrapping the item's own `onclick`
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
- Applies identically regardless of how the menu was opened — from the trigger button or
  via `openAt()`.
- **A child whose `role` is not an item role is not an item at all** (`2.0.0-alpha.28`). Children
  are menu items when their `role` is omitted (it becomes `'menuitem'`) or is `'menuitem'`,
  `'menuitemcheckbox'` or `'menuitemradio'`. Any other `role` — a divider
  `div({ role: 'separator', class: 'ric-popup__sep' })`, a `'group'`, `'none'` — is passed
  through untouched: no `data-ricdom-role="popup-item"`, no `tabIndex`, no `.ric-popup__item`.
  Arrow keys / Home / End therefore skip it, and it keeps its own look. Before this release
  every child got those three, so focus stopped on dividers and dividers picked up the item
  border and hover color (an app reported overriding them by hand).

### 10.3.1e FACT: `createPopup`/`createDropdown` light dismiss (2.0.0-alpha.12)

Both close on an outside `pointerdown` — and, unlike a click landing on `.ric-popup__overlay`
in earlier versions, that same pointerdown/click is **not** consumed: it reaches whatever
element is actually under the pointer. This mirrors HTML's `popover="auto"` light-dismiss
behavior rather than a modal backdrop.

- The overlay element (`.ric-popup__overlay`, role `popup-overlay`) is still rendered while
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
  bind/unbind pattern already used for the `Escape` listener). It closes (`doClose()`, with
  **no** forced focus restore — unlike `Escape` or menuitem activation, which both call
  `closeAndRestoreFocus()`) whenever the event's target is outside both the rendered body and
  the trigger button.
- A click landing back on the trigger button itself is deliberately excluded from this check
  and left entirely to the trigger's own `onclick` (the existing open/close toggle) — the two
  mechanisms never both fire for the same click, so a second click on the trigger closes
  exactly once and still restores focus to it (via `closeAndRestoreFocus()`).
- Applies identically to a popup opened via `openAt()` with no trigger button ever clicked —
  every `pointerdown` outside the rendered body then counts as "outside" (§10.3.1a). The one
  exception is the element passed to `openAt(element)` (§10.3.1f), which is treated like a
  trigger: `openAt` itself does the toggle.
- `createDialog`'s own `.ric-dialog__overlay` is unaffected by this — it stays a modal
  backdrop (`pointer-events: auto`, closes on click, `reason: 'overlay'`) by design; a dialog
  is not meant to let clicks fall through to whatever is behind it.

### 10.3.1f Canon: a "⋯" menu on every row is one `createPopup()` opened with `openAt(element)` (`2.0.0-alpha.27`)

A list whose rows each carry a "⋯" button does not register one popup per row. Register one
`createPopup()`, call it in render **without `trigger`** (it then renders nothing and returns
`null`), keep "which row" in state, and open it from the row's button:

```js
let menu; // app.use(createPopup()) in setup
// in render:
menu(uiButton({ key: 'rename', onclick: () => rename(s.menuRow) }, 'Rename')),
...rows.map((row) => uiButton(
  { 'aria-haspopup': 'menu', onclick: (e) => { s.menuRow = row.id; menu.openAt(e.currentTarget); } },
  '⋯',
)),
```

- `openAt(element)` places the menu exactly like a trigger-opened popup: under the element's
  bottom edge, or above its top edge when it does not fit below (it never covers the button),
  aligned to the element horizontally and clamped into the viewport. The point forms,
  `openAt({ x, y })` / `openAt(mouseEvent)`, are unchanged and remain the right choice for a
  right-click context menu.
- Calling `openAt` with the element the menu is already open on closes it (the toggle a
  trigger button has). Calling it with another element moves the menu there in the same
  click, even while the previous one is still animating closed. Focus returns to that element
  when the menu closes via `Escape` or by choosing an item.
- Because it is a regular popup, the menu also gets the top layer (§7), arrow-key navigation,
  light dismiss (no document listener of your own) and the exclusive "one popup open at a
  time" rule. Set `aria-haspopup="menu"` (and `aria-expanded` if you track it) on the row
  buttons yourself — they are your elements.
- **Give the items `key`s when the content depends on the row.** One popup serves every row,
  so when it reopens on a different row, its item list is diffed against the previous row's.
  Without keys, items are matched by position: the DOM node that was "Cut" becomes "Chrome".
  A click already in flight on the closing menu (an end-to-end test that grabbed the element a
  moment earlier) then lands on the wrong action. `key: 'act:cut'`, `key: 'launch:chrome'`, …
  keep each action on its own node.
- **It closes when the row scrolls.** The menu stays where it was opened (`position: fixed`),
  so if the list scrolled under it, it would sit next to another row while still acting on the
  first one — "Move to trash" on the wrong file. Since `2.0.0-alpha.28` any scroll of an element
  that contains the anchor element, or of the page, closes it (§10.3.1g).
- **`uiInlineMenu` was removed in `2.0.0-alpha.28`.** It positioned itself with
  `position: absolute` inside its parent in a fixed `anchor` direction, so on rows near the bottom
  of the screen or of a scroll container it opened downward and was cut off. It was deprecated in
  `2.0.0-alpha.27`; its one consumer (App-B) migrated to this canon and reported it could delete
  its own direction measuring, outside-click listener and `position: relative` rows.

### 10.3.1g FACT: popups and dropdowns close on scroll, and shrink to fit (`2.0.0-alpha.28`)

Both stay at the spot where they opened (`position: fixed`), so two situations used to leave
them in the wrong place:

- **Scroll.** A `scroll` of the page (document), or of any element that contains the element the
  menu was placed against (its trigger, or the element passed to `openAt(element)`), closes the
  menu. Scrolling inside the menu itself (see below) does not. A menu opened at a point with
  `openAt({ x, y })` has no anchor element and closes only when the page scrolls, so an
  unrelated region that scrolls by itself (a log pane following its end) does not close a
  context menu. A wheel scroll is not a `pointerdown`, which is why light dismiss (§10.3.1e) did
  not cover this.
- **Too tall for either side.** The menu opens below its anchor, or above when there is more room
  above (§10.3.1). When the measured height fits neither, the body gets a `max-height` that keeps
  it 8px inside the viewport on the chosen side and scrolls internally (`overflow-y: auto`), so
  every item stays reachable. Before `2.0.0-alpha.28` it overflowed the viewport (in a 100px-tall
  window, 6 of 7 items of an upward theme menu were above the top edge).
- **The 8px is measured to the outer edge.** `.ric-popup__body` and `.ric-dropdown__body` are
  `box-sizing: border-box`, so `max-height` (and their `min-width: 160px`) include padding and
  border. In `2.0.0-alpha.28`–`30` they were `content-box`: the limited body was taller than its
  `max-height` by its padding and border and ended past the viewport edge (popup 2px, dropdown
  18px in the light theme), and the minimum width was 160px plus padding and border. If your CSS
  sets a `width`/`min-width`/`max-height` on these bodies, it now means the outer size.

### 10.3.2 Stateful — `createFocusWhen`

The `ricdom/ui` successor to v1's `focus_when`, for moving focus to a specific element on a
condition's rising edge — a case `createDialog`'s own "focus the first focusable element on
open" behavior doesn't cover (you want a *particular* field focused, or you want this
outside of a dialog opening at all, e.g. once a streamed response finishes).

```ts
const fw = app.use(createFocusWhen());
// inside render:
fw(refName: string, condition: boolean): null
```

- Registered via `app.use()` like the other stateful components (§6); calling it without
  `use()` logs the same one-time `console.error` and does nothing.
- Call it during `render`, once per `ref` you want to drive. It tracks each `refName`'s
  previous `condition` independently, so one instance can drive multiple refs.
- On the **false→true rising edge only**, once that render has committed (§5's portal-ref
  FACT — this works even for a `ref` inside a portal that's appearing for the first time in
  this same render), it calls `app.refs.get(refName)?.focus()`. `condition` staying `true`
  across renders does not refocus; a false→false or true→false transition does nothing.
- If `refName` doesn't resolve to a focusable element by the time the render commits, it
  logs one `console.warn` (dev builds only — see §8's `applyTheme` warning FACT for which
  `ricdom/ui` build counts as "dev") and otherwise does nothing — it never throws.
- Always returns `null` — it exists for its side effect, not to contribute to the render
  tree.

### 10.3.3 Stateful — layout/composite (2.0.0-alpha.3 docs addition)

All `app.use()`d like the rest of §10.3. These were implemented in Phase 3b/3c but missed
the initial docs pass (§20 of the design doc) — added here with the same FACT-only
treatment as the rest of this table.

| Component | ARIA / a11y contract |
|---|---|
| `createTabs()` | `role="tablist"`/`"tab"`/`"tabpanel"`, `aria-selected`, roving `tabindex` (active tab `0`, others `-1`). **Automatic activation**: `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown` move focus *and* switch the active tab in the same step (not focus-only); `Home`/`End` jump to the first/last tab. State: `value` (§6), the key of the tab. A `value` that is not in `items` shows the first tab, and `getValue()` returns the key that is shown. `variant: 'line' \| 'pill'`. See §10.3.1b for the panel-less (no `TabItem.children`) mode |
| `createSplitter()` | Two-pane resizable layout: `side` is the content of the panel that has a size, the children are the rest, `placement: 'left' \| 'right' \| 'top' \| 'bottom'` is where the side panel goes. The divider is `role="separator"` + `aria-orientation` + `aria-valuenow`/`aria-valuemin`/`aria-valuemax` (the last omitted without `maxSize`) + `tabIndex: 0`; resizes via mouse drag or arrow keys (10px per keypress, in the direction that grows the side panel). States: `size` in px and `open` (§6). `onSizeChange(next)` fires once per drag (on `mouseup`) or once per keypress, never during a drag; if your app holds the size and does not take the new one, the panel goes back. The size shown and returned by `getSize()` is always between `minSize` (60) and `maxSize`. The collapse button (`collapsible: false` removes it) gets `aria-label: 'Expand' \| 'Collapse'` |
| `createScrollPane()` | A scrollable container that auto-follows new content at the `follow: 'bottom' \| 'top' \| 'none'` edge (within `threshold` px) unless the user has scrolled away from it — no ARIA role of its own (it's a plain `overflow: auto` region, not a live-region announcer). All other props go to its `<div>`. `pane.scrollToBottom()`/`scrollToTop()` force a scroll regardless of the current follow state |
| `createCollapseBox()` | Headless animated show/hide container (`open`, `direction: 'vertical' \| 'horizontal' \| 'both'`, `duration` in ms, `easing`) with **no trigger of its own** — unlike `createAccordion`, it has no button to hang `aria-expanded` on, so *you* put `aria-expanded` + `aria-controls: box.idFor(key)` on your own trigger to satisfy the APG disclosure pattern (`idFor(key)`, key optional, gives the stable `id` the box renders with). Supports multiple concurrent instances distinguished by a `key` prop (sparse list animation). Completion is detected via `transitionend` (not `animationend` — height/width targets are per-instance dynamic values, not expressible as fixed `@keyframes`) with the same 700ms fallback as the rest of §10.3 |
| `createAccordion()` | Each item's header is a real `<button aria-expanded aria-controls>` (so `Enter`/`Space` activation is native, no extra keydown handling needed); its panel is `role="region"` + `aria-labelledby`, and gets the `inert` attribute while closed (excluding it from keyboard focus and the accessibility tree — the CSS `grid-template-rows` close animation still runs visually, since `inert` does not affect rendering; see §10.3.3b). It does **not** get `hidden` (as of `2.0.0-alpha.23`). State: `open`, an object `{ [key]: boolean }` (§6, §10.3.3a). `multi: false` makes it single-open (exclusive, closes any other open panel) instead of the default multi-open |

### FACT: `createScrollPane` stops following as soon as the user scrolls away (`2.0.0-alpha.36`)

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

### FACT: `createCollapseBox` opened with no content shows content added later at once (`2.0.0-alpha.36`)

When a box opens and its measured content size is 0 (no children yet), there is nothing to
animate; the box is open immediately and children added in a later render are visible in that
render. Before `2.0.0-alpha.36` the box stayed in its "opening" state with `height: 0px` until a
700ms safety timer, because a `0px → 0px` change fires no `transitionend` — content added in
that window was invisible (opening an empty folder, then adding an item to it).

### 10.3.3a FACT: `open` as an object (`createAccordion`, `createTweakPanel`)

These two have several things to open, so `open` and `defaultOpen` are objects: `{ general: true }`. The keys are
the `key` of the items, or for the tweak panel the path of the folder (`'outer.inner'`). A missing key is closed.

- `onOpenChange(next, key)` gets the complete next object, so `onOpenChange: (next) => { s.open = next; }` is
  all you need. `key` is the one that was clicked. With `multi: false`, `next` has every other item at `false`.
- **While your app holds the state, `next` is derived from the `open` of the most recent render**, not from
  your live state. If a second click lands before the render of the first one is done (measured by a pilot
  consumer: a 227ms render, clicks 150ms apart → 2 of 3 toggles applied), the first toggle is lost. This is
  the ordinary contract of such components (same as React). When renders are heavy, take only the one
  entry: `onOpenChange: (next, key) => { s.open = { ...s.open, [key]: next[key] }; }`.
- There is **no `setOpen()`**: passing `open` is the one way to drive it from outside, as `value` is for tabs.

### 10.3.3b FACT: a closed accordion panel / tweak folder body is `inert`, not `hidden` (2.0.0-alpha.23)

Applies to `createAccordion` panels (`.ric-accordion__body`) and `createTweakPanel` folder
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
  `2.0.0-alpha.23`).
- Why not `hidden`: the library's own `display: grid` rule is an author rule and outranks
  the user-agent `[hidden] { display: none }`, and `hidden` has no accessibility semantics
  of its own — so through `2.0.0-alpha.22` a closed body was still rendered, its inputs were
  still reachable with `Tab`, and they were still listed in the accessibility tree (measured by
  the App-M pilot in Chromium 140 and 154; earlier versions of this document claimed
  the opposite). If you select closed bodies in CSS or tests, use `[inert]` (or
  `aria-expanded="false"` on the header), not `[hidden]`.

### 10.4 Stateless — text

| Component | Notes |
|---|---|
| `uiMdPre(props?, ...children)` | Renders a practical Markdown subset (headings, bold/italic, inline code, fenced code blocks with `` ``` ``/`~~~`, bullet and ordered lists with a `start` attribute, blockquotes, tables with alignment, horizontal rules, links, images) to a `RicNode` tree — no external parser dependency. `href` values with a `javascript:`/`data:`/`vbscript:` scheme (case-insensitively, after stripping control characters) are rendered without an `href` attribute at all; every other scheme (including custom ones like `app://`) passes through unmodified — this is a blocklist, not a whitelist, by design. `transformText(str)` post-processes plain-prose text nodes only (never code); `transformImageSrc(src, alt)` rewrites image sources before they're used. Both hooks fall back to the untransformed input and log `console.error` if they throw or return the wrong type — a broken hook degrades the rendered output, it does not break the page |
| `uiCodePre(props?, ...children)` | `<pre><code>` for a code string or (`obj` prop) a `JSON.stringify`'d object. Colored by the theme's `--ric-code-bg`/`--ric-code-fg`, which every bundled theme defines (light themes use a light code background, e.g. `#f6f8fa` in `light`). If `window.hljs` (highlight.js) is present, output is syntax-highlighted; if not, one `console.warn` per session explains how to enable it, and plain text is shown |

**Unknown fence languages (`2.0.0-alpha.36`).** `uiMdPre` (the language after `` ``` ``) and
`uiCodePre` (`lang`) ask `hljs.getLanguage(name)` first and show plain text when highlight.js
does not know the name. Before `2.0.0-alpha.36` they called `hljs.highlight()` and caught its
exception, but highlight.js writes a `console.error` before it throws — once per render, and
also for every partial name while a reply is streamed (`` ```js `` passes through `` ```j ``).
`createMdEditor` (`ricdom/md-editor`) colours fences with the same check since
`2.0.0-alpha.37`; in `2.0.0-alpha.36` and before, its mirror still wrote that error on the
first render and on every keystroke while the text held a fence in an unknown language.

### 10.5 Rest-spread contract

Every stateless control/layout/text component that accepts arbitrary extra props (id,
`data-*`, `aria-*`, event handlers, etc.) spreads them onto the returned node in this
order: `...rest` first, then the component's computed `tag`/`class`/`data-ricdom-role`
(and, where the component wraps an inner element like `uiCheckbox`'s `<input>`, the
props that belong to that inner element are isolated and never merged into `rest`, so a
caller cannot accidentally shadow them). Passing `class` through `rest` extends rather
than replaces the component's base class (`mergeClass`), while any other computed field
you might collide with (`data-ricdom-role`, `type`, …) always wins over what you pass. `tag` is not a
prop: an object with a string `tag` is an element node (§1.1).
In TypeScript, the props of a component are its own props plus `AttrsOf<K>` (§1.3) of the element
that receives the extra props: `UiButtonProps` has the attributes of a `<button>`, `UiPanelProps`
those of a `<section>`. Anything else is an error, so `uiButton({ varient: 'primary' })` and
`uiButton({ disabeld: true })` are caught (`2.0.0-alpha.42`; before, the props types accepted any
key with any value).

### 10.6 Stateful — `createTweakPanel`

Also `app.use()`-registered (§6). Builds a parameter panel from a `data` object in three
tiers: `data` alone infers a row per property from its runtime type (Tier 1); `keys`
overrides individual rows or folders by property name (Tier 2); `rows`/a folder's
`keys[k].rows` append hand-built `RicNode`s (Tier 3).

#### FACT: `keys[k].get`/`set` — rows that don't read/write `data`

A `keys` entry may carry `get?: () => unknown` and/or `set?: (v: unknown) => void`. When
either is present, that row's value comes from `get()` (not `data[k]`) and writes go to
`set()` (not `data[k] = v`) — `data[k]` is never touched for that row. This is how you
expose a value that doesn't live in `data` at all (e.g. a center distance derived from a
module/teeth pair): give `keys` an entry for a property name that doesn't exist in `data`,
with a `get`. Rows declared this way (key present in `keys`, absent from `data`) render
*after* all of `data`'s own rows, in the order they appear in `keys`. If `get` (or `set`)
throws, `createTweakPanel` logs `console.error` and continues rendering (`get` falls back
to `undefined` for that render) — a broken hook degrades one row, it does not break the
panel.

#### FACT: `keys[k].rows` — per-folder Tier 3

A folder-shaped `keys` entry (the property's value is a plain object) may also carry its
own `rows: RicNode[]`, appended at the end of that specific folder's body — distinct from
the panel-level `rows` prop, which only ever appends to the very end of the whole panel.
Use this to put a hand-built row (e.g. a "reset this section" button) inside a particular
folder rather than at the panel's outer edge.

#### FACT: a folder is a `<button aria-expanded>` + `<div role=region inert>`, not `<details>` (v1→v2 parity audit #15)

v1's `ui_tweak.js` rendered a folder as a native `<details>`/`<summary>` pair. v2 renders
`tweak-folder-header` as a `<button aria-expanded aria-controls>` and `tweak-folder-body`
as a `<div role="region">` that carries `inert` while closed (matching the same
open/close-state pattern as `createAccordion`, §10.3.3; the `inert` vs `hidden` FACT is in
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
`<span class="ric-tweak-folder__summary" data-ricdom-role="tweak-folder-summary" aria-hidden="true">`.
It is not rendered while the folder is open, nor when `summary` is `null`/`undefined`/`''`;
on a leaf row (a non-folder `keys` entry) it is ignored. Layout: the label keeps its natural
width, and the summary takes all the remaining header width left-aligned (`white-space:
nowrap`, `overflow: hidden`, `text-overflow: ellipsis`), so a long summary is clipped with an
ellipsis while the label and the chevron stay fully visible. It is `aria-hidden` because it
duplicates information that is available once the folder is opened — it does not become part of
the header button's accessible name. The role `tweak-folder-summary` is registered in §11.

#### FACT: which folders are open

Folders follow §6 and §10.3.3a. The key is the path, the same as for `isOpen(path)`:

```js
tweak({ data: s.params, defaultOpen: { shadow: true, 'shadow.color': true } });                        // the panel remembers
tweak({ data: s.params, open: s.folders, onOpenChange: (next) => { s.folders = next; } });   // your app decides
```

#### FACT: every folder carries `data-ricdom-tweak-key` (2.0.0-alpha.23)

The folder container (`div.ric-tweak-folder`, `data-ricdom-role="tweak-folder"`) now carries
`data-ricdom-tweak-key="<path>"` with the same dot-joined key chain as a leaf row
(`"outer.inner"` for a folder nested one level deep) — and the same key `open`/`onOpenChange`
use. A folder and a leaf row can be told apart by `data-ricdom-role` (`tweak-folder` vs
`tweak-row`); `[data-ricdom-tweak-key="x"] > .ric-tweak-folder__header` reaches a folder's
header.

#### FACT: every leaf row carries `data-ricdom-role="tweak-row"` + `data-ricdom-tweak-key`

Every leaf row (number/range/checkbox/text/select/radiobutton/color, and the `get`/`set`
computed rows above) has its outer container marked `data-ricdom-role="tweak-row"` and
`data-ricdom-tweak-key="<path>"`, where `<path>` is the dot-joined key chain from the
panel's root (`"outer.inner"` for a property nested one folder deep) — a stable hook for
E2E tests or custom CSS that doesn't depend on row order or DOM structure. The checkbox row
is the one exception to the usual row shape: because `uiCheckbox` renders its own
`<label>` internally, the checkbox row has no separate `.ric-tweak-row__label` `<span>`
(every other row type does) — the role/key attributes are still present on its container.

---

## 11. `data-ricdom-role` registry

Every `ricdom/ui` component's rendered root (and several internal parts) carries a
`data-ricdom-role` attribute for stable E2E/CSS targeting that does not depend on class
names or DOM structure. Portal-root elements of dialog/popup/toast/tooltip/dropdown carry
this too, distinct from their trigger element's role (if any). As of 2.0.0-alpha.2 this
extends to sub-parts of the portal-mounted components, not just their root:

`button` `input` `textarea` `checkbox` `radiogroup` `select` `range` `color` `separator` `progress`
`text` `icon` `col` `row` `grid` `panel` `md-pre` `code-pre` — `dialog` `dialog-overlay`
`dialog-header` `dialog-title` `dialog-body` `dialog-footer` `dialog-close` `popup`
`popup-trigger` `popup-overlay` `popup-item` `toast` `toast-item` `toast-msg`
`toast-close` `tooltip` `tooltip-trigger` `dropdown` `dropdown-trigger` —
`scroll-pane` `splitter` `splitter-side` `splitter-main` `splitter-divider`
`splitter-toggle` `collapse-box` `accordion` `accordion-item` `accordion-header`
`accordion-body` `accordion-title` `tabs` `tabs-bar` `tabs-tab` `tabs-panel`
— `tweak-panel` `tweak-title` `tweak-folder` `tweak-folder-header` `tweak-folder-body`
`tweak-row` `tweak-folder-summary` (§10.6) — `md-editor` `md-editor-mirror` (§13, `ricdom/md-editor`; the
`<textarea>` inside it keeps the plain `textarea` role, unchanged).

`popup-overlay` is shared by `createPopup` and `createDropdown` — both use the same
`.ric-popup__overlay` element and role. Dialog's sub-part roles map onto its existing CSS
classes one-to-one: `dialog-overlay` → `.ric-dialog__overlay`, `dialog-header` →
`.ric-dialog__header`, `dialog-title` → `.ric-dialog__title`, `dialog-body` →
`.ric-dialog__body`, `dialog-footer` → `.ric-dialog__footer`, `dialog-close` →
`.ric-dialog__close`.

**Sub-part role audit (2.0.0-alpha.8, pilots 5-7 = App-C / App-B / App-I, three Electron apps migrating at once)**: `createPopup`'s trigger button now carries
`popup-trigger` (it had `aria-haspopup="menu"` but, unlike `createDropdown`'s
`dropdown-trigger`, no role — an inconsistency, now fixed). `createTooltip`'s hover/focus
wrapper (`.ric-tooltip`, the trigger — not the floating `tooltip` popup) now carries
`tooltip-trigger`, for the same reason. `createToast`'s per-item message text
(`.ric-toast__msg`) now carries `toast-msg`, so it can be targeted separately from the
whole item (`toast-item`) or its close button (`toast-close`). `createTweakPanel`'s
optional `title` (`.ric-tweak__title`) now carries `tweak-title`.

**Deliberately not roled** (same audit): the per-row label spans/legends inside
`createTweakPanel` rows and folders (`.ric-tweak-row__label`, `.ric-tweak-folder__label`)
and the JSON-fallback preview (`.ric-tweak-row__json`). Unlike the roots above, these
repeat once per row/folder and the row/folder container already carries a unique hook
(`data-ricdom-tweak-key` on the row, `tweak-folder` role on the folder) — combine that with
the class name (e.g. `[data-ricdom-tweak-key="x"] .ric-tweak-row__label`) instead. Also not
roled: plain unclassed wrapper `<span>`s used purely to group text (e.g. `createTooltip`'s
default string-content wrapper) — they carry no `ric-*`
class in the first place, so they were out of scope for this audit (which only looked at
elements that already have a `ric-*` class but no role).

The core library itself uses `data-ricdom-role="portal"` for the auto-generated portal
sentinel (§7) and `data-ricdom-ref` (a different attribute) for `ref`-registered elements
(§5).

---

## 12. Icons

An icon is data, not markup: `{ v?: string; s?: number | null; p?: string | string[] }`
(`v` = viewBox, default `'0 0 24 24'`; `s` = stroke width, omitted → 2, a number → that
width, `null` → filled/no-stroke mode; `p` = one or more SVG path `d` strings).
`uiIcon(descriptor, props?)` (`ricdom/ui`) turns a descriptor into an `<svg>` `RicNode` —
`size` (default `'1em'`, follows the surrounding font size), `label` (present →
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

Of the 36 bundled icons, all but `contrast` are original to this project (simple
geometric shapes in a Lucide-compatible style); `contrast` is derived from Lucide (ISC
license) — see `THIRD_PARTY_NOTICES.md` for full attribution.

---

## 13. `ricdom/md-editor` (opt-in subpath)

`createMdEditor()` is a "`uiTextarea` with Markdown syntax colors" — the DOM element the
consumer touches is a real `<textarea>` with the exact same contract as `uiTextarea`
(§10.1): every prop `uiTextarea` accepts, plus `ref`, `class`, `style`,
`onkeydown`/`onpaste`/`ondrop`/`ondragover`, `spellcheck`, and `autoResize`, lands on that
same `<textarea>` — `app.refs.get(ref)` resolves to it, `createFocusWhen` works unchanged,
and the caret, IME composition, undo history, spellcheck, and screen-reader behavior are
all the browser's native textarea behavior, untouched.

Added as a **separate subpath** (`import { createMdEditor } from 'ricdom/md-editor'`), not
as part of `ricdom/ui` — a consumer who never imports it pays nothing: `ricdom/ui`'s own
bundle (`dist/ricdom-ui.iife.min.js`) does not contain `createMdEditor`/`tokenizeMarkdown`
(verified by grepping the built bundle). It ships its own IIFE
(`dist/ricdom-md-editor.iife.min.js`, `globalName: ricdomMdEditor`) that is self-contained
at the JS level (it bundles its own copy of `uiTextarea` and the shared `ricdom/ui`
internal helpers it needs) — but its component's CSS (`.ric-md-editor*`, `.ric-md-*` token
classes) lives in the single `ricdom-ui.css` stylesheet (§9), per the "CSS ships as one
file" policy, so a consumer still needs `ricdom-ui.css` loaded for it to look like
anything.

It is a stateful part like `createScrollPane` — register it with `app.use()` (§6):

```ts
const md = app.use(createMdEditor());
// inside render:
md({ value: s.body, oninput: (ev) => { s.body = ev.target.value; } })
```

### Mechanism: a transparent textarea over a colored mirror

The rendered tree (when `highlight` is not `'none'` and the value is under the size cap,
see below) is:

```
div.ric-md-editor[data-ricdom-role=md-editor][data-ricdom-md-editor-id]
├── pre.ric-md-editor__mirror[data-ricdom-role=md-editor-mirror][aria-hidden=true][island]
└── textarea.ric-textarea.ric-md-editor__input[data-ricdom-role=textarea]  (+ your class)
```

The `<pre>` mirror sits behind the `<textarea>` (absolute-positioned, `z-index: 0`) and
renders the same text with `<span class="ric-md-*">` wrapping each colored region; the
`<textarea>` itself is styled `color: transparent; caret-color: <fg>` (`z-index: 1`) so
only its caret and native selection highlight are visible — the colored text you see is
entirely the mirror underneath. The mirror is `island: true`, so `ricdom`'s own diff/patch
never touches its children; `createMdEditor` owns and rebuilds that DOM directly.

### Props table (in addition to every `uiTextarea` prop)

| Key | Type | Meaning |
| --- | --- | --- |
| `highlight` | `'markdown' \| 'none'` | Default `'markdown'`. `'none'` falls back to plain `uiTextarea` — see the FACT below |
| `maxHighlightLength` | `number` | Default `200_000`. Longer texts are not colored — see the FACT below. Up to `2.0.0-alpha.42` an option of `createMdEditor()` |
| `wrapperClass` | `ClassValue` | *(2.0.0-alpha.17)* Merged into the wrapper `div.ric-md-editor`'s `class` (`mergeClass('ric-md-editor', wrapperClass)`) — **not** the `<textarea>`'s. Requested by App-C (追報 4) so a consumer can size the wrapper as a flex item without reaching into `.ric-md-editor` from outside. Dropped silently when there is no wrapper (`highlight: 'none'` or the size-cap fallback, next section) |
| `wrapperStyle` | `StyleValue` | *(2.0.0-alpha.17)* Same target and same fallback behavior as `wrapperClass`, applied as the wrapper's inline `style` instead of its `class` |

The wrapper's `display` is `flex; flex-direction: column` (changed from `block` in
2.0.0-alpha.17 — see the `Changed` entry in `CHANGELOG.md`'s alpha.17 section for why), and
the `<textarea>` itself is not forced to `flex: 1` — `rows`/`autoResize` still determine its
own height inside the column exactly as before. A consumer who wants the textarea to fill
the wrapper sets `wrapperStyle: { height: '240px' }` (or any sizing that gives the wrapper a
definite height) plus the textarea's own `style: { height: '100%' }` (an ordinary
`uiTextarea` prop, passed straight through in `rest`).

The wrapper's **stable selector is `[data-ricdom-role="md-editor"]`** (§11) — like every
other `data-ricdom-role`, it exists precisely so CSS/E2E code doesn't have to depend on
class names, which are not a contract (`wrapperClass`'s own value least of all, since it's
consumer-supplied). Prefer the role selector, or your own `wrapperClass`, over assuming
`.ric-md-editor` will always be present or named that.

### FACT: `highlight: 'none'` is byte-for-byte identical to `uiTextarea`

`createMdEditor()({ ...props, highlight: 'none' })` returns exactly `uiTextarea(rest)`
(`rest` = every prop except `highlight`) — no wrapper `<div>`, no mirror, nothing added.
This is the deliberate escape hatch: a consumer that wants to conditionally disable
highlighting (e.g. a "plain text mode" toggle) gets the identical DOM shape either way, so
nothing else in the surrounding layout needs to change. A consequence: `wrapperClass` and
`wrapperStyle` (previous section) are dropped along with the rest of the wrapper — a
consumer who wrote CSS against the wrapper (`wrapperClass`'s value, or
`[data-ricdom-role="md-editor"]`) loses that wrapper entirely when switching to `'none'`,
by design. Layout CSS that must keep working in both modes belongs on the `<textarea>`'s
own `class`/`style` (the ordinary `uiTextarea` props, `rest`-forwarded either way), not on
the wrapper.

### FACT: oversized documents fall back to the same plain path automatically

If `value.length` exceeds `maxHighlightLength` (default `200_000`), the same `uiTextarea(rest)` plain path is used for that render,
regardless of the `highlight` prop — tokenizing and rebuilding a mirror DOM for an
extremely large document is O(document size) work done synchronously on every keystroke, so
this cap exists to keep large-document editing responsive rather than to limit what
`uiTextarea` itself can hold (a plain `uiTextarea` has no such cap).

### Sync triggers

The mirror is kept in sync with the textarea's value, scroll position, and layout at these
points:

- **`input`**: rebuilds the mirror synchronously from `event.target.value`, before calling
  your own `oninput` (if given).
- **`compositionend`**: rebuilds the mirror again as a safety net. Not strictly required for
  Chromium (which already fires `input` events during IME composition, so the mirror
  already tracks composing text) — see the IME FACT below. Wired via
  `textarea.addEventListener('compositionend', …)`, **not** an `oncompositionend` prop —
  browsers have no IDL handler attribute for this event, so a prop-based `on*` assignment
  would silently never fire (§2's core FACT on this).
- **`scroll`**: copies `scrollTop`/`scrollLeft` onto the mirror, before calling your own
  `onscroll` (if given).
- **After every render this instance was called in**: schedules a layout re-sync via the
  same rAF + 200ms `setTimeout` backstop double-up used by `createScrollPane` (§10.3.3) —
  whichever fires first wins, so this still works in a hidden/throttled window where rAF
  doesn't fire.
- **When the editor's elements are created again** (the same handle drawn in another place, or not drawn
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
`applyLayout` on every sync, which wins). `uiTextarea`'s own default CSS (`.ric-textarea`)
does not set `box-sizing`, so a plain `createMdEditor()` textarea is `content-box` (the
browser default) unless you set it yourself. With the mirror pinned to `border-box`, its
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
`input`-triggered sync — `createMdEditor` does not add any composition-specific freezing or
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
`uiMdPre`/`uiCodePre`, **`createMdEditor` never warns when `hljs` is missing** — plain,
un-highlighted color is the expected default here (a Markdown-colored textarea is still
useful without a syntax-highlighting library loaded), not a degraded state worth flagging.
*(2.0.0-alpha.17)* Because of this asymmetry, an app using both `uiMdPre`/`uiCodePre` and
`createMdEditor` together (e.g. a live Markdown preview next to the editor) can end up with
colored fences in the preview but plain ones in the editor if the `hljs` `<script>` loads
*after* `createMdEditor`'s first render: `uiMdPre`/`uiCodePre` are plain functions
re-evaluated on every render, so they pick up `window.hljs` the next time anything triggers
a re-render regardless of whether the Markdown text itself changed, but the mirror only
re-tokenizes on a discrete trigger (`input`/`compositionend`/an actual value change caught
by the layout re-sync) — if the text hasn't changed since `hljs` became available, the fence
stays in its original plain-color tokenization until the user types again. Load the `hljs`
script before both components render to avoid the mismatch entirely.



### Theme tokens

Five new `--ric-md-*` CSS variables, defined for all seven bundled themes (`applyTheme`,
§8) and picked up automatically by `exportTheme`/`exportSettings` (they filter on the
`--ric-` prefix, §8): `--ric-md-heading`, `--ric-md-emphasis`, `--ric-md-link`,
`--ric-md-url`, `--ric-md-code-bg`, `--ric-md-quote`, `--ric-md-marker`, `--ric-md-meta`.
