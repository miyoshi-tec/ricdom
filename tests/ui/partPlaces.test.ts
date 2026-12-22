// 描画によって、部品が持っている物は書き換わらない (2.0.0-alpha.57)。規則は 2 つ:
//   呼ぶ = 描く: 渡した指定と子は、その描画の、その場所だけで使う
//   代入 = 変える: 次に代入するまで残る
// 描く値は「渡した値 → 持っている値 → 部品の既定」。
//
// 前半は、値を持つ部品 6 つ × 描く場所 (ページ・開いた dialog の中) の表。どの行も、同じ部品を 2 か所に描き、
// 片方にだけ値と on… を渡して、混ざらないことを見る (渡す場所が先のときと後のときの両方)。
// 指定を渡さずに呼んだときの動きは partsUnified.test.ts、代入は partAssign.test.ts、render の外で呼んだときは
// callOutsideRender.test.ts。splitter のドラッグは tests/browser/partPlaces.test.ts。
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { flush, setupApp } from '../_helpers/dom.js';

type Any = any;
const ITEMS = [{ key: 'a', label: 'a', children: 'body a' }, { key: 'b', label: 'b', children: 'body b' }];

interface Kind {
  name: string;
  /** 値の指定の名前と、変わったことの知らせ */
  key: string;
  on: string;
  /** 必須の指定 */
  base: object;
  make: (props: object) => Any;
  /** はじめの値と、operate したあとの値 */
  a: unknown;
  b: unknown;
  /** 利用者の操作 (a → b) */
  operate: (place: Element) => void;
  /** その場所に見えている値 */
  shown: (place: Element) => unknown;
}
const click = (el: Element | null | undefined): void => (el as HTMLElement).click();
const openHeaders = (place: Element, sel: string): string[] => [...place.querySelectorAll(`${sel}[aria-expanded="true"]`)].map((h) => h.textContent!.trim());
const KINDS: Kind[] = [
  {
    name: 'tabs の value', key: 'value', on: 'onValueChange', base: { items: ITEMS }, make: ui.createUiTabs as Any, a: 'a', b: 'b',
    operate: (p) => click(p.querySelectorAll('[role="tab"]')[1]),
    shown: (p) => p.querySelector('[role="tab"][aria-selected="true"]')!.textContent,
  },
  {
    name: 'accordion の value', key: 'value', on: 'onValueChange', base: { items: ITEMS }, make: ui.createUiAccordion as Any, a: ['a'], b: ['a', 'b'],
    operate: (p) => click(p.querySelectorAll('.ric-accordion__header')[1]),
    shown: (p) => openHeaders(p, '.ric-accordion__header'),
  },
  {
    name: 'splitter の open', key: 'open', on: 'onOpenChange', base: {}, make: ui.createUiSplitter as Any, a: true, b: false,
    operate: (p) => click(p.querySelector('.ric-splitter__collapse-btn')),
    shown: (p) => !p.querySelector('.ric-splitter--collapsed'),
  },
  {
    name: 'splitter の size', key: 'size', on: 'onSizeChange', base: {}, make: ui.createUiSplitter as Any, a: 200, b: 210,
    operate: (p) => p.querySelector('[role="separator"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })),
    shown: (p) => Number(p.querySelector('[role="separator"]')!.getAttribute('aria-valuenow')),
  },
  {
    name: 'tweakPanel の openFolders', key: 'openFolders', on: 'onOpenFoldersChange', base: { data: { f: { x: 1 }, g: { y: 2 } } }, make: ui.createUiTweakPanel as Any, a: ['f'], b: ['f', 'g'],
    operate: (p) => click(p.querySelectorAll('.ric-tweak-folder__header')[1]),
    shown: (p) => openHeaders(p, '.ric-tweak-folder__header'),
  },
  {
    name: 'mdEditor の value', key: 'value', on: 'onValueChange', base: {}, make: createUiMdEditor as Any, a: '# a', b: '# ab',
    operate: (p) => {
      const field = p.querySelector('textarea')!;
      field.value += 'b';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    },
    shown: (p) => p.querySelector('textarea')!.value,
  },
];
const WHERES = ['ページ', '開いた dialog の中'] as const;
type Where = (typeof WHERES)[number];
const TABLE = KINDS.flatMap((k) => WHERES.map((w) => [k.name, w, k] as const));

/** 部品 1 つを、places の数だけ描く。places は描くたびに読むので、途中で中身を変えられる */
const mount = (where: Where, part: Any, places: (object | undefined)[]) => {
  setupApp();
  const draw = (s: Any): Any => places.map((p, i) => ({ tag: 'div', key: `p${i}`, class: `p${i}`, children: [p ? s.part(p) : s.part()] }));
  const app = createApp(
    '#app',
    { n: 0, part, dlg: ui.createDialog({ open: true }, where === 'ページ' ? 'x' : draw) },
    (s) => (where === 'ページ' ? draw(s) : 'page'),
  ) as Any;
  return { app, at: (i: number): Element => document.querySelector(`.p${i}`)! };
};

describe('値を渡していない場所', () => {
  it.each(TABLE)('%s (%s): 利用者の操作で、持っている値が変わり、知らせが来る。同じ部品のほかの場所も変わる', (_n, where, k) => {
    const on = vi.fn();
    const { app, at } = mount(where, k.make({ ...k.base, [k.key]: k.a, [k.on]: on }), [undefined, undefined]);
    k.operate(at(1));
    app.renderNow();
    expect(app.part[k.key]).toEqual(k.b);
    expect([k.shown(at(0)), k.shown(at(1))]).toEqual([k.b, k.b]);
    expect(on.mock.calls).toEqual([[k.b, expect.objectContaining({ reason: 'user' })]]);
  });
});

describe.each([['先に描く場所にだけ渡す', 0], ['後に描く場所にだけ渡す', 1]] as const)('2 か所のうち、%s', (_d, given) => {
  const other = 1 - given;
  const setup = (where: Where, k: Kind) => {
    const heldOn = vi.fn(); // 作るときに渡した on…
    const givenOn = vi.fn(); // 描くときに渡した on…
    const places: (object | undefined)[] = [undefined, undefined];
    places[given] = { [k.key]: k.a, [k.on]: givenOn };
    const m = mount(where, k.make({ ...k.base, [k.key]: k.a, [k.on]: heldOn }), places);
    return { ...m, places, heldOn, givenOn, shown: () => [k.shown(m.at(given)), k.shown(m.at(other))] };
  };

  it.each(TABLE)('%s (%s): 渡した場所の操作は、渡した on… に知らせるだけ。持っている値も、ほかの場所も変わらない', (_n, where, k) => {
    const t = setup(where, k);
    k.operate(t.at(given));
    t.app.renderNow();
    expect(t.givenOn.mock.calls).toEqual([[k.b, expect.objectContaining({ reason: 'user' })]]);
    expect(t.heldOn).not.toHaveBeenCalled();
    expect(t.app.part[k.key]).toEqual(k.a);
    expect(t.shown()).toEqual([k.a, k.a]);
  });

  it.each(TABLE)('%s (%s): 渡していない場所の操作は、持っている値を変え、持っている on… に知らせる。渡した場所は変わらない', (_n, where, k) => {
    const t = setup(where, k);
    k.operate(t.at(other));
    t.app.renderNow();
    expect(t.heldOn.mock.calls).toEqual([[k.b, expect.objectContaining({ reason: 'user' })]]);
    expect(t.givenOn).not.toHaveBeenCalled();
    expect(t.app.part[k.key]).toEqual(k.b);
    expect(t.shown()).toEqual([k.a, k.b]);
  });

  it.each(TABLE)('%s (%s): 代入は、持っている値を変え、渡した on… にも届く。渡した場所の見た目は渡した値のまま', (_n, where, k) => {
    const t = setup(where, k);
    t.app.part[k.key] = k.b;
    expect(t.givenOn.mock.calls).toEqual([[k.b, { reason: 'api' }]]);
    expect(t.app.part[k.key]).toEqual(k.b); // 読むと、描く前でも後でも、持っている値
    t.app.renderNow();
    expect(t.app.part[k.key]).toEqual(k.b);
    expect(t.shown()).toEqual([k.a, k.b]);
  });

  it.each(TABLE)('%s (%s): 渡すのをやめると、持っている値と on… に戻る', async (_n, where, k) => {
    const t = setup(where, k);
    // dialog は、開くと最初の欄にフォーカスを置く。フォーカスのある欄の文字は、コアが書かない (編集中ガード) ので外す
    await flush();
    (document.activeElement as HTMLElement).blur();
    t.app.part[k.key] = k.b;
    t.places[given] = undefined;
    t.givenOn.mockClear();
    t.app.n = 1;
    await flush();
    expect(t.shown()).toEqual([k.b, k.b]);
    t.app.part[k.key] = k.a;
    expect(t.givenOn).not.toHaveBeenCalled();
    expect(t.heldOn.mock.calls).toEqual([[k.a, { reason: 'api' }]]);
  });
});

describe('アプリが値を持つ: 描くたびに値を渡し、on… で state を変える', () => {
  const mountOwned = (k: Kind, extra: (s: Any, next: unknown) => void = () => {}) => {
    setupApp();
    const app = createApp('#app', { v: k.a, part: k.make(k.base) }, (s: Any) => ({
      tag: 'div', class: 'p0', children: [s.part({ [k.key]: s.v, [k.on]: (next: unknown) => { s.v = next; extra(s, next); } })],
    })) as Any;
    return { app, at: (): Element => document.querySelector('.p0')! };
  };

  it.each(KINDS.map((k) => [k.name, k] as const))('%s: 操作しても代入しても、state を通って見た目が変わる', async (_n, k) => {
    const { app, at } = mountOwned(k);
    k.operate(at());
    await flush();
    expect(app.v).toEqual(k.b);
    expect(k.shown(at())).toEqual(k.b);
    app.part[k.key] = k.a;
    await flush();
    expect(app.v).toEqual(k.a);
    expect(k.shown(at())).toEqual(k.a);
  });

  it('持っている値と同じ値の代入も、渡されている値と違えば知らせる (黙って効かなくならない)', async () => {
    const k = KINDS[0]!;
    const { app, at } = mountOwned(k);
    k.operate(at()); // 持っている値は既定の 'a' のまま、アプリの値は 'b'
    expect(app.part.value).toBe('a');
    app.part.value = 'a'; // 描き直す前でも
    expect(app.v).toBe('a');
    k.operate(at());
    await flush();
    app.part.value = 'a'; // 描き直した後でも
    await flush();
    expect(k.shown(at())).toBe('a');
  });

  it('on… の中で同じ値を部品にも代入しても、終わらなくならない', async () => {
    for (const k of KINDS) {
      let calls = 0;
      const { app, at } = mountOwned(k, (s, next) => { calls += 1; s.part[k.key] = next; });
      k.operate(at());
      await flush();
      expect(calls).toBeLessThanOrEqual(2);
      expect(app.part[k.key]).toEqual(k.b);
      expect(k.shown(at())).toEqual(k.b);
    }
  });

  it('関数で渡した値も同じ: 操作では持っている値は変わらず、知らせるだけ', async () => {
    const k = KINDS[0]!;
    setupApp();
    const on = vi.fn();
    const app = createApp('#app', { v: 'a', part: ui.createUiTabs({ items: ITEMS }) }, (s) => s.part({ value: (st: Any) => st.v, onValueChange: on })) as Any;
    k.operate(document.body);
    await flush();
    expect(on.mock.calls).toEqual([['b', { reason: 'user' }]]);
    expect(app.part.value).toBe('a');
    expect(k.shown(document.body)).toBe('a');
    app.v = 'b';
    await flush();
    expect(k.shown(document.body)).toBe('b');
    app.part.value = 'b'; // 持っている値が変わった
    app.part.value = 'b'; // 持っている値も、渡されている値 (関数の結果) も同じ
    expect(on.mock.calls.slice(1)).toEqual([['b', { reason: 'api' }]]);
  });
});

describe('閉じて止まっている場所', () => {
  it.each(KINDS.map((k) => [k.name, k] as const))('%s: 閉じた collapseBox の中でも、代入は描いたときに渡した on… に届く。開くと今の値で描く', async (_n, k) => {
    setupApp();
    const on = vi.fn();
    const app = createApp('#app', { given: false, box: ui.createUiCollapseBox({ open: true }), part: k.make({ ...k.base, [k.key]: k.a }) }, (s: Any) => ({
      tag: 'div', class: 'p0', children: [s.box((st: Any) => st.part(st.given ? { [k.key]: k.a, [k.on]: on } : { [k.on]: on }))],
    })) as Any;
    const at = (): Element => document.querySelector('.p0')!;
    app.box.open = false;
    await flush();
    app.part[k.key] = k.b;
    await flush();
    expect(on.mock.calls).toEqual([[k.b, { reason: 'api' }]]);
    expect(k.shown(at())).toEqual(k.a); // 止まっている
    app.box.open = true;
    await flush();
    expect(k.shown(at())).toEqual(k.b);
    app.given = true; // 値を渡し始めると渡した値、やめると持っている値
    await flush();
    expect(k.shown(at())).toEqual(k.a);
    app.given = false;
    await flush();
    expect(k.shown(at())).toEqual(k.b);
  });

  it('collapseBox: 片方にだけ open を渡して閉じると、その場所だけ、最後に開いていたときの中身のまま止まる', async () => {
    setupApp();
    const app = createApp('#app', { left: true, n: 1, box: ui.createUiCollapseBox({ open: true }, (s: Any) => `n=${s.n}`) }, (s: Any) => [
      s.box({ key: 'l', open: s.left }), s.box({ key: 'r' }),
    ]) as Any;
    const texts = (): (string | null)[] => [...document.querySelectorAll('.ric-collapse-box')].map((e) => e.textContent);
    app.left = false;
    app.n = 2;
    await flush();
    expect(texts()).toEqual(['n=1', 'n=2']);
    expect(app.box.open).toBe(true);
    app.left = true;
    await flush();
    expect(texts()).toEqual(['n=2', 'n=2']);
  });
});

describe('渡した指定と子は、その場所だけ', () => {
  it('次の描画で省けば、持っている指定か、部品の既定に戻る', async () => {
    setupApp();
    const app = createApp('#app', { pill: true, tabs: ui.createUiTabs({ items: ITEMS }) }, (s) => s.tabs(s.pill ? { variant: 'pill' } : {}));
    expect(document.querySelector('.ric-tabs--pill')).not.toBeNull();
    expect('variant' in app.tabs).toBe(false);
    app.pill = false;
    await flush();
    expect(document.querySelector('.ric-tabs--pill')).toBeNull();
  });

  it('s.pane(...items) が 0 件になると、消した行が画面から消える', async () => {
    setupApp();
    const app = createApp('#app', { items: ['x', 'y'], pane: ui.createUiScrollPane() }, (s) => s.pane(...s.items.map((t) => ({ tag: 'p' as const, children: [t] }))));
    expect(document.querySelector('.ric-scroll-pane')!.textContent).toBe('xy');
    app.items = [];
    await flush();
    expect(document.querySelector('.ric-scroll-pane')!.textContent).toBe('');
  });

  it('undefined を渡した指定は、渡していないのと同じ (ui… の部品と同じ)。null は渡した値', () => {
    setupApp();
    createApp('#app', { n: 0, tabs: ui.createUiTabs({ items: ITEMS, value: 'b', variant: 'pill' }), pane: ui.createUiScrollPane({ title: 't' }) }, (s) => [
      ui.uiButton({ variant: undefined }, 'x'), // 部品の既定
      s.tabs({ value: undefined, variant: undefined }),
      s.pane({ title: undefined, class: 'u' }),
      s.pane({ title: null as never, class: 'n' }),
    ]);
    expect(document.querySelector('.ric-tabs--pill [aria-selected="true"]')!.textContent).toBe('b');
    expect(document.querySelector('.u')!.getAttribute('title')).toBe('t');
    expect(document.querySelector('.n')!.hasAttribute('title')).toBe(false);
  });

  it('部品の中に、同じ部品を描いても、外の場所の指定と子は変わらない', () => {
    setupApp();
    createApp('#app', { box: ui.createUiCollapseBox() }, (s: Any) =>
      s.box({ key: 'out', open: true, id: 'out' }, 'A', () => s.box({ key: 'in', open: true, id: 'in' }, 'B'), 'C'),
    );
    expect(document.querySelector('#out')!.textContent).toBe('ABC');
    expect(document.querySelector('#in')!.textContent).toBe('B');
  });

  it('1 つの箱を多くの行に描く: 行ごとの key・open・中身は混ざらず、行の開閉で部品は何も覚えない', async () => {
    setupApp();
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: i, open: i % 3 === 0 }));
    const app = createApp('#app', { rows, box: ui.createUiCollapseBox() }, (s) =>
      s.rows.map((r) => (r.open ? s.box({ key: String(r.id), open: true }, `row ${r.id}`) : s.box({ key: String(r.id) }, () => { throw new Error('閉じた行の中身を作った'); }))),
    );
    const open = (): string[] => [...document.querySelectorAll('.ric-collapse-box:not([inert])')].map((e) => e.textContent!);
    expect(open()).toEqual(rows.filter((r) => r.open).map((r) => `row ${r.id}`));
    app.rows = rows.map((r) => ({ ...r, open: r.id === 5 }));
    await flush();
    expect(open()).toEqual(['row 5']);
    expect({ ...app.box }).toEqual({});
    expect(app.box.children).toEqual([]);
  });

  it('splitter: 操作には、その場所で渡した placement・minSize・maxSize が使われる', () => {
    setupApp();
    const seen: number[] = [];
    createApp('#app', { split: ui.createUiSplitter({ size: 200, onSizeChange: (n) => seen.push(n) }) }, (s) => [
      s.split({ placement: 'right', maxSize: 205 }), s.split({ placement: 'top' }),
    ]);
    const press = (i: number, key: string): void => { document.querySelectorAll('[role="separator"]')[i]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); };
    press(0, 'ArrowRight'); // 右に置いた側は、→ で縮む
    press(0, 'ArrowLeft');
    press(0, 'ArrowLeft'); // 205 で止まる
    press(0, 'ArrowDown'); // 横の splitter では何もしない
    press(1, 'ArrowDown');
    expect(seen).toEqual([190, 200, 205, 215]);
  });

  it('tooltip: 渡さなかった placement は、前の場所の物ではなく、持っている物か既定', async () => {
    setupApp();
    createApp('#app', { tip: ui.createUiTooltip({ content: '共通' }) }, (s) => [
      s.tip({ content: 'A の説明', placement: 'left' }, { tag: 'button', children: ['A'] }), s.tip({ placement: 'right' }, 'B'), s.tip('C'),
    ]);
    const popup = document.querySelector('[role="tooltip"]')!;
    const seen: string[] = [];
    for (const el of document.querySelectorAll('.ric-tooltip')) {
      el.dispatchEvent(new Event('mouseenter'));
      await flush();
      seen.push(`${el.textContent}:${popup.textContent}:${/__popup--(\w+)/.exec(popup.className)![1]}`);
      el.dispatchEvent(new Event('mouseleave'));
    }
    expect(seen).toEqual(['A:A の説明:left', 'B:共通:right', 'C:共通:bottom']); // jsdom では、既定の 'auto' は下
  });
});

