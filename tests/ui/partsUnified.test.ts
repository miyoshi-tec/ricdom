// 状態を持つ部品は、作る・描くを同じ形 f(props?, ...children) で書き、変えるのは代入。
//   作る:   createX(props?, ...children)   渡したものが、最初の指定と子になる
//   描く:   part(props?, ...children)      render の中で呼ぶ。渡した指定と子は、その描画のその場所だけ (partPlaces.test.ts)
//   変える: part.title = …                 次に代入するまで残る (partAssign.test.ts)。render の外で呼ぶのは間違い (callOutsideRender.test.ts)
//   読む:   part.title / { ...part }       部品が今持っている指定 (プロパティで読む。partAssign.test.ts)
// 登録 (state に置く) は partsInState.test.ts、指定の検査は partProps.test.ts。
// 描くのは、その場所に出る部品 (createUi…) だけ。dialog・menu・popover は画面に場所の無い部品で、render では呼ばない
// (2.0.0-alpha.48、tests/ui/partsNoPlace.test.ts)。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createPopover } from '../../src/ui/popover.js';
import { createMenu } from '../../src/ui/menu.js';
import { createUiScrollPane } from '../../src/ui/scrollPane.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, pressKey, setupApp } from '../_helpers/dom.js';

const title = (): string | undefined => document.querySelector('.ric-dialog__title')?.textContent ?? undefined;
const body = (): string | undefined => document.querySelector('.ric-dialog__body')?.textContent ?? undefined;
const panel = (): string | undefined => document.querySelector('[role="tabpanel"]')?.textContent ?? undefined;
const TABS = [{ key: 'a', label: 'A', children: 'body a' }, { key: 'b', label: 'B', children: 'body b' }];

afterEach(() => vi.restoreAllMocks());

describe('作る: createX(props?, ...children)', () => {
  it('渡した指定と子が、最初の指定と子になる', () => {
    setupApp();
    const dlg = createDialog({ title: '題', open: true }, '本文', { tag: 'b', children: ['太字'] });
    expect({ ...dlg }).toMatchObject({ title: '題', open: true }); // 描く前から読める
    createApp('#app', { dlg }, () => null);
    expect(title()).toBe('題');
    expect(body()).toBe('本文太字');
    expect(document.querySelector('.ric-dialog__body b')!.textContent).toBe('太字');
  });

  it('props を省いて、子だけでも作れる', () => {
    const app = setupApp();
    createApp('#app', { pane: createUiScrollPane('a', ['b', 'c']) }, (s) => s.pane());
    expect(app.querySelector('.ric-scroll-pane')!.textContent).toBe('abc');
  });

  it('部品が持つ値 (open / value / size) は、渡さなければ既定に決まる (tabs の value は先頭の項目)', () => {
    setupApp();
    const dlg = createDialog();
    const tabs = createUiTabs({ items: TABS });
    const acc = createUiAccordion({ items: TABS });
    const split = createUiSplitter();
    expect(dlg.open).toBe(false); // 作った時から読める (partsNoSilence.test.ts)
    expect(tabs.value).toBe('a'); // 項目が配列なら、作った時から先頭の項目 (changeDetail.test.ts)
    createApp('#app', { dlg, tabs, acc, split }, (s) => [s.tabs(), s.acc(), s.split()]);
    expect(dlg.open).toBe(false);
    expect(tabs.value).toBe('a'); // 先頭の項目
    expect(acc.value).toEqual([]);
    expect(split.open).toBe(true);
    expect(split.size).toBe(240);
  });
});

