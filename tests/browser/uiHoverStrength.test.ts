// 実ブラウザ: アプリが部品に書いた色は、マウスを乗せても、押しても残る (2.0.0-alpha.58)。
//
// 決まり: ricdom の、乗せたとき・押したときの色の規則は、すべてクラス 1 つの強さ (src/ui/cssTemplates.ts の HOVER_CSS)。
// ricdom の CSS よりあとに読むアプリの `.my { background: … }` はどの状態でも勝ち、`.my:hover { … }` は書いたとおりに出る。
// alpha.57 までは :hover や :not() の分だけ強く、アプリが赤い地に白い文字を書いたボタンに乗せると、地だけが ricdom の
// 薄い色に変わって、白い文字が消えた。
//
// 部品の一覧 (PARTS) は、色の手ごたえを持つ部品すべて。手ごたえを持つ部品を足したら、ここにも足す。
// 乗せる・押すは本物のマウス (vitest.config.ts の mouseDown)。色の変化の途中を測らないよう、テーマの style で動きの時間を 0 にする。

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commands, userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { uiCheckbox } from '../../src/ui/checkbox.js';
import { uiColor } from '../../src/ui/color.js';
import { uiInput } from '../../src/ui/input.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { uiRow } from '../../src/ui/row.js';
import { uiSelect } from '../../src/ui/select.js';
import { uiTextarea } from '../../src/ui/textarea.js';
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
  }
}

injectStyles(document);

const HAS_BASE_SELECT = CSS.supports('appearance', 'base-select');

// 1 つの画面に、手ごたえを持つ部品をすべて並べる。浮かぶ面 (dialog・menu・toast) は開いて置く
const draw = async () => {
  const el = setupApp();
  applyTheme(el, { palette: 'light', style: { '--ric-duration': '0s' } });
  const items = [{ key: 'a', label: 'A', children: ['a'] }, { key: 'b', label: 'B', children: ['b'] }];
  const app = createApp(el, {
    tabs: createUiTabs({ items }),
    pill: createUiTabs({ variant: 'pill', items }),
    acc: createUiAccordion({ items: [{ key: 'a', label: '見出し', children: ['中身'] }] }),
    tweak: createUiTweakPanel(),
    split: createUiSplitter(),
    dlg: createDialog({ title: 'ダイアログ' }, '本文'),
    menu: createMenu(uiButton({ id: 'menuItem' }, '項目')),
    toast: createToast(),
  }, (s) => ({
    tag: 'div',
    children: [
      uiRow(
        uiButton({ id: 'bDefault' }, '保存'),
        uiButton({ id: 'bPrimary', variant: 'primary' }, '主'),
        uiButton({ id: 'bGhost', variant: 'ghost' }, '影'),
        uiButton({ id: 'bLink', variant: 'link' }, 'リンク'),
      ),
      uiRow(
        uiCheckbox({ class: 'chk', checked: false }, 'チェック'),
        uiRadiobutton({ name: 'pick', value: 'a', options: ['a', 'b'] }),
        uiColor({ value: '#336699' }),
      ),
      uiInput({ id: 'inp', value: '文字' }),
      uiTextarea({ id: 'txa', value: '文字' }),
      uiSelect({ id: 'sel', value: 'a', options: ['a', 'b'] }),
      s.tabs(),
      s.pill(),
      s.acc(),
      s.tweak({ data: { width: 10, gear: { teeth: 20 } } }),
      { tag: 'div', style: { height: '120px', display: 'flex' }, children: [s.split({ side: { tag: 'div', children: ['横'] } }, '本体')] },
    ],
  }));
  await flush();
  return app;
};
type TestApp = Awaited<ReturnType<typeof draw>>;

