// 状態を持つ部品を state の 1 段目に置けば登録される。
// 部品の状態は、part.props で読み、部品を呼んで変える: part({ open: true })。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createTabs } from '../../src/ui/tabs.js';
import { createSplitter } from '../../src/ui/splitter.js';
import { flush, setupApp } from '../_helpers/dom.js';

const dialogEl = (): Element | null => document.querySelector('[role="dialog"]');

afterEach(() => vi.restoreAllMocks());

describe('state に置いた部品は、登録される', () => {
  it('最初の state に置くだけで描ける', () => {
    setupApp();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp('#app', { dialog: createDialog({ title: '題', open: true }, '本文') }, (s) => ({ tag: 'div', children: [s.dialog()] }));
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('本文');
    expect(errors).not.toHaveBeenCalled();
  });

  it('あとから代入した部品も登録される', () => {
    setupApp();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp('#app', {} as { dialog?: ReturnType<typeof createDialog> }, (s) => ({ tag: 'div', children: [s.dialog ? s.dialog() : null] }));
    app.dialog = createDialog({ title: '題', open: true }, '本文');
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('本文');
    expect(errors).not.toHaveBeenCalled();
  });

  it('同じキーに別の部品を代入すると、前の部品は破棄される', () => {
    setupApp();
    const first = createDialog({ title: '前' }, '前の本文');
    const dispose = vi.spyOn(first, 'dispose');
    const app = createApp('#app', { dialog: first }, (s) => ({ tag: 'div', children: [s.dialog()] }));
    app.dialog = createDialog({ title: '後' }, '後の本文');
    expect(dispose).toHaveBeenCalledTimes(1);
    app.dialog({ open: true });
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('後の本文');
  });

  it('同じ部品を同じキーに代入し直しても、破棄されない', () => {
    setupApp();
    const dialog = createDialog({ title: '題', open: true }, '本文');
    const dispose = vi.spyOn(dialog, 'dispose');
    const app = createApp('#app', { dialog }, (s) => ({ tag: 'div', children: [s.dialog()] }));
    app.dialog = dialog;
    app.renderNow();
    expect(dispose).not.toHaveBeenCalled();
    expect(dialogEl()).not.toBeNull();
  });

  it('キーを消すと破棄される。unmount でも破棄される', () => {
    setupApp();
    const a = createDialog();
    const b = createTabs({ items: [] });
    const disposeA = vi.spyOn(a, 'dispose');
    const disposeB = vi.spyOn(b, 'dispose');
    const app = createApp('#app', { a, b } as { a?: typeof a; b: typeof b }, () => ({ tag: 'div' }));
    delete app.a;
    expect(disposeA).toHaveBeenCalledTimes(1);
    app.unmount();
    expect(disposeB).toHaveBeenCalledTimes(1);
  });
});

describe('置き場所の誤りは、黙って動かないのではなく、エラーになる', () => {
  it('2 段目に置いた部品を描くと、エラーを 1 回出して何も描かない', () => {
    setupApp();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp('#app', { page: { dialog: createDialog({ title: '題', open: true }, '本文') } }, (s) => ({ tag: 'div', children: [s.page.dialog()] }));
    app.renderNow();
    app.renderNow();
    expect(dialogEl()).toBeNull();
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]![0])).toContain('Put it on the first level of the state');
  });

  it('描くたびに open を渡す形でも、同じエラーになる', () => {
    setupApp();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dialog = createDialog();
    createApp('#app', { shown: true }, (s) => ({ tag: 'div', children: [dialog({ title: '題', open: s.shown }, '本文')] })).renderNow();
    expect(dialogEl()).toBeNull();
    expect(errors).toHaveBeenCalledTimes(1);
  });

  it('render の中で作った部品は、エラーになる', () => {
    setupApp();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    createApp('#app', {}, () => ({ tag: 'div', children: [createDialog({ title: '題', open: true }, '本文')()] })).renderNow();
    expect(dialogEl()).toBeNull();
    expect(errors).toHaveBeenCalled();
  });

  it('1 つの部品を 2 つのアプリに置くと、エラーになる', () => {
    document.body.innerHTML = '<div id="one"></div><div id="two"></div>';
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dialog = createDialog();
    createApp('#one', { dialog }, () => ({ tag: 'div' }));
    createApp('#two', { dialog }, () => ({ tag: 'div' }));
    expect(errors.mock.calls.some((c) => String(c[0]).includes('in two apps'))).toBe(true);
  });
});