describe('変える: 代入', () => {
  it('代入した指定だけが変わり、ほかの指定と子はそのまま。その場では描かず、描き直しを頼む', async () => {
    setupApp();
    let draws = 0;
    const app = createApp('#app', { dlg: createDialog({ title: '題', open: true, width: 300 }, '本文') }, () => {
      draws += 1;
      return null;
    });
    const before = draws;
    app.dlg.title = '新しい題';
    expect(draws).toBe(before);
    expect(title()).toBe('題');
    await flush(300); // 2 回目の描画が来ないことも見るので、描画の予約の締め切り (200ms) より長く待つ
    expect(draws).toBe(before + 1);
    expect(title()).toBe('新しい題');
    expect(body()).toBe('本文');
    expect({ ...app.dlg }).toMatchObject({ title: '新しい題', open: true, width: 300 });
  });

  it('children に代入すると、前の子と入れ替わる (足されない)', () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: '題', open: true }, '前の本文', '前の本文 2') }, () => null);
    app.dlg.children = ['新しい本文'];
    app.renderNow();
    expect(body()).toBe('新しい本文');
    expect(title()).toBe('題'); // 指定はそのまま

    Object.assign(app.dlg, { title: '題 2', children: ['a', 'b'] }); // 指定と子を一緒に
    app.renderNow();
    expect(title()).toBe('題 2');
    expect(body()).toBe('ab');
  });

  it('値が変わると、onXChange(next, { reason: "api" }) が来る。変わらなければ来ない', () => {
    setupApp();
    const seen: unknown[][] = [];
    const log = (name: string) => (...args: unknown[]): void => { seen.push([name, ...args]); };
    const app = createApp(
      '#app',
      {
        dlg: createDialog({ title: '題', onOpenChange: log('dlg.open') }, '本文'),
        tabs: createUiTabs({ items: TABS, onValueChange: log('tabs.value') }),
        acc: createUiAccordion({ items: TABS, onValueChange: log('acc.value') }),
        split: createUiSplitter({ onSizeChange: log('split.size'), onOpenChange: log('split.open') }),
      },
      (s) => [s.tabs(), s.acc(), s.split()],
    );
    app.dlg.open = false; // 今と同じ値
    app.tabs.value = 'a';
    Object.assign(app.split, { open: true, size: 240 });
    expect(seen).toEqual([]);

    app.dlg.open = true;
    app.tabs.value = 'b';
    app.acc.value = ['b'];
    app.split.size = 300;
    app.split.open = false;
    expect(seen).toEqual([
      ['dlg.open', true, { reason: 'api' }],
      ['tabs.value', 'b', { reason: 'api' }],
      ['acc.value', ['b'], { reason: 'api' }],
      ['split.size', 300, { reason: 'api' }],
      ['split.open', false, { reason: 'api' }],
    ]);

    app.dlg.title = '題 2'; // 値ではない指定では来ない
    expect(seen.length).toBe(5);
    app.renderNow();
    expect(panel()).toBe('body b');
    expect(document.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();
  });

  it('menu の open: true は何もせず知らせる (開く場所が無い)。false は閉じて onOpenChange(false, { reason: "api" }) が来る', async () => {
    const app = setupApp();
    const warn = captureConsole('warn');
    const onOpenChange = vi.fn();
    const handle = createApp('#app', { menu: createMenu({ onOpenChange }, { tag: 'button', children: ['項目'] }) }, () => null);
    expect(handle.menu.open).toBe(false);

    handle.menu.open = true;
    expect(warn.messages()).toEqual(['ricdom: createMenu() opens at a place: use s.key.openAt(element) or s.key.openAt({ x, y }). open = true does nothing.']);
    expect(onOpenChange).not.toHaveBeenCalled();
    await flush();
    expect(handle.menu.open).toBe(false);
    expect(app.querySelector('[role="menu"]:not([inert])')).toBeNull();

    handle.menu.openAt({ x: 10, y: 10 }); // 開くのは openAt (利用者の操作と同じ扱いで 'user')
    await flush();
    await flush();
    expect(app.querySelector('[role="menu"]:not([inert])')!.textContent).toBe('項目');

    handle.menu.open = false;
    expect(onOpenChange.mock.calls).toEqual([[true, { reason: 'user' }], [false, { reason: 'api' }]]);
    expect(handle.menu.open).toBe(false); // 閉じたら false (閉じる動きは待たない)
    await flush();
    expect(app.querySelector('[role="menu"]:not([inert])')).toBeNull();
  });
});

