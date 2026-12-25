// 実ブラウザ: 押す操作をする部品は、押している間だけ中身が 1px 沈む (2.0.0-alpha.55、CSS の B 案、オーナー決定)。
//
// オーナー「ラジオボタン、チェックボックス、セレクト、タブ、メニューなど、押す操作をする部品は、押している間だけ1px沈むという
// 共通の操作ルールに統一してください。周囲のレイアウトや既存のアニメーションに影響を与えないこと、マウス・タッチ・キーボード
// 操作への配慮もお願いします。」
// 同日「押したときに1px沈む表現については、見た目が移動してもクリック判定領域は変わらないことを原則としてください。」
//
// 決まり (src/ui/cssTemplates.ts の PRESS_CSS):
//   - 沈むのは中身 (文字・アイコン・チェックの印・select の矢印・色の見本) だけ。部品の箱は動かない: 大きさも位置も、
//     押せる範囲 (どの点を押すとその部品か) も、となりの部品も変わらない。上の余白を 1px 増やし、下の余白を 1px 減らす
//     (link のボタンは透明な枠の太さ、splitter のたたむボタンは中のアイコンの translate)。
//   - 動きの時間は持たない (押した瞬間に沈み、離した瞬間に戻る)。動きを減らす設定でも同じ。
//   - :disabled・aria-disabled="true"・無効のチェックボックスとラジオ・inert の中は沈まない。
//   - キーボード: Space を押している間は、ボタンとタブが :active になる (Chromium・WebKit で確かめた)。チェックボックスと
//     ラジオは中の <input> が :active になり、ラベルは :has() で沈む。Enter は押した瞬間に押したことになり、:active の間が無い。
//     Firefox はボタンを Space で :active にしない (Mozilla bug 68851) ので、ボタンとタブは沈まない。テストは
//     ブラウザの名前ではなく、Space で :active になるかを調べて分ける (tests/_helpers/keyboard.ts)。
//
// 中身の位置の測り方: 中身が DOM の子 (文字・アイコン・input) なら、子をすべて囲む Range の上端。子の translate も入る。
// select と色の入力は、中身がブラウザの描く物で DOM に無いので、枠の上の太さ + 上の余白 (中身の箱の上端)。
// マウスとキーは vitest.config.ts のコマンド (Playwright の mouse.down / keyboard.down) で「押したまま」にする。

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commands } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import type { App } from '../../src/types.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { uiCheckbox } from '../../src/ui/checkbox.js';
import { uiColor } from '../../src/ui/color.js';
import { uiIcon } from '../../src/ui/icon.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { uiRange } from '../../src/ui/range.js';
import { uiSelect } from '../../src/ui/select.js';
import { uiRow } from '../../src/ui/row.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { flush, motionDone, setupApp } from '../_helpers/dom.js';
import { type SpaceKind, spaceMakesActive } from '../_helpers/keyboard.js';
import { parkPointer } from '../_helpers/pointer.js';

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    mouseDown: (selector: string, offsetX?: number, offsetY?: number) => Promise<void>;
    mouseUp: () => Promise<void>;
    keyDown: (key: string) => Promise<void>;
    keyUp: (key: string) => Promise<void>;
    emulateReducedMotion: (on: boolean) => Promise<void>;
  }
}

injectStyles(document);

const plus = { p: ['M12 5v14', 'M5 12h14'] };

