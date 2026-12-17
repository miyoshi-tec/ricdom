// 指定の検査 (設計書 §68): JavaScript から使うと型検査が無いので、知らない名前・違う形の値を、
// 開発用のビルドで知らせる。作るとき・render の外で変えるとき・描くときの、どこで渡しても同じ。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { captureConsole, type CapturedConsole } from '../_helpers/console.js';
import { setupApp } from '../_helpers/dom.js';

type Loose = (...args: unknown[]) => any;
let warn: CapturedConsole;
beforeEach(() => {
  warn = captureConsole('warn');
});
afterEach(() => vi.restoreAllMocks());

const messages = (): string[] => warn.messages();
// 画面に場所の無い部品 (設計書 §77)。render では呼ばない。呼んで指定を渡しても同じ検査を通り、
// 開発用のビルドが「render で呼ばなくてよい」と 1 回知らせる (その警告そのものは partsNoPlace.test.ts が見る)
const NO_PLACE_PARTS = new Set<unknown>([ui.createDialog, ui.createMenu, ui.createPopover, ui.createToast, ui.createTheme]);
const NO_PLACE = 'has no place on the page';
/**
 * 部品を 1 つ作って描き、その間に出た警告を返す。指定は、渡す場面 (when) で渡す。
 * 画面に場所の無い部品を「描くとき」で使うと「render で呼ばなくてよい」の警告も 1 回出る。それはここで確かめて、返す中には入れない
 */
type When = '作るとき' | '変えるとき' | '描くとき';
const use = (when: When, create: unknown, ...args: unknown[]): string[] => {
  warn.clear();
  setupApp();
  const noPlace = NO_PLACE_PARTS.has(create);
  const part = (create as Loose)(...(when === '作るとき' ? args : [])) as Loose;
  const app = createApp('#app', { part }, (s) => (when === '描くとき' ? s.part(...args) : noPlace ? null : s.part()));
  if (when === '変えるとき') for (let i = 0; i < 2; i++) app.part(...args);
  app.renderNow(); // 2 回描いても (2 回変えても)、同じことは 1 回しか言わない
  app.unmount();
  const got = messages();
  expect(got.filter((m) => m.includes(NO_PLACE)).length).toBe(noPlace && when === '描くとき' ? 1 : 0);
  return got.filter((m) => !m.includes(NO_PLACE));
};
const draw = (create: unknown, ...args: unknown[]): string[] => use('描くとき', create, ...args);
const WHEN: When[] = ['作るとき', '変えるとき', '描くとき'];

describe('知らない名前', () => {
  const cases: [string, unknown, object][] = [
    ['createDialog', ui.createDialog, { onClose: () => {} }],
    ['createMenu', ui.createMenu, { label: 'x' }],
    ['createPopover', ui.createPopover, { chevron: true }],
    ['createUiTooltip', ui.createUiTooltip, { content: 'x', dir: 'top' }],
    ['createUiTabs', ui.createUiTabs, { items: [], active: 'a' }],
    ['createUiAccordion', ui.createUiAccordion, { items: [], onToggle: () => {} }],
    ['createUiCollapseBox', ui.createUiCollapseBox, { visible: true }],
    ['createUiSplitter', ui.createUiSplitter, { collapsed: true }],
    ['createUiTweakPanel', ui.createUiTweakPanel, { data: {}, onToggle: () => {} }],
  ];
  it.each(cases.flatMap(([name, create, props]) => WHEN.map((when) => [name, when, create, props] as const)))('%s (%s): 名前と、使える名前の一覧を 1 回だけ出す', (name, when, create, props) => {
    const key = Object.keys(props).pop()!;
    const got = use(when, create, props);
    expect(got.length).toBe(1);
    expect(got[0]).toContain(`${name} has no prop "${key}". Available: `);
  });

  it('使える名前の一覧は、その部品の指定の名前', () => {
    const got = draw(ui.createUiTabs, { items: [], active: 'a' });
    expect(got).toEqual(['ricdom: createUiTabs has no prop "active". Available: items, value, onValueChange, variant']);
  });

  it.each([
    ['createDialog', ui.createDialog, { defaultOpen: true }],
    ['createUiTabs', ui.createUiTabs, { items: [], defaultValue: 'a' }],
    ['createUiSplitter', ui.createUiSplitter, { defaultSize: 240 }],
    ['createUiAccordion', ui.createUiAccordion, { items: [], open: { a: true } }],
    ['createUiAccordion', ui.createUiAccordion, { items: [], onOpenChange: () => {} }],
    ['createUiTweakPanel', ui.createUiTweakPanel, { data: {}, defaultOpen: { a: true } }],
    // 開くボタン (trigger) は 2.0.0-alpha.48 で廃止 (設計書 §77)
    ['createDialog', ui.createDialog, { trigger: 'x' }],
    ['createMenu', ui.createMenu, { trigger: 'x' }],
    ['createPopover', ui.createPopover, { trigger: 'x' }],
  ] as [string, unknown, object][])('%s: 無くなった名前 %o も、知らない名前として知らせる', (name, create, props) => {
    const key = Object.keys(props).pop()!;
    expect(draw(create, props)).toEqual([expect.stringContaining(`${name} has no prop "${key}"`)]);
  });

  it.each(WHEN)('子を取らない部品に子を渡したときも知らせる (%s)', (when) => {
    expect(use(when, ui.createUiTabs, { items: [] }, 'x')).toEqual([expect.stringContaining('has no prop "children"')]);
  });

  it('値が undefined なら言わない (条件で外した指定)', () => {
    expect(draw(ui.createDialog, { title: 't', onClose: undefined })).toEqual([]);
  });

  it('createUiTweakPanel の keys の中も見る', () => {
    expect(draw(ui.createUiTweakPanel, { data: { a: { b: 1 } }, keys: { a: { open: true } } })).toEqual([expect.stringContaining('keys (a) has no prop "open"')]);
  });

  it('属性を素通しする部品 (scrollPane / mdEditor) では言わない', () => {
    expect(draw(ui.createUiScrollPane, { 'data-x': 1, title: 't' })).toEqual([]);
    expect(draw(createUiMdEditor, { value: '', 'data-x': 1 })).toEqual([]);
  });
});

