// createToast (設計書 §3.4 部品契約 + §5/付録 E a11y)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createToast } from '../../src/ui/toast.js';
import { captureConsole, type CapturedConsole } from '../_helpers/console.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createToast: 登録忘れの検知 (設計書 A)', () => {
  it('state に置いていない toast を直接呼ぶと console.error を出す', () => {
    const error = captureConsole('error');
    const toast = createToast();
    toast();
    expect(error.messages().length).toBe(1);
    expect(error.said('ricdom: a createToast() component is not registered with an app. Nothing is drawn.')).toBe(true);
    error.restore();
  });
});

describe('createToast: role/aria-live', () => {
  it('通常の toast は role="status" + aria-live="polite"', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const toast = place(handle, createToast());
    await flush();

    toast.show('保存しました');
    await flush();

    const item = app.querySelector('.ric-toast__item')!;
    expect(item.getAttribute('role')).toBe('status');
    expect(item.getAttribute('aria-live')).toBe('polite');
    expect(item.textContent).toContain('保存しました');
    expect(app.querySelector('.ric-toast__container')!.getAttribute('data-ricdom-role')).toBe('toast'); // portal ルートの安定セレクタ
  });

  it('variant: error の toast は role="alert" + aria-live="assertive"', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const toast = place(handle, createToast());
    await flush();

    toast.show('エラーです', { variant: 'error' });
    await flush();

    const item = app.querySelector('.ric-toast__item')!;
    expect(item.getAttribute('role')).toBe('alert');
    expect(item.getAttribute('aria-live')).toBe('assertive');
    expect(item.className).toContain('ric-toast__item--error');
  });

  it('フォーカスを奪わない (トリガー等に focus() を呼ばない)', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'button', id: 'btn', children: ['x'] }));
    const toast = place(handle, createToast());
    await flush();
    const btn = app.querySelector('#btn') as HTMLElement;
    btn.focus();
    expect(document.activeElement).toBe(btn);

    toast.show('通知');
    await flush();
    expect(document.activeElement).toBe(btn); // フォーカスは移動しない
  });

  it('duration: 0 は自動消去しない (バックストップの 200ms を跨いでも残る)', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const toast = place(handle, createToast());
    await flush();

    toast.show('残り続ける', { duration: 0 });
    await flush(250); // スケジューラのバックストップ (200ms) を跨いでも消えないことを確認する
    const item = app.querySelector('.ric-toast__item');
    expect(item).not.toBeNull();
    expect(item!.className).not.toContain('ric-toast__item--out');
  });

  it('✕ ボタンで手動クローズできる', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const toast = place(handle, createToast());
    await flush();

    toast.show('x', { duration: 0 });
    await flush();
    expect(app.querySelector('.ric-toast__item')).not.toBeNull();

    app.querySelector('.ric-toast__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    // 閉じた見た目 (--out) を付けた描画のあと、自分の動きが終わってから外れる (2.0.0-alpha.53、設計書 §85)。
    // jsdom には動き (getAnimations) が無いので、すぐ外れる。実ブラウザでの待ちは tests/browser/animationInterrupt.test.ts
    await flush();
    await flush();
    expect(app.querySelector('.ric-toast__item')).toBeNull();
  });

  it('item/close に data-ricdom-role が付く (2.0.0-alpha.2、§14 方針の拡張)', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const toast = place(handle, createToast());
    await flush();

    toast.show('通知');
    await flush();

    expect(app.querySelector('.ric-toast__item')!.getAttribute('data-ricdom-role')).toBe('toast-item');
    expect(app.querySelector('.ric-toast__close')!.getAttribute('data-ricdom-role')).toBe('toast-close');
  });
});

// 名前の規則 (設計書 §70.2): 見た目の種類は、どの部品でも variant。
// 推測の試験 (未使用の課題) で、10 体が 10 体とも `variant` と書いた。以前の名前は `type`
describe('createToast: show の指定', () => {
  let warn: CapturedConsole;
  let error: CapturedConsole;
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development'); // テストのあとに tests/_helpers/setupUnit.ts が元に戻す
    warn = captureConsole('warn');
    error = captureConsole('error');
  });
  afterEach(() => {
    warn.restore();
    error.restore();
  });

  it('知らない指定は、開発時に警告する (黙って捨てない)', async () => {
    setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('x', { kind: 'error' } as never);
    expect(warn.messages().join(' ')).toMatch(/"kind".*variant, duration/);
    warn.clear();
    handle.toast.show('y', { variant: 'error', duration: 0 });
    expect(warn.messages()).toEqual([]);
    expect(error.messages()).toEqual([]);
    handle.unmount();
  });

  it('登録していない toast の show は、エラーを出す (黙って何も出ない、にはならない)', () => {
    createToast().show('x');
    expect(error.messages().length).toBe(1);
    expect(error.said('is not registered with an app')).toBe(true);
  });
});

