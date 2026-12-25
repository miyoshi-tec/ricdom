// ricdom/ui — createUiSplitter (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/create_ui_splitter.js) の移植。v1 との相違点:
//   - 状態を持つので、state の 1 段目に置く (設計書 §70)。
//     `host.notify()` で再描画を要求する (v1 の `safe_notify` 相当)。
//   - サイドパネルの DOM は、v1 の `data-ric-role` + `querySelector` ではなく、つかんだ仕切り線の隣の要素。
//     1 つの部品を何か所に描いても、操作した場所の要素になる。
//   - a11y を新規実装 (v1 未対応): 仕切り線に `role="separator"` + `aria-orientation` +
//     `aria-valuenow`/`aria-valuemin`/`aria-valuemax`、`tabindex=0`、矢印キーでの
//     リサイズ (APG window splitter パターン)。
//   - v1 は `side` を「どちら側に置くか」と「サイドパネルの中身」の両方に使っていた。
//     v2 では、置く側は `placement`、中身は `side`、メインの中身は子にした (設計書 §68)。
//
// 使い方:
//   置く: createApp('#app', { split: createUiSplitter({ side: nav, size: 240, onSizeChange: (px) => save(px) }, 本文) }, …)
//   描く: s.split()   変える: s.split.open = false   読む: s.split.size
//   アプリが値を持つ: createUiSplitter({ side: nav, open: (s) => s.nav, onOpenChange: (next) => { app.nav = next; } }, 本文)

import { bakedDevMode, isDevMode } from '../devMode.js';
import type { RicNode } from '../types.js';
import type { PropShapes } from './internal/checkProps.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, createPartValue, type Lazy, now } from './internal/component.js';
import { button, div, span } from './internal/tags.js';

export type SplitterPlacement = 'left' | 'right' | 'top' | 'bottom';

/** 子は、メインパネル (残り全部) の中身 */
export interface SplitterProps {
  /** サイドパネル (幅か高さを持つ側) の中身 */
  side?: RicNode | RicNode[];
  /** サイドパネルをどちら側に置くか (既定 'left') */
  placement?: SplitterPlacement;
  /** サイドパネルの大きさ (px、既定 240) */
  size?: number;
  /** ドラッグを終えたとき (矢印キーでは押すたび) に、決まった大きさで呼ばれる。ドラッグの途中では呼ばれない。`detail.reason` は `'user'`、アプリが変えたときは `'api'` */
  onSizeChange?: (next: number, detail: { reason: 'user' | 'api' }) => void;
  /** 最小の大きさ (px、既定 60) */
  minSize?: number;
  /** 最大の大きさ (px、既定は制限なし) */
  maxSize?: number;
  /** 折り畳むボタンを出すか (既定 true) */
  collapsible?: boolean;
  /** サイドパネルが見えているか (既定 true) */
  open?: boolean;
  /** サイドパネルを折り畳んだ・戻したときに呼ばれる。`detail.reason` は `'user'`、アプリが変えたときは `'api'` */
  onOpenChange?: (next: boolean, detail: { reason: 'user' | 'api' }) => void;
}

export interface SplitterInstance extends Component<SplitterProps, RicNode> {
}

// キーボードでの 1 回のリサイズ幅 (px)。v1 にキーボード操作は無かったので新規の値
// (APG window splitter パターンの「大きめの固定ステップ」に合わせた目安値)。
const KEY_STEP = 10;

/**
 * ドラッグ/矢印キーでリサイズできる 2 分割パネルを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { split: createUiSplitter({ side: nav, size: 240 }, 本文) }, (s) => s.split())
 */
