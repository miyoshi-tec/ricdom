// 約束するクラス名 (2.0.0-alpha.57、設計書 §89)。アプリの CSS とテストが頼る名前なので、変えるとここが必ず落ちる。
// 変えるのは壊す変更: 資料の一覧と移行の案内も一緒に直す。ここに無いクラス (…-inner、__arrow、ric-md-pre__* など) は内部の物。
//
// 名前の規則: いちばん外の要素は .ric-<関数の名前>、中の要素は __名前、種類と状態は --名前。
// 要素は、クラスを使わずに (role・タグ・並び・文字で) 探す。クラスで探すと、別の要素に付け替わっても気づけない。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { flush, setupApp } from '../_helpers/dom.js';

type Any = any;
const ROOT = '#app > :not([data-ricdom-role])'; // アプリが描いた物の、いちばん外の要素
const PORTAL = '#app > [data-ricdom-role="portal"]';
const X = { p: 'M0 0' };

// [部品, state, 描く関数, { 要素の探し方: 付いているクラス }, 描いたあとにすること]
type Row = [string, () => Any, (s: Any) => Any, Record<string, string>, ((app: Any) => void)?];
const none = (): Any => ({});
const tabs = [{ key: 'a', label: 'A', children: 'x' }, { key: 'b', label: 'B', children: 'y' }];

