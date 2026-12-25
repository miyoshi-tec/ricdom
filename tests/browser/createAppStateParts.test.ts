// 実ブラウザ回帰テスト: state に置いた部品の登録。
// jsdom 側 (tests/createAppStateParts.test.ts) は DOM 構造・呼び出し順を検証済み。ここでは
// 「state に置いたステートフル部品が初回 render から実際にクリック操作できる」
// ことを実ブラウザで確認する (portal の前倒し生成が実レイアウト上も正しく動くかの回帰)。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import type { Host, RicNode } from '../../src/types.js';
import { dialogClosed, dialogOpened, setupApp } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: state に置いた部品', () => {
  it('state に置いた dialog が初回 render から開閉できる', async () => {
    const app = setupApp();
    // dialog は画面に場所が無いので render では呼ばない (2.0.0-alpha.48)。開くボタンはアプリが書く
    // focusedAtOpen: 開いたときにフォーカスのあった要素。クリックでボタンにフォーカスが移るかはブラウザで違う
    // (Chromium と Firefox は移す。Safari は移さず <body> のまま。WebKit のネイティブの <dialog> も、閉じると
    // この要素へ戻す)。閉じたときの戻り先は、どのブラウザでもこの要素 (createDialog の returnFocus の既定)
    let focusedAtOpen: Element | null = null;
    createApp('#app', { dlg: createDialog({ title: 't' }, '本文') }, (s) => ({ tag: 'button', onclick: () => { focusedAtOpen = document.activeElement; s.dlg.open = true; }, children: ['開く'] }));

    // await flush() 無しでも既に開くボタンが実在する (初回 render は同期)。
    const opener = app.querySelector('button')!;
    expect(opener.textContent).toBe('開く');

    await userEvent.click(opener);
    await dialogOpened();
    expect(app.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();

    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(app.querySelector('[role="dialog"]:not([inert])')).toBeNull(); // 閉じた dialog は文書に残り inert (設計書 §85)
    expect(focusedAtOpen, '前提: クリックで開いた').not.toBeNull();
    expect(document.activeElement).toBe(focusedAtOpen);
  });

  it('portal 要素は 1 つだけ生成される (前倒し生成 + 通常経路の二重生成が起きない)', () => {
    const app = setupApp();
    const part = Object.assign((): RicNode => null, { attach: (_host: Host): void => {}, renderPortal: (): RicNode => ({ tag: 'span', id: 'out', children: ['x'] }) });
    createApp('#app', { part }, () => ({ tag: 'div', id: 'main' }));

    expect(app.querySelectorAll('[data-ricdom-role="portal"]').length).toBe(1);
    expect(app.querySelector('#out')!.textContent).toBe('x');
    expect(app.querySelector('#main')).not.toBeNull();
  });
});
