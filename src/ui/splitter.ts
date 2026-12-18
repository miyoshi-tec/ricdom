// ricdom/ui — createUiSplitter (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/create_ui_splitter.js) の移植。v1 との相違点:
//   - 状態を持つので、state の 1 段目に置く (設計書 §70)。
//     `host.notify()` で再描画を要求する (v1 の `safe_notify` 相当)。
//   - サイドパネル/仕切り線の DOM 参照は v1 の `data-ric-role` + `querySelector` ではなく、
//     コアの `ref` / `app.refs` をそのまま使う (v2 に既にある機構を再実装しない)。
//   - a11y を新規実装 (v1 未対応): 仕切り線に `role="separator"` + `aria-orientation` +
//     `aria-valuenow`/`aria-valuemin`/`aria-valuemax`、`tabindex=0`、矢印キーでの
//     リサイズ (APG window splitter パターン)。
//   - v1 は `side` を「どちら側に置くか」と「サイドパネルの中身」の両方に使っていた。
//     2.0.0-alpha.43 で、置く側は `placement`、中身は `side`、メインの中身は子にした (設計書 §68)。
//
// 使い方:
//   置く: createApp('#app', { split: createUiSplitter({ side: nav, size: 240, onSizeChange: (px) => save(px) }, 本文) }, …)
//   描く: s.split()   変える: s.split.open = false   読む: s.split.size
//   アプリが値を持つ: createUiSplitter({ side: nav, open: (s) => s.nav, onOpenChange: (next) => { app.nav = next; } }, 本文)

import type { RicNode } from '../types.js';
import { ANIMATION_FALLBACK_MS, type AttachGuard, type Component, type CreateArgs, createAttachGuard, createPartValue, type PropShapes } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { button, div } from './internal/tags.js';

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

let nextSplitterId = 0;

// キーボードでの 1 回のリサイズ幅 (px)。v1 にキーボード操作は無かったので新規の値
// (APG window splitter パターンの「大きめの固定ステップ」に合わせた目安値)。
const KEY_STEP = 10;

/**
 * ドラッグ/矢印キーでリサイズできる 2 分割パネルを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { split: createUiSplitter({ side: nav, size: 240 }, 本文) }, (s) => s.split())
 */
