// 実ブラウザ回帰テスト: createUiCollapseBox の開閉で実 height が変わる (設計書 F)。
// jsdom はレイアウトと transition を持たないため、ここでのみ検証できる。
// 2.0.0-alpha.53 (設計書 §85) から、伸び縮みは CSS の grid の行 (列) の 0fr → 1fr だけで、JS は中身を測らず、
// 動きの終わりも待たない。閉じても中身は文書に残り、箱は inert。時間はテーマの --ric-duration
// (部品の `duration` / `easing` / `isAnimating()` は廃止)。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, place, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

// 有限の長さで動いている物が全部終わるまで待つ
const motionDone = (): Promise<void> =>
  until(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity), '動きが終わる');

describe('実ブラウザ: createUiCollapseBox', () => {
  it('開くと実 height (getBoundingClientRect) が content の自然サイズまで変化する。inline の height は使わない', async () => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '50ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    let visible = false;
    const handle = createApp('#app', {}, () =>
      box ? box({ open: visible }, { tag: 'p', style: { margin: '0', height: '120px' }, children: ['content'] }) : null,
    );
    box = place(handle, createUiCollapseBox());
    await flush();
    // 閉じていても箱は文書にある。高さ 0 で、操作できない
    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    expect(el).not.toBeNull();
    expect(el.getBoundingClientRect().height).toBe(0);
    expect(el.inert).toBe(true);

    visible = true;
    handle.renderNow();
    await flush();
    await motionDone();

    expect(app.querySelector('.ric-collapse-box')).toBe(el);
    expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(119);
    expect(el.inert).toBe(false);
    expect(el.style.height).toBe('');
  });

  it('閉じると実 height が 0 に向けて変化し、完了後は高さ 0 で隠れる (中身は文書に残る)', async () => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '50ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    let visible = true;
    const handle = createApp('#app', {}, () =>
      box ? box({ open: visible }, { tag: 'p', style: { margin: '0', height: '120px' }, children: ['content'] }) : null,
    );
    box = place(handle, createUiCollapseBox());
    await flush();
    await motionDone(); // 開く動きが終わるのを待つ
    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(119);

    visible = false;
    handle.renderNow();
    await flush();
    await motionDone();

    expect(el.getBoundingClientRect().height).toBe(0);
    expect(el.inert).toBe(true);
    expect(getComputedStyle(el).visibility).toBe('hidden');
    expect(el.querySelector('p')!.textContent).toBe('content');
  });
});

// 2.0.0-alpha.36: サンプル 14 (JSON エディタ) を書く過程で見つかった。中身が空のまま開くと、
// 測った大きさが 0 なので `height: 0px → 0px` になり、transition が起きない = transitionend が
// 来ない。「開いている途中」の状態が 700ms の保険のタイマーまで続き、その間は height: 0px が
// 付いたままなので、**開いた直後に足した中身が見えない** (空のフォルダを開いてから値を足す操作)。
// 2.0.0-alpha.53 からは中身を測らず「途中」の状態も無いが、回帰の見張りとして残す。
describe('実ブラウザ: createUiCollapseBox を中身が空のまま開いても、後から足した中身がすぐ見える (2.0.0-alpha.36)', () => {
  const mount = async (direction: 'vertical' | 'horizontal' | 'both') => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '50ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    const data = { visible: false, rows: [] as string[] };
    const handle = createApp('#app', {}, () =>
      box ? box({ direction, open: data.visible }, data.rows.map((r) => ({ tag: 'p', style: { margin: '0', height: '30px', width: '80px' }, children: [r] }))) : null,
    );
    box = place(handle, createUiCollapseBox());
    await flush();
    return { app, handle, data };
  };

  for (const direction of ['vertical', 'horizontal', 'both'] as const) {
    it(`direction: '${direction}' — 空で開いて 100ms 後に中身を足すと、すぐ見える`, async () => {
      const { app, handle, data } = await mount(direction);
      data.visible = true;
      handle.renderNow();
      await flush(100);
      const el = app.querySelector('.ric-collapse-box') as HTMLElement;
      expect(el, '前提: 箱は描かれている').not.toBeNull();

      const t0 = performance.now();
      data.rows = ['a', 'b'];
      handle.renderNow();
      await until(() => el.getBoundingClientRect().height >= 59 && el.getBoundingClientRect().width >= 79, '中身が見える大きさになる', 2000);
      expect(performance.now() - t0, '時間切れを待っていない').toBeLessThan(300);
      handle.unmount();
    });
  }

  it('中身があるときの開くアニメーションは途中の高さを通る', async () => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '300ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    const data = { visible: false };
    const handle = createApp('#app', {}, () => (box ? box({ open: data.visible }, { tag: 'p', style: { margin: '0', height: '200px' }, children: ['x'] }) : null));
    box = place(handle, createUiCollapseBox());
    await flush();
    data.visible = true;
    handle.renderNow();
    const seen: number[] = [];
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const el = app.querySelector('.ric-collapse-box') as HTMLElement | null;
      if (el) seen.push(Math.round(el.getBoundingClientRect().height));
    }
    expect(seen.some((h) => h > 5 && h < 195), `途中の高さがある: ${seen.join(',')}`).toBe(true);
    handle.unmount();
  });
});
