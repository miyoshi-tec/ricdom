// ricdom/ui — bindInput / bindTextarea / bindCheckbox / bindSelect / bindRange /
// bindRadiobutton / bindColor (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/bind_*.js) の camelCase 移植。ui_xxx を state と双方向バインドする
// 便利関数 — 「state の一段目 Proxy にバインドする流儀」(コアの浅い Proxy、設計書 §3.3)。
// `s` はコアの createApp が返す/render に渡す state (Proxy) そのものを渡す想定。
//
// v1 との差異 (最終報告 §14 候補): v1 の bind_textarea だけ `...options` を value/oninput の
// **後**に展開しており、options で value/oninput を上書きできてしまう歪みがあった
// (bind_input/bind_checkbox/bind_range/bind_select は options の後に計算値を置いていた)。
// v2 では 7 関数とも「options を先に展開 → state から読んだ value (checkbox は checked) を後に置いて
// 上書き不可にする」で統一する (rest スプレッド契約 A15 と同じ考え方を bind* にも適用)。
// options に同じ名前のイベントの関数 (oninput / onchange) を渡すと、bind が値を state に入れたあとで
// それを呼ぶ (2.0.0-alpha.49、設計書 §78)。alpha.48 までは捨てて警告していた。
//
// v1 の bind_color / bind_radiobutton は当初対象外だった (設計書指定の 5 関数のみ移植)が、
// v1→v2 パリティ一括監査 (docs/V1_PARITY_AUDIT.ja.md 表 #1) で「振り分け漏れ」と判定され、
// 2.0.0-alpha.14 で bindRadiobutton / bindColor として追加移植した。
// radio の name の決まりは uiRadiobutton のファイル先頭に書いた。

import { isDevMode } from '../devMode.js';
import type { RicNode } from '../types.js';
import { component } from '../tags.js';
import { numberText, toNumber } from './internal/pureHelpers.js';
import { uiCheckbox, type UiCheckboxProps } from './checkbox.js';
import { uiColor, type UiColorProps } from './color.js';
import { uiInput, type UiInputProps } from './input.js';
import { uiRadiobutton, type UiRadiobuttonProps } from './radiobutton.js';
import { uiRange, type UiRangeProps } from './range.js';
import { uiSelect, type UiSelectProps } from './select.js';
import { uiTextarea, type UiTextareaProps } from './textarea.js';

/**
 * S のプロパティのうち値型が T であるキーだけを許可する (bind* の key 引数の型安全用)。
 * `Exclude<S[K], undefined>` で剥がしてから判定することで、`{ name?: string }` のような
 * 省略可能プロパティ (state の初期値未設定を表す実用上ありふれた形) も対象に含める。
 */
type KeyOfType<S, T> = { [K in keyof S]-?: Exclude<S[K], undefined> extends T ? K : never }[keyof S];

/** bindInput で、値が数になる type */
type NumberType = 'number' | 'range';
/** bindInput で、値が文字列になる type (checkbox・radio・file は値の持ち方が違うので、bindInput では使わない) */
type TextType = 'text' | 'search' | 'email' | 'tel' | 'url' | 'password' | 'date' | 'time' | 'datetime-local' | 'month' | 'week' | 'color';
type BindInputOptions<T> = Omit<UiInputProps, 'value' | 'type'> & T;

// 値は bind が state から読むので、渡しても使わない (bindCheckbox の value は、フォームで送る値なので使う)。型では書けないが、JavaScript では書けて無言で消えていた
// (2.0.0-alpha.43、設計書 §68)。名前ごとに 1 回だけ知らせる。
const toldBind = /* @__PURE__ */ new Set<string>();
const checkBind: (name: string, options: object) => void = /* @__PURE__ */ (() => {
  if (typeof __RICDOM_DEV__ === 'boolean' && !__RICDOM_DEV__) return () => {};
  return (name, options) => {
    if (!isDevMode()) return;
    const key = name === 'bindCheckbox' ? 'checked' : 'value';
    if (!(key in options) || toldBind.has(name)) return;
    toldBind.add(name);
    console.warn(`ricdom: "${key}" given to ${name} is not used. ${name} reads it from the state.`);
  };
})();

