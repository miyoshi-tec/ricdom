// 実ブラウザ契約テスト: App-B の移行報告 (2026-10-09、alpha.27 で行メニューを createMenu + openAt
// に移した結果) から入れた menu / popover (当時の名前は popup / dropdown) の修正 (2.0.0-alpha.28)。
//   1. 浮遊面は Electron のドラッグ領域の上でも押せる: portal の子孫に -webkit-app-region: no-drag
//      (この property は継承されず、alpha.26 から portal は 0×0 の箱なので portal 自身に付けても効かない。
//      App-B が Electron 32 / Windows 11 の OS 実クリックで確認)
//   2. 基準要素 (openAt の要素) を含む領域がスクロールしたら閉じる
//      (開いたまま一覧をスクロールすると、メニューが別の行に付いて見えたまま最初の行を対象にしていた)
//   3. 上下どちらにも入りきらないときは画面内に収まる高さに制限し、中をスクロールさせる
//   4. role を menuitem 以外にした子 (区切り線) は項目扱いしない (矢印キーの移動先にしない・項目の装飾を付けない)
// alpha.28 の 5 (trigger のオブジェクト形の属性の素通し) は、2.0.0-alpha.48 で trigger を廃止したので
// テストも外した。開くボタンはアプリが書くので、属性はアプリが書いたとおりになる (設計書 §77)。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { uiButton } from '../../src/ui/button.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { flush, settled } from '../_helpers/dom.js';
import { ricdomRuleBody } from '../_helpers/cssText.js';

injectStyles(document);

const settle = (): Promise<void> => flush(150);
const closed = (): Promise<void> => flush(400);
// 開いている本体 (閉じた本体も文書に残り inert。2.0.0-alpha.53、設計書 §85)
const body = (): HTMLElement | null => document.querySelector('[data-ricdom-role="popup"]:not([inert]), [data-ricdom-role="dropdown"]:not([inert])');

// 高さ制限つきで開いた本体の最終状態: 外形 (枠線・padding 込み) が画面の上下端から 8px 以上
// 内側にあり、中身はスクロールで届く。必ず settled() で最終状態を待ってから呼ぶこと
// (アニメーションの途中は実寸より小さく、はみ出していても通ってしまう。alpha.31 で実際に起きた)。
const VIEWPORT_MARGIN = 8;
const expectFitsViewport = (b: HTMLElement): void => {
  const r = b.getBoundingClientRect();
  expect(r.top, '上端').toBeGreaterThanOrEqual(VIEWPORT_MARGIN - 0.5);
  expect(r.bottom, '下端 (外形)').toBeLessThanOrEqual(innerHeight - VIEWPORT_MARGIN + 0.5);
  expect(b.scrollHeight, '中身は切れずにスクロールで届く').toBeGreaterThan(b.clientHeight);
  expect(['auto', 'scroll']).toContain(getComputedStyle(b).overflowY);
};

const themedHost = (html: string): void => {
  document.body.innerHTML = `<div id="host">${html}</div>`;
  applyTheme(document.getElementById('host')!, { palette: 'light' });
};

// 浮かぶ部品 (menu / popover) を state の 1 段目に置き、アプリが書く開くボタン (.opener) を描く
// (2.0.0-alpha.48 で開くボタン (trigger) を廃止。開くのはアプリのボタンからの openAt)
const mountWithOpener = (part: ReturnType<typeof createMenu> | ReturnType<typeof createPopover>, label: string) => {
  const handle = createApp('#app', { part }, (s) =>
    uiButton({ class: 'opener', 'aria-expanded': String(s.part.open), onclick: (ev: MouseEvent) => s.part.openAt(ev.currentTarget) }, label),
  );
  return { handle, opener: document.querySelector('#app .opener') as HTMLElement };
};

// 機能の検出: -webkit-app-region。Electron (Chromium) のドラッグ領域のためのプロパティで、Chromium にはあり、
// Firefox と Safari (WebKit 26) には無い (宣言を捨てるので computed に出ない)
const HAS_APP_REGION = CSS.supports('-webkit-app-region', 'no-drag');