type Part = [name: string, selector: string, open?: (app: TestApp) => unknown];
const openSelect = (): Promise<void> => userEvent.click(q('#sel'));
const PARTS: Part[] = [
  ['ふつうのボタン', '#bDefault'],
  ['主ボタン', '#bPrimary'],
  ['ghost のボタン', '#bGhost'],
  ['link のボタン', '#bLink'],
  ['メニューの項目', '#menuItem', (app) => app.menu.openAt({ x: 300, y: 300 })],
  ['タブ', '.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab:not(.ric-tabs__tab--active)'],
  ['ピルのタブ', '.ric-tabs--pill .ric-tabs__tab:not(.ric-tabs__tab--active)'],
  ['dialog の ✕', '.ric-dialog__close', (app) => { app.dlg.open = true; }],
  ['toast の ✕', '.ric-toast__close', (app) => app.toast.show('知らせ', { duration: 0 })],
  ['アコーディオンの見出し', '.ric-accordion__header'],
  ['調整パネルのフォルダの見出し', '.ric-tweak-folder__header'],
  ['調整パネルの行', '.ric-tweak-row'],
  ['splitter のたたむボタン', '.ric-splitter__toggle'],
  ['splitter の仕切り', '.ric-splitter__divider'],
  ['チェックボックス', '.chk'],
  ['ラジオ', '.ric-radio'],
  ['入力欄', '#inp'],
  ['textarea', '#txa'],
  ['select', '#sel'],
  ['色の入力', '.ric-color__picker'],
  // 開いた一覧を CSS で描けるブラウザ (Chromium 135+) だけ
  ...(HAS_BASE_SELECT ? [['select の項目', '#sel option:not(:checked)', openSelect] satisfies Part] : []),
];

const q = (sel: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`${sel} が無い`);
  return el;
};
/** 部品を描いて (浮かぶ面なら開いて)、その要素を返す */
const partOf = async (selector: string, open?: Part[2]): Promise<HTMLElement> => {
  const app = await draw();
  if (open) {
    await open(app);
    await flush();
  }
  return q(selector);
};
interface Look { bg: string; color: string; border: string }
const look = (el: Element): Look => {
  expect(el.getAnimations(), '色の変化の途中を測らない').toEqual([]);
  const s = getComputedStyle(el);
  return { bg: s.backgroundColor, color: s.color, border: s.borderTopColor };
};
/** その要素に色を書いたときの計算値 (currentColor と変数は、その要素の値になる) */
const written = (el: HTMLElement, css: string): string => {
  const before = el.style.outlineColor;
  el.style.outlineColor = css;
  const value = getComputedStyle(el).outlineColor;
  el.style.outlineColor = before;
  return value;
};
/** [ふだん, 乗せた, 押した] の色 */
const threeStates = async (el: HTMLElement, selector: string): Promise<[Look, Look, Look]> => {
  expect(el.matches(':hover'), '前提: 初めは乗っていない').toBe(false);
  const rest = look(el);
  await userEvent.hover(el);
  expect([el.matches(':hover'), el.matches(':active')], '前提: 乗せた').toEqual([true, false]);
  const hover = look(el);
  await commands.mouseDown(selector);
  expect(el.matches(':active'), '前提: 押した').toBe(true);
  return [rest, hover, look(el)];
};

// アプリの CSS (ricdom の CSS よりあとに置く)
let sheet: HTMLStyleElement | null = null;
const appCss = (css: string): void => {
  sheet = document.createElement('style');
  sheet.textContent = css;
  document.head.append(sheet);
};
// 押したままのマウスは、click の結果 (色を選ぶ窓が開く、など) を止めてから離す
const stopClick = (ev: Event): void => {
  ev.stopPropagation();
  ev.preventDefault();
};
beforeEach(parkPointer);
afterEach(async () => {
  window.addEventListener('click', stopClick, true);
  await commands.mouseUp().catch(() => {});
  window.removeEventListener('click', stopClick, true);
  sheet?.remove();
  sheet = null;
  document.body.innerHTML = ''; // 開いた dialog の幕が残ると、次の parkPointer が隅に乗せられない
});

const RED: Look = { bg: 'rgb(200, 0, 0)', color: 'rgb(255, 255, 0)', border: 'rgb(0, 0, 200)' };
const MY = `.my { background: ${RED.bg}; color: ${RED.color}; border-color: ${RED.border}; }`;

