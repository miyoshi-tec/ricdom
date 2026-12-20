// 実ブラウザ: 強調の色の上の文字と、強調の色で書く文字 (リンク) が読める (2.0.0-alpha.55、CSS の B 案、オーナー決定)。
//
// 1. 強調の地 (主ボタン・ピルのいまのタブ・select の選んだ項目・splitter のたたむボタン) の上の文字は、強調の色の
//    明るさ (WCAG の相対輝度) から、その場で白か黒を選ぶ。変数ではなく使う規則で計算するので、アプリが内側の要素に
//    CSS の規則で強調の色を書いても、その中で計算し直される。
//    `--ric-color-accent-fg` は任意の指定として残す: 書けばそれが勝ち、書かなければ自動。style でも、内側の要素への
//    CSS の規則でも効く (変数は受け継がれるので)。
// 2. 強調の色で書く文字 (link のボタン・下線のタブのいまのタブ・Markdown のリンクと見出し) は、強調の色をそのまま使わず、
//    明るい配色では暗く、暗い配色では明るく寄せて、地とのコントラスト比 4.5:1 を超えるようにする (黄色の強調でも読める)。
//    強調の色が初めから足りていれば、そのまま。
// 3. cyber のピルのタブ: 帯の地は線の色 (cyber は明るい水色) をやめ、文字色を薄く混ぜた色にする (選んでいないタブが読める)。
// 4. aqua (地が半透明で、下のグラデーションがいちばん暗い所で地も暗くなる) のリンク、と、選んでいないタブの文字
//    (2.0.0-alpha.55 phase 2、オーナー「コントラストは 4.5:1 以上に」): いちばん暗い所 (グラデーションの #7ab8e8 の上の
//    半透明の地) でも 4.5:1 以上。計り方: グラデーションを消して、その色を下に敷く (_drafts の計測と同じ)。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { uiMdPre } from '../../src/ui/mdPre.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { flush, setupApp } from '../_helpers/dom.js';
import { contrast, layered } from '../_helpers/contrast.js';
import { parkPointer } from '../_helpers/pointer.js';

injectStyles(document);

// 比較画面の 5 色 (明るい黄・明るい水色・緑・濃い紺・赤)
const ACCENTS = ['#facc15', '#38bdf8', '#16a34a', '#1e3a8a', '#e11d48'];
const SCHEMES = ['light', 'dark'] as const;

const color = (el: Element): string => getComputedStyle(el).color;
const bgColor = (el: Element): string => getComputedStyle(el).backgroundColor;
const q = (sel: string): HTMLElement => document.querySelector(sel) as HTMLElement;

