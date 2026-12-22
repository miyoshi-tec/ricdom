// 部品の指定は、ふつうのオブジェクトと同じように読み書きできる (設計書 §72)。
//   読む:   s.dlg.open
//   変える: s.dlg.open = true   (s.dlg({ open: true }) と同じ入口を通る)
//   消す:   delete s.dlg.width
// メソッド (openAt・show など) と、関数がもともと持つ name・length は、指定と取り違えない。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { bindSelect } from '../../src/ui/bind.js';
import { createDialog, type DialogInstance } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import * as ui from '../../src/ui/index.js';
const { createUiAccordion, createUiCollapseBox, createPopover, createUiScrollPane, createUiSplitter, createTheme, createUiTooltip, createUiTweakPanel } = ui;
import { allowCallToChange, captureConsole } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';

const dialogEl = (): Element | null => document.querySelector('[role="dialog"]');

afterEach(() => vi.restoreAllMocks());

describe('読む', () => {
  it('文字の中に置いても例外にならない (2.0.0-alpha.56。それまでは toString を指定と取り違えて TypeError)', () => {
    const handle = createApp(setupApp(), { tabs: createUiTabs({ items: [{ key: 'a', label: 'A' }] }) }, () => null);
    expect(`${handle.tabs}`).toContain('function');
    expect(Object.keys(handle.tabs)).toEqual(['items', 'value']);
  });

  it('渡した指定を、部品のプロパティとして読める (描く前から)', () => {
    const dlg = createDialog({ title: '題', open: true, width: 300 }, '本文');
    expect(dlg.title).toBe('題');
    expect(dlg.open).toBe(true);
    expect(dlg.width).toBe(300);
    expect(dlg.children).toEqual(['本文']);
  });

  it('渡していない指定は undefined。in と Object.keys と { ...part } は、持っている指定だけ', () => {
    const tabs = createUiTabs({ items: [{ key: 'a', label: 'A' }], value: 'a' });
    expect(tabs.variant).toBeUndefined();
    expect('value' in tabs).toBe(true);
    expect('variant' in tabs).toBe(false);
    expect(Object.keys(tabs)).toEqual(['items', 'value']);
    expect({ ...tabs }).toEqual({ items: [{ key: 'a', label: 'A' }], value: 'a' });
  });

  it('関数で渡した指定は、読むとアプリの state で呼んだ値になる (render が見る値と同じ)。on… は関数のまま', () => {
    setupApp();
    const onValueChange = vi.fn();
    const app = createApp('#app', { pick: 'b', tabs: createUiTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], value: (s: { pick: string }) => s.pick, onValueChange }) }, (s) => s.tabs());
    expect(app.tabs.value).toBe('b');
    expect({ ...app.tabs }.value).toBe('b');
    expect(app.tabs.onValueChange).toBe(onValueChange);
    app.pick = 'a';
    expect(app.tabs.value).toBe('a');
  });

  it('関数がもともと持つ name・length は見せない (指定の name と取り違えない)', () => {
    expect(createDialog({ title: '題' }).name).toBeUndefined();
    expect(createDialog({ title: '題' }).length).toBeUndefined();
    expect(createUiMdEditor({ name: 'body' }).name).toBe('body');
  });

  it('メソッドは、メソッドのまま読める', () => {
    expect(typeof createMenu().openAt).toBe('function');
    expect(typeof createToast().show).toBe('function');
  });
});

describe('変える', () => {
  it('代入は、部品を呼んだときと同じ: 描き直し、値が変わったら onXChange に知らせる (reason は api)', () => {
    setupApp();
    const onOpenChange = vi.fn();
    const app = createApp('#app', { dlg: createDialog({ title: '題', onOpenChange }, '本文') }, () => null);
    app.dlg.open = true;
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('本文');
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(true, { reason: 'api' });
    app.dlg.open = true; // 同じ値なら知らせない
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    allowCallToChange();
    app.dlg({ open: false }); // 呼んでも同じ (廃止予定の書き方)
    expect(onOpenChange).toHaveBeenLastCalledWith(false, { reason: 'api' });
  });

  it('render の中で読んだ指定は、代入のあとの描画で新しい値になる', () => {
    setupApp();
    const app = createApp('#app', { tabs: createUiTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], value: 'a' }) }, (s) => ({
      tag: 'div',
      children: [s.tabs(), { tag: 'p', id: 'now', children: [String(s.tabs.value)] }],
    }));
    app.tabs.value = 'b';
    app.renderNow();
    expect(document.getElementById('now')?.textContent).toBe('b');
  });

  it('children に代入すると、子が入れ替わる', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '題', open: true }, '前') }, () => null);
    app.dlg.children = ['後'];
    app.renderNow();
    expect(dialogEl()?.textContent).toContain('後');
    expect(dialogEl()?.textContent).not.toContain('前');
  });

  it('delete で指定を消すと、既定の値に戻る', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '題', open: true, width: 300 }, '本文') }, () => null);
    delete app.dlg.width;
    app.renderNow();
    expect('width' in app.dlg).toBe(false);
  });

  it('bind… が部品にもそのまま使える: bindSelect(s.tabs, "value", …)', () => {
    setupApp();
    const app = createApp('#app', { tabs: createUiTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], value: 'a' }) }, (s) =>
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
  // 部品はアプリの state に置いておく (置いていない部品への代入は、それとは別に「not registered with an app」のエラーになる)
  const placedDialog = (): Record<string, unknown> => {
    setupApp();
    return createApp('#app', { dlg: createDialog({ title: '題' }) }, () => null).dlg as unknown as Record<string, unknown>;
  };

  it('無い名前への代入 (書き間違い) は、使える名前を添えて知らせる', () => {
    const warn = captureConsole('warn');
    placedDialog().opne = true;
    expect(warn.messages().length).toBe(1);
    expect(warn.messages()[0]).toContain('createDialog has no prop "opne". Available: ');
    expect(warn.messages()[0]).toContain('open');
  });

  it('形の違う値の代入も知らせる', () => {
    const warn = captureConsole('warn');
    placedDialog().open = 'yes';
    expect(warn.messages().length).toBe(1);
    expect(warn.messages()[0]).toContain('"open" of createDialog must be true or false.');
  });

  it('メソッドへの代入は、エラーを出して何も変えない', () => {
    const error = captureConsole('error');
    const menu = createMenu();
    const openAt = menu.openAt;
    (menu as unknown as Record<string, unknown>).openAt = 1;
    expect(menu.openAt).toBe(openAt);
    expect(error.messages().length).toBe(1);
    expect(error.messages()[0]).toContain('openAt of createMenu is a method');
  });
});

