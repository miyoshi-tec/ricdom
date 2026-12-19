// island: true (設計書 §3.1) — 子孫を一切 build/patch しない契約の確認。
// v1 は「children (ctx) 省略」で暗黙に島扱いだったが、v2 は明示フラグに変更した。

import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { flush, setupApp } from './_helpers/dom.js';

describe('island: true', () => {
  it('island 要素は children を build しない', async () => {
    const app = setupApp();
    createApp('#app', {}, () => ({ tag: 'div', island: true, children: [{ tag: 'span', children: ['ignored'] }] }));
    await flush();
    const div = app.querySelector('div')!;
    // island の children はそもそも build されないので span は存在しない
    expect(div.querySelector('span')).toBeNull();
  });

  it('island 要素に外部から挿入した DOM は再描画後も保持される', async () => {
    setupApp();
    const handle = createApp('#app', { n: 0 }, (s) => ({
      tag: 'div',
      children: [String(s.n), { tag: 'div', ref: 'mount', island: true }],
    }));
    await flush();
    const mount = handle.refs.get('mount')! as HTMLElement;
    const manual = document.createElement('p');
    manual.textContent = 'manual-child';
    mount.appendChild(manual);

    handle.n = 1;
    await flush();
    expect(mount.contains(manual)).toBe(true);
    expect(mount.querySelector('p')!.textContent).toBe('manual-child');
  });

  it('island 要素自身の属性は通常どおり patch される', async () => {
    const app = setupApp();
    const handle = createApp('#app', { cls: 'a' }, (s) => ({ tag: 'div', class: s.cls, island: true }));
    await flush();
    expect(app.querySelector('div')!.className).toBe('a');
    handle.cls = 'b';
    await flush();
    expect(app.querySelector('div')!.className).toBe('b');
  });

  it('island でない通常要素は children 省略時「空として管理」される (子を除去する)', async () => {
    const app = setupApp();
    const handle = createApp('#app', { show: true }, (s) => ({
      tag: 'div',
      children: [s.show ? { tag: 'span', children: ['x'] } : null],
    }));
    await flush();
    expect(app.querySelector('span')).not.toBeNull();

    // 通常要素は子を消す (外部挿入されたノードがあっても保護しない = island との対比)
    const div = app.querySelector('div')!;
    const manual = document.createElement('p');
    div.appendChild(manual);

    handle.show = false;
    await flush();
    expect(div.querySelector('span')).toBeNull();
  });
});

// 島を切り替える (2.0.0-alpha.53、設計書 §85.4)。閉じた部品は、閉じている間だけ中身の箱を島にする。
// 島のあいだ、要素の子は ricdom が最後に描いた子のまま残る。島でなくなったら、その子から比べる
// (島の children は描いていないので、比べる元にしない)。
describe('island の切り替え', () => {
  const p = (t: string) => ({ tag: 'p', children: [t] });

  it('島のあいだは、島になる前に描いた子が残る。島でなくなったら、その子から比べる', async () => {
    const root = setupApp();
    const handle = createApp('#app', { island: false, kids: ['A', 'B'] }, (s) => ({
      tag: 'div',
      ...(s.island ? { island: true as const } : {}),
      children: s.kids.map(p),
    }));
    await flush();
    const div = root.querySelector('div')!;
    const [a] = Array.from(div.children);
    handle.island = true;
    handle.kids = [];
    await flush();
    expect(Array.from(div.children).map((e) => e.textContent)).toEqual(['A', 'B']);
    handle.island = false;
    handle.kids = ['C', 'D'];
    await flush();
    expect(Array.from(div.children).map((e) => e.textContent)).toEqual(['C', 'D']);
    expect(div.children[0]).toBe(a); // 描いた要素をそのまま直す (作り直さない)
  });

  it('島として作った要素 (子を描いていない) は、島でなくなったら空から描く', async () => {
    const root = setupApp();
    const handle = createApp('#app', { island: true }, (s) => ({
      tag: 'div',
      ...(s.island ? { island: true as const } : {}),
      children: [p(s.island ? 'Y' : 'X')],
    }));
    await flush();
    const div = root.querySelector('div')!;
    expect(div.children.length).toBe(0);
    handle.island = false;
    await flush();
    expect(Array.from(div.children).map((e) => e.textContent)).toEqual(['X']);
  });

  it('島に戻って、また島でなくなっても、最後に描いた子から比べる', async () => {
    const root = setupApp();
    const handle = createApp('#app', { island: false, kids: ['A'] }, (s) => ({
      tag: 'div',
      ...(s.island ? { island: true as const } : {}),
      children: s.kids.map(p),
    }));
    await flush();
    const div = root.querySelector('div')!;
    for (const [isl, kids] of [[true, ['x']], [false, ['B', 'C']], [true, []], [true, ['y', 'z', 'w']], [false, ['D']]] as const) {
      handle.island = isl;
      handle.kids = [...kids];
      await flush();
    }
    expect(Array.from(div.children).map((e) => e.textContent)).toEqual(['D']);
  });
});
