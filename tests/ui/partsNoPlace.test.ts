// render の中で呼ぶのは、画面のその場所に何かが出る部品だけ (2.0.0-alpha.48、設計書 §77)。
// 画面に場所の無い部品 (dialog・menu・popover・toast・theme) は、render で呼ばなくても動く。
// 呼ぶと、開発用のビルドが「呼ばなくてよい」と 1 回だけ知らせる (動きは変わらない)。指定や子を渡して呼ぶと、
// 開発用と製品用の両方でエラーになり、何も変えない (callOutsideRender.test.ts)。
// その場所に出る部品は、名前に Ui が付く (createUiTabs など。alpha.47 までは createTabs など)。
// 開くボタン (trigger) は alpha.48 で廃止した。開くボタンはアプリが書き、dialog は s.dlg.open = true、
// menu と popover は s.key.openAt(ev.currentTarget) で開く。
// alpha.47 までは、dialog・popup は render で呼ばないと開かないか、中身が空で出た。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import * as mdEditorEntry from '../../src/mdEditor/index.js';
import { uiButton } from '../../src/ui/button.js';
import { createDialog } from '../../src/ui/dialog.js';
import * as uiEntry from '../../src/ui/index.js';
import { createPopover } from '../../src/ui/popover.js';
import { createMenu } from '../../src/ui/menu.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createTheme } from '../../src/ui/theme.js';
import { createToast } from '../../src/ui/toast.js';
import { captureConsole, type CapturedConsole } from '../_helpers/console.js';
import { flush, pressKey, setupApp, until } from '../_helpers/dom.js';

let warn: CapturedConsole;
const warnings = (): string[] => warn.messages();
const noPlace = (): string[] => warn.matching('has no place on the page');
beforeEach(() => {
  warn = captureConsole('warn');
});
afterEach(() => vi.restoreAllMocks());

const dialogEl = (): HTMLElement | null => document.querySelector('[role="dialog"]:not([inert])');
const text = (sel: string): string => document.querySelector(sel)?.textContent ?? '';

describe('dialog は、render で呼ばなくても動く', () => {
  it('開く・閉じる。指定と中身の関数は、描くたびに今の state で呼ばれる', async () => {
    setupApp();
    const app = createApp(
      '#app',
      { name: 'a', dlg: createDialog({ title: (s: { name: string }) => `T-${s.name}` }, (s: { name: string }) => `B-${s.name}`) },
      () => 'page',
    );
    await flush();
    expect(dialogEl()).toBeNull();
    app.dlg.open = true;
    await flush();
    expect(dialogEl()).not.toBeNull();
    expect(text('.ric-dialog__title')).toBe('T-a');
    expect(text('.ric-dialog__body')).toBe('B-a');
    app.name = 'b';
    await flush();
    expect(text('.ric-dialog__title')).toBe('T-b');
    expect(text('.ric-dialog__body')).toBe('B-b');
    app.dlg.open = false;
    await until(() => dialogEl() === null, 'dialog が閉じる');
    expect(dialogEl()).toBeNull();
    expect(noPlace()).toEqual([]);
  });

  it('Esc で閉じ、onOpenChange に reason: escape で知らせる', async () => {
    setupApp();
    const seen: unknown[] = [];
    const app = createApp('#app', { dlg: createDialog({ title: 't', onOpenChange: (next: boolean, d: { reason: string }) => seen.push([next, d.reason]) }, 'body') }, () => 'page');
    app.dlg.open = true;
    await flush();
    pressKey(document, 'Escape');
    await flush();
    expect(app.dlg.open).toBe(false);
    expect(seen).toEqual([[true, 'api'], [false, 'escape']]);
  });

  it('作るときに open: true なら、最初の描画から開いている', async () => {
    setupApp();
    createApp('#app', { dlg: createDialog({ title: 't', open: true }, 'body') }, () => 'page');
    await flush();
    expect(dialogEl()).not.toBeNull();
  });

  it('アプリが値を持つ形 (open を関数で渡す) も、呼ばずに開閉できる', async () => {
    setupApp();
    const app = createApp(
      '#app',
      { show: false, dlg: createDialog({ title: 't', open: (s: { show: boolean }) => s.show, onOpenChange: (next: boolean) => { app.show = next; } }, 'body') },
      () => 'page',
    );
    app.show = true;
    await flush();
    expect(dialogEl()).not.toBeNull();
    app.show = false;
    await until(() => dialogEl() === null, 'dialog が閉じる');
    expect(dialogEl()).toBeNull();
  });

  it('開いている間だけ呼ぶ書き方 (s.show ? s.dlg() : null) でも、閉じられる', async () => {
    // alpha.47 までは、描くのをやめると閉じる処理が始まらず、画面に残った
    setupApp();
    const app = createApp(
      '#app',
      { show: false, dlg: createDialog({ title: 't', open: (s: { show: boolean }) => s.show, onOpenChange: (next: boolean) => { app.show = next; } }, 'body') },
      (s) => ['x', s.show ? s.dlg() : null],
    );
    app.show = true;
    await flush();
    expect(dialogEl()).not.toBeNull();
    app.show = false;
    await until(() => dialogEl() === null, 'dialog が閉じる');
    expect(dialogEl()).toBeNull();
  });
});