// スナップショットの規則は、どの部品でも同じ (設計書 §72.4)
describe('スナップショット: { ...part }・Object.keys', () => {
  // 規則は 1 つ: 部品が自分で変えて onXChange で知らせる値 (X) だけが、渡さなくても既定の値で入っている。
  // ほかの指定は、既定の値があっても、渡したものだけが並ぶ (渡していない = 並ばない、'' を渡した = '' で並ぶ)
  // [名前, 作る関数, 渡した指定, 部品が自分で変える値 (既定の値)]
  const items = [{ key: 'a', label: 'A', children: 'x' }];
  const PARTS: [string, (p: any) => object, Record<string, unknown>, Record<string, unknown>][] = [
    ['createUiAccordion', createUiAccordion, { items }, { value: [] }],
    // 開閉のボタンを持たず、アプリが変える (onOpenChange が無い)。open は渡したときだけ並ぶ
    ['createUiCollapseBox', createUiCollapseBox, {}, {}],
    ['createDialog', createDialog, {}, { open: false }],
    ['createPopover', createPopover, {}, { open: false }],
    ['createMenu', createMenu, {}, { open: false }],
    ['createUiSplitter', createUiSplitter, {}, { open: true, size: 240 }],
    ['createUiTabs', createUiTabs, { items }, { value: 'a' }],
    // 利用者の操作では変わらない (onXChange が無い)。palette などは渡したときだけ並ぶ (描くときの既定は light など)
    ['createTheme', createTheme, {}, {}],
    ['createUiTweakPanel', createUiTweakPanel, { data: {} }, { openFolders: [] }],
    // 自分で変える値を持たない部品。createUiMdEditor の value は textarea の属性で、文字を変えるのは利用者とアプリ (oninput)
    ['createUiMdEditor', createUiMdEditor, {}, {}],
    ['createUiScrollPane', createUiScrollPane, {}, {}],
    ['createToast', createToast, {}, {}],
    ['createUiTooltip', createUiTooltip, {}, {}],
  ];

  it('前提: 全部の部品を並べている', () => {
    expect(PARTS.map(([n]) => n).sort()).toEqual(Object.keys({ ...ui, createUiMdEditor }).filter((n) => /^create[A-Z]/.test(n)).sort());
  });

  it.each(PARTS)('%s: 並ぶのは、渡した指定と、自分で変える値 (既定の値で) だけ', (_name, make, given, values) => {
    const part = (Object.keys(given).length ? make(given) : make(undefined)) as Record<string, unknown>;
    expect({ ...part }).toEqual({ ...given, ...values });
    // 並ぶのは指定だけ (children とメソッドは並ばない)
    expect(Object.keys(part)).not.toContain('children');
    expect(Object.keys(part)).not.toContain('attach');
    // 部品は関数なので JSON にはならない (JSON.stringify(app) から抜ける)。JSON は { ...part } から作る
    expect(JSON.stringify(part)).toBeUndefined();
  });

  it("渡していない指定は並ばず、'' を渡せば '' で並ぶ。delete で渡していない状態に戻る", () => {
    setupApp();
    const md = createApp('#app', { md: createUiMdEditor() }, (s) => s.md()).md;
    expect('value' in md).toBe(false);
    md.value = '';
    expect({ ...md }).toEqual({ value: '' });
    delete (md as { value?: string }).value;
    expect({ ...md }).toEqual({});
  });

  it('並ぶのは、渡した指定と部品の値。値は読んだときと同じ (関数は state で呼んだ値、on… は関数のまま)。浅いコピー', () => {
    setupApp();
    const items = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }];
    const onValueChange = vi.fn();
    const app = createApp('#app', { pick: 'b', tabs: createUiTabs({ items, value: (s: { pick: string }) => s.pick, onValueChange }, ) }, (s) => s.tabs());
    const snap = { ...app.tabs };
    expect(Object.keys(snap).sort()).toEqual(['items', 'onValueChange', 'value']);
    expect(snap.value).toBe('b');
    expect(snap.onValueChange).toBe(onValueChange);
    expect(JSON.parse(JSON.stringify({ ...app.tabs }))).toEqual({ items, value: 'b' }); // on… は JSON に入らない (ふつうのオブジェクトと同じ)
    expect(JSON.parse(JSON.stringify(app))).toEqual({ pick: 'b' }); // 部品は JSON.stringify(app) から抜ける (§70.6)
    // 浅いコピー: 配列は部品が持っているものそのもの (製品用のビルドで確かめる値。開発用は 2 段目の配列を警告用に包む)
    expect(createUiTabs({ items }).items).toBe(items);
    app.pick = 'a';
    expect(snap.value).toBe('b'); // スナップショットは、取った時点の値
    expect({ ...app.tabs }.value).toBe('a');
  });
});

