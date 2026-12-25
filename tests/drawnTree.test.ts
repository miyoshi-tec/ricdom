// 描いた物と state が食い違ったまま残る不具合 (2.0.0-alpha.60、正式版の前のソース監査)。どれも、1 回目の描画は正しく、
// 描き直したあとに画面が古いまま、または空になっていた。

import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { tags } from '../src/tags.js';
import type { RicNode } from '../src/types.js';
import { createDialog } from '../src/ui/dialog.js';
import { captureConsole } from './_helpers/console.js';
import { setupApp } from './_helpers/dom.js';

const { button, canvas, div, input, p, section, span } = tags;
let el: HTMLElement;
beforeEach(() => { el = setupApp(); });
/** アプリの描いた物 (部品の場所は除く) */
const html = (): string => el.innerHTML.replace(/<div data-ricdom-role="portal"><\/div>$/, '');
const start = <S extends object>(state: S, render: (s: S) => RicNode) => createApp(el, state, render as never) as S & { renderNow(): void; refs: Map<string, HTMLElement> };

describe('中身を innerHTML などで書いた要素と、子を持つ要素が入れ替わる', () => {
  for (const [name, view, shown] of [['innerHTML', { innerHTML: '<b>one</b><i>two</i>' }, '<b>one</b><i>two</i>'], ['textContent', { textContent: 'text' }, 'text']] as const) {
    for (const key of [undefined, 'a']) {
      it(`${name} (key ${key ? 'あり' : 'なし'})`, () => {
        const app = start({ edit: false }, (s) => [s.edit ? div({ key }, p('editor')) : div({ key, ...view })]);
        for (const edit of [true, false, true]) {
          app.edit = edit;
          app.renderNow();
          expect(html()).toBe(`<div>${edit ? '<p>editor</p>' : shown}</div>`);
        }
      });
    }
  }
});

describe('state の 1 段目の物を、そのままノードに渡す', () => {
  const words = () => ({ words: ['a'], box: { left: '1px' } as Record<string, string>, cls: { on: false } as Record<string, boolean> });
  type S = ReturnType<typeof words>;
  const cases: [string, (s: S) => RicNode, (s: S) => void, string][] = [
    ['style (タグの関数)', (s) => div({ style: s.box }), (s) => { s.box.left = '9px'; }, '<div style="left: 9px;"></div>'],
    ['style のキーを消す', (s) => div({ style: s.box }), (s) => { delete s.box.left; s.box.top = '2px'; }, '<div style="top: 2px;"></div>'],
    ['style (オブジェクト)', (s) => ({ tag: 'div', style: s.box }), (s) => { s.box.left = '9px'; }, '<div style="left: 9px;"></div>'],
    ['class', (s) => div({ class: s.cls }), (s) => { s.cls.on = true; }, '<div class="on"></div>'],
    ['render の返す配列', (s) => s.words, (s) => { s.words.push('b'); }, 'ab'],
    ['子 (タグの関数)', (s) => div(s.words), (s) => { s.words.push('b'); }, '<div>ab</div>'],
    ['子 (オブジェクト)', (s) => ({ tag: 'div', children: s.words }), (s) => { s.words.push('b'); }, '<div>ab</div>'],
  ];
  for (const [name, render, change, after] of cases) {
    it(name, () => {
      const app = start(words(), render);
      change(app);
      app.renderNow();
      expect(html()).toBe(after);
    });
  }
});

it('置けない子 (true) があっても、後ろの兄弟が描き直される', () => {
  const errors = captureConsole('error');
  const app = start({ n: 1 }, (s) => [true as never, div(true as never, span(`n=${s.n}`), p(`n=${s.n}`))]);
  app.n = 2;
  app.renderNow();
  expect(html()).toBe('<div><span>n=2</span><p>n=2</p></div>');
  expect(el.querySelectorAll('[data-ricdom-role="portal"]').length).toBe(1);
  expect(errors.messages().length).toBe(2); // render の返した物と、<div> の子。場所ごとに 1 回
  errors.restore();
});

it('島として作った要素が島でなくなると、よそが入れた物が消えて、子が出る', () => {
  const app = start({ chart: true }, (s) => [s.chart ? div({ island: true, ref: 'c' }) : div(p('settings'))]);
  app.refs.get('c')!.append(document.createElement('canvas'), 'x');
  app.chart = false;
  app.renderNow();
  expect(html()).toBe('<div><p>settings</p></div>');
});

it('値が undefined のキーと、無いキーを取り違えない', () => {
  const app = start({ on: false }, (s) => [s.on ? button({ class: 'danger' }, 'x') : button({ title: undefined }, 'x'), s.on ? button({ disabled: true }, 'y') : button({ onclick: undefined }, 'y')]);
  app.on = true;
  app.renderNow();
  expect(html()).toBe('<button class="danger">x</button><button disabled="">y</button>');
});