describe('描画は、部品が持っている物を書き換えない', () => {
  // [作る関数, 作るときの指定, 描くときに渡す指定]
  const PARTS: [string, (...a: Any[]) => Any, object, object][] = [
    ['createUiTabs', ui.createUiTabs as Any, { items: () => ITEMS }, { value: 'b', variant: 'pill', onValueChange: () => {} }],
    ['createUiAccordion', ui.createUiAccordion as Any, { items: ITEMS }, { value: ['b'], multi: false }],
    ['createUiCollapseBox', ui.createUiCollapseBox as Any, {}, { open: true, key: 'k', direction: 'both' }],
    ['createUiSplitter', ui.createUiSplitter as Any, {}, { open: false, size: 90, placement: 'right', side: 'S' }],
    ['createUiScrollPane', ui.createUiScrollPane as Any, {}, { class: 'c', follow: 'none' }],
    ['createUiTooltip', ui.createUiTooltip as Any, {}, { content: 'c', placement: 'left' }],
    ['createUiTweakPanel', ui.createUiTweakPanel as Any, { data: { f: { x: 1 } } }, { openFolders: ['f'], title: 't' }],
    ['createUiMdEditor', createUiMdEditor as Any, {}, { value: 'v', rows: 3 }],
  ];

  it('前提: その場所に出る部品 (createUi…) を全部並べている', () => {
    expect(PARTS.map(([n]) => n).sort()).toEqual(Object.keys({ ...ui, createUiMdEditor }).filter((n) => n.startsWith('createUi')).sort());
  });

  it.each(PARTS)('%s', (name, make, held, given) => {
    setupApp();
    const app = createApp('#app', { on: false, part: make(held) }, (s: Any) => (s.on ? s.part(given, ...(/Tabs|Accordion|Tweak|MdEditor/.test(name) ? [] : ['子'])) : null)) as Any;
    const before = { ...app.part };
    const children = app.part.children;
    app.on = true;
    app.renderNow();
    app.renderNow();
    expect(document.querySelector('#app')!.children.length).toBeGreaterThan(1); // 描けている
    expect({ ...app.part }).toEqual(before);
    expect(app.part.children).toBe(children);
  });
});

