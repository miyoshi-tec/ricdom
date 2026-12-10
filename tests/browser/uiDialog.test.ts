// 実ブラウザ回帰テスト: createDialog の focus trap (設計書 F、付録 E)。
// jsdom はレイアウト・visibility を持たず offsetParent/フォーカス許可判定が
// 実ブラウザと異なるため、Tab 循環・Esc 復帰の「実フォーカス移動」はここで確認する。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { uiButton } from '../../src/ui/button.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogClosed, dialogOpened, flush, pastDialogBackstop, place, setupApp } from '../_helpers/dom.js';

// CSS を読み込んでおく (実 CSS アニメーションの animationend で焦点移動・
// クローズ処理が完了する。ANIMATION_FALLBACK_MS の backstop 経由ではなく
// 本来の経路を検証するため)。
injectStyles(document);

describe('実ブラウザ: createDialog の focus trap', () => {
  it('開くと本文内の最初の focusable 要素にフォーカスが移る (App-E #4、2.0.0-alpha.9: ✕ より本文を優先)', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () =>
      dlg
        ? [{ tag: 'button', onclick: () => (dlg!({ open: true })), children: ['開く'] }, dlg(
          { title: 't' },
          uiButton('最初'),
          uiButton('次'),
        )]
        : null,
    );
    dlg = place(handle, createDialog());
    await flush();

    await userEvent.click(app.querySelector('button')!);
    // エントランスアニメーション終了 (onanimationend) を待つ
    await dialogOpened();

    // DOM 順で最初の focusable 要素はヘッダーの ✕ (close) ボタンだが、新順序 (本文 →
    // フッター → ✕ → root) では本文内の最初の要素 (ここでは「最初」ボタン) が勝つ。
    const bodyFirst = app.querySelector('.ric-dialog__body button')!;
    expect(bodyFirst.textContent).toBe('最初');
    expect(document.activeElement).toBe(bodyFirst);
  });

  it('Tab / Shift+Tab がダイアログ内でループする (focus trap)', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () =>
      dlg
        ? [{ tag: 'button', onclick: () => (dlg!({ open: true })), children: ['開く'] }, dlg(
          { title: 't' },
          uiButton('A'),
          uiButton('B'),
        )]
        : null,
    );
    dlg = place(handle, createDialog());
    await flush();

    await userEvent.click(app.querySelector('button')!);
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

  it('Esc で閉じ、起動元 (trigger ボタン) へフォーカスが復帰する', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? [{ tag: 'button', onclick: () => (dlg!({ open: true })), children: ['開く'] }, dlg({ title: 't' }, uiButton('x'))] : null));
    dlg = place(handle, createDialog());
    await flush();

    const trigger = app.querySelector('button')!;
    await userEvent.click(trigger);
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();

    await userEvent.keyboard('{Escape}');
    await dialogClosed(); // exit アニメーション終了を待つ

    expect(app.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('returnFocus: false で開くと、閉じてもフォーカスが復帰しない (パイロット移行の報告 #4)', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => [
      { tag: 'input', id: 'unrelated' },
      dlg ? dlg({ title: 't' }, '本文') : null,
    ]);
    dlg = place(handle, createDialog());
    await flush();

    // フォーカス不可能なラベル (span) 相当のトリガーから開くケースの再現: 開く直前に
    // 「たまたまフォーカスされていた無関係な要素」(数値入力等) がある状態で (dlg({ open: true })) する。
    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    unrelated.focus();
    expect(document.activeElement).toBe(unrelated);

    dlg({ open: true, returnFocus: false });
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.activeElement).not.toBe(unrelated); // 開いた時点でダイアログ内へ移動済み

    (dlg({ open: false }));
    await dialogClosed();
    expect(app.querySelector('[role="dialog"]')).toBeNull();
    // 復帰しない = 無関係な要素 (unrelated) へは絶対に戻らない。ダイアログの DOM が
    // 消えたことで activeElement は自然に <body> になる (明示的に .focus() されていない)。
    expect(document.activeElement).not.toBe(unrelated);
    expect(document.activeElement).toBe(document.body);
  });

  it('returnFocus: Element を指定すると、その要素へ復帰する', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => [
      { tag: 'input', id: 'unrelated' },
      { tag: 'button', id: 'explicit-target', children: ['target'] },
      dlg ? dlg({ title: 't' }, '本文') : null,
    ]);
    dlg = place(handle, createDialog());
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const target = app.querySelector('#explicit-target') as HTMLElement;
    unrelated.focus();

    dlg({ open: true, returnFocus: target });
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();

    (dlg({ open: false }));
    await dialogClosed();
    expect(document.activeElement).toBe(target);
  });

  it('returnFocus に渡した要素は、次に閉じるときに 1 回使って忘れる', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => [
      { tag: 'input', id: 'unrelated' },
      { tag: 'button', id: 'explicit-target', children: ['target'] },
      dlg ? dlg() : null,
    ]);
    dlg = place(handle, createDialog({ title: 't' }, '本文'));
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const target = app.querySelector('#explicit-target') as HTMLElement;
    unrelated.focus();

    dlg({ open: true, returnFocus: target });
    await dialogOpened();
    expect(dlg.props.returnFocus).toBe(target); // 開いている間は持っている
    dlg({ open: false });
    await dialogClosed();
    expect(document.activeElement).toBe(target);
    expect(dlg.props.returnFocus).toBeUndefined(); // 使ったら忘れる
    expect('returnFocus' in dlg.props).toBe(false);

    // 次は returnFocus を渡さずに開く: 前の要素ではなく、開く直前にフォーカスのあった要素へ戻る
    unrelated.focus();
    dlg({ open: true });
    await dialogOpened();
    dlg({ open: false });
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
  });

  it('returnFocus: false は、閉じたあとも残る (次に開いたときも復帰しない)', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => [
      { tag: 'input', id: 'unrelated' },
      dlg ? dlg() : null,
    ]);
    dlg = place(handle, createDialog({ title: 't', returnFocus: false }, '本文'));
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    for (let i = 0; i < 2; i++) {
      unrelated.focus();
      dlg({ open: true });
      await dialogOpened();
      dlg({ open: false });
      await dialogClosed();
      expect(dlg.props.returnFocus).toBe(false);
      expect(document.activeElement).toBe(document.body);
    }
  });

  it('returnFocus に渡した要素が文書から外れていたら無視して、開く直前にフォーカスのあった要素へ戻る', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', { row: true }, (s) => [
      { tag: 'input', id: 'unrelated' },
      s.row ? { tag: 'button', id: 'row-button', children: ['行のボタン'] } : null,
      dlg ? dlg() : null,
    ]);
    dlg = place(handle, createDialog({ title: 't' }, '本文'));
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const gone = app.querySelector('#row-button') as HTMLElement;
    handle.row = false; // 行が消える (ボタンは文書から外れる)
    handle.renderNow();
    expect(gone.isConnected).toBe(false);

    unrelated.focus();
    dlg({ open: true, returnFocus: gone });
    await dialogOpened();
    dlg({ open: false });
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
    expect(dlg.props.returnFocus).toBeUndefined(); // 無視した要素も、閉じたら忘れる
  });

  it('returnFocus に渡した要素が、開いている間に文書から外れたら、開く直前にフォーカスのあった要素へ戻る', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', { row: true }, (s) => [
      { tag: 'input', id: 'unrelated' },
      s.row ? { tag: 'button', id: 'row-button', children: ['行のボタン'] } : null,
      dlg ? dlg() : null,
    ]);
    dlg = place(handle, createDialog({ title: 't' }, '本文'));
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    const row = app.querySelector('#row-button') as HTMLElement;
    unrelated.focus();
    dlg({ open: true, returnFocus: row });
    await dialogOpened();
    handle.row = false; // 開いている間に、行が消える
    handle.renderNow();
    expect(row.isConnected).toBe(false);
    dlg({ open: false });
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
    expect(dlg.props.returnFocus).toBeUndefined();
  });

  it('開いたあとで渡した returnFocus も、閉じるときに使う', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => [{ tag: 'input', id: 'unrelated' }, { tag: 'button', id: 'target', children: ['戻り先'] }, dlg ? dlg() : null]);
    dlg = place(handle, createDialog({ title: 't' }, '本文'));
    await flush();

    (app.querySelector('#unrelated') as HTMLInputElement).focus();
    dlg({ open: true });
    await dialogOpened();
    dlg({ open: false, returnFocus: app.querySelector('#target')! });
    await dialogClosed();
    expect(document.activeElement).toBe(app.querySelector('#target'));
  });

  it('trigger を渡すと、そのボタンで開き、閉じるとフォーカスがそのボタンへ戻る', async () => {
    const app = setupApp();
    const handle = createApp('#app', { dlg: createDialog({ trigger: uiButton({ id: 'opener' }, '開く'), title: 't' }, uiButton('中のボタン')) }, (s) => s.dlg());

    // 部品は state に置いたので、最初の描画でもうボタンが出ている
    const opener = app.querySelector('#opener') as HTMLButtonElement;
    expect(opener.getAttribute('aria-haspopup')).toBe('dialog');
    expect(opener.getAttribute('aria-expanded')).toBe('false');

    await userEvent.click(opener);
    const dialogEl = await dialogOpened();
    expect(dialogEl.textContent).toContain('中のボタン');
    expect(handle.dlg.props.open).toBe(true);
    expect(opener.getAttribute('aria-expanded')).toBe('true');

    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(handle.dlg.props.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
  });

  it('controlled mode: returnFocus: false を props に渡すと復帰しない', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const state = createApp('#app', { show: false }, (s) => [
      { tag: 'input', id: 'unrelated' },
      dlg ? dlg({ title: 't', open: s.show, returnFocus: false, onOpenChange: (next) => { s.show = next; } }, '本文') : null,
    ]);
    dlg = place(state, createDialog());
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    unrelated.focus();

    state.show = true;
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();

    state.show = false;
    await dialogClosed();
    expect(app.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).not.toBe(unrelated);
  });

  it('既定 (returnFocus 省略) は従来どおり開く直前の activeElement へ復帰する', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => [
      { tag: 'input', id: 'unrelated' },
      dlg ? dlg({ title: 't' }, '本文') : null,
    ]);
    dlg = place(handle, createDialog());
    await flush();

    const unrelated = app.querySelector('#unrelated') as HTMLInputElement;
    unrelated.focus();

    (dlg({ open: true }));
    await dialogOpened();
    (dlg({ open: false }));
    await dialogClosed();
    expect(document.activeElement).toBe(unrelated);
  });

  it('[autofocus] を持つ要素があれば、DOM 順で先に来る close ボタンより優先してフォーカスする (#12、700ms バックストップより後で確認)', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () =>
      dlg
        ? [{ tag: 'button', onclick: () => (dlg!({ open: true })), children: ['開く'] }, dlg(
          { title: 't' },
          // DOM 順は [close (header), 先頭, autofocus 対象, 末尾] — autofocus 属性が
          // 無ければ close が最初の focusable として勝つはずの配置。
          uiButton('先頭'),
          { tag: 'textarea', autofocus: true },
          uiButton('末尾'),
        )]
        : null,
    );
    dlg = place(handle, createDialog());
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await dialogOpened();
    await pastDialogBackstop(); // 700ms バックストップより後で確認

    const textarea = app.querySelector('textarea') as HTMLElement;
    expect(textarea.hasAttribute('autofocus')).toBe(true);
    expect(document.activeElement).toBe(textarea);
  });

  it('背景 (トリガーボタン側) が inert になる', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', { count: 0 }, (s) =>
      dlg
        ? [
            { tag: 'button', id: 'outside', children: [String(s.count)] },
            [{ tag: 'button', onclick: () => (dlg!({ open: true })), children: ['開く'] }, dlg({ title: 't' }, '本文')],
          ]
        : null,
    );
    dlg = place(handle, createDialog());
    await flush();

    const outside = app.querySelector('#outside') as HTMLElement;
    expect(outside.inert).toBe(false);

    await userEvent.click(app.querySelectorAll('button')[1]!); // trigger は 2 番目
    await dialogOpened();
    expect(outside.inert).toBe(true);

    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(outside.inert).toBe(false);
  });
});