it('style の値が undefined・null・false なら、前の値を消す', () => {
  const app = start({ to: 'red' as unknown }, (s) => div({ style: { color: s.to, '--x': s.to } as never }));
  const div0 = el.firstElementChild as HTMLElement;
  for (const none of [undefined, null, false]) {
    app.to = 'red';
    app.renderNow();
    expect([div0.style.color, div0.style.getPropertyValue('--x')]).toEqual(['red', 'red']);
    app.to = none;
    app.renderNow();
    expect([div0.style.color, div0.style.getPropertyValue('--x')]).toEqual(['', '']);
  }
});

// 中身を文字で書く要素は別の物だが、作り直すのは、その 1 つだけ。後ろの兄弟まで作り直すと、島の中身と打ちかけの文字が消える
it.each<[string, (preview: RicNode) => RicNode]>([
  ['後ろの兄弟が同じタグ', (preview) => section(preview, div({ class: 'map', island: true }), div(input()))],
  ['render が配列を返す', (preview) => [preview, p({ class: 'map', island: true }), p(input())]],
  ['key のある兄弟が混ざる', (preview) => section(preview, p({ class: 'map', island: true }), p(input()), p({ key: 'k' }, 'k'))],
])('innerHTML が付いても外れても、後ろの兄弟は同じ要素のまま (%s)', (_label, view) => {
  const app = start({ html: '' }, (s) => view(s.html ? div({ class: 'preview', innerHTML: s.html }) : div({ class: 'preview' }, 'Loading')));
  const [map, field] = [el.querySelector('.map')!, el.querySelector('input')!];
  map.append(document.createElement('canvas'));
  for (const [html, shown] of [['<b>doc</b>', '<b>doc</b>'], ['', 'Loading']] as const) {
    app.html = html;
    app.renderNow();
    expect([el.querySelector('.preview')!.innerHTML, el.querySelector('.map') === map, el.querySelector('canvas') !== null, el.querySelector('input') === field]).toEqual([shown, true, true, true]);
  }
});

it('island は true のときだけ島 (ほかの真の値で、描く木の途中で止まらない)', () => {
  start({}, () => ({ tag: 'div', island: 1, children: [['a'], null, { tag: 'p' }] }) as never);
  expect(el.querySelector('div')!.innerHTML).toBe('a<p></p>');
});

it('value・checked に渡した関数は、描き直しても書かない', () => {
  const warn = captureConsole('warn');
  const same = (): number => 1;
  const app = start({}, () => [input({ value: same as never }), input({ type: 'checkbox', checked: same as never }), canvas()]);
  app.renderNow();
  const [text, check] = el.querySelectorAll('input');
  expect([text!.value, check!.checked]).toEqual(['', false]);
  warn.restore();
});

it('value を undefined にすると、欄は空になり、<progress> は「進み具合が不明」になる', () => {
  const app = start({ v: 0.5 as number | undefined }, (s) => [tags.progress({ value: s.v }), input({ value: s.v as never })]);
  app.v = undefined;
  app.renderNow();
  expect([el.querySelector('progress')!.hasAttribute('value'), el.querySelector('input')!.value]).toEqual([false, '']);
});

it('id と ref は、数でもよい', () => {
  const app = start({}, () => [div({ id: 1 as never, ref: 2 as never }, 'x')]);
  expect([el.querySelector('div')!.id, app.refs.get('2' as never)]).toEqual(['1', el.querySelector('div')]);
});

it('最初の引数が日付や Promise でも、黙って捨てず、置けない子として知らせる', () => {
  const error = captureConsole('error');
  start({}, () => [div(new Date(0) as never), div(Promise.resolve('x') as never)]);
  expect(error.messages().length).toBeGreaterThanOrEqual(2);
  error.restore();
});

// Trusted Types を求めるページでは、innerHTML への文字列の代入が例外になる
it('アプリが innerHTML を使わなければ、ricdom も使わない (最初の描画・描き直し・unmount)', () => {
  const html = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;
  Object.defineProperty(Element.prototype, 'innerHTML', { ...html, set: () => { throw new TypeError('requires TrustedHTML'); } });
  try {
    const app = start({ n: 0, dlg: createDialog({ title: 'T' }, 'x') }, (s) => [p(s.n), div({ island: true })]) as never as { n: number; renderNow(): void; unmount(): void };
    app.n = 1;
    app.renderNow();
    expect(el.textContent).toContain('1');
    app.unmount();
  } finally {
    Object.defineProperty(Element.prototype, 'innerHTML', html);
  }
});
