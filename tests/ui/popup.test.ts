// createPopup (設計書 §3.4 部品契約 + §5/付録 E a11y)。
// 実フォーカス移動 (矢印キー・Home/End) と実測位置は jsdom のレイアウト非対応のため
// tests/browser/uiPopup.test.ts (実ブラウザ) で検証する。ここでは ARIA 属性・
// menuitem 自動付与・登録忘れの検知・openAt の入力検証を確認する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import type { RicNode } from '../../src/types.js';
import { uiButton } from '../../src/ui/button.js';
import { createPopup } from '../../src/ui/popup.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createPopup: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない popup を直接呼ぶと console.error を出し null を返す', () => {
    const menu = createPopup();
    expect(menu({ trigger: ['x'] })).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createPopup: トリガーの ARIA 属性', () => {
  it('aria-haspopup="menu" と aria-expanded を持つ', async () => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () => (menu ? menu({ trigger: ['⋯'] }) : null));
    menu = place(handle, createPopup());
    await flush();

    const trigger = app.querySelector('button')!;
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('クリックで開くと role="menu" の本体が portal に現れ、項目に role="menuitem" が自動付与される', async () => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () =>
      menu
        ? menu(
          { trigger: ['⋯'] },
          { tag: 'button', class: 'ric-button', children: ['項目 A'] },
          { tag: 'button', class: 'ric-button', children: ['項目 B'] },
        )
        : null,
    );
    menu = place(handle, createPopup());
    await flush();

    const trigger = app.querySelector('button')!;
    trigger.click();
    await flush();
    await flush(); // rAF による実測後の 2 段階目

    const body = app.querySelector('[role="menu"]');
    expect(body).not.toBeNull();
    expect(body!.getAttribute('data-ricdom-role')).toBe('popup'); // portal ルートの安定セレクタ
    const items = app.querySelectorAll('[role="menuitem"]');
    expect(items.length).toBe(2);
    expect(items[0]!.className).toContain('ric-popup__item');
    expect(items[0]!.getAttribute('tabindex')).toBe('-1');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });

  it('(menu({ open: false })) で閉じる', async () => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () => (menu ? menu({ trigger: ['⋯'] }) : null));
    menu = place(handle, createPopup());
    await flush();

    app.querySelector('button')!.click();
    await flush();
    await flush();
    expect(app.querySelector('[role="menu"]')).not.toBeNull();
    expect(menu!.props.open).toBe(true);

    (menu!({ open: false }));
    (app.querySelector('.ric-popup__body') as unknown as { onanimationend: () => void }).onanimationend();
    await flush();
    expect(app.querySelector('[role="menu"]')).toBeNull();
    expect(menu!.props.open).toBe(false);
  });
});

describe('createPopup: menu 項目の class 正規化 (2.0.0-alpha.2)', () => {
  it('配列形の class が握りつぶされず ric-popup__item と連結される', async () => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () =>
      menu ? menu({ trigger: ['⋯'] }, { tag: 'button', class: ['foo', 'bar'], children: ['A'] }) : null,
    );
    menu = place(handle, createPopup());
    await flush();
    app.querySelector('button')!.click();
    await flush();
    await flush();

    const item = app.querySelector('[role="menuitem"]')!;
    expect(item.className).toContain('ric-popup__item');
    expect(item.className).toContain('foo');
    expect(item.className).toContain('bar');
  });

  it('真偽値マップ形の class も同様に連結される', async () => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () =>
      menu ? menu({ trigger: ['⋯'] }, { tag: 'button', class: { active: true, hidden: false }, children: ['A'] }) : null,
    );
    menu = place(handle, createPopup());
    await flush();
    app.querySelector('button')!.click();
    await flush();
    await flush();

    const item = app.querySelector('[role="menuitem"]')!;
    expect(item.className).toContain('ric-popup__item');
    expect(item.className).toContain('active');
    expect(item.className).not.toContain('hidden');
  });
});

describe('createPopup: portal サブパーツの data-ricdom-role (2.0.0-alpha.2、§14 方針の拡張)', () => {
  it('overlay に data-ricdom-role="popup-overlay" が付く', async () => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () => (menu ? menu({ trigger: ['⋯'] }) : null));
    menu = place(handle, createPopup());
    await flush();
    app.querySelector('button')!.click();
    await flush();
    await flush();

    expect(app.querySelector('.ric-popup__overlay')!.getAttribute('data-ricdom-role')).toBe('popup-overlay');
  });
});

