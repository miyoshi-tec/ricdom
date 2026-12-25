// RicDOM 2 — createApp (v1 の create_RicDOM 後継)
//
// v1 との主な相違点、および確定した仕様 (設計書 §12 参照):
//   - `createApp(target, state, render)` の 3 引数。v1 の「state の中に render を同梱する」
//     形は TS で `S` の推論が自己参照になり render 内の `s` が `any` に落ちるため、
//     render を独立した第 3 引数にした。canon は 1 つ (state 同梱オーバーロードは持たない)。
//   - target が未解決のとき: v1 の 20 秒ポーリングは持たず、`DOMContentLoaded` を 1 回だけ
//     待って再解決する。それでも無ければ console.error + 型付き NOOP。
//   - 複数 createApp() 呼び出し間での state 共有 (v1 の WeakMap 経由の shared state) は
//     持たない。1 createApp = 1 独立 state。設計書にこの機能への言及が無いため実装しない。
//   - `render` は state の他プロパティとは別枠で管理する (v1 踏襲: 代入は同期描画、
//     Proxy の 1 段目/2 段目追跡ルールの対象外)。

import type { App, CreateAppOptions, Host, RenderFn, RicElementNode, RicNode, Part } from './types.js';
import { buildDomNode, holdFocus, patchChildren, takeInerted } from './dom.js';
import { notNode, tellNoReturn } from './normalize.js';
import { createRenderScheduler } from './scheduler.js';
import { bakedDevMode, isDevMode } from './devMode.js';
import { createReactiveState, toRaw } from './reactivity.js';

// =====================================================================
// NOOP App (設計書 §3.6、v1 の NOOP_PROXY を型付きで再定義)
// =====================================================================

// ターゲットを関数にすることで apply トラップが使える (NOOP_APP() のような誤用でも壊れない)。
// モジュールスコープの単一インスタンスとして保持する (get のたびに新規生成すると
// メモリリークするため、自分自身を返す設計。v1 踏襲)。
// await が終わるように、then だけは無いことにする (NOOP を返す async 関数)。nextRender() も本物の Promise を返す。
const noopFunction = (): unknown => NOOP_INSTANCE;
const NOOP_INSTANCE: Record<PropertyKey, unknown> = new Proxy(noopFunction as unknown as Record<PropertyKey, unknown>, {
  get: (_target, prop) => (prop === 'then' ? undefined : prop === 'nextRender' ? nextTimer : NOOP_INSTANCE),
  set: () => true,
  apply: () => NOOP_INSTANCE,
  deleteProperty: () => true,
});

// 描画がもう来ないときの nextRender()。次の timer で終わらせるのは、呼び直す書き方 (描画のたびの処理) が microtask だけで
// 回り続けて、ページを止めないため
const nextTimer = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

// 実体は v1 と同じ universal proxy。throw しない・グルーコードを連鎖破壊しない、という
// v1 の哲学 A9 を型安全なまま継承する (設計書 §3.6 / B14)。
/**
 * 無効な target・state・render に対して返す「型付き NOOP App」。
 * 実体は何を読んでも・呼んでも自分自身を返す Proxy だが、戻り値の型は `App<S>` を満たすため、
 * 呼び出し側の TypeScript コードは分岐なしに `app.count` や `app.renderNow()` を
 * そのまま書ける (throw しない・グルーコードを連鎖破壊しない)。
 */
export const createNoopApp = <S extends object>(): App<S> => NOOP_INSTANCE as unknown as App<S>;

// =====================================================================
// target 解決
// =====================================================================

const isDomElement = (target: unknown): target is Element => typeof Element !== 'undefined' && target instanceof Element;

const resolveTargetElement = (target: string | Element): Element | null => {
  if (typeof target === 'string') return document.querySelector(target);
  if (isDomElement(target)) return target;
  return null;
};

// =====================================================================
// createApp
// =====================================================================
//
// 単一シグネチャ (canon は 1 つ、設計書 §12): render を第 3 引数として独立させることで
// `S` は `state` 引数から素直に推論され、`render` コールバック内の `s` パラメータも
// (v1 の「state に render を同梱する」形で起きていた自己参照問題無しに) 完全に型付く。
// 第 4 引数 `options` (省略可) は portal の描画先を差し替える `portalTo` のみを持つ
// (設計書 §3.5)。

/**
 * RicDOM アプリを作成し、target 要素へ同期的に初回描画する。
 *   createApp('#app', { count: 0 }, (s) => div(s.count))
 */