export const createUiSplitter: (...args: CreateArgs<SplitterProps, RicNode>) => SplitterInstance = (...args: unknown[]) => {
  const guard: AttachGuard = createAttachGuard('createUiSplitter', { args, lazy: ['side'] });
  const openAt = createPartValue(guard, 'open', () => true);
  const sizeAt = createPartValue(guard, 'size', () => 240);

  // ドラッグ中だけある: 動かしている側の大きさを書く。ドラッグ中の大きさは部品の値ではなく (終わるまで外には知らせない)、
  // 描き直しは部品の値で描くので、描き終わったら書き直す。書くのは動かしている要素だけ (2 か所に描いても、ほかは動かない)
  let applyDrag: (() => void) | undefined;
  // ドラッグの始まりから、離したあとの click までの間か。その click は、ポインタをつかんでいた仕切りに届く。ドラッグの終わりに
  // アプリがたたんだとき、その click を「たたんだ仕切りを押した」と取り違えないため
  let dragged = false;
  // たたみ・開きの動き (設計書 §85): CSS の flex-basis の transition だけ。動きの終わりは待たない。
  // たたんだ側は、その描画で inert と overflow: hidden になり、動きのあとは visibility: hidden (CSS)。

  const known: PropShapes<SplitterProps> | false = (bakedDevMode ?? isDevMode()) && {
    side: 'any', placement: { left: true, right: true, top: true, bottom: true }, size: 'number', onSizeChange: 'function', minSize: 'number', maxSize: 'number',
    collapsible: 'boolean', open: 'boolean', onOpenChange: 'function', children: 'any',
  };
  const inst = guard.part<SplitterInstance, SplitterProps>(known, (props, mainChildren, host, given) => {
    const { side: sideChildren = [], collapsible = true, placement = 'left', minSize: min = 60, maxSize: max } = props;
    const open = openAt(given);
    const size = sizeAt(given);
    const isHorizontal = placement === 'left' || placement === 'right'; // サイドパネルが左右
    const isSideBefore = placement === 'left' || placement === 'top';
    const clampSize = (px: number): number => Math.max(min, max !== undefined ? Math.min(max, px) : px);
    const getSize = (): number => clampSize(size.get());

    // 折り畳み状態に応じた矢印文字 (「どちらに閉じるか」を示す向き、v1 継承)
    const [whenOpen, whenClosed] = isHorizontal ? ['‹', '›'] : ['▲', '▼'];
    const arrow = open.get() === isSideBefore ? whenOpen : whenClosed;

    const toggle = (): void => open.change(!open.get());

    // ドラッグは pointer events で受ける (マウス・指・ペンが同じ経路)。指で動かせるよう、仕切りの CSS は
    // touch-action: none (ブラウザがスクロールに使わない)
    const handlePointerDown = (ev: PointerEvent): void => {
      if (ev.button !== 0) return; // マウスの左ボタン (指・ペンも 0) だけ
      // 折り畳みボタンのクリックはドラッグ開始させない (ボタン側の onclick に任せる)。仕切りの中にあるのはそのボタンだけなので、
      // 仕切り自身に来たかで分かる
      if (ev.target !== ev.currentTarget) return;
      if (!open.get()) return; // 折り畳み中はドラッグ無効 (展開は onclick で行う)

      ev.preventDefault();
      dragged = true;
      const dividerEl = ev.currentTarget as HTMLElement;
      // iframe の上に来ても、続きのイベントがここに届くようにする (届かないと、ドラッグが止まり、離しても終わらない)。
      // スクリプトが作ったイベントのポインタは、つかめない (例外になる)
      if (ev.isTrusted) dividerEl.setPointerCapture(ev.pointerId);
      const sideEl = (isSideBefore ? dividerEl.previousElementSibling : dividerEl.nextElementSibling) as HTMLElement;

      const startCoord = isHorizontal ? ev.clientX : ev.clientY;
      const startSize = getSize();
      let dragSize = startSize;
      // サイドパネルが左/上にある場合は正方向ドラッグで拡大、右/下は逆
      const sign = isSideBefore ? 1 : -1;

      // ドラッグ中: トランジション無効化・仕切り線ハイライト (DOM 直接操作、60fps を保つため
      // 再描画しない。v1 継承)
      sideEl.style.transition = 'none';
      dividerEl.classList.add('ric-splitter__divider--dragging');

      applyDrag = () => {
        if (!sideEl.inert) sideEl.style.flexBasis = `${dragSize}px`; // ドラッグ中にアプリがたたんだら、たたんだまま
      };

      const onMove = (moveEv: PointerEvent): void => {
        if (moveEv.pointerId !== ev.pointerId) return; // 別の指は見ない
        const delta = (isHorizontal ? moveEv.clientX : moveEv.clientY) - startCoord;
        dragSize = clampSize(startSize + sign * delta);
        applyDrag?.();
      };
      // 離したとき・ブラウザが取り消したとき (pointercancel) に、その時の大きさで終える
      const onUp = (upEv: PointerEvent): void => {
        if (upEv.pointerId !== ev.pointerId) return;
        // transition を戻す前に、ドラッグで変えた大きさをスタイルに反映させる (offsetWidth を読むと反映される)。
        // 最後の move と離す操作が同じフレームに来ると、反映の前に CSS の transition が戻り、最後の動いた分が
        // 動きとして描かれてしまう (CSS の transition はいつもある。実ブラウザのテストで分かった)
        void sideEl.offsetWidth;
        sideEl.style.transition = '';
        dividerEl.classList.remove('ric-splitter__divider--dragging');
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        // ドラッグ終了を 1 回だけ通知 (永続化などのため、リスナー解除後に呼ぶ、v1 継承)
        applyDrag = undefined;
        setTimeout(() => { dragged = false; }); // 離したあとの click は、この処理のすぐあとに、同じタスクで来る
        if (dragSize !== size.get()) size.change(dragSize);
        guard.host?.notify(); // アプリが大きさを持っていて変えなかったときは、元の大きさに戻す
      };
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    };

    // 矢印キーでのリサイズ (APG window splitter、v1 未対応の a11y 新規実装)。
    // placement が 'left'/'top' なら正方向キーで拡大、'right'/'bottom' は逆方向キーで拡大
    // (ドラッグの sign と揃える)。キーボードには pointerup 相当の「確定」イベントが
    // 無いため、1 回の押下を 1 回の確定リサイズとみなし、その場で onSizeChange を呼ぶ。
    const handleKeydown = (ev: KeyboardEvent): void => {
      if (!open.get()) return;
      const growKey = isHorizontal ? (isSideBefore ? 'ArrowRight' : 'ArrowLeft') : isSideBefore ? 'ArrowDown' : 'ArrowUp';
      const shrinkKey = isHorizontal ? (isSideBefore ? 'ArrowLeft' : 'ArrowRight') : isSideBefore ? 'ArrowUp' : 'ArrowDown';
      if (ev.key !== growKey && ev.key !== shrinkKey) return;
      ev.preventDefault();
      const next = clampSize(getSize() + (ev.key === growKey ? KEY_STEP : -KEY_STEP));
      if (next !== getSize()) size.change(next);
    };

    const isCollapsed = !open.get();
    const currentSize = getSize();
    if (applyDrag) queueMicrotask(() => applyDrag?.()); // この描画の DOM の反映のあと (画面に出る前)

    const sidePanel = div(
      {
        class: `ric-splitter__side${isCollapsed ? ' ric-splitter__side--collapsed' : ''}`,
        inert: isCollapsed,
        style: { flexShrink: 0, flexBasis: `${isCollapsed ? 0 : currentSize}px`, overflow: isCollapsed ? 'hidden' : 'auto' },
        // たたんだ側の中身は作らない。島にして、最後に開いていたときの中身のまま止める (§85.4。スクロール位置も残る)
        ...(isCollapsed ? { island: true as const } : {}),
      },
      isCollapsed ? [] : (now(sideChildren as Lazy<RicNode | RicNode[]>, host) ?? []),
    );

    const valueNow = isCollapsed ? min : currentSize;
    const divider = div(
      {
        class: 'ric-splitter__divider',
        role: 'separator',
        'aria-orientation': isHorizontal ? 'vertical' : 'horizontal',
        'aria-valuenow': valueNow,
        'aria-valuemin': min,
        // max が無いときは aria-valuemax を省略する (論理的な上限が無いため)
        ...(max !== undefined ? { 'aria-valuemax': max } : {}),
        tabIndex: 0,
        onpointerdown: handlePointerDown,
        onkeydown: handleKeydown,
        onclick: isCollapsed
          ? (ev: MouseEvent) => {
              // 折り畳みボタン由来のバブルはスキップ (二重トグル防止、v1 継承)
              if (ev.target === ev.currentTarget && !dragged) toggle();
            }
          : undefined,
      },
      collapsible
        ? [
            button(
              {
                type: 'button', // <form> の中に置いても送信しない
                class: 'ric-splitter__toggle',
                'aria-label': isCollapsed ? 'Expand' : 'Collapse',
                onclick: toggle,
              },
              // 矢印は span に入れる。押している間、矢印だけが 1px 沈む (ボタンの箱は動かない。PRESS_CSS)。縦の splitter のボタンは
              // 上下の余白が 0 なので、余白では沈められない
              span(arrow!),
            ),
          ]
        : [],
    );

    const mainPanel = div(
      {
        class: 'ric-splitter__main',
        style: { flex: 1, overflow: 'auto', minWidth: 0, minHeight: 0 },
      },
      mainChildren,
    );

    // left/top: サイドパネルが先 (左/上)、right/bottom: メインが先
    const children = isSideBefore ? [sidePanel, divider, mainPanel] : [mainPanel, divider, sidePanel];

    return div(
      {
        class: `ric-splitter ric-splitter--${isHorizontal ? 'horizontal' : 'vertical'}${isCollapsed ? ' ric-splitter--collapsed' : ''}`,
        style: { display: 'flex', flexDirection: isHorizontal ? 'row' : 'column', width: '100%', height: '100%', overflow: 'hidden' },
      },
      children,
    );
  });

  return guard.expose(inst);
};