// 1 つの画面に、押す部品をすべて並べる。浮かぶ面 (dialog・menu・toast) は開いて置く
const draw = async (): Promise<App<Record<string, unknown>>> => {
  const el = setupApp();
  applyTheme(el, { palette: 'light' });
  const state = {
    tabs: createUiTabs({ items: [{ key: 'a', label: 'タブ A', children: ['a'] }, { key: 'b', label: 'タブ B', children: ['b'] }] }),
    pill: createUiTabs({ variant: 'pill', items: [{ key: 'a', label: 'ピル A', children: ['a'] }, { key: 'b', label: 'ピル B', children: ['b'] }] }),
    acc: createUiAccordion({ items: [{ key: 'a', label: '見出し', children: ['中身'] }] }),
    tweak: createUiTweakPanel(),
    split: createUiSplitter(),
    dlg: createDialog({ title: 'ダイアログ' }, '本文'),
    menu: createMenu(uiButton({ id: 'menuItem' }, '項目'), uiButton({ id: 'menuItem2' }, '項目 2')),
    toast: createToast(),
    picked: 'a',
    on: false,
  };
  const app = createApp(el, state, (s) => ({
    tag: 'div',
    children: [
      uiRow({ id: 'row' },
        uiButton({ id: 'bDefault' }, '保存'),
        uiButton({ id: 'bPrimary', variant: 'primary' }, '主'),
        uiButton({ id: 'bGhost', variant: 'ghost' }, '影'),
        uiButton({ id: 'bLink', variant: 'link' }, 'リンク'),
        uiButton({ id: 'bIcon', 'aria-label': '足す' }, uiIcon(plus)),
        uiButton({ id: 'bNext' }, 'となり'),
      ),
      uiRow(
        uiSelect({ id: 'sel', value: 'a', options: ['a', 'b'] }),
        uiColor({ value: '#336699' }),
        uiCheckbox({ class: 'chk', checked: s.on, onchange: (ev: Event) => { s.on = (ev.target as HTMLInputElement).checked; } }, 'チェック'),
        uiRadiobutton({ name: 'pick', value: s.picked, options: ['a', 'b'] }),
        uiRange({ value: 40 }),
      ),
      uiRow(
        uiButton({ id: 'bOff', disabled: true }, '無効'),
        uiButton({ id: 'bAria', 'aria-disabled': 'true' }, 'aria 無効'),
        uiCheckbox({ class: 'chkOff', disabled: true }, '無効のチェック'),
        { tag: 'div', id: 'inertBox', inert: true, children: [uiButton({ id: 'bInert' }, 'inert の中')] },
      ),
      s.tabs(),
      s.pill(),
      s.acc(),
      s.tweak({ data: { gear: { teeth: 20 } } }),
      { tag: 'div', style: { height: '120px', display: 'flex' }, children: [s.split({ side: { tag: 'div', children: ['横'] } }, '本体')] },
    ],
  }));
  await flush();
  return app as unknown as App<Record<string, unknown>>;
};

const q = (sel: string): HTMLElement => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`${sel} が無い`);
  return el as HTMLElement;
};
const px = (el: Element, prop: string): number => parseFloat(getComputedStyle(el).getPropertyValue(prop));
// 中身の上端 (ページの座標)。上の説明を参照
const contentTop = (el: HTMLElement): number => {
  if (!el.matches('select, input')) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    if (r.height > 0) return r.top;
  }
  return el.getBoundingClientRect().top + px(el, 'border-top-width') + px(el, 'padding-top');
};
// 中身の箱の高さ (中身の箱が縮んだり伸びたりしていないこと)
const contentHeight = (el: HTMLElement): number =>
  el.getBoundingClientRect().height - px(el, 'border-top-width') - px(el, 'border-bottom-width') - px(el, 'padding-top') - px(el, 'padding-bottom');
const boxOf = (el: Element): string => JSON.stringify(el.getBoundingClientRect().toJSON());
// 押せる範囲: 4 つの辺の 1px 内側の点に、どの要素があるか
const edgeHits = (el: Element): string[] => {
  const r = el.getBoundingClientRect();
  const mx = r.left + r.width / 2;
  const my = r.top + r.height / 2;
  const points: [number, number][] = [[r.left + 1, my], [r.right - 1, my], [mx, r.top + 1], [mx, r.bottom - 1]];
  return points.map(([x, y]) => {
    const hit = document.elementFromPoint(x, y);
    return hit === el ? 'self' : hit && el.contains(hit) ? 'inside' : String(hit?.tagName ?? null) + '.' + String(hit?.className ?? '');
  });
};

beforeEach(async () => {
  await parkPointer();
});
afterEach(async () => {
  await commands.mouseUp().catch(() => {});
  await commands.emulateReducedMotion(false);
});

