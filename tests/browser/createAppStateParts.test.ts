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
import { flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: state に置いた部品', () => {
  it('state に置いた dialog が初回 render から開閉できる', async () => {
    const app = setupApp();
    createApp('#app', { dlg: createDialog({ title: 't' }, '本文') }, (s) => [{ tag: 'button', onclick: () => { s.dlg({ open: true }); }, children: ['開く'] }, s.dlg()]);

    // await flush() 無しでも既にトリガーが実在する (登録が初回 render に間に合っている)。
    const trigger = app.querySelector('button')!;
    expect(trigger.textContent).toBe('開く');

    await userEvent.click(trigger);
    await flush(300);
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();

    await userEvent.keyboard('{Escape}');
    await flush(300);
    expect(app.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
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
