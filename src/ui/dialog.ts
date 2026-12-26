// ricdom/ui — createDialog (設計書 §3.4 部品契約 + §5/付録 E a11y)
//
// v1 (ric_ui/popup/create_ui_dialog.js) の移植+ a11y の新規実装。v1 との相違点:
//   - `s.dlg = create_ui_dialog()` (state トップレベル配置で暗黙注入) ではなく
//     部品を state の 1 段目に置いて登録する (設計書 §70)。
//   - portal は v1 の `_page_portal_queue` (page が drain) ではなく、host.portal
//     (この app 専用の portal 要素) に `renderPortal()` で描画する (設計書 §3.5)。
//   - a11y を新規実装: role="dialog" + aria-modal + aria-labelledby/describedby、
//     開いたらフォーカスを中へ移す (下の順)、Tab/Shift+Tab の focus trap、Esc で閉じて
//     起動元へフォーカス復帰、背景を inert (付録 E)。
//   - 初期フォーカスは「既に dialog 内にフォーカスがある (アプリが開いた直後に focus() した等) なら
//     何もしない」→「[autofocus] があれば最優先」→「本文 (dialog-body) 内の最初の
//     focusable。無くて入りきらないなら、スクロールする箱 (本文。とても低い窓では root)」→「フッター (dialog-footer/actions) 内の最初の focusable」→
//     「ヘッダの ✕ (close ボタン)」→「root」の順 (focusFirstElement 参照)。
//     「DOM 順で最初の focusable」は常にヘッダの ✕ になる。開いた直後にそこへフォーカスの線が付き、
//     スクリーンリーダーが真っ先に「閉じる」を読み上げるのは、ダイアログの主目的 (本文の確認・入力・
//     アクション選択) と噛み合わない (App-E #4、App-D の報告)。
//     DialogProps.initialFocus は新設しない — autofocus 属性で表現できるため、canon 1 つの
//     方針を維持する (createFocusWhen は廃止、設計書 §77)。
//
// 使い方:
//   置く: createApp('#app', { dlg: createDialog({ title }, (s) => 本文) }, …)   render では呼ばない (画面に場所が無い)
//   開く・閉じる: s.dlg.open = true / false   読む: s.dlg.open
//   開くボタンはアプリが書く: uiButton({ onclick: () => { s.dlg.open = true; } }, '開く')
//   (部品は開くボタンを持たない。設計書 §77)
//   アプリが値を持つ: createDialog({ title, open: (s) => s.show, onOpenChange: (next) => { app.show = next; } }, 本文)
// 描くたびの仕事 (指定と子を今の値にする・開く/閉じるの始まり) は renderPortal で行う。renderPortal は
// アプリが描くたびに、登録された全部の部品について呼ばれるので、render の中で呼ばれなくても動く
// (設計書 §77)。
//
// 開閉と動き (設計書 §85): 閉じた dialog も文書に残し (inert)、隠すのはブラウザに任せる
// (CSS の transition と display の allow-discrete)。開閉の処理 (背景の inert・初期フォーカス・戻り先・Esc) は、
// state が変わった描画で済ませ、動きの終わりを待たない。動きの終わりを待つ処理と、時間切れの保険は無い。
// ほかの dialog・menu・popover と重なったときの前後とキー (Escape・Tab) は、開いた順の列が決める (internal/layerStack.ts)。
// ネイティブの <dialog>.showModal() は使わない: モーダルの dialog の外は操作できなくなり、dialog の中から開いた
// menu (同じ portal の dialog の外に描く) が押せなくなる (topLayer.ts、Chromium と WebKit で確認)。

import { bakedDevMode, isDevMode } from '../devMode.js';
import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, createPartValue } from './internal/component.js';
import { BASE_Z, focusBack, isStuck, type Layer, pushLayer, removeLayer } from './internal/layerStack.js';
import { button, div, span } from './internal/tags.js';

/** 利用者が dialog を開いた・閉じたときに使ったもの (`onOpenChange` の `detail.reason`。アプリが変えたときは `'api'`) */
type DialogReason = 'close-button' | 'escape' | 'overlay';