export const createApp = <S extends object>(
  target: string | Element,
  state: S,
  render: RenderFn<S>,
  options?: CreateAppOptions,
): App<S> => createAppImpl(target, state, render, options);

const createAppImpl = <S extends object>(
  target: string | Element,
  state: S,
  render: RenderFn<S>,
  options: CreateAppOptions | undefined,
): App<S> => {
  // ── 引数バリデーション (throw しない: console.error + NOOP App、設計書 §3.6) ──
  if (typeof target !== 'string' && !isDomElement(target)) {
    console.error(
      'ricdom: the first argument of createApp must be a CSS selector string or a DOM element.\n' +
        "Example: createApp('#app', { count: 0 }, (s) => ({ tag: 'div', children: [s.count] }))",
    );
    return createNoopApp<S>();
  }

  if (state === null || typeof state !== 'object') {
    console.error('ricdom: the second argument of createApp (state) must be an object.');
    return createNoopApp<S>();
  }

  if (typeof render !== 'function') {
    console.error(
      'ricdom: the third argument of createApp (render) must be a function.\n' +
        "Example: createApp('#app', { count: 0 }, (s) => ({ tag: 'div', children: [s.count] }))",
    );
    return createNoopApp<S>();
  }

  // options: 知らない名前と、違う形の値を、黙って無視しない (2.0.0-alpha.45、設計書 §70.12)。
  // 前の版の `setup` を渡したままだと、呼ばれないだけで何も出なかった。開発時に知らせる。
  // 式の形で書く: `if (定数) { for … }` の形は、esbuild が条件を false に畳んでも中身を消さない (実測)。
  (bakedDevMode ?? isDevMode()) &&
    Object.keys(options ?? {}).forEach((key) => {
      if (key !== 'portalTo') console.warn(`ricdom: createApp has no option "${key}". Available: portalTo`);
    });
  // portalTo は要素だけ (セレクタの文字列は受けない)。違うものは、知らせて、自動の置き場所を使う
  if (options?.portalTo !== undefined && !isDomElement(options.portalTo)) {
    console.error('ricdom: options.portalTo must be a DOM element.');
    options = undefined;
  }

  const targetEl = resolveTargetElement(target);
  // `<head>` 内 script などで body がまだパースされていない間 (readyState が 'loading') だけは、見つからなくても
  // アプリを作り、DOMContentLoaded を 1 回だけ待って探し直す (startApp の終わり。v1 の 20 秒ポーリングは持たない、設計書 §12)。
  if (!targetEl && document.readyState !== 'loading') {
    console.error(`ricdom: target "${String(target)}" was not found.`);
    return createNoopApp<S>();
  }
  return startApp<S>(target, targetEl, state, render, options);
};

// =====================================================================
// アプリの本体
// =====================================================================

// portal の描画先を自前生成する場合、target 直下の末尾に置く「島」の目印ノード
// (設計書 §3.5)。island: true なので子孫は build/patch されず、portal 要素自身の
// 中身は下記の portal 専用パッチサイクルが別途管理する。
//
// `key` を固定値で持たせるのが重要: render() のトップレベルが null/false 等の
// invisible を返す render とそうでない render が交互に起きると、
// normalizeChildren が invisible を除去した結果 [mainTree, PORTAL_SENTINEL] の
// 「配列上のインデックス」が render ごとに 0 だったり 1 だったりズレる
// (invisible な render では portal がインデックス 0 に繰り上がる)。key が無いと
// position-based reconciliation はこのインデックスの主だけを見て「型が変わった」と
// 誤判定し、portal の実 DOM ノードを破棄して新しい要素を作ってしまう
// (キャッシュ済みの portal 要素参照が指す DOM ノードが浮遊し、以後の portal
// パッチが実際には画面に繋がっていないノードに対して行われる、という実害のあるバグ
// だった。実装中に発見・修正)。key を持たせることで key-based reconciliation
// (dom.ts の patchChildrenByKey) が使われ、位置に関係なく同一の DOM ノードが
// 常に再利用されることを保証する。
const PORTAL_SENTINEL: RicElementNode = {
  tag: 'div',
  island: true,
  key: '__ricdom_portal__',
  'data-ricdom-role': 'portal',
} as RicElementNode;

const isPortalSentinelEl = (el: Element): boolean => el.getAttribute('data-ricdom-role') === 'portal';