// 沈む部品の一覧 (この順でテストする)。[名前, 押す要素のセレクタ, 開く処理]
type Part = [name: string, selector: string, open?: (app: App<Record<string, any>>) => void];
const PARTS: Part[] = [
  ['ふつうのボタン', '#bDefault'],
  ['主ボタン', '#bPrimary'],
  ['ghost のボタン', '#bGhost'],
  ['link のボタン', '#bLink'],
  ['アイコンだけのボタン', '#bIcon'],
  ['select', '#sel'],
  ['色の入力', '.ric-color__picker'],
  ['チェックボックス', '.chk'],
  ['ラジオ', '.ric-radio'],
  ['タブ', '.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab:not(.ric-tabs__tab--active)'],
  ['ピルのタブ', '.ric-tabs--pill .ric-tabs__tab'],
  ['アコーディオンの見出し', '.ric-accordion__header'],
  ['調整パネルのフォルダの見出し', '.ric-tweak-folder__header'],
  ['splitter のたたむボタン', '.ric-splitter__toggle'],
  ['メニューの項目', '#menuItem', (app) => app.menu.openAt({ x: 300, y: 300 })],
  ['dialog の ✕', '.ric-dialog__close', (app) => { app.dlg.open = true; }],
  ['toast の ✕', '.ric-toast__close', (app) => app.toast.show('知らせ', { duration: 0 })],
];

// Space で沈む部品。[名前, フォーカスを置く要素, 沈む要素, Space で :active になるかを調べる要素の種類]
type SpaceCase = [name: string, focus: string, sinks: string, kind: SpaceKind];
const SPACE_CASES: SpaceCase[] = [
  ['ボタン', '#bDefault', '#bDefault', 'button'],
  ['タブ', '.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab--active', '.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab--active', 'button'],
  ['チェックボックス', '.chk input', '.chk', 'checkbox'],
  // 選んでいない方 (b)。選んである方に Space を押しても、click は起きない (Chromium 140・WebKit 26)
  ['ラジオ', '.ric-radio:last-child input', '.ric-radio:last-child', 'radio'],
];

// キーを押したまま check を呼び、check が落ちても必ず離す。離さないまま落ちると、押したままのキーが
// 同じページで次に走るテストのファイルに残る (2026-12-20 の CI の Firefox で、ここが Space を押したまま落ちた)。
const holdKey = async (key: string, focus: string, check: () => void): Promise<void> => {
  q(focus).focus();
  await commands.keyDown(key);
  try {
    check();
  } finally {
    await commands.keyUp(key);
  }
};