export interface DialogProps {
  title?: string;
  /** フッターに並べるボタン等 */
  actions?: RicNode[];
  /** 開いているか */
  open?: boolean;
  /**
   * 開閉が変わったときに呼ばれる。`detail.reason` は何で変わったか: `'close-button'` (✕) / `'escape'` /
   * `'overlay'` (幕)。アプリが `s.dlg.open = …` で変えたときは `'api'`
   */
  onOpenChange?: (next: boolean, detail: { reason: 'close-button' | 'escape' | 'overlay' | 'api' }) => void;
  /** ダイアログ幅 (px 数値 or 任意の CSS 長さ文字列)。渡すとその幅 (画面の 90% まで)。省略時は中身の幅 (min(22em, 90vw) 〜 min(60ch, 90vw))。 */
  width?: number | string;
  // パイロット移行の報告 #4 で追加。
  /**
   * 閉じたときにフォーカスを戻す先。省略すると、開く直前にフォーカスのあった要素へ戻す。
   * フォーカスを受けない要素 (span など) から開くと、開く直前にたまたま触っていた無関係な要素へ
   * 戻ってしまう。`false` なら戻さない。`Element` なら、その要素へ戻す。
   * 要素は、その時だけのもの: 次に閉じるときに 1 回使って忘れる (開くときに一緒に渡す)。`false` は残る。
   * 渡した要素が文書から外れていたら、省略したときと同じ。
   */
  returnFocus?: false | Element;
  /** ✕ ボタンの読み上げ名 (aria-label)。既定は `'Close'`。アプリの言語で渡す (`'閉じる'`) */
  closeLabel?: string;
}

export interface DialogInstance extends Component<DialogProps, RicNode> {
}

let nextDialogId = 0;

// Tab で止まりうる物。操作できない物 (disabled。<fieldset disabled> の中も :disabled に当たる・inert) は除く
const FOCUSABLE_SELECTOR =
  ':is(a[href], button, textarea, input, select, summary, iframe, [contenteditable], [tabindex]):not(:disabled, [inert], [inert] *)';

// 可視要素フィルタ (§14 追補): 操作できない物は上のセレクタで除いてあるが、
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

// 同じ組のラジオ。ブラウザの Tab は、組の中では 1 か所 (選んである物) にだけ止まる
const sameRadios = (a: Element | null, b: Element): boolean => {
  const [x, y] = [a as HTMLInputElement, b as HTMLInputElement];
  return x?.type === 'radio' && y.type === 'radio' && !!x.name && x.name === y.name && x.form === y.form;
};

const getFocusables = (root: Element): HTMLElement[] => {
  // tabindex="-1" の物 (menu の項目・tabs の選ばれていないタブ) は、ここで除く。contenteditable は、Tab で止まるのに
  // tabIndex が -1 のブラウザがあるので、属性で見る
  const all = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el, _, every) => (el.tabIndex >= 0 || (el.isContentEditable && !el.hasAttribute('tabindex'))) && !every.some((o) => o !== el && (o as HTMLInputElement).checked && sameRadios(o, el)),
  );
  return hasLayoutEngine(root.ownerDocument) ? all.filter(isVisible) : all;
};

// 背景を操作できなくする (inert)。dialog が重なっている間は、要素ごとに、いくつの dialog が inert にしているかを数え、
// 最後の 1 つが閉じたときに外す (閉じる順は、開いた順の逆とは限らない)。
const inertCount = new WeakMap<Element, number>();

// フォーカスの戻り先 (パイロット移行の報告 #4、設計書 §70.3)。`returnFocus` が:
//   - `false`   … 戻さない (設定なので、閉じたあとも残る)
//   - `Element` … その要素へ戻す。次に閉じるときに 1 回使って忘れる。文書から外れていたら使わない
//   - 未指定     … 開く直前にフォーカスのあった要素へ戻す (APG どおり)
// 決めるのは閉じるとき (leave)。戻すのは、フォーカスが dialog の中か <body> にあるときだけ (ネイティブの
// popover と同じ。閉じる前にアプリが別の場所へフォーカスを移していたら、それを奪わない)。一緒に閉じた部品が戻せずに
// 残したフォーカス (layerStack.ts の stuck) は、dialog の中にある物と同じに扱う。

