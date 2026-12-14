// 実ブラウザ回帰テスト: createUiSplitter の実ドラッグ (pointer events。マウスも指も同じ) と
// 矢印キーでの実リサイズ (設計書 F、付録 E: APG window splitter)。jsdom は
// getBoundingClientRect が実レイアウト値を持たないため、ドラッグ量に基づく
// リサイズの実効果はここでのみ検証できる。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

injectStyles(document);

// 仕切りを pointer events でドラッグする。pointerType は 'mouse' か 'touch' (指でも同じ経路、alpha.47)
const pointer = (type: string, target: EventTarget, pointerType: string, x: number, y: number): void => {
  target.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType, isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
};

describe('実ブラウザ: createUiSplitter', () => {
  it('divider を実ドラッグするとサイドパネルの実サイズが変わり、離したときに onSizeChange(size) が 1 回呼ばれる', async () => {
    const app = setupApp();
    app.style.height = '400px';
    let split: ReturnType<typeof createUiSplitter>;
    const sizes: number[] = [];
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200, minSize: 60, maxSize: 400, onSizeChange: (s) => sizes.push(s), side: 'side' }, 'main'));
    await flush();

    const divider = app.querySelector('.ric-splitter__divider') as HTMLElement;
    const rect = divider.getBoundingClientRect();
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;

    pointer('pointerdown', divider, 'mouse', startX, startY);
    pointer('pointermove', document, 'mouse', startX + 80, startY);
    await flush();

    const side = app.querySelector('.ric-splitter__side') as HTMLElement;
    // side='left' の正方向ドラッグ (右へ 80px) → 200 + 80 = 280px まで拡大
    expect(side.style.flexBasis).toBe('280px');
    expect(sizes).toEqual([]); // mouseup 前はまだ呼ばれない

    pointer('pointerup', document, 'mouse', startX + 80, startY);
    await flush();

    expect(sizes).toEqual([280]);
    expect(split!.size).toBe(280);
  });

  it('min/max を超えるドラッグは clamp される', async () => {
    const app = setupApp();
    app.style.height = '400px';
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200, minSize: 60, maxSize: 400 }));
    await flush();

    const divider = app.querySelector('.ric-splitter__divider') as HTMLElement;
    const rect = divider.getBoundingClientRect();
    const startX = rect.left + rect.width / 2;

    pointer('pointerdown', divider, 'mouse', startX, rect.top);
    pointer('pointermove', document, 'mouse', startX + 10000, rect.top);
    pointer('pointerup', document, 'mouse', startX + 10000, rect.top);
    await flush();

    expect(split!.size).toBe(400); // max clamp
  });

  it('指 (pointerType touch) でもドラッグできる。仕切りは touch-action: none (ブラウザのスクロールに取られない)', async () => {
    const app = setupApp();
    app.style.height = '400px';
    let split: ReturnType<typeof createUiSplitter>;
    const sizes: number[] = [];
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200, onSizeChange: (s) => sizes.push(s) }, 'main'));
    await flush();

    const divider = app.querySelector('.ric-splitter__divider') as HTMLElement;
    expect(getComputedStyle(divider).touchAction).toBe('none');
    const rect = divider.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    pointer('pointerdown', divider, 'touch', x, y);
    pointer('pointermove', document, 'touch', x + 100, y);
    pointer('pointerup', document, 'touch', x + 100, y);
    await flush();
    expect(sizes).toEqual([300]);
    expect((app.querySelector('.ric-splitter__side') as HTMLElement).getBoundingClientRect().width).toBe(300);
  });

  it('pointercancel でもドラッグを終える (その時の大きさで確定し、そのあとの移動では動かない)', async () => {
    const app = setupApp();
    app.style.height = '400px';
    let split: ReturnType<typeof createUiSplitter>;
    const sizes: number[] = [];
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200, onSizeChange: (s) => sizes.push(s) }, 'main'));
    await flush();

    const divider = app.querySelector('.ric-splitter__divider') as HTMLElement;
    const rect = divider.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    pointer('pointerdown', divider, 'touch', x, rect.top);
    pointer('pointermove', document, 'touch', x + 40, rect.top);
    pointer('pointercancel', document, 'touch', x + 40, rect.top);
    pointer('pointermove', document, 'touch', x + 90, rect.top);
    await flush();
    expect(sizes).toEqual([240]);
    expect(divider.classList.contains('ric-splitter__divider--dragging')).toBe(false);
  });

  it('マウスの左ボタン以外 (右クリックなど) ではドラッグを始めない', async () => {
    const app = setupApp();
    app.style.height = '400px';
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200 }, 'main'));
    await flush();

    const divider = app.querySelector('.ric-splitter__divider') as HTMLElement;
    const rect = divider.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    divider.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 2, clientX: x, clientY: rect.top, bubbles: true }));
    pointer('pointermove', document, 'mouse', x + 50, rect.top);
    pointer('pointerup', document, 'mouse', x + 50, rect.top);
    await flush();
    expect(split!.size).toBe(200);
  });

  it('maxSize が minSize より小さいときは minSize が勝つ (文書の FACT)', async () => {
    const app = setupApp();
    app.style.height = '400px';
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 50, minSize: 120, maxSize: 80 }, 'main'));
    await flush();
    expect((app.querySelector('.ric-splitter__side') as HTMLElement).getBoundingClientRect().width).toBe(120);
  });

  it('divider にフォーカスして矢印キーを押すと実際にサイズが変わる', async () => {
    const app = setupApp();
    app.style.height = '400px';
    let split: ReturnType<typeof createUiSplitter>;
    const sizes: number[] = [];
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200, minSize: 60, maxSize: 400, onSizeChange: (s) => sizes.push(s) }));
    await flush();

    const divider = app.querySelector('.ric-splitter__divider') as HTMLElement;
    divider.focus();
    expect(document.activeElement).toBe(divider);

    // side='left' は ArrowRight で拡大 (マウスドラッグの正方向と揃える)
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    await flush();
    expect(split!.size).toBe(210); // KEY_STEP=10px
    expect(sizes).toEqual([210]);

    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    await flush();
    expect(split!.size).toBe(200);
    expect(sizes).toEqual([210, 200]);
  });
});
