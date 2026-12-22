// ricdom/ui — uiRange (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/ui_range.js) の camelCase 移植。スライダー入力 + 現在値表示。
// ホイールでステップ単位の増減が可能。
//
// 属性とイベントは <input> に、class と style は外の箱 <div class="ric-range"> に付ける (checkbox.ts のファイル先頭)。

import type { AttrsOf, RicNode } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { div, input, span } from './internal/tags.js';

/** `<input>` の属性とイベント + 次の props (class と style だけは、外側の `<div>` に付く) */
export interface UiRangeProps extends Omit<AttrsOf<'input'>, 'type'> {
  value?: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

/**
 * スライダー入力 + 現在値表示。状態を持たない純粋関数 (双方向バインドは `bindRange` 参照)。
 *   uiRange({ value: s.volume, min: 0, max: 100, oninput: (ev) => { s.volume = +ev.target.value; } })
 */
export const uiRange = ({ value = 0, min = 0, max = 100, step = 1, disabled = false, class: extraClass, style, key, oninput, onwheel, ...rest }: UiRangeProps = {}): RicNode => {
  const stepNum = Number(step) || 1;
  const turn = (ev: WheelEvent): void => {
    const target = ev.target as HTMLInputElement;
    // 使えない欄は動かさず、ページをふつうにスクロールさせる (2.0.0-alpha.56)。ブラウザは、disabled の欄にも wheel を
    // 送る。引数の disabled ではなく :disabled で見るのは、外の <fieldset disabled> で使えなくなった欄も同じだから。
    // 横のホイール (deltaY が 0) も同じ。
    if (!ev.deltaY || target.matches(':disabled')) return;
    ev.preventDefault();
    // min / max に収めることと、step の刻みにそろえることは、欄に入れたときにブラウザが行う (自分で丸めない:
    // 2.0.0-alpha.55 までは小数 6 桁に丸めていて、step 1e-7 のような細かい刻みで別の値になった)。
    target.value = String((Number(target.value) || 0) + (ev.deltaY < 0 ? stepNum : -stepNum));
    // 渡すのは target だけの物 (Event ではない)。target は本物の input なので、valueAsNumber や name も読める
    // (2.0.0-alpha.55 までは { value } だけで、valueAsNumber は undefined だった)。
    oninput?.({ target } as unknown as Event);
  };

  return div(
    { key, style, class: mergeClass('ric-range', extraClass), 'data-ricdom-role': UI_ROLE.range },
    input({
      ...rest,
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      value: String(value),
      ...(disabled ? { disabled: true } : {}),
      ...(oninput ? { oninput } : {}),
      // 渡された onwheel は、値が変わったあとで呼ぶ (bind… と同じ順)
      onwheel: (ev: WheelEvent) => {
        turn(ev);
        onwheel?.(ev);
      },
    }),
    span({ class: 'ric-range__value' }, String(value)),
  );
};