// イベントの関数を作る: 値を state に入れ、そのあとで、渡された同じ名前の関数を呼ぶ。
// 渡された関数が呼ばれた時点で、s[key] は新しい値になっている。再描画は予約されるだけなので、
// 渡された関数の中で state を変えても、描くのはそのあとの 1 回にまとまる。
const onEvent =
  <S extends object, K extends keyof S>(s: S, key: K, read: (target: HTMLInputElement) => unknown, own?: ((ev: Event) => void) | null) =>
  (ev: Event): void => {
    s[key] = read(ev.target as HTMLInputElement) as S[K];
    own?.(ev);
  };
const readValue = (t: HTMLInputElement): string => t.value;

// 数の欄 (2.0.0-alpha.57): alpha.56 までは、どの type でも文字列を入れていて、数の state が 1 文字打つと文字列に変わった
// (`s.age + 1` が '121')。いまは type: 'number' と 'range' が数を入れる。数として読めない間は、前の数を残さず NaN にする
// (欄は空なのに、計算と保存が古い数のまま進むのを避ける)。調整パネルの数の行は「前の値のまま」で、ここと違う。
// 打っている欄の文字は、コアの編集中ガード (src/dom.ts) が守る。+ 0 は「-0」を 0 にする (調整パネルの数の行と同じ)。
/**
 * uiInput を state と双方向バインドする。
 *   bindInput(s, 'name', { placeholder: '名前を入力…' })
 *   bindInput(s, 'age',  { type: 'number' })              // s.age は数。欄が空か書きかけ (「-」など) の間は NaN
 *   bindInput(s, 'q',    { oninput: () => search(s.q) })  // 渡した oninput は、state に入れたあとで呼ぶ
 */
export const bindInput = ((s: Record<PropertyKey, unknown>, key: PropertyKey, options: UiInputProps = {}): RicNode => {
  checkBind('bindInput', options);
  const isNumber = options.type === 'number' || options.type === 'range';
  return uiInput({
    ...options,
    value: isNumber ? numberText(s[key]) : ((s[key] as string) ?? ''),
    oninput: onEvent(s, key, isNumber ? (t) => toNumber(t.value) + 0 : readValue, options.oninput),
  });
}) as {
  // state の項目の型と type の組み合わせが違うと、型エラーになる
  <S extends object, K extends KeyOfType<S, number | null>>(s: S, key: K, options: BindInputOptions<{ type: NumberType }>): RicNode;
  <S extends object, K extends KeyOfType<S, string>>(s: S, key: K, options?: BindInputOptions<{ type?: TextType }>): RicNode;
};

// IME 注意は v1 継承。
/**
 * uiTextarea を state と双方向バインドする。
 *   bindTextarea(s, 'memo', { autoResize: { minRows: 2, maxRows: 8 } })
 *
 * ⚠️ IME 注意: controlled な textarea では IME 確定前に value が上書きされる場合が
 *   ある。日本語入力中心の場面では onchange 方式を検討すること。
 */
export const bindTextarea = <S extends object, K extends KeyOfType<S, string>>(
  s: S,
  key: K,
  options: Omit<UiTextareaProps, 'value'> = {},
): RicNode => {
  checkBind('bindTextarea', options);
  return uiTextarea({
    ...options,
    value: (s[key] as unknown as string) ?? '',
    oninput: onEvent(s, key, readValue, options.oninput),
  });
};

type BindCheckboxOptions = Omit<UiCheckboxProps, 'checked'>;

/**
 * uiCheckbox を state と双方向バインドする。
 *   bindCheckbox(s, 'agree', '利用規約に同意する')
 *   bindCheckbox(s, 'agree', { class: 'x' }, '利用規約に同意する')
 */
export const bindCheckbox = (<S extends object, K extends KeyOfType<S, boolean>>(s: S, key: K, ...args: RicNode[]): RicNode =>
  component<BindCheckboxOptions>((options, children) => {
    checkBind('bindCheckbox', options);
    return uiCheckbox({ ...options, checked: !!s[key], onchange: onEvent(s, key, (t) => t.checked, options.onchange) }, children);
  })(...args)) as {
  // s と key の後ろは uiCheckbox と同じ (props?, ...children)
  <S extends object, K extends KeyOfType<S, boolean>>(s: S, key: K, ...children: RicNode[]): RicNode;
  <S extends object, K extends KeyOfType<S, boolean>>(s: S, key: K, options: BindCheckboxOptions | undefined, ...children: RicNode[]): RicNode;
};

