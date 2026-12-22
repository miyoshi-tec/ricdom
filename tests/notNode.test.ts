// ノードでない子の知らせ (2.0.0-alpha.56)。
//
// alpha.55 までは、20 種以上の書き間違いのどれでも同じ「a node has no tag」が、1 つの間違いで最大 7 回出た。何が来たか・
// どの要素の子か・直し方が分からなかった。開発用のビルドは、それを 1 回だけ言う。本番用は短い 1 文。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { tags } from '../src/tags.js';
import { createDialog } from '../src/ui/dialog.js';
import { createUiTabs } from '../src/ui/tabs.js';
import { uiButton } from '../src/ui/button.js';
import { captureConsole, type CapturedConsole } from './_helpers/console.js';
import { setupApp } from './_helpers/dom.js';

const { div, span, button, p } = tags as any;
let error: CapturedConsole;
beforeEach(() => {
  setupApp();
  delete (globalThis as any)[Symbol.for('ricdom.told')]; // 「同じ文は 1 回」の印を消す
  error = captureConsole('error');
});
afterEach(() => error.restore());

/** render を 2 回描いて、出た文を返す */
const said = (render: (s: any) => unknown, state: object = {}): string[] => {
  const app: any = createApp('#app', state, render as any);
  app.renderNow();
  app.unmount();
  return error.messages();
};

describe('開発用: 何が来たか・どの要素の子か・直し方を、1 回だけ言う', () => {
  const cases: [name: string, render: (s: any) => unknown, texts: string[]][] = [
    ['属性を子の後ろに書いた', () => div('x', { class: 'a' }), ['a child of <div> is an object { class } without a tag', 'Props go first']],
    ['部品の属性を子の後ろに書いた', () => (uiButton as any)('Save', { onclick() {} }), ['a child of <button> is an object { onclick } without a tag', 'Props go first']],
    ['データをそのまま置いた', (s) => p('name: ', s.user), ['a child of <p> is an object { name } without a tag', 'pass one of its values']],
    ['type で書いたノード', () => div([{ type: 'p', children: ['x'] }]), ['a child of <div> is an object { type, children }', 'A node has tag, not type']],
    ['tag が文字列でない (子として)', () => div('x', { tag: span, children: [] }), ['a child of <div> is an object whose tag is not a string', "{ tag: 'div'"]],
    ['createUi… の部品を呼び忘れた', (s) => div('a', s.tabs), ['a child of <div> is a component that is not called', 's.tabs()']],
    ['create… の部品を置いた', (s) => div('a', s.dlg), ['a child of <div> is a component that is not called', 'is not drawn in render: remove it']],
    ['値の所に関数を渡した', () => button((s: any) => s.n), ['a child of <button> is a function', 's.count, not (s) => s.count']],
    ['タグの関数を呼び忘れた', () => div('a', span), ['a child of <div> is a function', "span('a')"]],
    ['true', () => div('a', true), ['a child of <div> is true', 'null / undefined / false']],
    ['Promise', () => div('a', Promise.resolve('x')), ['a child of <div> is an instance of Promise', 'await it in an event handler']],
    ['Date', () => div('a', new Date(0)), ['a child of <div> is an instance of Date']],
    ['オブジェクトで書いたノードの子', () => ({ tag: 'section', children: ['x', { class: 'a' }] }), ['a child of <section> is an object { class } without a tag']],
    ['オブジェクトで書いたノードの子 (配列の中)', () => ({ tag: 'section', children: [[['x', true]]] }), ['a child of <section> is true']],
    ['render が、ノードでない物を返した', () => ({}), ['what render returned is an empty object {}']],
    ['render が返した配列の中', (s) => ['a', s.tabs], ['what render returned is a component that is not called']],
  ];
  const state = () => ({ user: { name: 'Rin' }, tabs: createUiTabs({ items: [{ key: 'a', label: 'A' }] }), dlg: createDialog({ title: 't' }, 'b') });
  for (const [name, render, texts] of cases) {
    it(name, () => {
      const messages = said(render, state());
      expect(messages).toHaveLength(1);
      for (const text of ['ricdom: ', 'is not shown', ...texts]) expect(messages[0]).toContain(text);
    });
  }

  it('違う要素の同じ間違いは、要素ごとに言う。同じ要素なら、行がいくつあっても 1 回', () => {
    const messages = said(() => [div(true), p(true), [1, 2, 3].map((k) => div({ key: k }, true))]);
    expect(messages.map((m) => /<\w+>/.exec(m)![0])).toEqual(['<div>', '<p>']);
  });

  it('描き直しで現れた間違いも、オブジェクトで書いたノードなら要素の名前つきで言う', () => {
    const app: any = createApp('#app', { on: false }, (s) => ({ tag: 'main', children: [{ tag: 'ul', children: s.on ? [{ value: 1 }] : [] }] }) as any);
    expect(error.messages()).toEqual([]);
    app.on = true;
    app.renderNow();
    expect(error.messages()).toHaveLength(1);
    expect(error.said('a child of <ul> is an object { value } without a tag')).toBe(true);
  });

  it('コアと ricdom/ui が別の束でも 1 回 (印はページに 1 つ)', async () => {
    div('x', { a: 1 });
    vi.resetModules();
    const other = await import('../src/tags.js');
    (other.tags as any).div('x', { a: 1 });
    expect(error.messages()).toHaveLength(1);
  });

  it('正しい子では何も言わない', () => {
    const list = [null, undefined, false, 0, '', 'a', [], [[span('x')]], { tag: 'b' }];
    expect(said((s) => [div(list), { tag: 'div', children: list }, ...list, s.tabs()], state())).toEqual([]);
  });
});

describe('開発用: render が undefined を返して、画面が空のとき', () => {
  it('`return` の書き忘れを 1 回だけ知らせる', () => {
    const messages = said((s: any) => { div(s.items.map((x: any) => span(x))); }, { items: ['a'] });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('ricdom: render returned undefined, and nothing is shown. Did you forget `return`?');
    error.clear();
    expect(said(function (s: any) { div(s.n); }, { n: 1 })).toEqual([]); // 同じ文は 1 回
  });

  it('undefined になる正しい書き方と、null・false では何も言わない', () => {
    const renders: ((s: any) => unknown)[] = [
      (s) => s.data && div('x'),
      (s) => s.data && { tag: 'div' },
      (s) => { if (s.data) return div('x'); },
      (s) => { if (!s.data) return; return div('x'); },
      function (s) { return s.data?.view; },
      () => {},
      () => null,
      () => false,
      () => undefined,
    ];
    for (const render of renders) expect(said(render, { data: undefined })).toEqual([]);
  });
});

describe('本番用: 短い 1 文だけ', () => {
  beforeEach(() => vi.stubEnv('NODE_ENV', 'production'));

  it('ノードでない子', () => {
    const messages = said(() => ({ tag: 'div', children: ['x', { class: 'a' }] }));
    expect(messages.length).toBeGreaterThan(0);
    expect(new Set(messages)).toEqual(new Set(['ricdom: a child is not a node']));
  });

  it('render が undefined を返しても、何も言わない', () => {
    expect(said((s) => { div(s.n); })).toEqual([]);
  });
});
