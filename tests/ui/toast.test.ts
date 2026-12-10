// createToast (設計書 §3.4 部品契約 + §5/付録 E a11y)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createToast } from '../../src/ui/toast.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createToast: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない toast を直接呼ぶと console.error を出す', () => {
    const toast = createToast();
    toast();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createToast: role/aria-live', () => {
  it('通常の toast は role="status" + aria-live="polite"', async () => {
    const app = setupApp();
    let toast: ReturnType<typeof createToast>;
    const handle = createApp('#app', {}, () => {
      toast?.();
      return { tag: 'div' };
    });
    toast = place(handle, createToast());
    await flush();

    toast!.show('保存しました');
    await flush();

    const item = app.querySelector('.ric-toast__item')!;
    expect(item.getAttribute('role')).toBe('status');
    expect(item.getAttribute('aria-live')).toBe('polite');
    expect(item.textContent).toContain('保存しました');
    expect(app.querySelector('.ric-toast__container')!.getAttribute('data-ricdom-role')).toBe('toast'); // portal ルートの安定セレクタ
  });

  it('variant: error の toast は role="alert" + aria-live="assertive"', async () => {
    const app = setupApp();
    let toast: ReturnType<typeof createToast>;
    const handle = createApp('#app', {}, () => {
      toast?.();
      return { tag: 'div' };
    });
    toast = place(handle, createToast());
    await flush();

    toast!.show('エラーです', { variant: 'error' });
    await flush();

    const item = app.querySelector('.ric-toast__item')!;
    expect(item.getAttribute('role')).toBe('alert');
    expect(item.getAttribute('aria-live')).toBe('assertive');
    expect(item.className).toContain('ric-toast__item--error');
  });

  it('フォーカスを奪わない (トリガー等に focus() を呼ばない)', async () => {
    const app = setupApp();
    let toast: ReturnType<typeof createToast>;
    const handle = createApp('#app', {}, () => {
      toast?.();
      return { tag: 'button', id: 'btn', children: ['x'] };
    });
    toast = place(handle, createToast());
    await flush();
    const btn = app.querySelector('#btn') as HTMLElement;
    btn.focus();
    expect(document.activeElement).toBe(btn);

    toast!.show('通知');
    await flush();
    expect(document.activeElement).toBe(btn); // フォーカスは移動しない
  });

  it('duration: 0 は自動消去しない (バックストップの 200ms を跨いでも残る)', async () => {
    const app = setupApp();
    let toast: ReturnType<typeof createToast>;
    const handle = createApp('#app', {}, () => {
      toast?.();
      return { tag: 'div' };
    });
    toast = place(handle, createToast());
    await flush();

    toast!.show('残り続ける', { duration: 0 });
    await flush(250); // スケジューラのバックストップ (200ms) を跨いでも消えないことを確認する
    const item = app.querySelector('.ric-toast__item');
    expect(item).not.toBeNull();
    expect(item!.className).not.toContain('ric-toast__item--out');
  });

  it('✕ ボタンで手動クローズできる', async () => {
    const app = setupApp();
    let toast: ReturnType<typeof createToast>;
    const handle = createApp('#app', {}, () => {
      toast?.();
      return { tag: 'div' };
    });
    toast = place(handle, createToast());
    await flush();

    toast!.show('x', { duration: 0 });
    await flush();
    expect(app.querySelector('.ric-toast__item')).not.toBeNull();

    app.querySelector('.ric-toast__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush(); // closing=true が再描画で反映され、onanimationend が「消去」用に張り替わるのを待つ
    expect(app.querySelector('.ric-toast__item')!.className).toContain('ric-toast__item--out');

    (app.querySelector('.ric-toast__item') as unknown as { onanimationend: () => void }).onanimationend();
    await flush();
    expect(app.querySelector('.ric-toast__item')).toBeNull();
  });

  it('item/close に data-ricdom-role が付く (2.0.0-alpha.2、§14 方針の拡張)', async () => {
    const app = setupApp();
    let toast: ReturnType<typeof createToast>;
    const handle = createApp('#app', {}, () => {
      toast?.();
      return { tag: 'div' };
    });
    toast = place(handle, createToast());
    await flush();

    toast!.show('通知');
    await flush();

    expect(app.querySelector('.ric-toast__item')!.getAttribute('data-ricdom-role')).toBe('toast-item');
    expect(app.querySelector('.ric-toast__close')!.getAttribute('data-ricdom-role')).toBe('toast-close');
  });
});

// 名前の規則 (設計書 §70.2): 見た目の種類は、どの部品でも variant。
// 推測の試験 (未使用の課題) で、10 体が 10 体とも `variant` と書いた。以前の名前は `type`
describe('createToast: show の指定', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  const env = process.env.NODE_ENV;
  beforeEach(() => {
    process.env.NODE_ENV = 'development';
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    process.env.NODE_ENV = env;
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('知らない指定は、開発時に警告する (黙って捨てない)', async () => {
    setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('x', { kind: 'error' } as never);
    expect(warnSpy.mock.calls.flat().join(' ')).toMatch(/"kind".*variant, duration/);
    warnSpy.mockClear();
    handle.toast.show('y', { variant: 'error', duration: 0 });
    expect(warnSpy).not.toHaveBeenCalled();
    handle.unmount();
  });

  it('登録していない toast の show は、エラーを出す (黙って何も出ない、にはならない)', () => {
    createToast().show('x');
    expect(errorSpy).toHaveBeenCalled();
  });
});
