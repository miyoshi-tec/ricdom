// ricdom/ui — createMenu (設計書 §3.4 部品契約 + §5/付録 E a11y)。2.0.0-alpha.47 までの名前は createPopup
// (2.0.0-alpha.48 で、中身が命令の一覧であることを名前で表すよう改名し、開くボタン (trigger) を廃止。設計書 §77)
//
// v1 (ric_ui/popup/create_ui_popup.js) を「menu に絞った」形で再設計し、a11y を新規実装する。
// v1 との相違点:
//   - v1 は label/icon/chevron の 3 モードを持つ汎用ドロップダウン (旧 dropdown/menu 統合) だったが、
//     設計書 E の記述 (aria-haspopup="menu" / role="menu" / menuitem 自動付与) に合わせて
//     「role=menu の本体」に絞ったメニュー部品として実装し直した (開くボタンはアプリが書く)
//     (v1 の label/icon モード相当は `createPopover` (旧 createDropdown) として別部品に分離、
//     設計書 §13 で確定済みの方針)。
//   - 矢印キー (↑↓) での項目間移動・Home/End・Esc で開いた元の要素へフォーカスを戻す、を新規実装 (a11y、v1 未対応)。
//   - 排他制御 (他のメニュー・ポップオーバーを閉じる) は
//     `internal/exclusiveRegistry.ts` (host.app 単位、v1 の無制限成長するモジュール
//     レベル `_popup_registry` の後継、B13 解消) を使って実装した。createPopover と
//     同じレジストリを共有する (「浮かぶ部品」全体で 1 つ開いたら他を閉じる、v1 踏襲)。
//   - 位置計算 (below/above flip・横 clamp) は `internal/popupPosition.ts` に切り出し、
//     createPopover と共有する (重複を作らない。呼ぶのは internal/floatingMenu.ts)。
//
// 使い方:
//   置く: createApp('#app', { menu: createMenu(uiButton({ onclick: … }, '削除')) }, …)
//   開く: アプリのボタンから s.menu.openAt(ev.currentTarget)。点に開く: s.menu.openAt(event) / s.menu.openAt({ x, y })
//   閉じる: s.menu.open = false。画面に場所が無いので render では呼ばない。中身は作るときに渡す
//   (state に合わせるなら関数 (s) => 項目)。開くボタンの aria-haspopup="menu" と aria-expanded はアプリが書く
// 描くたびの仕事 (子を今の値にする・リスナーの付け外し) は renderPortal で行う (2.0.0-alpha.48、設計書 §77)。

import type { ClassValue, RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, type Host } from './internal/component.js';
import { bakedDevMode, isDevMode, mergeClass, UI_ROLE } from './internal/pureHelpers.js';
import { registerExclusive, unregisterExclusive } from './internal/exclusiveRegistry.js';
import { createFloatingMenu, type OpenAtPoint } from './internal/floatingMenu.js';
import { div } from './internal/tags.js';

/** 子はメニュー項目 (各要素に role="menuitem" が自動付与される) */
export interface MenuProps {
  /**
   * 開いているか。読むと今の状態。false を渡すと閉じる。開くのは `openAt()` (開く場所が要るため。true を
   * 渡すと開発用のビルドで警告し、何もしない)。値だけで、関数では渡せない (型でも弾く)。
   * メニューは、外側を押す・スクロール・Escape・項目を選ぶ・他のメニューが開く、で自分から閉じる。
   * 開閉を決めるのは部品で、アプリは `onOpenChange` で知る (HTML の popover と同じ分け方。設計書 §70.7)。
   */
  open?: boolean;
  /** 開いた・閉じたときに呼ばれる。`detail.reason` は `'user'` (openAt・Escape・外側を押す・項目を選ぶ、など)、アプリが `s.menu.open = false` で閉じたときは `'api'` */
  onOpenChange?: (next: boolean, detail: { reason: 'user' | 'api' }) => void;
  // 2.0.0-alpha.3 #10 で追加。
  /**
   * menuitem の活性化 (click。button 項目なら Enter/Space は native click として発火する)
   * で自動的に閉じて開いた元へフォーカス復帰するか (APG menu button パターン、既定 true)。
   * チェック型メニュー (選択後も開いたままにしたい) 向けの opt-out。
   * `disabled: true` または `aria-disabled="true"` の項目には無関係に効かない (そもそも
   * 活性化とみなさない)。role を明示的に上書きした項目 (`role !== 'menuitem'`、例:
   * separator) にも効かない。
   */
  closeOnSelect?: boolean;
}

export type { OpenAtPoint };

