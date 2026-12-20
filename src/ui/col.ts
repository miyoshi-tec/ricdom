// ricdom/ui — uiCol (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/layout/ui_col.js) の camelCase 移植。縦方向フレックスコンテナ。
// gap は省くとテーマの余白 (--ric-space) の 2 倍 (CSS が決める。2.0.0-alpha.54 までは --ric-gap-md)。色・背景は持たない
// (v2 に page 部品が無いため、テーマ変数は applyTheme(el) が当てた祖先要素から継承する)。

import { component } from '../tags.js';
import type { AttrsOf, StyleValue } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { div } from './internal/tags.js';

/** `<div>` の属性とイベント + 次の props */
export interface UiColProps extends AttrsOf<'div'> {
  // v1 parity (2.0.0-alpha.2)。経緯は row.ts の UiRowProps.gap のコメント参照。
  /** 子要素の間隔。uiRow の `gap` と同じ意味・実装 (`style.gap` に書く。数値は px 扱い)。 */
  gap?: string | number;
}

/**
 * 縦方向フレックスコンテナ。状態を持たない純粋関数。
 *   uiCol(uiText('a'), uiText('b'))
 */
export const uiCol = /* @__PURE__ */ component<UiColProps>(({ style, gap, class: extraClass, ...rest }, children) => {
  const finalStyle: StyleValue | undefined = gap !== undefined ? { ...style, gap: typeof gap === 'number' ? `${gap}px` : gap } : style;
  return div(
    {
      ...rest,
      class: mergeClass('ric-col', extraClass),
      'data-ricdom-role': UI_ROLE.col,
      ...(finalStyle ? { style: finalStyle } : {}),
    },
    children,
  );
});