describe('部品の既定は、読むたびに決める', () => {
  it('既定の配列は部品ごとの物。その場で変えても、ほかの部品には漏れない', () => {
    const [a, b] = [ui.createUiAccordion({ items: ITEMS }), ui.createUiAccordion({ items: ITEMS })];
    a.value!.push('a');
    expect(b.value).toEqual([]);
    const [p, q] = [ui.createUiTweakPanel({ data: {} }), ui.createUiTweakPanel({ data: {} })];
    p.openFolders!.push('f');
    expect(q.openFolders).toEqual([]);
  });

  it('tabs: items が関数でも、アプリに置いた後なら、描く前から先頭の項目が読める', () => {
    setupApp();
    const app = createApp('#app', { keys: ['x', 'y'], tabs: ui.createUiTabs({ items: (s: { keys: string[] }) => s.keys.map((key) => ({ key, label: key })) }) }, () => null);
    expect(app.tabs.value).toBe('x');
    expect({ ...app.tabs }).toMatchObject({ value: 'x' });
    app.keys = ['y', 'x']; // まだ選んでいないので、先頭のまま
    expect(app.tabs.value).toBe('y');
    app.tabs.value = 'x';
    app.keys = ['y', 'z', 'x'];
    expect(app.tabs.value).toBe('x'); // 選んだ後は、選んだ物
  });

  it('tabs: items の関数の中で s.tabs.value を読んでも、終わらなくならない', () => {
    setupApp();
    const app = createApp('#app', { tabs: ui.createUiTabs({ items: (s: Any) => ['a', 'b'].map((key) => ({ key, label: s.tabs.value === key ? `[${key}]` : key })) }) }, (s) => s.tabs()) as Any;
    expect(app.tabs.value).toBe('a');
    expect(document.querySelector('[aria-selected="true"]')!.textContent).toBe('[a]');
  });

  it('delete と undefined の代入で、持っている値が無くなると、すぐ既定が読める。並ぶ名前は変わらない', () => {
    setupApp();
    const on = vi.fn();
    const app = createApp('#app', { split: ui.createUiSplitter({ size: 300, onSizeChange: on }) }, (s) => s.split());
    delete (app.split as Any).size;
    expect(app.split.size).toBe(240);
    expect(Object.keys(app.split).sort()).toEqual(['onSizeChange', 'open', 'size']);
    app.split.size = 240; // 既定と同じ値なので、変わっていない
    expect(on).not.toHaveBeenCalled();
    app.split.size = 300;
    app.split.size = undefined as never;
    expect(on.mock.calls).toEqual([[300, { reason: 'api' }], [240, { reason: 'api' }]]);
  });
});
