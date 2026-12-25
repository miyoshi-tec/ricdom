// ricdom/ui — uiSelect (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/ui_select.js) の camelCase 移植。CSS `appearance: base-select` により
// ドロップダウンの見た目をテーマ色で統一する (Chrome 135+)。ネイティブ <select> なので
// キーボード操作・アクセシビリティ・モバイル対応はブラウザが提供する。
//
// options: 値、または { value, label, …<option> の属性 } の配列。値は文字列・数・真偽の値で、選ぶと、書いた値がそのまま
// state に入る (下の chosen。規則は bindSelect・bindRadiobutton・調整パネルの行で同じ)。placeholder: 先頭に「未選択」
// オプション (選択不可) を追加する。
//
// v1 は selected を `selected: 1/0` の numeric 変換で個別 option に付与していた
// (select.value を初回ビルド時に設定しても option がまだ存在しないため)。v2 のコアは
// `<select>` の value を「option が生えた後に再適用する」構築順対策を既に持っている
// (src/dom.ts、`tag === 'select' && 'value' in attrs` の特別扱い) ため、部品側は素直に
// value を渡すだけでよい (設計書「options、value/option 構築順はコアが解決済み」)。

import { isDevMode } from '../devMode.js';
import type { AttrsOf, RicNode } from '../types.js';
import { mergeClass } from './internal/pureHelpers.js';
import { button, option, select } from './internal/tags.js';

/** 選択肢の値 */
export type OptionValue = string | number | boolean;

/** 選択肢の `<option>` の属性とイベント + 次の props (選ばれている値は、`uiSelect` の `value` で渡す) */
export interface UiSelectOption<V extends OptionValue = string> extends Omit<AttrsOf<'option'>, 'value' | 'label' | 'selected'> {
  value: V;
  label?: string | number;
}

/** `<select>` の属性とイベント + 次の props */
export interface UiSelectProps<V extends OptionValue = string> extends Omit<AttrsOf<'select'>, 'value'> {
  value?: V | null;
  options?: readonly (V | UiSelectOption<V>)[];
  placeholder?: string;
}

/** 選択肢 1 つを { value, label, … } にする。label を省略したら value を表示する (HTML の `<option value="x">` と同じ) */
export const toOption = <O extends { value: OptionValue; label?: unknown }>(opt: OptionValue | O): O =>
  typeof opt === 'object' ? { ...opt, label: opt.label ?? opt.value } : ({ value: opt, label: opt } as unknown as O);

/** 選んだ選択肢の、書いたままの値。DOM の value は必ず文字列なので、選択肢から探す。無ければ (アプリが足した `<option>` など) DOM の値 */
export const chosen = (options: UiSelectProps<OptionValue>['options'] = [], text: string): unknown => [...options.map((opt) => toOption(opt).value), text].find((v) => String(v) === text);

// 開発用の検査 2 つ。どちらも、本番用では空の関数になる (bind.ts の checkBind と同じ形。呼ぶ側に `bakedDevMode ?? isDevMode()`
// を置くだけだと、呼び出しは消えるが、この関数と文が本番用に残る。実測)。
//
// state の値と選択肢の値の種類が違う (数の 8 と文字列の '8')。最初の表示は合うので、選んだあとで state の種類が変わるまで
// 気づかない。描いた時点で知らせる。where (どこの選択肢か) ごとに 1 回。
export const checkValueType: (where: string, value: unknown, options: UiSelectProps<OptionValue>['options']) => void = /* @__PURE__ */ (() => {
  if (typeof __RICDOM_DEV__ === 'boolean' && !__RICDOM_DEV__) return () => {};
  const told = new Set<string>();
  const show = (v: unknown): string => `the ${typeof v} ${JSON.stringify(v)}`;
  return (where, value, options = []) => {
    if (!isDevMode() || value == null || told.has(where)) return;
    const other = options.map((opt) => toOption(opt).value).filter((v) => String(v) === String(value));
    if (!other.length || other.some((v) => typeof v === typeof value)) return;
    told.add(where);
    console.warn(
      `ricdom: ${where}: the state holds ${show(value)}, but the option is ${show(other[0])}. A choice puts the value of the option into the state as it is. ` +
        `Write the options as ${typeof value}s: [${JSON.stringify(value)}, …] or { value: ${JSON.stringify(value)}, label: … }.`,
    );
  };
})();