const ROWS: Row[] = [
  // ── 状態を持たない部品 ──
  ['uiButton', none, () => [ui.uiButton('a'), ui.uiButton({ variant: 'primary' }, 'b'), ui.uiButton({ variant: 'ghost' }, 'c'), ui.uiButton({ variant: 'link' }, 'd')], {
    'button:nth-of-type(1)': 'ric-button',
    'button:nth-of-type(2)': 'ric-button ric-button--primary',
    'button:nth-of-type(3)': 'ric-button ric-button--ghost',
    'button:nth-of-type(4)': 'ric-button ric-button--link',
  }],
  ['uiInput', none, () => ui.uiInput(), { [ROOT]: 'ric-input' }],
  ['uiTextarea', none, () => ui.uiTextarea(), { [ROOT]: 'ric-textarea' }],
  ['uiSelect', none, () => ui.uiSelect({ options: ['a'] }), { [ROOT]: 'ric-select' }],
  ['uiCheckbox', none, () => [ui.uiCheckbox('a'), ui.uiCheckbox({ disabled: true }, 'b')], { 'label:nth-of-type(1)': 'ric-checkbox', 'label:nth-of-type(2)': 'ric-checkbox ric-checkbox--disabled' }],
  ['uiRadiobutton', none, () => ui.uiRadiobutton({ name: 'n', options: ['a', { value: 'b', disabled: true }] }), {
    [ROOT]: 'ric-radiogroup',
    'label:nth-of-type(1)': 'ric-radio',
    'label:nth-of-type(2)': 'ric-radio ric-radio--disabled',
    'input + span': 'ric-radio__label',
  }],
  ['uiRange', none, () => ui.uiRange({ value: 1 }), { [ROOT]: 'ric-range', 'input + span': 'ric-range__value' }],
  ['uiColor', none, () => ui.uiColor(), { [ROOT]: 'ric-color' }],
  ['uiSeparator', none, () => ui.uiSeparator(), { [ROOT]: 'ric-separator' }],
  ['uiProgress', none, () => ui.uiProgress({ value: 0.4, label: '名前' }, '残り'), { [ROOT]: 'ric-progress' }],
  ['uiText', none, () => [ui.uiText('a'), ui.uiText({ variant: 'muted' }, 'b'), ui.uiText({ variant: 'title' }, 'c'), ui.uiText({ variant: 'label' }, 'd')], {
    'span:nth-of-type(1)': 'ric-text',
    'span:nth-of-type(2)': 'ric-text ric-text--muted',
    h2: 'ric-text ric-text--title',
    label: 'ric-text ric-text--label',
  }],
  ['uiIcon', none, () => [ui.uiIcon(X), ui.uiIcon(X, { spin: true })], { 'svg:nth-of-type(1)': 'ric-icon', 'svg:nth-of-type(2)': 'ric-icon ric-icon--spin' }],
  ['uiCol', none, () => ui.uiCol(), { [ROOT]: 'ric-col' }],
  ['uiRow', none, () => ui.uiRow(), { [ROOT]: 'ric-row' }],
  ['uiGrid', none, () => ui.uiGrid(), { [ROOT]: 'ric-grid' }],
  ['uiPanel', none, () => [ui.uiPanel(), ui.uiPanel({ layout: 'row' })], { 'section:nth-of-type(1)': 'ric-panel', 'section:nth-of-type(2)': 'ric-panel ric-panel--row' }],
  ['uiMdPre', none, () => ui.uiMdPre('# a'), { [ROOT]: 'ric-md-pre' }],
  ['uiCodePre', none, () => ui.uiCodePre('a'), { [ROOT]: 'ric-code-pre' }],

  // ── 状態を持つ部品 (その場所に出る) ──
  ['createUiMdEditor', () => ({ md: createUiMdEditor() }), (s) => s.md(), { [ROOT]: 'ric-md-editor', textarea: 'ric-textarea ric-md-editor__input', 'textarea + pre': 'ric-md-editor__mirror' }],
  ['createUiScrollPane', () => ({ p: ui.createUiScrollPane() }), (s) => s.p('a'), { [ROOT]: 'ric-scroll-pane' }],
  ['createUiCollapseBox', () => ({ b: ui.createUiCollapseBox() }), (s) => [s.b({ key: 'a' }, 'x'), s.b({ key: 'b', open: true }, 'y')], {
    '#app > [inert]': 'ric-collapse-box',
    '#app > :not([inert], [data-ricdom-role])': 'ric-collapse-box ric-collapse-box--open',
  }],
  ['createUiCollapseBox (direction)', () => ({ b: ui.createUiCollapseBox({ open: true }) }), (s) => [s.b({ key: 'a', direction: 'horizontal' }, 'x'), s.b({ key: 'b', direction: 'both' }, 'y')], {
    '#app > :nth-child(1)': 'ric-collapse-box ric-collapse-box--horizontal ric-collapse-box--open',
    '#app > :nth-child(2)': 'ric-collapse-box ric-collapse-box--both ric-collapse-box--open',
  }],
  ['createUiSplitter (左右、開いている)', () => ({ sp: ui.createUiSplitter({ side: 'side' }, 'main') }), (s) => s.sp(), {
    [ROOT]: 'ric-splitter ric-splitter--horizontal',
    '[role="separator"]': 'ric-splitter__divider',
    ':has(+ [role="separator"])': 'ric-splitter__side',
    '[role="separator"] + *': 'ric-splitter__main',
    'button[aria-label="Collapse"]': 'ric-splitter__toggle',
  }],
  ['createUiSplitter (上下、たたんだ)', () => ({ sp: ui.createUiSplitter({ side: 'side', placement: 'top', open: false }, 'main') }), (s) => s.sp(), {
    [ROOT]: 'ric-splitter ric-splitter--vertical ric-splitter--collapsed',
    ':has(+ [role="separator"])': 'ric-splitter__side ric-splitter__side--collapsed',
  }],
  ['createUiTabs', () => ({ t: ui.createUiTabs({ items: tabs }) }), (s) => s.t(), {
    [ROOT]: 'ric-tabs',
    '[role="tablist"]': 'ric-tabs__bar',
    '[role="tab"][aria-selected="true"]': 'ric-tabs__tab ric-tabs__tab--active',
    '[role="tab"][aria-selected="false"]': 'ric-tabs__tab',
    '[role="tabpanel"]': 'ric-tabs__panel',
  }],
  ["createUiTabs (variant: 'pill')", () => ({ t: ui.createUiTabs({ items: tabs, variant: 'pill' }) }), (s) => s.t(), { [ROOT]: 'ric-tabs ric-tabs--pill' }],
  ['createUiAccordion', () => ({ a: ui.createUiAccordion({ items: tabs, value: ['a'] }) }), (s) => s.a(), {
    [ROOT]: 'ric-accordion',
    [`${ROOT} > *`]: 'ric-accordion__item',
    'button[aria-expanded="true"]': 'ric-accordion__header ric-accordion__header--open',
    'button[aria-expanded="false"]': 'ric-accordion__header',
    'button > span': 'ric-accordion__title',
    '[role="region"]:not([inert])': 'ric-accordion__body ric-accordion__body--open',
    '[role="region"][inert]': 'ric-accordion__body',
  }],
  ['createUiTweakPanel', () => ({ t: ui.createUiTweakPanel({ title: 'T', data: { n: 1, f: { a: 1 }, g: { b: 1 } }, keys: { f: { summary: '要約' } }, openFolders: ['g'] }) }), (s) => s.t(), {
    [ROOT]: 'ric-tweak-panel',
    [`${ROOT} > :first-child`]: 'ric-tweak-panel__title',
    'label[data-ricdom-tweak-key]': 'ric-tweak-row',
    'label > span': 'ric-tweak-row__label',
    'div[data-ricdom-tweak-key]': 'ric-tweak-folder',
    'button[aria-expanded="true"]': 'ric-tweak-folder__header ric-tweak-folder__header--open',
    'button[aria-expanded="false"]': 'ric-tweak-folder__header',
    'button > span:first-child': 'ric-tweak-folder__label',
    'button > span[aria-hidden]': 'ric-tweak-folder__summary',
    '[role="region"]:not([inert])': 'ric-tweak-folder__body ric-tweak-folder__body--open',
    '[role="region"][inert]': 'ric-tweak-folder__body',
  }],

  // ── 浮かぶ部品 ──
  ['createUiTooltip', () => ({ tip: ui.createUiTooltip({ content: '説明' }) }), (s) => s.tip(ui.uiButton('x')), { [ROOT]: 'ric-tooltip', '[role="tooltip"]': 'ric-tooltip__popup ric-tooltip__popup--open' },
    () => document.querySelector(ROOT)!.dispatchEvent(new Event('mouseenter'))],
  ['createDialog', () => ({ d: ui.createDialog({ title: 'T', actions: [ui.uiButton('OK')] }, '本文') }), () => null, {
    [`${PORTAL} > :not([role])`]: 'ric-dialog__overlay ric-dialog__overlay--open',
    '[role="dialog"]': 'ric-dialog ric-dialog--open',
    '[role="dialog"] > :nth-child(1)': 'ric-dialog__header',
    '[role="dialog"] > :nth-child(1) > span': 'ric-dialog__title',
    'button[aria-label="Close"]': 'ric-dialog__close',
    '[role="dialog"] > :nth-child(2)': 'ric-dialog__body',
    '[role="dialog"] > :nth-child(3)': 'ric-dialog__footer',
  }, (app) => { app.d.open = true; }],
  ['createMenu', () => ({ m: ui.createMenu(ui.uiButton('項目')) }), () => null, {
    [`${PORTAL} > :not([role])`]: 'ric-menu__overlay ric-menu__overlay--open',
    '[role="menu"]': 'ric-menu ric-menu--open',
    '[role="menuitem"]': 'ric-menu__item ric-button',
  }, (app) => app.m.openAt({ x: 1, y: 1 })],
  ['createPopover', () => ({ p: ui.createPopover('中身') }), () => null, {
    [`${PORTAL} > :first-child`]: 'ric-popover__overlay ric-popover__overlay--open',
    [`${PORTAL} > :last-child`]: 'ric-popover ric-popover--open',
  }, (app) => app.p.openAt({ x: 1, y: 1 })],
  ['createToast', () => ({ t: ui.createToast() }), () => null, {
    [`${PORTAL} > *`]: 'ric-toast',
    '[role="status"]:nth-child(1)': 'ric-toast__item',
    '[role="status"]:nth-child(2)': 'ric-toast__item ric-toast__item--success',
    '[role="status"]:nth-child(3)': 'ric-toast__item ric-toast__item--warning',
    '[role="status"]:nth-child(4)': 'ric-toast__item ric-toast__item--info',
    '[role="alert"]': 'ric-toast__item ric-toast__item--error',
    '[role="status"] > span': 'ric-toast__msg',
    'button[aria-label="Close"]': 'ric-toast__close',
  }, (app) => { for (const variant of ['default', 'success', 'warning', 'info', 'error'] as const) app.t.show('a', { variant, duration: 0 }); }],
];

