// ricdom/ui — uiText (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/text/ui_text.js) の camelCase 移植。variant で見た目を切り替える
// テキスト表示部品 (旧 ui_title/ui_label を統合)。
//
// variant:
//   'default' → 本文テキスト
//   'muted'   → 薄いテキスト (fg-muted 色)
//   'title'   → 見出し (太字、tag は h2)
//   'label'   → ラベル (セミボールド、fg-muted 色、tag は label)

import { bakedDevMode, isDevMode } from '../devMode.js';
import { component } from '../tags.js';
import type { AttrsOf } from '../types.js';
import { checkProps, type Choices } from './internal/checkProps.js';
import { mergeClass } from './internal/pureHelpers.js';
import { h2, label, span } from './internal/tags.js';

export type UiTextVariant = 'default' | 'muted' | 'title' | 'label';

const TAG_OF = { default: span, muted: span, title: h2, label };

// 土台のタグは variant で変わる。`for` を使うのは label だけで、ほかは共通の属性なので label の型で受ける。
/** `<label>` の属性とイベント + 次の props (`for` は variant: 'label' のときだけ意味を持つ) */
export interface UiTextProps extends AttrsOf<'label'> {
  variant?: UiTextVariant;
}

/**
 * variant で見た目を切り替えるテキスト表示部品。状態を持たない純粋関数。
 *   uiText({ variant: 'title' }, '見出し')
 */
export const uiText = /* @__PURE__ */ component<UiTextProps>(({ variant = 'default', class: extraClass, ...rest }, children) => {
  if (bakedDevMode ?? isDevMode()) {
    checkProps('uiText', { variant }, { variant: { default: true, muted: true, title: true, label: true } satisfies Choices<UiTextVariant> });
  }
  const tag = (TAG_OF[variant] ?? span) as typeof label;
  const baseClass = variant !== 'default' ? `ric-text ric-text--${variant}` : 'ric-text';

  return tag({ ...rest, class: mergeClass(baseClass, extraClass) }, children);
});
