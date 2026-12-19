// ricdom/ui — createPopover (設計書 §3.4 部品契約 + §5/付録 E a11y)。2.0.0-alpha.47 までの名前は createDropdown
// (2.0.0-alpha.48 で、中身が自由な浮かぶ箱であることを名前で表すよう改名し、開くボタン (trigger) を廃止して
// createMenu と同じ openAt で開くようにした。設計書 §77)
//
// v1 (ric_ui/popup/create_ui_popup.js) の label/icon/chevron モード (旧 create_ui_dropdown
// 相当) を、createMenu (旧 createPopup) を menu 専用に絞った際の宿題として分離した部品
// (設計書 §13: 「v1 の label/icon/chevron ドロップダウンモードは createDropdown
// (Popover 系) として別部品に」)。
//
// createMenu との違い: 本体は `role="menu"`/`menuitem` を持つメニューではなく、
// 汎用 Popover (本体に role は付けない。開くボタンの `aria-expanded` などはアプリが書く。中身の意味論は
// consumer に委ねる — matches の listbox 的な役割は持たせない、設計書の指示)。
// 位置計算 (below/above flip・横 clamp) は `internal/popupPosition.ts` を createMenu と
// 共有する。排他制御 (1 つ開いたら浮かぶ部品全体で他を閉じる) も
// `internal/exclusiveRegistry.ts` を createMenu と共有する。
//
// v1 との相違点 (位置計算の簡略化):
//   v1 の `_get_portal_cb` (containing block 探索、`.ric-page` の backdrop-filter を
//   避ける祖先探索) と `_get_expand_ref` (アイコンモードの左右展開方向判定) は移植しない —
//   v2 に `.ric-page` 概念が無く、createMenu も既に viewport 基準に簡略化して
//   実装していたため、createPopover も同じ簡略化を踏襲する (「実測してからはみ出しを
//   横 clamp で解消する」考え方に統一。最終報告に記載)。
//
// 使い方:
//   置く: createApp('#app', { filter: createPopover(uiCheckbox('a'), uiCheckbox('b')) }, …)
//   開く: アプリのボタンから s.filter.openAt(ev.currentTarget) (本体の幅は、そのボタンより狭くならない)。
//   閉じる: s.filter.open = false。画面に場所が無いので render では呼ばない。
import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, type Host } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { registerExclusive, unregisterExclusive } from './internal/exclusiveRegistry.js';
import { createFloatingMenu, type OpenAtPoint } from './internal/floatingMenu.js';
import { div } from './internal/tags.js';

/** 子はポップオーバー本体の中身 (意味論は consumer に委ねる、汎用 Popover) */
export interface PopoverProps {
  /** 開いているか。読むと今の状態。false を渡すと閉じる。開くのは `openAt()` (true は警告して何もしない。createMenu の `open` と同じ)。値だけで、関数では渡せない */
  open?: boolean;
  /** 開いた・閉じたときに呼ばれる。`detail.reason` は `'user'` (openAt・Escape・外側を押す、など)、アプリが `s.filter.open = false` で閉じたときは `'api'` */
  onOpenChange?: (next: boolean, detail: { reason: 'user' | 'api' }) => void;
}

export interface PopoverInstance extends Component<PopoverProps, RicNode, 'open'> {
  /**
   * 開く (createMenu の openAt と同じ)。要素を渡すとその下 (入らなければ上) に開き、本体の幅はその要素より
   * 狭くならない。同じ要素でもう一度呼ぶと閉じる。点 (`{ x, y }` / マウスのイベント) を渡すとその点に開く。
   */
  openAt(point: OpenAtPoint | Element | EventTarget | null): void;
}

let nextPopoverId = 0;

/**
 * 中身が自由な浮かぶ箱 (フィルタのチェックボックスなど。中身を使う間は開いたまま) を作る。状態を持つため、
 * state の 1 段目に置く。画面に場所が無いので render では呼ばず、アプリのボタンから openAt で開く。
 *   createApp('#app', { filter: createPopover(uiCheckbox('a'), uiCheckbox('b')) }, (s) => uiButton(
 *     { 'aria-expanded': String(s.filter.open), onclick: (ev) => s.filter.openAt(ev.currentTarget) }, 'フィルタ'))
 */
export const createPopover: (...args: CreateArgs<PopoverProps, RicNode, 'open'>) => PopoverInstance = (...args: unknown[]) => {
  const id = ++nextPopoverId;
  const bodyMarker = `ricdom-dropdown-${id}`;
  const guard: AttachGuard = createAttachGuard('createPopover', { topLayer: true, args, lazy: ['children'] });

  const getBodyEl = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.querySelector(`[data-ricdom-dropdown-id="${bodyMarker}"]`));

  // 開閉の状態・外側の操作で閉じる処理・実測して置く処理・openAt は createMenu と共有する
  // (internal/floatingMenu.ts)。要素で開くときは、本体をその要素の幅より狭くしない。
  const menu = createFloatingMenu({ name: 'createPopover', host: () => guard.host, bodyEl: getBodyEl, fromElement: { minWidthFromElement: true }, onChange: (next, reason) => guard.props.onOpenChange?.(next, { reason }) });

  menu.bindOpen(guard.props);

  // 画面に場所が無い (開く場所は openAt で渡す)。中身と、リスナーの付け外しは renderPortal で行う
  const inst = guard.part<PopoverInstance, PopoverProps>((bakedDevMode ?? isDevMode()) && { open: 'boolean', onOpenChange: 'function', children: 'any' }, () => {
    // render で呼ばれたら、開発用のビルドで知らせる (式の形にすると、製品用のビルドで文ごと消える)
    (bakedDevMode ?? isDevMode()) && guard.noPlace('give its content when you make it (a function (s) => content follows the state), and open it with s.key.openAt(element) from your button.');
    return null;
  });

  inst.renderPortal = (): RicNode => {
    const h = guard.ensure();
    if (!h) return null;
    menu.syncListeners();
    const open = menu.isOpen();
    // 閉じていても描く (2.0.0-alpha.53、設計書 §85)。閉じた本体は inert で、CSS が隠す (閉じる動きのあと display: none)
    return [
      // overlay は視覚・role 用に残すが pointer-events: none (cssTemplates.ts) で onclick は持たない。
      // 外側クリックで閉じる処理は floatingMenu.ts が document で受ける (2.0.0-alpha.12)。
      div({ class: `ric-popup__overlay${open ? ' ric-popup__overlay--open' : ''}`, 'data-ricdom-role': UI_ROLE.popupOverlay }),
      div(
        {
          class: `ric-dropdown__body ric-popup__body--${menu.dir()}${open ? ' ric-popup__body--open' : ''}`,
          inert: !open,
          'data-ricdom-role': UI_ROLE.dropdown,
          'data-ricdom-dropdown-id': bodyMarker,
          style: menu.bodyStyle(),
          // 中身は、開いているときだけ作る。閉じている間は島にして、最後に開いていたときの中身のまま止める (§85.4)
          ...(open ? {} : { island: true as const }),
        },
        open ? guard.kids(h) : [],
      ),
    ];
  };

  inst.attach = (host: Host) => {
    guard.attach(host);
    registerExclusive(host.app, menu.exclusiveSelf);
  };
  inst.dispose = (): void => {
    menu.dispose();
    if (guard.host) unregisterExclusive(guard.host.app, menu.exclusiveSelf);
    guard.dispose();
  };

  inst.openAt = menu.openAt;

  return guard.expose(inst);
};
