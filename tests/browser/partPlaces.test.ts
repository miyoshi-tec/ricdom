// 実ブラウザ回帰テスト: 1 つの部品を 2 か所に描いたとき、操作した場所の指定・要素・on… が使われる (2.0.0-alpha.57)。
// 値の表は tests/ui/partPlaces.test.ts。ここは、実際の大きさが要る splitter のドラッグと、開いた dialog の中の場所を見る。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog, createUiSplitter, createUiTabs } from '../../src/ui/index.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogClosed, flush, motionDone, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const pointer = (type: string, target: EventTarget, x: number, y: number): void => {
  target.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
};
const center = (el: Element): [number, number] => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};
const width = (id: string): number => Math.round(document.querySelector(`#${id} .ric-splitter__side`)!.getBoundingClientRect().width);
const divider = (id: string): HTMLElement => document.querySelector(`#${id} .ric-splitter__divider`)!;
const box = (id: string, child: unknown): any => ({ tag: 'div', id, style: { width: '600px', height: '80px' }, children: [child] });

describe('実ブラウザ: createUiSplitter を 2 か所に描く', () => {
  // 片方 (a) は持っている大きさで、もう片方 (b) は値と範囲と on… を渡して描く
  const mount = () => {
    setupApp();
    const held: number[] = [];
    const given: number[] = [];
    const app = createApp('#app', { n: 0, b: 150, split: createUiSplitter({ size: 200, onSizeChange: (n) => held.push(n) }) }, (s) => [
      `n=${s.n}`,
      box('a', s.split({ side: 'A' }, 'main')),
      box('b', s.split({ side: 'B', size: s.b, maxSize: 180, placement: 'right', onSizeChange: (n) => given.push(n) }, 'main')),
    ]);
    return { app, held, given };
  };

  it('渡していない場所のドラッグは、その場所の要素だけを動かし、離すと持っている値になる', async () => {
    const { app, held, given } = mount();
    await flush();
    const [x, y] = center(divider('a'));
    pointer('pointerdown', divider('a'), x, y);
    pointer('pointermove', document, x + 100, y); // b の maxSize (180) では止まらない
    expect([width('a'), width('b')]).toEqual([300, 150]);
    app.n = 1; // ドラッグ中の描き直しでも、動かした大きさのまま
    await flush();
    expect(document.querySelector('#app')!.textContent).toContain('n=1');
    expect([width('a'), width('b')]).toEqual([300, 150]);
    expect(app.split.size).toBe(200); // 離すまでは変わらない
    pointer('pointerup', document, x + 100, y);
    await motionDone();
    expect([held, given, app.split.size]).toEqual([[300], [], 300]);
    expect([width('a'), width('b')]).toEqual([300, 150]);
  });

  it('渡した場所のドラッグは、渡した向きと範囲で動き、離すと渡した on… に知らせるだけ (アプリが変えなければ元に戻る)', async () => {
    const { app, held, given } = mount();
    await flush();
    const [x, y] = center(divider('b'));
    pointer('pointerdown', divider('b'), x, y);
    pointer('pointermove', document, x - 100, y); // 右に置いた側は、左へ動かすと広がる
    expect([width('a'), width('b')]).toEqual([200, 180]);
    app.renderNow();
    await flush();
    expect([width('a'), width('b')]).toEqual([200, 180]);
    pointer('pointerup', document, x - 100, y);
    await motionDone();
    expect([held, given, app.split.size]).toEqual([[], [180], 200]);
    expect([width('a'), width('b')]).toEqual([200, 150]);
  });

  it('ドラッグ中にアプリがたたむと、たたんだまま', async () => {
    const { app } = mount();
    await flush();
    const [x, y] = center(divider('a'));
    pointer('pointerdown', divider('a'), x, y);
    pointer('pointermove', document, x + 50, y);
    app.split.open = false;
    await motionDone();
    pointer('pointermove', document, x + 60, y);
    await flush(300); // 開かないことを確かめるので、決まった時間だけ待つ
    expect(width('a')).toBe(0);
    pointer('pointerup', document, x + 60, y);
    await flush(300); // 同じ
    expect(width('a')).toBe(0);
  });
});

it('実ブラウザ: 同じ tabs をページと dialog の中に描くと、クリックした場所の on… が呼ばれる', async () => {
  setupApp();
  const seen: string[] = [];
  const items = [{ key: 'a', label: 'a', children: 'A' }, { key: 'b', label: 'b', children: 'B' }];
  const app = createApp('#app', {
    v: 'a',
    tabs: createUiTabs({ items, onValueChange: (next) => seen.push(`持っている ${next}`) }),
    dlg: createDialog({ title: 'D' }, (s: any) => ({ tag: 'div', id: 'in', children: [s.tabs({ value: s.v, onValueChange: (next: string) => { seen.push(`渡した ${next}`); s.v = next; } })] })),
  }, (s) => ({ tag: 'div', id: 'page', children: [s.tabs()] }));
  await flush();
  const tab = (id: string, i: number): HTMLElement => document.querySelectorAll<HTMLElement>(`#${id} [role="tab"]`)[i]!;
  const selected = (id: string): string => document.querySelector(`#${id} [aria-selected="true"]`)!.textContent!;
  app.dlg.open = true;
  await flush();
  tab('in', 1).click();
  await flush();
  expect([selected('page'), selected('in'), app.tabs.value]).toEqual(['a', 'b', 'a']);
  app.dlg.open = false;
  await dialogClosed();
  tab('page', 1).click();
  await flush();
  expect([selected('page'), app.tabs.value, app.v]).toEqual(['b', 'b', 'b']);
  expect(seen).toEqual(['渡した b', '持っている b']);
});
