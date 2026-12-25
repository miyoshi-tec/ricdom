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

import { bakedDevMode, isDevMode } from '../devMode.js';
import type { RicNode } from '../types.js';
import { component } from '../tags.js';
import { numberText, toNumber } from './internal/pureHelpers.js';
import { uiCheckbox, type UiCheckboxProps } from './checkbox.js';
import { uiColor, type UiColorProps } from './color.js';
import { uiInput, type UiInputProps } from './input.js';
import { uiRadiobutton, type UiRadiobuttonOption, type UiRadiobuttonProps } from './radiobutton.js';
import { uiRange, type UiRangeProps } from './range.js';
import { checkValueType, chosen, type OptionValue, uiSelect, type UiSelectOption, type UiSelectProps } from './select.js';
import { uiTextarea, type UiTextareaProps } from './textarea.js';

/**
 * S のプロパティのうち値型が T であるキーだけを許可する (bind* の key 引数の型安全用)。
 * `Exclude<S[K], undefined>` で剥がしてから判定することで、`{ name?: string }` のような
 * 省略可能プロパティ (state の初期値未設定を表す実用上ありふれた形) も対象に含める。
 */
type KeyOfType<S, T> = { [K in keyof S]-?: Exclude<S[K], undefined> extends T ? K : never }[keyof S];

/** 選択肢の値の型: state の項目が数なら数、文字列なら文字列 (`'a' | 'b'` の項目にも、文字列の配列を渡せるように広げる) */
type ValueFor<T> = T extends number ? number : T extends boolean ? boolean : T extends string ? string : never;

/** bindInput で、値が数になる type */
type NumberType = 'number' | 'range';
/** bindInput で、値が文字列になる type (checkbox・radio・file は値の持ち方が違うので、bindInput では使わない) */
type TextType = 'text' | 'search' | 'email' | 'tel' | 'url' | 'password' | 'date' | 'time' | 'datetime-local' | 'month' | 'week' | 'color';
type BindInputOptions<T> = Omit<UiInputProps, 'value' | 'type'> & T;

