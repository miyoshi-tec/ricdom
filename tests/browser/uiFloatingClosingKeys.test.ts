// 実ブラウザ契約テスト: 閉じるアニメーションの間、menu と popover (当時の名前は popup と dropdown) はキーを拾わない。
//
// 背景 (App-B の報告、2026-12-07): 行の「…」メニューで「名前変更」を選ぶと、メニューは閉じ始め、
// アプリは名前の入力欄にフォーカスを移す。その直後 (閉じるアニメーションの間) に End を押すと、
// 閉じかけのメニューがキーを拾って自分の項目へフォーカスを移し、入力欄が blur していた。
//
// 原因: 本体は閉じるアニメーションが終わるまで DOM に残り、document の keydown も付いたままになる。
// 外側の pointerdown と scroll は「閉じている途中なら何もしない」を見ていたが、keydown だけ見ていなかった。
//   - 矢印・Home・End: 閉じかけの項目へフォーカスを移す。preventDefault もするので、入力欄のカーソルも動かない
//   - Escape: 「閉じる」は何もしないが、その後の「開いた元へフォーカスを戻す」だけが走り、フォーカスを奪う
//
// 閉じている途中の時間を確実に踏むため、このファイルでは閉じるアニメーションを長くする
// (片付けは ANIMATION_FALLBACK_MS = 700ms の保険が行うので、テストは止まらない)。

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { uiButton } from '../../src/ui/button.js';
import { createPopover } from '../../src/ui/popover.js';
import { createMenu } from '../../src/ui/menu.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { flush, settled, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

let slow: HTMLStyleElement;
beforeAll(() => {
  slow = document.createElement('style');
  slow.textContent = '.ric-popup__body--out { animation-duration: 5s !important; }';
  document.head.appendChild(slow);
});
afterAll(() => slow.remove());

const popupBody = (): HTMLElement | null => document.querySelector('[data-ricdom-role="popup"]');
const dropdownBody = (): HTMLElement | null => document.querySelector('[data-ricdom-role="dropdown"]');
const isClosingNow = (el: HTMLElement | null): boolean => !!el && el.classList.contains('ric-popup__body--out');

// 行の「…」からメニューを開き、「名前変更」を選ぶと入力欄が出る (App-B と同じ流れ)。
const mountRenameRow = () => {
  const app = setupApp();
  applyTheme(app, { palette: 'light' });
  // 項目は作るときに渡す (メニューは画面に場所が無いので render では呼ばない)。state に置くと、最初の描画の前に登録される
  const menu = createMenu(
    (s: { editing: boolean }) => ({ tag: 'button', id: 'item-rename', onclick: () => { s.editing = true; }, children: ['Rename'] }),
    { tag: 'button', id: 'item-copy', children: ['Copy'] },
    { tag: 'button', id: 'item-delete', children: ['Delete'] },
  );
  const state = { editing: false, menu };
  const handle = createApp(
    '#app',
    state,
    (s) => ({
      tag: 'div',
      children: [
        s.editing ? { tag: 'input', id: 'rename', key: 'rename', value: 'build.bat' } : { tag: 'span', key: 'name', children: ['build.bat'] },
        { tag: 'button', id: 'more', key: 'more', onclick: (e: MouseEvent) => s.menu.openAt(e.currentTarget), children: ['⋯'] },
      ],
    }),
  );
  return { handle };
};

// 「名前変更」を選び、入力欄にフォーカスを移して、カーソルを先頭に置くところまで進める。
const startRename = async (): Promise<HTMLInputElement> => {
  await flush();
  await userEvent.click(document.getElementById('more')!);
  await settled(popupBody);
  await userEvent.click(document.getElementById('item-rename')!);
  await until(() => document.getElementById('rename') !== null, '入力欄が出る');
  const input = document.getElementById('rename') as HTMLInputElement;
  input.focus();
  input.setSelectionRange(0, 0);
  expect(isClosingNow(popupBody()), '前提: メニューは閉じている途中').toBe(true);
  return input;
};

