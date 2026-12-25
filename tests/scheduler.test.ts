// 描画スケジューラ (rAF + setTimeout(200ms) バックストップ、v1 tests/scheduler_backstop.test.js 相当)。
// rAF が永久に発火しない環境 (hidden タブ・kiosk・Electron の backgroundThrottling 等) でも
// バックストップが再描画し、かつ健常な rAF 環境では二重描画しないことを確認する。
// 200ms は偽の時計で進める (締め切りの前は描かず、ちょうどで描くことまで見られる)。本物の時計では、実ブラウザの
// tests/browser/rafBackstop.test.ts が確かめる。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRenderScheduler } from '../src/scheduler.js';
import { createApp } from '../src/app.js';
import { setupApp } from './_helpers/dom.js';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createRenderScheduler (低レベル)', () => {
  let originalRaf: typeof requestAnimationFrame;
  let originalCaf: typeof cancelAnimationFrame;

  beforeEach(() => {
    originalRaf = globalThis.requestAnimationFrame;
    originalCaf = globalThis.cancelAnimationFrame;
  });
  afterEach(() => {
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCaf;
  });

  it('rAF が永久に発火しない環境でも setTimeout バックストップで描画される', () => {
    globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame; // 何もしない rAF
    let renderCount = 0;
    const { scheduleRender } = createRenderScheduler(() => {
      renderCount++;
    });
    scheduleRender();
    vi.advanceTimersByTime(199);
    expect(renderCount).toBe(0);
    vi.advanceTimersByTime(1);
    expect(renderCount).toBe(1);
  });

  it('バックストップ経由の描画後も、次の schedule で再度効く (永久停止しない)', () => {
    globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;
    let renderCount = 0;
    const { scheduleRender } = createRenderScheduler(() => {
      renderCount++;
    });
    scheduleRender();
    vi.advanceTimersByTime(200);
    expect(renderCount).toBe(1);

    scheduleRender();
    vi.advanceTimersByTime(200);
    expect(renderCount).toBe(2);
  });

  it('健常な rAF ならバックストップは発火せず、描画は 1 回だけ', () => {
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 0)) as unknown as typeof requestAnimationFrame;
    let renderCount = 0;
    const { scheduleRender } = createRenderScheduler(() => {
      renderCount++;
    });
    scheduleRender();
    vi.advanceTimersByTime(350);
    expect(renderCount).toBe(1);
  });

  it('cancelPending 後は保留中の rAF/バックストップが発火しても二重描画にならない', () => {
    globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;
    let renderCount = 0;
    const { scheduleRender, cancelPending } = createRenderScheduler(() => {
      renderCount++;
    });
    scheduleRender();
    cancelPending();
    renderCount++; // render_now 相当の即時描画をシミュレート
    vi.advanceTimersByTime(250);
    expect(renderCount).toBe(1);
  });
});

describe('描いたあとに、頼んだ相方を残さない', () => {
  it('隠れたページ (rAF が来ない) で 200ms の時計が描いたら、頼んだフレームを取り消す', () => {
    const waiting = new Set<number>();
    let id = 0;
    vi.stubGlobal('requestAnimationFrame', () => (waiting.add(++id), id));
    vi.stubGlobal('cancelAnimationFrame', (n: number) => waiting.delete(n));
    const { scheduleRender } = createRenderScheduler(() => {});
    for (let i = 0; i < 3; i++) {
      scheduleRender();
      vi.advanceTimersByTime(200);
    }
    expect(waiting.size).toBe(0);
    vi.unstubAllGlobals();
  });
});

describe('createApp 経由の統合テスト: rAF 停止環境でも再描画される', () => {
  let originalRaf: typeof requestAnimationFrame;
  beforeEach(() => {
    originalRaf = globalThis.requestAnimationFrame;
  });
  afterEach(() => {
    globalThis.requestAnimationFrame = originalRaf;
  });

  it('requestAnimationFrame = () => {} でもバックストップにより DOM が更新される', () => {
    globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;
    const app = setupApp();
    const handle = createApp('#app', { n: 1 }, (s) => ({ tag: 'div', children: [String(s.n)] }));
    expect(app.querySelector('div')!.textContent).toBe('1'); // 初回は同期描画

    handle.n = 2;
    vi.advanceTimersByTime(199);
    expect(app.querySelector('div')!.textContent).toBe('1');
    vi.advanceTimersByTime(1);
    expect(app.querySelector('div')!.textContent).toBe('2');
  });
});