// 開発用: 描いている間の代入が、100 回の描画で続けてあったら、1 回知らせる。代入は、同じ値でも次の描画を頼むので、
// render の中の代入 (`s.sorted = [...s.items].sort()` など) があると、描画が終わらない。画面は正しく見えるので、知らせが
// 無いと気づけない。知らせるだけで、描画は止めない。何回かで落ち着く代入 (大きさを測って直すなど) は数え直しになる。
// render の外でも代入があった描画は数えない (元の値が毎フレーム変わり、render がそれに合わせて書き直すのは、終わる書き方)。
// ファイルの先頭の段に置き、呼ぶ側で __RICDOM_DEV__ を直接見るのは、本番用に残さないため (devMode.ts の決まり)。
const watchLoop = (drawing: () => boolean, scheduleRender: () => void): { next: () => void; change: () => void } => {
  let count = 0;
  let inside = false;
  let outside = false;
  return {
    /** 描き始めるとき */
    next: () => {
      if (!inside) count = 0;
      else if (!outside) count++;
      inside = outside = false;
    },
    /** state に代入されたとき */
    change: () => {
      if (!drawing()) outside = true;
      else {
        inside = true;
        if (count === 100) {
          count++; // 1 つの続きで 1 回だけ
          console.warn('ricdom: render assigns to the state in every drawing, so the page is drawn again without end. Compute the value in a const, or assign in an event handler. The stack of this message shows the line.');
        }
      }
      scheduleRender();
    },
  };
};

// 片付けの終わっていないアプリの、マウント先 → 片付けのあとに描き始めるアプリ (2.0.0-alpha.56)。描画の途中に
// unmount() して、その場で同じ要素に createApp() すると、古いアプリはまだ描いている途中で、テーマも部品も付いている。
// 新しいアプリはここに並び、古いアプリの片付けが終わってから描き始める。古いアプリは、自分が描いた物だけを消す。
const leaving = new WeakMap<Element, (() => void)[]>();