/**
 * モーダルダイアログを作る。状態を持つため、state の 1 段目に置く。画面に場所が無いので render では呼ばない。
 *   createApp('#app', { dlg: createDialog({ title: 'Confirm' }, 'Really?') }, (s) =>
 *     uiButton({ onclick: () => { s.dlg.open = true; } }, 'Delete'))
 *   開く・閉じる: s.dlg.open = true / false
 */
export const createDialog: (...args: CreateArgs<DialogProps, RicNode>) => DialogInstance = (...args: unknown[]) => {
  const id = ++nextDialogId;
  const dialogRoleAttr = `ricdom-dialog-${id}`;
  const titleId = `ricdom-dialog-title-${id}`;
  const bodyId = `ricdom-dialog-body-${id}`;
  const guard: AttachGuard = createAttachGuard('createDialog', { topLayer: true, args, lazy: ['children'] });
  const openValue = createPartValue(guard, 'open', () => false)();

  // entered: 開く処理 (背景の inert・初期フォーカス) を済ませたか。openValue との差を renderPortal で見て、
  // 開く・閉じるの処理をする。状態を部品が持つときも、アプリが持つときも、同じ 1 本の経路を通る。
  let entered = false;
  let returnFocusLast: false | Element | undefined;
  let inertedSiblings: Element[] = [];

  const getDialogRootEl = (): HTMLElement | null => (typeof document === 'undefined' ? null : document.querySelector(`[data-ricdom-dialog-id="${dialogRoleAttr}"]`));

  const setInert = (on: boolean): void => {
    if (!guard.host) return;
    if (on) {
      const parent = guard.host.portal.parentElement;
      if (!parent) return;
      // 足していく: 閉じている途中で開き直したとき、前に inert にした要素を忘れると戻せなくなる
      for (const el of Array.from(parent.children)) {
        const n = inertCount.get(el) ?? 0;
        // n が 0 で inert な要素は、アプリが inert にした物。触らない
        if (el === guard.host.portal || inertedSiblings.includes(el) || (!n && (el as HTMLElement).inert)) continue;
        (el as HTMLElement).inert = true;
        inertCount.set(el, n + 1);
        inertedSiblings.push(el);
      }
    } else {
      for (const el of inertedSiblings) {
        const n = inertCount.get(el)! - 1;
        inertCount.set(el, n);
        if (!n) (el as HTMLElement).inert = false;
      }
      inertedSiblings = [];
    }
  };

  // 本文が入りきらず (スクロールし)、中に Tab で止まる物が無い間は、本文の箱を Tab で止まるようにする: キーボードで読み進められる
  // ようにするため (フッターのボタンの上で矢印キーや PageDown を押しても、本文は動かない)。中身はいつでも変わるので、開いたときと
  // Tab を押したときに決め直す
  const bodyBox = (): HTMLElement | null => {
    const el = getDialogRootEl()?.querySelector<HTMLElement>(`#${bodyId}`) ?? null;
    if (el && el.scrollHeight > el.clientHeight && !getFocusables(el).length) el.tabIndex = 0;
    else el?.removeAttribute('tabindex');
    return el;
  };

  const focusFirstElement = (): void => {
    const root = getDialogRootEl();
    if (!root) return;
    // 既に dialog 内にフォーカスがある (consumer が open 直後の
    // render で focus 済み) なら尊重して何もしない (#12)。`active === root` は root 自身
    // へのフォールバック focus 状態 (このメソッドが前回、focusables が空で root.focus() した
    // 結果) なので「dialog 内にフォーカスがある」とはみなさず、続けて最初の要素へ移す —
    // そうしないと (今回 focusables が非空になっていても) 一生 root に留まってしまう。
    const active = document.activeElement;
    const bodyEl = bodyBox();
    if (active && active !== root && root.contains(active)) return;
    // 前に開いたときのスクロールの続きからではなく、始まりから見せる
    for (const box of [root, bodyEl]) if (box) box.scrollTop = box.scrollLeft = 0;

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

    // 初期フォーカス優先順位 (App-E #4): 本文 (の中の物。無くてスクロールするなら、スクロールする箱) → フッター → ヘッダの ✕ → root。
    // ダイアログの主目的である本文の操作を優先する (理由はファイル先頭)。Tab で回る順は
    // DOM 順 (allFocusables = [close, body..., footer...]) のまま。
    const bodyFirst = bodyEl?.hasAttribute('tabindex') ? bodyEl : bodyEl && getFocusables(bodyEl)[0];
    if (bodyFirst) {
      bodyFirst.focus();
      return;
    }
    // とても低い窓では、本文ではなく dialog の全体がスクロールする (cssTemplates.ts の max-height: 20em)。フッターのボタンへ移すと、
    // ブラウザがそこまでスクロールして、題名が見えなくなる
    if (root.scrollHeight > root.clientHeight) {
      root.focus();
      return;
    }
    // 自分の子だけを見る: アプリが本文や見出しの中の要素に、同じクラスを付けていることがある
    const footerEl = root.querySelector<HTMLElement>(':scope > .ric-dialog__footer');
    const footerFirst = footerEl ? getFocusables(footerEl)[0] : undefined;
    if (footerFirst) {
      footerFirst.focus();
      return;
    }
    const closeEl = root.querySelector<HTMLElement>(':scope > .ric-dialog__header > .ric-dialog__close');
    (closeEl ?? root).focus();
  };

  // 開く: 開く直前にフォーカスのあった要素を覚え、描き終わったら背景を inert にして、本文へフォーカスを移す。
  // 「描き終わったら」は、この描画の DOM の反映のあと (renderPortal は描画の途中で呼ばれる)。開く動きは待たない:
  // 開いた要素は最初のフレームから表示されている (display は allow-discrete で、開くときは始めに切り替わる)。
  const enter = (): void => {
    if (typeof document === 'undefined') return;
    const active = document.activeElement as HTMLElement | null;
    // フォーカスが dialog の中に残っていれば (閉じたときに戻す先が無かった)、その要素は戻り先にしない
    if (!getDialogRootEl()?.contains(active)) layer.returnTo = active;
    entered = true;
    queueMicrotask(() => {
      if (!entered) return;
      setInert(true);
      focusFirstElement();
    });
  };
  // 閉じる: その場で背景の inert を外し、フォーカスを戻す。閉じる動きのあいだ、dialog は inert で操作できない。
  const leave = (): void => {
    entered = false;
    setInert(false);
    // 戻り先は、閉じるときに決める: 渡された要素が文書にあればそこ、無ければ開く直前にフォーカスのあった要素。
    // (渡された要素が、開いている間に消えることがある。開いたあとで渡されることもある)
    const given = returnFocusLast;
    const target = given === false ? null : given?.isConnected ? (given as HTMLElement) : layer.returnTo?.isConnected ? layer.returnTo : null;
    const active = typeof document === 'undefined' ? null : document.activeElement;
    const focusInside = !active || active === document.body || isStuck(active) || !!getDialogRootEl()?.contains(active);
    if (focusInside && given !== false) focusBack(layer, target);
    // 戻せなかったとき (戻す先が無い・フォーカスを受けない要素だった) も、閉じた dialog の中にフォーカスは残らない:
    // この描画で dialog に inert が付き、描画が終わったところで app.ts が中のフォーカスを外す (dom.ts の takeInerted)
    layer.returnTo = target;
    removeLayer(layer); // この dialog の中から開いた物がまだ開いていれば、戻り先 (returnTo) を引き継ぐ
    layer.returnTo = null;
    // 戻り先に渡された要素は、この 1 回で使い切る (次に開くときまで残さない)。false と関数は残る
    if (typeof guard.props.returnFocus === 'object') delete guard.props.returnFocus;
  };

  const requestClose = (reason: DialogReason): void => {
    if (openValue.get()) openValue.change(false, { reason });
  };

  const layer: Layer = {
    el: getDialogRootEl,
    host: () => guard.host,
    onKey: (ev) => {
      if (ev.key === 'Escape') requestClose('escape');
    },
    // Tab は、この dialog と、その前に開いた menu・popover の中を回る (開いた順につないだ輪)。同じ部品の中に次が
    // あるうちはブラウザに任せ、端まで来たら、次の部品の端へ移す
    onTab: (ev, inside) => {
      bodyBox();
      const groups = inside.map(getFocusables);
      const active = document.activeElement;
      const here = inside.findIndex((el) => el.contains(active));
      const ahead = ev.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
      if (here >= 0 && groups[here]!.some((el) => active!.compareDocumentPosition(el) & ahead && !sameRadios(active, el))) return;
      ev.preventDefault();
      const count = groups.length;
      for (let i = 1; i <= count; i++) {
        const group = groups[ev.shiftKey ? (Math.max(here, 0) - i + count) % count : (here + i) % count]!;
        if (group.length) return group[ev.shiftKey ? group.length - 1 : 0]!.focus();
      }
      inside[0]?.focus(); // Tab で止まる物が 1 つも無い: dialog 自身
    },
    returnTo: null, // 開く直前にフォーカスのあった要素
    z: BASE_Z,
  };

  // 画面に場所が無い (本体は portal に出る)。描く関数の代わりに、代わりにどう書くかを渡す
  const inst = guard.part<DialogInstance, DialogProps>(
    (bakedDevMode ?? isDevMode()) && { title: 'any', actions: 'array', open: 'boolean', onOpenChange: 'function', width: 'any', returnFocus: 'any', closeLabel: 'string', children: 'any' },
    (bakedDevMode ?? isDevMode()) && 'give its props and content when you make it, and open it with s.key.open = true from your button.',
  );

  inst.renderPortal = (): RicNode => {
    const h = guard.ensure();
    if (!h) return null;
    // 描くたびの仕事。render の中で s.dlg() が呼ばれたかどうかに関わらず、ここで行う
    const props = guard.view(h)[0] as DialogProps;
    const title = props.title ?? '';
    const actions = props.actions ?? [];
    const width = props.width;
    returnFocusLast = props.returnFocus;

    const open = openValue.get();
    if (open && !entered) enter();
    if (!open && entered) leave();
    if (open) pushLayer(layer);

    // 閉じていても描く。閉じた要素は inert (操作・フォーカス・読み上げの対象外) で、CSS が隠す。
    // 中身 (本文) は、初めて開いたときに作る。閉じている間は中身の関数を呼ばず、本文の箱を島にして、最後に開いていた
    // ときの中身のまま止める (閉じる動きのあいだも中身が見える)。開くと、今の state で描き直す (設計書 §85.4)
    return [
      div({
        class: `ric-dialog__overlay${open ? ' ric-dialog__overlay--open' : ''}`,
        inert: !open,
        style: { zIndex: String(layer.z) }, // 本体と同じ番号。本体のすぐ前に書くので、本体のすぐ後ろ (= 下の dialog より前) に出る
        onclick: () => requestClose('overlay'),
      }),
      div(
        {
          class: `ric-dialog${open ? ' ric-dialog--open' : ''}`,
          inert: !open,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': titleId,
          'aria-describedby': bodyId,
          tabIndex: -1,
          'data-ricdom-dialog-id': dialogRoleAttr,
          // width を渡すと、その幅ちょうど (画面の 90% まで)。CSS の幅の下限 (22em) と上限 (60ch) は、渡した幅には掛けない
          // (CSS の B 案。中身で幅が決まる既定の形の、下限と上限)
          style: { zIndex: String(layer.z), ...(width != null ? { width: `min(${typeof width === 'number' ? `${width}px` : width}, 90vw)`, minWidth: 0, maxWidth: 'none' } : {}) },
        },
        div(
          { class: 'ric-dialog__header' },
          span({ class: 'ric-dialog__title', id: titleId }, title),
          button({ type: 'button', class: 'ric-dialog__close', 'aria-label': props.closeLabel ?? 'Close', onclick: () => requestClose('close-button') }, '✕'),
        ),
        div({ class: 'ric-dialog__body', id: bodyId, ...(open ? {} : { island: true as const }) }, open ? guard.kids(h) : []),
        actions.length ? div({ class: 'ric-dialog__footer' }, actions) : null,
      ),
    ];
  };

  inst.dispose = (): void => {
    entered = false; // 置き直されたら、開く処理からやり直す。開いた描画のすぐあとの処理 (enter の microtask) も止まる
    removeLayer(layer);
    setInert(false);
    guard.dispose();
  };

  return guard.expose(inst);
};