describe('menu と popover の open (開閉は部品が持つ)', () => {
  const cases = [
    ['createMenu', createMenu, '[role="menu"]:not([inert])'],
    ['createPopover', createPopover, '.ric-popover:not([inert])'],
  ] as const;

  // アプリが書く開くボタン (2.0.0-alpha.48 で trigger を廃止。設計書 §77)
  const mount = (create: (typeof cases)[number][1], props: object, ...children: unknown[]) =>
    createApp('#app', { menu: (create as (...a: unknown[]) => ReturnType<typeof createMenu>)(props, ...children) }, (s) =>
      ({ tag: 'button', class: 'opener', 'aria-expanded': String(s.menu.open), onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget), children: ['メニュー'] }),
    );

  it.each(cases)('%s: 利用者が開閉すると、onOpenChange(next, { reason: "user" }) が来る', async (_name, create, bodySelector) => {
    const app = setupApp();
    const onOpenChange = vi.fn();
    mount(create, { onOpenChange }, { tag: 'button', children: ['項目'] });
    const opener = app.querySelector('button.opener') as HTMLButtonElement;

    opener.click();
    await flush();
    expect(app.querySelector(bodySelector)).not.toBeNull();
    expect(onOpenChange.mock.calls).toEqual([[true, { reason: 'user' }]]);

    pressKey(document, 'Escape');
    expect(onOpenChange.mock.calls).toEqual([[true, { reason: 'user' }], [false, { reason: 'user' }]]);
  });

  it.each(cases)('%s: 作るときに open: true を渡しても開かず、知らせる。openAt(ボタン) で開き、同じボタンでもう一度で閉じる', async (name, create, bodySelector) => {
    const app = setupApp();
    const warn = captureConsole('warn');
    const handle = mount(create, { open: true }, { tag: 'button', children: ['項目'] });
    await flush();
    await flush();
    expect(warn.messages()).toContain(`ricdom: ${name}() opens at a place: use s.key.openAt(element) or s.key.openAt({ x, y }). open = true does nothing.`);
    expect(handle.menu.open).toBe(false);
    expect(app.querySelector(bodySelector)).toBeNull();

    const opener = (): HTMLButtonElement => app.querySelector('button.opener') as HTMLButtonElement;
    opener().click();
    await flush();
    await flush();
    expect(handle.menu.open).toBe(true);
    expect(app.querySelector(bodySelector)!.textContent).toBe('項目');
    expect(opener().getAttribute('aria-expanded')).toBe('true');

    opener().click();
    expect(handle.menu.open).toBe(false);
  });

  it.each(cases)('%s: open に関数は渡せない。開発用のビルドでは知らせて、開かない', async (_name, create, bodySelector) => {
    const app = setupApp();
    const warn = captureConsole('warn');
    const handle = createApp('#app', { on: true, menu: create({ open: ((s: { on: boolean }) => s.on) as never }, '項目') }, () => null);
    await flush();
    await flush();
    expect(warn.matching('must be true or false, not a function').length).toBeGreaterThan(0);
    expect(handle.menu.open).toBe(false);
    expect(app.querySelector(bodySelector)).toBeNull();
  });
});

describe('描く: render の中で part(props?, ...children)', () => {
  it('ノードを返すのは render の中だけ (外では null)', () => {
    setupApp();
    const got: unknown[] = [];
    const app = createApp('#app', { tabs: createUiTabs({ items: TABS }) }, (s) => {
      const node = s.tabs();
      got.push(node);
      return node;
    });
    expect(got[0]).toMatchObject({ tag: 'div', class: expect.stringContaining('ric-tabs') });
    expect(app.tabs()).toBeNull();
  });

  it('指定を渡すと、その値で描く。部品は覚えず、onXChange は呼ばず、余分な描き直しも頼まない', async () => {
    setupApp();
    let draws = 0;
    const onValueChange = vi.fn();
    const app = createApp('#app', { tab: 'a', tabs: createUiTabs({ items: TABS, onValueChange }) }, (s) => {
      draws += 1;
      return s.tabs({ value: s.tab });
    });
    expect(panel()).toBe('body a');
    const before = draws;
    app.tab = 'b';
    await flush(300); // 余分な描き直しが来ないことも見るので、描画の予約の締め切り (200ms) より長く待つ
    expect(panel()).toBe('body b');
    expect(app.tabs.value).toBe('a'); // 読めるのは、部品が持っている値 (既定の先頭の項目)
    expect(onValueChange).not.toHaveBeenCalled();
    expect(draws).toBe(before + 1);
  });

  it('描くときに渡した指定と子は残らない (次に何も渡さずに描くと、持っている物に戻る)', () => {
    const root = setupApp();
    let first = true;
    const app = createApp('#app', { pane: createUiScrollPane({ title: '持っている' }, '持っている子') }, (s) => (first ? s.pane({ title: '渡した', class: 'x' }, '渡した子') : s.pane()));
    const seen = (): unknown[] => {
      const pane = root.querySelector('.ric-scroll-pane')!;
      return [pane.getAttribute('title'), pane.classList.contains('x'), pane.textContent];
    };
    expect(seen()).toEqual(['渡した', true, '渡した子']);
    first = false;
    app.renderNow();
    expect(seen()).toEqual(['持っている', false, '持っている子']);
  });
});

