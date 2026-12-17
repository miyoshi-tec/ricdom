// 状態を持つ部品を state の 1 段目に置けば登録される。
// 部品の状態は、部品のプロパティで読み (s.dialog.open)、代入するか部品を呼んで変える: s.dialog.open = true / s.dialog({ open: true })。
// dialog は画面に場所の無い部品なので、render では呼ばない (2.0.0-alpha.48、tests/ui/partsNoPlace.test.ts)。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, pressKey, setupApp } from '../_helpers/dom.js';

const dialogEl = (): Element | null => document.querySelector('[role="dialog"]');

afterEach(() => vi.restoreAllMocks());

describe('state に置いた部品は、登録される', () => {
  it('最初の state に置くだけで描ける', () => {
    setupApp();
    const app = createApp('#app', { dialog: createDialog({ title: '題', open: true }, '本文') }, () => ({ tag: 'div' }));
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('本文'); // エラーも警告も出ない (出れば setupUnit.ts が落とす)
  });

  it('あとから代入した部品も登録される', () => {
    setupApp();
    const app = createApp('#app', {} as { dialog?: ReturnType<typeof createDialog> }, () => ({ tag: 'div' }));
    app.dialog = createDialog({ title: '題', open: true }, '本文');
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('本文');
  });

  it('同じキーに別の部品を代入すると、前の部品は破棄される', () => {
    setupApp();
    const first = createDialog({ title: '前' }, '前の本文');
    const dispose = vi.spyOn(first, 'dispose');
    const app = createApp('#app', { dialog: first }, () => ({ tag: 'div' }));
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
    const app = createApp('#app', { dialog }, () => ({ tag: 'div' }));
    app.dialog = dialog;
    app.renderNow();
    expect(dispose).not.toHaveBeenCalled();
    expect(dialogEl()).not.toBeNull();
  });

  it('キーを消すと破棄される。unmount でも破棄される', () => {
    setupApp();
    const a = createDialog();
    const b = createUiTabs({ items: [] });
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
    const errors = captureConsole('error');
    const app = createApp('#app', { page: { dialog: createDialog({ title: '題', open: true }, '本文') } }, (s) => ({ tag: 'div', children: [s.page.dialog()] }));
    app.renderNow();
    app.renderNow();
    expect(dialogEl()).toBeNull();
    expect(errors.messages().length).toBe(1);
    expect(errors.messages()[0]).toContain('Put it on the first level of the state');
  });

  it('描くたびに open を渡す形でも、同じエラーになる', () => {
    setupApp();
    const errors = captureConsole('error');
    const dialog = createDialog();
    createApp('#app', { shown: true }, (s) => ({ tag: 'div', children: [dialog({ title: '題', open: s.shown }, '本文')] })).renderNow();
    expect(dialogEl()).toBeNull();
    expect(errors.messages().length).toBe(1);
    expect(errors.said('is not registered with an app')).toBe(true);
  });

  it('render の中で作った部品は、エラーになる', () => {
    setupApp();
    const errors = captureConsole('error');
    createApp('#app', {}, () => ({ tag: 'div', children: [createDialog({ title: '題', open: true }, '本文')()] })).renderNow();
    expect(dialogEl()).toBeNull();
    expect(errors.said('is not registered with an app')).toBe(true);
  });

  it('1 つの部品を 2 つのアプリに置くと、エラーになる', () => {
    document.body.innerHTML = '<div id="one"></div><div id="two"></div>';
    const errors = captureConsole('error');
    const dialog = createDialog();
    createApp('#one', { dialog }, () => ({ tag: 'div' }));
    createApp('#two', { dialog }, () => ({ tag: 'div' }));
    expect(errors.said('in two apps')).toBe(true);
  });
});

describe('部品の状態は、プロパティで読み、部品を呼ぶか代入して変える', () => {
  it('s.dialog({ open: true }) で開き、部品が自分で閉じたときも s.dialog.open に出て、描き直す', async () => {
    setupApp();
    let draws = 0;
    const app = createApp('#app', { dialog: createDialog({ title: '題' }, '本文') }, (s) => {
      draws += 1;
      return { tag: 'div', children: [{ tag: 'span', id: 'label', children: [s.dialog.open ? '開' : '閉'] }] };
    });
    expect(app.dialog.open).toBe(false);
    app.dialog({ open: true });
    app.renderNow();
    expect(dialogEl()).not.toBeNull();
    expect(document.getElementById('label')!.textContent).toBe('開');

    const before = draws;
    pressKey(document, 'Escape'); // 部品の中からの変更
    expect(app.dialog.open).toBe(false);
    await flush(300);
    expect(draws).toBeGreaterThan(before);
    expect(document.getElementById('label')!.textContent).toBe('閉');
  });

  it('tabs の value と splitter の size・open も同じ形', () => {
    setupApp();
    const items = [{ key: 'a', label: 'A', children: 'body a' }, { key: 'b', label: 'B', children: 'body b' }];
    const app = createApp('#app', { tabs: createUiTabs({ items, value: 'b' }), split: createUiSplitter({ side: 'side', size: 300 }, 'main') }, (s) => ({
      tag: 'div',
      children: [s.tabs(), s.split()],
    }));
    app.renderNow();
    expect(app.tabs.value).toBe('b');
    expect(document.querySelector('[role="tabpanel"]')!.textContent).toBe('body b');
    app.tabs({ value: 'a' });
    app.renderNow();
    expect(app.tabs.value).toBe('a');
    expect(document.querySelector('[role="tabpanel"]')!.textContent).toBe('body a');

    expect(app.split.size).toBe(300);
    expect(app.split.open).toBe(true); // 渡していない値は、最初の描画で既定に決まる
    app.split({ size: 200 });
    app.split({ open: false });
    app.renderNow();
    expect(app.split.size).toBe(200);
    expect(app.split.open).toBe(false);
    expect(document.querySelector('.ric-splitter')!.className).toContain('ric-splitter--collapsed');
  });

  it('指定はプロパティに代入しても変わる (part.open = true は part({ open: true }) と同じ、§72)', () => {
    setupApp();
    const app = createApp('#app', { dialog: createDialog({ title: '題' }, '本文') }, () => ({ tag: 'div' }));
    app.dialog.open = true;
    app.renderNow();
    expect(dialogEl()).not.toBeNull();
    expect(app.dialog.open).toBe(true);
  });
});
