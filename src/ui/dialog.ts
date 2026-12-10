// ricdom/ui — createDialog (設計書 §3.4 部品契約 + §5/付録 E a11y)
//
// v1 (ric_ui/popup/create_ui_dialog.js) の移植+ a11y の新規実装。v1 との相違点:
//   - `s.dlg = create_ui_dialog()` (state トップレベル配置で暗黙注入) ではなく
//     `const dlg = app.use(createDialog())` で明示登録する (設計書 §3.4)。
//   - portal は v1 の `_page_portal_queue` (page が drain) ではなく、host.portal
//     (この app 専用の portal 要素) に `renderPortal()` で描画する (設計書 §3.5)。
//   - a11y を新規実装: role="dialog" + aria-modal + aria-labelledby/describedby、
//     開いたら最初の focusable にフォーカス、Tab/Shift+Tab の focus trap、Esc で閉じて
//     起動元へフォーカス復帰、背景を inert (付録 E)。
//   - 初期フォーカスは「既に dialog 内にフォーカスがある (createFocusWhen 等) なら
//     何もしない」→「[autofocus] があれば最優先」→「本文 (dialog-body) 内の最初の
//     focusable」→「フッター (dialog-footer/actions) 内の最初の focusable」→
//     「ヘッダの ✕ (close ボタン)」→「root」の順 (#12 で新設、App-E #4 で本文/フッター優先に
//     変更、2.0.0-alpha.9。focusFirstElement 参照)。旧順序 (#12、2.0.0-alpha.3) は
//     単純に「DOM 順で最初の focusable」= 常にヘッダの ✕ だった — ✕ は「閉じる」
//     ボタンであり、開いた直後にそこへフォーカスリングが付く/スクリーンリーダーが
//     真っ先に「閉じる」を読み上げるのは、ダイアログの主目的 (本文の確認・入力・
//     アクション選択) と噛み合わないという報告 (App-E #4、App-D でも同種の体験報告)。
//     DialogProps.initialFocus は新設しない — autofocus 属性と createFocusWhen で
//     表現できるため、canon 1 つの方針を維持する。
//
// 開くのは利用者のボタンから (2.0.0-alpha.43、設計書 §68。以前は部品が開くボタンも描けた):
//   部品が状態を持つ:   dlg({ title }, 本文) と dlg.open() / dlg.close()
//   アプリが状態を持つ: dlg({ title, open: s.show, onOpenChange: (next) => { s.show = next; } }, 本文)
//   どちらも戻り値は null (本体は portal に描く)。

import type { RicNode } from '../types.js';
import { ANIMATION_FALLBACK_MS, type AttachGuard, type Component, createAttachGuard, createPartValue } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { button, div, span } from './internal/tags.js';

export type DialogCloseReason = 'overlay' | 'close-button' | 'escape' | 'api';

export interface DialogProps {
  title?: string;
  /** フッターに並べるボタン等 */
  actions?: RicNode[];
  /** 開いているか。アプリが状態を持つときに渡す */
  open?: boolean;
  /** 最初に開いておくか。開閉は部品が持つ */
  defaultOpen?: boolean;
  /** 開閉が変わるとき (アプリが状態を持つときは、変えてほしいとき) に呼ばれる。reason は何で変わるか */
  onOpenChange?: (next: boolean, reason: DialogCloseReason) => void;
  /** ダイアログ幅 (px 数値 or 任意の CSS 長さ文字列)。省略時は CSS 既定 (min(360px,90vw))。 */
  width?: number | string;
  // パイロット移行の報告 #4 で追加。
  /**
   * 閉じたときにフォーカスを戻す先。省略すると、開く直前にフォーカスのあった要素へ戻す。
   * フォーカスを受けない要素 (span など) から開くと、開く直前にたまたま触っていた無関係な要素へ
   * 戻ってしまう。`false` なら戻さない。`Element` なら、その要素へ戻す。
   * `dlg.open({ returnFocus })` でも渡せる (そちらが優先)。
   */
  returnFocus?: false | Element;
}

/** `dlg.open(opts)` に渡せるオプション。意味は `DialogProps.returnFocus` と同じ。 */
export interface DialogOpenOptions {
  returnFocus?: false | Element;
}

export interface DialogInstance extends Component<DialogProps, RicNode> {
  /** 開く。アプリが状態を持つときは onOpenChange(true, 'api') を呼ぶ */
  open(opts?: DialogOpenOptions): void;
  /** 閉じる。開いていなければ何もしない。既定の reason は 'api' */
  close(reason?: DialogCloseReason): void;
  /** 開いているか (閉じ始めたら false) */
  isOpen(): boolean;
}

let nextDialogId = 0;

