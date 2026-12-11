// 部品の指定は、ふつうのオブジェクトと同じように読み書きできる (設計書 §72)。
//   読む:   s.dlg.open
//   変える: s.dlg.open = true   (s.dlg({ open: true }) と同じ入口を通る)
//   消す:   delete s.dlg.width
// メソッド (openAt・show など) と、関数がもともと持つ name・length は、指定と取り違えない。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { bindSelect } from '../../src/ui/bind.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createPopup } from '../../src/ui/popup.js';
import { createTabs } from '../../src/ui/tabs.js';
import { createToast } from '../../src/ui/toast.js';
import { createMdEditor } from '../../src/mdEditor/mdEditor.js';
import * as ui from '../../src/ui/index.js';
const { createAccordion, createCollapseBox, createDropdown, createFocusWhen, createScrollPane, createSplitter, createTheme, createTooltip, createTweakPanel } = ui;
import { setupApp } from '../_helpers/dom.js';

const dialogEl = (): Element | null => document.querySelector('[role="dialog"]');

afterEach(() => vi.restoreAllMocks());

describe('読む', () => {
  it('渡した指定を、部品のプロパティとして読める (描く前から)', () => {
    const dlg = createDialog({ title: '題', open: true, width: 300 }, '本文');
    expect(dlg.title).toBe('題');
    expect(dlg.open).toBe(true);
    expect(dlg.width).toBe(300);
    expect(dlg.children).toEqual(['本文']);
  });

  it('渡していない指定は undefined。in と Object.keys と { ...part } は、持っている指定だけ', () => {
    const tabs = createTabs({ items: [{ key: 'a', label: 'A' }], value: 'a' });
    expect(tabs.variant).toBeUndefined();
    expect('value' in tabs).toBe(true);
    expect('variant' in tabs).toBe(false);
    expect(Object.keys(tabs)).toEqual(['items', 'value']);
    expect({ ...tabs }).toEqual({ items: [{ key: 'a', label: 'A' }], value: 'a' });
  });

  it('関数で渡した指定は、読むとアプリの state で呼んだ値になる (render が見る値と同じ)。on… は関数のまま', () => {
    setupApp();
    const onValueChange = vi.fn();
    const app = createApp('#app', { pick: 'b', tabs: createTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], value: (s: { pick: string }) => s.pick, onValueChange }) }, (s) => s.tabs());
    expect(app.tabs.value).toBe('b');
    expect({ ...app.tabs }.value).toBe('b');
    expect(app.tabs.onValueChange).toBe(onValueChange);
    app.pick = 'a';
    expect(app.tabs.value).toBe('a');
  });

  it('関数がもともと持つ name・length は見せない (指定の name と取り違えない)', () => {
    expect(createDialog({ title: '題' }).name).toBeUndefined();
    expect(createDialog({ title: '題' }).length).toBeUndefined();
    expect(createMdEditor({ name: 'body' }).name).toBe('body');
  });

  it('メソッドは、メソッドのまま読める', () => {
    expect(typeof createPopup().openAt).toBe('function');
    expect(typeof createToast().show).toBe('function');
  });
});

describe('変える', () => {
  it('代入は、部品を呼んだときと同じ: 描き直し、値が変わったら onXChange に知らせる (reason は api)', () => {
    setupApp();
    const onOpenChange = vi.fn();
    const app = createApp('#app', { dlg: createDialog({ title: '題', onOpenChange }, '本文') }, (s) => s.dlg());
    app.dlg.open = true;
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('本文');
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true, { reason: 'api' });
    app.dlg.open = true; // 同じ値なら知らせない
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    app.dlg({ open: false }); // 呼んでも同じ
    expect(onOpenChange).toHaveBeenLastCalledWith(false, { reason: 'api' });
  });

  it('render の中で読んだ指定は、代入のあとの描画で新しい値になる', () => {
    setupApp();
    const app = createApp('#app', { tabs: createTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], value: 'a' }) }, (s) => ({
      tag: 'div',
      children: [s.tabs(), { tag: 'p', id: 'now', children: [String(s.tabs.value)] }],
    }));
    app.tabs.value = 'b';
    app.renderNow();
    expect(document.getElementById('now')?.textContent).toBe('b');
  });

  it('children に代入すると、子が入れ替わる', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '題', open: true }, '前') }, (s) => s.dlg());
    app.dlg.children = ['後'];
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('後');
    expect(dialogEl()?.textContent).not.toContain('前');
  });

  it('delete で指定を消すと、既定の値に戻る', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '題', open: true, width: 300 }, '本文') }, (s) => s.dlg());
    delete app.dlg.width;
    app.renderNow();
    expect('width' in app.dlg).toBe(false);
  });

  it('bind… が部品にもそのまま使える: bindSelect(s.tabs, "value", …)', () => {
    setupApp();
    const app = createApp('#app', { tabs: createTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], value: 'a' }) }, (s) =>
      bindSelect(s.tabs, 'value', { options: ['a', 'b'] }),
    );
    const select = document.querySelector('select')!;
    select.value = 'b';
    select.dispatchEvent(new Event('change'));
    expect(app.tabs.value).toBe('b');
    app.renderNow();
    expect(document.querySelector('select')!.value).toBe('b');
  });
});