describe('関数で渡した指定と子は、描くときにアプリの state で呼ばれる', () => {
  it('関数の指定と子は、state の変化に付いていく', async () => {
    setupApp();
    const dlg = createDialog({ open: true, title: (s: { name: string }) => `題: ${s.name}` }, (s: { n: number }) => `数: ${s.n}`);
    const app = createApp('#app', { name: 'A', n: 1, dlg }, () => null);
    expect(title()).toBe('題: A');
    expect(body()).toBe('数: 1');

    app.name = 'B';
    app.n = 2;
    await app.nextRender();
    expect(title()).toBe('題: B');
    expect(body()).toBe('数: 2');
    // 持っているのは関数のまま。読むと、いまの state で呼んだ値になる
    expect(dlg.title).toBe('題: B');
    app.name = 'C';
    expect(dlg.title).toBe('題: C');
  });

  it('値で渡した子は、渡した時点の内容のまま', async () => {
    setupApp();
    const state = { n: 1 };
    const dlg = createDialog({ open: true, title: `題 ${state.n}` }, `値 ${state.n}`, (s: { n: number }) => ` / 関数 ${s.n}`);
    const app = createApp('#app', { ...state, dlg }, () => null);
    expect(body()).toBe('値 1 / 関数 1');

    app.n = 2;
    await app.nextRender();
    expect(title()).toBe('題 1');
    expect(body()).toBe('値 1 / 関数 2');
  });

  it('関数の子は、配列や null を返してもよい', () => {
    setupApp();
    const dlg = createDialog({ open: true }, (s: { rows: string[] }) => s.rows.map((r) => ({ tag: 'p', children: [r] })), () => null, () => false);
    const app = createApp('#app', { rows: ['x', 'y'], dlg }, () => null);
    expect(Array.from(document.querySelectorAll('.ric-dialog__body p')).map((p) => p.textContent)).toEqual(['x', 'y']);
    app.rows = ['z'];
    app.renderNow();
    expect(body()).toBe('z');
  });

  it('on… の指定は呼ばれない (関数そのものが値)', () => {
    setupApp();
    const onOpenChange = vi.fn();
    const app = createApp('#app', { dlg: createDialog({ title: '題', onOpenChange }, '本文') }, () => null);
    app.renderNow();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(app.dlg.onOpenChange).toBe(onOpenChange);
  });

  it('tabs と accordion の items の children も、関数で渡せる', async () => {
    const root = setupApp();
    const items = [{ key: 'a', label: 'A', children: (s: { n: number }) => `数 ${s.n}` }];
    const app = createApp('#app', { n: 1, tabs: createUiTabs({ items }), acc: createUiAccordion({ items, value: ['a'] }) }, (s) => [s.tabs(), s.acc()]);
    expect(panel()).toBe('数 1');
    expect(root.querySelector('.ric-accordion__body')!.textContent).toBe('数 1');
    app.n = 2;
    await app.nextRender();
    expect(panel()).toBe('数 2');
    expect(root.querySelector('.ric-accordion__body')!.textContent).toBe('数 2');
  });
});

