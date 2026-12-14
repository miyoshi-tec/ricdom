// 指定の検査 (設計書 §68): JavaScript から使うと型検査が無いので、知らない名前・違う形の値を、
// 開発用のビルドで知らせる。作るとき・render の外で変えるとき・描くときの、どこで渡しても同じ。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { setupApp } from '../_helpers/dom.js';

type Loose = (...args: unknown[]) => any;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

// 「画面に場所が無いので render で呼ばない」(設計書 §77) は別のテスト (partsNoPlace) で見る。ここは指定の検査だけ
const messages = (): string[] => warn.mock.calls.map((c: unknown[]) => String(c[0])).filter((m: string) => m.startsWith('ricdom: ') && !m.includes('ricdom-ui.css') && !m.includes('has no place on the page'));
/** 部品を 1 つ描いて、出た警告を返す。指定は、渡す場面 (when) で渡す */
type When = '作るとき' | '変えるとき' | '描くとき';
const use = (when: When, create: unknown, ...args: unknown[]): string[] => {
  setupApp();
  const part = (create as Loose)(...(when === '作るとき' ? args : [])) as Loose;
  const app = createApp('#app', { part }, (s) => (when === '描くとき' ? s.part(...args) : s.part()));
  if (when === '変えるとき') for (let i = 0; i < 2; i++) app.part(...args);
  app.renderNow(); // 2 回描いても (2 回変えても)、同じことは 1 回しか言わない
  app.unmount();
  return messages();
};
const draw = (create: unknown, ...args: unknown[]): string[] => use('描くとき', create, ...args);
const WHEN: When[] = ['作るとき', '変えるとき', '描くとき'];

describe('知らない名前', () => {
  const cases: [string, unknown, object][] = [
    ['createDialog', ui.createDialog, { onClose: () => {} }],
    ['createPopup', ui.createPopup, { label: 'x' }],
    ['createDropdown', ui.createDropdown, { trigger: 'x', chevron: true }],
    ['createTooltip', ui.createTooltip, { content: 'x', dir: 'top' }],
    ['createTabs', ui.createTabs, { items: [], active: 'a' }],
    ['createAccordion', ui.createAccordion, { items: [], onToggle: () => {} }],
    ['createCollapseBox', ui.createCollapseBox, { visible: true }],
    ['createSplitter', ui.createSplitter, { collapsed: true }],
    ['createTweakPanel', ui.createTweakPanel, { data: {}, onToggle: () => {} }],
  ];
  it.each(cases.flatMap(([name, create, props]) => WHEN.map((when) => [name, when, create, props] as const)))('%s (%s): 名前と、使える名前の一覧を 1 回だけ出す', (name, when, create, props) => {
    const key = Object.keys(props).pop()!;
    const got = use(when, create, props);
    expect(got.length).toBe(1);
    expect(got[0]).toContain(`${name} has no prop "${key}". Available: `);
  });

  it('使える名前の一覧は、その部品の指定の名前', () => {
    const got = draw(ui.createTabs, { items: [], active: 'a' });
    expect(got).toEqual(['ricdom: createTabs has no prop "active". Available: items, value, onValueChange, variant']);
  });

  it.each([
    ['createDialog', ui.createDialog, { defaultOpen: true }],
    ['createTabs', ui.createTabs, { items: [], defaultValue: 'a' }],
    ['createSplitter', ui.createSplitter, { defaultSize: 240 }],
    ['createAccordion', ui.createAccordion, { items: [], open: { a: true } }],
    ['createAccordion', ui.createAccordion, { items: [], onOpenChange: () => {} }],
    ['createTweakPanel', ui.createTweakPanel, { data: {}, defaultOpen: { a: true } }],
  ] as [string, unknown, object][])('%s: 無くなった名前 %o も、知らない名前として知らせる', (name, create, props) => {
    const key = Object.keys(props).pop()!;
    expect(draw(create, props)).toEqual([expect.stringContaining(`${name} has no prop "${key}"`)]);
  });

  it.each(WHEN)('子を取らない部品に子を渡したときも知らせる (%s)', (when) => {
    expect(use(when, ui.createTabs, { items: [] }, 'x')).toEqual([expect.stringContaining('has no prop "children"')]);
  });

  it('値が undefined なら言わない (条件で外した指定)', () => {
    expect(draw(ui.createDialog, { title: 't', onClose: undefined })).toEqual([]);
  });

  it('createTweakPanel の keys の中も見る', () => {
    expect(draw(ui.createTweakPanel, { data: { a: { b: 1 } }, keys: { a: { open: true } } })).toEqual([expect.stringContaining('keys (a) has no prop "open"')]);
  });

  it('属性を素通しする部品 (scrollPane / mdEditor) では言わない', () => {
    expect(draw(ui.createScrollPane, { 'data-x': 1, title: 't' })).toEqual([]);
    expect(draw(createMdEditor, { value: '', 'data-x': 1 })).toEqual([]);
  });
});

