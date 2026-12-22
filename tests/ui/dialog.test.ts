// createDialog (設計書 §3.4 部品契約 + §5/付録 E a11y)。
// 実フォーカス移動 (Tab 循環・Esc 復帰) は jsdom のレイアウト非対応のため
// tests/browser/uiDialog.test.ts (実ブラウザ) で検証する。ここでは:
//   - state に置いていない部品の呼び出しの NOOP (console.error)
//   - 開閉を部品が持つ場合・アプリが持つ場合・ARIA 属性・onOpenChange(next, reason)
//   - dispose() でイベント解除

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { uiButton } from '../../src/ui/button.js';
import { createDialog } from '../../src/ui/dialog.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

// 「画面に場所の無い部品を render で呼んだ」という開発用の警告 (設計書 §77) の数
const noPlaceWarnings = (messages: string[]): number => messages.filter((m) => m.startsWith('ricdom: render calls a createDialog() component that has no place on the page.')).length;

describe('createDialog: 登録忘れの検知 (設計書 A)', () => {
  it('state に置いていない dialog を直接呼ぶと console.error を出し null を返す', () => {
    const error = captureConsole('error');
    const dlg = createDialog();
    const result = dlg({ open: true, title: 'x' });
    expect(result).toBeNull();
    expect(error.messages().length).toBe(1);
    expect(error.said('ricdom: a createDialog() component is not registered with an app. Nothing is drawn.')).toBe(true);
  });

  it('console.error はインスタンスごとに 1 回だけ (spam しない)', () => {
    const error = captureConsole('error');
    const dlg = createDialog();
    dlg.open = true;
    dlg.open = true;
    dlg.open = true;
    expect(error.messages().length).toBe(1);
  });
});

describe('createDialog: 部品が開閉を持つ', () => {
  it('render の外で dlg.open = true と書くと開き、role/aria 属性を持つ dialog が portal に現れる。ボタンは描かない', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => null);
    const dlg = place(handle, createDialog({ title: 'タイトル' }, '本文'));
    await flush();
    // アプリの木 (portal の外) にボタンは無い。閉じた dialog は portal に inert で描かれている (2.0.0-alpha.53、設計書 §85)
    expect(Array.from(app.querySelectorAll('button')).filter((b) => !b.closest('[data-ricdom-role="portal"]'))).toEqual([]);
    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull(); // まだ閉じている
    expect(app.querySelector('[role="dialog"]')).not.toBeNull(); // 閉じていても文書にある

    dlg.open = true;
    await flush();

    const dialogEl = app.querySelector('[role="dialog"]:not([inert])')!;
    expect(dialogEl).not.toBeNull();
    expect(dialogEl.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialogEl.getAttribute('aria-labelledby')!;
    expect(document.getElementById(labelledBy)!.textContent).toBe('タイトル');
    const describedBy = dialogEl.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)!.textContent).toBe('本文');
    expect(dlg.open).toBe(true);
    expect(dialogEl.classList.contains('ric-dialog')).toBe(true);
  });

  it('render の外で dlg.open = false と書くと閉じ、Esc ハンドラも解除される', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => null);
    const dlg = place(handle, createDialog({ title: 't' }));
    await flush();

    dlg.open = true;
    await flush();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();

    dlg.open = false;
    await flush();
    // 閉じる動きの終わりは待たない (2.0.0-alpha.53、設計書 §85): 閉じた描画で inert になり、Esc も聞かなくなる
    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull();
    expect(dlg.open).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dlg.open).toBe(false);
  });

  it('作るときに渡した title と子が、そのまま描かれる', async () => {
    const app = setupApp();
    const handle = createApp('#app', { dlg: createDialog({ title: '作るときの題', open: true }, '作るときの本文') }, () => null);
    await flush();
    expect(app.querySelector('.ric-dialog__header')!.textContent).toContain('作るときの題');
    expect(app.querySelector('.ric-dialog__body')!.textContent).toBe('作るときの本文');
    expect(handle.dlg.title).toBe('作るときの題');
  });
});

describe('createDialog: 開くボタンはアプリが書く (2.0.0-alpha.48 で trigger を廃止、設計書 §77)', () => {
  it('render で呼んでも、その場には何も描かない (画面に場所の無い部品)', async () => {
    const warn = captureConsole('warn');
    const app = setupApp();
    createApp('#app', { dlg: createDialog({ title: 't' }, '本文') }, (s) => ({ tag: 'div', id: 'here', children: [s.dlg()] }));
    await flush();
    expect(app.querySelector('#here')!.childNodes.length).toBe(0);
    expect(noPlaceWarnings(warn.messages())).toBe(1); // 呼ばなくてよい、と知らせる (詳しくは partsNoPlace.test.ts)
    warn.restore();
  });

  it('アプリのボタンで s.dlg.open = true と書くと開く。アプリのコードが開いたので onOpenChange(true, { reason: "api" })', async () => {
    const app = setupApp();
    const calls: unknown[][] = [];
    const handle = createApp('#app', { dlg: createDialog({ title: 't', onOpenChange: (...a: unknown[]) => calls.push(a) }, '本文') }, (s) =>
      uiButton({ id: 'opener', onclick: () => { s.dlg.open = true; } }, '開く'),
    );
    await flush();
    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull();

    (app.querySelector('#opener') as HTMLButtonElement).click();
    await flush();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();
    expect(handle.dlg.open).toBe(true);
    expect(calls).toEqual([[true, { reason: 'api' }]]);
  });

  // trigger を渡したとき (知らない名前として知らせ、何も描かない) は tests/ui/partsNoPlace.test.ts が dialog・menu・popover をまとめて見る
});

