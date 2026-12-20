// 実ブラウザ: 押す操作をする部品は、押している間だけ 1px 沈む (2.0.0-alpha.55、CSS の B 案、オーナー決定)。
//
// オーナー「ラジオボタン、チェックボックス、セレクト、タブ、メニューなど、押す操作をする部品は、押している間だけ1px沈むという
// 共通の操作ルールに統一してください。周囲のレイアウトや既存のアニメーションに影響を与えないこと、マウス・タッチ・キーボード
// 操作への配慮もお願いします。」
//
// 決まり (src/ui/cssTemplates.ts の PRESS_CSS):
//   - 沈むのは `translate: 0 1px` (個別の translate プロパティ)。配置 (layout) は変わらず、となりの部品は動かない。
//     transform や scale の動き (浮かぶ面の開閉) とは別のプロパティなので、重ねても消し合わない。
//   - 動きの時間は持たない (押した瞬間に沈み、離した瞬間に戻る)。動きを減らす設定でも同じ。
//   - :disabled・aria-disabled="true"・無効のチェックボックスとラジオ・inert の中は沈まない。
//   - キーボード: Space を押している間は、ボタンとタブが :active になる (Chromium・WebKit で確かめた)。チェックボックスと
//     ラジオは中の <input> が :active になり、ラベルは :has() で沈む。Enter は押した瞬間に押したことになり、:active の間が無い。
//   - 沈んだ 1px の分、押した所が部品の上の端 1px だと、離すときにポインタが部品の外に出る。WebKit はそこで click を
//     部品に届けなかった (2026-12-20、WebKit 26)。押している間だけ、上へ 1px の当たりを足して (::after)、部品の中に留める。
//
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
import { flush, setupApp } from '../_helpers/dom.js';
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
        uiCheckbox({ id: 'chk', checked: s.on, onchange: (ev: Event) => { s.on = (ev.target as HTMLInputElement).checked; } }, 'チェック'),
        uiRadiobutton({ name: 'pick', value: s.picked, options: ['a', 'b'] }),
        uiRange({ value: 40 }),
      ),
      uiRow(
        uiButton({ id: 'bOff', disabled: true }, '無効'),
        uiButton({ id: 'bAria', 'aria-disabled': 'true' }, 'aria 無効'),
        uiCheckbox({ id: 'chkOff', disabled: true }, '無効のチェック'),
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
const translateOf = (el: Element): string => getComputedStyle(el).translate;
// 配置の位置 (transform・translate を含まない)。offsetTop は translate の影響を受けない
const layoutOf = (el: HTMLElement): string => `${el.offsetLeft},${el.offsetTop},${el.offsetWidth},${el.offsetHeight}`;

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
  ['チェックボックス', '#chk'],
  ['ラジオ', '.ric-radio'],
  ['タブ', '.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab:not(.ric-tabs__tab--active)'],
  ['ピルのタブ', '.ric-tabs--pill .ric-tabs__tab'],
  ['アコーディオンの見出し', '.ric-accordion__header'],
  ['調整パネルのフォルダの見出し', '.ric-tweak-folder__header'],
  ['splitter のたたむボタン', '.ric-splitter__collapse-btn'],
  ['メニューの項目', '#menuItem', (app) => app.menu.openAt({ x: 300, y: 300 })],
  ['dialog の ✕', '.ric-dialog__close', (app) => { app.dlg.open = true; }],
  ['toast の ✕', '.ric-toast__close', (app) => app.toast.show('知らせ', { duration: 0 })],
];

