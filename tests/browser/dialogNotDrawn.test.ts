// 実ブラウザ: 開くボタンの無い dialog は、render で呼ばなくても、呼んでいたときと同じに動く
// (2.0.0-alpha.48、設計書 §77)。初期フォーカス・背景を操作できなくする (inert)・Esc・閉じるアニメーション・
// フォーカスの戻り先は、実際のフォーカスと CSS アニメーションが要るので、ここで見る。

import { describe, expect, it, vi } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createPopup } from '../../src/ui/popup.js';
import { uiButton } from '../../src/ui/button.js';
import { uiInput } from '../../src/ui/input.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogClosed, dialogOpened, flush, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: render で呼ばない dialog', () => {
  it('開くと本文にフォーカスが入り、背景は操作できず、Esc で閉じて開いたボタンへ戻る', async () => {
    const warn = vi.spyOn(console, 'warn');
    const root = setupApp();
    const app = createApp(
      '#app',
      { name: 'x', dlg: createDialog({ title: '名前' }, (s: { name: string }) => uiInput({ value: s.name, 'aria-label': 'name' })) },
      (s) => uiButton({ id: 'open', onclick: () => { s.dlg.open = true; } }, '開く'),
    );
    await flush();
    await userEvent.click(root.querySelector('#open')!);
    const dlg = await dialogOpened();
    expect(document.activeElement).toBe(dlg.querySelector('input'));
    expect((dlg.querySelector('input') as HTMLInputElement).value).toBe('x');
    // 背景 (アプリのツリー) は inert になっている
    await until(() => !!root.querySelector('#open')?.closest('[inert]'), '背景が inert になる');
    await userEvent.keyboard('{Escape}');
    await dialogClosed();
    expect(app.dlg.open).toBe(false);
    expect(root.querySelector('#open')!.closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#open'));
    expect(warn.mock.calls.map((c) => String(c[0])).filter((m) => m.startsWith('ricdom: '))).toEqual([]);
    warn.mockRestore();
  });

  it('閉じるアニメーションの間も中身は残り、終わってから消える', async () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: 't' }, () => 'BODY') }, () => 'page');
    app.dlg.open = true;
    await dialogOpened();
    app.dlg.open = false;
    await flush(0);
    const closing = document.querySelector('.ric-dialog--out');
    expect(closing).not.toBeNull();
    expect(closing!.querySelector('.ric-dialog__body')!.textContent).toBe('BODY');
    await dialogClosed();
  });
});

describe('実ブラウザ: render で呼ばない popup (openAt で開く)', () => {
  it('行の「…」から開き、項目を選ぶと閉じて、元のボタンへフォーカスが戻る', async () => {
    const root = setupApp();
    const picked: string[] = [];
    createApp(
      '#app',
      { menu: createPopup(uiButton({ onclick: () => { picked.push('del'); } }, '削除')) },
      (s) => uiButton({ id: 'more', onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget) }, '…'),
    );
    await flush();
    await userEvent.click(root.querySelector('#more')!);
    await until(() => !!document.querySelector('[role="menuitem"]'), 'メニューが開く');
    await userEvent.click(document.querySelector('[role="menuitem"]')!);
    await until(() => !document.querySelector('[role="menu"]'), 'メニューが閉じる');
    expect(picked).toEqual(['del']);
    expect(document.activeElement).toBe(root.querySelector('#more'));
  });
});