describe('実ブラウザ: 強調の地の上の文字 (2.0.0-alpha.55)', () => {
  it.each(SCHEMES.flatMap((p) => ACCENTS.map((a) => [p, a] as const)))('%s / %s: 主ボタンの文字は白か黒の、地とのコントラスト比が大きいほう (4.5:1 以上)', async (palette, accent) => {
    const el = setupApp();
    applyTheme(el, { palette, style: { '--ric-color-accent': accent } });
    await parkPointer();
    createApp(el, {}, () => uiButton({ id: 'b', variant: 'primary' }, '保存'));
    await flush();
    const bg = layered(bgColor(q('#b')));
    const fg = layered(color(q('#b')));
    const best = Math.max(contrast([255, 255, 255], bg), contrast([0, 0, 0], bg));
    expect(['255,255,255', '0,0,0']).toContain(fg.join());
    expect(contrast(fg, bg)).toBeCloseTo(best, 5);
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('アプリが内側の要素に CSS の規則で強調の色を書いても、その中で白か黒を選び直す', async () => {
    const el = setupApp();
    const style = document.createElement('style');
    style.textContent = '.yellow { --ric-color-accent: #facc15; } .navy { --ric-color-accent: #1e3a8a; }';
    document.head.appendChild(style);
    try {
      applyTheme(el, { palette: 'light' });
      await parkPointer();
      createApp(el, {}, () => ({
        tag: 'div',
        children: [
          { tag: 'div', class: 'yellow', children: [uiButton({ id: 'y', variant: 'primary' }, '黄')] },
          { tag: 'div', class: 'navy', children: [{ tag: 'div', class: 'yellow', children: [uiButton({ id: 'ny', variant: 'primary' }, '紺の中の黄')] }, uiButton({ id: 'n', variant: 'primary' }, '紺')] },
        ],
      }));
      await flush();
      expect(layered(color(q('#y'))).join()).toBe('0,0,0');
      expect(layered(color(q('#ny'))).join()).toBe('0,0,0');
      expect(layered(color(q('#n'))).join()).toBe('255,255,255');
    } finally {
      style.remove();
    }
  });

  it('--ric-color-accent-fg を書けば、それが勝つ (テーマの style でも、内側の要素への CSS の規則でも)。書かない所は自動のまま', async () => {
    const el = setupApp();
    const style = document.createElement('style');
    style.textContent = '.own { --ric-color-accent-fg: rgb(0, 128, 0); }';
    document.head.appendChild(style);
    try {
      applyTheme(el, { palette: 'light', style: { '--ric-color-accent': '#facc15', '--ric-color-accent-fg': 'rgb(255, 0, 0)' } });
      await parkPointer();
      const state = { tabs: createUiTabs({ variant: 'pill', items: [{ key: 'a', label: 'A', children: ['a'] }] }) };
      createApp(el, state, (s) => ({
        tag: 'div',
        children: [
          uiButton({ id: 'byStyle', variant: 'primary' }, 'style'),
          { tag: 'div', class: 'own', children: [uiButton({ id: 'byRule', variant: 'primary' }, '規則')] },
          s.tabs(),
        ],
      }));
      await flush();
      expect(color(q('#byStyle'))).toBe('rgb(255, 0, 0)');
      expect(color(q('#byRule'))).toBe('rgb(0, 128, 0)');
      expect(color(q('.ric-tabs__tab--active')), 'ピルのいまのタブも同じ').toBe('rgb(255, 0, 0)');

      // 書かないアプリは自動 (黄の上は黒)
      const el2 = document.createElement('div');
      document.body.appendChild(el2);
      applyTheme(el2, { palette: 'light', style: { '--ric-color-accent': '#facc15' } });
      createApp(el2, {}, () => uiButton({ id: 'auto', variant: 'primary' }, '自動'));
      await flush();
      expect(layered(color(q('#auto'))).join()).toBe('0,0,0');
    } finally {
      style.remove();
    }
  });
});

describe('実ブラウザ: 強調の色で書く文字 (リンク) が読める (2.0.0-alpha.55)', () => {
  it.each(SCHEMES.flatMap((p) => ACCENTS.map((a) => [p, a] as const)))('%s / %s: link のボタン・いまのタブ・Markdown のリンクの文字は、地とのコントラスト比 4.5:1 以上', async (palette, accent) => {
    const el = setupApp();
    applyTheme(el, { palette, style: { '--ric-color-accent': accent } });
    await parkPointer();
    const state = { tabs: createUiTabs({ items: [{ key: 'a', label: 'いまのタブ', children: ['a'] }] }) };
    createApp(el, state, (s) => ({
      tag: 'div',
      children: [uiButton({ id: 'link', variant: 'link' }, 'リンク'), s.tabs(), uiMdPre('[リンク](https://example.com)')],
    }));
    await flush();
    const ground = layered(bgColor(el));
    // 下線のタブのいまのタブは、link のボタンと同じ色 (e88d2ca では、選んでいないタブの薄い文字の規則に負けていた)
    expect(color(q('.ric-tabs__tab--active')), 'いまのタブ = link の色').toBe(color(q('#link')));
    for (const sel of ['#link', '.ric-tabs__tab--active', '.ric-md-pre__link']) {
      const fg = layered(bgColor(el), color(q(sel)));
      expect(contrast(fg, ground), sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('既定の強調の色 (light #2563eb・dark #60a5fa) は、初めから足りているので、link の文字はほぼそのまま', async () => {
    for (const [palette, accent] of [['light', [37, 99, 235]], ['dark', [96, 165, 250]]] as const) {
      const el = setupApp();
      applyTheme(el, { palette });
      createApp(el, {}, () => uiButton({ id: 'link', variant: 'link' }, 'リンク'));
      await flush();
      const fg = layered(color(q('#link')));
      for (let i = 0; i < 3; i++) expect(Math.abs(fg[i]! - accent[i]!), `${palette} の ${i}`).toBeLessThanOrEqual(3);
    }
  });
});

describe('実ブラウザ: cyber のピルのタブ (2.0.0-alpha.55)', () => {
  it('選んでいないタブの文字は、帯の地とのコントラスト比 4.5:1 以上', async () => {
    const el = setupApp();
    applyTheme(el, { palette: 'cyber' });
    await parkPointer();
    const state = { tabs: createUiTabs({ variant: 'pill', items: [{ key: 'a', label: 'A', children: ['a'] }, { key: 'b', label: '選んでいない', children: ['b'] }] }) };
    createApp(el, state, (s) => s.tabs());
    await flush();
    const bar = q('.ric-tabs__bar');
    const tab = q('.ric-tabs__tab:not(.ric-tabs__tab--active)');
    // cyber の地: 一番下の地の色 #04070f の上に、テーマの地 (半透明) と帯の地を重ねる
    const ground = layered('#04070f', bgColor(el), bgColor(bar), bgColor(tab));
    const fg = layered('#04070f', bgColor(el), bgColor(bar), bgColor(tab), color(tab));
    expect(contrast(fg, ground)).toBeGreaterThanOrEqual(4.5);
  });
});

// いちばん暗い地の上に部品を置く。aqua はグラデーションのうち最も暗い #7ab8e8 を、teal は最も暗い #f2f9f7 (地の色) を下に敷く
const DARKEST: Record<string, string> = { aqua: '#7ab8e8', teal: '#f2f9f7', light: '#ffffff', glass: '#dbeafe', dark: '#000000', cyber: '#007799', 'glass-dark': '#312e81' };
const onDarkest = (palette: string, accent?: string): HTMLDivElement => {
  const el = setupApp();
  applyTheme(el, { palette: palette as 'aqua', style: accent ? { '--ric-color-accent': accent } : {} });
  el.style.backgroundImage = 'none';
  return el;
};

describe('実ブラウザ: 地の暗い所でも、リンクと選んでいないタブの文字が読める (2.0.0-alpha.55)', () => {
  // 強調の色: aqua の既定 (#0284c7) と、比較画面の 5 色。sRGB の中の色 (oklch で作った sRGB の外の色は、ブラウザが
  // sRGB に切り詰めるときに明るさが変わるので、_drafts の計測で別に数える)
  it.each(['#0284c7', ...ACCENTS])('aqua / %s: link のボタン・いまのタブ・Markdown のリンクは、いちばん暗い地とのコントラスト比 4.5:1 以上', async (accent) => {
    const el = onDarkest('aqua', accent);
    await parkPointer();
    const state = { tabs: createUiTabs({ items: [{ key: 'a', label: 'いまのタブ', children: ['a'] }] }) };
    createApp(el, state, (s) => ({
      tag: 'div',
      children: [uiButton({ id: 'link', variant: 'link' }, 'リンク'), s.tabs(), uiMdPre('[リンク](https://example.com)')],
    }));
    await flush();
    const ground = layered(DARKEST.aqua!, bgColor(el));
    for (const sel of ['#link', '.ric-tabs__tab--active', '.ric-md-pre__link']) {
      const fg = layered(DARKEST.aqua!, bgColor(el), color(q(sel)));
      expect(contrast(fg, ground), sel).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(Object.keys(DARKEST))('%s: 選んでいないタブ (ピルと下線) の文字は、いちばん暗い地とのコントラスト比 4.5:1 以上', async (palette) => {
    const el = onDarkest(palette);
    await parkPointer();
    const items = [{ key: 'a', label: 'A', children: ['a'] }, { key: 'b', label: '選んでいない', children: ['b'] }];
    const state = { pill: createUiTabs({ variant: 'pill', items }), line: createUiTabs({ items }) };
    createApp(el, state, (s) => ({ tag: 'div', children: [s.pill(), s.line()] }));
    await flush();
    for (const tabs of document.querySelectorAll('.ric-tabs')) {
      const bar = tabs.querySelector('.ric-tabs__bar')!;
      const tab = tabs.querySelector('.ric-tabs__tab:not(.ric-tabs__tab--active)')!;
      const ground = layered(DARKEST[palette]!, bgColor(el), bgColor(bar), bgColor(tab));
      const fg = layered(DARKEST[palette]!, bgColor(el), bgColor(bar), bgColor(tab), color(tab));
      expect(contrast(fg, ground), tabs.className).toBeGreaterThanOrEqual(4.5);
    }
  });
});