// 選択肢の label (value) に関数を渡すと、関数のソースが文字として画面に出る。関数で書けるのは create… の
// 指定そのものだけで、配列の中の 1 つずつではない。部品ごとに 1 回。uiRadiobutton も使う。
export const checkOptions: (name: string, options: readonly unknown[]) => void = /* @__PURE__ */ (() => {
  if (typeof __RICDOM_DEV__ === 'boolean' && !__RICDOM_DEV__) return () => {};
  const told = new Set<string>();
  return (name, options) => {
    if (!isDevMode() || told.has(name)) return;
    const key = (['label', 'value'] as const).find((k) => options.some((opt) => typeof (opt as Record<string, unknown> | null)?.[k] === 'function'));
    if (!key) return;
    told.add(name);
    console.warn(
      `ricdom: "${key}" in the options of ${name} is a function, so the page shows its source code. Give the value itself: { value: 'a', label: t('a') }. ` +
        'To make the texts follow the state in the props of a create… component, make the whole prop a function: keys: (s) => ({ … }).',
    );
  };
})();

/**
 * ネイティブ `<select>`。状態を持たない純粋関数 (双方向バインドは `bindSelect` 参照)。
 *   uiSelect({ value: s.role, options: ['viewer', 'editor', 'admin'] })
 * onchange の `ev.target.value` は、DOM の値なので必ず文字列。
 */
export const uiSelect = ({ value, options = [], placeholder, disabled = false, class: extraClass, onchange, ...rest }: UiSelectProps<OptionValue> = {}): RicNode => {
  checkOptions('uiSelect', options);
  const optionNodes: RicNode[] = [
    ...(placeholder ? [option({ value: '', disabled: true }, placeholder)] : []),
    ...options.map((opt) => {
      const { value: v, label: l, ...attrs } = toOption(opt);
      return option({ ...attrs, value: String(v) }, String(l));
    }),
  ];

  // 選んだ文字の表示先 (2.0.0-alpha.30、App-K の報告)。`appearance: base-select`
  // のセレクトでは、先頭の子の <button> が枠の中身になり、<selectedcontent> には「いま選ばれて
  // いる option の中身」をブラウザが写して入れる。ここに 1 行で省略 (…) する CSS を当てる
  // (cssTemplates.ts の SELECT_CSS)。これが無いと、選んだ文字は折り返して枠の上下にはみ出す。
  //   - island: 中身を書くのはブラウザなので、ricdom の差分の対象から外す
  //   - ブラウザが写し直すのは「選択が変わったとき」「selectedIndex / value が代入されたとき」
  //     「この要素が挿入されたとき」だけで、選ばれている option の文字が後から変わっても
  //     写し直さない (Chromium 140 で実測)。追従させるのはコアの役目 (src/dom.ts の
  //     reapplySelectValue): 毎 render で子を patch した後に select.value を入れ直し、
  //     入れ直さないフォーカス中は「写した中身が古いときだけ」写し直させる
  //     (2.0.0-alpha.35、設計書 §54。alpha.30〜34 はフォーカス中に古い文字が残る既知の制限だった)。
  //   - この要素に「選択肢の文字の並び」の key を付けて作り直させる案は効かない。先頭の子なので
  //     option の文字が patch される前に挿入され、ブラウザは古い文字を写す (実測)。
  //   - 中の <button> は入れ物で、ページの `button { … }` の規則が枠の中の文字に届かないよう
  //     CSS 側で固定している (cssTemplates.ts の SELECT_CSS 直前のコメント、2.0.0-alpha.35)。
  //   - base-select に対応していないブラウザでは、<select> は option 以外の子を描かないので
  //     従来どおりの見た目になる。
  const selectedContent = button({ tag: 'selectedcontent', island: true });

  return select(
    {
      ...rest,
      class: mergeClass('ric-select', extraClass),
      value: (value ?? '') as string, // DOM のプロパティに入れると、文字列になる
      ...(onchange ? { onchange } : {}),
      ...(disabled ? { disabled: true } : {}),
    },
    selectedContent,
    ...optionNodes,
  );
};
