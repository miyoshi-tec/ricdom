// tags / component (2.0.0-alpha.42、設計書 §65): HTML のタグも、部品も、`f(props?, ...children)` で呼ぶ。
// 返すのは従来と同じ plain object のノードなので、ここでは主に「どんな object になるか」を確かめる。
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createApp, component, tags } from '../src/index.js';
import type { RicNode } from '../src/index.js';

const { div, span, ul, li, button, input } = tags;

describe('tags: 返すのは plain object のノード', () => {
  it('属性と子を、オブジェクト記法と同じノードにする', () => {
    const onclick = (): void => {};
    expect(button({ class: 'primary', onclick }, 'OK')).toEqual({ tag: 'button', class: 'primary', onclick, children: ['OK'] });
  });

  it('属性は省略できる (最初の引数が子でもよい)', () => {
    expect(div('a', 1, span('b'))).toEqual({ tag: 'div', children: ['a', 1, { tag: 'span', children: ['b'] }] });
  });

  it('子が無ければ children を付けない', () => {
    expect(input({ type: 'text' })).toEqual({ tag: 'input', type: 'text' });
    expect(div()).toEqual({ tag: 'div' });
    expect(div([])).toEqual({ tag: 'div' });
  });

  it('オブジェクト記法のノードを、最初の子として渡せる (属性と取り違えない)', () => {
    expect(div({ tag: 'p', children: ['x'] })).toEqual({ tag: 'div', children: [{ tag: 'p', children: ['x'] }] });
  });

  it('子の配列は、何段でも平らになる', () => {
    expect(ul([1, 2].map((n) => li(n)), [['a', ['b']]])).toEqual({
      tag: 'ul',
      children: [{ tag: 'li', children: [1] }, { tag: 'li', children: [2] }, 'a', 'b'],
    });
  });

  it('見えない子 (null / false / undefined) は、場所を保ったまま残す (描画で無視される)', () => {
    expect(div('a', false, null, undefined)).toEqual({ tag: 'div', children: ['a', false, null, undefined] });
    // 最初の引数が見えない値でも、属性とは取り違えない
    expect(div(null, 'a')).toEqual({ tag: 'div', children: [null, 'a'] });
  });

  it('渡した属性の object を書き換えない', () => {
    const attrs = Object.freeze({ class: 'x' });
    expect(div(attrs, 'a')).toEqual({ tag: 'div', class: 'x', children: ['a'] });
    expect(attrs).toEqual({ class: 'x' });
  });
});

describe('props の中の children は、無言で消えない', () => {
  // 型では書けない (children は引数で渡す)。変数で渡したときや、型検査の無い JavaScript から来る
  const withChildren = { class: 'x', children: ['a', 'b'] };

  it('タグ: 先頭の子になる', () => {
    expect(div(withChildren)).toEqual({ tag: 'div', class: 'x', children: ['a', 'b'] });
    expect(div(withChildren, 'c')).toEqual({ tag: 'div', class: 'x', children: ['a', 'b', 'c'] });
  });

  it('部品: 同じ', () => {
    const card = component<{ class?: string }>((props, children) => div(props, ...children));
    expect(card(withChildren, 'c')).toEqual({ tag: 'div', class: 'x', children: ['a', 'b', 'c'] });
    expect(card({ children: 'only' } as object)).toEqual({ tag: 'div', children: ['only'] });
  });
});

describe('component: 自分の部品も、タグと同じ形で呼べる', () => {
  const card = component<{ title?: string }>(({ title = 'no title' }, children) => div({ class: 'card' }, title, ...children));

  it('props と子を分けて受け取る (子は平らな配列)', () => {
    expect(card({ title: 'T' }, 'a', ['b'])).toEqual({ tag: 'div', class: 'card', children: ['T', 'a', 'b'] });
  });

  it('props を省略すると空の object になる', () => {
    expect(card('a')).toEqual({ tag: 'div', class: 'card', children: ['no title', 'a'] });
    expect(card()).toEqual({ tag: 'div', class: 'card', children: ['no title'] });
  });
});

describe('tags の Proxy: JavaScript 自身が使う名前はタグにしない', () => {
  it('await しても止まらない (then を持たない)', async () => {
    expect(await Promise.resolve(tags)).toBe(tags);
  });

  it('文字列化・JSON 化・記号の参照で例外にならない', () => {
    expect(String(tags)).toBe('[object Object]');
    expect(JSON.stringify(tags)).toBe('{}');
    expect((tags as unknown as Record<symbol, unknown>)[Symbol.iterator]).toBeUndefined();
  });

  it('同じタグは同じ関数を返す', () => {
    expect(tags.div).toBe(tags.div);
  });

  it('ハイフンの入った名前 (custom element) も作れる', () => {
    const myElement = (tags as unknown as Record<string, (...c: RicNode[]) => RicNode>)['my-element']!;
    expect(myElement('x')).toEqual({ tag: 'my-element', children: ['x'] });
  });
});

describe('描画', () => {
  it('関数で書いた木とオブジェクトで書いた木は、同じ DOM になり、差し替えても作り直さない', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app = createApp('#app', { n: 0 }, (s) => (s.n === 0 ? div({ class: 'a' }, span('x'), s.n) : { tag: 'div', class: 'a', children: [{ tag: 'span', children: ['x'] }, s.n] }));
    const before = document.querySelector('span');
    app.n = 1;
    app.renderNow();
    expect(document.querySelector('.a')!.outerHTML).toBe('<div class="a"><span>x</span>1</div>');
    expect(document.querySelector('span')).toBe(before);
    app.unmount();
  });

  it('svg の中のタグは SVG の名前空間になる', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app = createApp('#app', {}, () => tags.svg({ viewBox: '0 0 10 10' }, tags.circle({ cx: 5, cy: 5, r: 4, fill: 'red' })));
    const circle = document.querySelector('circle')!;
    expect(circle.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(circle.getAttribute('r')).toBe('4');
    app.unmount();
  });

  it('オブジェクト記法でも、入れ子の配列は何段でも描く (alpha.41 までは 3 段目から無言で消えた)', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app = createApp('#app', {}, () => ({ tag: 'div', class: 'n', children: ['a', ['b', ['c', ['d']]]] }));
    expect(document.querySelector('.n')!.textContent).toBe('abcd');
    app.unmount();
  });
});