describe('createDialog: 開いたときのフォーカスは、部品のフッターと ✕ を探す', () => {
  // 部品が自分の要素をクラスで探すと、同じクラスを付けたアプリの要素を先に拾う (2.0.0-alpha.57)
  it.each([
    ['actions があれば、その中のボタン', [{ tag: 'button', id: 'ok', children: ['OK'] }], 'ok'],
    ['無ければ、見出しの ✕', [], ''],
  ])('アプリが見出しと本文の要素に同じクラスを付けていても、%s', async (_n, actions, id) => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => null);
    const title = { tag: 'span', children: [{ tag: 'i', class: 'ric-dialog__close', children: ['T'] }] };
    const dlg = place(handle, createDialog({ title, actions } as never, { tag: 'div', class: 'ric-dialog__footer', children: ['本文の中の、アプリの枠'] }));
    await flush();
    dlg.open = true;
    await flush();
    expect(document.activeElement).toBe(id ? app.querySelector(`#${id}`) : app.querySelector('[aria-label="Close"]'));
  });
});

describe('createDialog: 中の要素のクラス', () => {
  it('overlay/header/body/footer/close にそれぞれのクラスが付く', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => null);
    const dlg = place(handle, createDialog({ title: 't', actions: [{ tag: 'button', children: ['OK'] }] }, '本文'));
    await flush();
    dlg.open = true;
    await flush();

    expect(app.querySelector('.ric-dialog__overlay')).not.toBeNull();
    expect(app.querySelector('.ric-dialog__header')).not.toBeNull();
    expect(app.querySelector('.ric-dialog__body')).not.toBeNull();
    expect(app.querySelector('.ric-dialog__footer')).not.toBeNull();
    expect(app.querySelector('.ric-dialog__close')).not.toBeNull();
  });
});

// dialog は render で呼ばない部品なので、アプリが状態を持つなら、作るときに open: (s) => s.show と関数で渡す
// (tests/ui/partsNoPlace.test.ts。render で呼んで渡すとエラー: callOutsideRender.test.ts)
describe('createDialog: アプリが値を持つ (open を関数で渡す)', () => {
  it('open で開閉し、onOpenChange に次の値と reason が渡る', async () => {
    const app = setupApp();
    const calls: [boolean, string][] = [];
    const dlg = createDialog({
      title: 't',
      open: (s: { show: boolean }) => s.show,
      onOpenChange: (next, { reason }) => {
        calls.push([next, reason]);
        handle.show = next;
      },
    });
    const handle = createApp('#app', { show: true, dlg }, () => null);
    await flush();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();

    app.querySelector('.ric-dialog__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush();
    expect(calls).toEqual([[false, 'close-button']]);
    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull();
  });

  it('アプリが変えなければ、利用者が閉じても開いたまま。onOpenChange だけが来る', async () => {
    const app = setupApp();
    const calls: [boolean, string][] = [];
    const dlg = createDialog({ title: 't', open: (s: { show: boolean }) => s.show, onOpenChange: (next, d) => calls.push([next, d.reason]) });
    createApp('#app', { show: true, dlg }, () => null);
    await flush();
    app.querySelector('.ric-dialog__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush();
    expect(calls).toEqual([[false, 'close-button']]);
    expect(dlg.open).toBe(true);
    expect(app.querySelector('.ric-dialog--open:not([inert])')).not.toBeNull();
  });
});

describe('createDialog: 背景の inert (2.0.0-alpha.43)', () => {
  const page = { tag: 'main', id: 'page', children: ['x'] };
  const inert = (): boolean => (document.querySelector('#page') as HTMLElement).inert;

  it('最初の描画から開いていても (作るときに open: true)、背景は inert になる', async () => {
    setupApp();
    createApp('#app', { dlg: createDialog({ title: 't', open: true }) }, () => page);
    await flush(50);
    expect(document.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();
    expect(inert()).toBe(true);
  });

  it('最初の描画から開いていても (open を関数で渡す)、背景は inert になる', async () => {
    setupApp();
    createApp('#app', { show: true, dlg: createDialog({ title: 't', open: (s: { show: boolean }) => s.show }) }, () => page);
    await flush(50);
    expect(document.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();
    expect(inert()).toBe(true);
  });

  it('閉じてすぐ開き直して閉じても、背景の inert が残らない', async () => {
    setupApp();
    const dlg = createDialog({ title: 't' });
    createApp('#app', { dlg }, () => page);
    dlg.open = true;
    await flush(50);
    expect(inert()).toBe(true);
    dlg.open = false;
    await flush();
    dlg.open = true; // 閉じる動きの途中
    await flush(50);
    expect(dlg.open).toBe(true);
    expect(inert()).toBe(true);
    dlg.open = false;
    await flush();
    expect(document.querySelector('[role="dialog"]:not([inert])')).toBeNull();
    expect(inert()).toBe(false);
  });
});