describe('menu と popover は、render で呼ばなくても openAt で開ける', () => {
  it('作るときに渡した中身が出る。関数なら今の state で', async () => {
    setupApp();
    const app = createApp(
      '#app',
      { items: ['a', 'b'], menu: createMenu((s: { items: string[] }) => s.items.map((t) => ({ tag: 'button', key: t, children: [t] }))) },
      () => 'page',
    );
    await flush();
    app.menu.openAt({ x: 10, y: 10 });
    await flush();
    expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(2);
    app.items = [];
    await flush();
    expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(0);
    expect(noPlace()).toEqual([]);
  });

  it('popover も同じ: 作るときに渡した中身が、今の state で出る', async () => {
    setupApp();
    const app = createApp('#app', { n: 1, pop: createPopover((s: { n: number }) => `N-${s.n}`) }, () => 'page');
    await flush();
    app.pop.openAt({ x: 10, y: 10 });
    await flush();
    expect(text('.ric-popover:not([inert])')).toBe('N-1');
    app.n = 2;
    await flush();
    expect(text('.ric-popover:not([inert])')).toBe('N-2');
    expect(noPlace()).toEqual([]);
  });
});

describe('menu と popover の open = true は何もせず、知らせる (開く場所が要る)', () => {
  const cases = [
    ['createMenu', createMenu, '[role="menu"]:not([inert])'],
    ['createPopover', createPopover, '.ric-popover:not([inert])'],
  ] as const;

  it.each(cases)('%s: open = true では開かない。アプリのボタンの openAt(ボタン) で開き、同じボタンでもう一度で閉じる', async (name, create, bodySelector) => {
    const root = setupApp();
    const app = createApp('#app', { m: create('ITEM') }, (s) =>
      uiButton({ class: 'opener', 'aria-expanded': String(s.m.open), onclick: (ev: MouseEvent) => s.m.openAt(ev.currentTarget) }, 'open'),
    );
    await flush();
    app.m.open = true;
    await flush();
    expect(app.m.open).toBe(false);
    expect(document.querySelector(bodySelector)).toBeNull();
    expect(warnings()).toContain(`ricdom: ${name}() opens at a place: use s.key.openAt(element) or s.key.openAt({ x, y }). open = true does nothing.`);

    const opener = (): HTMLButtonElement => root.querySelector('button.opener') as HTMLButtonElement;
    opener().click();
    await flush();
    expect(app.m.open).toBe(true);
    expect(text(bodySelector)).toBe('ITEM');
    expect(opener().getAttribute('aria-expanded')).toBe('true');
    opener().click();
    expect(app.m.open).toBe(false);
    expect(document.activeElement).toBe(opener()); // 閉じたら、開いたボタンへフォーカスを戻す
  });

  it.each(cases)('%s: 開いているときの open = true は、何も変えず知らせもしない', async (_name, create) => {
    setupApp();
    const app = createApp('#app', { m: create('ITEM') }, () => 'page');
    app.m.openAt({ x: 1, y: 1 });
    app.m.open = true;
    expect(app.m.open).toBe(true);
    expect(warnings().filter((w) => w.includes('opens at a place'))).toEqual([]);
  });
});