describe('createPopup: trigger (2.0.0-alpha.43)', () => {
  const mount = async (trigger: RicNode | RicNode[]) => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () => (menu ? menu({ trigger }, uiButton('項目')) : null));
    menu = place(handle, createPopup());
    await flush();
    return { app, menu: menu!, button: app.querySelector('button')! };
  };

  it('uiButton をそのまま渡せる。見た目と利用者の onclick は残り、開く働きが足される', async () => {
    const order: string[] = [];
    const { app, menu, button } = await mount(uiButton({ variant: 'ghost', size: 'sm', class: 'my-trigger', style: { color: 'red' }, onclick: () => order.push(`onclick:${menu.props.open}`) }, '★', '開く'));
    expect(app.querySelectorAll('button').length).toBe(1); // ボタンの中にボタンを作らない
    expect(button.className).toBe('ric-button ric-button--ghost ric-button--sm my-trigger');
    expect(button.style.color).toBe('red');
    expect(button.textContent).toBe('★開く');
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    button.click();
    expect(order).toEqual(['onclick:false']);
    expect(menu.props.open).toBe(true);
  });

  it('ボタンを含まないもの (文字・配列) は、ふつうの uiButton の中身になる', async () => {
    for (const trigger of ['⋯', ['⋯'], { tag: 'span', children: ['⋯'] }] as RicNode[]) {
      const { button } = await mount(trigger);
      expect(button.textContent).toBe('⋯');
      expect(button.className).toBe('ric-button');
      expect(button.getAttribute('aria-haspopup')).toBe('menu');
    }
  });

  it('包まれたボタンも見つける', async () => {
    const { app, menu, button } = await mount({ tag: 'span', class: 'wrap', children: [uiButton('⋯')] });
    expect(app.querySelector('.wrap > button')).toBe(button);
    button.click();
    expect(menu.props.open).toBe(true);
  });

  it('無効なボタンは押しても開かない', async () => {
    const { menu, button } = await mount(uiButton({ disabled: true }, '⋯'));
    button.click();
    expect(menu.props.open).toBe(false);
  });

  it('onclick が関数でなくても (条件 && 関数 の false) 開く', async () => {
    const { app, menu, button } = await mount(uiButton({ onclick: false as never }, '⋯'));
    button.click();
    await flush();
    expect(menu.props.open).toBe(true);
    expect(app.querySelector('[role="menu"]')).not.toBeNull();
  });

  it('渡したノードは書き換えない (同じものを描き直しのたびに渡せる)', async () => {
    const node = uiButton({ onclick: () => {} }, '⋯');
    const before = { ...(node as object) };
    await mount(node);
    expect(node).toEqual(before);
  });
});

describe('createPopup: openAt の入力検証', () => {
  it('不正な point は console.error して何もしない', async () => {
    const app = setupApp();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const menu = place(handle, createPopup());
    menu.openAt(null as unknown as { x: number; y: number });
    menu.openAt({ x: Number.NaN, y: 1 });
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(menu.props.open).toBe(false);
    errorSpy.mockRestore();
  });

  it('有効な座標で開く', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const menu = place(handle, createPopup());
    menu.openAt({ x: 10, y: 20 });
    await flush();
    await flush();
    expect(menu.props.open).toBe(true);
    expect(app.querySelector('[role="menu"]')).not.toBeNull();
  });
});

describe('createPopup: trigger 省略 = openAt 専用 (2.0.0-alpha.27)', () => {
  it('trigger を渡さないと null を返し、openAt(element) で本体が portal に現れる', async () => {
    const app = setupApp();
    let menu: ReturnType<typeof createPopup>;
    let returned: unknown = 'not-called';
    const handle = createApp('#app', {}, () => {
      returned = menu ? menu({ tag: 'button', children: ['A'] }) : null;
      return { tag: 'button', id: 'more', children: ['⋯'] };
    });
    menu = place(handle, createPopup());
    handle.renderNow();
    expect(returned).toBeNull();
    expect(app.querySelector('[data-ricdom-role="popup-trigger"]')).toBeNull();

    menu!.openAt(app.querySelector('#more')!);
    await flush(50);
    expect(app.querySelector('[role="menu"]')).not.toBeNull();
    expect(menu!.props.open).toBe(true);
  });
});
