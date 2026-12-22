// ricdom/ui — createUiTooltip (設計書 §3.4 部品契約 + §5/付録 E a11y)
//
// v1 (ric_ui/popup/create_ui_tooltip.js) の移植 + a11y 新規実装 (aria-describedby / Esc)。
// v1 との相違点は portal の描画先が host.portal になったこと (§3.5) のみ、
// 位置計算 (top→bottom→right→left の優先順位) は v1 のロジックをそのまま使う。
// Pos/posToStyle は `internal/popupPosition.ts` に切り出し、createMenu /
// createPopover と共有する (4 方向判定そのものは tooltip 固有なので移植しない)。
//
// 使い方:
//   置く: createApp('#app', { tip: createUiTooltip() }, …)
//   render 内: s.tip({ content: 'ヒントテキスト' }, uiButton('?'))
//   1 つの部品を何か所にも描ける。場所ごとに、そこで渡した content と placement が使われる。

import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { frontZ } from './internal/layerStack.js';
import { type Pos, posToStyle } from './internal/popupPosition.js';
import { div, span } from './internal/tags.js';

export type TooltipPlacement = 'auto' | 'top' | 'bottom' | 'right' | 'left';

/** 子は、ホバー・フォーカスの対象 */
export interface TooltipProps {
  content: RicNode;
  /** どちら側に出すか (既定 'auto' = 入る側) */
  placement?: TooltipPlacement;
}

let nextTooltipId = 0;
// 何番目に描いた場所か (1 つの部品を何か所にも描くときの見分け)
const SITE_ATTR = 'data-ricdom-tooltip-site';

export type TooltipInstance = Component<TooltipProps, RicNode>;

/**
 * hover/focus で表示するツールチップを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { tip: createUiTooltip() }, (s) => s.tip({ content: 'ヒント' }, uiButton('?')))
 */
