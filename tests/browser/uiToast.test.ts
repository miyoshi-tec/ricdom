// 実ブラウザ回帰テスト: createToast の aria-live 要素とフォーカス非奪取 (設計書 F、付録 E)。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createToast } from '../../src/ui/toast.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('実ブラウザ: createToast', () => {
  it('role="status" + aria-live="polite" の要素が現れ、フォーカスは奪わない', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'button', id: 'btn', children: ['x'] }));
    const toast = place(handle, createToast());
    await flush();

    const btn = app.querySelector('#btn') as HTMLElement;
    // ボタンにフォーカスがある状況を作る。クリックではフォーカスが移らないブラウザがある (Safari) ので、focus() で当てる
    btn.focus();
    expect(document.activeElement).toBe(btn);

    toast.show('保存しました', { variant: 'success' });
    await flush();

    const status = document.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status!.getAttribute('aria-live')).toBe('polite');
    expect(document.activeElement).toBe(btn); // フォーカスは移動していない
  });

  it('variant: error は role="alert"', async () => {
    setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const toast = place(handle, createToast());
    await flush();

    toast.show('失敗', { variant: 'error' });
    await flush();

    expect(document.querySelector('[role="alert"]')).not.toBeNull();
  });
});
