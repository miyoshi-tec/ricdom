// createMenu (設計書 §3.4 部品契約 + §5/付録 E a11y、§77)。
// 実フォーカス移動 (矢印キー・Home/End) と実測位置は jsdom のレイアウト非対応のため
// tests/browser/ (実ブラウザ) で検証する。ここでは ARIA 属性・menuitem 自動付与・登録忘れの検知・
// openAt の入力検証を確認する。
// 2.0.0-alpha.48 で開くボタン (trigger) を廃止した (設計書 §77)。開くボタンはアプリが書き、
// s.menu.openAt(ev.currentTarget) で開く。aria-haspopup と aria-expanded もアプリが書く。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import type { RicNode } from '../../src/types.js';
import { uiButton } from '../../src/ui/button.js';
import { createMenu } from '../../src/ui/menu.js';
import { flush, place, pressKey, setupApp } from '../_helpers/dom.js';

// アプリが書く開くボタン (文書の使い方と同じ形) と、項目を渡して作ったメニュー
const mountMenu = async (...items: RicNode[]) => {
  const app = setupApp();
  const handle = createApp('#app', { menu: createMenu(...items) }, (s) =>
    uiButton({ class: 'opener', 'aria-haspopup': 'menu', 'aria-expanded': String(s.menu.open), onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget) }, '⋯'),
  );
  await flush();
  const opener = (): HTMLButtonElement => app.querySelector('button.opener') as HTMLButtonElement;
  return { app, handle, menu: handle.menu, opener };
};

// 開いたあと、実測 (rAF) の 2 段階目まで待つ
const opened = async (): Promise<void> => {
  await flush();
  await flush();
};

describe('createMenu: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない menu を直接呼ぶと console.error を出し null を返す', () => {
    const menu = createMenu();
    expect(menu()).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createMenu: アプリの開くボタンから openAt で開く (2.0.0-alpha.48)', () => {
  it('ボタンを押すと role="menu" の本体が portal に現れ、項目に role="menuitem" が自動付与される。aria-expanded はアプリが書いた値', async () => {
    const { app, menu, opener } = await mountMenu(
      { tag: 'button', class: 'ric-button', children: ['項目 A'] },
      { tag: 'button', class: 'ric-button', children: ['項目 B'] },
    );
    expect(opener().getAttribute('aria-haspopup')).toBe('menu');
    expect(opener().getAttribute('aria-expanded')).toBe('false');
    expect(app.querySelector('[role="menu"]:not([inert])')).toBeNull();

    opener().click();
    expect(menu.open).toBe(true); // 開くのはその場で (描くのは次の描画)
    await opened();

    const body = app.querySelector('[role="menu"]:not([inert])');
    expect(body).not.toBeNull();
    expect(body!.classList.contains('ric-menu')).toBe(true);
    const items = app.querySelectorAll('[role="menuitem"]');
    expect(items.length).toBe(2);
    expect(items[0]!.className).toContain('ric-menu__item');
    expect(items[0]!.getAttribute('tabindex')).toBe('-1');
    expect(opener().getAttribute('aria-expanded')).toBe('true');
  });

  it('同じボタンをもう一度押すと閉じ、そのボタンへフォーカスを戻す', async () => {
    const { app, menu, opener } = await mountMenu({ tag: 'button', children: ['A'] });
    opener().click();
    await opened();
    expect(menu.open).toBe(true);
    (app.querySelector('[role="menuitem"]') as HTMLElement).focus(); // フォーカスはメニューの中
    opener().click();
    expect(menu.open).toBe(false); // 閉じたら false (閉じる動きは待たない)
    expect(document.activeElement).toBe(opener());
    await flush();
    expect(app.querySelector('[role="menu"]:not([inert])')).toBeNull();
    expect(opener().getAttribute('aria-expanded')).toBe('false');
  });

  it('Escape で閉じ、開いたボタンへフォーカスを戻す', async () => {
    const { app, menu, opener } = await mountMenu({ tag: 'button', children: ['A'] });
    opener().click();
    await opened();
    (app.querySelector('[role="menuitem"]') as HTMLElement).focus();
    pressKey(document, 'Escape');
    expect(menu.open).toBe(false);
    expect(document.activeElement).toBe(opener());
  });

  it('外側の pointerdown で閉じる。開いたボタンの上の pointerdown では閉じない (押せば openAt が閉じる)', async () => {
    const { menu, opener } = await mountMenu({ tag: 'button', children: ['A'] });
    opener().click();
    await opened();
    opener().dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menu.open).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menu.open).toBe(false);
  });

  it('s.menu.open = false で閉じる', async () => {
    const { app, menu, opener } = await mountMenu({ tag: 'button', children: ['A'] });
    opener().click();
    await opened();
    expect(app.querySelector('[role="menu"]:not([inert])')).not.toBeNull();
    expect(menu.open).toBe(true);

    menu.open = false;
    await flush();
    expect(app.querySelector('[role="menu"]:not([inert])')).toBeNull();
    expect(menu.open).toBe(false);
  });

  it('render で呼ばなくても描ける: 描くたびの仕事は renderPortal が行う (後から変えた項目も出る)', async () => {
    const { app, menu, opener } = await mountMenu({ tag: 'button', children: ['前の項目'] });
    menu.children = [{ tag: 'button', children: ['後の項目'] }];
    opener().click();
    await opened();
    expect(app.querySelector('[role="menuitem"]')!.textContent).toBe('後の項目');
  });
});

