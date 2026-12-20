// 実ブラウザ: 1 行の部品は、既定のテーマで同じ高さになる (2.0.0-alpha.55、CSS の B 案)。
//
// B 案の考え方: 部品の高さは書かない。高さは「文字 (受け継ぐ) × 行の高さ 1.5 (整数の px に丸める) + 上下の余白 (--ric-space) + 枠」の
// 結果で、どの部品も同じ式なので同じ高さになる。alpha.54 までは部品ごとに高さを書いていて、既定で 28〜37px とばらばらだった。
// 文字の大きさや --ric-space を変えても、そろったまま一緒に変わる (行ごと小さくする書き方: style: { fontSize: '.85em', '--ric-space': '.25em' })。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { uiCheckbox } from '../../src/ui/checkbox.js';
import { uiColor } from '../../src/ui/color.js';
import { uiIcon } from '../../src/ui/icon.js';
import { uiInput } from '../../src/ui/input.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { uiRange } from '../../src/ui/range.js';
import { uiSelect } from '../../src/ui/select.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const plus = { p: ['M12 5v14', 'M5 12h14'] };

// 1 行の部品 16 種。[名前, 高さを測る要素のセレクタ]
const KINDS: [string, string][] = [
  ['ふつうのボタン', '#bDefault'],
  ['主ボタン', '#bPrimary'],
  ['ghost のボタン', '#bGhost'],
  ['アイコンだけのボタン', '#bIcon'],
  ['文字の入力欄', '#iText'],
  ['数の入力欄', '#iNum'],
  ['日付の入力欄', '#iDate'],
  ['時刻の入力欄', '#iTime'],
  ['パスワードの入力欄', '#iPw'],
  ['select', '#sel'],
  ['チェックボックス', '#chk'],
  ['ラジオ', '.ric-radio'],
  ['range', '.ric-range'],
  ['色の入力', '.ric-color__picker'],
  ['タブ', '.ric-tabs__tab'],
  ['アコーディオンの見出し', '.ric-accordion__header'],
];

const draw = async (rowStyle?: Record<string, string>): Promise<void> => {
  const el = setupApp();
  applyTheme(el, {});
  const state = {
    tabs: createUiTabs({ items: [{ key: 'a', label: 'タブ', children: ['a'] }] }),
    acc: createUiAccordion({ items: [{ key: 'a', label: '見出し', children: ['中身'] }] }),
  };
  createApp(el, state, (s) => ({
    tag: 'div',
    style: { display: 'flex', flexDirection: 'column', alignItems: 'start', gap: '4px', ...(rowStyle ?? {}) },
    children: [
      uiButton({ id: 'bDefault' }, '保存 gÅ'),
      uiButton({ id: 'bPrimary', variant: 'primary' }, uiIcon(plus), '新規'),
      uiButton({ id: 'bGhost', variant: 'ghost' }, '影'),
      uiButton({ id: 'bIcon', 'aria-label': '足す' }, uiIcon(plus)),
      uiInput({ id: 'iText', value: '文字' }),
      uiInput({ id: 'iNum', type: 'number', value: '3' }),
      uiInput({ id: 'iDate', type: 'date', value: '2026-12-20' }),
      uiInput({ id: 'iTime', type: 'time', value: '12:30' }),
      uiInput({ id: 'iPw', type: 'password', value: 'x' }),
      uiSelect({ id: 'sel', value: 'a', options: ['すべての状態', 'a'] }),
      uiCheckbox({ id: 'chk' }, 'チェック'),
      uiRadiobutton({ name: 'r', value: 'a', options: ['a'] }),
      uiRange({ value: 40 }),
      uiColor({ value: '#336699' }),
      { tag: 'div', style: { width: '20em' }, children: [s.tabs()] },
      { tag: 'div', style: { width: '20em' }, children: [s.acc()] },
    ],
  }));
  await flush();
};

const heights = (): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [name, sel] of KINDS) {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`${name} (${sel}) が無い`);
    out[name] = Math.round(el.getBoundingClientRect().height * 10) / 10;
  }
  return out;
};

describe('実ブラウザ: 1 行の部品 16 種の高さがそろう (2.0.0-alpha.55)', () => {
  it('既定のテーマ (文字はページから受け継ぐ) で、16 種がすべて同じ高さ', async () => {
    await draw();
    const h = heights();
    const first = h['ふつうのボタン']!;
    expect(first).toBeGreaterThan(20);
    for (const [name, v] of Object.entries(h)) expect(v, name).toBe(first);
  });

  it('行に文字の大きさと --ric-space を書くと、16 種がそろったまま小さくなる (ボタンの size の代わりの書き方)', async () => {
    await draw();
    const base = heights()['ふつうのボタン']!;
    await draw({ fontSize: '.85em', '--ric-space': '.25em' });
    const h = heights();
    const first = h['ふつうのボタン']!;
    expect(first).toBeLessThan(base);
    for (const [name, v] of Object.entries(h)) expect(v, name).toBe(first);
  });
});
