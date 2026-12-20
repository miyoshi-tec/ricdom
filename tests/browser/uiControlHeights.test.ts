// 実ブラウザ: 1 行の部品は、既定のテーマで同じ高さになる (2.0.0-alpha.55、CSS の B 案)。
//
// B 案の考え方: 部品の高さは書かない。高さは「文字 (受け継ぐ) × 行の高さ 1.5 (整数の px に丸める) + 上下の余白 (--ric-space) + 枠」の
// 結果で、どの部品も同じ式なので同じ高さになる。alpha.54 までは部品ごとに高さを書いていて、既定で 28〜37px とばらばらだった。
// 文字の大きさや --ric-space を変えても、そろったまま一緒に変わる (行ごと小さくする書き方: style: { fontSize: '.85em', '--ric-space': '.25em' })。
//
// 置く所によらず同じ高さ (2.0.0-alpha.55 の公開前、統括が配布物で見つけた): 高さは中身から決まるので、置く所 (縦の flex・
// 横の flex で伸ばす / 伸ばさない・ただの div・文の中) で中身の高さが変わると、部品の高さも変わる。Chromium (base-select) の
// select は、何も選んでいない (value がどの option とも合わない。uiSelect の value の既定 '' もそう) と <selectedcontent> が
// 空で、高さが余白と枠だけの 18px になっていた。横の flex で伸ばされる所 (align-items の既定 stretch) では 42px に見えたので、
// 置く所を 1 つにして測ると見落とす。このファイルは、置く所 7 つで 16 種 (select は選んでいない形も) を測る。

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
import { uiRow } from '../../src/ui/row.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import type { RicNode } from '../../src/types.js';
import { flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const plus = { p: ['M12 5v14', 'M5 12h14'] };

// 1 行の部品 16 種 (select は、選んである形と何も選んでいない形の 2 つ)。[名前, 高さを測る要素のセレクタ]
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
  ['select (何も選んでいない)', '#selNone'],
  ['チェックボックス', '#chk'],
  ['ラジオ', '.ric-radio'],
  ['range', '.ric-range'],
  ['色の入力', '.ric-color__picker'],
  ['タブ', '.ric-tabs__tab'],
  ['アコーディオンの見出し', '.ric-accordion__header'],
];

// 部品を置く所。
//   column: 縦の flex で左に寄せる (alpha.55 の最初の形。高さは中身から決まる)
//   uiRow: 行の部品 (align-items: center、折り返す)
//   stretch: 横の flex で、伸ばす (align-items の既定 stretch。行の中でいちばん高い物に合わせて伸びる)
//   flexStart / center: 横の flex で、伸ばさない (上にそろえる / 真ん中にそろえる)
//   block: ただの div に 1 つずつ (1 行に 1 つ)
//   inline: 文の中に 1 つずつ (前後に文字)
type Layout = 'column' | 'uiRow' | 'stretch' | 'flexStart' | 'center' | 'block' | 'inline';
const LAYOUTS: Layout[] = ['column', 'uiRow', 'stretch', 'flexStart', 'center', 'block', 'inline'];
const place = (layout: Layout, controls: RicNode[], rowStyle: Record<string, string>): RicNode => {
  const row = (style: Record<string, string>): RicNode => ({ tag: 'div', style: { display: 'flex', flexWrap: 'wrap', gap: '4px', ...style, ...rowStyle }, children: controls });
  switch (layout) {
    case 'column':
      return row({ flexDirection: 'column', alignItems: 'start' });
    case 'uiRow':
      return uiRow({ style: rowStyle }, ...controls);
    case 'stretch':
      return row({});
    case 'flexStart':
      return row({ alignItems: 'flex-start' });
    case 'center':
      return row({ alignItems: 'center' });
    case 'block':
      return { tag: 'div', style: rowStyle, children: controls.map((c) => ({ tag: 'div', children: [c] })) };
    case 'inline':
      return { tag: 'div', style: rowStyle, children: controls.map((c) => ({ tag: 'p', children: ['前の文字 ', c, ' 後の文字'] })) };
  }
};