describe('実ブラウザ: 押している間だけ中身が 1px 沈む (2.0.0-alpha.55)', () => {
  it.each(PARTS)('%s: マウスで押している間、中身は 1px 下がり、箱・押せる範囲・となりの部品は変わらない。離すと戻る', async (_name, selector, open) => {
    const app = await draw();
    if (open) {
      open(app as App<Record<string, any>>);
      await motionDone();
    }
    const el = q(selector);
    const others = [...document.querySelectorAll<HTMLElement>('.ric-button, .ric-tabs__tab, .ric-checkbox, .ric-radio, .ric-select, .ric-accordion__header')].filter((o) => o !== el && !o.contains(el) && !el.contains(o));
    const before = { box: boxOf(el), hits: edgeHits(el), top: contentTop(el), height: contentHeight(el), others: others.map(boxOf) };
    expect(before.hits.every((h) => h === 'self' || h === 'inside'), `前提: 4 つの辺の内側はその部品 (${before.hits.join(' ')})`).toBe(true);

    await commands.mouseDown(selector);
    expect(contentTop(el) - before.top, '押している間、中身は 1px 下がる').toBeCloseTo(1, 1);
    expect(boxOf(el), '箱 (大きさと位置) は変わらない').toBe(before.box);
    expect(edgeHits(el), '押せる範囲は変わらない').toEqual(before.hits);
    expect(contentHeight(el), '中身の箱の高さは変わらない').toBeCloseTo(before.height, 1);
    expect(others.map(boxOf), 'ほかの部品は動かない').toEqual(before.others);
    expect(getComputedStyle(el).translate, '部品の箱は translate で動かさない').toBe('none');
    // 動きの時間を持たない (押した瞬間に 1px。途中の値にならない)
    expect(getComputedStyle(el).transitionProperty, '余白と枠の太さは transition しない').not.toMatch(/padding|border-width|border-top|translate|\ball\b/);

    // 離したあとは、押したことの結果 (click) を止めてから測る。測りたいのは「離すと中身が戻る」ことで、click で起きること
    // (dialog の ✕ と menu の項目は閉じる、タブは選ばれて太字になる) ではない。2026-12-20 の CI の Firefox では、display の
    // transition が無いので閉じた面がその場で display: none になり、中身の位置が測れなかった (✕ -310.5、項目 -415)。選ばれた
    // タブは太字で文字の上端が 0.5px 動いた。Chromium と WebKit では、閉じる動きの間は面が残るので通っていた。
    // window の捕捉の段階で止めるので、部品の click の処理には届かない。
    const stopClick = (ev: Event): void => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    window.addEventListener('click', stopClick, true);
    try {
      await commands.mouseUp();
      expect(contentTop(el) - before.top, '離したあと').toBeCloseTo(0, 1);
      expect(boxOf(el), '離したあとも箱は同じ').toBe(before.box);
    } finally {
      window.removeEventListener('click', stopClick, true);
      // click を止めたので、開いた dialog・menu・toast は開いたまま。document の受け手と背景の inert が次のテストに
      // 残らないように、アプリを外す
      app.unmount();
    }
  });

  it('動きを減らす設定でも、同じに 1px 沈む (時間を持たないので変わらない)', async () => {
    await commands.emulateReducedMotion(true);
    await draw();
    const top = contentTop(q('#bDefault'));
    await commands.mouseDown('#bDefault');
    expect(contentTop(q('#bDefault')) - top).toBeCloseTo(1, 1);
  });

  it('余白が 1px より小さいときは、減らせる分だけ沈み、大きさは変わらない (--ric-space: 0 なら沈まない)', async () => {
    await draw();
    const b = q('#bDefault');
    b.style.setProperty('--ric-space', '0px');
    const before = { box: boxOf(b), top: contentTop(b) };
    await commands.mouseDown('#bDefault');
    expect(boxOf(b), '大きさは変わらない').toBe(before.box);
    expect(contentTop(b) - before.top).toBeCloseTo(0, 1);
  });

  it.each([
    ['disabled のボタン', '#bOff'],
    ['aria-disabled="true" のボタン', '#bAria'],
    ['無効のチェックボックス', '.chkOff'],
    ['inert の中のボタン', '#bInert'],
  ])('%s は沈まない', async (_name, selector) => {
    await draw();
    const top = contentTop(q(selector));
    await commands.mouseDown(selector);
    expect(contentTop(q(selector)) - top).toBeCloseTo(0, 1);
  });

  it('range (つまみを動かす部品) と splitter の仕切り (引っ張る部品) は沈まない', async () => {
    await draw();
    const range = q('.ric-range');
    const rangeTop = contentTop(range);
    await commands.mouseDown('.ric-range input');
    expect(contentTop(range) - rangeTop).toBeCloseTo(0, 1);
    expect(px(q('.ric-range input'), 'padding-top')).toBe(0);
    await commands.mouseUp();
    const divider = q('.ric-splitter__divider');
    const box = boxOf(divider);
    await commands.mouseDown('.ric-splitter__divider', 1, 4);
    expect(boxOf(divider)).toBe(box);
  });

  // 上の端 1px の行を押す。押せる範囲は動かないので、押した点は離すときも部品の中にあり、click はその部品に届く。
  // 押す点は上の端から 1px (top + 1)。top + 0.5 にしないのは、Firefox がポインタの位置を整数の px にそろえるため:
  // 2026-12-20 の CI の Firefox で、top 100 の部品に top + 0.5 を頼むと mousedown は y 100 で届き、親の要素に当たった。
  // top + 1 なら、半 px ずれても部品の中にある。
  it('上の端の 1px の行を押して離しても、click はその部品に届く (押せる範囲が動かない)', async () => {
    await draw();
    let clicks = 0;
    q('#bDefault').addEventListener('click', () => clicks++);
    const top = contentTop(q('#bDefault'));
    await commands.mouseDown('#bDefault', 8, 1);
    expect(contentTop(q('#bDefault')) - top, 'ボタンは押されている (中身が下がる)').toBeCloseTo(1, 1);
    await commands.mouseUp();
    expect(clicks, 'ボタンの click').toBe(1);
    // チェックボックスのラベルの上の端でも、チェックが入る
    await commands.mouseDown('.chk', 4, 1);
    await commands.mouseUp();
    await flush();
    expect((q('.chk input') as HTMLInputElement).checked, 'ラベルの click でチェックが入る').toBe(true);
  });

  // キーボード: Space を押している間に :active になるかは、ブラウザと要素の種類で違う (tests/_helpers/keyboard.ts。
  // Firefox はボタンを :active にしない)。沈むのは :active の間なので、:active になる側では沈み、ならない側では沈まない。
  // どちらでも、離すと押したことになる (click が届く)。ricdom は :active の代わりを JavaScript で作らない。
  it.for(SPACE_CASES)('キーボード: %s — Space で :active になるブラウザでは、押している間沈み、離すと戻って押したことになる', async ([, focus, sinks, kind], ctx) => {
    if (!(await spaceMakesActive(kind))) ctx.skip();
    await draw();
    let clicks = 0;
    q(focus).addEventListener('click', () => clicks++);
    const before = { box: boxOf(q(sinks)), top: contentTop(q(sinks)) };
    await holdKey(' ', focus, () => {
      expect(contentTop(q(sinks)) - before.top, 'Space を押している間').toBeCloseTo(1, 1);
      expect(boxOf(q(sinks)), '箱は変わらない').toBe(before.box);
    });
    expect(contentTop(q(sinks)) - before.top, 'Space を離した').toBeCloseTo(0, 1);
    await flush();
    expect(clicks, '離すと押したことになる').toBe(1);
  });

  it.for(SPACE_CASES)('キーボード: %s — Space で :active にならないブラウザでは、押している間も沈まず、離すと押したことになる', async ([, focus, sinks, kind], ctx) => {
    if (await spaceMakesActive(kind)) ctx.skip();
    await draw();
    let clicks = 0;
    q(focus).addEventListener('click', () => clicks++);
    const top = contentTop(q(sinks));
    await holdKey(' ', focus, () => {
      expect(contentTop(q(sinks)) - top, 'Space を押している間').toBeCloseTo(0, 1);
    });
    await flush();
    expect(clicks, '離すと押したことになる').toBe(1);
  });

  it('キーボード: Enter は押した瞬間に押したことになり、:active の間が無いので沈まない', async () => {
    await draw();
    const top = contentTop(q('#bDefault'));
    await holdKey('Enter', '#bDefault', () => {
      expect(contentTop(q('#bDefault')) - top, 'Enter').toBeCloseTo(0, 1);
    });
  });

  it('浮かぶ面の開閉の動き (scale・opacity) と dialog の真ん中に置く translate は、中の部品を押しても変わらない', async () => {
    const app = await draw();
    (app as App<Record<string, any>>).dlg.open = true;
    await motionDone();
    const dlg = q('.ric-dialog');
    const before = { translate: getComputedStyle(dlg).translate, scale: getComputedStyle(dlg).scale, rect: dlg.getBoundingClientRect().toJSON(), anims: dlg.getAnimations().length, close: boxOf(q('.ric-dialog__close')) };
    await commands.mouseDown('.ric-dialog__close');
    expect(boxOf(q('.ric-dialog__close'))).toBe(before.close);
    expect(getComputedStyle(dlg).translate).toBe(before.translate);
    expect(getComputedStyle(dlg).scale).toBe(before.scale);
    expect(dlg.getBoundingClientRect().toJSON()).toEqual(before.rect);
    expect(dlg.getAnimations().length).toBe(before.anims);
  });
});