describe('実ブラウザ: menu / popover の修正 (2.0.0-alpha.28、App-B 移行報告)', () => {
  it.runIf(HAS_APP_REGION)('1. portal の中の浮遊面 (本体と項目) は -webkit-app-region: no-drag を持つ', async () => {
    themedHost('<div id="app"></div>');
    const { handle, opener } = mountWithOpener(createMenu({ tag: 'button', id: 'item', children: ['A'] }), '⋯');
    await flush();
    await userEvent.click(opener);
    await settle();
    for (const el of [body()!, document.getElementById('item')!]) {
      expect(getComputedStyle(el).getPropertyValue('-webkit-app-region'), el.className).toBe('no-drag');
    }
    handle.unmount();
  });

  // 1 と対になる: -webkit-app-region の無いブラウザでも、ricdom-ui の CSS は portal の子孫に no-drag を配る
  // (そのブラウザでは効果が無い。Electron で効く)
  it('1b. ricdom-ui の CSS は、どのブラウザでも portal の子孫に -webkit-app-region: no-drag を配る', () => {
    const body = ricdomRuleBody(':where([data-ricdom-role="portal"]) *');
    expect(body, '規則がある').not.toBeNull();
    expect(body).toMatch(/-webkit-app-region:\s*no-drag;/);
  });

  it('2a. openAt(要素) で開いたあと、その要素を含むスクロール領域をスクロールすると閉じる', async () => {
    themedHost('<div id="scroller" style="height:120px;overflow:auto"><div id="app"></div></div>');
    const handle = createApp(
      '#app',
      { menu: createMenu({ tag: 'button', children: ['Trash'] }) },
      (s) => Array.from({ length: 20 }, (_, i) => ({ tag: 'div', style: { height: '30px' }, children: [{ tag: 'button', id: `row-${i}`, onclick: (e: MouseEvent) => s.menu.openAt(e.currentTarget), children: ['⋯'] }] })),
    );
    await flush();
    await userEvent.click(document.getElementById('row-1')!);
    await settle();
    expect(body()).not.toBeNull();
    const scroller = document.getElementById('scroller')!;
    scroller.scrollTop = 200;
    scroller.dispatchEvent(new Event('scroll')); // scrollTop の代入でも発火するが、テストの確実さのため明示
    await closed();
    expect(body()).toBeNull();
    handle.unmount();
  });

  it('2b. アプリのボタンから openAt で開いた popover も、ページのスクロールで閉じる / 本体の中のスクロールでは閉じない', async () => {
    themedHost('<div style="height:40px"></div><div id="app"></div><div style="height:3000px"></div>');
    const { handle, opener } = mountWithOpener(createPopover(Array.from({ length: 40 }, (_, i) => ({ tag: 'button', children: [`item ${i}`] }))), 'Sort');
    await flush();
    await userEvent.click(opener);
    await settle();
    const b = body()!;
    expect(b).not.toBeNull();
    // 中のスクロール (項目が多く高さが制限されている) では閉じない
    b.scrollTop = 50;
    b.dispatchEvent(new Event('scroll'));
    await closed();
    expect(body()).not.toBeNull();
    // ページのスクロールでは閉じる
    window.scrollTo(0, 300);
    document.dispatchEvent(new Event('scroll'));
    await closed();
    expect(body()).toBeNull();
    window.scrollTo(0, 0);
    handle.unmount();
  });

  it('3. 項目が多く上下どちらにも入りきらないときは、画面内に収まる高さに制限して中をスクロールさせる', async () => {
    themedHost(`<div style="height:${Math.round(innerHeight / 2) - 20}px"></div><div id="app"></div>`);
    const { handle, opener } = mountWithOpener(createMenu(Array.from({ length: 60 }, (_, i) => ({ tag: 'button', children: [`item ${i}`] }))), '⋯');
    await flush();
    await userEvent.click(opener);
    expectFitsViewport(await settled(body));
    handle.unmount();
  });

  it('3a. 上のほうが広いときは上に開き、上端から 8px を残して収まる', async () => {
    themedHost(`<div style="height:${Math.round(innerHeight / 2) + 60}px"></div><div id="app"></div>`);
    const { handle, opener } = mountWithOpener(createMenu(Array.from({ length: 60 }, (_, i) => ({ tag: 'button', children: [`item ${i}`] }))), '⋯');
    await flush();
    await userEvent.click(opener);
    const b = await settled(body);
    expect(b.getBoundingClientRect().bottom, '前提: 上に開いている').toBeLessThanOrEqual(opener.getBoundingClientRect().top);
    expectFitsViewport(b);
    handle.unmount();
  });

  it('3b. popover も同じく、画面の端から 8px を残して収まる', async () => {
    themedHost(`<div style="height:${Math.round(innerHeight / 2) - 20}px"></div><div id="app"></div>`);
    const { handle, opener } = mountWithOpener(createPopover(Array.from({ length: 60 }, (_, i) => ({ tag: 'div', children: [`item ${i}`] }))), '一覧');
    await flush();
    await userEvent.click(opener);
    expectFitsViewport(await settled(body));
    handle.unmount();
  });

  it('4. role="separator" の子は項目扱いしない (矢印キーで飛ばす、項目のクラス・role・tabindex を付けない)', async () => {
    themedHost('<div id="app"></div>');
    const { handle, opener } = mountWithOpener(
      createMenu(
        { tag: 'button', id: 'first', children: ['Cut'] },
        { tag: 'div', id: 'sep', role: 'separator', class: 'ric-popup__sep' },
        { tag: 'button', id: 'second', children: ['Copy'] },
      ),
      '⋯',
    );
    await flush();
    await userEvent.click(opener);
    await settle();
    const sep = document.getElementById('sep')!;
    expect(sep.classList.contains('ric-popup__item')).toBe(false);
    expect(sep.getAttribute('data-ricdom-role')).not.toBe('popup-item');
    expect(sep.hasAttribute('tabindex')).toBe(false);
    document.getElementById('first')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement?.id).toBe('second');
    handle.unmount();
  });
});
