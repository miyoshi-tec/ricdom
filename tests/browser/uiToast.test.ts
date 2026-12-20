// 実ブラウザ回帰テスト: createToast の aria-live 要素とフォーカス非奪取 (設計書 F、付録 E)。

import { afterEach, describe, expect, it } from 'vitest';
import { commands, userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createToast } from '../../src/ui/toast.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, place, setupApp, until } from '../_helpers/dom.js';

// 動きを減らす設定 (vitest.config.ts のコマンド。Playwright の emulateMedia で 3 ブラウザとも動く)
declare module '@vitest/browser/context' {
  interface BrowserCommands {
    emulateReducedMotion: (on: boolean) => Promise<void>;
  }
}

describe('実ブラウザ: createToast', () => {
  it('role="status" + aria-live="polite" の要素が現れ、フォーカスは奪わない', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'button', id: 'btn', children: ['x'] }));
    const toast = place(handle, createToast());
    await flush();

    const btn = app.querySelector('#btn') as HTMLElement;
    // ボタンにフォーカスがある状況を作る。クリックではフォーカスが移らないブラウザがある (Safari) ので、focus() で当てる
    btn.focus();
    expect(document.activeElement).toBe(btn);

    toast.show('保存しました', { variant: 'success' });
    await flush();

    const status = document.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status!.getAttribute('aria-live')).toBe('polite');
    expect(document.activeElement).toBe(btn); // フォーカスは移動していない
  });

  it('variant: error は role="alert"', async () => {
    setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const toast = place(handle, createToast());
    await flush();

    toast.show('失敗', { variant: 'error' });
    await flush();

    expect(document.querySelector('[role="alert"]')).not.toBeNull();
  });
});

