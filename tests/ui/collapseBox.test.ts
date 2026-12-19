// createUiCollapseBox (設計書 §3.4 部品契約)
// 実際に高さ・幅が伸び縮みすることの確認は、jsdom がレイアウトを持たないため tests/browser/uiCollapseBox.test.ts と
// animationInterrupt.test.ts (実ブラウザ) で検証する。ここでは描く物 (クラス・inert・中身が残る)・複数インスタンス・
// 登録忘れの検知・idFor を確認する。2.0.0-alpha.53 から、伸び縮みは CSS だけ (設計書 §85)。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createUiCollapseBox: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない box を直接呼ぶと console.error を出し null を返す', () => {
    const box = createUiCollapseBox();
    expect(box({ open: true })).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createUiCollapseBox: 基本の開閉', () => {
  it('閉じていても箱は描く。閉じた箱は inert。中身は初めて開いたときに作り、閉じても残る (2.0.0-alpha.53、設計書 §85)', async () => {
    const app = setupApp();
    let box: ReturnType<typeof createUiCollapseBox>;
    let open = false;
    let body = 'x';
    const handle = createApp('#app', {}, () => (box ? box({ open }, body) : null));
    box = place(handle, createUiCollapseBox());
    await flush();
    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    const inner = (): string => el.querySelector('.ric-collapse-box__inner')!.textContent ?? '';
    expect(el.className).toBe('ric-collapse-box');
    expect(el.hasAttribute('inert')).toBe(true);
    expect(el.getAttribute('data-ricdom-visible')).toBe('false');
    expect(inner()).toBe(''); // 一度も開いていない
    open = true;
    handle.renderNow();
    expect(inner()).toBe('x');
    open = false;
    body = 'y';
    handle.renderNow();
    expect(inner()).toBe('x'); // 閉じている間は、閉じたときのまま
    open = true;
    handle.renderNow();
    expect(inner()).toBe('y'); // 開くと今の中身
  });

  it('開くと --open クラス + data-ricdom-visible=true を持ち、inert が外れる', async () => {
    const app = setupApp();
    let box: ReturnType<typeof createUiCollapseBox>;
    const handle = createApp('#app', {}, () => (box ? box({ open: true }, { tag: 'span', children: ['本文'] }) : null));
    box = place(handle, createUiCollapseBox());
    await flush();

    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    expect(el.className).toBe('ric-collapse-box ric-collapse-box--open');
    expect(el.hasAttribute('inert')).toBe(false);
    expect(el.getAttribute('data-ricdom-visible')).toBe('true');
    expect(el.getAttribute('data-ricdom-role')).toBe('collapse-box');
    expect(el.textContent).toBe('本文');
  });

  it('開閉しても同じ要素のまま (閉じる動きの途中で開き直しても、要素は作り直さない)', async () => {
    const app = setupApp();
    let open = true;
    let box: ReturnType<typeof createUiCollapseBox>;
    const handle = createApp('#app', {}, () => (box ? box({ open }, 'x') : null));
    box = place(handle, createUiCollapseBox());
    await flush();
    const first = app.querySelector('.ric-collapse-box');
    open = false;
    handle.renderNow();
    expect(app.querySelector('.ric-collapse-box')).toBe(first);
    expect(first!.hasAttribute('inert')).toBe(true);
    open = true;
    handle.renderNow();
    expect(app.querySelector('.ric-collapse-box')).toBe(first);
    expect(first!.hasAttribute('inert')).toBe(false);
  });

  it('向きはクラスで渡す (縦は既定でクラス無し)', async () => {
    const app = setupApp();
    let box: ReturnType<typeof createUiCollapseBox>;
    const handle = createApp('#app', {}, () => (box ? [box({ key: 'h', direction: 'horizontal', open: true }, 'h'), box({ key: 'b', direction: 'both', open: false }, 'b')] : null));
    box = place(handle, createUiCollapseBox());
    await flush();
    const [h, b] = Array.from(app.querySelectorAll('.ric-collapse-box'));
    expect(h!.className).toBe('ric-collapse-box ric-collapse-box--horizontal ric-collapse-box--open');
    expect(b!.className).toBe('ric-collapse-box ric-collapse-box--both');
  });
});

describe('createUiCollapseBox: 複数インスタンス (key)', () => {
  it('key ごとに別々に開閉する', async () => {
    const app = setupApp();
    let box: ReturnType<typeof createUiCollapseBox>;
    const open: Record<string, boolean> = { a: true, b: false };
    const handle = createApp('#app', {}, () =>
      box
        ? [
            box({ key: 'a', open: open.a, id: 'box-a' }, 'A'),
            box({ key: 'b', open: open.b, id: 'box-b' }, 'B'),
          ]
        : null,
    );
    box = place(handle, createUiCollapseBox());
    await flush();

    expect(app.querySelector('#box-a')!.hasAttribute('inert')).toBe(false);
    expect(app.querySelector('#box-b')!.hasAttribute('inert')).toBe(true);
    open.a = false;
    open.b = true;
    handle.renderNow();
    expect(app.querySelector('#box-a')!.hasAttribute('inert')).toBe(true);
    expect(app.querySelector('#box-b')!.hasAttribute('inert')).toBe(false);
  });
});

describe('createUiCollapseBox: idFor', () => {
  it('id 未指定時は key から安定した id を自動生成する', async () => {
    const app = setupApp();
    let box: ReturnType<typeof createUiCollapseBox>;
    const handle = createApp('#app', {}, () => (box ? box({ key: 'row1', open: true }, 'x') : null));
    box = place(handle, createUiCollapseBox());
    await flush();

    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    expect(el.id).toBe(box!.idFor('row1'));
    expect(el.id).toContain('row1');
  });

  it('id 指定時はそれを使う (consumer の aria-controls 連携用)', async () => {
    const app = setupApp();
    let box: ReturnType<typeof createUiCollapseBox>;
    const handle = createApp('#app', {}, () => (box ? box({ open: true, id: 'custom-id' }, 'x') : null));
    box = place(handle, createUiCollapseBox());
    await flush();
    expect((app.querySelector('.ric-collapse-box') as HTMLElement).id).toBe('custom-id');
  });
});

describe('createUiCollapseBox: dispose', () => {
  it('unmount で内部状態がクリアされ、再度呼んでも描画されない', async () => {
    setupApp();
    let box: ReturnType<typeof createUiCollapseBox>;
    const handle = createApp('#app', {}, () => (box ? box({ open: true }, 'x') : null));
    box = place(handle, createUiCollapseBox());
    await flush();
    handle.unmount();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(box!({ open: true })).toBeNull();
    errorSpy.mockRestore();
  });
});