// マウント先が見つかっていても (found)、まだ無くても、作る物は同じ。まだ無いアプリは「描き始める前」のまま待つので、
// ハンドルの意味 (render の差し替え・予約名・unmount・nextRender・1 段目の追跡) は、描かれたアプリと同じになる。
const startApp = <S extends object>(
  selector: string | Element,
  found: Element | null,
  state: S,
  initialRender: RenderFn<S>,
  options: CreateAppOptions | undefined,
): App<S> => {
  // unmount の段階: 0 = 動いている (描き始める前も)、1 = unmount() が呼ばれたが、描画の途中なのでまだ片付けていない、
  // 2 = 片付けた、3 = 待っても target が見つからなかった (ハンドルは NOOP になる)
  let gone = 0;
  let currentRenderFn: RenderFn<S> = initialRender;
  const refsMap = new Map<string, Element>();
  const registeredParts = new Set<Part>();
  const portalNumbers = new WeakMap<Part, number>(); // 浮かぶ部品の要素の key (collectPortalChildren)
  let portalCount = 0;

  // portal の描画先 (設計書 §3.5)。`portalTo` 指定時はそれを直接使う (target の子として
  // 管理しない = target 側の children 配列には登場しない)。省略時は target 直下の末尾に
  // 自前生成し、target の子要素リストの一部として (末尾固定の島として) 管理する。
  const ownPortal = options?.portalTo === undefined;
  let portalEl: Element | null = options?.portalTo ?? null;
  // portalTo の要素には、もとの中身や、他のアプリが描いた物があってよい。要素の中に、このアプリ専用の
  // 入れ物を 1 つ足して、そこへ描く (2.0.0-alpha.45、設計書 §70.7)。以前は要素の直下に位置で照合して
  // 描いていたので、もとの中身をアプリの物と取り違えて、何も描かれなかった。
  // 入れ物は箱を作らない (display: contents) ので、置き方は、要素の直下に描いたときと同じ。
  // 部品に渡す host.portal は、portalTo の要素のまま (dialog は、その兄弟を操作できなくする)。
  let portalBox: Element | null = null;
  // マウント先と、このアプリが描く場所 (host.roots = マウント先と、portalTo の入れ物。自前の portal はマウント先の中にあるので、
  // マウント先だけで足りる)。入れ物と下の touchstart の受け手も含めて、mount (この関数の終わり) で決まり、それまで roots は空
  let targetEl: Element;
  const roots: Element[] = [];
  // iOS の Safari は、触れた要素か祖先に touchstart の受け手が無いと :active を付けない (公開されている資料による。
  // iOS では確かめていない)。押している間の見た目 (ricdom-ui の 1px 沈む決まり、アプリの :active) が指でも出るように、
  // このアプリの描く場所に何もしない受け手を置く (2.0.0-alpha.55、オーナー決定。設計書 §87)。passive (スクロールを
  // 待たせない)、document には置かない (同じページのほかのアプリに関わらない)、unmount で外す。ricdom-ui を使わない
  // アプリにも置く: ui には、どのアプリも必ず通る「アプリごとの始まりと終わり」が無い (部品を登録しないアプリもある)。
  const touchNoop = (): void => {};

  // 「target 直下の children 配列」としての prev/next。ownPortal のときは
  // [mainTree, PORTAL_SENTINEL] の 2 要素、そうでなければ [mainTree] の 1 要素として扱う。
  // これにより既存の position/key-based reconciliation (dom.ts) をそのまま再利用でき、
  // portal 用の特別なパッチ経路を dom.ts 側に持たせる必要が無い。
  let prevTargetChildren: RicNode[] = [];
  let prevPortalChildren: RicNode[] = [];
  let isFirstRender = true;
  let isStarted = false; // 最初の state にある部品を登録したか (最初の描画の始めに登録する)

  // nextRender() 用の保留 Promise (呼ばれるまで作らない、v1 踏襲)
  let pendingResolve: (() => void) | null = null;
  let pendingPromise: Promise<void> | null = null;
  const endWaiting = (): void => {
    pendingResolve?.();
    pendingResolve = null;
    pendingPromise = null;
  };

  // 2.0.0-alpha.2: portal 内 ref の 1 render 遅れ修正 (パイロット第 2 号の報告)。
  // 単一 root ではなく target + (portalTo 指定時のみ) 外部 portal を両方集める —
  // 呼び出しタイミングを doRender 内で portal パッチの「後」に動かすのと対 (下記)。
  // ownPortal のときは portalEl が targetEl の子孫なので targetEl 側の
  // querySelectorAll だけで portal 内の ref も一緒に拾える (二重登録の心配は無い、
  // Map への set は同じ要素なら同じ結果)。
  // portalTo のときは、要素全体ではなく、このアプリの入れ物の中だけを探す (同じ要素に描くほかのアプリの ref を拾わない)。
  const registerRefs = (): void => {
    refsMap.clear();
    for (const root of roots) {
      for (const node of root.querySelectorAll<HTMLElement>('[data-ricdom-ref]')) {
        const name = node.dataset.ricdomRef;
        if (name) refsMap.set(name, node);
      }
    }
  };

  // 登録済み part から今フレームの portal 内容を集める (v1 の _page_portal_queue.drain 後継、
  // ただし push キューではなく「毎 render 時に現在の内容を尋ねる」プル方式。
  // page への依存が無いので「drain されず溜まり続ける」silent failure が構造的に起きない)。
  // 部品ごとの要素には key を付ける (2.0.0-alpha.53)。位置で比べると、前の部品の要素の数が変わったとき
  // (toast を出す・部品を入れ替える)、後ろの部品が別の部品の要素から描き直され、開いた dialog の入力中の文字と
  // フォーカスが消えた。key は、部品ごとの番号と、部品が返した要素の順番。
  const collectPortalChildren = (): RicNode[] => {
    const out: RicNode[] = [];
    for (const part of registeredParts) {
      if (gone) break; // unmount() のあとは、アプリの関数を呼ばない
      if (typeof part.renderPortal !== 'function') continue;
      let no = portalNumbers.get(part);
      if (no === undefined) portalNumbers.set(part, (no = ++portalCount));
      [part.renderPortal()].flat(Infinity as 1).forEach((node, i) => {
        out.push(node && typeof node === 'object' && 'tag' in node ? { ...node, key: `ricdom-part-${no}-${i}` } : node);
      });
    }
    return out;
  };

  // render 関数と、浮かぶ部品の中身 (renderPortal) を描いている間だけ true (部品が「描く」と「変える」を見分ける)。
  // 浮かぶ部品の中身の中で呼ばれた部品も「描く」(2.0.0-alpha.53。alpha.48〜52 は render 関数の間だけで、
  // dialog の中身に入れた tabs などが「render の外で変える」呼び方として扱われ、描かれなかった)
  let isRendering = false;
  let loop: ReturnType<typeof watchLoop> | undefined; // 開発用
  // 1 回の描画 (render 関数 → target の patch → portal の patch → フォーカス → refs)。入口は下の doRender だけ
  const drawOnce = (): void => {
    if (gone) return;
    if (!isStarted) {
      isStarted = true;
      registerInitialParts();
      if (gone) return; // 部品の登録の中 (テーマの palette の関数など) で unmount() が呼ばれた
    }

    if (typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : isDevMode()) loop?.next();
    isRendering = true;
    let nextTree: RicNode;
    try { nextTree = currentRenderFn(appHandle); } finally { isRendering = false; }
    if (gone) return; // render の中で unmount() が呼ばれた。返した木は描かない
    // 条件を直接書くのは、tellNoReturn の本体を本番用に残さないため (tags.ts の createTag と同じ)
    if (typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : isDevMode()) {
      if (nextTree === undefined) tellNoReturn(currentRenderFn);
      notNode(nextTree, '');
    }
    const nextTargetChildren: RicNode[] = ownPortal ? [nextTree, PORTAL_SENTINEL] : [nextTree];

    if (isFirstRender) {
      targetEl.innerHTML = ''; // 初回のみ target 内の既存内容を丸ごと引き取る (v1 踏襲)
      isFirstRender = false;
    }
    // 描き直しの前後でキーボードのフォーカスを保つ (2.0.0-alpha.38、設計書 §57、App-B の報告)。
    // keyed の子の並べ替えは要素を insertBefore で移す (dom.ts)。ブラウザは、フォーカスのある要素
    // (またはその祖先) が移されるとフォーカスを外すので、行を並べ替えるだけでフォーカスが <body> に
    // 落ちていた (行の「…」メニューで「ピン留め」を選んだ後など)。描き直しの前の要素を覚えておき、
    // 下の patch の後で戻す。
    const focusedBefore = document.activeElement as HTMLElement | null;
    holdFocus(focusedBefore); // 編集中ガードに「戻る予定の要素」を伝える (dom.ts)
    patchChildren(prevTargetChildren, nextTargetChildren, targetEl);
    prevTargetChildren = nextTargetChildren;

    if (ownPortal && portalEl === null) {
      // PORTAL_SENTINEL に対応する実 DOM 要素を 1 度だけ特定してキャッシュする
      // (以後は同じ島ノードが使い回されるので再検索不要)。
      for (const child of targetEl.children) {
        if (isPortalSentinelEl(child)) {
          portalEl = child;
          break;
        }
      }
      flushPendingAttach(); // portal 確定前に置かれた部品があれば、ここで初めて attach する
    }

    if (portalEl) {
      let nextPortalChildren: RicNode[];
      isRendering = true;
      try { nextPortalChildren = collectPortalChildren(); } finally { isRendering = false; }
      patchChildren(prevPortalChildren, nextPortalChildren, portalBox ?? portalEl);
      prevPortalChildren = nextPortalChildren;
    }

    // フォーカスを戻すのは、次の 3 つがすべて成り立つときだけ:
    //   - いまフォーカスが <body> に落ちている (描き直しの中で、アプリや部品が意図して別の要素へ
    //     フォーカスを移した場合は、そちらを尊重する)
    //   - 描き直しの前は、<body> 以外の要素にあった
    //   - その要素がまだ文書の中にある (描き直しで消えた要素には戻さない)
    // preventScroll: 戻すだけなので、ページを動かさない。入力欄の文字の選択位置は要素が覚えている。
    holdFocus(null);
    if (focusedBefore && focusedBefore !== document.activeElement && document.activeElement === document.body && focusedBefore.isConnected) {
      focusedBefore.focus({ preventScroll: true });
    }

    // registerRefs は portal パッチの「後」に呼ぶ (2.0.0-alpha.2 修正)。旧実装は
    // target パッチ直後・portal パッチ前に呼んでいたため、dialog 等 portal 内の
    // `ref` は当該 render の DOM にはまだ反映されておらず、次の render まで
    // `app.refs.get()` で取れなかった (パイロット第 2 号の報告、コアのバグ)。
    registerRefs();

    endWaiting();

    // この描画で inert を付けた要素の中にフォーカスがあれば外す (2.0.0-alpha.54、dom.ts の takeInerted の
    // 定義直前のコメント)。ブラウザが次のフレームですることを、次の描画より前にする。
    // 置き場所は 1 回の描画の最後: blur の処理は、描き終えたページと、この描画で付けた関数で走る。そこから
    // アプリが renderNow() を呼んでも、下の doRender が、この描画のあとに回す。上のフォーカスを戻す処理より後にする:
    // 戻す処理は、描き直しで外れたフォーカスを元の要素へ戻すもの。
    // 先に外すと、外した欄へ戻そうとして無駄な focus() を呼ぶ (inert の中なので戻らない)。最後に確かめれば、
    // 戻す処理が何をしても、inert の中にフォーカスは残らない。
    const active = document.activeElement as HTMLElement | null;
    if (takeInerted().some((el) => el.contains(active))) active!.blur();
  };

  // 描画の中で描画しない (2.0.0-alpha.54、設計書 §85.5)。描画の途中で部品がフォーカスを動かすと (dialog を閉じて
  // 開いたボタンへ戻す、閉じた中身のフォーカスを外す)、blur / focus の処理がその場で同期に走る。そこからアプリが
  // renderNow() を呼ぶと、描きかけの木の上で描画が入れ子に走り、外側の描画が古い木を「前の木」として覚えて、DOM と
  // state が食い違った。そこで、描画の途中に呼ばれた描画 (renderNow・render の差し替え) はその場では描かず印だけ付け、
  // 描画が終わった直後にもう一度描く。予約した描画 (scheduler) は rAF / setTimeout から来るので、描画の途中には来ない。
  // 続けて描くのは 10 回まで: 描くたびに描画の中から renderNow() が呼ばれ続ける (render 関数の中で renderNow() を
  // 呼ぶなど) と終わらないので、残りは次のフレームに回し、開発用のビルドで知らせる。止めずに次のフレームへ回すのは、
  // 頼まれた描画を捨てないため (次のフレームでまた最大 10 回描く。フレームの間に画面が更新されるので、固まらない)。
  // alpha.53 までは、入れ子に描き、終わらないときはスタックが尽きて例外になっていた。
  //
  // 描画の途中の unmount() も同じ (2.0.0-alpha.56): その場では印 (gone = 1) だけ付け、描画が終わったところ
  // (例外で終わっても) で片付ける。その場で片付けていたときは、描画の残りが、描いた物・リスナー・テーマの属性を
  // もう一度付けて、そのまま残った。最初の描画が始まるまでも、描画の途中と同じに扱う (true から始める)。
  let drawing = true;
  let drawAgain = false;
  const doRender = (): void => {
    if (drawing) {
      drawAgain = true;
      return;
    }
    drawing = true;
    try {
      let count = 0;
      do {
        drawAgain = false;
        drawOnce();
      } while (drawAgain && !gone && ++count < 10);
    } finally {
      drawing = false;
      if (gone === 1) tearDown();
    }
    if (drawAgain && !gone) {
      drawAgain = false;
      (bakedDevMode ?? isDevMode()) && console.warn('ricdom: renderNow() was called during every drawing 10 times in a row. The next drawing waits for the next frame. Do not call renderNow() in render.');
      scheduleRender();
    }
  };

  const { scheduleRender, cancelPending } = createRenderScheduler(() => {
    if (!gone) doRender();
  });

  // state 本体は浅い Proxy でラップする (設計書 §3.3)。render はここには含まれない
  // (render/renderNow/nextRender/unmount/refs は下の予約キー経由で appHandle が扱う)。
  const reactiveState = createReactiveState(state as unknown as Record<string, unknown>, (typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : isDevMode()) ? (loop = watchLoop(() => isRendering, scheduleRender)).change : scheduleRender);

  // ── API 実装 ──────────────────────────────────────────────

  const apiRenderNow = (): void => {
    if (gone) return;
    cancelPending(); // 保留中の rAF/バックストップを解除し、二重描画を防ぐ (v1 踏襲)
    doRender();
  };

  // 予約が無いときに呼ぶと、次の描画まで待つ (描画のたびに呼び直して「描画のあとの処理」に使えるように、すぐには
  // 終わらせない)。unmount のあとは描画が来ないので、待っているものも、あとから呼んだものも終わらせる。
  const apiNextRender = (): Promise<void> => {
    if (gone > 1) return nextTimer();
    if (!pendingPromise) {
      pendingPromise = new Promise<void>((resolve) => {
        pendingResolve = resolve;
      });
    }
    return pendingPromise;
  };

  // 部品の登録 (設計書 §70)。state の 1 段目に置かれた部品に、host ({ notify, portal, roots, app, rendering }) を渡す。
  // 公開の口は無い: 登録の方法は「state の 1 段目に置く」の 1 つだけ。置かれていない部品は host を
  // 受け取れないので、部品側が「初回だけ console.error して何も描画しない」ことで知らせる。
  // 部品に渡す notify。部品が深い場所に書いてから呼ぶことがある (tweakPanel のフォルダの中の値)。
  const partNotify = scheduleRender;
  const register = (part: Part): void => {
    if (gone > 1 || !isStarted) return; // 描き始める前に置いた部品は、最初の描画の始めにまとめて登録する
    if (registeredParts.has(part)) return; // 二重登録は no-op (べき等)
    registeredParts.add(part);
    if (portalEl) {
      // ふつうはここに来る: portalTo を指定したとき (最初から確定している)、最初の state に部品が
      // あったとき (createApp の終わりで portal を前倒しで作る)、初回 render のあとで置いたとき。
      const host: Host = { notify: partNotify, portal: portalEl, roots, app: appHandle, get rendering() { return isRendering; } };
      part.attach?.(host);
      // 登録直後に renderPortal() の内容を portal へ反映する (part が自分から
      // host.notify() を呼ばなくても、置いた時点の内容は次の描画で拾われる)。
      scheduleRender();
    } else {
      // 自前 portal がまだ実 DOM に解決していない (初回 render の途中) 場合のみここに来る。
      // 初回 render 直後 (flushPendingAttach) にまとめて attach する。
      pendingAttachParts.add(part);
    }
  };

  // state の 1 段目に置いた部品は、置いた時点で登録する。
  // 部品 = attach を持つ関数。キーへの代入で入れ替え、キーの削除で外す。
  // 破棄は、その部品を持つ最後のキーが無くなったときだけ (別のキーへ移しただけでは破棄しない)。
  // 代入した物がそのまま入るので、キーに入っているのは app.a で読んだ Proxy のこともある (`app.b = app.a`)。
  // 部品は元の物で覚え、元の物で比べる (src/reactivity.ts の toRaw)。
  const isPart = (v: unknown): v is Part => typeof v === 'function' && 'attach' in v;
  const dropPart = (part: unknown): void => {
    if (isPart(part) && !Object.values(state).map(toRaw).includes(part) && registeredParts.delete(part)) {
      pendingAttachParts.delete(part);
      part.dispose?.();
    }
  };

  // portal 要素の解決前に置かれた部品を保留し、初回 render 後にまとめて attach する。
  // createApp は生成時に同期で初回描画し、最初の state にある部品は portal を前倒しで作ってから
  // 登録するので、この Set に入るのは「初回の render の途中で state に置かれた部品」だけ。
  const pendingAttachParts = new Set<Part>();
  const flushPendingAttach = (): void => {
    if (pendingAttachParts.size === 0 || !portalEl) return;
    const host: Host = { notify: partNotify, portal: portalEl, roots, app: appHandle, get rendering() { return isRendering; } };
    for (const part of pendingAttachParts) part.attach?.(host);
    pendingAttachParts.clear();
  };

  const tearDown = (): void => {
    gone = 2;
    try {
      cancelPending();
      for (const part of registeredParts) part.dispose?.();
      registeredParts.clear();
      pendingAttachParts.clear();
      refsMap.clear();
      for (const el of roots) el.removeEventListener('touchstart', touchNoop);
      // 描いたものを画面から消す。残すと、開いていた dialog の幕がページを覆ったまま、閉じる手段も無くなる
      // (部品は、もう Escape もクリックも聞いていない)。portalTo の要素からは、このアプリの入れ物だけを外す。
      portalBox?.remove();
      patchChildren(prevTargetChildren, [], targetEl);
      if (isStarted && isFirstRender) targetEl.innerHTML = ''; // 最初の描画の途中だった。描き終えたときと同じく、もとの中身は残さない
    } finally {
      endWaiting();
      const next = leaving.get(targetEl);
      leaving.delete(targetEl);
      next?.forEach((start) => start());
    }
  };

  const apiUnmount = (): void => {
    if (gone) return;
    if (!roots.length) {
      // target を待っている間。まだ何も置いていないので、待つのをやめるだけでよい
      document.removeEventListener('DOMContentLoaded', look);
      gone = 2;
      return endWaiting();
    }
    gone = 1;
    if (!leaving.has(targetEl)) leaving.set(targetEl, []);
    if (!drawing) tearDown();
  };

  // ── インスタンスハンドル ────────────────────────────────────
  // state へのアクセスは reactiveState に委譲しつつ、render/renderNow/nextRender/
  // unmount/refs は per-instance の予約キーとして割り込む (v1 の instance_handle 継承)。
  const RESERVED_KEYS = new Set(['render', 'renderNow', 'nextRender', 'unmount', 'refs']);
  // state にあっても、読むと下の get が ricdom の物を返す。1 つずつ知らせる
  (bakedDevMode ?? isDevMode()) &&
    Object.keys(state).forEach((key) => {
      if (RESERVED_KEYS.has(key)) console.error(`ricdom: "${key}" in the state cannot be read: render, renderNow, nextRender, unmount and refs are reserved names. Rename the key.`);
    });

  const appHandle = new Proxy(reactiveState, {
    get(target, prop, receiver) {
      if (gone > 2) return NOOP_INSTANCE[prop];
      if (prop === 'nextRender') return apiNextRender;
      if (prop === 'render') return currentRenderFn;
      if (prop === 'renderNow') return apiRenderNow;
      if (prop === 'unmount') return apiUnmount;
      if (prop === 'refs') return refsMap;
      return Reflect.get(target, prop, receiver);
    },
    set(target, prop, value) {
      if (gone > 2) return true;
      if (prop === 'render') {
        if (typeof value === 'function') {
          currentRenderFn = value as RenderFn<S>;
          // render の (再) 設定は同期描画する (FOUC 防止、v1 の shared_proxy.render 挙動踏襲)
          doRender();
          return true;
        }
        console.error('ricdom: render must be a function.');
        return true;
      }
      if (RESERVED_KEYS.has(prop as string)) {
        console.error(`ricdom: "${String(prop)}" is a reserved name and cannot be assigned.`);
        return true;
      }
      const before = toRaw((state as Record<PropertyKey, unknown>)[prop]);
      const done = Reflect.set(target, prop, value);
      const after = toRaw((state as Record<PropertyKey, unknown>)[prop]);
      if (before !== after) {
        dropPart(before);
        if (isPart(after)) register(after);
      }
      return done;
    },
    deleteProperty(target, prop) {
      if (RESERVED_KEYS.has(prop as string)) return true; // 予約キーの削除は無視する
      const before = toRaw((state as Record<PropertyKey, unknown>)[prop]);
      const done = Reflect.deleteProperty(target, prop);
      dropPart(before);
      return done;
    },
  }) as App<S>;

  // state の 1 段目に置かれた部品を、初回 render の前に登録する (最初の drawOnce の始めに 1 回だけ呼ぶ)。
  // ownPortal は通常 PORTAL_SENTINEL 経由で初回 doRender() の中で初めて portalEl が確定する
  // (attach() もそれ以降) が、初回 render から部品を描くには、その前に portal が要る。
  // 部品があるときだけ、ここで前倒しして 1 回だけ作る (無ければ、今までどおり初回 render で作る)。
  const registerInitialParts = (): void => {
    const initialParts = Object.values(state).map(toRaw).filter(isPart);
    if (!initialParts.length) return;
    if (ownPortal && portalEl === null) {
      targetEl.innerHTML = ''; // 初回 doRender() 側の「初回だけクリア」を前倒しする
      isFirstRender = false;
      portalEl = buildDomNode(PORTAL_SENTINEL, targetEl.namespaceURI) as Element;
      targetEl.appendChild(portalEl);
      // 前倒しで作った portal を「前回の描画結果」として扱う。normalizeChildren が
      // 不可視要素を落とすので、prevChildren は正規化後 [PORTAL_SENTINEL] の 1 件になり
      // 上で appendChild した実 DOM ノードと index が一致する (key-based reconciliation が
      // 同一ノードとして再利用する)。
      prevTargetChildren = [PORTAL_SENTINEL];
    }
    initialParts.forEach(register);
  };

  // target の要素が決まったところで 1 回だけ呼ぶ。その場で同期に初回描画する (v1 踏襲)。同じ要素のアプリが
  // 片付けの途中なら、終わってから描き始める
  const mount = (el: Element): void => {
    targetEl = el;
    roots.push(el);
    if (portalEl) {
      portalBox = portalEl.appendChild(document.createElement('div'));
      portalBox.setAttribute('style', 'display:contents');
      roots.push(portalBox);
    }
    for (const root of roots) root.addEventListener('touchstart', touchNoop, { passive: true });
    const start = (): void => {
      drawing = false;
      cancelPending(); // 描き始める前の変更が予約した描画は、この最初の描画に入る
      doRender();
    };
    const queue = leaving.get(el);
    if (queue) queue.push(start);
    else start();
  };

  // DOMContentLoaded のあとで、もう一度だけ target を探す
  const look = (): void => {
    const el = resolveTargetElement(selector);
    if (el) return mount(el);
    console.error(`ricdom: target "${String(selector)}" was not found (also not after DOMContentLoaded).`);
    gone = 3;
    endWaiting();
  };

  if (found) mount(found);
  else document.addEventListener('DOMContentLoaded', look, { once: true });

  return appHandle;
};
