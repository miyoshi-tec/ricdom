// 実ブラウザ回帰テスト: createDialog の focus trap (設計書 F、付録 E)。
// jsdom はレイアウト・visibility を持たず offsetParent/フォーカス許可判定が
// 実ブラウザと異なるため、Tab 循環・Esc 復帰の「実フォーカス移動」はここで確認する。
// dialog は画面に場所が無いので render では呼ばない (2.0.0-alpha.48、設計書 §77)。指定と本文は作るときに渡し、
// 開くボタンはアプリが書く (uiButton({ onclick: () => { s.dlg.open = true; } }, '開く'))。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { uiButton } from '../../src/ui/button.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import type { RicNode } from '../../src/types.js';
import { dialogClosed, dialogOpened, flush, place, setupApp } from '../_helpers/dom.js';

// CSS を読み込んでおく (開閉の動きは CSS の transition。2.0.0-alpha.53 からフォーカスの移動と閉じる処理は
// 開閉の描画で済み、動きの終わりを待たない。設計書 §85)。
injectStyles(document);

// dialog を state の 1 段目に置き、アプリが書く開くボタン (#open) を描く。before は、ボタンの前に描くもの
const mountDialog = (dlg: ReturnType<typeof createDialog>, before: RicNode[] = []) => {
  const app = setupApp();
  const handle = createApp('#app', { dlg }, (s) => [
    ...before,
    uiButton({ id: 'open', onclick: () => { s.dlg.open = true; } }, '開く'),
  ]);
  return { app, handle, dlg: handle.dlg, opener: app.querySelector('#open') as HTMLElement };
};

