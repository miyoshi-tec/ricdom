// ✕ ボタンの読み上げ名 (closeLabel)。2.0.0-alpha.50、設計書 §80。
// 2.0.0-alpha.49 までは dialog と toast の ✕ が 'Close' で固定で、日本語のアプリでも英語で読み上げられた
// (AI にリバーシを書かせた評価の指摘)。ui の中で、アプリが変えられない英語の文はこの 2 か所だけだった。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createToast } from '../../src/ui/toast.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';

const closeName = (root: Element, selector: string): string | null => root.querySelector(selector)!.getAttribute('aria-label');

describe('createDialog: closeLabel', () => {
  it('渡さなければ Close (今までと同じ)', async () => {
    const root = setupApp();
    createApp('#app', { dlg: createDialog({ title: 't', open: true }, '本文') }, () => null);
    await flush();
    expect(closeName(root, '.ric-dialog__close')).toBe('Close');
  });

  it('渡した文が ✕ の aria-label になる。代入で変えられる', async () => {
    const root = setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '設定', open: true, closeLabel: '閉じる' }, '本文') }, () => null);
    await flush();
    expect(closeName(root, '.ric-dialog__close')).toBe('閉じる');
    expect(app.dlg.closeLabel).toBe('閉じる');

    app.dlg.closeLabel = 'とじる';
    await flush();
    expect(closeName(root, '.ric-dialog__close')).toBe('とじる');
  });
});

describe('createToast: closeLabel', () => {
  it('渡さなければ Close (今までと同じ)。引数なしで作れて、何も知らせない', async () => {
    const warn = captureConsole('warn');
    const root = setupApp();
    const app = createApp('#app', { toast: createToast() }, () => null);
    app.toast.show('保存しました');
    await flush();
    expect(closeName(root, '.ric-toast__close')).toBe('Close');
    expect(warn.messages()).toEqual([]);
  });

  it('作るときに渡した文が、全部の知らせの ✕ の aria-label になる。代入で変えられる', async () => {
    const warn = captureConsole('warn');
    const root = setupApp();
    const app = createApp('#app', { toast: createToast({ closeLabel: '閉じる' }) }, () => null);
    app.toast.show('1 つ目');
    app.toast.show('2 つ目', { variant: 'error' });
    await flush();
    expect([...root.querySelectorAll('.ric-toast__close')].map((b) => b.getAttribute('aria-label'))).toEqual(['閉じる', '閉じる']);
    expect(app.toast.closeLabel).toBe('閉じる');
    expect({ ...app.toast }).toEqual({ closeLabel: '閉じる' });

    app.toast.closeLabel = 'とじる';
    await flush();
    expect(closeName(root, '.ric-toast__close')).toBe('とじる');
    expect(warn.messages()).toEqual([]);
  });

  it('知らない名前の指定は、ほかの部品と同じに知らせる', () => {
    const warn = captureConsole('warn');
    (createToast as (p: object) => unknown)({ duration: 1 });
    expect(warn.messages()).toHaveLength(1);
    expect(warn.messages()[0]).toContain('createToast');
    expect(warn.messages()[0]).toContain('duration');
  });
});