describe('値の形', () => {
  it.each([
    ['value に key だけ', ui.createAccordion, { items: [], value: 'a' }, '"value" of createAccordion must be an array'],
    ['openFolders に { path: true }', ui.createTweakPanel, { data: {}, openFolders: { a: true } }, '"openFolders" of createTweakPanel must be an array'],
    ['open に文字列', ui.createDialog, { open: 'yes' }, '"open" of createDialog must be true or false'],
    ['items の古いキー', ui.createAccordion, { items: [{ id: 'a', title: 'A' }] }, '"items" of createAccordion must be an array of { key, label, children }'],
    ['trigger に設定のオブジェクト', ui.createPopup, { trigger: { label: 'x' } }, '"trigger" of createPopup must be a string or a node such as uiButton(…)'],
    ['大きさに文字列', ui.createSplitter, { size: '240px' }, '"size" of createSplitter must be a number'],
  ] as [string, unknown, object, string][])('%s', (_name, create, props, expected) => {
    expect(draw(create, props).join('\n')).toContain(expected);
    expect(use('作るとき', create, props).join('\n')).toContain(expected);
  });

  it('関数で渡した値は、形を見ない (描くときに呼ばれる値)', () => {
    expect(use('作るとき', ui.createDialog, { title: () => 't', open: () => true, actions: () => [] })).toEqual([]);
    expect(use('作るとき', ui.createTabs, { items: () => [{ key: 'a', label: 'A' }], value: () => 'a' })).toEqual([]);
  });
});

describe('create…() への引数', () => {
  it.each([
    ['createDialog', ui.createDialog, [{ title: 't', open: true }, '本文']],
    ['createPopup', ui.createPopup, [{ trigger: 'x' }, '項目']],
    ['createDropdown', ui.createDropdown, [{ trigger: 'x' }, '中身']],
    ['createTabs', ui.createTabs, [{ items: [], value: 'a' }]],
    ['createAccordion', ui.createAccordion, [{ items: [], value: ['a'] }]],
    ['createSplitter', ui.createSplitter, [{ side: 'left', size: 200 }, '本文']],
    ['createTweakPanel', ui.createTweakPanel, [{ data: {}, openFolders: ['a'] }]],
    ['createScrollPane', ui.createScrollPane, [{ class: 'x' }, '中身']],
    ['createMdEditor', createMdEditor, [{ value: '' }]],
    ['createTooltip', ui.createTooltip, [{ content: 'c' }, 'x']],
    ['createCollapseBox', ui.createCollapseBox, [{ open: true }, 'x']],
  ] as [string, unknown, unknown[]][])('%s: 最初の指定と子になる。何も知らせない', (_name, create, args) => {
    const part = (create as Loose)(...args);
    expect(messages()).toEqual([]);
    expect({ ...part }).toMatchObject(args[0] as object);
  });

  // createToast と createFocusWhen は指定を持たない。渡した引数は使われないので、知らせる (2.0.0-alpha.43 から)
  it.each([['createToast', ui.createToast], ['createFocusWhen', ui.createFocusWhen]] as [string, unknown][])('%s は引数を取らない: 渡したら知らせる', (name, create) => {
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