const draw = async (rowStyle?: Record<string, string>, layout: Layout = 'column'): Promise<void> => {
  const el = setupApp();
  applyTheme(el, {});
  const state = {
    tabs: createUiTabs({ items: [{ key: 'a', label: 'タブ', children: ['a'] }] }),
    acc: createUiAccordion({ items: [{ key: 'a', label: '見出し', children: ['中身'] }] }),
  };
  createApp(el, state, (s) =>
    place(
      layout,
      [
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
        uiSelect({ id: 'selNone', options: ['a', 'b'] }),
        uiCheckbox({ id: 'chk' }, 'チェック'),
        uiRadiobutton({ name: 'r', value: 'a', options: ['a'] }),
        uiRange({ value: 40 }),
        uiColor({ value: '#336699' }),
        { tag: 'div', style: { width: '20em' }, children: [s.tabs()] },
        { tag: 'div', style: { width: '20em' }, children: [s.acc()] },
      ],
      rowStyle ?? {},
    ),
  );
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
// 16 種すべてが同じ高さ、を 1 回で比べる (1 種ずつ比べると、最初に違った種類で止まり、後ろの種類が見えない。
// 2026-12-20 の CI の Linux の WebKit で、日付の入力欄で止まり、時刻の入力欄が違うかどうか分からなかった)
const allSame = (h: Record<string, number>, v: number): Record<string, number> => Object.fromEntries(Object.keys(h).map((k) => [k, v]));

describe('実ブラウザ: 1 行の部品 16 種の高さがそろう (2.0.0-alpha.55)', () => {
  it('既定のテーマ (文字はページから受け継ぐ) で、16 種がすべて同じ高さ', async () => {
    await draw();
    const h = heights();
    const first = h['ふつうのボタン']!;
    expect(first).toBeGreaterThan(20);
    expect(h).toEqual(allSame(h, first));
  });

  it('行に文字の大きさと --ric-space を書くと、16 種がそろったまま小さくなる (ボタンの size の代わりの書き方)', async () => {
    await draw();
    const base = heights()['ふつうのボタン']!;
    await draw({ fontSize: '.85em', '--ric-space': '.25em' });
    const h = heights();
    const first = h['ふつうのボタン']!;
    expect(first).toBeLessThan(base);
    expect(h).toEqual(allSame(h, first));
  });

  // 置く所 7 つのどこでも、16 種がすべて、縦の flex に置いたボタンと同じ高さ (ファイルの先頭のコメント)
  it.each(LAYOUTS)('置く所 %s でも、16 種 (select は選んでいない形も) がすべてボタンと同じ高さ', async (layout) => {
    await draw();
    const base = heights()['ふつうのボタン']!;
    await draw(undefined, layout);
    // 違った種類だけを比べる (失敗のメッセージに、置く所ごとに違った種類と高さがそのまま出る)
    const differ = Object.fromEntries(Object.entries(heights()).filter(([, v]) => v !== base));
    expect(differ, `ボタン ${base}px と違う種類 (${layout})`).toEqual({});
  });

  // 日付と時刻の入力欄 (2026-12-20 の CI の Linux の WebKit で、2 回続けて 44px。ほかの 14 種は 42px)。
  // この PC の WebKit (Windows) は日付と時刻の入力欄を持たず (type が 'text' になる)、Firefox は起動しないので、本物の欄を
  // 持つブラウザで高さが違ったときに、1 回の実行で原因が分かるように、次を失敗のメッセージに書く (高さが同じなら何も書かずに通る):
  //   1. 入力欄と、中の部品の疑似要素の computed style (高さ・余白・枠・行の高さ・display など)。疑似要素を知らない
  //      ブラウザは、要素自身の値か空を返す (どちらか分かるように、入力欄自身の値も並べる)
  //   2. 直し方の候補を 1 つずつ当てた (style を足した) ときの高さ。42 (ボタンと同じ) になった候補が直し方
  // 日付と時刻の入力欄を持たないブラウザ (type が 'text' になる) では、この比べ方に意味が無いので飛ばす。
  // 結果 (CI run 50597694310): 42 になったのは「値の箱の上下の margin を 0」と「入力欄の高さを式で書く」の 2 つ。
  // 前者を src に入れた (src/ui/cssTemplates.ts の ::-webkit-date-and-time-value)。
  it('日付と時刻の入力欄も、ボタンと同じ高さ (違ったときは、中の部品の大きさと直し方の候補の結果を書く)', async (ctx) => {
    const probe = document.createElement('input');
    probe.type = 'date';
    if (probe.type !== 'date') ctx.skip();
    await draw();
    const first = heights()['ふつうのボタン']!;
    const dateEl = document.querySelector('#iDate') as HTMLInputElement;
    const timeEl = document.querySelector('#iTime') as HTMLInputElement;
    const now = (): { date: number; time: number } => ({
      date: Math.round(dateEl.getBoundingClientRect().height * 10) / 10,
      time: Math.round(timeEl.getBoundingClientRect().height * 10) / 10,
    });
    const got = now();
    if (got.date === first && got.time === first) return;

    const PROPS = ['display', 'height', 'line-height', 'font-size', 'padding-top', 'padding-bottom', 'margin-top', 'margin-bottom', 'border-top-width', 'border-bottom-width', 'vertical-align', 'overflow', 'box-sizing', 'align-items'];
    const PSEUDOS = ['', '::-webkit-datetime-edit', '::-webkit-datetime-edit-fields-wrapper', '::-webkit-datetime-edit-year-field', '::-webkit-datetime-edit-month-field', '::-webkit-datetime-edit-day-field', '::-webkit-datetime-edit-hour-field', '::-webkit-datetime-edit-text', '::-webkit-calendar-picker-indicator', '::-webkit-date-and-time-value', '::-webkit-inner-spin-button'];
    const styleOf = (el: Element, pseudo: string): string => {
      const cs = getComputedStyle(el, pseudo || null);
      return `${pseudo || '(入力欄)'} { ${PROPS.map((p) => `${p}: ${cs.getPropertyValue(p)}`).join('; ')} }`;
    };
    const parts = [dateEl, timeEl].map((el) => `[${el.type}] ${PSEUDOS.map((p) => styleOf(el, p)).join(' ')}`);

    // 直し方の候補。セレクタは .ric-input を 2 つ重ねて、ricdom の規則より強くする
    const sel = (pseudo: string): string => `.ric-input.ric-input${pseudo}`;
    const FIELDS = ['year', 'month', 'day', 'hour', 'minute', 'second', 'millisecond', 'meridiem'].map((f) => sel(`::-webkit-datetime-edit-${f}-field`)).join(', ');
    const CANDIDATES: [string, string][] = [
      ['値の箱の上下の margin を 0', `${sel('::-webkit-date-and-time-value')} { margin-block: 0; }`],
      ['値の箱を消す', `${sel('::-webkit-date-and-time-value')} { display: none; }`],
      ['edit の padding・margin を 0', `${sel('::-webkit-datetime-edit')} { padding: 0; margin: 0; }`],
      ['edit を vertical-align: top', `${sel('::-webkit-datetime-edit')} { vertical-align: top; }`],
      ['edit を display: block', `${sel('::-webkit-datetime-edit')} { display: block; }`],
      ['edit の overflow を visible', `${sel('::-webkit-datetime-edit')} { overflow: visible; }`],
      ['wrapper を display: block', `${sel('::-webkit-datetime-edit-fields-wrapper')} { display: block; padding: 0; }`],
      ['欄の padding・margin を 0', `${FIELDS} { padding: 0; margin: 0; }`],
      ['欄を vertical-align: top', `${FIELDS} { vertical-align: top; }`],
      ['欄の行の高さを 1', `${FIELDS} { line-height: 1; }`],
      ['カレンダーの印を消す', `${sel('::-webkit-calendar-picker-indicator')} { display: none; }`],
      ['カレンダーの印の余白を 0', `${sel('::-webkit-calendar-picker-indicator')} { margin: 0; padding: 0; block-size: 1em; }`],
      ['入力欄を inline-flex・中央', `${sel('')} { display: inline-flex; align-items: center; }`],
      ['入力欄の高さを式で書く', `${sel('')} { block-size: calc(1lh + 2 * var(--ric-space) + 2px); }`],
    ];
    const tried = CANDIDATES.map(([name, css]) => {
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
      try {
        const h = now();
        return `${h.date === first && h.time === first ? '◎' : '×'} ${name}: date ${h.date} time ${h.time}`;
      } finally {
        st.remove();
      }
    });
    expect.fail(`ボタン ${first}px、日付 ${got.date}px、時刻 ${got.time}px。候補: ${tried.join(' / ')}。中の部品: ${parts.join(' ')}`);
  });
});