/**
 * uiSelect を state と双方向バインドする。
 *   bindSelect(s, 'role', { options: ['viewer', 'editor', 'admin'] })
 */
export const bindSelect = <S extends object, K extends KeyOfType<S, string>>(s: S, key: K, options: Omit<UiSelectProps, 'value'> = {}): RicNode => {
  checkBind('bindSelect', options);
  return uiSelect({
    ...options,
    value: (s[key] as unknown as string) ?? '',
    onchange: onEvent(s, key, readValue, options.onchange),
  });
};

/**
 * uiRange を state と双方向バインドする。
 *   bindRange(s, 'volume', { min: 0, max: 100, step: 1 })
 */
export const bindRange = <S extends object, K extends KeyOfType<S, number>>(s: S, key: K, options: Omit<UiRangeProps, 'value'> = {}): RicNode => {
  checkBind('bindRange', options);
  return uiRange({
    ...options,
    value: (s[key] as unknown as number) ?? options.min ?? 0,
    oninput: onEvent(s, key, (t) => parseFloat(t.value) || 0, options.oninput),
  });
};

// name の既定 (2.0.0-alpha.56): 渡されたオブジェクトごとの番号を付ける。alpha.55 までは key だけだったので、
// `s.a.kind` と `s.b.kind`、行ごとの item、2 つのアプリの同じ key が 1 つのグループになり、先の選択が画面から消えた。
// state の Proxy は同じ物にいつも同じ物を返す (reactivity.ts) ので、描き直しても番号は変わらない。オブジェクトを
// 差し替えると番号も変わるが、選択もキーの動きも続く (uiRadiobutton が checked を name より先に入れる)。
const objectIds = /* @__PURE__ */ new WeakMap<object, number>();
let lastObjectId = 0;
const radioName = (s: object, key: PropertyKey): string => {
  if (!objectIds.has(s)) objectIds.set(s, ++lastObjectId);
  return `${String(key)}-${objectIds.get(s)}`;
};

// v1 bind_radiobutton.js 継承、alpha.14 で追加移植 (経緯はファイル先頭のコメント参照)。
/**
 * uiRadiobutton を state と双方向バインドする。
 *   bindRadiobutton(s, 'role', { options: ['viewer', 'editor', 'admin'] })
 *
 * name は省略すると、オブジェクトと key ごとに別の名前になる (`role-1`)。フォームとして送る名前が要るときと、
 * 同じオブジェクトの同じ key を 2 か所に描くときは、options.name を渡す (ブラウザは同じ name の radio を 1 グループとして扱う)。
 */
export const bindRadiobutton = <S extends object, K extends KeyOfType<S, string>>(
  s: S,
  key: K,
  options: Omit<UiRadiobuttonProps, 'value' | 'name'> & { name?: string } = {},
): RicNode => {
  checkBind('bindRadiobutton', options);
  return uiRadiobutton({
    name: radioName(s, key),
    ...options,
    value: (s[key] as unknown as string) ?? '',
    onchange: onEvent(s, key, readValue, options.onchange),
  });
};

// v1 bind_color.js 継承、alpha.14 で追加移植 (経緯はファイル先頭のコメント参照)。
// alpha モードの自動判定も v1 継承。
/**
 * uiColor を state と双方向バインドする。
 *   bindColor(s, 'bgColor')    // state 値が hex なら hex picker
 *   bindColor(s, 'overlay')    // state 値が rgba(...) なら自動で alpha つき picker
 * alpha モードは state 値が rgba(...) 形式か否かで uiColor が自動判定するため、
 * 呼び出し側で明示するオプションはない。
 */
export const bindColor = <S extends object, K extends KeyOfType<S, string>>(s: S, key: K, options: Omit<UiColorProps, 'value'> = {}): RicNode => {
  checkBind('bindColor', options);
  return uiColor({
    ...options,
    value: (s[key] as unknown as string) ?? '#000000',
    oninput: onEvent(s, key, readValue, options.oninput),
  });
};
