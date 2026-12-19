// 実ブラウザ: ページ全体を探すクエリと、閉じた部品 (資料に書く事実、2.0.0-alpha.54)。
//
// 閉じた部品は文書に残る (2.0.0-alpha.53)。ページ全体を探すクエリ (`button`) は、閉じた部品の中の操作部品
// (一度も開いていない dialog の ✕、閉じる途中の toast の ✕) も見つける。閉じた部品は inert なので、
// `:not([inert] *)` を足すと除ける。開いている dialog の ✕ は残る。

import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createToast } from '../../src/ui/toast.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogOpened, flush, until } from '../_helpers/dom.js';

injectStyles(document);
const { span } = tags as any;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ページ全体のクエリと、閉じた部品の中の操作部品', () => {
  it('button は閉じた dialog と閉じる途中の toast の ✕ も見つける。button:not([inert] *) は除き、開いた dialog の ✕ は残す', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    document.body.style.setProperty('--ric-duration', '0s');
    const app: any = createApp(
      '#app',
      {
        closedDlg: createDialog({ title: 'closed' }, 'never opened'),
        openDlg: createDialog({ title: 'open' }, 'opened'),
        toast: createToast(),
      } as any,
      () => span('main'),
    );
    await flush();
    app.openDlg.open = true;
    app.toast.show('closing', { duration: 0 });
    app.toast.show('shown', { duration: 0 });
    app.renderNow();
    await dialogOpened();

    const dialogClose = (title: string): HTMLElement => {
      const t = [...document.querySelectorAll('.ric-dialog__title')].find((el) => el.textContent === title)!;
      return t.closest('.ric-dialog')!.querySelector('.ric-dialog__close') as HTMLElement;
    };
    const toastClose = (msg: string): HTMLElement => {
      const m = [...document.querySelectorAll('.ric-toast__msg')].find((el) => el.textContent === msg)!;
      return m.closest('.ric-toast__item')!.querySelector('.ric-toast__close') as HTMLElement;
    };
    // 1 つ目の toast を ✕ で閉じる (閉じる動きのあいだ、文書に残り inert)。閉じる途中を見るので、動きを長くする
    document.body.style.setProperty('--ric-duration', '5s');
    toastClose('closing').click();
    app.renderNow();
    await until(() => toastClose('closing').closest('.ric-toast__item')!.hasAttribute('inert'), '閉じる途中の toast は inert');

    const all = [...document.querySelectorAll('button')];
    const live = [...document.querySelectorAll('button:not([inert] *)')];

    // ページ全体の button は、閉じた部品の中の ✕ も見つける
    expect(all).toContain(dialogClose('closed'));
    expect(all).toContain(toastClose('closing'));
    // :not([inert] *) で除ける
    expect(live).not.toContain(dialogClose('closed'));
    expect(live).not.toContain(toastClose('closing'));
    // 開いている dialog と、表示中の toast の ✕ は残る
    expect(live).toContain(dialogClose('open'));
    expect(live).toContain(toastClose('shown'));
    app.unmount();
    document.body.style.removeProperty('--ric-duration');
  });
});
