// 呼ぶ = 描く、代入 = 変える (2.0.0-alpha.57、設計書 §80)。描く所でない所で、指定や子を渡して部品を呼んだら、
// 開発用と製品用の両方のビルドで console.error を出し、何も変えない。
//   - render の外: 呼ぶたびに知らせる
//   - render の中で、画面に場所の無い部品 (dialog・menu・popover・toast・theme): 描くたびに通るので、部品ごとに 1 回
// 何も渡さない呼び出しでは、エラーは出ない (render の外では何も起きない。render の中の場所の無い部品は partsNoPlace.test.ts)。
// alpha.56 までは、render の外で呼ぶと値が変わり (alpha.51 から開発用の警告つき)、場所の無い部品に render で渡した指定は残った。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';

type AnyFn = (...args: unknown[]) => unknown;
const { createDialog, createUiTabs } = ui;
const items = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }];
const child = { tag: 'b', children: ['子'] };
// [名前, 作る関数, 作るときの指定, 渡す指定]。属性を素通しする部品 (scrollPane・mdEditor) も同じ
const PARTS: [string, AnyFn, object, object][] = ([
  ['createDialog', ui.createDialog, {}, { open: true, title: 't' }],
  ['createMenu', ui.createMenu, {}, { closeOnSelect: false }],
  ['createPopover', ui.createPopover, {}, { onOpenChange: () => {} }],
  ['createToast', ui.createToast, {}, { closeLabel: 'x' }],
  ['createTheme', ui.createTheme, { palette: 'light' }, { palette: 'dark' }],
  ['createUiTabs', ui.createUiTabs, { items }, { value: 'b' }],
  ['createUiAccordion', ui.createUiAccordion, { items }, { value: ['b'] }],
  ['createUiCollapseBox', ui.createUiCollapseBox, {}, { open: true }],
  ['createUiSplitter', ui.createUiSplitter, {}, { open: false }],
  ['createUiScrollPane', ui.createUiScrollPane, {}, { class: 'x' }],
  ['createUiTooltip', ui.createUiTooltip, {}, { content: 'c' }],
  ['createUiTweakPanel', ui.createUiTweakPanel, { data: {} }, { title: 't' }],
  ['createUiMdEditor', createUiMdEditor, {}, { value: 'v' }],
] as [string, unknown, object, object][]).map(([n, f, a, b]) => [n, f as AnyFn, a, b]);
const PLACELESS = PARTS.filter(([n]) => !n.startsWith('createUi'));

const OUTSIDE = (name: string): string => `ricdom: a ${name}() component was called with props or children outside render. Nothing changes. To change it, assign: s.key.prop = …`;
const NO_PLACE = (name: string): string => `ricdom: a ${name}() component was called with props or children in render, but it has no place on the page. Nothing changes. To change it, assign: s.key.prop = …`;

afterEach(() => vi.restoreAllMocks());

it('前提: 全部の部品を並べている', () => {
  expect(PARTS.map(([n]) => n).sort()).toEqual(Object.keys({ ...ui, createUiMdEditor }).filter((n) => /^create[A-Z]/.test(n)).sort());
});

describe.each([['開発用', 'test'], ['製品用', 'production']] as const)('%sのビルド', (_build, env) => {
  const start = () => {
    vi.stubEnv('NODE_ENV', env); // テストのあとに tests/_helpers/setupUnit.ts が元に戻す
    setupApp();
    return { error: captureConsole('error'), warn: captureConsole('warn') };
  };

  it.each(PARTS)('render の外で %s に指定や子を渡して呼ぶと、エラーを出して、何も変えず、描き直しも頼まない', async (name, make, held, given) => {
    const { error, warn } = start();
    let draws = 0;
    const app = createApp('#app', { part: make(held) as AnyFn }, () => {
      draws += 1;
      return null;
    });
    await flush();
    const before = { ...app.part };
    const kids = (app.part as unknown as { children: unknown }).children;
    const drawn = draws;
    for (const args of [[given], [child], [given, child], [[]], [null]]) expect(app.part(...args)).toBeNull();
    expect(error.messages()).toEqual(Array(5).fill(OUTSIDE(name)));
    expect(warn.messages()).toEqual([]);
    await flush();
    expect(draws).toBe(drawn);
    expect({ ...app.part }).toEqual(before);
    expect((app.part as unknown as { children: unknown }).children).toBe(kids);
  });

  it.each(PLACELESS)('render の中で %s に指定や子を渡して呼ぶと、部品ごとに 1 回エラーを出して、何も変えない', async (name, make, held, given) => {
    const { error, warn } = start();
    const app = createApp('#app', { part: make(held) as AnyFn }, (s) => ['page', s.part(given, child) as null]);
    app.renderNow();
    await flush();
    expect(error.messages()).toEqual([NO_PLACE(name)]);
    expect(warn.messages()).toEqual([]);
    expect({ ...app.part }).toEqual({ ...make(held) as object });
    expect((app.part as unknown as { children: unknown }).children).toEqual([]);
    app.part(given); // render の中で知らせたあとも、render の外の間違いは知らせる
    expect(error.messages()[1]).toBe(OUTSIDE(name));
  });

  it('何も渡さなければ、エラーは出ず、何も起きない (undefined の指定は、渡していないのと同じ)', async () => {
    const { error, warn } = start();
    let draws = 0;
    const app = createApp('#app', { dlg: createDialog(), tabs: createUiTabs({ items }) }, () => {
      draws += 1;
      return null;
    });
    await flush();
    const drawn = draws;
    for (const f of [app.dlg, app.tabs] as unknown as AnyFn[]) for (const args of [[], [{}], [undefined], [{ open: undefined }]]) expect(f(...args)).toBeNull();
    await flush();
    expect(draws).toBe(drawn);
    expect([...error.messages(), ...warn.messages()]).toEqual([]);
  });

  it('アプリに置いていない部品は、置いていないことだけを、1 回知らせる。何も変えない', () => {
    const { error } = start();
    const tabs = createUiTabs({ items });
    (tabs as unknown as AnyFn)({ value: 'b' });
    (tabs as unknown as AnyFn)({ value: 'b' });
    expect(tabs.value).toBe('a');
    expect(error.messages()).toEqual([expect.stringContaining('a createUiTabs() component is not registered with an app')]);
  });

  it('ほかのアプリの render の中で呼んでも、描く所ではない', () => {
    const { error } = start();
    const a = createApp('#app', { tabs: createUiTabs({ items }) }, () => null);
    document.body.appendChild(document.createElement('main'));
    createApp('main', {}, () => a.tabs({ value: 'b' }));
    expect(error.messages()).toEqual([OUTSIDE('createUiTabs')]);
    expect(a.tabs.value).toBe('a');
  });
});

describe('変える書き方', () => {
  it('代入・Object.assign・children への代入・delete は、何も知らせない', async () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '題', width: 300 }, '本文') }, () => null);
    app.dlg.open = true;
    Object.assign(app.dlg, { title: '別の題', open: true });
    app.dlg.children = ['別の本文'];
    delete app.dlg.width;
    await flush();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('別の本文');
  }); // 受け取っていない console 出力があれば、ここで落ちる (tests/_helpers/setupUnit.ts)
});