describe('実ブラウザ: 押している間だけ 1px 沈む (2.0.0-alpha.55)', () => {
  it.each(PARTS)('%s: マウスで押している間は translate: 0 1px、配置とほかの部品は動かない。離すと戻る', async (_name, selector, open) => {
    const app = await draw();
    if (open) {
      open(app as App<Record<string, any>>);
      await flush(300);
    }
    const el = q(selector);
    const others = [...document.querySelectorAll<HTMLElement>('.ric-button, .ric-tabs__tab, .ric-checkbox, .ric-radio, .ric-select, .ric-accordion__header')].filter((o) => o !== el && !o.contains(el) && !el.contains(o));
    const before = { self: layoutOf(el), others: others.map((o) => o.getBoundingClientRect().toJSON()) };
    expect(translateOf(el), '押す前').toBe('none');

    await commands.mouseDown(selector);
    expect(translateOf(el), '押している間').toBe('0px 1px');
    expect(layoutOf(el), '自分の配置は変わらない').toBe(before.self);
    expect(others.map((o) => o.getBoundingClientRect().toJSON()), 'ほかの部品は動かない').toEqual(before.others);
    // 動きの時間を持たない (押した瞬間に 1px。途中の値にならない)
    expect(getComputedStyle(el).transitionProperty, 'translate は transition しない').not.toMatch(/translate|\ball\b/);

    await commands.mouseUp();
    expect(translateOf(el), '離したあと').toBe('none');
  });

  it('動きを減らす設定でも、同じに 1px 沈む (時間を持たないので変わらない)', async () => {
    await commands.emulateReducedMotion(true);
    await draw();
    await commands.mouseDown('#bDefault');
    expect(translateOf(q('#bDefault'))).toBe('0px 1px');
  });

  it.each([
    ['disabled のボタン', '#bOff'],
    ['aria-disabled="true" のボタン', '#bAria'],
    ['無効のチェックボックス', '#chkOff'],
    ['inert の中のボタン', '#bInert'],
  ])('%s は沈まない', async (_name, selector) => {
    await draw();
    await commands.mouseDown(selector);
    expect(translateOf(q(selector))).toBe('none');
  });

  it('range (つまみを動かす部品) と splitter の仕切り (引っ張る部品) は沈まない', async () => {
    await draw();
    await commands.mouseDown('.ric-range input');
    expect(translateOf(q('.ric-range'))).toBe('none');
    expect(translateOf(q('.ric-range input'))).toBe('none');
    await commands.mouseUp();
    await commands.mouseDown('.ric-splitter__divider', 1, 4);
    expect(translateOf(q('.ric-splitter__divider'))).toBe('none');
  });

  it('上の端 1px を押して離しても、click はその部品に届く (沈んだ分ポインタが外に出ない)', async () => {
    await draw();
    let clicks = 0;
    q('#bDefault').addEventListener('click', () => clicks++);
    await commands.mouseDown('#bDefault', 8, 0.5);
    expect(translateOf(q('#bDefault'))).toBe('0px 1px');
    await commands.mouseUp();
    expect(clicks).toBe(1);
    // チェックボックスのラベルの上の端でも、チェックが入る
    await commands.mouseDown('#chk', 4, 0.5);
    await commands.mouseUp();
    await flush();
    expect((q('#chk input') as HTMLInputElement).checked).toBe(true);
  });

  it('キーボード: Space を押している間、ボタン・タブ・チェックボックス・ラジオが沈む。Enter は押した瞬間に終わるので沈まない', async () => {
    await draw();
    const cases: [focus: string, sinks: string][] = [
      ['#bDefault', '#bDefault'],
      ['.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab--active', '.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab--active'],
      ['#chk input', '#chk'],
      ['.ric-radio input', '.ric-radio'],
    ];
    for (const [focus, sinks] of cases) {
      q(focus).focus();
      await commands.keyDown(' ');
      expect(translateOf(q(sinks)), `${focus} に Space`).toBe('0px 1px');
      await commands.keyUp(' ');
      expect(translateOf(q(sinks)), `${focus} の Space を離した`).toBe('none');
    }
    q('#bDefault').focus();
    await commands.keyDown('Enter');
    expect(translateOf(q('#bDefault')), 'Enter').toBe('none');
    await commands.keyUp('Enter');
  });

  it('浮かぶ面の開閉の動き (scale・opacity) と dialog の真ん中に置く translate は、中の部品を押しても変わらない', async () => {
    const app = await draw();
    (app as App<Record<string, any>>).dlg.open = true;
    await flush(300);
    const dlg = q('.ric-dialog');
    const before = { translate: getComputedStyle(dlg).translate, scale: getComputedStyle(dlg).scale, rect: dlg.getBoundingClientRect().toJSON(), anims: dlg.getAnimations().length };
    await commands.mouseDown('.ric-dialog__close');
    expect(translateOf(q('.ric-dialog__close'))).toBe('0px 1px');
    expect(getComputedStyle(dlg).translate).toBe(before.translate);
    expect(getComputedStyle(dlg).scale).toBe(before.scale);
    expect(dlg.getBoundingClientRect().toJSON()).toEqual(before.rect);
    expect(dlg.getAnimations().length).toBe(before.anims);
  });
});