describe('createMenu: menu 項目の class 正規化 (2.0.0-alpha.2)', () => {
  it('配列形の class が握りつぶされず ric-menu__item と連結される', async () => {
    const { app, opener } = await mountMenu({ tag: 'button', class: ['foo', 'bar'], children: ['A'] });
    opener().click();
    await opened();

    const item = app.querySelector('[role="menuitem"]')!;
    expect(item.className).toContain('ric-menu__item');
    expect(item.className).toContain('foo');
    expect(item.className).toContain('bar');
  });

  it('真偽値マップ形の class も同様に連結される', async () => {
    const { app, opener } = await mountMenu({ tag: 'button', class: { active: true, hidden: false }, children: ['A'] });
    opener().click();
    await opened();

    const item = app.querySelector('[role="menuitem"]')!;
    expect(item.className).toContain('ric-menu__item');
    expect(item.className).toContain('active');
    expect(item.className).not.toContain('hidden');
  });
});

describe('createMenu: 矢印キーの行き先は、部品が項目にした物だけ', () => {
  // role の属性をやめて、部品が自分の要素をクラスで探すと、同じクラスを付けたアプリの要素を拾う (2.0.0-alpha.57)
  it('アプリが .ric-menu__item を付けた見出しや、項目の中の要素では止まらない', async () => {
    const { app, opener } = await mountMenu(
      { tag: 'div', role: 'presentation', class: 'ric-menu__item', id: 'heading', tabIndex: -1, children: ['見出し'] },
      { tag: 'button', id: 'a', children: [{ tag: 'span', class: 'ric-menu__item', tabIndex: -1, children: ['A'] }] },
      { tag: 'button', id: 'b', children: ['B'] },
    );
    opener().click();
    await opened();
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      seen.push(document.activeElement!.id);
    }
    expect(app.querySelectorAll('.ric-menu__item').length).toBe(4);
    expect(seen).toEqual(['a', 'b', 'a']);
  });
});

describe('createMenu: 幕のクラス', () => {
  it('overlay に .ric-menu__overlay が付く', async () => {
    const { app, opener } = await mountMenu();
    opener().click();
    await opened();

    expect(app.querySelector('.ric-menu__overlay')).not.toBeNull();
  });
});

describe('createMenu: openAt の入力検証', () => {
  it('不正な point は console.error して何もしない', async () => {
    setupApp();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const menu = place(handle, createMenu());
    menu.openAt(null as unknown as { x: number; y: number });
    menu.openAt({ x: Number.NaN, y: 1 });
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(menu.open).toBe(false);
    errorSpy.mockRestore();
  });

  it('有効な座標で開く', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    const menu = place(handle, createMenu());
    menu.openAt({ x: 10, y: 20 });
    await opened();
    expect(menu.open).toBe(true);
    expect(app.querySelector('[role="menu"]:not([inert])')).not.toBeNull();
  });
});