const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// 可視要素フィルタ (§14 追補): `disabled` / `tabindex="-1"` は上記セレクタで既に除外済みだが、
// `display:none` の祖先を持つ・`visibility:hidden` 等で「セレクタは通るが実際には
// フォーカスできない」要素は focus trap がそのまま踏んでしまう (実ブラウザで
// Tab 循環が見えない要素で止まる/飛ばない不具合になる)。`offsetParent !== null` は
// 大半のケースを安価に判定できるが `position:fixed` の要素は offsetParent が常に
// null になる (仕様上の既知の癖) ため、`getClientRects().length > 0` の OR で
// 救う (fixed 配置の focusable を誤って弾かない)。
const isVisible = (el: HTMLElement): boolean => el.offsetParent !== null || el.getClientRects().length > 0;

// jsdom はレイアウトエンジンを持たず、あらゆる要素が (実際には見えていても)
// offsetParent=null・getClientRects()=[] を返す。isVisible をそのまま適用すると
// 既存の jsdom 単体テスト (tests/ui/dialog.test.ts) が「フォーカス可能要素が
// 1 つも無い」判定になり壊れる。`document.body` 自身の getClientRects() が
// 空かどうかでレイアウトエンジンの有無を検出し、無ければ (jsdom) フィルタを
// スキップして v1 と同じ挙動を保つ。可視要素フィルタの実効果は
// tests/browser/ (実ブラウザ、レイアウトあり) でのみ検証できる。
const hasLayoutEngine = (doc: Document | null): boolean => !!doc?.body && doc.body.getClientRects().length > 0;

const getFocusables = (root: Element): HTMLElement[] => {
  const all = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return hasLayoutEngine(root.ownerDocument) ? all.filter(isVisible) : all;
};

// フォーカス復帰先の決定 (パイロット移行の報告 #4)。`explicit` が:
//   - `false`      … 復帰しない (null を返す。呼び出し側は既存の「restoreFocusEl が
//                     null なら .focus() を呼ばない」分岐にそのまま乗るので、実装は
//                     ここだけで完結する — dialog が閉じて DOM から外れれば
//                     activeElement は自然に document.body になる)
//   - `Element`    … その要素へ明示的に復帰する
//   - 未指定        … 既定 (APG どおり) の「開く直前の document.activeElement」
const resolveRestoreFocus = (explicit?: false | Element): HTMLElement | null => {
  if (explicit === false) return null;
  if (explicit !== undefined) return explicit as HTMLElement;
  return (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null) ?? null;
};

/**
 * モーダルダイアログを作る。状態を持つため `app.use(createDialog())` で登録する。
 *   const dlg = app.use(createDialog());
 *   uiButton({ onclick: () => dlg.open() }, 'Delete'), dlg({ title: 'Confirm' }, 'Really?')
 */