// 写しは浅いコピー (設計書 §72.4): 写しのオブジェクト自体は新しいが、中の配列・オブジェクトは部品が持っているものそのもの
describe('写しは浅いコピー', () => {
  it('写しの中の配列は、部品の値と同じもの。その場で変えると部品の値も変わるが、描き直しも onValueChange も起きない', async () => {
    setupApp();
    const onValueChange = vi.fn();
    let draws = 0;
    const app = createApp('#app', { acc: createUiAccordion({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], value: ['a'], onValueChange }) }, (s) => {
      draws++;
      return s.acc();
    });
    await flush();
    const snap = { ...app.acc };
    expect(snap).not.toBe(app.acc);
    expect(snap.value).toBe(app.acc.value); // 同じ配列
    const before = draws;
    snap.value!.push('b'); // その場で変える (state の配列と同じく、してはいけない書き方)
    await flush();
    expect(app.acc.value).toEqual(['a', 'b']); // 部品の値も変わった
    expect(draws).toBe(before); // 描き直されない
    expect(onValueChange).not.toHaveBeenCalled();
    app.acc.value = [...app.acc.value!]; // 新しい配列を代入すれば、描き直しが起きる
    await flush();
    expect(draws).toBe(before + 1);
    app.unmount();
  });

  it('写しを代入し直すと、関数で渡した指定は、写した時点の値に置き換わる', () => {
    setupApp();
    const app = createApp('#app', { dark: false, theme: createTheme({ palette: (s: { dark: boolean }) => (s.dark ? 'dark' : 'light') }) }, () => null);
    const saved = { ...app.theme };
    expect(saved).toEqual({ palette: 'light' });
    Object.assign(app.theme, saved);
    app.dark = true;
    expect(app.theme.palette).toBe('light'); // もう state に付いていかない
    app.unmount();
  });
});

// Object.assign(part, { a, b }) と part({ a, b }) (render の外) の違い
describe('Object.assign と、部品を呼ぶ一括の変更', () => {
  const make = () => {
    setupApp();
    const seen: string[] = [];
    let draws = 0;
    const app = createApp('#app', {
      dlg: createDialog({
        title: 'old',
        // 知らせの中で、ほかの指定がもう変わっているかを見る
        onOpenChange: (next: boolean) => { seen.push(`${next}:${app.dlg.title}`); },
      }),
    }, () => {
      draws++;
      return null;
    });
    return { app, seen, draws: () => draws };
  };

  beforeEach(allowCallToChange); // 部品を呼ぶ書き方は廃止予定。2.0.0 で、この比較ごと消す

  it('どちらも、描き直しは次の描画の 1 回にまとまり、onOpenChange は 1 回', async () => {
    for (const change of [
      (d: DialogInstance) => d({ open: true, title: 'new' }),
      (d: DialogInstance) => Object.assign(d, { open: true, title: 'new' }),
    ]) {
      const { app, seen, draws } = make();
      await flush();
      const before = draws();
      change(app.dlg);
      expect(draws()).toBe(before); // その場では描かない
      await flush();
      expect(draws()).toBe(before + 1);
      expect(seen).toHaveLength(1);
      expect({ ...app.dlg }).toMatchObject({ open: true, title: 'new' });
      app.unmount();
    }
  });

  it('違いは知らせの時点: 呼ぶと全部を入れてから知らせ、Object.assign は 1 つ入れるごとに知らせる', async () => {
    const a = make();
    a.app.dlg({ open: true, title: 'new' });
    expect(a.seen).toEqual(['true:new']); // title も入ったあと
    a.app.unmount();
    const b = make();
    Object.assign(b.app.dlg, { open: true, title: 'new' });
    expect(b.seen).toEqual(['true:old']); // open の知らせの時点では、title はまだ前のまま
    b.app.unmount();
  });
});
