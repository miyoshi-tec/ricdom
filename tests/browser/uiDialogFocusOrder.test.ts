// 実ブラウザ回帰テスト: createDialog の既定初期フォーカス順 (App-E #4、App-D でも
// 同種の体験報告、2.0.0-alpha.9)。
//
// 変更前は「DOM 順で最初の focusable」= 常にヘッダの ✕ (close) ボタンだった。✕ は
// 「閉じる」ボタンであり、開いた直後にそこへフォーカスリングが付く/スクリーンリーダーが
// 真っ先に「閉じる」を読み上げるのは、ダイアログの主目的 (本文の確認・入力・アクション
// 選択) と噛み合わない。新順序は「[autofocus] → 本文 (dialog-body) の最初の focusable →
// フッター (dialog-footer/actions) の最初の focusable → ヘッダの ✕ → root」
// (src/ui/dialog.ts の focusFirstElement 参照)。
//
// 2.0.0-alpha.53 (設計書 §85) から、初期フォーカスは開いた描画のすぐあとに決まる (開く動きも時刻も待たない)。
// 開いたあと描画が一巡してから判定し、あとからフォーカスを動かす処理が無いことの確認を兼ねる。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { uiButton } from '../../src/ui/button.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogOpened, flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: createDialog の既定初期フォーカス順 (App-E #4)', () => {
  it('本文に focusable (input) があれば、✕ ではなく本文の最初の要素へフォーカスする', async () => {
    const app = setupApp();
    // dialog は画面に場所が無いので render では呼ばない。指定と本文は作るときに渡し、開くボタンはアプリが書く
    createApp('#app', { dlg: createDialog({ title: 't', actions: [uiButton('OK')] }, { tag: 'input', id: 'name' }) }, (s) => ({ tag: 'button', onclick: () => { s.dlg.open = true; }, children: ['開く'] }));
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await dialogOpened();
    await flush();

    const input = app.querySelector('#name') as HTMLElement;
    expect(document.activeElement).toBe(input);
  });

  it('本文に focusable が無く、フッターに actions のボタンがあれば、そちらへフォーカスする', async () => {
    const app = setupApp();
    // dialog は画面に場所が無いので render では呼ばない。指定と本文は作るときに渡し、開くボタンはアプリが書く
    createApp(
      '#app',
      {
        dlg: createDialog(
          { title: 't', actions: [uiButton('キャンセル'), uiButton('OK')] },
          'ただのテキスト (focusable 無し)',
        ),
      },
      (s) => ({ tag: 'button', onclick: () => { s.dlg.open = true; }, children: ['開く'] }),
    );
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await dialogOpened();
    await flush();

    const footerFirst = app.querySelector('.ric-dialog__footer button') as HTMLElement;
    expect(footerFirst.textContent).toBe('キャンセル');
    expect(document.activeElement).toBe(footerFirst);
  });

  it('本文にもフッターにも focusable が無ければ、ヘッダの ✕ へフォーカスする (最終フォールバック)', async () => {
    const app = setupApp();
    // dialog は画面に場所が無いので render では呼ばない。指定と本文は作るときに渡し、開くボタンはアプリが書く
    createApp('#app', { dlg: createDialog({ title: 't' }, 'ただのテキスト') }, (s) => ({ tag: 'button', onclick: () => { s.dlg.open = true; }, children: ['開く'] }));
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await dialogOpened();
    await flush();

    const closeBtn = app.querySelector('.ric-dialog__close') as HTMLElement;
    expect(document.activeElement).toBe(closeBtn);
  });

  it('[autofocus] があれば、本文/フッター/✕ の優先順位より最優先でフォーカスする', async () => {
    const app = setupApp();
    // dialog は画面に場所が無いので render では呼ばない。指定と本文は作るときに渡し、開くボタンはアプリが書く
    createApp(
      '#app',
      {
        dlg: createDialog(
          { title: 't', actions: [uiButton('OK')] },
          // 本文の最初の focusable は「先頭」ボタンだが、autofocus 付きの textarea が
          // 別にあるので、新順序 (本文優先) より autofocus がさらに優先されるはず。
          uiButton('先頭'),
          { tag: 'textarea', autofocus: true },
        ),
      },
      (s) => ({ tag: 'button', onclick: () => { s.dlg.open = true; }, children: ['開く'] }),
    );
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await dialogOpened();
    await flush();

    const textarea = app.querySelector('textarea') as HTMLElement;
    expect(document.activeElement).toBe(textarea);
  });
});