// clear (2.0.0-alpha.54、設計書 §86): 出ている toast を全部、✕ と同じ形で閉じる。閉じる動きのあいだは文書に残り
// (閉じた見た目と inert)、その要素自身の動きが終わってから外れる。閉じる途中の物はそのまま (動きをやり直さない)。
describe('実ブラウザ: createToast の clear (2.0.0-alpha.54)', () => {
  injectStyles(document);
  afterEach(async () => {
    await commands.emulateReducedMotion(false);
  });

  const mount = (duration: string) => {
    const root = setupApp();
    root.style.setProperty('--ric-duration', duration);
    const app = createApp('#app', { toast: createToast() }, () => ({ tag: 'button', id: 'page-btn', children: ['page'] }));
    const items = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-ricdom-role="toast-item"]'));
    const msg = (el: HTMLElement): string => el.querySelector('.ric-toast__msg')!.textContent ?? '';
    const open = (): string[] => items().filter((el) => !el.classList.contains('ric-toast__item--out')).map(msg);
    const closing = (): string[] => items().filter((el) => el.classList.contains('ric-toast__item--out')).map(msg);
    const moving = (el: HTMLElement): Animation[] => el.getAnimations().filter((a) => a.playState === 'running');
    return { root, app, items, msg, open, closing, moving };
  };

  it('0 件・1 件・3 件 (duration: 0 を含む): 全部が閉じる動きに入り、動きのあいだは文書に残って押せず、終わると外れる', async () => {
    const t = mount('1s');
    await flush();
    t.app.toast.clear(); // 0 件
    await flush();
    expect(t.items()).toEqual([]);

    t.app.toast.show('one', { duration: 0 });
    await flush();
    await until(() => t.items().every((el) => t.moving(el).length === 0), '開く動きが終わる');
    t.app.toast.clear();
    await flush(0);
    expect(t.closing()).toEqual(['one']);
    expect(t.items()[0]!.inert).toBe(true);
    expect(t.moving(t.items()[0]!).length, '閉じる動きが走っている').toBeGreaterThan(0);
    await until(() => t.items().length === 0, '閉じた toast が外れる', 4000);

    t.app.toast.show('a', { duration: 0 });
    t.app.toast.show('b', { duration: 5000 });
    t.app.toast.show('c', { variant: 'error', duration: 0 });
    await flush();
    // 開く動きが終わるのを待ってから閉じる。開く途中で閉じると、閉じる動きは「戻る」動きになり、長さは開いた分だけに
    // 縮む (CSS Transitions の reversing shortening factor)。開いてすぐ (flush の 1 回分) に閉じると閉じる動きも
    // 同じくらい短く、下の flush(0) の間に終わって外れていた (2026-12-20 の CI の WebKit で 1 回、閉じる途中の物が 0 件)
    await until(() => t.items().every((el) => t.moving(el).length === 0), '開く動きが終わる', 4000);
    t.app.toast.clear();
    await flush(0);
    expect(t.closing()).toEqual(['a', 'b', 'c']);
    expect(t.items().every((el) => el.inert)).toBe(true);
    await until(() => t.items().length === 0, '3 件とも外れる', 4000);
    t.app.unmount();
  });

  it('clear のすぐあと (同じ処理の中) に show した物は残り、前の物だけ閉じる', async () => {
    const t = mount('300ms');
    await flush();
    t.app.toast.show('old1', { duration: 0 });
    t.app.toast.show('old2', { duration: 0 });
    await flush();
    // 開く動きの途中で閉じると、閉じる動きが開いた分だけに縮む (上のテストと同じ)
    await until(() => t.items().every((el) => t.moving(el).length === 0), '開く動きが終わる', 4000);
    t.app.toast.clear();
    t.app.toast.show('new', { duration: 0 });
    await flush(0);
    expect(t.closing()).toEqual(['old1', 'old2']);
    expect(t.open()).toEqual(['new']);
    await until(() => t.items().length === 1, '前の 2 件が外れる', 4000);
    expect(t.open()).toEqual(['new']);
    expect(t.items()[0]!.inert).toBe(false);
    t.app.unmount();
  });

  it('閉じる途中の物はそのまま: 動きはやり直さず続き、終わると外れる', async () => {
    const t = mount('2s');
    await flush();
    t.app.toast.show('a', { duration: 0 });
    t.app.toast.show('b', { duration: 0 });
    await flush();
    await until(() => t.items().every((el) => t.moving(el).length === 0), '開く動きが終わる', 4000);
    (t.items()[0]!.querySelector('.ric-toast__close') as HTMLButtonElement).click(); // a を ✕ で閉じる
    await flush(0);
    const a = t.items()[0]!;
    const before = t.moving(a);
    expect(before.length, '前提: a は閉じる動きの途中').toBeGreaterThan(0);
    await new Promise((r) => setTimeout(r, 300));
    const timeBefore = Number(before[0]!.currentTime);
    t.app.toast.clear();
    await flush(0);
    const after = t.moving(a);
    expect(after, 'a の動きは同じもの (やり直していない)').toEqual(before);
    expect(Number(after[0]!.currentTime)).toBeGreaterThanOrEqual(timeBefore);
    expect(t.closing()).toEqual(['a', 'b']);
    await until(() => t.items().length === 0, '2 件とも外れる', 5000);
    t.app.unmount();
  }, 10000);

  it('動きを減らす設定では、clear のすぐあとに外れる', async () => {
    await commands.emulateReducedMotion(true);
    expect(matchMedia('(prefers-reduced-motion: reduce)').matches, '前提: 設定が効いている').toBe(true);
    const t = mount('1s');
    await flush();
    t.app.toast.show('a', { duration: 0 });
    t.app.toast.show('b', { duration: 0 });
    await flush();
    t.app.toast.clear();
    await flush();
    expect(t.items()).toEqual([]);
    t.app.unmount();
  });

  it('フォーカスが toast の ✕ にあるとき: clear のあとのフォーカスは、その ✕ を押したときと同じ所 (body) に行く', async () => {
    const where = async (close: (t: ReturnType<typeof mount>) => Promise<void>): Promise<Element | null> => {
      const t = mount('300ms');
      await flush();
      t.app.toast.show('a', { duration: 0 });
      await flush();
      (t.items()[0]!.querySelector('.ric-toast__close') as HTMLButtonElement).focus();
      expect(document.activeElement?.classList.contains('ric-toast__close'), '前提: ✕ にフォーカス').toBe(true);
      await close(t);
      await flush();
      const el = document.activeElement;
      await until(() => t.items().length === 0, '外れる', 4000);
      expect(document.activeElement, '外れたあとも同じ').toBe(el);
      t.app.unmount();
      return el;
    };
    const byButton = await where(async () => {
      await userEvent.keyboard('{Enter}'); // フォーカスのある ✕ を押す
    });
    const byClear = await where(async (t) => {
      t.app.toast.clear();
    });
    expect(byButton).toBe(document.body);
    expect(byClear).toBe(byButton);
  });
});
