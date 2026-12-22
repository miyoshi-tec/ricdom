// ricdom/ui — createUiCollapseBox (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/create_ui_collapse_box.js) の移植。子要素を「アニメーションしながら
// 現れる/消える」コンテナの汎用 primitive。1 つの部品を `key` で区別して何か所にも描ける
// (一覧の行ごとに使う。v1 v0.3.11〜継承)。
//
// 伸び縮み (2.0.0-alpha.53、設計書 §85): accordion と同じ CSS の grid の行 (列) の 0fr → 1fr。中身の大きさを
// JS で測らず、動きの終わりも待たない。閉じても中身は文書に残り、inert (操作・フォーカス・読み上げの対象外)、
// 閉じる動きのあとは visibility: hidden。時間と緩急はテーマの --ric-duration / --ric-easing
// (alpha.52 までの `duration` / `easing` / `isAnimating()` は廃止。§85)。
// alpha.52 までは、高さを測って inline style に書き、transitionend と 700ms の保険で「開く途中・閉じる途中」を
// 終えていた。閉じると中身を文書から外していた。
// 開いた状態で新しく作られた箱 (増えた行の箱、アプリの最初の描画で開いている箱) は、CSS の @starting-style で
// 0 から開く。渡された key は箱の要素の key にもなる (2.0.0-alpha.54)。一覧で、増えた行の箱が key の無い兄弟の
// 要素を使い回さず、新しい要素として作られる。
//
// a11y: collapseBox 自体には開閉ボタンが無い (v1 から ヘッドレスな primitive) ため、`aria-expanded` は
// 付けられる側 (アプリが用意するボタン) に置く。collapseBox は各 key に対応する安定 `id` (未指定なら
// 自動生成) を要素に付与し、`inst.idFor(key)` で取得できるようにする — アプリは自分のボタンに
// `aria-expanded={open}` + `aria-controls={box.idFor(key)}` を付ければ APG の disclosure パターンを満たせる。
//
// 使い方:
//   置く: createApp('#app', { box: createUiCollapseBox({ open: false }, ...中身) }, …)
//   描く: s.box()   変える: s.box.open = true
//   複数 (1 つの部品を行ごとに使う): 描くときに、その行の key と open と中身を渡す (渡した物は、その場所だけで使う)
//     ul(rows.map((r) => s.box({ key: r.id, open: !r.removed }, row(r))))

import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { div } from './internal/tags.js';

export type CollapseBoxDirection = 'vertical' | 'horizontal' | 'both';

export interface CollapseBoxProps {
  /** 複数インスタンス識別用のキー (省略時 '_default')。渡すと、描く箱の要素の key にもなる (2.0.0-alpha.54) */
  key?: string;
  /** 中身を見せるか (既定 false)。この部品は開くボタンを描かないので、アプリが変える: `s.box.open = true` */
  open?: boolean;
  /** 伸び縮みする向き (既定 'vertical') */
  direction?: CollapseBoxDirection;
  /** 要素の id を明示指定したいとき (省略時は自動生成、aria-controls 用に安定) */
  id?: string;
}

export type CollapseBoxInstance = Component<CollapseBoxProps, RicNode> & {
  /** 指定 key (省略時 '_default') が現在描画する要素の id (aria-controls 用) */
  idFor(key?: string): string;
};

let nextFactoryId = 0;

/**
 * 開閉をアニメーションするコンテナ primitive を作る (複数 instance は `key` で区別)。
 *   createApp('#app', { box: createUiCollapseBox({ open: false }, ...中身) }, (s) => s.box())
 */
export const createUiCollapseBox: (...args: CreateArgs<CollapseBoxProps, RicNode>) => CollapseBoxInstance = (...args: unknown[]) => {
  const fid = ++nextFactoryId;
  const guard: AttachGuard = createAttachGuard('createUiCollapseBox', { args, lazy: ['children'] });
  const idFor = (key = '_default'): string => `ricdom-collapse-box-${fid}-${encodeURIComponent(key)}`;

  const inst = guard.part<CollapseBoxInstance, CollapseBoxProps>((bakedDevMode ?? isDevMode()) && { key: 'any', open: 'boolean', id: 'string', direction: 'string', children: 'any' }, (props, _children, host, given) => {
    const { key = '_default', open = false, id, direction = 'vertical' } = props;
    return div(
      {
        // 渡された key は、描く箱の要素の key にもする (2.0.0-alpha.54)。一覧の行ごとに描くとき、増えた行の箱が
        // key の無い兄弟と位置で合わされて、その要素が使い回されないように (使い回された要素には @starting-style が
        // 当たらず、開く動きにならない)。値はそのまま使う: コアの key は兄弟の中だけで比べ、同じ兄弟にアプリが同じ key を
        // 付ければ、ほかの要素と同じく重複として知らせる。key を渡さない箱は、今までどおり key の無い要素
        key: props.key,
        id: id ?? idFor(key),
        class: `ric-collapse-box${direction !== 'vertical' ? ` ric-collapse-box--${direction}` : ''}${open ? ' ric-collapse-box--open' : ''}`,
        'data-ricdom-role': UI_ROLE.collapseBox,
        // 論理的な開閉 (v1 v0.3.22〜継承)。閉じる動きのあいだも "false"
        'data-ricdom-visible': open ? 'true' : 'false',
        inert: !open,
      },
      // 中身は、開いているときだけ作る。閉じている間は島にして、最後に開いていたときの中身のまま止める (§85.4)
      div({ class: 'ric-collapse-box__inner', ...(open ? {} : { island: true as const }) }, open ? guard.kids(host, given) : []),
    );
  });

  inst.idFor = idFor;

  return guard.expose(inst);
};
