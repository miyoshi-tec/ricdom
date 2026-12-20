// ricdom/ui — uiGrid (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/layout/ui_grid.js) の camelCase 移植。CSS grid を簡潔に書くための layout 部品。
// gap は省くとテーマの余白 (--ric-space) の 2 倍 (CSS が決める。2.0.0-alpha.54 までは --ric-gap-md)。色・背景は持たない。
//
// columns/rows: number | string
//   数値なら "1fr 1fr ... 1fr" (n 個) に展開
//   文字列なら grid-template-columns/rows にそのまま渡す (例: '120px 1fr')
//   'auto-fit 200px' / 'auto-fill 120px' は repeat(auto-fit, minmax(200px, 1fr)) の省略記法
// gap: string | number。省略時はテーマの余白 --ric-space の 2 倍
//
// v1 は style に string/配列を渡すケース (RicDOM 側の normalize_style が cssText 直設定/
// 配列マージで処理する) も考慮していたが、v2 の style は object 限定 (設計書 §3.1) なので
// その分岐は不要 — 常に object としてマージできる (v1 からの簡略化)。

import { component } from '../tags.js';
import type { AttrsOf, StyleValue } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { div } from './internal/tags.js';

/** `<div>` の属性とイベント + 次の props */
export interface UiGridProps extends AttrsOf<'div'> {
  columns?: number | string;
  rows?: number | string;
  gap?: number | string;
}

// 数値 → '1fr 1fr ...' (n 個) に展開する
const expandTracks = (v: number | string): string => {
  if (typeof v === 'number') return Array(v).fill('1fr').join(' ');
  const m = v.match(/^(auto-fit|auto-fill)\s+(.+)$/);
  if (m) return `repeat(${m[1]}, minmax(${m[2]}, 1fr))`;
  return v;
};

/**
 * CSS grid コンテナ。状態を持たない純粋関数。
 *   uiGrid({ columns: 3, gap: 8 }, cards)
 */
export const uiGrid = /* @__PURE__ */ component<UiGridProps>(({ columns, rows, gap, style = {}, class: extraClass, ...rest }, children) => {
  const finalStyle: StyleValue = { ...style };
  if (columns !== undefined) finalStyle.gridTemplateColumns = expandTracks(columns);
  if (rows !== undefined) finalStyle.gridTemplateRows = expandTracks(rows);
  if (gap !== undefined) finalStyle.gap = typeof gap === 'number' ? `${gap}px` : gap;

  return div(
    {
      ...rest,
      class: mergeClass('ric-grid', extraClass),
      'data-ricdom-role': UI_ROLE.grid,
      ...(Object.keys(finalStyle).length ? { style: finalStyle } : {}),
    },
    children,
  );
});
