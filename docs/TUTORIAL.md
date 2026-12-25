# What is ricdom? — A JavaScript UI library where "you write the UI with plain functions, and the screen follows when you assign to state"

ricdom is a JavaScript UI library built around **data binding**. It was made for "building
comfortable, valuable UIs" for web pages and web apps that run in a web browser (such as Chrome) or
on Electron.

By a "comfortable, valuable UI" I mean a UI that is comfortable for the people who use the finished
thing (the users), of course, and at the same time comfortable for the people who design, implement,
and maintain it (designers and programmers).

> This document is a rewrite of the 2020 article that introduced **JAVIS.js**, the predecessor of
> ricdom, with ricdom put in its place. The same idea has been polished over three generations,
> JAVIS → RicDOM v1 → ricdom (v2), so the skeleton of the article is kept as it was, and the code
> and the "things you can now do" are swapped for their current form. The Japanese version is
> [TUTORIAL.ja.md](TUTORIAL.ja.md).

## 0. Background

To implement a comfortable UI that runs in a web browser, you have to make full use of HTML tags,
tidy up the design with CSS, write events in JavaScript, and keep writing code with all kinds of
situations in mind, such as screen size (responsive layout). "You can't build a comfortable,
valuable UI unless you work hard and write a lot of code" — I feel that this is still how things
stand today.

Many people want to break out of this situation, and quite a few UI libraries (frameworks) have been
released, such as React, Vue.js, Svelte, and Solid. Thanks to them, implementing a UI has become
much easier. Even so, there was someone who felt it was "still far from comfortable" (that someone
is me), and what came out of that feeling is JAVIS.js, and its third generation is ricdom.

ricdom does not sell itself on being feature-rich. Quite the opposite: its selling point is being
**simple and lightweight**. The core is about 5.3KB gzipped, and it asks for no build step on your
side. It runs with a single `<script>` tag.

- **ricdom**: pronounced "rick-dom". It is short for **Real-time Control DOM**: a DOM that you
  control in real time. JAVIS was named out of the wish to "bind JavaScript data to the UI
  (Visualization)", whereas ricdom is named from the other end: "the DOM you get as a result,
  controlled in real time"
- **Web browser**: here this mainly means Chrome (Chromium) on a PC. Many of the in-house apps that
  use ricdom are Electron apps (Chromium inside), so that is where most of the testing is done. It
  also works in Firefox and Safari
