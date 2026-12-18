// render の外で部品を呼んで変える書き方 (`s.dlg({ open: true })`) は廃止予定 (2.0.0-alpha.50)。
// 2.0.0-alpha.51 から、開発用のビルドが部品ごとに 1 回知らせる。動きは変わらない。2.0.0 で削除する。
// 変えるときは代入: `s.dlg.open = true`、`Object.assign(s.dlg, { … })`、`s.dlg.children = […]`。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createTheme } from '../../src/ui/theme.js';
import { CALL_TO_CHANGE, captureConsole } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';

type AnyFn = (...args: unknown[]) => unknown;
const dialogEl = (): Element | null => document.querySelector('[role="dialog"]');

afterEach(() => vi.restoreAllMocks());

describe('開発用のビルド: 呼んで変えると知らせる', () => {
  it('s.dlg({ open: true }): 1 回知らせて、今までどおり開く。書き直し方は代入', async () => {
    setupApp();
    const warn = captureConsole('warn');
    const app = createApp('#app', { dlg: createDialog({ title: '題' }, '本文') }, () => null);
    (app.dlg as unknown as AnyFn)({ open: true });
    await flush();
    expect(dialogEl()).not.toBeNull();
    expect(warn.messages()).toEqual([
      'ricdom: a createDialog() component was called outside render to change it. This form is deprecated and 2.0.0 removes it. Assign instead: s.key.open = …',
    ]);
  });

  it('同じ部品は 1 回だけ。別の部品は、それぞれ 1 回', () => {
    setupApp();
    const warn = captureConsole('warn');
    const app = createApp('#app', { a: createDialog(), b: createDialog() }, () => null);
    (app.a as unknown as AnyFn)({ open: true });
    (app.a as unknown as AnyFn)({ open: false });
    (app.b as unknown as AnyFn)({ open: true });
    expect(warn.matching(CALL_TO_CHANGE)).toHaveLength(2);
  });

  it('指定が 2 つ以上なら Object.assign、子なら children への代入を案内する', () => {
    setupApp();
    const warn = captureConsole('warn');
    const app = createApp('#app', { a: createDialog(), b: createDialog(), c: createDialog() }, () => null);
    (app.a as unknown as AnyFn)({ title: '題', open: true });
    (app.b as unknown as AnyFn)('本文');
    (app.c as unknown as AnyFn)({ open: true }, '本文');
    expect(warn.messages().map((m) => m.split('Assign instead: ')[1])).toEqual([
      'Object.assign(s.key, { title: …, open: … })',
      's.key.children = […]',
      'Object.assign(s.key, { open: …, children: […] })',
    ]);
  });

  it('アプリに置いていない部品は、render の中か外か分からないので、この知らせは出さない (置いていないことを知らせる)', () => {
    const warn = captureConsole('warn');
    const error = captureConsole('error');
    const tabs = createUiTabs({ items: [{ key: 'a', label: 'A' }] });
    (tabs as unknown as AnyFn)({ value: 'a' });
    expect(tabs.value).toBe('a');
    expect(warn.messages()).toEqual([]);
    expect(error.said('is not registered with an app')).toBe(true);
  });

  it('createTheme も同じ', () => {
    setupApp();
    const warn = captureConsole('warn');
    const app = createApp('#app', { theme: createTheme({ palette: 'light' }) }, () => null);
    (app.theme as unknown as AnyFn)({ palette: 'dark' });
    expect(app.theme.palette).toBe('dark');
    expect(warn.matching(CALL_TO_CHANGE)).toEqual([
      'ricdom: a createTheme() component was called outside render to change it. This form is deprecated and 2.0.0 removes it. Assign instead: s.key.palette = …',
    ]);
  });
});

describe('知らせない書き方', () => {
  it('代入・Object.assign・children への代入・delete', async () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '題', width: 300 }, '本文') }, () => null);
    app.dlg.open = true;
    Object.assign(app.dlg, { title: '別の題', open: true });
    app.dlg.children = ['別の本文'];
    delete app.dlg.width;
    await flush();
    expect(dialogEl()?.textContent).toContain('別の本文');
  }); // 受け取っていない console 出力があれば、ここで落ちる (tests/_helpers/setupUnit.ts)

  it('作るとき (createUiTabs({ … })) と、render の中で描くとき (s.tabs()・s.tabs({ … }))', async () => {
    setupApp();
    const items = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }];
    const app = createApp('#app', { pick: 'a', tabs: createUiTabs({ items }) }, (s) => s.tabs({ value: s.pick }));
    app.pick = 'b';
    await flush();
    expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('B');
  });

  it('render の外で、何も渡さずに呼ぶ (変える物が無い)', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog() }, () => null);
    (app.dlg as unknown as AnyFn)();
  });
});

describe('本番用のビルド', () => {
  it('知らせない。動きは同じ', async () => {
    vi.stubEnv('NODE_ENV', 'production'); // テストのあとに tests/_helpers/setupUnit.ts が元に戻す
    setupApp();
    const warn = captureConsole('warn');
    const app = createApp('#app', { dlg: createDialog({ title: '題' }, '本文') }, () => null);
    (app.dlg as unknown as AnyFn)({ open: true });
    await flush();
    expect(dialogEl()).not.toBeNull();
    expect(warn.messages()).toEqual([]);
  });
});