describe('値の形', () => {
  it.each([
    ['value に key だけ', ui.createUiAccordion, { items: [], value: 'a' }, '"value" of createUiAccordion must be an array'],
    ['openFolders に { path: true }', ui.createUiTweakPanel, { data: {}, openFolders: { a: true } }, '"openFolders" of createUiTweakPanel must be an array'],
    ['open に文字列', ui.createDialog, { open: 'yes' }, '"open" of createDialog must be true or false'],
    ['items の古いキー', ui.createUiAccordion, { items: [{ id: 'a', title: 'A' }] }, '"items" of createUiAccordion must be an array of { key, label, children }'],
    ['大きさに文字列', ui.createUiSplitter, { size: '240px' }, '"size" of createUiSplitter must be a number'],
  ] as [string, unknown, object, string][])('%s', (_name, create, props, expected) => {
    expect(draw(create, props).join('\n')).toContain(expected);
    expect(use('作るとき', create, props).join('\n')).toContain(expected);
  });

  it('関数で渡した値は、形を見ない (描くときに呼ばれる値)', () => {
    expect(use('作るとき', ui.createDialog, { title: () => 't', open: () => true, actions: () => [] })).toEqual([]);
    expect(use('作るとき', ui.createUiTabs, { items: () => [{ key: 'a', label: 'A' }], value: () => 'a' })).toEqual([]);
  });
});

describe('create…() への引数', () => {
  it.each([
    ['createDialog', ui.createDialog, [{ title: 't', open: true }, '本文']],
    ['createMenu', ui.createMenu, [{ closeOnSelect: false }, '項目']],
    ['createPopover', ui.createPopover, [{ open: false }, '中身']],
    ['createUiTabs', ui.createUiTabs, [{ items: [], value: 'a' }]],
    ['createUiAccordion', ui.createUiAccordion, [{ items: [], value: ['a'] }]],
    ['createUiSplitter', ui.createUiSplitter, [{ side: 'left', size: 200 }, '本文']],
    ['createUiTweakPanel', ui.createUiTweakPanel, [{ data: {}, openFolders: ['a'] }]],
    ['createUiScrollPane', ui.createUiScrollPane, [{ class: 'x' }, '中身']],
    ['createUiMdEditor', createUiMdEditor, [{ value: '' }]],
    ['createUiTooltip', ui.createUiTooltip, [{ content: 'c' }, 'x']],
    ['createUiCollapseBox', ui.createUiCollapseBox, [{ open: true }, 'x']],
  ] as [string, unknown, unknown[]][])('%s: 最初の指定と子になる。何も知らせない', (_name, create, args) => {
    const part = (create as Loose)(...args);
    expect(messages()).toEqual([]);
    expect({ ...part }).toMatchObject(args[0] as object);
  });

  // createToast は指定を持たない。渡した引数は使われないので、知らせる (2.0.0-alpha.43 から)
  it.each([['createToast', ui.createToast]] as [string, unknown][])('%s は引数を取らない: 渡したら知らせる', (name, create) => {
    (create as Loose)({ x: 1 });
    expect(messages().length).toBe(1);
    expect(messages()[0]).toContain(`${name}() takes no arguments`);
  });
});

describe('bind… に渡しても使わない指定', () => {
  it('名前ごとに 1 回だけ知らせる', () => {
    const s = { name: '', agree: false };
    for (let i = 0; i < 2; i++) (ui.bindInput as Loose)(s, 'name', { oninput: () => {} });
    (ui.bindCheckbox as Loose)(s, 'agree', { onchange: () => {} }, '同意');
    expect(messages()).toEqual([
      'ricdom: "oninput" given to bindInput is not used. To handle the change yourself, use uiInput with value and oninput.',
      'ricdom: "onchange" given to bindCheckbox is not used. To handle the change yourself, use uiCheckbox with checked and onchange.',
    ]);
  });
});
