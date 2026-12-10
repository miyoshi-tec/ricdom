// ricdom/ui — uiSeparator (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/ui_separator.js) の camelCase 移植。水平区切り線 (装飾要素)。
// rest スプレッド契約 (v1 A15 継承): id/data-*/aria-*/style 等の任意属性を透過する。

import type { AttrsOf, RicNode } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { hr } from './internal/tags.js';

/** `<hr>` の属性とイベント */
export type UiSeparatorProps = AttrsOf<'hr'>;

/**
 * 水平区切り線 (装飾要素)。状態を持たない純粋関数。
 *   uiSeparator()
 */
export const uiSeparator = ({ class: extraClass, ...rest }: UiSeparatorProps = {}): RicNode =>
  hr({ ...rest, class: mergeClass('ric-separator', extraClass), 'data-ricdom-role': UI_ROLE.separator });
