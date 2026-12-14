// render の中で呼ぶのは、画面のその場所に何かが出る部品だけ (2.0.0-alpha.48、設計書 §77)。
// 画面に場所の無い部品 (開くボタンの無い dialog・popup、toast、theme) は、render で呼ばなくても動く。
// 呼ぶと、開発用のビルドが「呼ばなくてよい」と 1 回だけ知らせる (動きは変わらない)。
// alpha.47 までは、dialog・popup は render で呼ばないと開かないか、中身が空で出た。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createDropdown } from '../../src/ui/dropdown.js';
import { createPopup } from '../../src/ui/popup.js';
import { createTheme } from '../../src/ui/theme.js';
import { createToast } from '../../src/ui/toast.js';
import { flush, setupApp } from '../_helpers/dom.js';

let warn: ReturnType<typeof vi.spyOn>;
const warnings = (): string[] => warn.mock.calls.map((c) => String(c[0]));
const noPlace = (): string[] => warnings().filter((w) => w.includes('has no place on the page'));
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const dialogEl = (): HTMLElement | null => document.querySelector('[role="dialog"]');
const text = (sel: string): string => document.querySelector(sel)?.textContent ?? '';

describe('開くボタンの無い dialog は、render で呼ばなくても動く', () => {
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
    await flush(800); // 閉じるアニメーションのバックストップ (700ms) より後
    expect(dialogEl()).toBeNull();
    expect(noPlace()).toEqual([]);
  });

  it('Esc で閉じ、onOpenChange に reason: escape で知らせる', async () => {
    setupApp();
    const seen: unknown[] = [];
    const app = createApp('#app', { dlg: createDialog({ title: 't', onOpenChange: (next: boolean, d: { reason: string }) => seen.push([next, d.reason]) }, 'body') }, () => 'page');
    app.dlg.open = true;
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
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
    await flush(800);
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
    await flush(800);
    expect(dialogEl()).toBeNull();
  });
});

describe('開くボタンの無い popup は、render で呼ばなくても openAt で開ける', () => {
  it('作るときに渡した中身が出る。関数なら今の state で', async () => {
    setupApp();
    const app = createApp(
      '#app',
      { items: ['a', 'b'], menu: createPopup((s: { items: string[] }) => s.items.map((t) => ({ tag: 'button', key: t, children: [t] }))) },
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
});

describe('開くボタンのある部品は、ボタンを出す場所で呼ぶ', () => {
  it('dialog・popup・dropdown を描いても、「呼ばなくてよい」は出ない', async () => {
    setupApp();
    const app = createApp(
      '#app',
      { dlg: createDialog({ trigger: 'O', title: 't' }, 'body'), menu: createPopup({ trigger: 'M' }, 'item'), dd: createDropdown({ trigger: 'D' }, 'body') },
      (s) => [s.dlg(), s.menu(), s.dd()],
    );
    await flush();
    app.dlg.open = true;
    await flush();
    app.menu.open = true;
    await flush();
    expect(document.querySelector('[data-ricdom-role="dialog-trigger"]')).not.toBeNull();
    expect(noPlace()).toEqual([]);
  });

  it('開いたまま、開くボタンを描くのをやめても、中身はそのまま出ている (警告も無い)', async () => {
    setupApp();
    const app = createApp('#app', { shown: true, dd: createDropdown({ trigger: 'D' }, 'BODY') }, (s) => (s.shown ? s.dd() : 'other'));
    await flush();
    app.dd.open = true;
    await flush();
    expect(text('.ric-dropdown__body')).toBe('BODY');
    app.shown = false;
    await flush();
    expect(text('.ric-dropdown__body')).toBe('BODY');
    expect(warnings().filter((w) => w.includes('ricdom:'))).toEqual([]);
  });
});

describe('画面に場所の無い部品を render で呼ぶと、開発用のビルドが 1 回だけ知らせる', () => {
  it('開くボタンの無い dialog', async () => {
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

  it('開くボタンの無い popup', () => {
    setupApp();
    createApp('#app', { menu: createPopup('item') }, (s) => s.menu());
    expect(noPlace()).toHaveLength(1);
    expect(noPlace()[0]).toContain('createPopup');
  });

  it('toast と theme', () => {
    setupApp();
    createApp('#app', { toast: createToast(), theme: createTheme({ palette: 'dark' }) }, (s) => [s.toast(), s.theme()]);
    expect(noPlace().filter((w) => w.includes('createToast'))).toHaveLength(1);
    expect(noPlace().filter((w) => w.includes('createTheme'))).toHaveLength(1);
  });

  it('render の外で呼ぶのは、指定を変えること (知らせない)', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: 't' }, 'body'), theme: createTheme({ palette: 'dark' }) }, () => 'page');
    app.dlg({ title: 'u' });
    app.theme({ palette: 'light' });
    expect(app.dlg.title).toBe('u');
    expect(noPlace()).toEqual([]);
  });
});