describe('実ブラウザ: 閉じている途中の menu はキーを拾わない', () => {
  it('End: フォーカスは入力欄に残り、カーソルが末尾へ動く', async () => {
    const { handle } = mountRenameRow();
    const input = await startRename();

    await userEvent.keyboard('{End}');
    expect(isClosingNow(popupBody()), '前提: キーを押した時点でも閉じている途中').toBe(true);
    expect(document.activeElement, 'フォーカスは入力欄のまま').toBe(input);
    expect(input.selectionStart, 'End が入力欄に届いている').toBe('build.bat'.length);
    handle.unmount();
  });

  it('Home: フォーカスは入力欄に残り、カーソルが先頭へ動く', async () => {
    const { handle } = mountRenameRow();
    const input = await startRename();
    input.setSelectionRange(5, 5);

    await userEvent.keyboard('{Home}');
    expect(isClosingNow(popupBody()), '前提: キーを押した時点でも閉じている途中').toBe(true);
    expect(document.activeElement, 'フォーカスは入力欄のまま').toBe(input);
    expect(input.selectionStart, 'Home が入力欄に届いている').toBe(0);
    handle.unmount();
  });

  it('↓ と ↑: フォーカスは入力欄に残る', async () => {
    const { handle } = mountRenameRow();
    const input = await startRename();

    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement, '↓ のあと').toBe(input);
    await userEvent.keyboard('{ArrowUp}');
    expect(isClosingNow(popupBody()), '前提: キーを押した時点でも閉じている途中').toBe(true);
    expect(document.activeElement, '↑ のあと').toBe(input);
    handle.unmount();
  });

  it('Escape: 開いた元 (「…」) へフォーカスを奪わない', async () => {
    const { handle } = mountRenameRow();
    const input = await startRename();

    await userEvent.keyboard('{Escape}');
    expect(isClosingNow(popupBody()), '前提: キーを押した時点でも閉じている途中').toBe(true);
    expect(document.activeElement, 'フォーカスは入力欄のまま').toBe(input);
    handle.unmount();
  });

  it('閉じ終わると本体は消える (キーを無視しても片付けは進む)', async () => {
    const { handle } = mountRenameRow();
    await startRename();
    await userEvent.keyboard('{End}');
    await until(() => popupBody() === null, '本体が消える');
    handle.unmount();
  });
});

describe('実ブラウザ: 閉じている途中の popover は Escape でフォーカスを奪わない', () => {
  it('外から open = false で閉じたあと別の入力欄へ移り、Escape を押してもフォーカスは動かない', async () => {
    const app = setupApp();
    applyTheme(app, { palette: 'light' });
    // popover は画面に場所が無いので render では呼ばない。開くボタンはアプリが書く
    const handle = createApp('#app', { dd: createPopover({ tag: 'div', children: ['項目'] }) }, (s) => ({
      tag: 'div',
      children: [
        uiButton({ class: 'opener', 'aria-expanded': String(s.dd.open), onclick: (ev: MouseEvent) => s.dd.openAt(ev.currentTarget) }, '並び順'),
        { tag: 'input', id: 'elsewhere' },
      ],
    }));
    await flush();

    // 開くアニメーションの終了イベントが届き終わってから閉じる。本体は「閉じている途中に届いた
    // アニメーションの終了」で片付けるので、開くアニメーションの終了イベントより前 (または、その
    // イベントを配っている最中) に閉じると、閉じるアニメーションを経ずに消える
    // (このテストが見たい時間が無くなる。見た目だけの違いで、害は無い)。
    const openAnimationDone = new Promise<void>((resolve) => {
      const onEnd = (e: Event): void => {
        if ((e as AnimationEvent).animationName !== 'ric-popup-in') return;
        document.removeEventListener('animationend', onEnd, true);
        resolve();
      };
      document.addEventListener('animationend', onEnd, true);
    });
    await userEvent.click(app.querySelector('.opener')!);
    await settled(dropdownBody);
    await openAnimationDone;
    await flush(); // イベントを配り終えるのを待つ
    const elsewhere = document.getElementById('elsewhere') as HTMLInputElement;
    elsewhere.focus();
    handle.dd.open = false;
    await until(() => isClosingNow(dropdownBody()), '閉じ始める');

    await userEvent.keyboard('{Escape}');
    expect(isClosingNow(dropdownBody()), '前提: キーを押した時点でも閉じている途中').toBe(true);
    expect(document.activeElement, 'フォーカスは入力欄のまま').toBe(elsewhere);
    handle.unmount();
  });
});
