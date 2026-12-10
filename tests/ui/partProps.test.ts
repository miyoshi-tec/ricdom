// 指定の検査 (2.0.0-alpha.43、設計書 §68): JavaScript から使うと型検査が無いので、知らない名前・違う形の値・
// create…() への引数を、開発用のビルドで知らせる。以前はどれも何も言わずに無視されていた。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { setupApp } from '../_helpers/dom.js';

type Loose = (...args: unknown[]) => any;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

const messages = (): string[] => warn.mock.calls.map((c: unknown[]) => String(c[0])).filter((m: string) => m.startsWith('ricdom: '));
/** 部品を 1 つ描いて、出た警告を返す */
const draw = (create: unknown, ...args: unknown[]): string[] => {
  setupApp();
  let part!: Loose;
  const app = createApp('#app', {}, () => part(...args), { setup: (a) => { part = a.use((create as Loose)()) as Loose; } });
  app.renderNow(); // 2 回描いても、同じことは 1 回しか言わない
  app.unmount();
  return messages();
};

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
  it.each(cases)('%s: 名前と、使える名前の一覧を 1 回だけ出す', (name, create, props) => {
    const key = Object.keys(props).pop()!;
    const got = draw(create, props);
    expect(got.length).toBe(1);
    expect(got[0]).toContain(`${name} に "${key}" という指定はありません。使えるのは: `);
  });

  it('子を取らない部品に子を渡したときも知らせる', () => {
    expect(draw(ui.createTabs, { items: [] }, 'x')).toEqual([expect.stringContaining('"children" という指定はありません')]);
  });

  it('値が undefined なら言わない (条件で外した指定)', () => {
    expect(draw(ui.createDialog, { title: 't', onClose: undefined })).toEqual([]);
  });

  it('createTweakPanel の keys の中も見る', () => {
    expect(draw(ui.createTweakPanel, { data: { a: { b: 1 } }, keys: { a: { open: true } } })).toEqual([expect.stringContaining('keys (a) に "open" という指定はありません')]);
  });

  it('属性を素通しする部品 (scrollPane / mdEditor) では言わない', () => {
    expect(draw(ui.createScrollPane, { 'data-x': 1, title: 't' })).toEqual([]);
    expect(draw(createMdEditor, { value: '', 'data-x': 1 })).toEqual([]);
  });
});

describe('値の形', () => {
  it.each([
    ['open に key だけ', ui.createAccordion, { items: [], open: 'a' }, '"open" には、{ キー: true } の形のオブジェクトを渡してください'],
    ['open に配列', ui.createAccordion, { items: [], defaultOpen: ['a'] }, '"defaultOpen" には、{ キー: true } の形のオブジェクトを渡してください'],
    ['open に文字列', ui.createDialog, { open: 'yes' }, '"open" には、true か false を渡してください'],
    ['items の古いキー', ui.createAccordion, { items: [{ id: 'a', title: 'A' }] }, '"items" には、[{ key, label, children }] の形の配列を渡してください'],
    ['trigger に設定のオブジェクト', ui.createPopup, { trigger: { label: 'x' } }, '"trigger" には、文字列か uiButton(…) などのノードを渡してください'],
    ['大きさに文字列', ui.createSplitter, { defaultSize: '240px' }, '"defaultSize" には、数値を渡してください'],
  ] as [string, unknown, object, string][])('%s', (_name, create, props, expected) => {
    expect(draw(create, props).join('\n')).toContain(expected);
  });
});

describe('create…() への引数', () => {
  it('描くときに渡すように知らせる', () => {
    (ui.createSplitter as Loose)({ side: 'left', size: 200 });
    expect(messages()).toEqual(['ricdom: createSplitter() は引数を取りません。指定は、描くときに渡してください: part({ side, size })']);
  });
  it.each(Object.entries({ ...ui, createMdEditor }).filter(([n]) => /^create[A-Z]/.test(n) && !/^create(Theme|Density|FontSize)$/.test(n)))('%s も', (_name, create) => {
    (create as Loose)({ x: 1 });
    expect(messages().length).toBe(1);
  });
});

describe('bind… に渡しても使わない指定', () => {
  it('名前ごとに 1 回だけ知らせる', () => {
    const s = { name: '', agree: false };
    for (let i = 0; i < 2; i++) (ui.bindInput as Loose)(s, 'name', { oninput: () => {} });
    (ui.bindCheckbox as Loose)(s, 'agree', { onchange: () => {} }, '同意');
    expect(messages()).toEqual([
      'ricdom: bindInput に渡した "oninput" は使われません。値の変化を自分で受けるときは、uiInput に value と oninput を渡してください。',
      'ricdom: bindCheckbox に渡した "onchange" は使われません。値の変化を自分で受けるときは、uiCheckbox に checked と onchange を渡してください。',
    ]);
  });
});