describe('実ブラウザ: アプリが書いた色は、乗せても押しても残る (2.0.0-alpha.58)', () => {
  it.each(PARTS)('%s: クラス 1 つの色が、ふだん・乗せた・押したのどれでも出る', async (_name, selector, open) => {
    appCss(MY);
    const el = await partOf(selector, open);
    el.classList.add('my');
    expect(await threeStates(el, selector)).toEqual([RED, RED, RED]);
  });

  it.each(PARTS)('%s: アプリの .my:hover と .my:active の色が、書いたとおりに出る', async (_name, selector, open) => {
    appCss(`${MY} .my:hover { background: rgb(0, 120, 0); } .my:active { background: rgb(0, 60, 0); }`);
    const el = await partOf(selector, open);
    el.classList.add('my');
    expect((await threeStates(el, selector)).map((l) => l.bg)).toEqual([RED.bg, 'rgb(0, 120, 0)', 'rgb(0, 60, 0)']);
  });
});

describe('実ブラウザ: アプリの色が無いときの手ごたえの色', () => {
  const tint = (percent: number, base = 'transparent'): string => `color-mix(in srgb, currentColor ${percent}%, ${base})`;
  const CONTROL = 'var(--ric-color-control)';
  // [名前, セレクタ, 乗せた地, 押した地]。主ボタンは uiPrimaryButtonStates.test.ts
  it.each([
    ['ふつうのボタン', '#bDefault', tint(8, CONTROL), tint(16, CONTROL)],
    ['ghost のボタン', '#bGhost', tint(10), tint(18)],
    ['タブ', '.ric-tabs:not(.ric-tabs--pill) .ric-tabs__tab:not(.ric-tabs__tab--active)', tint(10), tint(18)],
    ['チェックボックス', '.chk', tint(10), tint(18)],
    ['入力欄', '#inp', tint(8, CONTROL), tint(8, CONTROL)],
    ['splitter のたたむボタン', '.ric-splitter__toggle', 'var(--ric-color-accent)', 'var(--ric-color-accent)'],
    ['splitter の仕切り', '.ric-splitter__divider', 'var(--ric-color-accent)', 'var(--ric-color-accent)'],
  ])('%s: 乗せた地と押した地', async (_name, selector, hover, press) => {
    const el = await partOf(selector);
    const [rest, over, down] = await threeStates(el, selector);
    expect([over.bg, down.bg]).toEqual([written(el, hover), written(el, press)]);
    expect(over.bg).not.toBe(rest.bg);
  });

  it('文字と枠の色: タブは乗せると文字がはっきりし、ふつうのボタンは枠が濃くなり、splitter のたたむボタンは強調の地の上の文字になる', async () => {
    const hovered = async (selector: string): Promise<[HTMLElement, Look, Look]> => {
      const el = await partOf(selector);
      await parkPointer();
      const rest = look(el);
      await userEvent.hover(el);
      return [el, rest, look(el)];
    };
    const [tab, tabRest, tabOver] = await hovered('.ric-tabs__tab:not(.ric-tabs__tab--active)');
    expect(tabOver.color).toBe(written(tab, 'var(--ric-color-fg)'));
    expect(tabRest.color).not.toBe(tabOver.color);
    const [button, buttonRest, buttonOver] = await hovered('#bDefault');
    expect(buttonOver.border).toBe(written(button, 'var(--ric-color-fg-muted)'));
    expect(buttonRest.border).not.toBe(buttonOver.border);
    const [, toggleRest, toggleOver] = await hovered('.ric-splitter__toggle');
    expect(toggleOver.color).toBe(getComputedStyle(q('#bPrimary')).color);
    expect(toggleRest.color).not.toBe(toggleOver.color);
  });

  // alpha.57 では、押している間だけ強調の地が薄い色に変わり、白い文字が読めなかった
  it.skipIf(!HAS_BASE_SELECT)('select の選んである項目は、乗せても押しても、強調の地と文字のまま', async () => {
    const selector = '#sel option:checked';
    const el = await partOf(selector, openSelect);
    await parkPointer();
    const [rest, hover, press] = await threeStates(el, selector);
    expect(rest.bg).toBe(written(el, 'var(--ric-color-accent)'));
    expect([hover, press]).toEqual([rest, rest]);
  });
});