// 1 つの部品を何か所にも使うので、作るときは何も渡さなくてよい (content は使う場所で渡す)
export const createUiTooltip: (...args: CreateArgs<Partial<TooltipProps>, RicNode>) => TooltipInstance = (...args: unknown[]) => {
  const id = ++nextTooltipId;
  const tooltipId = `ricdom-tooltip-${id}`;
  const guard: AttachGuard = createAttachGuard('createUiTooltip', { topLayer: true, args });

  let isOpen = false;
  let pos: Pos = {};
  let z = frontZ(); // 前後の順。出すたびに決める (internal/layerStack.ts)
  let dir: 'top' | 'bottom' | 'right' | 'left' = 'top';
  // 1 つの部品を何か所にも描ける: 場所ごとの content と placement を、描いた順の番号で覚える (設計書 §70.4)。
  // 番号は、描画の回ごとに 0 から振り直す。回の終わりは、renderPortal を呼んだ処理の終わり (microtask)。
  // dialog などの中身に置いた場所は、この部品の renderPortal より後に描かれることがある (部品を置いた順)。
  // そのため、回の終わりを renderPortal の時点にはせず、この回でまだ描かれていない場所は前の回の内容を使う
  // (2.0.0-alpha.53。それまでは、dialog の中の場所が次の回の番号になり、ほかの場所の content と入れ違った)。
  let sites: { content: RicNode; placement: TooltipPlacement }[] = [];
  let prevSites: typeof sites = [];
  let passDone = true;
  let endQueued = false;
  const site = (n: number): (typeof sites)[number] | undefined => sites[n] ?? prevSites[n];
  let shownSite = 0;

  const show = (triggerEl: Element): void => {
    shownSite = Number(triggerEl.getAttribute(SITE_ATTR));
    const preferredDir = site(shownSite)?.placement ?? 'auto';
    const rect = triggerEl.getBoundingClientRect();
    const POP_H = 34;
    const POP_W = 120;
    const GAP = 8;
    const chosen: 'top' | 'bottom' | 'right' | 'left' =
      preferredDir !== 'auto'
        ? preferredDir
        : rect.top >= POP_H + GAP
          ? 'top'
          : window.innerHeight - rect.bottom >= POP_H + GAP
            ? 'bottom'
            : window.innerWidth - rect.right >= POP_W + GAP
              ? 'right'
              : 'left';
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    dir = chosen;
    pos =
      chosen === 'top'
        ? { bottom: window.innerHeight - rect.top + GAP, left: cx }
        : chosen === 'bottom'
          ? { top: rect.bottom + GAP, left: cx }
          : chosen === 'right'
            ? { left: rect.right + GAP, top: cy }
            : { right: window.innerWidth - rect.left + GAP, top: cy };
    isOpen = true;
    z = frontZ();
    syncEscape();
    guard.host?.notify();
  };

  const hide = (): void => {
    if (!isOpen) return;
    isOpen = false;
    syncEscape();
    guard.host?.notify();
  };

  // ── フォーカスと Escape は document で受ける (2.0.0-alpha.36、設計書 §55) ──
  // 以前は包む側の span に onfocus / onblur / onkeydown を付けていたが:
  //   - focus / blur はバブリングしない。フォーカスを受けるのは中のボタンなので、span のハンドラは
  //     一度も呼ばれず、Tab で移動してもツールチップが出なかった (ホバーでしか出ない)
  //   - 対になる focusin / focusout には `on*` のプロパティが無く (SPEC §4 の FACT)、
  //     VDOM の属性としては書けない
  //   - Escape を span の keydown で受けると、ホバーだけで出したとき (フォーカスが中に無い) に
  //     消せない。ポインタを動かさずに消せることは WCAG 1.4.13 の要件
  // そこで document の focusin / focusout を登録中ずっと聞き、「この tooltip の span の中か」を
  // マーカー属性で判定する。keydown は出ている間だけ聞く。
  const marker = String(id);
  const triggerOf = (target: EventTarget | null): Element | null =>
    target instanceof Element ? target.closest(`[data-ricdom-tooltip-id="${marker}"]`) : null;
  const handleFocusIn = (ev: FocusEvent): void => {
    const el = triggerOf(ev.target);
    if (el) show(el);
  };
  const handleFocusOut = (ev: FocusEvent): void => {
    const el = triggerOf(ev.target);
    // 同じ span の中の別の要素へ移っただけなら、出したままにする
    if (el && triggerOf(ev.relatedTarget) !== el) hide();
  };
  const handleEscape = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape' && !ev.isComposing) hide(); // 変換中の Escape は、変換の取り消し
  };
  let escapeBound = false;
  const syncEscape = (): void => {
    if (typeof document === 'undefined' || escapeBound === isOpen) return;
    escapeBound = isOpen;
    if (isOpen) document.addEventListener('keydown', handleEscape);
    else document.removeEventListener('keydown', handleEscape);
  };

  // 説明の紐づけ (aria-describedby) は、フォーカスを受ける要素そのものに付ける。読み上げは
  // フォーカスのある要素の describedby しか読まないので、包む側の span に付けても伝わらない。
  // 子の先頭の要素ノードに足す (利用者が付けた値があれば残して後ろに足す)。要素の子が無い
  // (文字だけ) ときは、従来どおり span に付ける。
  const describe = (children: RicNode | RicNode[]): { children: RicNode | RicNode[]; onChild: boolean } => {
    const list = Array.isArray(children) ? children : [children];
    const at = list.findIndex((c) => typeof c === 'object' && c !== null && !Array.isArray(c) && typeof (c as { tag?: unknown }).tag === 'string');
    if (at < 0) return { children, onChild: false };
    const node = list[at] as unknown as Record<string, unknown>;
    const own = typeof node['aria-describedby'] === 'string' ? `${node['aria-describedby'] as string} ` : '';
    const next = list.slice();
    next[at] = { ...node, 'aria-describedby': own + tooltipId } as unknown as RicNode;
    return { children: next, onChild: true };
  };

  const inst = guard.part<TooltipInstance, TooltipProps>((bakedDevMode ?? isDevMode()) && { content: 'any', placement: 'string', children: 'any' }, (props, children) => {
    if (passDone) {
      prevSites = sites;
      sites = [];
      passDone = false;
    }
    const siteNo = sites.push({ content: props.content, placement: props.placement ?? 'auto' }) - 1;
    const described = describe(children);

    return span(
      {
        class: 'ric-tooltip',
        // 役割の棚卸しで追加 (#2、2.0.0-alpha.8):
        // ホバー/フォーカス対象のトリガーそのものと、portal 側に出る本体 (tooltip role) を
        // CSS/E2E から別々に掴めるようにする。
        'data-ricdom-role': UI_ROLE.tooltipTrigger,
        // document の focusin / focusout が「この tooltip の中か」を判定するためのマーカー
        'data-ricdom-tooltip-id': marker,
        [SITE_ATTR]: siteNo,
        ...(described.onChild ? {} : { 'aria-describedby': tooltipId }),
        onmouseenter: (ev: MouseEvent) => show(ev.currentTarget as Element),
        onmouseleave: hide,
      },
      described.children,
    );
  });

  // 隠れていても描く (2.0.0-alpha.53、設計書 §85)。CSS が隠し、消える動きもブラウザが描く。
  // 文書に残るので、aria-describedby の参照先がいつもある (隠れた要素の文も説明として読まれる)。
  inst.renderPortal = (): RicNode => {
    // この処理 (描画) の終わりで、回を閉じる。同じ処理の中で何回描いても、番号は 1 本の並びで振る
    if (!endQueued) {
      endQueued = true;
      queueMicrotask(() => {
        endQueued = false;
        passDone = true;
      });
    }
    if (!guard.host) return null;
    const content = site(shownSite)?.content;
    return div(
      {
        class: `ric-tooltip__popup ric-tooltip__popup--${dir}${isOpen ? ' ric-tooltip__popup--open' : ''}`,
        id: tooltipId,
        role: 'tooltip',
        'data-ricdom-role': UI_ROLE.tooltip,
        style: { ...posToStyle(pos), zIndex: String(z) },
      },
      typeof content === 'string' ? span(content) : content,
    );
  };

  inst.attach = (host): void => {
    guard.attach(host);
    if (typeof document === 'undefined') return;
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
  };
  inst.dispose = (): void => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    }
    isOpen = false;
    syncEscape();
    guard.dispose();
  };

  return guard.expose(inst);
};
