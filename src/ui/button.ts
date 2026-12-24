// ricdom/ui — uiButton (設計書 E: 検証用の純粋関数部品)
//
// v1 (ric_ui/control/ui_button.js) の camelCase 移植。状態を持たないので、登録は
// 不要 — props → RicNode の純粋関数 (設計書 §3.4)。
//
// rest スプレッド契約 (v1 A15 継承): onclick / id / data-* / aria-* / style 等の任意属性を
// 透過する。rest を先頭に展開してから計算済み tag/class/children で上書きするため、
// rest から tag や class を渡しても基底クラスは保たれる
// (rest を最後に置くと class: 'ric-button foo' が rest.class='foo' で上書きされてしまう)。

import { bakedDevMode, isDevMode } from '../devMode.js';
import { component } from '../tags.js';
import type { AttrsOf } from '../types.js';
import { checkProps, type Choices } from './internal/checkProps.js';
import { mergeClass } from './internal/pureHelpers.js';
import { button } from './internal/tags.js';

// 'link' は v1 (ric_ui/control/ui_button.js) の正式 variant の復活 (App-B からの報告、
// 2.0.0-alpha.8)。背景・枠・上下の余白を外したテキスト風ボタン (breadcrumb / inline link 用途)。
// 設計書 §20「v1 で正式 prop だったものは復活が原則」に基づき、他 variant と同じ `.ric-button--${variant}`
// 命名規則にそのまま乗る (JS 側は class 文字列を付与するだけで済み、cssTemplates.ts 側で見た目を定義する)。
export type UiButtonVariant = 'default' | 'primary' | 'ghost' | 'link';

/** `<button>` の属性とイベント + 次の props */
export interface UiButtonProps extends AttrsOf<'button'> {
  variant?: UiButtonVariant;
}

// size ('sm' | 'md' | 'lg') は 2.0.0-alpha.55 で無くした (CSS の B 案、オーナー決定。互換の処理は持たない)。ボタンの大きさは
// 文字に付いてくるので、小さくするなら style の fontSize を書く。行ごと詰めるなら、行の style に fontSize と --ric-space を書く
// (ボタン・入力欄・select がそろって小さくなる)。渡されても黙って無視しないよう、開発用のビルドで 1 回だけ知らせる
// (ボタンは描くたびに呼ばれるので、毎回知らせると流れてしまう)。`size` は rest に残り、コアが属性として書く
// (取り除くコードを製品用のビルドに入れないため。<button size="sm"> はブラウザに無視される)。
// `bakedDevMode ?? isDevMode()` を式の左に置くと、製品用のビルドでは false に置き換わり、知らせのコードごと消える。
let toldSize = false;

/**
 * ボタン。状態を持たない純粋関数。
 *   uiButton({ variant: 'primary', onclick: () => save() }, '保存')
 */
export const uiButton = /* @__PURE__ */ component<UiButtonProps>(({ variant = 'default', disabled = false, class: extraClass, ...rest }, children) => {
  if ((bakedDevMode ?? isDevMode()) && !toldSize && 'size' in rest) {
    toldSize = true;
    console.warn(
      `ricdom: uiButton has no prop "size" (removed in 2.0.0-alpha.55). A button follows its font size: write style: { fontSize: '.85em' } on the button, or style: { fontSize: '.85em', '--ric-space': '.25em' } on a row to make all its controls smaller.`,
    );
  }
  if (bakedDevMode ?? isDevMode()) {
    checkProps('uiButton', { variant }, { variant: { default: true, primary: true, ghost: true, link: true } satisfies Choices<UiButtonVariant> });
  }
  return button(
    {
      ...rest,
      class: mergeClass(variant === 'default' ? 'ric-button' : `ric-button ric-button--${variant}`, extraClass),
      ...(disabled ? { disabled } : {}), // 値をそのまま渡す (関数など、true でない値はコアが知らせる)
    },
    children,
  );
});