// 開発用の検査 (型では書けないが、JavaScript では書けて、無言で効かない物)。どちらも、同じことは 1 回だけ。
//   - 値は bind が state から読むので、渡しても使わない (bindCheckbox の value は、フォームで送る値なので使う)。
//   - キーの打ち間違い: 欄は空のまま、打った文字は別のキーに入る。無いキーに書き始めるのは正しい使い方 (空のオブジェクトから
//     作る入力欄) なので、よく似た名前があるときだけ知らせる。
const checkBind: (name: string, s: object, key: PropertyKey, options: object) => void = /* @__PURE__ */ (() => {
  if (typeof __RICDOM_DEV__ === 'boolean' && !__RICDOM_DEV__) return () => {};
  const told = new Set<string>();
  const tell = (id: string, text: string): void => {
    if (told.has(id)) return;
    told.add(id);
    console.warn(`ricdom: ${text}`);
  };
  // 大文字・小文字と区切りだけの違いか、途中の 1 文字の抜け・余り、となりとの入れ替わり。1 文字が別の文字になっている物
  // (xMin と yMin、name と game)、端の 1 文字 (item と items)、数字 (color1 と color2) は、別の名前として使われるので、似ているとみなさない
  const isNear = (x: string, y: string): boolean => {
    const [a, b] = [x, y].map((k) => k.toLowerCase().replace(/[_-]/g, '')) as [string, string];
    if (a === b) return true;
    let from = 0;
    while (from < a.length && a[from] === b[from]) from++;
    let end = 0;
    while (end < Math.min(a.length, b.length) - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    const [p, q] = [a.slice(from, a.length - end), b.slice(from, b.length - end)];
    return Math.min(a.length, b.length) > 3 && !/\d/.test(p + q) && ((from > 0 && end > 0 && p.length + q.length === 1) || (p.length === 2 && p === [...q].reverse().join('')));
  };
  return (name, s, key, options) => {
    if (!isDevMode()) return;
    const given = name === 'bindCheckbox' ? 'checked' : 'value';
    if (given in options) tell(name, `"${given}" given to ${name} is not used. ${name} reads it from the state.`);
    const near = key in s ? undefined : Object.keys(s).find((k) => isNear(k, String(key)));
    if (near) tell(`${name} ${String(key)}`, `${name}(s, '${String(key)}'): the object has no "${String(key)}". Did you mean "${near}"?`);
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
  (bakedDevMode ?? isDevMode()) && checkBind('bindInput', s, key, options);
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
  (bakedDevMode ?? isDevMode()) && checkBind('bindTextarea', s, key, options);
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
    (bakedDevMode ?? isDevMode()) && checkBind('bindCheckbox', s, key, options);
    return uiCheckbox({ ...options, checked: !!s[key], onchange: onEvent(s, key, (t) => t.checked, options.onchange) }, children);
  })(...args)) as {
  // s と key の後ろは uiCheckbox と同じ (props?, ...children)
  <S extends object, K extends KeyOfType<S, boolean>>(s: S, key: K, ...children: RicNode[]): RicNode;
  <S extends object, K extends KeyOfType<S, boolean>>(s: S, key: K, options: BindCheckboxOptions | undefined, ...children: RicNode[]): RicNode;
};

/**
 * uiSelect を state と双方向バインドする。選ぶと、選択肢に書いた値がそのまま state に入る。
 *   bindSelect(s, 'role', { options: ['viewer', 'editor', 'admin'] })
 *   bindSelect(s, 'size', { options: [8, 10, 12] })   // s.size は数のまま
 */
export const bindSelect = <S extends object, K extends KeyOfType<S, OptionValue | null>>(
  s: S,
  key: K,
  options: Omit<UiSelectProps, 'value' | 'options'> & { options?: readonly (ValueFor<S[K]> | UiSelectOption<ValueFor<S[K]>>)[] } = {},
): RicNode => {
  (bakedDevMode ?? isDevMode()) && checkBind('bindSelect', s, key, options);
  (bakedDevMode ?? isDevMode()) && checkValueType(`bindSelect(s, '${String(key)}')`, s[key], options.options);
  return uiSelect({
    ...options,
    value: (s[key] as OptionValue | null) ?? '',
    onchange: onEvent(s, key, (t) => chosen(options.options, t.value), options.onchange),
  });
};

/**
 * uiRange を state と双方向バインドする。
 *   bindRange(s, 'volume', { min: 0, max: 100, step: 1 })
 */
export const bindRange = <S extends object, K extends KeyOfType<S, number>>(s: S, key: K, options: Omit<UiRangeProps, 'value'> = {}): RicNode => {
  (bakedDevMode ?? isDevMode()) && checkBind('bindRange', s, key, options);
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
 * uiRadiobutton を state と双方向バインドする。選ぶと、選択肢に書いた値がそのまま state に入る。
 *   bindRadiobutton(s, 'role', { options: ['viewer', 'editor', 'admin'] })
 *
 * name は省略すると、オブジェクトと key ごとに別の名前になる (`role-1`)。フォームとして送る名前が要るときと、
 * 同じオブジェクトの同じ key を 2 か所に描くときは、options.name を渡す (ブラウザは同じ name の radio を 1 グループとして扱う)。
 */
export const bindRadiobutton = <S extends object, K extends KeyOfType<S, OptionValue | null>>(
  s: S,
  key: K,
  options: Omit<UiRadiobuttonProps, 'value' | 'name' | 'options'> & { name?: string; options?: readonly (ValueFor<S[K]> | UiRadiobuttonOption<ValueFor<S[K]>>)[] } = {},
): RicNode => {
  (bakedDevMode ?? isDevMode()) && checkBind('bindRadiobutton', s, key, options);
  (bakedDevMode ?? isDevMode()) && checkValueType(`bindRadiobutton(s, '${String(key)}')`, s[key], options.options as UiSelectProps<OptionValue>['options']);
  return uiRadiobutton({
    name: radioName(s, key),
    ...options,
    value: (s[key] as OptionValue | null) ?? '',
    onchange: onEvent(s, key, (t) => chosen(options.options as UiSelectProps<OptionValue>['options'], t.value), options.onchange),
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
  (bakedDevMode ?? isDevMode()) && checkBind('bindColor', s, key, options);
  return uiColor({
    ...options,
    value: (s[key] as unknown as string) ?? '#000000',
    oninput: onEvent(s, key, readValue, options.oninput),
  });
};
