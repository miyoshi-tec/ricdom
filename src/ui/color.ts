// ricdom/ui — uiColor (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/ui_color.js) の camelCase 移植。hex (#rrggbb) と rgba(r,g,b,a) の
// 両方をサポートするカラーピッカー。
//
// レイアウト:
//   hex モード  : [picker ─ value] 横 1 行
//   rgba モード : [picker  ] 上段
//                 [slider α] 下段 — 横幅を丸ごと使えるようにするための 2 段組
//   CSS 側で flex-direction を切り替える (.ric-color--rgba 修飾子)。
//
// rest スプレッド契約 (v1 A15 継承): rest は外側のラッパー <div class="ric-color"> に付く。
// oninput/value は内部 <input> に掛ける必要があるため rest には入れない (隔離契約)。

import type { AttrsOf, RicNode } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { div, input, span } from './internal/tags.js';

// 隔離契約 (どの props が内部の input に付くか) はファイル先頭のコメント参照。
/** 外側の `<div>` の属性とイベント + 次の props (これらと oninput は内部の input に付く) */
export interface UiColorProps extends AttrsOf<'div'> {
  value?: string;
  disabled?: boolean;
}

const isHex6 = (v: string): boolean => /^#[0-9a-fA-F]{6}$/.test(v.trim());

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const parseRgba = (v: string): Rgba | null => {
  const m = v.trim().match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  if (!m) return null;
  return { r: parseInt(m[1]!, 10), g: parseInt(m[2]!, 10), b: parseInt(m[3]!, 10), a: m[4] !== undefined ? parseFloat(m[4]) : 1 };
};

const rgbToHex = (r: number, g: number, b: number): string =>
  '#' +
  [r, g, b]
    .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
    .join('');

const hexToRgb = (hex: string): { r: number; g: number; b: number } => ({
  r: parseInt(hex.slice(1, 3), 16),
  g: parseInt(hex.slice(3, 5), 16),
  b: parseInt(hex.slice(5, 7), 16),
});

const fakeEvent = (value: string): Event => ({ target: { value } }) as unknown as Event;

/**
 * カラーピッカー (hex または rgba(r,g,b,a) を自動判定)。状態を持たない純粋関数。
 *   uiColor({ value: s.color, oninput: (ev) => { s.color = ev.target.value; } })
 */
export const uiColor = ({ value = '#000000', disabled = false, class: extraClass, oninput, ...rest }: UiColorProps = {}): RicNode => {
  const current = String(value);
  const rgba = parseRgba(current);
  const isRgba = rgba !== null;

  const pickerVal = isHex6(current) ? current.trim() : rgba ? rgbToHex(rgba.r, rgba.g, rgba.b) : '#000000';
  const alphaVal = rgba ? rgba.a : 1;

  const onColor = !oninput
    ? undefined
    : (ev: Event) => {
        if (isRgba) {
          const { r, g, b } = hexToRgb((ev.target as HTMLInputElement).value);
          oninput(fakeEvent(`rgba(${r},${g},${b},${alphaVal})`));
        } else {
          oninput(ev);
        }
      };

  const onAlpha =
    !oninput || !isRgba
      ? undefined
      : (ev: Event) => {
          const a = Math.max(0, Math.min(1, parseFloat((ev.target as HTMLInputElement).value) || 0));
          const { r, g, b } = hexToRgb(pickerVal);
          oninput(fakeEvent(`rgba(${r},${g},${b},${a})`));
        };

  const pickerNode = input({
    type: 'color',
    class: 'ric-color__picker',
    value: pickerVal,
    ...(disabled ? { disabled: true } : {}),
    ...(onColor ? { oninput: onColor } : {}),
  });

  if (!isRgba) {
    return div(
      { ...rest, class: mergeClass('ric-color', extraClass), 'data-ricdom-role': UI_ROLE.color },
      pickerNode,
      span({ class: 'ric-color__value' }, current || '—'),
    );
  }

  return div(
    { ...rest, class: mergeClass('ric-color ric-color--rgba', extraClass), 'data-ricdom-role': UI_ROLE.color },
    pickerNode,
    div(
      { class: 'ric-color__alpha-row' },
      input({
        type: 'range',
        class: 'ric-color__alpha',
        min: '0',
        max: '1',
        step: '0.01',
        value: String(alphaVal),
        ...(disabled ? { disabled: true } : {}),
        ...(onAlpha ? { oninput: onAlpha } : {}),
      }),
      span({ class: 'ric-color__value' }, `α${alphaVal.toFixed(2)}`),
    ),
  );
};