describe('trigger は 2.0.0-alpha.48 で廃止: 渡すと知らない名前として知らせ、何も描かない', () => {
  it.each([
    ['createDialog', () => createDialog({ trigger: 'OPEN' } as never)],
    ['createMenu', () => createMenu({ trigger: 'OPEN' } as never)],
    ['createPopover', () => createPopover({ trigger: 'OPEN' } as never)],
  ] as const)('%s', async (name, make) => {
    const root = setupApp();
    createApp('#app', { part: make() }, () => 'page');
    await flush();
    expect(warnings().some((w) => w.startsWith(`ricdom: ${name} has no prop "trigger". Available: `))).toBe(true);
    // アプリの木 (portal の外) にボタンは無い。閉じた dialog は portal に inert で描かれている (2.0.0-alpha.53)
    expect(Array.from(root.querySelectorAll('button')).filter((b) => !b.closest('[data-ricdom-role="portal"]'))).toEqual([]);
    expect(root.textContent).not.toContain('OPEN');
  });
});

describe('画面に場所の無い部品を render で呼ぶと、開発用のビルドが 1 回だけ知らせる', () => {
  it('dialog', async () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: 't' }, 'body') }, (s) => s.dlg());
    app.renderNow();
    app.renderNow();
    expect(noPlace()).toHaveLength(1);
    expect(noPlace()[0]).toContain('createDialog');
    app.dlg.open = true; // 動きは変わらない
    await flush();
    expect(dialogEl()).not.toBeNull();
  });

  it('menu と popover', () => {
    setupApp();
    createApp('#app', { menu: createMenu('item'), pop: createPopover('body') }, (s) => [s.menu(), s.pop()]);
    expect(noPlace()).toHaveLength(2);
    expect(noPlace()[0]).toMatch(/^ricdom: render calls a createMenu\(\) component that has no place on the page\./);
    expect(noPlace()[1]).toMatch(/^ricdom: render calls a createPopover\(\) component that has no place on the page\./);
  });

  it('その場所に出る部品 (createUi…) は、render で呼んでも知らせない', () => {
    setupApp();
    createApp('#app', { tabs: createUiTabs({ items: [{ key: 'a', label: 'A', children: 'x' }] }) }, (s) => s.tabs());
    expect(document.querySelector('[role="tab"]')).not.toBeNull();
    expect(noPlace()).toEqual([]);
  });

  it('toast と theme', () => {
    setupApp();
    createApp('#app', { toast: createToast(), theme: createTheme({ palette: 'dark' }) }, (s) => [s.toast(), s.theme()]);
    expect(noPlace().filter((w) => w.includes('createToast'))).toHaveLength(1);
    expect(noPlace().filter((w) => w.includes('createTheme'))).toHaveLength(1);
  });

  it('render の外で指定を変えるのは、描くことではない (知らせない)', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: 't' }, 'body'), theme: createTheme({ palette: 'dark' }) }, () => 'page');
    app.dlg.title = 'u';
    app.theme.palette = 'light';
    expect(app.dlg.title).toBe('u');
    expect(noPlace()).toEqual([]);
  });
});

describe('部品の名前 (2.0.0-alpha.48): その場所に出る部品は createUi…、場所の無い部品は create…', () => {
  const NOW = ['createMenu', 'createPopover', 'createUiTabs', 'createUiAccordion', 'createUiCollapseBox', 'createUiSplitter', 'createUiScrollPane', 'createUiTweakPanel', 'createUiTooltip', 'createDialog', 'createToast', 'createTheme'];
  // 前の名前 (createPopup・createTabs など) を出していないことは tests/removedNames.test.ts が見る

  it.each(NOW)('ricdom/ui は %s を出す', (name) => {
    expect(typeof (uiEntry as Record<string, unknown>)[name]).toBe('function');
  });

  it('ricdom/md-editor は createUiMdEditor を出す', () => {
    expect(typeof mdEditorEntry.createUiMdEditor).toBe('function');
  });
});