export const createDialog: () => DialogInstance = (...args: unknown[]) => {
  const id = ++nextDialogId;
  const dialogRoleAttr = `ricdom-dialog-${id}`;
  const titleId = `ricdom-dialog-title-${id}`;
  const bodyId = `ricdom-dialog-body-${id}`;
  const guard: AttachGuard = createAttachGuard('createDialog', { topLayer: true, args });
  const openValue = createPartValue(guard, false);

  // entered: 開く処理 (背景の inert・初期フォーカス) を済ませたか。openValue との差を render で見て、
  // 開く・閉じるの処理を始める。状態を部品が持つときも、アプリが持つときも、同じ 1 本の経路を通る。
  let entered = false;
  let isClosing = false;
  let returnFocusLast: false | Element | undefined;
  // open() を呼んだ時点の戻り先 (次の render までにフォーカスが動いても変わらないように、先に決める)
  let restoreFocusNext: HTMLElement | null | undefined;
  let escBound = false;
  let inertedSiblings: Element[] = [];
  let restoreFocusEl: HTMLElement | null = null;
  let widthLast: number | string | undefined;
  let titleLast = '';
  let bodyChildrenLast: RicNode | RicNode[] = [];
  let actionsLast: RicNode[] = [];

  const getDialogRootEl = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.querySelector(`[data-ricdom-dialog-id="${dialogRoleAttr}"]`));

  const setInert = (on: boolean): void => {
    if (!guard.host) return;
    if (on) {
      const parent = guard.host.portal.parentElement;
      if (!parent) return;
      // 足していく: 閉じている途中で開き直したとき、前に inert にした要素を忘れると戻せなくなる
      for (const el of Array.from(parent.children)) {
        if (el === guard.host.portal || (el as HTMLElement).inert) continue;
        (el as HTMLElement).inert = true;
        inertedSiblings.push(el);
      }
    } else {
      for (const el of inertedSiblings) (el as HTMLElement).inert = false;
      inertedSiblings = [];
    }
  };

  const focusFirstElement = (): void => {
    const root = getDialogRootEl();
    if (!root) return;
    // 既に dialog 内にフォーカスがある (createFocusWhen や consumer が open 直後の
    // render で focus 済み) なら尊重して何もしない (#12)。`active === root` は root 自身
    // へのフォールバック focus 状態 (このメソッドが前回、focusables が空で root.focus() した
    // 結果) なので「dialog 内にフォーカスがある」とはみなさず、続けて最初の要素へ移す —
    // そうしないと (今回 focusables が非空になっていても) 一生 root に留まってしまう。
    const active = document.activeElement;
    if (active && active !== root && root.contains(active)) return;

    // [autofocus] を持つ可視 focusable を最優先する (HTML 標準の autofocus 属性を
    // dialog が尊重する形。native <dialog> の focusing steps と同じ考え方、#12)。
    // ここだけは本文/フッター/✕ の優先順位より先に判定する — dialog 内のどこにあっても
    // consumer が明示的に「ここへ」と指定した意思を尊重するため。
    const allFocusables = getFocusables(root); // Tab トラップ (handleKeydown) と同じ DOM 順一覧
    const autofocusTarget = allFocusables.find((el) => el.hasAttribute('autofocus'));
    if (autofocusTarget) {
      autofocusTarget.focus();
      return;
    }

    // 初期フォーカス優先順位 (App-E #4、2.0.0-alpha.9): 本文 → フッター → ヘッダの ✕ → root。
    // 「DOM 順で最初の focusable」(= 常にヘッダの ✕) だった旧順序をやめ、ダイアログの
    // 主目的である本文の操作を優先する。Tab トラップの循環順序 (allFocusables、DOM 順=
    // [close, body..., footer...]) 自体は変更しない — 変わるのは「開いた瞬間にどこへ
    // 置くか」だけ。
    const bodyEl = root.querySelector<HTMLElement>(`#${bodyId}`);
    const bodyFirst = bodyEl ? getFocusables(bodyEl)[0] : undefined;
    if (bodyFirst) {
      bodyFirst.focus();
      return;
    }
    const footerEl = root.querySelector<HTMLElement>(`[data-ricdom-role="${UI_ROLE.dialogFooter}"]`);
    const footerFirst = footerEl ? getFocusables(footerEl)[0] : undefined;
    if (footerFirst) {
      footerFirst.focus();
      return;
    }
    const closeEl = root.querySelector<HTMLElement>('.ric-dialog__close');
    (closeEl ?? root).focus();
  };

  // 実 CSS アニメーション (ric-dlg-in の animationend) を初期フォーカスの合図にするが、
  // consumer が ricdom-ui.css を読み込み忘れている等でアニメーションが一切走らない
  // 場合、animationend は永久に発火しない。ANIMATION_FALLBACK_MS 後のタイマーを
  // 併設し、どちらか早い方でフォーカスする (「2 回呼ばれても安全」にするため
  // hasFocusedThisOpen で 1 回だけに制限する。既にフォーカス済みなら遅れて発火した
  // 方は何もしない — 例えばユーザーが既に Tab で移動した先を奪わないため)。
  let hasFocusedThisOpen = false;
  const focusFirstElementOnce = (): void => {
    if (hasFocusedThisOpen) return;
    hasFocusedThisOpen = true;
    if (entered) focusFirstElement();
  };
  const scheduleInitialFocus = (): void => {
    hasFocusedThisOpen = false;
    if (typeof setTimeout !== 'undefined') setTimeout(focusFirstElementOnce, ANIMATION_FALLBACK_MS);
  };

  const handleEntranceAnimationEnd = (ev: AnimationEvent): void => {
    if (ev.animationName !== 'ric-dlg-in') return;
    focusFirstElementOnce();
  };

  // handleExitAnimationEnd は「まだ closing 中なら片付ける」冪等な処理なので、実
  // animationend と ANIMATION_FALLBACK_MS のフォールバックタイマーの両方から
  // 安全に呼べる (どちらか早い方が実行され、後発は isClosing が既に false になっていて no-op)。
  const handleExitAnimationEnd = (): void => {
    if (!isClosing) return;
    isClosing = false;
    setInert(false);
    if (restoreFocusEl && typeof restoreFocusEl.focus === 'function') restoreFocusEl.focus();
    restoreFocusEl = null;
    guard.host?.notify();
  };

  const enter = (): void => {
    // 閉じている途中で開き直したときは、フォーカスがまだ dialog の中にある。最初の戻り先を使い続ける
    if (restoreFocusNext !== undefined) restoreFocusEl = restoreFocusNext;
    else if (!isClosing) restoreFocusEl = resolveRestoreFocus(returnFocusLast);
    restoreFocusNext = undefined;
    entered = true;
    isClosing = false;
    // 描き終わってから: 最初の描画から開いているときは、この時点では背景の要素がまだ無い
    queueMicrotask(() => {
      if (entered) setInert(true);
    });
    scheduleInitialFocus();
  };
  const leave = (): void => {
    entered = false;
    isClosing = true;
    if (typeof setTimeout !== 'undefined') setTimeout(handleExitAnimationEnd, ANIMATION_FALLBACK_MS);
  };

  const requestClose = (reason: DialogCloseReason): void => {
    if (openValue.get()) openValue.change(false, reason);
  };

  const handleKeydown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') {
      requestClose('escape');
      return;
    }
    if (ev.key !== 'Tab') return;
    const root = getDialogRootEl();
    if (!root) return;
    const focusables = getFocusables(root);
    if (focusables.length === 0) {
      ev.preventDefault();
      root.focus();
      return;
    }
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (ev.shiftKey) {
      if (active === first || !root.contains(active)) {
        ev.preventDefault();
        last.focus();
      }
    } else if (active === last || !root.contains(active)) {
      ev.preventDefault();
      first.focus();
    }
  };

  const inst = guard.part<DialogInstance, DialogProps>(
    (bakedDevMode ?? isDevMode()) && { title: 'any', actions: 'array', open: 'boolean', defaultOpen: 'boolean', onOpenChange: 'function', width: 'any', returnFocus: 'any', children: 'any' },
    (props, children) => {
      titleLast = props.title ?? '';
      bodyChildrenLast = children;
      actionsLast = props.actions ?? [];
      widthLast = props.width;
      returnFocusLast = props.returnFocus;

      const open = openValue.read(props.open, props.defaultOpen, props.onOpenChange);
      if (open && !entered) enter();
      if (!open && entered) leave();

      const shown = entered || isClosing;
      if (typeof document !== 'undefined' && shown !== escBound) {
        if (shown) document.addEventListener('keydown', handleKeydown);
        else document.removeEventListener('keydown', handleKeydown);
        escBound = shown;
      }
      return null;
    },
  );

  inst.renderPortal = (): RicNode => {
    if (!guard.host || !(entered || isClosing)) return null;

    return [
      div({
        class: `ric-dialog__overlay${isClosing ? ' ric-dialog__overlay--out' : ''}`,
        'data-ricdom-role': UI_ROLE.dialogOverlay,
        onclick: () => requestClose('overlay'),
      }),
      div(
        {
          class: `ric-dialog${isClosing ? ' ric-dialog--out' : ''}`,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': titleId,
          'aria-describedby': bodyId,
          tabIndex: -1,
          'data-ricdom-role': UI_ROLE.dialog,
          'data-ricdom-dialog-id': dialogRoleAttr,
          style: widthLast != null ? { width: `min(${typeof widthLast === 'number' ? `${widthLast}px` : widthLast}, 90vw)` } : {},
          onanimationend: (ev: AnimationEvent) => {
            if (isClosing) handleExitAnimationEnd();
            else handleEntranceAnimationEnd(ev);
          },
        },
        div(
          { class: 'ric-dialog__header', 'data-ricdom-role': UI_ROLE.dialogHeader },
          span({ class: 'ric-dialog__title', id: titleId, 'data-ricdom-role': UI_ROLE.dialogTitle }, titleLast),
          button({ class: 'ric-dialog__close', 'data-ricdom-role': UI_ROLE.dialogClose, 'aria-label': 'Close', onclick: () => requestClose('close-button') }, '✕'),
        ),
        div({ class: 'ric-dialog__body', id: bodyId, 'data-ricdom-role': UI_ROLE.dialogBody }, bodyChildrenLast),
        actionsLast.length ? div({ class: 'ric-dialog__footer', 'data-ricdom-role': UI_ROLE.dialogFooter }, actionsLast) : null,
      ),
    ];
  };

  inst.dispose = (): void => {
    if (escBound && typeof document !== 'undefined') {
      document.removeEventListener('keydown', handleKeydown);
      escBound = false;
    }
    setInert(false);
    guard.dispose();
  };

  inst.open = (opts?: DialogOpenOptions): void => {
    if (openValue.get()) return;
    if (!isClosing || opts?.returnFocus !== undefined) restoreFocusNext = resolveRestoreFocus(opts?.returnFocus ?? returnFocusLast);
    openValue.change(true, 'api');
  };
  inst.close = (reason: DialogCloseReason = 'api'): void => requestClose(reason);
  inst.isOpen = openValue.get;

  return inst;
};