export interface MenuInstance extends Component<MenuProps, RicNode, 'open'> {
  // 点に開く形は v1 v0.4.3 継承。要素を渡す形は 2.0.0-alpha.27 で追加。開く入口はこれだけ (2.0.0-alpha.48)。
  /**
   * 開く。
   * - `openAt(element)`: その要素の下端の直下 (入らなければ上端の直上) に開く。アプリの開くボタンや、
   *   行ごとの「…」ボタンを渡す。同じ要素で開いているときに再度呼ぶと閉じ、別の要素なら 1 回でそちらへ
   *   開き直す。閉じたらその要素へフォーカスを戻す
   * - `openAt({ x, y })` / `openAt(mouseEvent)`: その点に開く (右クリックのコンテキストメニュー等)
   *
   * 型に `EventTarget | null` があるのは、`openAt(ev.currentTarget)` をそのまま書けるようにするため
   * (DOM の型では `currentTarget` は `EventTarget | null`)。要素でも点でもないものを渡すと、エラーを出して何もしない
   */
  openAt(point: OpenAtPoint | Element | EventTarget | null): void;
}

let nextPopupId = 0;

// #10 (menuitem の活性化で閉じる) のための依存。
/** wrapMenuItem に渡す「閉じる」側の依存。close は closeAndRestoreFocus を渡す。 */
interface WrapMenuItemOptions {
  closeOnSelect: boolean;
  close: () => void;
}

// disabled 判定 (#10): `disabled: true` prop (ネイティブ disabled 属性、button/input 等が
// 対象) または `aria-disabled="true"` (見た目だけの soft disabled、クリック自体は発火しうる
// 要素向け) のどちらか。ネイティブ disabled な <button> は元々ブラウザが click を発火させ
// ないため、ここでの判定は主に aria-disabled 側の「クリックは通るが活性化とはみなさない」
// ケースを拾う。
const isMenuItemDisabled = (el: Record<string, unknown>): boolean => el.disabled === true || el['aria-disabled'] === 'true';

// メニューの項目として扱う role (矢印キーの移動先になり、項目の装飾が付く)。
const MENU_ITEM_ROLES = new Set(['menuitem', 'menuitemcheckbox', 'menuitemradio']);

const wrapMenuItem = (node: RicNode, opts: WrapMenuItemOptions): RicNode => {
  if (node === null || typeof node !== 'object' || Array.isArray(node)) return node;
  const el = node as unknown as Record<string, unknown>;
  const role = (el.role as string | undefined) ?? 'menuitem';
  // 項目ではない子 (区切り線の role="separator"、role="group"/"none" 等) は何も付けずに素通しする
  // (2.0.0-alpha.28、App-B の報告)。以前は popup-item の role・tabIndex・.ric-popup__item を一律に
  // 付けていたため、矢印キーで区切り線にフォーカスが止まり、区切り線に項目の枠線・ホバー色が乗っていた。
  if (!MENU_ITEM_ROLES.has(role)) return node;
  // menuitem の活性化 (click) で閉じる (#10、APG menu button パターン)。項目の onclick を
  // 先に呼んでから閉じる — consumer の onclick が `ev.stopPropagation()` していても
  // (ドキュメント全体の Esc/外側クリック監視をバイパスする意図であっても) 確実に閉じる
  // ため、メニュー側は「項目の click イベント」ではなく「項目の onclick 呼び出しそのもの」を
  // 包む。role が 'menuitem' 以外に明示上書きされている項目 (separator 等) は活性化の
  // 対象外として素通しする。
  const originalOnclick = el.onclick as ((ev: MouseEvent) => void) | undefined;
  const shouldCloseOnActivate = role === 'menuitem' && opts.closeOnSelect && !isMenuItemDisabled(el);
  const onclick = shouldCloseOnActivate
    ? (ev: MouseEvent): void => {
        if (typeof originalOnclick === 'function') originalOnclick(ev);
        opts.close();
      }
    : originalOnclick;
  // v1 由来の `typeof el.class === 'string' ? el.class : ''` は配列/真偽値マップ形の
  // class を黙って捨てていた (2.0.0-alpha.2、パイロット第 2 号の報告)。他部品と同じ
  // mergeClass (internal/pureHelpers.ts) を使い、3 形態すべてを連結する。
  return {
    ...el,
    role,
    tabIndex: -1,
    // getMenuItems() (矢印キー/Home/End のフォーカス移動) が問い合わせる安定セレクタ。
    // これが無いと handleMenuKey が常に items.length===0 で無反応になる (実ブラウザ
    // テストで発見・修正)。
    'data-ricdom-role': UI_ROLE.popupItem,
    class: mergeClass('ric-popup__item', el.class as ClassValue | undefined),
    onclick,
  } as unknown as RicNode;
};

/**
 * `role="menu"` のメニュー (命令の一覧) を作る。状態を持つため、state の 1 段目に置く。画面に場所が無いので
 * render では呼ばず、アプリのボタンから openAt で開く。
 *   createApp('#app', { menu: createMenu(uiButton({ onclick: … }, '削除')) }, (s) => uiButton(
 *     { 'aria-haspopup': 'menu', 'aria-expanded': String(s.menu.open), onclick: (ev) => s.menu.openAt(ev.currentTarget) }, '⋯'))
 */
