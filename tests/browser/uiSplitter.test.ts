// 実ブラウザ回帰テスト: createUiSplitter の実ドラッグ (pointer events。マウスも指も同じ) と
// 矢印キーでの実リサイズ (設計書 F、付録 E: APG window splitter)。jsdom は
// getBoundingClientRect が実レイアウト値を持たないため、ドラッグ量に基づく
// リサイズの実効果はここでのみ検証できる。

import { commands, userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, motionAt, motionDone, place, setupApp } from '../_helpers/dom.js';

injectStyles(document);

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    mouseDown: (selector: string, offsetX?: number, offsetY?: number) => Promise<void>;
    mouseUp: () => Promise<void>;
  }
}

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

  // 時間が 0 の transition は transitionend を出さない (ブラウザの事実)。alpha.51 までは、たたみの終わりを
  // transitionend だけで待っていたので、`--ric-duration: 0s` では「たたみの途中」のまま戻らず、開いたあとも
  // サイドパネルが overflow: hidden のままで、中身をスクロールできなかった (alpha.52 で保険のタイマーを足した)。
  // 2.0.0-alpha.53 (設計書 §85) からは「途中」の状態そのものが無い: overflow はその描画の開閉だけで決まり、
  // 動きは CSS の transition だけ。待ちもタイマーも無いので、時間 0 でも長い時間でも同じに戻る。
  const sideAfterToggles = async (setup: (app: HTMLElement) => void): Promise<HTMLElement> => {
    const app = setupApp();
    app.style.height = '400px';
    setup(app);
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200, side: 'side' }, 'main'));
    await flush();
    split.open = false;
    await flush();
    split.open = true;
    await flush();
    return app.querySelector('.ric-splitter__side') as HTMLElement;
  };

  it('時間 0 (--ric-duration: 0s) でも、たたんで開いたあと、サイドパネルはスクロールできる状態に戻る (2.0.0-alpha.52)', async () => {
    const side = await sideAfterToggles((app) => app.style.setProperty('--ric-duration', '0s'));
    expect(side.getBoundingClientRect().width).toBe(200);
    expect(side.style.overflow).toBe('auto');
    expect(side.style.transition).toBe('');
  });

  it('ふつうの時間 (200ms) でも、開いた描画でスクロールできる状態に戻る (動きの終わりを待たない)', async () => {
    const side = await sideAfterToggles(() => {});
    await motionDone();
    expect(side.getBoundingClientRect().width).toBe(200);
    expect(side.style.overflow).toBe('auto');
    expect(side.style.transition).toBe('');
  });

  it('たたんで 0.6 秒後に開いても、あとの動きは途中で打ち切られない (タイマーが無い)', async () => {
    const app = setupApp();
    app.style.height = '400px';
    app.style.setProperty('--ric-duration', '0.5s');
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ size: 200, side: 'side' }, 'main'));
    await flush();
    const side = app.querySelector('.ric-splitter__side') as HTMLElement;
    split.open = false;
    handle.renderNow();
    await new Promise((r) => setTimeout(r, 600)); // 題のとおりの時刻 (動きの終わりを待つのではない)。1 回目の動き (0.5 秒) は終わっている
    split.open = true;
    handle.renderNow();
    await motionAt(() => side, 200); // 2 回目の動きの 0.2 秒目 = たたんでから 0.8 秒以上あと。たたんだ 0.7 秒後に来るタイマーがあれば、もう来ている
    const mid = side.getBoundingClientRect().width;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(200); // まだ動いている (打ち切られると 200 に飛ぶ)
  });

  it('本物のマウスで iframe の上まで動かしても、動かし続けられ、離すと終わる', async () => {
    const app = setupApp();
    app.style.cssText = 'width:600px;height:300px';
    const sizes: number[] = [];
    createApp('#app', { split: createUiSplitter({ size: 200, side: 'side', onSizeChange: (n) => sizes.push(n) }, { tag: 'iframe', id: 'frame', style: { width: '100%', height: '100%', border: 0 } }) }, (s) => s.split());
    await flush();
    const side = app.querySelector('.ric-splitter__side') as HTMLElement;
    await commands.mouseDown('.ric-splitter__divider', 1, 20);
    const frame = document.getElementById('frame')!.getBoundingClientRect();
    await userEvent.hover(document.getElementById('frame')!, { position: { x: 100, y: 100 } });
    await expect.poll(() => side.getBoundingClientRect().width).toBeGreaterThan(280);
    await commands.mouseUp();
    await expect.poll(() => sizes.length).toBe(1);
    expect(sizes[0]).toBeGreaterThan(frame.left + 60);
    expect(app.querySelector('.ric-splitter__divider--dragging')).toBeNull();
  });

  // 離したあとの click は、ポインタをつかんでいた仕切りに届く。「たたんだ仕切りを押した」と取り違えない
  it('離したときに onSizeChange でたたんで renderNow() しても、すぐ開かない。次に仕切りを押せば開く', async () => {
    const app = setupApp();
    app.style.cssText = 'width:600px;height:300px';
    const handle = createApp('#app', { split: createUiSplitter({ size: 200, minSize: 100, side: 'side', onSizeChange: (n) => {
      if (n > 100) return;
      handle.split.open = false;
      handle.renderNow();
    } }, 'main') }, (s) => s.split());
    await flush();
    await commands.mouseDown('.ric-splitter__divider', 1, 20);
    await userEvent.hover(app, { position: { x: 20, y: 20 } });
    await commands.mouseUp();
    await flush(100);
    expect(handle.split.open).toBe(false);
    await motionDone();
    await commands.mouseDown('.ric-splitter__divider', 1, 20);
    await commands.mouseUp();
    await expect.poll(() => handle.split.open).toBe(true);
  });

  it('仕切りを押したあとでも、スクリプトの click() で、たたんだ仕切りが開く', async () => {
    const app = setupApp();
    app.style.cssText = 'width:600px;height:300px';
    const handle = createApp('#app', { split: createUiSplitter({ size: 200, side: 'side', collapsible: false }, 'main') }, (s) => s.split());
    await flush();
    await commands.mouseDown('.ric-splitter__divider', 1, 20);
    await commands.mouseUp();
    await flush();
    handle.split.open = false;
    handle.renderNow();
    (app.querySelector('.ric-splitter__divider') as HTMLElement).click();
    expect(handle.split.open).toBe(true);
  });
});
