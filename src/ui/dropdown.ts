// ricdom/ui — createDropdown (設計書 §3.4 部品契約 + §5/付録 E a11y)
//
// v1 (ric_ui/popup/create_ui_popup.js) の label/icon/chevron モード (旧 create_ui_dropdown
// 相当) を、createPopup を menu 専用に絞った際の宿題として分離した部品
// (設計書 §13: 「v1 の label/icon/chevron ドロップダウンモードは createDropdown
// (Popover 系) として別部品に」)。
//
// createPopup との違い: 本体は `role="menu"`/`menuitem` を持つメニューではなく、
// 汎用 Popover (`aria-haspopup="dialog"` + `aria-expanded` のみ。中身の意味論は
// consumer に委ねる — matches の listbox 的な役割は持たせない、設計書の指示)。
// 位置計算 (below/above flip・横 clamp) は `internal/popupPosition.ts` を createPopup と
// 共有する。排他制御 (1 つ開いたら popup 系全体で他を閉じる) も
// `internal/exclusiveRegistry.ts` を createPopup と共有する。
//
// v1 との相違点 (位置計算の簡略化):
//   v1 の `_get_portal_cb` (containing block 探索、`.ric-page` の backdrop-filter を
//   避ける祖先探索) と `_get_expand_ref` (アイコンモードの左右展開方向判定) は移植しない —
//   v2 に `.ric-page` 概念が無く、createPopup も既に viewport 基準に簡略化して
//   実装していたため、createDropdown も同じ簡略化を踏襲する (「実測してからはみ出しを
//   横 clamp で解消する」考え方に統一。最終報告に記載)。
//
// 使い方:
//   置く: createApp('#app', { dd: createDropdown({ trigger: uiButton('選択肢') }, ...中身) }, …)
//   描く: s.dd()  → 開く働きを足したボタン。   閉じる: s.dd({ open: false })

import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, type Host } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { registerExclusive, unregisterExclusive } from './internal/exclusiveRegistry.js';
import { createFloatingMenu } from './internal/floatingMenu.js';
import { div } from './internal/tags.js';
import { asTrigger } from './internal/trigger.js';

/** 子はポップオーバー本体の中身 (意味論は consumer に委ねる、汎用 Popover) */
export interface DropdownProps {
  /** 開いているか。true でトリガーの位置に開き、false で閉じる。値だけで、関数では渡せない (型でも弾く。理由は createPopup の `open` と同じ) */
  open?: boolean;
  /** 開いた・閉じたときに呼ばれる。`detail.reason` は `'user'`、アプリが `s.dd({ open })` で変えたときは `'api'` */
  onOpenChange?: (next: boolean, detail: { reason: 'user' | 'api' }) => void;
  /** 開くボタン。`uiButton(…)` をそのまま渡す。ボタンを含まないもの (文字・アイコン) は、ふつうの
   *  uiButton の中身になる。本体の幅は、このボタンの幅より狭くならない。 */
  trigger: RicNode | RicNode[];
}

export interface DropdownInstance extends Component<DropdownProps, RicNode, 'open'> {
}

let nextDropdownId = 0;

/**
 * 汎用ポップオーバー (`aria-haspopup="dialog"`) を作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { dd: createDropdown({ trigger: uiButton('選択肢') }, uiCheckbox('a'), uiCheckbox('b')) }, (s) => s.dd())
 */
export const createDropdown: (...args: CreateArgs<DropdownProps, RicNode, 'open'>) => DropdownInstance = (...args: unknown[]) => {
  const id = ++nextDropdownId;
  const bodyMarker = `ricdom-dropdown-${id}`;
  const guard: AttachGuard = createAttachGuard('createDropdown', { topLayer: true, args });

  let bodyChildrenLast: RicNode | RicNode[] = [];

  const getBodyEl = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.querySelector(`[data-ricdom-dropdown-id="${bodyMarker}"]`));
  const getTriggerEl = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.querySelector(`[data-ricdom-dropdown-trigger-id="${bodyMarker}"]`));

  // 開閉の状態・外側の操作で閉じる処理・実測して置く処理は createPopup と共有する
  // (internal/floatingMenu.ts)。スクロールで閉じる判定の基準は、常に今のトリガー要素にする。
  const menu = createFloatingMenu({ host: () => guard.host, bodyEl: getBodyEl, triggerEl: getTriggerEl, scrollAnchor: getTriggerEl, fromTrigger: { minWidthFromElement: true }, onChange: (next, reason) => guard.props.onOpenChange?.(next, { reason }) });

  menu.bindOpen(guard.props);

  const inst = guard.part<DropdownInstance, DropdownProps>((bakedDevMode ?? isDevMode()) && { trigger: 'node', open: 'boolean', onOpenChange: 'function', children: 'any' }, (props, children) => {
    bodyChildrenLast = children;
    menu.syncListeners();
    return asTrigger(props.trigger, {
      'data-ricdom-role': UI_ROLE.dropdownTrigger,
      // getTriggerEl が問い合わせる安定セレクタ (popup.ts と対称)。
      'data-ricdom-dropdown-trigger-id': bodyMarker,
      'aria-haspopup': 'dialog',
      'aria-expanded': menu.isOpen() ? 'true' : 'false',
      onclick: (ev) => menu.toggleFrom(ev.currentTarget as HTMLElement, { minWidthFromElement: true }),
    });
  });

  inst.renderPortal = (): RicNode => {
    if ((bakedDevMode ?? isDevMode()) && guard.host && guard.drawn !== null) {
      // 開いているのに、この回の render で描かれていない (AttachGuard.drawn)。宣言を含まない形で書く (min から消えるように)
      if ((menu.isOpen() || menu.pending()) && !guard.drawn) console.warn('ricdom: a createDropdown component is open, but render does not draw it. Call s.key() in render while it is open and while it is closed (do not write s.shown ? s.key() : null).');
      guard.drawn = (menu.isOpen() || menu.pending()) && !guard.drawn ? null : false;
    }
    if (!guard.host || !menu.isOpen()) return null;
    return [
      // overlay は視覚・role 用に残すが pointer-events: none (cssTemplates.ts) で onclick は持たない。
      // 外側クリックで閉じる処理は floatingMenu.ts が document で受ける (2.0.0-alpha.12)。
      div({ class: 'ric-popup__overlay', 'data-ricdom-role': UI_ROLE.popupOverlay }),
      div(
        {
          class: `ric-dropdown__body ric-popup__body--${menu.dir()}${menu.isClosing() ? ' ric-popup__body--out' : ''}`,
          'data-ricdom-role': UI_ROLE.dropdown,
          'data-ricdom-dropdown-id': bodyMarker,
          style: menu.bodyStyle(),
          onanimationend: menu.handleAnimEnd,
        },
        bodyChildrenLast,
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


  return guard.expose(inst);
};