describe('部品が持つ値を関数で渡す (アプリの state から決まる値)', () => {
  it('dialog: 利用者の操作では書き換わらず、onOpenChange だけが来る', async () => {
    setupApp();
    const calls: unknown[][] = [];
    const dlg = createDialog({ title: '題', open: (s: { shown: boolean }) => s.shown, onOpenChange: (...a: unknown[]) => calls.push(a) }, '本文');
    const app = createApp('#app', { shown: true, dlg }, () => null);
    expect(document.querySelector('[role="dialog"]:not([inert])')).not.toBeNull();

    pressKey(document, 'Escape');
    await flush(300); // 閉じないことを確かめるので、決まった時間だけ待つ
    expect(calls).toEqual([[false, { reason: 'escape' }]]);
    expect(dlg.open).toBe(true); // 関数のまま (読むと state の値)
    expect(document.querySelector('.ric-dialog')!.className).toContain('ric-dialog--open'); // アプリが変えるまで、開いたまま

    app.shown = false; // アプリが state を変えると閉じる
    await app.nextRender();
    expect(document.querySelector('.ric-dialog')!.className).not.toContain('ric-dialog--open');
  });

  it('tabs: タブを押しても、アプリが state を変えるまで表示は変わらない', async () => {
    const root = setupApp();
    const onValueChange = vi.fn();
    const tabs = createUiTabs({ items: TABS, value: (s: { tab: string }) => s.tab, onValueChange });
    const app = createApp('#app', { tab: 'a', tabs }, (s) => s.tabs());

    (root.querySelectorAll('[role="tab"]')[1] as HTMLElement).click();
    await flush(300); // 変わらないことを確かめるので、決まった時間だけ待つ
    expect(onValueChange.mock.calls).toEqual([['b', { reason: 'user' }]]);
    expect(tabs.value).toBe('a'); // 関数のまま (読むと state の値)
    expect(panel()).toBe('body a');

    app.tab = 'b';
    await app.nextRender();
    expect(panel()).toBe('body b');
  });

  it('splitter: 矢印キーでも size は書き換わらず、onSizeChange だけが来る', async () => {
    const root = setupApp();
    const onSizeChange = vi.fn();
    const split = createUiSplitter({ size: (s: { w: number }) => s.w, onSizeChange });
    const app = createApp('#app', { w: 200, split }, (s) => s.split());
    const divider = (): HTMLElement => root.querySelector('.ric-splitter__divider')!;

    divider().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await flush(300); // 変わらないことを確かめるので、決まった時間だけ待つ
    expect(onSizeChange.mock.calls).toEqual([[210, { reason: 'user' }]]);
    expect(split.size).toBe(200); // 関数のまま (読むと state の値)
    expect(divider().getAttribute('aria-valuenow')).toBe('200');

    app.w = 210;
    await app.nextRender();
    expect(divider().getAttribute('aria-valuenow')).toBe('210');
  });

  it('render の外で値を渡すと、関数は渡した値に置き換わる (指定を重ねるので)', () => {
    setupApp();
    const onValueChange = vi.fn();
    const tabs = createUiTabs({ items: TABS, value: (s: { tab: string }) => s.tab, onValueChange });
    const app = createApp('#app', { tab: 'a', tabs }, (s) => s.tabs());
    tabs.value = 'b';
    expect(tabs.value).toBe('b');
    expect(onValueChange.mock.calls).toEqual([['b', { reason: 'api' }]]);
    app.renderNow();
    expect(panel()).toBe('body b');
  });
});

describe('知らない名前の指定', () => {
  it('開発用のビルドでは、使える名前の一覧と一緒に知らせる (作るとき・変えるとき・描くとき)', () => {
    setupApp();
    const warn = captureConsole('warn');
    const loose = (p: object): never => p as never;

    const dlg = createDialog(loose({ titel: '題' }));
    expect(warn.messages()).toEqual(['ricdom: createDialog has no prop "titel". Available: title, actions, open, onOpenChange, width, returnFocus, closeLabel, children']);

    const app = createApp('#app', { dlg, tabs: createUiTabs({ items: TABS }) }, (s) => s.tabs(loose({ active: 'a' })));
    Object.assign(app.dlg, { defaultOpen: true });
    app.renderNow();
    expect(warn.messages().map((m) => m.slice(0, m.indexOf('. ')))).toEqual([
      'ricdom: createDialog has no prop "titel"',
      'ricdom: createUiTabs has no prop "active"',
      'ricdom: createDialog has no prop "defaultOpen"',
    ]);
  });
});