export const createMenu: (...args: CreateArgs<MenuProps, RicNode, 'open'>) => MenuInstance = (...args: unknown[]) => {
  const id = ++nextPopupId;
  const bodyMarker = `ricdom-popup-${id}`;
  const guard: AttachGuard = createAttachGuard('createMenu', { topLayer: true, args, lazy: ['children'] });

  const getBodyEl = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.querySelector(`[data-ricdom-popup-id="${bodyMarker}"]`));

  const getMenuItems = (): HTMLElement[] => {
    const body = getBodyEl();
    if (!body) return [];
    return Array.from(body.querySelectorAll<HTMLElement>(`[data-ricdom-role="${UI_ROLE.popupItem}"]`));
  };

  // メニューの中のキー操作 (矢印・Home・End)。Escape は共有の本体が受ける。
  // native の disabled な項目はフォーカスを受けないので、巡る対象から外す。外さないと、↓ がその
  // 項目に focus() して何も起きず「いまの位置」が進まないので、無効な項目の手前で止まる
  // (2.0.0-alpha.36)。aria-disabled="true" の項目はフォーカスを受けるので残す (読み上げで存在が伝わる)。
  const handleMenuKey = (ev: KeyboardEvent): void => {
    const items = getMenuItems().filter((el) => !el.matches(':disabled'));
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      items[(currentIndex + 1 + items.length) % items.length]!.focus();
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]!.focus();
    } else if (ev.key === 'Home') {
      ev.preventDefault();
      items[0]!.focus();
    } else if (ev.key === 'End') {
      ev.preventDefault();
      items[items.length - 1]!.focus();
    }
  };

  // 開閉の状態・外側の操作で閉じる処理・実測して置く処理・openAt は createPopover と共有する
  // (internal/floatingMenu.ts)。同じ排他の登録簿も共有し、「浮かぶ部品」全体で 1 つ開いたら他を閉じる。
  // スクロールで閉じる判定の基準は、本体を置く基準にした要素 (openAt の要素。点で開いたときは基準なし =
  // ページのスクロールでだけ閉じる)。
  const menu = createFloatingMenu({ name: 'createMenu', host: () => guard.host, bodyEl: getBodyEl, onKey: handleMenuKey, onChange: (next, reason) => guard.props.onOpenChange?.(next, { reason }) });

  menu.bindOpen(guard.props);

  const inst = guard.part<MenuInstance, MenuProps>(
    (bakedDevMode ?? isDevMode()) && { closeOnSelect: 'boolean', open: 'boolean', onOpenChange: 'function', children: 'any' },
    () => {
      // 画面に場所が無い (開く場所は openAt で渡す)。render で呼ばれたら、開発用のビルドで知らせる
      // (式の形にすると、製品用のビルドで文ごと消える)
      (bakedDevMode ?? isDevMode()) && guard.noPlace('give its items when you make it (a function (s) => items follows the state), and open it with s.key.openAt(element) from your button.');
      return null;
    },
  );

  inst.renderPortal = (): RicNode => {
    const h = guard.ensure();
    if (!h) return null;
    // 描くたびの仕事。render の中で s.menu() が呼ばれたかどうかに関わらず、ここで行う
    const props = guard.view(h)[0] as MenuProps;
    const closeOnSelect = props.closeOnSelect ?? true;
    menu.syncListeners();
    const open = menu.isOpen();
    // 閉じていても描く (2.0.0-alpha.53、設計書 §85)。閉じた本体は inert で、CSS が隠す (閉じる動きのあと display: none)
    return [
      // overlay は視覚・role (popup-overlay) 用に残すが pointer-events: none にして onclick は
      // 持たない (CSS 側、cssTemplates.ts)。外側クリックで閉じる処理と下の要素へのクリックの透過は
      // floatingMenu.ts が document で受ける (2.0.0-alpha.12)。
      div({ class: `ric-popup__overlay${open ? ' ric-popup__overlay--open' : ''}`, 'data-ricdom-role': UI_ROLE.popupOverlay }),
      div(
        {
          class: `ric-popup__body ric-popup__body--${menu.dir()}${open ? ' ric-popup__body--open' : ''}`,
          inert: !open,
          role: 'menu',
          'data-ricdom-role': UI_ROLE.popup,
          'data-ricdom-popup-id': bodyMarker,
          style: menu.bodyStyle(),
          // 中身は、開いているときだけ作る。閉じている間は島にして、最後に開いていたときの中身のまま止める (§85.4)
          ...(open ? {} : { island: true as const }),
        },
        open ? guard.kids(h).map((child) => wrapMenuItem(child, { closeOnSelect, close: menu.closeAndRestoreFocus })) : [],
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
