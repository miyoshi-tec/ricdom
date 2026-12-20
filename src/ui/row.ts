// ricdom/ui — uiRow (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/layout/ui_row.js) の camelCase 移植。横方向フレックスコンテナ。
// gap は省くとテーマの余白 (--ric-space) の 2 倍 (CSS が決める。2.0.0-alpha.54 までは --ric-gap-md)。色・背景は持たない。

import { component } from '../tags.js';
import type { AttrsOf, StyleValue } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { div } from './internal/tags.js';

/** `<div>` の属性とイベント + 次の props */
export interface UiRowProps extends AttrsOf<'div'> {
  // v1 parity (2.0.0-alpha.2、パイロット第 2 号の報告 — v1 `ui_row({gap})` は正式 prop
  // だったが、v2 は当初 rest スプレッドに紛れて `setAttribute('gap', ...)` になり
  // 黙って効かなくなっていた、25 箇所以上で発生)。省略時の値は既存 CSS の既定値のまま (変更なし)。
  /**
   * 子要素の間隔。`style.gap` に書く。数値は px 扱い。
   * 省略時はテーマの余白 `--ric-space` の 2 倍。
   */
  gap?: string | number;
}

/**
 * 横方向フレックスコンテナ。状態を持たない純粋関数。
 *   uiRow({ gap: 4 }, uiButton('OK'), uiButton('Cancel'))
 */
export const uiRow = /* @__PURE__ */ component<UiRowProps>(({ style, gap, class: extraClass, ...rest }, children) => {
  const finalStyle: StyleValue | undefined = gap !== undefined ? { ...style, gap: typeof gap === 'number' ? `${gap}px` : gap } : style;
  return div(
    {
      ...rest,
      class: mergeClass('ric-row', extraClass),
      'data-ricdom-role': UI_ROLE.row,
      ...(finalStyle ? { style: finalStyle } : {}),
    },
    children,
  );
});
