// ricdom/ui — uiIcon (設計書 §3.4 純粋関数部品。descriptor 同梱データを含む)
//
// v1 (ric_ui/control/ui_icon.js) の camelCase 移植。SVG アイコンを descriptor から生成する。
//
// 設計の核: アイコンは「データ (JSON descriptor)」であり、RicDOM の木にそのまま挿せる。
// 素材はアイコンピッカー/CLI から「使う分だけ」コピーする想定で、ricdom/ui 本体には
// アイコンデータを一切含めない (バンドルを太らせない、v1 踏襲)。
//
// ⚠️ AI エージェントへ: descriptor の path (`p`) を記憶から手書きしないこと。sub-path 欠落等で
//   「それっぽく見えるが壊れている」アイコンが静かに出荷される (v1 での実例あり)。アイコンが
//   欲しいときは:
//     1. `import { check, chevronDown, ... } from 'ricdom/icons'` (同梱 36 個、tree-shakable)
//     2. 同梱に無ければ `npx ricdom-icon <name>` (Lucide から取得・path 化して stdout に出す。
//        `--json` / `--search TERM` / `--names` も使える)
//   のいずれかで取得すること。手書きが避けられない状況では、まずユーザー (人間) に
//   確認して許可を得てから行うこと。
//
// descriptor:
//   { v?, s?, p }
//     v = viewBox (既定 '0 0 24 24')
//     s = stroke-width。stroke がデフォルト:
//         省略 → stroke 2 / 数値 → その太さ / null → fill モード (塗りつぶし)。
//     p = path の d 文字列、または複数 path の文字列配列
//
// opts:
//   size        数値 (px に変換) or CSS 文字列。省略すると幅 1em・高さ 1 行 (CSS の .ric-icon。文字のボタンと同じ高さになる)。
//               渡すと、幅をその値に、高さの下限をその値にする (1 行より大きければ、その分だけ高くなる)。
//   label       指定あり → role="img" + aria-label (意味を持つアイコン)。
//               省略     → aria-hidden="true" (装飾。隣にテキストがある場合の二重読み上げ防止)。
//   spin        true で回転 (class ric-icon--spin + @keyframes ric-spin)。spinner 用。
//   strokeWidth descriptor.s を上書きする stroke 幅。指定すると stroke モードを強制。
//
// 色は currentColor 固定 = CSS の color プロパティでテーマに追従する。

import { styleToObject } from '../normalize.js';
import type { AttrsOf, RicNode } from '../types.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
// descriptor の型は `ricdom/icons` の `IconDescriptor` を type-only import してそのまま使う
// (旧 `UiIconDescriptor` は構造的に同一の重複定義だったため一本化、docs/API_AUDIT.ja.md 参照)。
// ricdom/ui はコアと同様に icons へも実行時依存を持たない — import type なので esbuild の
// dead-code elimination で完全に消える。
import type { IconDescriptor } from '../icons/types.js';
import { path, svg } from './internal/tags.js';

export type { IconDescriptor };

/** `<svg>` の属性とイベント + 次の props */
export interface UiIconOptions extends AttrsOf<'svg'> {
  size?: number | string;
  label?: string;
  spin?: boolean;
  strokeWidth?: number | null;
}

/**
 * SVG アイコンを descriptor (`{ v?, s?, p }`) から生成する。状態を持たない純粋関数。
 *   uiIcon(check, { size: 20, label: '完了' })
 */
export const uiIcon = (descriptor: IconDescriptor = {}, opts: UiIconOptions = {}): RicNode => {
  const { size, label, spin = false, strokeWidth, class: cls, style: optStyle, ...rest } = opts;
  const { v = '0 0 24 24', s, p } = descriptor;
  const paths = Array.isArray(p) ? p : p != null ? [p] : [];

  // stroke がデフォルト (大多数のアイコンは線画)。fill モードは s:null を明示したときだけ。
  //   strokeWidth (opts) → stroke 幅を上書き (s より優先、stroke を強制)
  //   s === null         → 明示 fill
  //   s == null          → 省略 → 既定 stroke 2
  //   それ以外           → 明示 stroke 幅
  const sw = strokeWidth != null ? strokeWidth : s === null ? null : s == null ? 2 : s;
  const isStroke = sw != null;

  const sizeVal = typeof size === 'number' ? `${size}px` : (size ?? '1em');

  return svg(
    {
      ...rest,
      viewBox: v,
      fill: isStroke ? 'none' : 'currentColor',
      ...(isStroke
        ? {
            stroke: 'currentColor',
            'stroke-width': sw,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          }
        : {}),
      class: mergeClass(spin ? 'ric-icon ric-icon--spin' : 'ric-icon', cls),
      'data-ricdom-role': UI_ROLE.icon,
      // 幅と flex で潰れないことは inline style でも持たせる。ricdom-ui.css が読み込まれていない環境でも、幅 1em
      // (高さは viewBox の縦横比から 1em) になり、SVG の既定の 300×150 に広がらない (v1 踏襲)。
      // 高さは inline に書かない (2.0.0-alpha.55、CSS の B 案): CSS の .ric-icon が高さを 1 行 (1lh) にし、アイコンだけのボタンが
      // 文字のボタンと同じ高さになる。alpha.54 までの height と verticalAlign: -0.125em は、この CSS と食い違うので無くした。
      style: { flexShrink: 0, ...styleToObject(optStyle), width: sizeVal, ...(size != null ? { minHeight: sizeVal } : {}) },
      ...(label != null ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }),
    },
    paths.map((d) => path({ d })),
  );
};
