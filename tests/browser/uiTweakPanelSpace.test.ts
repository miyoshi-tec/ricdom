// 実ブラウザ: 調整パネルの中の余白は、まわりの --ric-space の半分 (2.0.0-alpha.57)。
//
// alpha.56 まではパネルの規則が .25em に固定していたので、テーマやまわりの要素に --ric-space を書いても、パネルの中だけ
// 変わらなかった。既定 (.5em) では半分が .25em なので、見た目は変わらない。規則は src/ui/cssTemplates.ts の PANE_CSS。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { createTheme } from '../../src/ui/theme.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const height = (sel: string): number => Math.round(document.querySelector(sel)!.getBoundingClientRect().height * 10) / 10;
const px = (sel: string, prop: string): number => parseFloat(getComputedStyle(document.querySelector(sel)!).getPropertyValue(prop));

/** 文字 16px のページに描く。outer はパネルを囲む要素の style、theme はテーマの style */
const draw = async ({ theme, outer, rows }: { theme?: Record<string, string>; outer?: Record<string, string>; rows?: any[] } = {}): Promise<void> => {
  const el = setupApp();
  el.style.cssText = 'width: 320px; font: 16px/1.5 sans-serif';
  const panel = createUiTweakPanel({ title: 'T', data: { num: 1, f: { x: 1, g: { y: 2 } } }, openFolders: ['f', 'f.g'], ...(rows ? { rows } : {}) });
  const app = createApp(el, { theme: createTheme(theme ? { style: theme } : {}), panel }, (s) => ({ tag: 'div', ...(outer ? { style: outer } : {}), children: [s.panel()] }));
  await flush();
  void app;
};
const ROW = '[data-ricdom-tweak-key="num"]';
const NESTED_ROW = '[data-ricdom-tweak-key="f.g.y"]';
const HEADER = '.ric-tweak-folder__header';
const NESTED_HEADER = '[data-ricdom-tweak-key="f.g"] > .ric-tweak-folder__header';
const TITLE = '.ric-tweak-panel__title';

describe('実ブラウザ: 調整パネルの余白', () => {
  it('既定では今までと同じ: 行 42px、行の余白 4px 12px、見出しの余白 8px 12px', async () => {
    await draw();
    expect([height(ROW), height(NESTED_ROW)]).toEqual([42, 42]);
    expect([px(ROW, 'padding-top'), px(ROW, 'padding-left'), px(ROW, 'column-gap')]).toEqual([4, 12, 8]);
    expect([px(TITLE, 'padding-top'), px(TITLE, 'padding-left')]).toEqual([8, 12]);
    expect([px(HEADER, 'padding-top'), px(HEADER, 'padding-left')]).toEqual([4, 12]);
  });

  // [--ric-space, 行の高さ, 行の上の余白 (= 半分)]
  it.each([['.25em', 34, 2], ['2px', 30, 1], ['1em', 58, 8]] as const)('テーマの --ric-space: %s が、行・見出し・題・入れ子のフォルダに届く (半分になる)', async (space, rowHeight, half) => {
    await draw({ theme: { '--ric-space': space } });
    expect([height(ROW), height(NESTED_ROW)]).toEqual([rowHeight, rowHeight]);
    for (const sel of [ROW, NESTED_ROW, HEADER, NESTED_HEADER]) expect(px(sel, 'padding-top'), sel).toBe(half);
    expect(px(TITLE, 'padding-top')).toBe(half * 2);
  });

  it('まわりの要素に書いた --ric-space も届く', async () => {
    await draw({ outer: { '--ric-space': '.25em' } });
    expect([height(ROW), height(NESTED_ROW)]).toEqual([34, 34]);
  });

  it('行と、行の中に書いた --ric-space は、そこで勝つ (半分にしない)', async () => {
    await draw({
      rows: [
        { tag: 'div', class: 'ric-tweak-row', id: 'own', style: { '--ric-space': '10px' }, children: ['a'] },
        { tag: 'div', class: 'ric-tweak-row', id: 'inside', children: [{ tag: 'button', class: 'ric-button', style: { '--ric-space': '10px' }, children: ['b'] }] },
        { tag: 'div', class: 'ric-tweak-row', id: 'plain', children: ['c'] },
      ],
    });
    expect([px('#own', 'padding-top'), px('#inside', 'padding-top'), px('#inside > button', 'padding-top'), px('#plain', 'padding-top')]).toEqual([10, 4, 10, 4]);
  });

  it('パネル自身の枠と余白は、--ric-space で変わらない', async () => {
    const box = (): number[] => [px('.ric-tweak-panel', 'padding-top'), px('.ric-tweak-panel', 'padding-left'), px('.ric-tweak-panel', 'border-top-width'), px('.ric-tweak-panel', 'row-gap') || 0];
    await draw();
    const before = box();
    await draw({ theme: { '--ric-space': '1em' } });
    expect([before, box()]).toEqual([[0, 0, 1, 0], [0, 0, 1, 0]]);
  });
});