describe('間違いを知らせる', () => {
  it('無い名前への代入 (書き間違い) は、使える名前を添えて知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dlg = createDialog({ title: '題' });
    (dlg as unknown as Record<string, unknown>).opne = true;
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toContain('createDialog has no prop "opne". Available: ');
    expect(String(warn.mock.calls[0]![0])).toContain('open');
  });

  it('形の違う値の代入も知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dlg = createDialog({ title: '題' });
    (dlg as unknown as Record<string, unknown>).open = 'yes';
    expect(String(warn.mock.calls[0]![0])).toContain('"open" of createDialog must be true or false.');
  });

  it('メソッドへの代入は、エラーを出して何も変えない', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const popup = createPopup();
    const openAt = popup.openAt;
    (popup as unknown as Record<string, unknown>).openAt = 1;
    expect(popup.openAt).toBe(openAt);
    expect(String(error.mock.calls[0]![0])).toContain('openAt of createPopup is a method');
  });
});

// スナップショットの規則は、どの部品でも同じ (設計書 §72.4)
describe('スナップショット: { ...part }・Object.keys', () => {
  // 部品の値 (渡さなくても既定の値で入っている)。ほかの指定は、渡したものだけ並ぶ
  const PARTS: [string, () => object, Record<string, unknown>][] = [
    ['createAccordion', () => createAccordion({ items: [{ key: 'a', label: 'A', children: 'x' }] }), { value: [] }],
    ['createCollapseBox', () => createCollapseBox(), { open: false }],
    ['createDialog', () => createDialog(), { open: false }],
    ['createDropdown', () => createDropdown({ trigger: 't' }), { open: false }],
    ['createPopup', () => createPopup(), { open: false }],
    ['createSplitter', () => createSplitter(), { open: true }],
    ['createTabs', () => createTabs({ items: [{ key: 'a', label: 'A' }] }), { value: 'a' }],
    ['createTheme', () => createTheme(), { palette: 'light', density: 'comfortable', fontSize: 'md' }],
    ['createTweakPanel', () => createTweakPanel({ data: {} }), { openFolders: [] }],
    // 値を持たない部品 (createMdEditor と createScrollPane は、textarea と div の属性を受ける部品。value は textarea の属性)
    ['createFocusWhen', () => createFocusWhen(), {}],
    ['createMdEditor', () => createMdEditor(), {}],
    ['createScrollPane', () => createScrollPane(), {}],
    ['createToast', () => createToast(), {}],
    ['createTooltip', () => createTooltip(), {}],
  ];

  it('前提: 全部の部品を並べている', () => {
    expect(PARTS.map(([n]) => n).sort()).toEqual(Object.keys({ ...ui, createMdEditor }).filter((n) => /^create[A-Z]/.test(n)).sort());
  });

  it.each(PARTS)('%s: 部品の値は、渡さなくても既定の値で並ぶ', (_name, make, values) => {
    const part = make() as Record<string, unknown>;
    for (const [k, v] of Object.entries(values)) expect(part[k], k).toEqual(v);
    // 並ぶのは指定だけ (children とメソッドは並ばない)
    expect(Object.keys(part)).not.toContain('children');
    expect(Object.keys(part)).not.toContain('attach');
    // 部品は関数なので JSON にはならない (JSON.stringify(app) から抜ける)。JSON は { ...part } から作る
    expect(JSON.stringify(part)).toBeUndefined();
  });

  it('並ぶのは、渡した指定と部品の値。値は読んだときと同じ (関数は state で呼んだ値、on… は関数のまま)。浅いコピー', () => {
    setupApp();
    const items = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }];
    const onValueChange = vi.fn();
    const app = createApp('#app', { pick: 'b', tabs: createTabs({ items, value: (s: { pick: string }) => s.pick, onValueChange }, ) }, (s) => s.tabs());
    const snap = { ...app.tabs };
    expect(Object.keys(snap).sort()).toEqual(['items', 'onValueChange', 'value']);
    expect(snap.value).toBe('b');
    expect(snap.onValueChange).toBe(onValueChange);
    expect(JSON.parse(JSON.stringify({ ...app.tabs }))).toEqual({ items, value: 'b' }); // on… は JSON に入らない (ふつうのオブジェクトと同じ)
    expect(JSON.parse(JSON.stringify(app))).toEqual({ pick: 'b' }); // 部品は JSON.stringify(app) から抜ける (§70.6)
    // 浅いコピー: 配列は部品が持っているものそのもの (製品用のビルドで確かめる値。開発用は 2 段目の配列を警告用に包む)
    expect(createTabs({ items }).items).toBe(items);
    app.pick = 'a';
    expect(snap.value).toBe('b'); // スナップショットは、取った時点の値
    expect({ ...app.tabs }.value).toBe('a');
  });
});
