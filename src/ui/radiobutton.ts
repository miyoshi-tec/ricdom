// ricdom/ui — uiRadiobutton (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/control/ui_radiobutton.js) の camelCase 移植。ui_select と同じ options
// インターフェースを持つラジオボタングループ。
//
// options: string[] または { value, label }[] を受け付ける。label は文字列・数値のほか
// RicNode (uiIcon 等) やその配列も渡せる (例: label: [uiIcon(...), ' List'])。
//
// 付け先 (2.0.0-alpha.57。規則は checkbox.ts のファイル先頭):
//   - グループ: 操作する要素が複数あるので、on… はそのすべて (それぞれの <input>) に付ける (color.ts の rgba と同じ)。
//     on… のほかの属性・class・style は外の箱に付く。箱は role="radiogroup" なので、aria-label と aria-labelledby は
//     グループの名前になる。
//   - 選択肢 1 つずつ: uiCheckbox とまったく同じ (属性と on… は <input>、class・style・key・title は <label>)。
//   - 同じ on… が両方にあれば、グループ → 選択肢の順に両方呼ぶ。片方を黙って捨てないため。この順なら、選択肢の関数が
//     呼ばれた時点で、bindRadiobutton の state は新しい値になっている (bind… に渡した on… と同じ)。
// alpha.56 までは <div> と <label> に付いていて、onfocus と onblur は届かず、onclick は文字を押すと 2 回呼ばれた。
//
// checked: v1 は `checked ? 1 : 0` の numeric 変換で el.checked = val のプロパティパスを
// 強制していたが、v2 のコアは checked を常にプロパティ代入するため (src/dom.ts の
// DOM_PROPERTY_KEYS)、boolean をそのまま渡せば型で吸収される (uiCheckbox と同じ理由、B15 解消)。
//
// ⚠️ name: ブラウザは同じ name の radio input を 1 グループとして扱い、1 つしか選ばせない。独立したグループが同じ
//   name だと、先に描いたグループの選択が画面から消える (state はそのまま)。name は必ず別々にすること。
//   bindRadiobutton と tweakPanel は、重ならない name を自分で付ける。それでも重なったときは、開発用で知らせる
//   (下の checkSameName。2.0.0-alpha.56)。

import { isDevMode } from '../devMode.js';
import type { AttrsOf, RicNode } from '../types.js';
import { mergeClass } from './internal/pureHelpers.js';
import { div, input, label as labelTag, span } from './internal/tags.js';
import { checkOptions } from './select.js';

/** 選択肢の `<input>` の属性とイベント + 次の props (class・style・key・title だけは、その `<label>` に付く) */
export interface UiRadiobuttonOption extends Omit<AttrsOf<'input'>, 'type' | 'name' | 'checked'> {
  value: string;
  label?: RicNode | RicNode[];
  disabled?: boolean;
}

/** 外側の `<div role="radiogroup">` の属性 + 次の props (イベントは、それぞれの `<input>` に付く) */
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
export const uiRadiobutton = ({ name, value = '', options = [], disabled = false, class: extraClass, ...rest }: UiRadiobuttonProps): RicNode => {
  const strVal = String(value);
  checkOptions('uiRadiobutton', options);
  checkSameName(name, options);
  const attrs: Record<string, unknown> = {};
  const events: Record<string, any> = {};
  for (const [k, v] of Object.entries(rest)) (k.startsWith('on') ? events : attrs)[k] = v;

  const radioNodes = options.map((opt) => {
    const { value: v, label: l, disabled: optDisabled, class: optClass, style, key, title, ...optRest } = normalizeOption(opt);
    const strV = String(v);
    const off = disabled || optDisabled;
    const own: Record<string, any> = { ...optRest };
    for (const k in events) {
      const group = events[k];
      const mine = own[k];
      own[k] = group && mine ? (ev: Event) => { group(ev); mine(ev); } : (mine ?? group);
    }
    return labelTag(
      { key, style, title, class: mergeClass(off ? 'ric-radio ric-radio--disabled' : 'ric-radio', optClass) },
      input({
        ...own,
        type: 'radio',
        value: strV,
        // checked は name より前に置く (属性はこの順に入る)。name が変わる描画で、まだ選ばれている古い方が先に新しい
        // グループへ入ると、もう選んである新しい方の選択を、ブラウザが外してしまう。
        checked: strV === strVal,
        name,
        ...(off ? { disabled: true } : {}),
      }),
      span({ class: 'ric-radio__label' }, labelChildren(l)),
    );
  });

  return div(
    { role: 'radiogroup', ...attrs, class: mergeClass('ric-radiogroup', extraClass) },
    radioNodes,
  );
};