// clear (2.0.0-alpha.54、設計書 §86): 出ている toast を全部、✕ と同じ形で閉じる (閉じる動きのあと外れる)。
// 閉じる途中の物はそのまま。1 件だけを閉じる手段は持たない (見送り。§86 の再検討の条件)。
// jsdom には動き (getAnimations) が無いので、閉じた物は閉じた見た目の描画のすぐあとに外れる。
// 動きのあいだの様子とフォーカスは実ブラウザの tests/browser/uiToast.test.ts で見る。
describe('createToast: clear (2.0.0-alpha.54)', () => {
  const texts = (root: HTMLElement): string[] =>
    Array.from(root.querySelectorAll('.ric-toast__item')).map((el) => el.querySelector('.ric-toast__msg')!.textContent ?? '');
  const closing = (root: HTMLElement): string[] =>
    Array.from(root.querySelectorAll('.ric-toast__item--out')).map((el) => el.querySelector('.ric-toast__msg')!.textContent ?? '');

  it('出ていなければ何もしない (エラーも警告も出ない)', async () => {
    const root = setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    expect(handle.toast.clear()).toBeUndefined();
    await flush();
    expect(texts(root)).toEqual([]);
    handle.unmount();
  });

  it('1 件: 閉じた見た目 (--out・inert) になり、そのあと外れる', async () => {
    const root = setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('a', { duration: 0 });
    handle.renderNow();
    handle.toast.clear();
    handle.renderNow();
    expect(closing(root)).toEqual(['a']);
    expect(root.querySelector('.ric-toast__item')!.hasAttribute('inert')).toBe(true); // jsdom には inert のプロパティが無い
    await flush();
    await flush();
    expect(texts(root)).toEqual([]);
    handle.unmount();
  });

  it('3 件 (自動で消える物と duration: 0 の物を混ぜて): 全部閉じて外れる', async () => {
    const root = setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('a', { duration: 0 });
    handle.toast.show('b');
    handle.toast.show('c', { variant: 'error', duration: 0 });
    handle.renderNow();
    expect(texts(root)).toEqual(['a', 'b', 'c']);
    handle.toast.clear();
    handle.renderNow();
    expect(closing(root)).toEqual(['a', 'b', 'c']);
    await flush();
    await flush();
    expect(texts(root)).toEqual([]);
    handle.unmount();
  });

  it('clear のすぐあと (同じ処理の中) に show した物は残る。前の物だけ閉じる', async () => {
    const root = setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('old1', { duration: 0 });
    handle.toast.show('old2', { duration: 0 });
    handle.renderNow();
    handle.toast.clear();
    handle.toast.show('new', { duration: 0 });
    handle.renderNow();
    expect(closing(root)).toEqual(['old1', 'old2']);
    expect(texts(root)).toEqual(['old1', 'old2', 'new']);
    await flush();
    await flush();
    expect(texts(root)).toEqual(['new']);
    handle.unmount();
  });

  it('描く前に clear しても同じ (出したばかりの物も閉じる)', async () => {
    const root = setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('a', { duration: 0 });
    handle.toast.clear();
    handle.toast.show('b', { duration: 0 });
    await flush();
    await flush();
    expect(texts(root)).toEqual(['b']);
    handle.unmount();
  });

  it('閉じる途中の物はそのまま (✕ で閉じた物に clear しても、エラーも二重の片付けも無い)', async () => {
    const root = setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('a', { duration: 0 });
    handle.toast.show('b', { duration: 0 });
    handle.renderNow();
    root.querySelector('.ric-toast__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    handle.toast.clear();
    handle.toast.clear();
    handle.renderNow();
    expect(closing(root)).toEqual(['a', 'b']);
    await flush();
    await flush();
    expect(texts(root)).toEqual([]);
    handle.unmount();
  });

  it('clear した物の自動で消える時刻が来ても、何も起きない (エラーも出ない)', async () => {
    const root = setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    handle.toast.show('a', { duration: 40 });
    handle.renderNow();
    handle.toast.clear();
    await flush(80);
    handle.toast.show('b', { duration: 0 });
    await flush();
    expect(texts(root)).toEqual(['b']);
    handle.unmount();
  });

  it('登録していない toast の clear は、何もしない (閉じる物が無い。エラーは show が出す)', () => {
    const toast = createToast();
    expect(() => toast.clear()).not.toThrow();
  });

  it('clear はメソッド: 代入できない (ほかのメソッドと同じ)', () => {
    const error = captureConsole('error');
    setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    expect(typeof handle.toast.clear).toBe('function');
    (handle.toast as unknown as Record<string, unknown>).clear = () => {};
    expect(error.said('ricdom: clear of createToast is a method; it cannot be assigned.')).toBe(true);
    error.restore();
    handle.unmount();
  });

  it('引数を渡すと、開発時に警告する (1 件だけを閉じる手段は無い。全部閉じる)', () => {
    vi.stubEnv('NODE_ENV', 'development'); // テストのあとに tests/_helpers/setupUnit.ts が元に戻す
    const warn = captureConsole('warn');
    setupApp();
    const handle = createApp('#app', { toast: createToast() }, () => ({ tag: 'div' }));
    (handle.toast.clear as unknown as (a: unknown) => void)(3);
    expect(warn.messages()).toEqual(['ricdom: clear of createToast takes no arguments. It closes every message.']);
    warn.clear();
    handle.toast.clear();
    expect(warn.messages()).toEqual([]);
    warn.restore();
    handle.unmount();
  });
});