let app: Any;
afterEach(() => {
  app?.unmount();
  vi.unstubAllGlobals();
});

describe('約束するクラス', () => {
  it.each(ROWS)('%s', async (_n, state, draw, classes, act) => {
    setupApp();
    vi.stubGlobal('hljs', { highlightAuto: (value: string) => ({ value }) }); // uiCodePre が、無いと知らせる
    app = createApp('#app', state(), (s: Any) => draw(s)) as Any;
    act?.(app);
    await flush();
    await flush(); // 浮かぶ部品の、測って置き直す描画
    for (const [selector, names] of Object.entries(classes)) {
      const found = [...document.querySelectorAll(selector.includes('#app') ? selector : `#app ${selector}`)];
      expect(found.length, `${selector} の要素がある`).toBeGreaterThan(0);
      for (const el of found) expect([...el.classList], selector).toEqual(expect.arrayContaining(names.split(' ')));
      // 開いていない・選ばれていない要素に、状態のクラスは付かない
      const states = (list: string[]): string[] => list.filter((c) => /--(open|active|collapsed|disabled|spin)$/.test(c)).sort();
      for (const el of found) expect(states([...el.classList]), selector).toEqual(states(names.split(' ')));
    }
    // 部品の要素を指す名前はクラスだけ。role の属性は、portal の印だけに残る
    expect([...document.querySelectorAll('#app [data-ricdom-role]')].map((el) => el.getAttribute('data-ricdom-role'))).toEqual(['portal']);
  });

  it('公開している部品は、どれも上の表にある。いちばん外のクラスは .ric-<関数の名前>', () => {
    const parts = [...Object.keys(ui), 'createUiMdEditor'].filter((n) => /^(ui|createUi|create)[A-Z]/.test(n) && n !== 'createTheme'); // テーマは何も描かない
    // 例外は 1 つ: ラジオは「まとまり」と「1 つずつ」の 2 つの要素の組なので、radiogroup と radio
    const nameOf = (n: string): string => (n === 'uiRadiobutton' ? 'ric-radiogroup' : `ric${n.replace(/^(createUi|create|ui)/, '').replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
    for (const part of parts) {
      const rows = ROWS.filter(([n]) => n.split(' ')[0] === part);
      expect(rows.length, part).toBeGreaterThan(0);
      const promised = rows.flatMap(([, , , classes]) => Object.values(classes).flatMap((c) => c.split(' ')));
      expect(promised, part).toContain(nameOf(part));
    }
  });

  it('アプリが渡した data-ricdom-role は、ただの属性としてそのまま付く', () => {
    setupApp();
    app = createApp('#app', {}, () => ui.uiButton({ 'data-ricdom-role': 'mine' }, 'x'));
    expect(document.querySelector('button')!.getAttribute('data-ricdom-role')).toBe('mine');
  });
});
