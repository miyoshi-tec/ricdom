// ricdom/ui — uiCheckbox (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/ui_checkbox.js) の camelCase 移植。チェックボックス + ラベルをまとめた
// control 部品。
//
// 外の箱 (<label>) に付けるのは class・style・key・title の 4 つ。ほかの属性とイベントは、操作する要素 (<input>) に付ける
// (2.0.0-alpha.57。title は 2.0.0-alpha.58)。部品ごとの例外は作らない。
//   - 属性とイベント: alpha.56 までは、checked・disabled・onchange のほかは <label> に付いていて、aria-label が欄の名前に
//     ならず、name を渡してもフォームで送られず、onclick は文字を押すと 2 回 (<label> の click と、それが起こす <input> の
//     click) 呼ばれた。
//   - key: 属性ではなく、兄弟の並びの目印だから。
//   - title: マウスを乗せると出る説明で、部品全体の物だから。<input> に付けた alpha.57 では、文字とすき間に乗せても
//     出なかった。文字の無いチェックボックスでは、読み上げの名前にもならなかった (ブラウザは <label> から名前を取る)。
// 同じ規則の部品: range.ts・color.ts・../mdEditor/mdEditor.ts。表は tests/ui/attrTargets.test.ts。
//
// v1 は `checked ? 1 : 0` の numeric 変換で `el.checked = val` のプロパティパスを強制していた
// (v1 B15、checked が DOM 属性として setAttribute される事故を避けるため)。v2 のコアは
// `checked` を DOM_PROPERTY_KEYS に含み、常にプロパティ代入 (`el.checked = val`) を行うため
// (src/dom.ts)、boolean をそのまま渡せば型で吸収される (設計書 §3.4 / B15 の解消)。

import { component } from '../tags.js';
import type { AttrsOf } from '../types.js';
import { mergeClass } from './internal/pureHelpers.js';
import { input, label, span } from './internal/tags.js';

/** `<input>` の属性とイベント + 次の props (class・style・key・title だけは、外側の `<label>` に付く) */
export interface UiCheckboxProps extends Omit<AttrsOf<'input'>, 'type'> {
  checked?: boolean;
  disabled?: boolean;
}

/**
 * チェックボックス + ラベル。状態を持たない純粋関数 (双方向バインドは `bindCheckbox` 参照)。
 *   uiCheckbox({ checked: s.agree, onchange: (ev) => { s.agree = ev.target.checked; } }, '同意する')
 */
export const uiCheckbox = /* @__PURE__ */ component<UiCheckboxProps>(({ checked = false, disabled = false, class: extraClass, style, key, title, ...rest }, children) => {
  const baseClass = disabled ? 'ric-checkbox ric-checkbox--disabled' : 'ric-checkbox';
  return label(
    { key, style, title, class: mergeClass(baseClass, extraClass) },
    input({ ...rest, type: 'checkbox', checked, ...(disabled ? { disabled: true } : {}) }),
    // ラベルテキストがある場合は span で包む
    ...(children.length ? [span(children)] : []),
  );
});