describe('部品の状態は、props で読み、部品を呼んで変える', () => {
  it('s.dialog({ open: true }) で開き、部品が自分で閉じたときも s.dialog.props.open に出て、描き直す', async () => {
    setupApp();
    let draws = 0;
    const app = createApp('#app', { dialog: createDialog() }, (s) => {
      draws += 1;
      return { tag: 'div', children: [{ tag: 'span', id: 'label', children: [s.dialog.props.open ? '開' : '閉'] }, s.dialog({ title: '題' }, '本文')] };
    });
    expect(app.dialog.props.open).toBe(false);
    app.dialog({ open: true });
    app.renderNow();
    expect(dialogEl()).not.toBeNull();
    expect(document.getElementById('label')!.textContent).toBe('開');

    const before = draws;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); // 部品の中からの変更
    expect(app.dialog.props.open).toBe(false);
    await flush(300);
    expect(draws).toBeGreaterThan(before);
    expect(document.getElementById('label')!.textContent).toBe('閉');
  });

  it('描くたびに open を渡しているときも、render の外での変更は onOpenChange に届く', () => {
    setupApp();
    const seen: unknown[] = [];
    const app = createApp('#app', { shown: false, dialog: createDialog() }, (s) => ({
      tag: 'div',
      children: [s.dialog({ title: '題', open: s.shown, onOpenChange: (next, { reason }) => { seen.push([next, reason]); s.shown = next; } }, '本文')],
    }));
    app.dialog({ open: true });
    expect(seen).toEqual([[true, 'api']]);
    app.renderNow();
    expect(dialogEl()).not.toBeNull();
  });

  it('tabs の value と splitter の size・open も同じ形', () => {
    setupApp();
    const items = [{ key: 'a', label: 'A', children: 'body a' }, { key: 'b', label: 'B', children: 'body b' }];
    const app = createApp('#app', { tabs: createTabs({ items, value: 'b' }), split: createSplitter({ side: 'side', size: 300 }, 'main') }, (s) => ({
      tag: 'div',
      children: [s.tabs(), s.split()],
    }));
    app.renderNow();
    expect(app.tabs.props.value).toBe('b');
    expect(document.querySelector('[role="tabpanel"]')!.textContent).toBe('body b');
    app.tabs({ value: 'a' });
    app.renderNow();
    expect(app.tabs.props.value).toBe('a');
    expect(document.querySelector('[role="tabpanel"]')!.textContent).toBe('body a');

    expect(app.split.props.size).toBe(300);
    expect(app.split.props.open).toBe(true); // 渡していない値は、最初の描画で既定に決まる
    app.split({ size: 200 });
    app.split({ open: false });
    app.renderNow();
    expect(app.split.props.size).toBe(200);
    expect(app.split.props.open).toBe(false);
    expect(document.querySelector('.ric-splitter')!.className).toContain('ric-splitter--collapsed');
  });

  it('部品に無い名前へ代入すると、エラーを出して何も変えない (part.open = true とは書けない)', () => {
    setupApp();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp('#app', { dialog: createDialog({ title: '題' }, '本文') }, (s) => ({ tag: 'div', children: [s.dialog()] }));
    (app.dialog as unknown as { open: boolean }).open = true;
    app.renderNow();
    expect(dialogEl()).toBeNull();
    expect((app.dialog as unknown as { open?: boolean }).open).toBeUndefined();
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]![0])).toContain('dialog.open does not exist');
  });
});
