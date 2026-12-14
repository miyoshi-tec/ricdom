// createPopover (設計書 §3.4 部品契約 + §5/付録 E a11y、§77)
// 実測位置 (below/above flip・横 clamp) は jsdom のレイアウト非対応のため
// tests/browser/ (実ブラウザ) で検証する。ここでは開閉・登録忘れの検知・排他制御 (host.app 単位) を確認する。
// 2.0.0-alpha.48 で開くボタン (trigger) を廃止し、createMenu と同じ openAt で開くようにした (設計書 §77)。
// 開くボタンと aria-expanded はアプリが書く。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import type { RicNode } from '../../src/types.js';
import { uiButton } from '../../src/ui/button.js';
import { createPopover } from '../../src/ui/popover.js';
import { createMenu } from '../../src/ui/menu.js';
import { flush, setupApp } from '../_helpers/dom.js';

// アプリが書く開くボタン (文書の使い方と同じ形) と、中身を渡して作った popover
const mountPopover = async (...content: RicNode[]) => {
  const app = setupApp();
  const handle = createApp('#app', { pop: createPopover(...content) }, (s) =>
    uiButton({ class: 'opener', 'aria-expanded': String(s.pop.open), onclick: (ev: MouseEvent) => s.pop.openAt(ev.currentTarget) }, 'Filter'),
  );
  await flush();
  const opener = (): HTMLButtonElement => app.querySelector('button.opener') as HTMLButtonElement;
  return { app, handle, pop: handle.pop, opener };
};

// 開いたあと、実測 (rAF) の 2 段階目まで待つ
const opened = async (): Promise<void> => {
  await flush();
  await flush();
};

const finishClose = (app: HTMLElement): void => (app.querySelector('.ric-dropdown__body') as unknown as { onanimationend: () => void }).onanimationend();

describe('createPopover: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない popover を直接呼ぶと console.error を出し null を返す', () => {
    const pop = createPopover();
    expect(pop()).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createPopover: 開閉 (openAt、2.0.0-alpha.48)', () => {
  it('ボタンから openAt で開き、本体が portal に現れる (role は持たない汎用 Popover)。aria-expanded はアプリが書いた値', async () => {
    const { app, pop, opener } = await mountPopover({ tag: 'span', children: ['中身'] });
    expect(opener().getAttribute('aria-expanded')).toBe('false');

    opener().click();
    await opened();

    expect(opener().getAttribute('aria-expanded')).toBe('true');
    const body = app.querySelector('.ric-dropdown__body');
    expect(body).not.toBeNull();
    expect(body!.textContent).toBe('中身');
    expect(body!.getAttribute('role')).toBeNull();
    expect(body!.getAttribute('data-ricdom-role')).toBe('dropdown'); // portal ルートの安定セレクタ
    expect(pop.open).toBe(true);
  });

  it('openAt(element): 同じボタンをもう一度押すと閉じ、そのボタンへフォーカスを戻す', async () => {
    const { app, pop, opener } = await mountPopover({ tag: 'button', id: 'inside', children: ['中のボタン'] });
    opener().click();
    await opened();
    expect(pop.open).toBe(true);
    (app.querySelector('#inside') as HTMLElement).focus(); // フォーカスは popover の中
    opener().click();
    expect(pop.open).toBe(false); // 閉じ始めたら false
    expect(document.activeElement).toBe(opener());
    finishClose(app);
    await flush();
    expect(app.querySelector('.ric-dropdown__body')).toBeNull();
    expect(opener().getAttribute('aria-expanded')).toBe('false');
    // もう一度押すと、また開く
    opener().click();
    expect(pop.open).toBe(true);
  });

  it('openAt(点) でも開く ({ x, y } / マウスのイベント)', async () => {
    const { app, pop } = await mountPopover('中身');
    pop.openAt({ x: 10, y: 20 });
    await opened();
    expect(pop.open).toBe(true);
    expect(app.querySelector('.ric-dropdown__body')!.textContent).toBe('中身');
  });

  it('s.pop.open = false で閉じる', async () => {
    const { app, pop, opener } = await mountPopover('中身');
    opener().click();
    await opened();
    expect(pop.open).toBe(true);

    pop.open = false;
    finishClose(app);
    await flush();
    expect(pop.open).toBe(false);
    expect(app.querySelector('.ric-dropdown__body')).toBeNull();
  });

  it('Esc で閉じ、開いたボタンへフォーカスを戻す', async () => {
    const { app, pop, opener } = await mountPopover('中身');
    opener().click();
    await opened();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(pop.open).toBe(false); // 閉じ始めたら false (2.0.0-alpha.43)。本体はアニメーションの間だけ残る
    expect(document.activeElement).toBe(opener());
    expect(app.querySelector('.ric-dropdown__body')).not.toBeNull();
    finishClose(app);
    await flush();
    expect(pop.open).toBe(false);
    expect(app.querySelector('.ric-dropdown__body')).toBeNull();
  });

  it('外側の pointerdown で閉じる。開いたボタンの上では閉じない', async () => {
    const { pop, opener } = await mountPopover('中身');
    opener().click();
    await opened();
    opener().dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(pop.open).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(pop.open).toBe(false);
  });

  it('overlay に data-ricdom-role="popup-overlay" が付く (createMenu と共有、2.0.0-alpha.2)', async () => {
    const { app, opener } = await mountPopover('中身');
    opener().click();
    await opened();

    expect(app.querySelector('.ric-popup__overlay')!.getAttribute('data-ricdom-role')).toBe('popup-overlay');
  });
});