describe('実ブラウザ: createDialog の focus trap', () => {
  it('開くと本文内の最初の focusable 要素にフォーカスが移る (App-E #4、2.0.0-alpha.9: ✕ より本文を優先)', async () => {
    const { app, opener } = mountDialog(createDialog({ title: 't' }, uiButton('最初'), uiButton('次')));
    await flush();

    await userEvent.click(opener);
    // 開ききるまで待つ (dialogOpened)
    await dialogOpened();

    // DOM 順で最初の focusable 要素はヘッダーの ✕ (close) ボタンだが、新順序 (本文 →
    // フッター → ✕ → root) では本文内の最初の要素 (ここでは「最初」ボタン) が勝つ。
    const bodyFirst = app.querySelector('.ric-dialog__body button')!;
    expect(bodyFirst.textContent).toBe('最初');
    expect(document.activeElement).toBe(bodyFirst);
  });

  it('Tab / Shift+Tab がダイアログ内でループする (focus trap)', async () => {
    const { app, opener } = mountDialog(createDialog({ title: 't' }, uiButton('A'), uiButton('B')));
    await flush();

    await userEvent.click(opener);
    await dialogOpened();

    const closeBtn = app.querySelector('.ric-dialog__close') as HTMLElement;
    const [itemA, itemB] = Array.from(app.querySelectorAll('.ric-dialog__body button')) as HTMLElement[];

    // Tab トラップの循環順序 (DOM 順) 自体は変わらず [close, A, B]。変わるのは
    // 「開いた直後にどこへ置くか」だけ (App-E #4、2.0.0-alpha.9) — 新順序では本文内の
    // 最初の要素 (A) が初期フォーカスを受ける。
    expect(document.activeElement).toBe(itemA);
    await userEvent.tab();
    expect(document.activeElement).toBe(itemB);
    await userEvent.tab(); // 最後 (B) から Tab すると先頭 (close) へループ
    expect(document.activeElement).toBe(closeBtn);
    await userEvent.tab();
    expect(document.activeElement).toBe(itemA);
    await userEvent.tab({ shift: true }); // Shift+Tab で A から close へ (DOM 順で 1 つ前)
    expect(document.activeElement).toBe(closeBtn);
    await userEvent.tab({ shift: true }); // 先頭 (close) から Shift+Tab で末尾 (B) へループ
    expect(document.activeElement).toBe(itemB);
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(itemA);
  });

  it('Esc で閉じ、起動元 (アプリの開くボタン) へフォーカスが復帰する', async () => {
    const { app, opener } = mountDialog(createDialog({ title: 't' }, uiButton('x')));
    await flush();

    // キーボードで開く (開くボタンにフォーカスがあり、Enter で押す)。クリックでボタンにフォーカスが移るかはブラウザで
    // 違う (Safari は移さない) ので、「開くボタンへ戻る」を確かめる状況は、どのブラウザでも同じこの形で作る。
    // クリックでフォーカスが移らなかったときは、下の「開く前にどこにもフォーカスが無ければ…」
    opener.focus();
    await userEvent.keyboard('{Enter}');
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();

    await userEvent.keyboard('{Escape}');
    await dialogClosed(); // exit アニメーション終了を待つ

    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('returnFocus: false で開くと、閉じてもフォーカスが復帰しない (パイロット移行の報告 #4)', async () => {
    const { app, dlg } = mountDialog(createDialog({ title: 't' }, '本文'), [{ tag: 'input', id: 'unrelated' }]);
    await flush();

    // フォーカス不可能なラベル (span) 相当の要素から開くケースの再現: 開く直前に
    // 「たまたまフォーカスされていた無関係な要素」(数値入力等) がある状態で開く。
    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    unrelated.focus();
    expect(document.activeElement).toBe(unrelated);

    Object.assign(dlg, { open: true, returnFocus: false });
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();
    expect(document.activeElement).not.toBe(unrelated); // 開いた時点でダイアログ内へ移動済み

    dlg.open = false;
    await dialogClosed();
    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull();
    // 復帰しない = 無関係な要素 (unrelated) へは絶対に戻らない。ダイアログの DOM が
    // 消えたことで activeElement は自然に <body> になる (明示的に .focus() されていない)。
    expect(document.activeElement).not.toBe(unrelated);
    expect(document.activeElement).toBe(document.body);
  });

  it('returnFocus: Element を指定すると、その要素へ復帰する', async () => {
    const { app, dlg } = mountDialog(createDialog({ title: 't' }, '本文'), [
      { tag: 'input', id: 'unrelated' },
      { tag: 'button', id: 'explicit-target', children: ['target'] },
    ]);
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const target = app.querySelector('#explicit-target') as HTMLElement;
    unrelated.focus();

    Object.assign(dlg, { open: true, returnFocus: target });
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();

    dlg.open = false;
    await dialogClosed();
    expect(document.activeElement).toBe(target);
  });

  it('returnFocus に渡した要素は、次に閉じるときに 1 回使って忘れる', async () => {
    const { app, dlg } = mountDialog(createDialog({ title: 't' }, '本文'), [
      { tag: 'input', id: 'unrelated' },
      { tag: 'button', id: 'explicit-target', children: ['target'] },
    ]);
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const target = app.querySelector('#explicit-target') as HTMLElement;
    unrelated.focus();

    Object.assign(dlg, { open: true, returnFocus: target });
    await dialogOpened();
    expect(dlg.returnFocus).toBe(target); // 開いている間は持っている
    dlg.open = false;
    await dialogClosed();
    expect(document.activeElement).toBe(target);
    expect(dlg.returnFocus).toBeUndefined(); // 使ったら忘れる
    expect('returnFocus' in dlg).toBe(false);

    // 次は returnFocus を渡さずに開く: 前の要素ではなく、開く直前にフォーカスのあった要素へ戻る
    unrelated.focus();
    dlg.open = true;
    await dialogOpened();
    dlg.open = false;
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
  });

  it('returnFocus: false は、閉じたあとも残る (次に開いたときも復帰しない)', async () => {
    const { app, dlg } = mountDialog(createDialog({ title: 't', returnFocus: false }, '本文'), [{ tag: 'input', id: 'unrelated' }]);
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    for (let i = 0; i < 2; i++) {
      unrelated.focus();
      dlg.open = true;
      await dialogOpened();
      dlg.open = false;
      await dialogClosed();
      expect(dlg.returnFocus).toBe(false);
      expect(document.activeElement).toBe(document.body);
    }
  });

  it('returnFocus に渡した要素が文書から外れていたら無視して、開く直前にフォーカスのあった要素へ戻る', async () => {
    const app = setupApp();
    const handle = createApp('#app', { row: true, dlg: createDialog({ title: 't' }, '本文') }, (s) => [
      { tag: 'input', id: 'unrelated' },
      s.row ? { tag: 'button', id: 'row-button', children: ['行のボタン'] } : null,
    ]);
    const dlg = handle.dlg;
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const gone = app.querySelector('#row-button') as HTMLElement;
    handle.row = false; // 行が消える (ボタンは文書から外れる)
    handle.renderNow();
    expect(gone.isConnected).toBe(false);

    unrelated.focus();
    Object.assign(dlg, { open: true, returnFocus: gone });
    await dialogOpened();
    dlg.open = false;
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
    expect(dlg.returnFocus).toBeUndefined(); // 無視した要素も、閉じたら忘れる
  });

  it('returnFocus に渡した要素が、開いている間に文書から外れたら、開く直前にフォーカスのあった要素へ戻る', async () => {
    const app = setupApp();
    const handle = createApp('#app', { row: true, dlg: createDialog({ title: 't' }, '本文') }, (s) => [
      { tag: 'input', id: 'unrelated' },
      s.row ? { tag: 'button', id: 'row-button', children: ['行のボタン'] } : null,
    ]);
    const dlg = handle.dlg;
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const row = app.querySelector('#row-button') as HTMLElement;
    unrelated.focus();
    Object.assign(dlg, { open: true, returnFocus: row });
    await dialogOpened();
    handle.row = false; // 開いている間に、行が消える
    handle.renderNow();
    expect(row.isConnected).toBe(false);
    dlg.open = false;
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
    expect(dlg.returnFocus).toBeUndefined();
  });

  it('開いたあとで渡した returnFocus も、閉じるときに使う', async () => {
    const { app, dlg } = mountDialog(createDialog({ title: 't' }, '本文'), [{ tag: 'input', id: 'unrelated' }, { tag: 'button', id: 'target', children: ['戻り先'] }]);
    await flush();

    (app.querySelector('#unrelated') as HTMLInputElement).focus();
    dlg.open = true;
    await dialogOpened();
    Object.assign(dlg, { open: false, returnFocus: app.querySelector('#target')! });
    await dialogClosed();
    expect(document.activeElement).toBe(app.querySelector('#target'));
  });

  // 2.0.0-alpha.47 までは trigger を渡すと部品が開くボタンを描いた。alpha.48 で廃止し、開くボタンはアプリが書く
  // (設計書 §77)。閉じたときのフォーカスは、開く直前にフォーカスのあった要素 = 押したボタンへ戻る。
  // 開いたことは onOpenChange に 'api' で届く (アプリのコードが s.dlg.open = true で開いたので)
  it('アプリのボタンで s.dlg.open = true にして開き、閉じるとフォーカスがそのボタンへ戻る', async () => {
    const reasons: string[] = [];
    const app = setupApp();
    const handle = createApp(
      '#app',
      { dlg: createDialog({ title: 't', onOpenChange: (next, { reason }) => { reasons.push(`${next}:${reason}`); } }, uiButton('中のボタン')) },
      (s) => uiButton({ id: 'opener', 'aria-haspopup': 'dialog', 'aria-expanded': String(s.dlg.open), onclick: () => { s.dlg.open = true; } }, '開く'),
    );

    // 部品は画面に何も描かない。ボタンはアプリが描いたものだけ (閉じた dialog は portal に置かれ、画面の場所は取らない。設計書 §85)
    expect(app.querySelectorAll('button:not([data-ricdom-role="portal"] *)').length).toBe(1);
    const opener = app.querySelector('#opener') as HTMLButtonElement;
    expect(opener.getAttribute('aria-expanded')).toBe('false');

    // キーボードで開く (上の「Esc で閉じ、起動元…」と同じ理由。クリックでフォーカスが移るかはブラウザで違う)
    opener.focus();
    await userEvent.keyboard('{Enter}');
    const dialogEl = await dialogOpened();
    expect(dialogEl.textContent).toContain('中のボタン');
    expect(handle.dlg.open).toBe(true);
    expect(opener.getAttribute('aria-expanded')).toBe('true');

    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(handle.dlg.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
    expect(reasons).toEqual(['true:api', 'false:escape']);
  });

  // 上の 2 つ (開くボタンにフォーカスがあった) と対になる。Safari では、ボタンをクリックしてもフォーカスは
  // ボタンに移らない (<body> のまま)。そのとき WebKit のネイティブの <dialog> と popover も、閉じたフォーカスを
  // <body> に戻す (WebKit 26 で確かめた)。createDialog も同じで、閉じた dialog の中にフォーカスは残らない。
  // 開くボタンへ戻したいアプリは returnFocus で渡す。どのブラウザでも同じ状況を作るため、フォーカスを移さない
  // click() で押す
  it('開く前にどこにもフォーカスが無ければ (Safari でボタンをクリックしたとき)、閉じたフォーカスは <body> にあり、returnFocus で渡せば開くボタンへ戻る', async () => {
    const app = setupApp();
    const handle = createApp('#app', { dlg: createDialog({ title: 't' }, uiButton('中のボタン')), withReturn: false }, (s) =>
      uiButton({ id: 'opener', onclick: (ev: MouseEvent) => { if (s.withReturn) s.dlg.returnFocus = ev.currentTarget as Element; s.dlg.open = true; } }, '開く'),
    );
    const opener = app.querySelector('#opener') as HTMLButtonElement;
    await flush();
    (document.activeElement as HTMLElement | null)?.blur();

    opener.click(); // フォーカスを移さないクリック
    const first = await dialogOpened();
    expect(first.contains(document.activeElement), '開くと本文へフォーカスが入る').toBe(true);
    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(document.activeElement, '戻り先が無いので <body>').toBe(document.body);

    handle.withReturn = true;
    handle.renderNow();
    opener.click();
    await dialogOpened();
    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(document.activeElement, 'returnFocus に渡した開くボタンへ戻る').toBe(opener);
  });

  it('controlled mode: returnFocus: false を props に渡すと復帰しない', async () => {
    const app = setupApp();
    const state = createApp('#app', { show: false }, () => [{ tag: 'input', id: 'unrelated' }]);
    // アプリが値を持つ: open は関数で渡し、描くたびに今の state で決まる (render では呼ばない)
    place(state, createDialog({ title: 't', open: (s: { show: boolean }) => s.show, returnFocus: false, onOpenChange: (next) => { state.show = next; } }, '本文'));
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    unrelated.focus();

    state.show = true;
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();

    state.show = false;
    await dialogClosed();
    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull();
    expect(document.activeElement).not.toBe(unrelated);
  });

  it('既定 (returnFocus 省略) は従来どおり開く直前の activeElement へ復帰する', async () => {
    const { app, dlg } = mountDialog(createDialog({ title: 't' }, '本文'), [{ tag: 'input', id: 'unrelated' }]);
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    unrelated.focus();

    dlg.open = true;
    await dialogOpened();
    dlg.open = false;
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
  });

  it('[autofocus] を持つ要素があれば、DOM 順で先に来る close ボタンより優先してフォーカスする (#12、描画が一巡したあとで確認)', async () => {
    const { app, opener } = mountDialog(
      createDialog(
        { title: 't' },
        // DOM 順は [close (header), 先頭, autofocus 対象, 末尾] — autofocus 属性が
        // 無ければ close が最初の focusable として勝つはずの配置。
        uiButton('先頭'),
        { tag: 'textarea', autofocus: true },
        uiButton('末尾'),
      ),
    );
    await flush();

    await userEvent.click(opener);
    await dialogOpened();
    await flush(); // 描画が一巡したあとも、フォーカスは autofocus の要素のまま (あとから動かす処理は無い)

    const textarea = app.querySelector('textarea') as HTMLElement;
    expect(textarea.hasAttribute('autofocus')).toBe(true);
    expect(document.activeElement).toBe(textarea);
  });

  it('背景 (開くボタン側) が inert になる', async () => {
    const { app, opener } = mountDialog(createDialog({ title: 't' }, '本文'), [{ tag: 'button', id: 'outside', children: ['0'] }]);
    await flush();

    const outside = app.querySelector('#outside') as HTMLElement;
    expect(outside.inert).toBe(false);

    await userEvent.click(opener);
    await dialogOpened();
    expect(outside.inert).toBe(true);

    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(outside.inert).toBe(false);
  });
});
