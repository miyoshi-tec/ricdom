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
// 属性とイベントは <input> に、class と style は外の箱 <div class="ric-color"> に付ける (checkbox.ts のファイル先頭)。
// rgba では欄が 2 つ (色と透明度) あるので、次のように分ける (2.0.0-alpha.57):
//   - 属性 (id・aria-*・title・autofocus など) は色の欄。id は 1 つにしか付けられず、<label for> が指すのも 1 つだから
//   - イベントは両方の欄。どちらを動かしても、離れても届く。oninput と onchange が受け取る target.value は、いつも色全体の
//     rgba(…)。欄の値をそのまま渡すと、色の欄は透明度の無い #rrggbb、透明度の欄は「0.5」になり、state に入れると色が壊れる
//   - name は隠した欄 1 つ。フォームで送られるのは、渡した value と同じ形の rgba(…) が 1 つ (色の欄に付けると透明度が抜ける)
//   - 透明度の欄の読み上げの名前は、渡した aria-label に「α」を足した物 (無ければ「α」。横に見えている文字と同じ)

import type { AttrsOf, RicNode } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { div, input, span } from './internal/tags.js';

/** `<input>` の属性とイベント + 次の props (class と style だけは、外側の `<div>` に付く) */
export interface UiColorProps extends Omit<AttrsOf<'input'>, 'type'> {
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

/**
 * カラーピッカー (hex または rgba(r,g,b,a) を自動判定)。状態を持たない純粋関数。
 *   uiColor({ value: s.color, oninput: (ev) => { s.color = ev.target.value; } })
 */
export const uiColor = ({ value = '#000000', disabled = false, class: extraClass, style, key, ...rest }: UiColorProps = {}): RicNode => {
  const current = String(value);
  const rgba = parseRgba(current);
  const hex = isHex6(current) ? current.trim() : rgba ? rgbToHex(rgba.r, rgba.g, rgba.b) : '#000000';
  const off = disabled ? { disabled: true } : {};
  const picker = (attrs: object): RicNode => input({ ...attrs, type: 'color', class: 'ric-color__picker', value: hex, ...off });
  const box = (kind: string, ...children: RicNode[]): RicNode =>
    div({ key, style, class: mergeClass(kind, extraClass), 'data-ricdom-role': UI_ROLE.color }, children);

  if (!rgba) return box('ric-color', picker(rest), span({ class: 'ric-color__value' }, current || '—'));

  // 1 つの欄に付ける on…。oninput と onchange には、欄の値から作った色全体を渡す
  const { name, ...attrs } = rest;
  const events = (whole: (field: string) => string): object =>
    Object.fromEntries(
      Object.entries(rest)
        .filter(([k]) => k.startsWith('on'))
        .map(([k, fn]) => [k, fn && /^on(input|change)$/.test(k) ? (ev: Event) => (fn as (ev: unknown) => void)({ target: { name, value: whole((ev.target as HTMLInputElement).value) } }) : fn]),
    );
  const color = (of: string, a: number): string => {
    const { r, g, b } = hexToRgb(of);
    return `rgba(${r},${g},${b},${a})`;
  };
  const label = attrs['aria-label'];

  return box(
    'ric-color ric-color--rgba',
    picker({ ...attrs, ...events((v) => color(v, rgba.a)) }),
    div(
      { class: 'ric-color__alpha-row' },
      input({
        ...events((v) => color(hex, Math.max(0, Math.min(1, parseFloat(v) || 0)))),
        'aria-label': label ? `${label} α` : 'α',
        type: 'range',
        class: 'ric-color__alpha',
        min: '0',
        max: '1',
        step: '0.01',
        value: String(rgba.a),
        ...off,
      }),
      span({ class: 'ric-color__value' }, `α${rgba.a.toFixed(2)}`),
    ),
    name ? input({ type: 'hidden', name, form: attrs.form, value: current, ...off }) : null,
  );
};
