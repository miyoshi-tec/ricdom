// ricdom/ui — uiRadiobutton (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/ui_radiobutton.js) の camelCase 移植。ui_select と同じ options
// インターフェースを持つラジオボタングループ。
//
// options: string[] または { value, label }[] を受け付ける。label は文字列・数値のほか
// RicNode (uiIcon 等) やその配列も渡せる (例: label: [uiIcon(...), ' List'])。
// 各選択肢の追加キー (title/data-*/id/class 等) は per-option 属性転送として、その
// 選択肢の <label> に転送される (v1 v0.3.32〜、rest スプレッド契約の per-option 版)。
//
// checked: v1 は `checked ? 1 : 0` の numeric 変換で el.checked = val のプロパティパスを
// 強制していたが、v2 のコアは checked を常にプロパティ代入するため (src/dom.ts の
// DOM_PROPERTY_KEYS)、boolean をそのまま渡せば型で吸収される (uiCheckbox と同じ理由、B15 解消)。
//
// ⚠️ name: ブラウザは同じ name の radio input を 1 グループとして扱い、1 つしか選ばせない。独立したグループが同じ
//   name だと、先に描いたグループの選択が画面から消える (state はそのまま)。name は必ず別々にすること。
//   bindRadiobutton と tweakPanel は、重ならない name を自分で付ける。それでも重なったときは、開発用で知らせる
//   (下の checkSameName。2.0.0-alpha.56)。

import type { AttrsOf, RicNode } from '../types.js';
import { isDevMode, UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { div, input, label as labelTag, span } from './internal/tags.js';
import { checkOptions } from './select.js';

/** 選択肢の `<label>` の属性とイベント + 次の props */
export interface UiRadiobuttonOption extends AttrsOf<'label'> {
  value: string;
  label?: RicNode | RicNode[];
}

/** 外側の `<div>` の属性とイベント + 次の props (これらと onchange は内部の input に付く) */
export interface UiRadiobuttonProps extends AttrsOf<'div'> {
  name: string;
  value?: string;
  options?: readonly (string | UiRadiobuttonOption)[];
  disabled?: boolean;
}

// options を { value, label, ...rest } 形式に正規化する
// label を省略した { value } は value を表示する (uiSelect と同じ。2.0.0-alpha.30 までは
// labelChildren の String(undefined) で「undefined」と表示されていた)。
const normalizeOption = (opt: string | UiRadiobuttonOption): UiRadiobuttonOption => (typeof opt === 'string' ? { value: opt, label: opt } : { ...opt, label: opt.label ?? opt.value });

// label を children 配列に変換する。
//   配列        → そのまま children (例: [uiIcon(...), ' List'])
//   RicNode     → 単一要素 children (uiIcon 等のオブジェクト)
//   文字列/数値 → String 化
const labelChildren = (l: RicNode | RicNode[] | undefined): RicNode[] => {
  if (Array.isArray(l)) return l;
  if (l != null && typeof l === 'object') return [l];
  return [String(l)];
};

// 開発用: 同じ name で同じ値の radio が、同じフォーム (またはどのフォームでもない所) に 2 つあれば、グループが重なって
// いる。描く前には分からないので、描き終わってから (microtask) 文書を見る。値も見るのは、1 つのグループの選択肢を
// 2 か所に分けて置く使い方 (値は重ならない) を咎めないため。name ごとに 1 回。
const toldNames = /* @__PURE__ */ new Set<string>();
const checkSameName: (name: string, options: NonNullable<UiRadiobuttonProps['options']>) => void = /* @__PURE__ */ (() => {
  if (typeof __RICDOM_DEV__ === 'boolean' && !__RICDOM_DEV__) return () => {};
  return (name, options) => {
    if (!isDevMode() || typeof document === 'undefined' || !options.length || toldNames.has(name)) return;
    const value = String(normalizeOption(options[0]!).value);
    queueMicrotask(() => {
      const same = [...document.getElementsByName(name)].filter((el): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'radio' && el.value === value);
      if (toldNames.has(name) || new Set(same.map((el) => el.form)).size === same.length) return;
      toldNames.add(name);
      console.warn(
        `ricdom: two radio groups have the same name "${name}". The browser treats them as one group, so only one of them shows its selection. ` +
          `Give each its own name: uiRadiobutton({ name: 'left', … }), bindRadiobutton(s, 'kind', { name: 'left', … }).`,
      );
    });
  };
})();

/**
 * ラジオボタングループ。状態を持たない純粋関数。
 *   uiRadiobutton({ name: 'role', value: s.role, options: ['viewer', 'editor'], onchange: (ev) => { s.role = ev.target.value; } })
 */
export const uiRadiobutton = ({ name, value = '', options = [], disabled = false, class: extraClass, onchange, ...rest }: UiRadiobuttonProps): RicNode => {
  const strVal = String(value);
  checkOptions('uiRadiobutton', options);
  checkSameName(name, options);

  const radioNodes = options.map((opt) => {
    const { value: v, label: l, ...optRest } = normalizeOption(opt);
    const strV = String(v);
    const clsBase = disabled ? 'ric-radio ric-radio--disabled' : 'ric-radio';
    return labelTag(
      { ...optRest, class: mergeClass(clsBase, optRest.class) },
      input({
        type: 'radio',
        value: strV,
        // checked は name より前に置く (属性はこの順に入る)。name が変わる描画で、まだ選ばれている古い方が先に新しい
        // グループへ入ると、もう選んである新しい方の選択を、ブラウザが外してしまう。
        checked: strV === strVal,
        name,
        ...(onchange ? { onchange } : {}),
        ...(disabled ? { disabled: true } : {}),
      }),
      span({ class: 'ric-radio__label' }, labelChildren(l)),
    );
  });

  return div(
    { ...rest, class: mergeClass('ric-radiogroup', extraClass), 'data-ricdom-role': UI_ROLE.radiogroup },
    radioNodes,
  );
};