export const createUiSplitter: (...args: CreateArgs<SplitterProps, RicNode>) => SplitterInstance = (...args: unknown[]) => {
  const id = ++nextSplitterId;
  const sideRefName = `ricdom-splitter-${id}-side`;
  const dividerRefName = `ricdom-splitter-${id}-divider`;

  const guard: AttachGuard = createAttachGuard('createUiSplitter', { args });
  const openValue = createPartValue(guard, 'open', true);
  const sizeValue = createPartValue(guard, 'size', 240);

  let placement: SplitterPlacement = 'left';
  let min = 60;
  let max: number | undefined;
  let dragSize: number | null = null; // ドラッグ中の大きさ (終わるまで外には知らせない)
  let shownOpen: boolean | null = null; // 直近に描いた開閉 (変わったときだけアニメーションする)
  let isToggling = false;
  let toggleTimer: ReturnType<typeof setTimeout> | undefined;

  // たたみ・開きの動きを終える (transition の指定と overflow: hidden を外す)。transitionend と、
  // 時間切れの保険の両方から呼ぶ。時間が 0 の transition (`--ric-duration: 0s`) や、表示されて
  // いない要素では transitionend が来ないので、保険が無いと「途中」のまま戻らない (alpha.51 まで)。
  const endToggle = (): void => {
    if (!isToggling) return;
    isToggling = false;
    guard.host?.notify();
  };

  const isHorizontal = (): boolean => placement === 'left' || placement === 'right'; // サイドパネルが左右
  const isSideBefore = (): boolean => placement === 'left' || placement === 'top';
  const clampSize = (px: number): number => Math.max(min, max !== undefined ? Math.min(max, px) : px);
  const getSize = (): number => clampSize(dragSize ?? sizeValue.get());

  // 折り畳み状態に応じた矢印文字 (「どちらに閉じるか」を示す向き、v1 継承)
  const arrowFor = (): string => {
    const [whenOpen, whenClosed] = isHorizontal() ? ['‹', '›'] : ['▲', '▼'];
    return (openValue.get() === isSideBefore() ? whenOpen : whenClosed)!;
  };

  const toggle = (): void => openValue.change(!openValue.get());

  // ドラッグは pointer events で受ける (マウス・指・ペンが同じ経路)。指で動かせるよう、仕切りの CSS は
  // touch-action: none (ブラウザがスクロールに使わない)。alpha.46 までは mouse events だけで、指では動かなかった
  const handlePointerDown = (ev: PointerEvent): void => {
    if (ev.button !== 0) return; // マウスの左ボタン (指・ペンも 0) だけ
    // 折り畳みボタンのクリックはドラッグ開始させない (ボタン側の onclick に任せる)
    if ((ev.target as HTMLElement).closest('.ric-splitter__collapse-btn')) return;
    if (!openValue.get()) return; // 折り畳み中はドラッグ無効 (展開は onclick で行う)

    ev.preventDefault();
    const host = guard.host;
    if (!host) return;
    const sideEl = host.app.refs.get(sideRefName) as HTMLElement | undefined;
    const dividerEl = host.app.refs.get(dividerRefName) as HTMLElement | undefined;

    const startCoord = isHorizontal() ? ev.clientX : ev.clientY;
    const startSize = getSize();
    // サイドパネルが左/上にある場合は正方向ドラッグで拡大、右/下は逆
    const sign = isSideBefore() ? 1 : -1;

    // ドラッグ中: トランジション無効化・仕切り線ハイライト (DOM 直接操作、60fps を保つため
    // 再描画しない。v1 継承)
    if (sideEl) sideEl.style.transition = 'none';
    dividerEl?.classList.add('ric-splitter__divider--dragging');

    const onMove = (moveEv: PointerEvent): void => {
      if (moveEv.pointerId !== ev.pointerId) return; // 別の指は見ない
      const delta = (isHorizontal() ? moveEv.clientX : moveEv.clientY) - startCoord;
      dragSize = clampSize(startSize + sign * delta);
      if (sideEl) sideEl.style.flexBasis = `${dragSize}px`;
    };
    // 離したとき・ブラウザが取り消したとき (pointercancel) に、その時の大きさで終える
    const onUp = (upEv: PointerEvent): void => {
      if (upEv.pointerId !== ev.pointerId) return;
      if (sideEl) sideEl.style.transition = '';
      dividerEl?.classList.remove('ric-splitter__divider--dragging');
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      // ドラッグ終了を 1 回だけ通知 (永続化などのため、リスナー解除後に呼ぶ、v1 継承)
      const next = getSize();
      dragSize = null;
      if (next !== sizeValue.get()) sizeValue.change(next);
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
    if (!openValue.get()) return;
    const growKey = isHorizontal() ? (isSideBefore() ? 'ArrowRight' : 'ArrowLeft') : isSideBefore() ? 'ArrowDown' : 'ArrowUp';
    const shrinkKey = isHorizontal() ? (isSideBefore() ? 'ArrowLeft' : 'ArrowRight') : isSideBefore() ? 'ArrowUp' : 'ArrowDown';
    if (ev.key !== growKey && ev.key !== shrinkKey) return;
    ev.preventDefault();
    const next = clampSize(getSize() + (ev.key === growKey ? KEY_STEP : -KEY_STEP));
    if (next !== getSize()) sizeValue.change(next);
  };

  const known: PropShapes<SplitterProps> | false = (bakedDevMode ?? isDevMode()) && {
    side: 'any', placement: 'string', size: 'number', onSizeChange: 'function', minSize: 'number', maxSize: 'number',
    collapsible: 'boolean', open: 'boolean', onOpenChange: 'function', children: 'any',
  };
  const inst = guard.part<SplitterInstance, SplitterProps>(known, (props, mainChildren) => {
    ({ placement = 'left', minSize: min = 60, maxSize: max } = props);
    const { side: sideChildren = [], collapsible = true } = props;
    sizeValue.read();
    const isCollapsed = !openValue.read();
    const currentSize = getSize();

    // 開閉が変わった描画から、幅のアニメーションを有効にする (最初の描画では動かさない)
    if (shownOpen !== null && shownOpen === isCollapsed) {
      isToggling = true;
      // 前の動きの保険は捨てる (残すと、あとの動きを途中で打ち切る)
      clearTimeout(toggleTimer);
      toggleTimer = setTimeout(endToggle, ANIMATION_FALLBACK_MS);
    }
    shownOpen = !isCollapsed;

    const sidePanel = div(
      {
        class: `ric-splitter__side${isCollapsed ? ' ric-splitter__side--collapsed' : ''}`,
        'data-ricdom-role': UI_ROLE.splitterSide,
        ref: sideRefName,
        style: {
          flexShrink: 0,
          flexBasis: `${isCollapsed ? 0 : currentSize}px`,
          overflow: isCollapsed || isToggling ? 'hidden' : 'auto',
          // isToggling 中だけ transition を効かせる (inline style フラグ管理、v1 継承)
          ...(isToggling ? { transition: 'flex-basis var(--ric-duration, 200ms) var(--ric-easing, ease)' } : {}),
        },
        ontransitionend: isToggling ? endToggle : undefined,
      },
      sideChildren,
    );

    const valueNow = isCollapsed ? min : currentSize;
    const divider = div(
      {
        class: 'ric-splitter__divider',
        'data-ricdom-role': UI_ROLE.splitterDivider,
        ref: dividerRefName,
        role: 'separator',
        'aria-orientation': isHorizontal() ? 'vertical' : 'horizontal',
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
              if (!(ev.target as HTMLElement).closest('.ric-splitter__collapse-btn')) toggle();
            }
          : undefined,
      },
      collapsible
        ? [
            button(
              {
                class: 'ric-splitter__collapse-btn',
                'data-ricdom-role': UI_ROLE.splitterToggle,
                'aria-label': isCollapsed ? 'Expand' : 'Collapse',
                onclick: toggle,
              },
              arrowFor(),
            ),
          ]
        : [],
    );

    const mainPanel = div(
      {
        class: 'ric-splitter__main',
        'data-ricdom-role': UI_ROLE.splitterMain,
        style: { flex: 1, overflow: 'auto', minWidth: 0, minHeight: 0 },
      },
      mainChildren,
    );

    // left/top: サイドパネルが先 (左/上)、right/bottom: メインが先
    const children = isSideBefore() ? [sidePanel, divider, mainPanel] : [mainPanel, divider, sidePanel];

    return div(
      {
        class: `ric-splitter ric-splitter--${isHorizontal() ? 'horizontal' : 'vertical'}${isCollapsed ? ' ric-splitter--collapsed' : ''}`,
        'data-ricdom-role': UI_ROLE.splitter,
        style: { display: 'flex', flexDirection: isHorizontal() ? 'row' : 'column', width: '100%', height: '100%', overflow: 'hidden' },
      },
      children,
    );
  });

  return guard.expose(inst);
};
