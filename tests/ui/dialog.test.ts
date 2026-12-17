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
    dlg({ open: true });
    dlg({ open: true });
    dlg({ open: true });
    expect(error.messages().length).toBe(1);
  });
});

describe('createDialog: 部品が開閉を持つ', () => {
  it('render の外で dlg({ open: true }) と呼ぶと開き、role/aria 属性を持つ dialog が portal に現れる。ボタンは描かない', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => null);
    const dlg = place(handle, createDialog({ title: 'タイトル' }, '本文'));
    await flush();
    expect(app.querySelector('button')).toBeNull();
    expect(app.querySelector('[role="dialog"]')).toBeNull(); // まだ閉じている

    dlg({ open: true });
    await flush();

    const dialogEl = app.querySelector('[role="dialog"]')!;
    expect(dialogEl).not.toBeNull();
    expect(dialogEl.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialogEl.getAttribute('aria-labelledby')!;
    expect(document.getElementById(labelledBy)!.textContent).toBe('タイトル');
    const describedBy = dialogEl.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)!.textContent).toBe('本文');
    expect(dlg.open).toBe(true);
    expect(dialogEl.getAttribute('data-ricdom-role')).toBe('dialog'); // portal ルートの安定セレクタ
  });

  it('render の外で dlg({ open: false }) と呼ぶと閉じ、Esc ハンドラも解除される', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => null);
    const dlg = place(handle, createDialog({ title: 't' }));
    await flush();

    dlg({ open: true });
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();

    dlg({ open: false });
    await flush();
    // jsdom は onanimationend プロパティハンドラを dispatchEvent(new Event(...)) では
    // 起動しない (onclick 等と違い CSS Animations イベントの IDL 配線が無いため)。
    // 実ブラウザでは実アニメーション終了で自然に発火する (tests/browser/ で確認)。
    // ここではハンドラ関数を直接呼び出して「アニメーション終了後の後片付け」を検証する。
    (app.querySelector('.ric-dialog') as unknown as { onanimationend: (ev: Partial<AnimationEvent>) => void }).onanimationend({ animationName: 'ric-dlg-out' });
    await flush();
    expect(app.querySelector('[role="dialog"]')).toBeNull();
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
    expect(app.querySelector('[role="dialog"]')).toBeNull();

    (app.querySelector('#opener') as HTMLButtonElement).click();
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    expect(handle.dlg.open).toBe(true);
    expect(calls).toEqual([[true, { reason: 'api' }]]);
  });

  // trigger を渡したとき (知らない名前として知らせ、何も描かない) は tests/ui/partsNoPlace.test.ts が dialog・menu・popover をまとめて見る
});

describe('createDialog: サブパーツの data-ricdom-role (2.0.0-alpha.2、§14 方針の拡張)', () => {
  it('overlay/header/body/footer/close にそれぞれの role が付く', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => null);
    const dlg = place(handle, createDialog({ title: 't', actions: [{ tag: 'button', children: ['OK'] }] }, '本文'));
    await flush();
    dlg({ open: true });
    await flush();

    expect(app.querySelector('.ric-dialog__overlay')!.getAttribute('data-ricdom-role')).toBe('dialog-overlay');
    expect(app.querySelector('.ric-dialog__header')!.getAttribute('data-ricdom-role')).toBe('dialog-header');
    expect(app.querySelector('.ric-dialog__body')!.getAttribute('data-ricdom-role')).toBe('dialog-body');
    expect(app.querySelector('.ric-dialog__footer')!.getAttribute('data-ricdom-role')).toBe('dialog-footer');
    expect(app.querySelector('.ric-dialog__close')!.getAttribute('data-ricdom-role')).toBe('dialog-close');
  });
});

