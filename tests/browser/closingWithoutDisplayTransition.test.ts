// 実ブラウザ: `display` を transition しないブラウザでの閉じ方 (2.0.0-alpha.54、設計書 §85.6)。
//
// dialog・menu・popover・tooltip は、閉じた要素を `transition: … display … allow-discrete` で動きの終わりまで見せて
// から隠す (§85)。`display` を transition しないブラウザ (2026-12 時点で Firefox 141。Mozilla bug 1834877、公開されて
// いる資料による) では、閉じた描画でその場で隠れる。閉じる動きは出ないが、開く動き (@starting-style) は出る。
// state・inert・フォーカスは、閉じる動きのあるブラウザと同じ。
//
// どのブラウザでも走らせる: 対応しているブラウザ (Chromium・WebKit) では withoutDisplayTransition() で
// 同じ状態 (`transition-behavior: normal`) を作り、対応していないブラウザ (Firefox) ではそのまま走らせる。
// 閉じる動きのあるブラウザでの閉じ方は animationInterrupt.test.ts と uiFloatingClosingKeys.test.ts。

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { uiButton } from '../../src/ui/button.js';
import { uiInput } from '../../src/ui/input.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, setupApp } from '../_helpers/dom.js';
import { DISPLAY_TRANSITIONS, transitionsDisplay, withoutDisplayTransition } from '../_helpers/displayTransition.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';

injectStyles(document);

let restore: (() => void) | undefined;
beforeAll(() => {
  restore = DISPLAY_TRANSITIONS ? withoutDisplayTransition() : undefined;
});
afterAll(() => restore?.());

const shown = (el: Element | null): boolean => !!el && getComputedStyle(el).display !== 'none';
const isInert = (el: Element | null): boolean => !!el?.closest('[inert]');
// 有限の長さで動いている物
const moving = (el: Element): Animation[] => el.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
// 要素の中心を押したとき、その要素 (か子孫) に届くか
const hitAtCenter = (el: HTMLElement): boolean => {
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!hit && el.contains(hit);
};

describe('前提', () => {
  it('このファイルの中では、display を transition しない (対応しているブラウザでも、その状態を作っている)', () => {
    expect(transitionsDisplay()).toBe(false);
  });
});

describe('display を transition しないとき、閉じた描画でその場で隠れ、state・inert・フォーカスは同じ', () => {
  it('dialog: 開く動きは出る。閉じた描画で隠れ、押せず、フォーカスは開いたボタンへ戻り、背景は操作できる', async () => {
    const root = setupApp();
    root.style.setProperty('--ric-duration', '1s');
    const app = createApp('#app', { dlg: createDialog({ title: 't' }, () => uiInput({ 'aria-label': 'name' })) }, (s) =>
      uiButton({ id: 'open', onclick: () => { s.dlg.open = true; } }, '開く'),
    );
    await flush();
    const opener = root.querySelector('#open') as HTMLElement;
    const dlg = (): HTMLElement => document.querySelector('[role="dialog"]') as HTMLElement;
    opener.focus();
    app.dlg.open = true;
    app.renderNow();
    expect(shown(dlg())).toBe(true);
    expect(moving(dlg()).length, '開く動き (@starting-style からの transition) は走る').toBeGreaterThan(0);
    await flush();
    expect(dlg().contains(document.activeElement)).toBe(true);
    expect(isInert(opener)).toBe(true);

    app.dlg.open = false;
    app.renderNow();
    expect(app.dlg.open).toBe(false);
    expect(shown(dlg()), '閉じた描画で隠れる (閉じる動きは出ない)').toBe(false);
    expect(isInert(dlg())).toBe(true);
    expect(isInert(opener)).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(hitAtCenter(opener), '背景のボタンを押せる').toBe(true);
    const input = dlg().querySelector('input') as HTMLInputElement;
    input.focus();
    expect(document.activeElement, '閉じた dialog の中へはフォーカスが入らない').toBe(opener);
    await flush();
    expect(shown(dlg())).toBe(false);
    app.unmount();
  });

  it.each(['menu', 'popover'] as const)('%s: 開く動きは出る。閉じた描画で隠れ、押せず、中へフォーカスが入らない', async (kind) => {
    const root = setupApp();
    root.style.setProperty('--ric-duration', '1s');
    const part = kind === 'menu' ? createMenu(uiButton({ id: 'item1' }, 'A')) : createPopover(uiButton({ id: 'item1' }, 'A'));
    const app = createApp('#app', { m: part }, (s) =>
      uiButton({ id: 'anchor', onclick: (ev: MouseEvent) => s.m.openAt(ev.currentTarget as Element) }, '…'),
    );
    await flush();
    const anchor = root.querySelector('#anchor') as HTMLElement;
    const body = (): HTMLElement => document.querySelector(kind === 'menu' ? '[data-ricdom-role="popup"]' : '[data-ricdom-role="dropdown"]') as HTMLElement;
    app.m.openAt(anchor);
    app.renderNow();
    expect(shown(body())).toBe(true);
    expect(moving(body()).length, '開く動きは走る').toBeGreaterThan(0);
    await flush();
    const item = document.getElementById('item1') as HTMLElement;
    const rect = item.getBoundingClientRect();

    anchor.focus();
    app.m.open = false;
    app.renderNow();
    expect(app.m.open).toBe(false);
    expect(shown(body()), '閉じた描画で隠れる').toBe(false);
    expect(isInert(body())).toBe(true);
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    expect(!!hit && body().contains(hit), '項目のあった所を押しても、閉じた本体に届かない').toBe(false);
    item.focus();
    expect(document.activeElement, '閉じた本体の中へはフォーカスが入らない').toBe(anchor);
    app.unmount();
  });

  // tooltip はフォーカスで出る (document の focusin・focusout)。Firefox では文書にフォーカスが無いとこれらが起きないので、
  // 文書にフォーカスがある状態で走らせる (tests/_helpers/windowFocus.ts)。途中でフォーカスを失って落ちたときだけ、
  // 描いたアプリを外してやり直す。
  it('tooltip: フォーカスが離れた描画で隠れる (説明の参照先として文書には残る)', () => {
    let tipApp: { unmount: () => void } | undefined;
    return withWindowFocus(async () => {
      const root = setupApp();
      root.style.setProperty('--ric-duration', '1s');
      const app = createApp('#app', { tip: createUiTooltip() }, (s) => [s.tip({ content: 'hint' }, uiButton({ id: 'b' }, '?')), uiButton({ id: 'other' }, 'x')]);
      tipApp = app;
      await flush();
      const b = root.querySelector('#b') as HTMLElement;
      const popup = (): HTMLElement | null => document.querySelector('.ric-tooltip__popup');
      b.focus();
      await flush();
      expect(shown(popup())).toBe(true);
      (root.querySelector('#other') as HTMLElement).focus();
      app.renderNow();
      expect(shown(popup()), '閉じた描画で隠れる').toBe(false);
      expect(document.getElementById(b.getAttribute('aria-describedby') ?? '')).toBe(popup());
      app.unmount();
    }, () => tipApp?.unmount());
  });
});