- **UI library**: I use this as a general term for libraries that "tie the UI to data", such as
  React / Vue.js / Svelte / Solid / Lit. Think of it as the things gathered under
  [UI data binding](https://en.wikipedia.org/wiki/UI_data_binding)

## 1. Features of ricdom

Through **data binding** (tying the UI to data), ricdom aims for an implementation you can write
intuitively, without agonizing over MVC, MVVM, and the like.

### Feature 1: One API

JAVIS.js had two APIs, `render()` and `bind()`. ricdom folds them into **just one, `createApp()`**.
You pass three things — "where", "which data", and "how to draw it" — and from then on the screen
follows whenever you assign to the data.

I am convinced that simplicity is one clear value in the face of a nature that heads toward chaos
when left alone.

### Feature 2: Write the UI with plain functions

The second feature is that you write HTML as **calls of plain JavaScript functions**.

When you handle HTML from a program (JavaScript), "how to write the HTML" is a real struggle.
Concatenating strings on and on is one answer, but then you end up replacing the HTML wholesale, and
updating just one part of it is hard. Extending the language, as React does (JSX), is another
solution, but it needs a compiler.

JAVIS.js invented **JSAN** (JavaScript Array Notation, a way of writing HTML as arrays). In ricdom
there is **one function per tag**, and you pass it the attributes and the children. It is clear where
the attributes and the children go, and TypeScript types apply to it as is.

```html
<button>Hello ricdom</button>
```

```js
button('Hello ricdom')
```

- The functions are in `ricdom.tags`. Take out the ones you use: `const { button, div } = ricdom.tags;`
- The arguments are the content. A string is shown as is; what another tag function returns becomes a
  child element. Line up as many as you like

### Hierarchy

HTML can express a hierarchy. Function calls can do the same. You just call more functions inside
the parentheses.

```html
<div>
  <button>OK</button>
  <button>NG</button>
</div>
```

```js
div(
  button('OK'),
  button('NG'),
)
```

### Attributes

HTML tag attributes are written as an **object, in front of the content**. Leave it out when there are
no attributes. Event attributes in particular (`onclick` and so on) are written as functions (arrow
functions).

```html
<button onclick="alert('HELLO!!!')">Hello ricdom</button>
```

```js
button({ onclick: () => alert('HELLO!!!') }, 'Hello ricdom')
```

All in all, almost anything you can write in HTML can be written this way just as it is.

### What a tag function returns

There is no magic in these functions. Each one only puts its arguments into a **plain object** and
returns it.

```js
button({ type: 'button' }, 'Hello ricdom')
// → { tag: 'button', type: 'button', children: ['Hello ricdom'] }
```

This object is what ricdom works with: it draws these objects, compares them, and turns them into DOM.
So you can also write the object yourself, and that is handy when the UI itself is data (a drawing kept
in the state, or a screen loaded from JSON). For everything else the functions are shorter, and this
document uses them.

### The benefit of writing HTML in JavaScript

So what is so good about being able to write HTML almost as is in JavaScript? You might think, "Isn't
that just a different way of writing the same thing?"

Not at all. This is **JavaScript**. Variables, functions, the ternary operator, `map()`, if
statements, for loops — everything JavaScript offers can be used as is. HTML, which until now could
only show something fixed, gains variables, functions, and control flow.
**Real-time, dynamic expression becomes possible**, and that is where the big value lies.

Now, let's look at some actual code.

## 2. A simple example

### (1) Loading

First, load ricdom. It takes one `<script>` tag. Your page needs no build.

```html
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom.iife.js"></script>
```

(This loads the file from jsDelivr, a CDN that serves the files of the npm package. There is
nothing to install. `ricdom.iife.js` is the development build: it tells you about common mistakes
in the browser's console. When you publish your page, change the name to `ricdom.iife.min.js`, a
smaller file that behaves the same and has no warnings. The version is written out in full on purpose: ricdom is in alpha, and a range
such as `ricdom@2` does not match a pre-release. This is the quickest way to try ricdom. For an app
that has to work without a network connection, install the package from npm, copy the file from
`node_modules/ricdom/dist/` into your app, and point `src` at your copy:
see [Which way to load ricdom](GUIDE.md#which-way-to-load-ricdom) in the guide.)

### (2) Where to display

Next, decide where to display it. Prepare a tag as a marker that says "display it here". A `div` is
recommended.

```html
<div id="app"></div>
```

### (3) Displaying — `createApp()`

Display it with `ricdom.createApp()`. There are three arguments: **where** (a selector string or an
element), **which data** (the state), and **how to draw it** (the render function).

```js
const { button } = ricdom.tags;

ricdom.createApp('#app', {}, () => button('Hello ricdom'));
```

In this example we pass `'#app'` as the selector, an empty object as the state, and "a function that
returns a button" as the render function. It means "display a button inside `#app`".

- The selector string is anything you can pass to `document.querySelector()`. Passing the element itself is fine too
- The state is explained later. An empty one will do for now
- The render function is "a function that returns what to show". `createApp()` calls it and turns what it returns into DOM

### (4) Running it

Put together, it becomes the following code. Run it and a button appears (pressing it does nothing,
though).

```html live
<div id="app"></div>
<script>
const { button } = ricdom.tags;

ricdom.createApp('#app', {}, () => button('Hello ricdom'));
</script>
```

> **How to read the code from here on.** A block that starts with `<div id="app"></div>` is a
> whole example; on the docs site it runs right below its code. To run one yourself, save it as an
> `.html` file with the loading line from (1) above it. The shorter blocks show one part of the
> example next to them, and do not run on their own.

I think it is rather impressive that an HTML button can be displayed this simply, but nobody praises
me for it, so I will praise myself.

## 3. Specifying attributes

HTML tag attributes are specified in the object you pass first. For example, to give a button a `style` and
an `onclick`, it looks like this.

```html
<button style="height: 70px; background: #e77;" onclick="alert('HELLO!!')">Hello ricdom</button>
```

```js
button({ style: { height: '70px', background: '#e77' }, onclick: () => alert('HELLO!!') }, 'Hello ricdom')
```

I think you can see that the content of the HTML is expressed almost as is.

- `style` is written **as an object**. A string works too, as it did in JAVIS, but ricdom recommends the
  object (the reason is in chapter 7). Write the keys as they are, like `background`, or in camelCase, like
  `backgroundColor`
- For `onclick`, specify the function to be called when the element is clicked

```html live
<div id="app"></div>
<script>
const { button } = ricdom.tags;

ricdom.createApp('#app', {}, () => button({ style: { height: '70px', background: '#e77' }, onclick: () => alert('HELLO!!') }, 'Hello ricdom'));
</script>
```

Did a slightly larger red button appear? When you click it, an alert should say "HELLO!!".

## 4. Data binding (tying the UI to data)

At last, the heart of ricdom: data binding.

As a warm-up, let's give the state three values, `hu`, `ji`, and `ko`, and have the render function
return three divs. That state is passed to the render function as its argument `s`.

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;

ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  div(s.hu),
  div(s.ji),
  div(s.ko),
));
</script>
```

When you write `div(s.hu)`, `s.hu` is expanded, and it is the same as writing `div(111)`. Check that the divs show 111, 222, and 333.

It displayed as expected. It displayed, yes, but is this the goal? No, no. This is only the entrance.

### Let's update the data

We take `app`, the return value of `createApp()`, and increase each value at a different interval
with `setInterval()`.

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;

const app = ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  div(s.hu),
  div(s.ji),
  div(s.ko),
));

setInterval(() => app.hu++,  500);  // every 0.5 s
setInterval(() => app.ji++, 1500);  // every 1.5 s
setInterval(() => app.ko++, 3000);  // every 3.0 s
</script>
```

Now, what will happen? Take a moment to think about it.

... The numbers are moving, aren't they? **This is the heart of ricdom.**

With JAVIS.js, at this point I first had to show an example where "the numbers don't move" and then
call `bind()`. In ricdom, `createApp()` tracks (binds) the state from the start, so with `app.hu++`
**a re-render is scheduled the moment you assign**. That is what I mean by `render()` and `bind()`
having become one.

The point is that the data is updated with no connection to the HTML display (with no awareness of
it at all), and yet the HTML display **follows in real time**. Being able to write the data and the
display completely apart from each other is what characterizes data binding.

### Just one trap

If you modify **the original object** you passed to `createApp()` directly, the screen does not
move.

```js
const { div } = ricdom.tags;

const state = { hu: 111 };
const app = ricdom.createApp('#app', state, (s) => div(s.hu));

state.hu = 999;  // ✗ nothing happens (the one being tracked is app)
app.hu = 999;    // ✓ re-rendered
```

`createApp()` **wraps** the object and returns the wrapped one; your original variable stays the plain,
untracked object (the values are the same: what you assign through `app` is in it too). The only
things that are tracked are the return value `app` (and the render function's argument `s`; these
two are the same thing). Once you are in the habit of reading and writing through `app` or `s`, you
will never step on this again.

This is the most common cause of "it doesn't work" in ricdom, so I am writing it down first.

## 5. The standard way to write it

While we have this momentum, let's refactor the code a little.

The render function's argument `s` is the same thing as `app`, so inside an event handler the screen
moves if you assign to `s`, **without referring to the outer variable `app`**. You can write it in a
closed way, as in object-oriented programming.

```html live
<div id="app"></div>
<script>
const { button, div } = ricdom.tags;

ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  div(s.hu),
  div(s.ji),
  div(s.ko),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

You only need to keep the return value when you touch the state from outside the render function, as
with `setInterval()`.

### The only rule for the render function is to "return what to show"

The rule for the render function of `createApp()` is to "return an element (or an array of them)"; as
long as you keep to that, what goes on inside is up to you. For example, you can even `map()` over
the keys of the state to build elements and return them. An array can be passed as a child just as it is.

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;

const app = ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  Object.keys(s).map((k) => div(`${k}: ${s[k]}`)),
));

setInterval(() => app.hu++,  500);
setInterval(() => app.ji++, 1500);
setInterval(() => app.ko++, 3000);
</script>
```

## 6. Making several tags work together

This time, we make three tags work together: div, input, and button. Each of these separate tags
refers to and updates the one `s.hu`.

1. The div shows the content of `s.hu`
2. The input, in its `oninput` event, puts the changed value `ev.target.value` into `s.hu` (as a number, via `Math.trunc()`)
3. The button, in its `onclick` event, increases `s.hu` by 1

The argument `ev` passed to an event function is the browser's event object itself.

```html live
<div id="app"></div>
<script>
const { button, div, input } = ricdom.tags;

ricdom.createApp('#app', { hu: 111 }, (s) => div(
  div(`hu: ${s.hu}`),
  input({ type: 'number', value: s.hu, oninput: (ev) => { s.hu = Math.trunc(ev.target.value); } }),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

I think you can confirm that even when several tags update and refer to one piece of data
asynchronously, the display follows without any problem.

### Changing only the look

Let's change the input to a `range`. We set the maximum to 50 and the minimum to 0. We are only
changing attributes, and using the features of HTML as they are.

```html live
<div id="app"></div>
<script>
const { button, div, input } = ricdom.tags;

ricdom.createApp('#app', { hu: 11 }, (s) => div(
  div(`hu: ${s.hu}`),
  input({
    type: 'range',
    min: 0,
    max: 50, // ← here
    value: s.hu,
    oninput: (ev) => { s.hu = Math.trunc(ev.target.value); },
  }),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

Here you get a glimpse of the benefit of data binding.
**You can change the look (the UI) without caring at all about how `s.hu` is updated**. The UI and
the data are separated, and you can update each of them however you like.

(I noticed later that the button does not check the upper limit, so the value goes on past 50. It is
the same hole as in the JAVIS article.)

## 7. Putting it to work: Picking a color with RGB

With what we know so far, let's make something a little bigger. It displays an RGB color and updates
it.

The key point is that the background color of the div is assembled from the state.

```js
style: { background: `rgb(${s.r}, ${s.g}, ${s.b})` }
```

```html live
<div id="app"></div>
<script>
const { div, input } = ricdom.tags;

ricdom.createApp('#app', { r: 200, g: 200, b: 200 }, (s) => div(
  { style: { padding: '10px', background: `rgb(${s.r}, ${s.g}, ${s.b})` } },
  `rgb(${s.r}, ${s.g}, ${s.b})`,
  div('R: ', input({ type: 'range', min: 0, max: 255, value: s.r, oninput: (ev) => { s.r = Math.trunc(ev.target.value); } }), s.r),
  div('G: ', input({ type: 'range', min: 0, max: 255, value: s.g, oninput: (ev) => { s.g = Math.trunc(ev.target.value); } }), s.g),
  div('B: ', input({ type: 'range', min: 0, max: 255, value: s.b, oninput: (ev) => { s.b = Math.trunc(ev.target.value); } }), s.b),
));
</script>
```

### Why `style` is better as an object

In JAVIS you could write `style` as either a string or an object. ricdom also accepts a string, but it
turns it into an object first. The reason is "updating only a part".

ricdom compares the object it drew last time with the object this time, and updates the DOM
**only where something changed**. If `style` is an object, it can tell that "only `background`
changed", so it does not touch `padding`. As long as it is a string, all you can do is compare the
whole thing; you cannot tell which property changed. If you write the object yourself, that extra step is
not needed, and an editor can check the names.

```js
// last time
style: { padding: '10px', background: 'rgb(200, 200, 200)' }
// this time → only background is written to the DOM. padding is not touched
style: { padding: '10px', background: 'rgb(201, 200, 200)' }
```

When you override just part of the style of a component (explained later), objects are more
convenient for the same reason.

## 8. Putting it to work: Picking a color with HSLA

This time it is HSLA. This is the final boss of this document.

It is an application of everything so far, so there is not much to explain in depth, but two small
tricks appear here for the first time.

The first is that we make `control()`, a **function that returns an element**, to share the tag
descriptions that tend to get redundant and monotonous. You could call it a light form of "making a
component". When it comes to components proper, we tend to think in grand terms — classes,
encapsulation, inheritance — but here we only gather things into "a function that builds an element
and returns it". The UI components of ricdom (`ricdom/ui`) are built the same way at the root.

(While I was at it, I also added `onwheel` so that it can be operated with the mouse wheel.
`ev.preventDefault()` stops the scroll from reaching the parent. It is a technique you can use with
HTML in general, not only with ricdom.)

The other is that, with

```js
color: s.l < 45 ? '#eee' : '#111',
```

the text is made white when the background is dark and black when it is light, so that it does not
become unreadable.

```html live
<div id="app"></div>
<script>
const { div, input } = ricdom.tags;

ricdom.createApp('#app', { h: 200, s: 75, l: 75, a: 100 }, (s) => {
  const control = (label, k, max, min = 0) => div(
    {
      onwheel: (ev) => {
        s[k] = Math.min(max, Math.max(min, s[k] + (ev.deltaY <= 0 ? 5 : -5)));
        ev.preventDefault();
      },
    },
    label,
    input({
      type: 'number',
      min,
      max,
      value: s[k],
      style: { textAlign: 'right' },
      oninput: (ev) => { s[k] = Math.trunc(ev.target.value); },
    }),
    input({ type: 'range', min, max, value: s[k], oninput: (ev) => { s[k] = Math.trunc(ev.target.value); } }),
  );
  const hsla = `hsla(${s.h}, ${s.s}%, ${s.l}%, ${s.a}%)`;

  return div(
    { style: { padding: '10px', background: hsla, color: s.l < 45 ? '#eee' : '#111' } },
    hsla,
    control('H: ', 'h', 360),
    control('S: ', 's', 100),
    control('L: ', 'l', 100),
    control('A: ', 'a', 100),
  );
});
</script>
```

Since we have come this far, try spinning the mouse wheel around to change the color.

I take pride in thinking that there are not many UI libraries (it is a rare breed) that can write
this much UI in so few lines.

## 9. Putting it to work: An accordion with CSS transitions

Here we use CSS transitions to make an accordion. You often see people working hard at an accordion
in JavaScript, but implementing one in CSS is quite difficult. You will see once you try it.

The biggest point is `transition: 'height 0.3s'` in `style`, and
**putting in a concrete height when opening, too**. With `auto` the transition does not fire, so we
compute the height on the basis of 28px per item and put that in. Opening and closing is a single
ternary operator.

```js
style: { overflow: 'hidden', transition: 'height 0.3s', height: `${s.open ? s.items.length * 28 : 0}px` }
```

```html live
<div id="app"></div>
<script>
const { button, div } = ricdom.tags;

ricdom.createApp('#app', { items: ['item-01', 'item-02', 'item-03', 'item-04'], open: false }, (s) => div(
  div(
    { style: { cursor: 'pointer', userSelect: 'none' }, onclick: () => { s.open = !s.open; } },
    `${s.open ? '▼' : '▶'} Accordion list`,
  ),
  div(
    {
      style: { paddingLeft: '15px', overflow: 'hidden', transition: 'height 0.3s', height: `${s.open ? s.items.length * 28 : 0}px` },
    },
    s.items.map((it, i) => div({ style: { height: '28px' } }, `${i + 1}: ${it}`)),
  ),
  button({ onclick: () => { s.items = [...s.items, `item-0${s.items.length + 1}`]; } }, 'Append'),
));
</script>
```

When you press Append while it is open, the list animates as it grows taller. Here `s.items` is
**replaced** with `[...s.items, newItem]`; `s.items.push(newItem)` works just as well (chapter 15,
"shallow tracking").

By the way, HTML has the `<details>` / `<summary>` tags, which are "exactly an accordion". When I
wrote the JAVIS article they could not be animated, but now more and more browsers let you put a
transition on `::details-content`. ricdom provides the accordion as a component (`createUiAccordion`,
with keyboard operation and a11y), so use that one in a real app. What I wanted to show here is the
division of roles: "state → compute the style → CSS animates by itself".

## 10. Putting it to work: Animation with SVG

Here is the SVG you have been waiting for. SVG tags (`svg` / `rect` / `circle`) can be placed with
exactly the same notation as HTML tags.

Here, 200 points bounce around inside a frame. The display fits in the following few lines. Inside the
`svg` there is a background `rect`, and after it 200 `circle`s are expanded with `map()`. That is
all.

```js
svg(
  { width: W + 10, height: H + 10, stroke: '#111', fill: '#ddd' },
  rect({ x: 0, y: 0, width: W + 10, height: H + 10 }),
  ...s.points.map((p) => circle({ cx: p.x + 5, cy: p.y + 5, r: 5, fill: `hsl(${p.hue}, 75%, 75%)` })),
)
```

The animation runs at 20fps with `setInterval()`, and after moving the points we
**replace the array** with `app.points = [...app.points]`. What ricdom tracks is assignment on the
first and second levels, so it does not notice when you only move the points inside the array directly with
`p.x += ...`. When you have finished moving them, replace. This is the ricdom way (chapter 15).

```html live
<div id="app"></div>
<script>
const { circle, div, input, rect, svg } = ricdom.tags;

const W = 333, H = 111;
const makePoint = () => ({
  x: Math.random() * W, y: Math.random() * H,
  vx: Math.random() - 0.5, vy: Math.random() - 0.5,
  hue: Math.floor(Math.random() * 360),
});
const move = (p, speed) => {
  p.x += p.vx * speed; p.y += p.vy * speed;
  if (p.x < 0) { p.x = 0; p.vx *= -1; }  if (p.x > W) { p.x = W; p.vx *= -1; }
  if (p.y < 0) { p.y = 0; p.vy *= -1; }  if (p.y > H) { p.y = H; p.vy *= -1; }
};

const app = ricdom.createApp('#app', { points: Array.from({ length: 200 }, makePoint), speed: 10 }, (s) => div(
  { onwheel: (ev) => { s.speed += ev.deltaY <= 0 ? 1 : -1; ev.preventDefault(); } },
  svg(
    { width: W + 10, height: H + 10, stroke: '#111', fill: '#ddd' },
    rect({ x: 0, y: 0, width: W + 10, height: H + 10 }),
    ...s.points.map((p) => circle({ cx: p.x + 5, cy: p.y + 5, r: 5, fill: `hsl(${p.hue}, 75%, 75%)` })),
  ),
  div(
    'speed: ',
    input({ type: 'range', min: -10, max: 30, value: s.speed, oninput: (ev) => { s.speed = Number(ev.target.value); } }),
    s.speed,
  ),
));

setInterval(() => {
  for (const p of app.points) move(p, app.speed);
  app.points = [...app.points];   // replace once they have moved → drawn on the next frame
}, 1000 / 20);
</script>
```

The point is that
**we update the data whenever we like, without caring about the timing of the display**. We assign
at 20fps, but ricdom renders in one go on the next frame with `requestAnimationFrame`, so however
many assignments there are within the same frame, it renders once. For the 200 `circle`s, too, only
the attributes that changed (`cx` / `cy`) are written to the DOM.

## 11. Putting it to work: canvas and "islands"

In the JAVIS article I apologized that "canvas can simply be written in the ordinary way, and is not
a particularly good match". ricdom has just one tool for canvas. It is the **island**.

ricdom compares the object returned by the render function with the DOM and writes the differences,
so if other code puts something into an element that ricdom manages, the two can get mixed up, or
that content can disappear when ricdom builds the element again. ricdom does not touch the **inside** of an element
marked with `island: true` at all.

```html live
<div id="app"></div>
<script>
const { canvas, div, input } = ricdom.tags;

// Drawing is done outside ricdom. After changing the state, wait for that render to finish (nextRender) and draw it yourself.
const paint = () => {
  const cv = app.refs.get('cv');
  const ctx = cv.getContext('2d');
  ctx.fillStyle = `rgb(${app.r}, ${app.g}, ${app.b})`;
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#111';
  ctx.font = '16px sans-serif';
  ctx.fillText(`rgb(${app.r}, ${app.g}, ${app.b})`, 10, 48);
};
const onRange = (k) => (ev) => { app[k] = Number(ev.target.value); app.nextRender().then(paint); };

const app = ricdom.createApp('#app', { r: 120, g: 180, b: 220 }, (s) => div(
  canvas({ island: true, width: 320, height: 80, ref: 'cv', style: { display: 'block', border: '1px solid #999' } }),
  div('R: ', input({ type: 'range', min: 0, max: 255, value: s.r, oninput: onRange('r') })),
  div('G: ', input({ type: 'range', min: 0, max: 255, value: s.g, oninput: onRange('g') })),
  div('B: ', input({ type: 'range', min: 0, max: 255, value: s.b, oninput: onRange('b') })),
));
paint();
</script>
```

An element marked with `ref: 'cv'` can be taken out with `app.refs.get('cv')`. `app.nextRender()` is
a Promise that resolves "once the scheduled render has finished"; if you call it right after an
assignment, you can wait for the render caused by that assignment to complete. ricdom manages the
attributes of the canvas (`width` / `height` / `style`), and you draw the picture inside yourself.
Being able to draw this boundary with the single word `island: true` is an improvement over v1 (in
v1 the rule was the implicit "omit `ctx` and it is an island", which could not be told apart from
simply forgetting to write it).

## 12. Comparing with Vue

The JAVIS article lined up samples for Vue.js and React. For ricdom, too, just one: the ToDo list
from the Vue tutorial.

```js
// Vue (split across three places: template / data / methods)
template: `<ol><li v-for="(it, idx) in items">{{ it }} <button v-on:click="del(idx)">x</button></li></ol>
           <input v-model="item" /> <button v-on:click="add()">Add</button>`,
data: { items: ['aaa', 'bbb', 'ccc'], item: 'Hello' },
methods: { add() { this.items.push(this.item) }, del(idx) { this.items.splice(idx, 1) } }
```

```html live
<div id="app"></div>
<script>
const { button, div, input, li, ol } = ricdom.tags;

ricdom.createApp('#app', { items: ['aaa', 'bbb', 'ccc'], item: 'Hello ricdom' }, (s) => div(
  ol(
    s.items.map((it, i) => li(
      it,
      ' ',
      button({ onclick: () => { s.items.splice(i, 1); } }, 'x'),
    )),
  ),
  input({ value: s.item, oninput: (ev) => { s.item = ev.target.value; } }),
  button({ onclick: () => { s.items.push(s.item); } }, 'Add'),
));
</script>
```

The `template` / `data` / `methods` of Vue fit into a single render function in ricdom. There are no
extended attributes such as `v-model` or `v-on:click`; we use
**the standard attributes as they are**: `value` and `oninput` on `<input>`, and `onclick` on
`<button>`. The reason ricdom can stay small is that there is nothing more to learn beyond "HTML and
JavaScript".

(The React sample was a comparison from the era of class components, so I left it out this time.)

## 13. How the UI components were born

At the end of the JAVIS article, under "testing it as a library", there were `ui_range(_d, 'r')`,
`ui_hover(...)`, and "`create_ui(_d)`, which generates the view automatically from the data". That
was the beginning of RicUI, and of `ricdom/ui`.

Remember the `control()` we made for HSLA in chapter 8. Just by gathering it into
**a function that returns an element**, it became a component. The 30 components of `ricdom/ui` are
the same at the root, and you call them in the same way as a tag: `uiButton({ variant: 'primary' }, 'OK')`.

```js
// At the root, uiRange of ricdom/ui is a function like this (the real one adds a value display, wheel support and a11y attributes)
const uiRange = ({ value, min = 0, max = 100, oninput }) =>
  input({ type: 'range', value, min, max, oninput, class: 'ric-range' });
```

To make a component of your own that is called in that same way, with the props first and any number of
children after them, wrap its function in `component()`. The function receives the two parts separately.

```html live
<div id="app"></div>
<script>
const { button, div, strong } = ricdom.tags;

const card = ricdom.component(({ title, ...rest }, children) => div(
  { ...rest, style: { padding: '10px', border: '1px solid #999' } },
  strong(title),
  div(children),
));

ricdom.createApp('#app', { hu: 111 }, (s) => card(
  { title: 'My card' },
  `hu: ${s.hu} `,
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

An HTML tag, a component of `ricdom/ui` and a component of yours: all three are called as
`f(props, ...children)`, and the props can be left out. There is only one way of calling to remember. (`uiIcon` and the `bind…`
functions take one thing before the props: the icon, or the state and its key.)

### Components that keep state

A component such as a button or an input field is a function that just returns an element every time
you call it. Components such as tabs, a dialog or a menu are different: they remember by themselves
"which tab is selected now" or "whether it is open". The names of these components start with `create`
(`createUiTabs` / `createDialog` / `createMenu` / `createToast` and so on).

How to write them is all in the next example. The component is **put in the state**, **drawn** inside
render, and **changed** inside an event.

```html live
<div id="app"></div>
<script>
const { button, div } = ricdom.tags;
const { createUiTabs, createTheme } = ricdomUI;

ricdom.createApp('#app', {
  theme: createTheme({ palette: 'light' }),
  hu: 111,
  tabs: createUiTabs({
    items: [
      { key: 'a', label: 'A', children: 'The first page' },
      { key: 'b', label: 'B', children: (s) => `hu: ${s.hu}` },
    ],
  }),
}, (s) => div(
  s.tabs(),
  button({ onclick: () => { s.tabs.value = 'b'; } }, 'Show B'),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
  div(`Selected tab: ${s.tabs.value}`),
));
</script>
```

This example uses `ricdom/ui`, so when you run it yourself, the loading becomes the following three
lines. `createTheme()` is the theme, which decides the colors, spacing, corners and motion of the
components (their size follows the text). It is a component too, and placed in the state, it themes the app.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom-ui.css">
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom.iife.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom-ui.iife.js"></script>
```

There are four rules.

1. **Put it in the state.** Make it with its settings and content, as in `tabs: createUiTabs({ … })`, and
   put it on the first level of the state. Putting it there is what registers it. A component that is
   not there (one made inside render, or one placed deeper than the first level) logs one error and
   draws nothing
2. **Its settings are read and written like those of an object.** You make it with `createUiTabs(props)`
   and draw it with `s.tabs()` inside render (only a `createUi…` component is drawn this way). Outside render (inside an event function, for example),
   `s.tabs.value = 'b'` changes it, and the component redraws the screen. `s.tabs.value` reads what it
   holds now. Because they are ordinary properties, `bindSelect(s.tabs, 'value', …)` works too
3. **A value stays as you gave it; a function is called at every draw.** Something given as a value,
   like `children: 'The first page'`, stays as it was when you gave it. Something given as a function,
   like `children: (s) => …`, is called every time the component is drawn, with the state of the app as
   its argument. So **content that reads the state is given as a function** (given as a value, it stays
   at its first content and never changes). Every setting except the `on…` ones can be given as a
   function (one exception: the `open` of a menu or a popover is `true` or `false`)
4. **When the user changes it, the component rewrites its own setting.** Pressing a tab changes the
   `value` of the component. If you want to do something at that moment, pass
   `onValueChange: (next) => { … }`. A second argument, `detail`, says what changed it:
   `detail.reason` is `'user'`, or `'api'` when your own code changed it (a dialog says how it was
   closed: `'close-button'`, `'escape'` or `'overlay'`)

The other components use the same names. Whether it is open is `open`, what is selected is `value`,
the size is `size`, and what is called when one of them changes is `onOpenChange` / `onValueChange` /
`onSizeChange`. A dialog, for example, is written like this.

```js
// Put it in the state. The body reads the state, so it is given as a function
dlg: createDialog({ title: 'Confirm' }, (s) => `hu is ${s.hu}`),

// inside an event:  s.dlg.open = true        … opens it (the dialog appears in the middle of the screen)
//                   s.dlg.open = false       … closes it
// anywhere:         s.dlg.open               … true while it is open
// render does not call s.dlg(): a dialog has no place on the page. A button of yours opens it:
//                   uiButton({ onclick: () => { s.dlg.open = true; } }, 'Open')
```

The name says which components render calls. A name that starts with `createUi` (`createUiTabs`) shows in
a place on the page, so render calls it there, as it calls `uiButton`. A name that starts with `create`
alone (`createDialog`, `createMenu`, `createToast`) has no place on the page, so render does not call it.

### A component that makes the UI from the data

And "generating the UI automatically from the data" became **`createUiTweakPanel`**. Pass it an
object, and it automatically grows an input field for a number or a string, a checkbox for a boolean,
a color picker for a color string, and a collapsible folder for a nested object. It is the same idea
as dat.GUI or Tweakpane, but **you can pass the state of ricdom as is**, so the values you adjust take
effect in the app directly. This is a component that starts with `create` too, so it goes in the state.

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;
const { createTheme, createUiTweakPanel } = ricdomUI;

ricdom.createApp('#app', {
  theme: createTheme({ palette: 'light' }),
  box: { size: 60, round: 8, color: '#ee7777', shadow: true },
  tweak: createUiTweakPanel({
    title: 'box',
    data: (s) => s.box,
    keys: { size: { type: 'range', min: 20, max: 120 }, round: { type: 'range', min: 0, max: 60 } },
  }),
}, (s) => div(
  { style: { display: 'flex', gap: '24px', alignItems: 'center' } },
  s.tweak(),
  div({
    style: {
      width: `${s.box.size}px`,
      height: `${s.box.size}px`,
      borderRadius: `${s.box.round}px`,
      background: s.box.color,
      boxShadow: s.box.shadow ? '0 6px 16px rgba(0, 0, 0, 0.35)' : 'none',
    },
  }),
));
</script>
```

`data: (s) => s.box` is the setting that says "make this part of the state into the panel". The kind of
each row is decided from the type of its value, and `keys` overrides some of them (here it turns the
two numbers into sliders).

Validation can be written with the same idea, too. "The button cannot be pressed while the input is
not valid" is just a matter of computing `disabled: !isValid(s)` inside render. A UI where "can
press / cannot press" changes in real time is kinder to the user than a UI that checks and then
scolds with an alert when something is wrong. For this, the JAVIS article prepared a separate
library called SimpleValidator.js, but in ricdom an expression inside the render function is enough.

For the details of how to make and use components, see §4–§8 of [GUIDE.md](GUIDE.md), and
[the samples](../examples/index.html) from 02 onward.

## 14. API

Here I explain the API of the ricdom core. I said "one", but to be exact it is
**`createApp()`, the three methods and three properties that its return value has**, and the two helpers for
writing elements that you have already seen: **`tags`** (chapter 1) and **`component()`** (chapter 13).
(There is also `version`, the version of ricdom as a string.)

### `createApp(target, state, render, options?)`

| Argument | Type | Description |
|---|---|---|
| `target` | string or element | Where to render. A string is passed to `document.querySelector()`. If it is not found, it waits once for `DOMContentLoaded`, and if it is still not there, it calls `console.error` and returns an app that does nothing (it does not throw) |
| `state` | object | The data to track. It is tracked **shallowly** (the first and second levels. For the third level and deeper, see chapter 15). Components that keep state (`createUiTabs` and so on) also go here, on the first level (chapter 13) |
| `render` | function `(s) => node` | The render function. `s` receives the state (the tracked version of it). Returns an element (what a tag function returns) / array / string / number / `null` |
| `options.portalTo` | element | Where to draw the components that appear in front of the screen, such as a dialog or a menu. When left out, a place for them is prepared automatically inside `target` ([SPEC.md](SPEC.md) §7) |

**Return value**: a Proxy (`app`) that tracks `state`. Assigning to it, as in `app.hu = 1`,
schedules a re-render. `createApp()` does **the first render synchronously**, so the DOM is there by
the time it returns.

Methods and properties of the return value `app`:

| Name | Description |
|---|---|
| `app.renderNow()` | Renders synchronously right now, without waiting for the schedule |
| `app.nextRender()` | A Promise that resolves once the scheduled render has finished. It does not resolve when nothing is scheduled (if you "just want to guarantee that it has been applied", use `renderNow()`) |
| `app.unmount()` | Stops the tracking, disposes of the components, and removes what the app drew from the screen. This settles JAVIS's "`bind()` cannot be removed" |
| `app.refs` | A `Map` for taking out, by name, the elements marked with `ref: 'name'` (chapter 11) |
| `app.render` | The render function. Assign a function to replace it; it re-renders synchronously on the spot |
| `app.ignore` | Data placed under this is not tracked (a place for things unrelated to the screen, such as caches) |

### Render timing

JAVIS.js **polled** the state at `_Hz` (144 by default). ricdom uses a Proxy, so it knows at the
moment of assignment, and renders in one go on the next frame with `requestAnimationFrame` (even if
you assign 100 times within the same frame, it renders once). For environments where rAF stops
because the window is hidden (a minimized Electron window, for example), a 200ms setTimeout is in
place alongside it.

## 15. What I have not touched on so far

This document covered only the same range as the JAVIS article (the core). ricdom goes further than
this.

- **Shallow tracking, and how to assign deep down**: up to `s.user.name = 'x'` is tracked, but
  `s.user.address.city = 'y'` is not. You copy the levels you changed and replace them
  (`s.user = { ...s.user, address: { ...s.user.address, city: 'y' } }`). An array follows the same
  rule: `s.items.push(x)` and `s.items[i] = x` are tracked (chapter 12), `s.items[i].done = true` is
  not. This is why chapter 10 replaced the array after moving the points inside it (`p.x += …`).
  An assignment that deep is plain JavaScript and does not reach ricdom, so nothing tells you about it
- **`key`**: a key for reusing the DOM when a list is reordered. Make it unique among siblings
- **Islands**: write `div({ island: true })` and ricdom does not touch the inside. It is the place for `<canvas>` or external libraries
- **UI components `ricdom/ui`**: 30 components, such as buttons, inputs, dialog, menu, popover,
  toast, tooltip, splitter, tabs, accordion, the tweak panel, and Markdown display. The
  accordion, tabs, pull-down, and splitter that I wrote I would be "grateful for" in the JAVIS
  retrospective are all there. The CSS is one file (`ricdom-ui.css`; **load it before your own
  stylesheet** — loaded after it, your own rules of the same strength silently lose), and there
  are 7 themes (including glass, a frosted-glass look), and `auto`, which follows the light or
  dark setting of the system. The controls take their size from the text of the page
- **Accessibility**: the components look after the dialog's focus trap, the menu's arrow keys, the tabs' roving tabindex, and so on

For what comes next, go on to §3 onward of [GUIDE.md](GUIDE.md) (the practical guide that covers
components, themes, Electron, and migrating from v1) and to the samples in
[examples/](../examples/index.html).

---

## Looking back: What became of the drawbacks of JAVIS in ricdom

At the end of the JAVIS article there was a retrospective note from 2024. Here I line up what became
of each point in ricdom (v2).

| Drawback of JAVIS (2024) | ricdom (2026) |
|---|---|
| Not well known | Unchanged. This is a matter of getting the word out rather than of how good the library is, so I start by publishing this document and the samples |
| The JSAN notation is its own invention and hard to spread | Ordinary function calls that return plain objects. There is no notation of its own to learn. TypeScript types apply, too |
| Few UI components; you have no choice but to make your own | 30 components in `ricdom/ui`. Their holes were plugged by being used in 14 in-house apps |
| The resize event lags one beat behind | splitter / scrollPane follow by measuring with rAF. The polling (`_Hz`) itself is gone |
| `bind()` cannot be removed | `app.unmount()` |
| I want local CSS | The CSS is distributed as one file + the `--ric-*` CSS variables. A theme belongs to an app, `createTheme()` in its state (different themes can coexist on the same page) |

The advantages (light, easy to use, fast because it updates the DOM directly) are carried over as
they are. The core is about 5.3KB gzipped.