describe('1 つの部品を 1 回の描画で 2 か所に描く', () => {
  // 場所ごとに渡した指定と子は、その場所だけで使う。渡さなかった物は、部品が持っている物 (混ざらないことの表は partPlaces.test.ts)

  it('tooltip: 渡さなかった指定と子は、前の場所の物ではなく、部品が持っている物になる', async () => {
    const root = setupApp();
    const app = createApp('#app', { tip: createUiTooltip({ content: '', placement: 'right' }, '持っている子') }, (s) => [
      s.tip({ content: 'A の説明', placement: 'left' }, { tag: 'button', children: ['A'] }),
      s.tip({ content: 'B の説明' }), // placement も子も渡さない
    ]);
    const spans = root.querySelectorAll('.ric-tooltip');
    expect(Array.from(spans).map((el) => el.textContent)).toEqual(['A', '持っている子']);

    spans[1]!.dispatchEvent(new Event('mouseenter'));
    await flush();
    expect(root.querySelector('[role="tooltip"]')!.className).toContain('ric-tooltip__popup--right');
    expect(app.tip.placement).toBe('right');
  });

  it('tooltip: 場所ごとに全部渡せば、それぞれの子と placement で描かれる', async () => {
    const root = setupApp();
    createApp('#app', { tip: createUiTooltip({ content: '' }) }, (s) => [
      s.tip({ content: '説明', placement: 'left' }, { tag: 'button', children: ['A'] }),
      s.tip({ content: '説明', placement: 'right' }, { tag: 'button', children: ['B'] }),
    ]);
    const spans = root.querySelectorAll('.ric-tooltip');
    expect(Array.from(spans).map((el) => el.textContent)).toEqual(['A', 'B']);

    spans[0]!.dispatchEvent(new Event('mouseenter'));
    await flush();
    expect(root.querySelector('[role="tooltip"]')!.className).toContain('ric-tooltip__popup--left');
    spans[0]!.dispatchEvent(new Event('mouseleave'));
    spans[1]!.dispatchEvent(new Event('mouseenter'));
    await flush();
    expect(root.querySelector('[role="tooltip"]')!.className).toContain('ric-tooltip__popup--right');
    expect(root.querySelector('[role="tooltip"]')!.textContent).toBe('説明');
  });

  it('collapseBox: 渡さなかった open と子は、前の場所の物ではなく、部品が持っている物になる', () => {
    const root = setupApp();
    createApp('#app', { box: createUiCollapseBox() }, (s) => [
      s.box({ key: 'a', open: true }, 'A の中身'),
      s.box({ key: 'b' }), // open も子も渡さない
    ]);
    const boxes = root.querySelectorAll('.ric-collapse-box');
    expect(Array.from(boxes).map((el) => el.textContent)).toEqual(['A の中身', '']);
    expect(Array.from(boxes).map((el) => el.hasAttribute('inert'))).toEqual([false, true]);
  });

  it('collapseBox: 場所ごとに全部渡せば、key ごとに別々に開閉する', () => {
    const root = setupApp();
    const open = { a: true, b: false };
    const app = createApp('#app', { box: createUiCollapseBox() }, (s) => [
      s.box({ key: 'a', open: open.a, id: 'box-a' }, 'A の中身'),
      s.box({ key: 'b', open: open.b, id: 'box-b' }, 'B の中身'),
    ]);
    expect(root.querySelector('#box-a')!.textContent).toBe('A の中身');
    // 閉じた箱も文書に残り、inert (2.0.0-alpha.53、設計書 §85)
    expect(root.querySelector('#box-b')!.hasAttribute('inert')).toBe(true);
    expect(root.querySelector('#box-a')!.hasAttribute('inert')).toBe(false);

    open.b = true;
    app.renderNow();
    expect(root.querySelector('#box-a')!.textContent).toBe('A の中身');
    expect(root.querySelector('#box-b')!.textContent).toBe('B の中身');
  });
});