describe('createPopover: 排他制御 (host.app 単位、menu と共有)', () => {
  it('同じ app 内で popover を開くと、開いていた menu が閉じる', async () => {
    const app = setupApp();
    const handle = createApp('#app', { pop: createPopover('中身'), menu: createMenu({ tag: 'button', children: ['項目'] }) }, (s) => [
      uiButton({ id: 'open-pop', onclick: (ev: MouseEvent) => s.pop.openAt(ev.currentTarget) }, 'P'),
      uiButton({ id: 'open-menu', onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget) }, 'M'),
    ]);
    await flush();

    (app.querySelector('#open-menu') as HTMLButtonElement).click(); // menu を開く
    await opened();
    expect(handle.menu.open).toBe(true);

    (app.querySelector('#open-pop') as HTMLButtonElement).click(); // popover を開く → menu が閉じ始める
    await opened();
    expect(handle.pop.open).toBe(true);
    expect(handle.menu.open).toBe(false);
    await new Promise((r) => setTimeout(r, 750)); // アニメーションが無くても、時間で片付く
    expect(app.querySelector('.ric-popup__body')).toBeNull();
  });

  it('別 app の popover は互いに影響しない', async () => {
    document.body.innerHTML = '<div id="appA"></div><div id="appB"></div>';
    const opener = (s: { pop: ReturnType<typeof createPopover> }, label: string) =>
      uiButton({ onclick: (ev: MouseEvent) => s.pop.openAt(ev.currentTarget) }, label);
    const handleA = createApp('#appA', { pop: createPopover('A') }, (s) => opener(s, 'A'));
    const handleB = createApp('#appB', { pop: createPopover('B') }, (s) => opener(s, 'B'));
    await flush();

    document.querySelector('#appA button')!.dispatchEvent(new Event('click', { bubbles: true }));
    await opened();
    document.querySelector('#appB button')!.dispatchEvent(new Event('click', { bubbles: true }));
    await opened();

    expect(handleA.pop.open).toBe(true);
    expect(handleB.pop.open).toBe(true); // 別 app なので閉じない
  });
});

describe('createPopover: dispose', () => {
  it('unmount 後は再度呼んでも描画されない', async () => {
    const { handle, pop } = await mountPopover('中身');
    handle.unmount();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(pop()).toBeNull();
    errorSpy.mockRestore();
  });
});