// 2.0.0-alpha.48 から、dialog は render で呼ばなくてよい部品 (アプリが状態を持つなら、作るときに open: (s) => s.show と
// 関数で渡す。tests/ui/partsNoPlace.test.ts と partsUnified.test.ts)。render で呼んで指定を渡す書き方も動きは変わらず、
// 開発用のビルドが「呼ばなくてよい」と 1 回知らせる。ここは、その書き方でしか起きない動き (描くたびに渡した値が勝つ) を見る
describe('createDialog: 描くたびに open を渡す (アプリが状態を持つ)', () => {
  it('open で開閉し、onOpenChange に次の値と reason が渡る', async () => {
    const warn = captureConsole('warn');
    const app = setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const state = { show: true };
    const handle = createApp('#app', state, (s) =>
      dlg
        ? dlg({
            open: s.show,
            onOpenChange: (next, { reason }) => {
              calls.push([next, reason]);
              s.show = next;
            },
            title: 't',
          })
        : null,
    );
    dlg = place(handle, createDialog());
    await flush();

    const dialogEl = app.querySelector('[role="dialog"]');
    expect(dialogEl).not.toBeNull();

    app.querySelector('.ric-dialog__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush();
    expect(calls).toEqual([[false, 'close-button']]);
    expect(warn.messages().length).toBe(1);
    expect(noPlaceWarnings(warn.messages())).toBe(1);
    warn.restore();
  });

  it('render の外で open を変えても、onOpenChange が来るだけで、次の描画で渡している値に戻る', async () => {
    const warn = captureConsole('warn');
    const app = setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', { show: false }, (s) => (dlg ? dlg({ title: 't', open: s.show, onOpenChange: (next, d) => calls.push([next, d.reason]) }) : null));
    dlg = place(handle, createDialog());
    await flush();
    dlg!({ open: false }); // 値が変わらないので何も起きない
    expect(calls).toEqual([]);
    dlg!({ open: true });
    await flush();
    expect(calls).toEqual([[true, 'api']]);
    expect(dlg!.open).toBe(false); // アプリが変えなければ開かない
    expect(app.querySelector('[role="dialog"]')).toBeNull();
    handle.show = true;
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    dlg!({ open: false });
    expect(calls[1]).toEqual([false, 'api']);
    await flush();
    expect(dlg!.open).toBe(true); // アプリが変えなければ閉じない
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    expect(app.querySelector('.ric-dialog--out')).toBeNull(); // 閉じ始めてもいない
    expect(warn.messages().length).toBe(1);
    expect(noPlaceWarnings(warn.messages())).toBe(1);
    warn.restore();
  });
});

describe('createDialog: 背景の inert (2.0.0-alpha.43)', () => {
  const page = { tag: 'main', id: 'page', children: ['x'] };
  const inert = (): boolean => (document.querySelector('#page') as HTMLElement).inert;
  const finish = (app: HTMLElement): void => (app.querySelector('.ric-dialog') as unknown as { onanimationend: (ev: Partial<AnimationEvent>) => void }).onanimationend({ animationName: 'ric-dlg-out' });

  it('最初の描画から開いていても (作るときに open: true)、背景は inert になる', async () => {
    setupApp();
    createApp('#app', { dlg: createDialog({ title: 't', open: true }) }, () => page);
    await flush(50);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(inert()).toBe(true);
  });

  it('最初の描画から開いていても (描くときに open: true)、背景は inert になる', async () => {
    // render で呼んで open を渡す書き方 (動きは同じで、開発用のビルドが「呼ばなくてよい」と 1 回知らせる)
    const warn = captureConsole('warn');
    setupApp();
    createApp('#app', { dlg: createDialog({ title: 't' }) }, (s) => [page, s.dlg({ open: true })]);
    await flush(50);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(inert()).toBe(true);
    expect(warn.messages().length).toBe(1);
    expect(noPlaceWarnings(warn.messages())).toBe(1);
    warn.restore();
  });

  it('閉じている途中で開き直して閉じても、背景の inert が残らない', async () => {
    const app = setupApp();
    const dlg = createDialog({ title: 't' });
    createApp('#app', { dlg }, () => page);
    (dlg({ open: true }));
    await flush(50);
    expect(inert()).toBe(true);
    (dlg({ open: false }));
    await flush();
    (dlg({ open: true })); // アニメーションの途中
    await flush(50);
    expect(dlg.open).toBe(true);
    expect(inert()).toBe(true);
    (dlg({ open: false }));
    await flush();
    finish(app);
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(inert()).toBe(false);
  });
});
