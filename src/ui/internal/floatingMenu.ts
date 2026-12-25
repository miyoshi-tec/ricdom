// ricdom/ui 内部 — createMenu と createPopover が共有する「基準に合わせて開く浮遊面」の本体
// (設計書 §53)。部品側に残すのは、中身と部品固有の操作 (menu の矢印キー、popover の幅) だけ。
// 開くボタンは持たない (設計書 §77): 開く入口は openAt の 1 つ。
//
// ここが持つもの:
//   - 状態: 開いている / 実測中、向き (下・上)、位置
//   - 閉じ方: close (その場で閉じる。閉じた本体は文書に残り inert、隠すのは CSS。設計書 §85)、
//     Escape と項目の選択ではフォーカスを開いた元へ戻す
//   - 外側の操作で閉じる: pointerdown (本体・openAt の基準要素の上は除く)、
//     基準要素を含む領域かページの scroll
//   - 開き方: まず非表示で仮置きして実測し、次のフレームで向きと位置を決め直す
//     (横は基準に揃えて画面内へ、縦は入らなければ反転、どちらにも入らなければ高さを制限)
//   - 外側の操作のリスナーの付け外し (開いている間だけ document に付ける) と dispose
//   - 本体と overlay を描くこと、アプリへの登録と後始末 (createFloatingPart)
// キーと前後は、開いた順の列 (layerStack.ts) が決める。ここは、一番前にあるときのキーの処理だけを渡す。

import { bakedDevMode, isDevMode } from '../../devMode.js';
import type { Part, RicNode } from '../../types.js';
import type { AttachGuard, Host } from './component.js';
import { closeOthers, type Exclusive, registerExclusive, unregisterExclusive } from './exclusiveRegistry.js';
import { BASE_Z, focusBack, type Layer, pushLayer, removeLayer } from './layerStack.js';
import { div } from './tags.js';
import { clampLeft, computeAnchoredLeft, computeFlipDir, fitHeight, measuringLeft, type Pos, posToStyle, shouldCloseOnScroll } from './popupPosition.js';

type FloatingDir = 'below' | 'above';
type Anchor = Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right' | 'width'>;

interface FloatingMenuOptions {
  /** 登録先 (未登録なら null)。再描画の依頼と排他の単位に使う。 */
  host: () => Host | null;
  /** portal に描いた本体の要素。 */
  bodyEl: () => HTMLElement | null;
  /** 部品の名前 (警告とエラーの文に使う。'createMenu' など)。 */
  name: string;
  /** Escape と Tab 以外のキー (menu の矢印・Home・End)。一番前にある間だけ呼ばれる。 */
  onKey?: (ev: KeyboardEvent) => void;
  /** openAt(element) で開くときの指定 (popover の幅)。 */
  fromElement?: OpenFromElementOptions;
  /**
   * 開いた・閉じ始めたときに呼ばれる (部品の onOpenChange へ)。reason は 'user' (openAt・外側・Escape・項目)。
   * props.open への代入で閉じたときは呼ばない (部品の共通の仕組みが 'api' で知らせる)。
   */
  onChange?: (open: boolean, reason: 'user') => void;
}

interface OpenFromElementOptions {
  /** 本体を基準要素の幅より狭くしない (popover)。 */
  minWidthFromElement?: boolean;
}

interface FloatingMenu {
  isOpen(): boolean;
  /** 本体のクラスに付ける向き。 */
  dir(): FloatingDir;
  /** 本体の inline style (位置・高さの制限・前後の順。実測中は visibility: hidden)。 */
  bodyStyle(): Record<string, string>;
  /** 同じ app の中で「1 つ開いたら他を閉じる」ための自分自身。registerExclusive に渡す。 */
  exclusiveSelf: Exclusive;
  /** 閉じて、開いた元の要素へフォーカスを戻す (Escape・項目の選択・同じ要素での openAt)。 */
  closeAndRestoreFocus(): void;
  /** 毎 render 呼ぶ: 開いていれば重なりの列に入れ、開いている間だけ document のリスナーを付ける。 */
  syncListeners(): void;
  /**
   * 部品の公開メソッド openAt。要素ならその下 (入らなければ上) に、点 ({ x, y } / マウスのイベント) なら
   * その点に開く。同じ要素で開いているときにもう一度呼ぶと閉じる。閉じたらその要素へフォーカスを戻す。
   */
  openAt(point: OpenAtPoint | Element | EventTarget | null): void;
  /** 列から抜け、リスナーを外す (部品の dispose から)。 */
  dispose(): void;
  /** props.open を、メニューの開閉そのものにする: 読むと今の状態、false を渡すと閉じる。true には開く場所が無い (警告)。 */
  bindOpen(props: Record<string, unknown>): void;
}

/** openAt に渡す点。`{ x, y }` か、マウスのイベント (`clientX` / `clientY` / `target`) をそのまま。 */
export interface OpenAtPoint {
  x?: number;
  y?: number;
  clientX?: number;
  clientY?: number;
  target?: EventTarget | null;
}

// 実測前に向きを仮決めするときの、本体の高さの見込み (px)
const ASSUMED_HEIGHT = 160;
// 基準と本体の間隔 (px)
const GAP = 4;

export const createFloatingMenu = (options: FloatingMenuOptions): FloatingMenu => {
  let isOpen = false;
  let isMeasuring = false;
  let dir: FloatingDir = 'below';
  let pos: Pos = {};
  let dismissBound = false;
  // openAt(element) の基準要素 = 本体をどの要素の矩形に合わせて置いたか (点で開いたときは null)。
  // この要素の上の pointerdown では閉じない。スクロールで閉じる判定の基準にもなる。閉じたら null に戻す。
  let anchorEl: HTMLElement | null = null;

  const notify = (): void => options.host()?.notify();
  let viaProps = false;

  // その場で閉じる。閉じる動きは CSS が描き、ここは終わりを待たない (閉じた本体は inert で、キーも拾わない)。
  const close = (): void => {
    if (!isOpen) return;
    isOpen = false;
    anchorEl = null;
    removeLayer(layer);
    if (!viaProps) options.onChange?.(false, 'user');
    notify();
  };

  const closeAndRestoreFocus = (): void => {
    close();
    focusBack(layer, layer.returnTo);
  };

  // アプリから閉じるとき (`s.menu.open = false`。下の bindOpen の set から呼ぶ): 本体の中のボタンから閉じる使い方では、
  // そのボタンが本体ごと DOM から消えるので、フォーカスを戻さないと <body> に落ちる。
  // フォーカスが本体の外にあるとき (タイマーや外のボタンから閉じた) は、利用者がいま居る場所から
  // フォーカスを奪わないよう、何もしない。
  const closeFromApi = (): void => {
    const body = options.bodyEl();
    const focusInside = !!body && typeof document !== 'undefined' && body.contains(document.activeElement);
    if (focusInside) closeAndRestoreFocus();
    else close();
  };

  const exclusiveSelf: Exclusive = { close };

  // 重なりの列に入れる物。閉じたその場で列から抜けるので、閉じる動きのあいだはキーを拾わない
  // (App-B の報告、設計書 §62)。
  const layer: Layer = {
    el: options.bodyEl,
    host: options.host,
    onKey: (ev) => (ev.key === 'Escape' ? closeAndRestoreFocus() : options.onKey?.(ev)),
    returnTo: null,
    z: BASE_Z,
  };

  // 外側の pointerdown で閉じる (light dismiss)。HTML の popover="auto" と同じく、
  // 閉じつつ、その操作は下の要素にそのまま届く。capture で見るのは、項目側が stopPropagation()
  // していても確実に検知するため。外側クリックではフォーカスを戻さない。
  const handleOutsidePointerDown = (ev: PointerEvent): void => {
    if (!isOpen) return;
    const target = ev.target as Node | null;
    if (!target) return;
    const body = options.bodyEl();
    if (body && body.contains(target)) return; // 本体の中では閉じない
    if (anchorEl && anchorEl.contains(target)) return; // openAt(element) の基準要素の上は openAt に任せる (二重に閉じない)
    close();
  };

  // 基準要素を含む領域 (またはページ) のスクロールで閉じる。scroll は
  // バブリングしないので document の capture で受ける。判定は popupPosition.ts の shouldCloseOnScroll。
  const handleScroll = (ev: Event): void => {
    if (!isOpen) return;
    if (shouldCloseOnScroll(ev.target, anchorEl, options.bodyEl())) close();
  };

  const syncListeners = (): void => {
    if (typeof document === 'undefined') return;
    if (isOpen) pushLayer(layer);
    if (isOpen && !dismissBound) {
      document.addEventListener('pointerdown', handleOutsidePointerDown, true);
      document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
      dismissBound = true;
    }
    if (!isOpen && dismissBound) {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      document.removeEventListener('scroll', handleScroll, true);
      dismissBound = false;
    }
  };

  const dispose = (): void => {
    removeLayer(layer);
    if (dismissBound) {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      document.removeEventListener('scroll', handleScroll, true);
      dismissBound = false;
    }
  };

  // 位置の計算。実測前 (measuredW が undefined = 実測 render の間) は measuringLeft() で画面の
  // 余白の位置に仮置きし、横幅の制約なしで測る (#14)。実測後は基準に揃えて
  // 画面内に収める。measuredH を渡すと、上下どちらにも入りきらないときに maxHeight で画面内に
  // 収める。
  // widen (popover): 測った本体が基準の要素より狭いときだけ、minWidth に要素の幅を書いて広げ、横の位置は広げたあとの幅で
  // 決める。px の決まった数と比べないのは、CSS の最小の幅 (10em) が文字の大きさで変わり、アプリの CSS でも変えられるため。
  // 要素のほうが狭いときは何も書かない (書くと CSS の最小の幅を打ち消し、本体がそれより狭くなる)。
  // 点で開いたときの基準は、幅も高さも 0 の矩形。横は、要素なら左端か右端に揃え、点ならその点から画面内に収める。
  const posFrom = (rect: Anchor, measuredW?: number, measuredH?: number): Pos => {
    const minWidth = options.fromElement?.minWidthFromElement && measuredW !== undefined && measuredW < rect.width ? rect.width : undefined;
    const below = dir === 'below';
    return {
      top: below ? rect.bottom + GAP : undefined,
      bottom: below ? undefined : window.innerHeight - rect.top + GAP,
      left: measuredW === undefined ? measuringLeft() : anchorEl ? computeAnchoredLeft(rect, minWidth ?? measuredW) : clampLeft(rect.left, measuredW),
      minWidth,
      maxHeight: measuredH === undefined ? undefined : fitHeight(dir, below ? rect.bottom + GAP : rect.top - GAP, measuredH),
    };
  };

  // 開く: 他を閉じ、仮の向きと位置で非表示のまま描き、次のフレームで本体を測って決め直す。
  // 縦は、基準の下端の直下に入らなければ上端の直上に反転する。
  // from は基準の要素 (点で開くときは null)、returnTo は閉じたときにフォーカスを戻す要素。
  const openMeasured = (rect: Anchor, from: HTMLElement | null, returnTo: HTMLElement | null): void => {
    anchorEl = from;
    layer.returnTo = returnTo;
    const host = options.host();
    if (host) closeOthers(host.app, exclusiveSelf);
    dir = computeFlipDir(rect, ASSUMED_HEIGHT);
    pos = posFrom(rect);
    const canMeasure = typeof requestAnimationFrame !== 'undefined' && typeof document !== 'undefined';
    isMeasuring = canMeasure;
    if (!isOpen && !viaProps) options.onChange?.(true, 'user');
    isOpen = true;
    removeLayer(layer); // 開いたまま別の場所へ開き直したときも、次の描画で一番前に入り直す
    notify();
    if (!canMeasure) return;
    requestAnimationFrame(() => {
      if (!isOpen) {
        isMeasuring = false;
        return;
      }
      const body = options.bodyEl();
      if (!body) {
        isMeasuring = false;
        notify();
        return;
      }
      dir = computeFlipDir(rect, body.offsetHeight);
      pos = posFrom(rect, body.offsetWidth, body.offsetHeight);
      isMeasuring = false;
      notify();
    });
  };

  const openAt = (point: OpenAtPoint | Element | EventTarget | null): void => {
    // 要素の形: アプリのボタンや、行ごとの「…」ボタンを基準に開く。
    // 別の行の「…」を押すと、pointerdown で閉じた直後にこの click が来る。閉じたあとなので、そのまま開く。
    if (typeof Element !== 'undefined' && point instanceof Element) {
      const el = point as HTMLElement;
      if (isOpen && anchorEl === el) {
        closeAndRestoreFocus(); // 同じ要素でもう一度 = 閉じる (ボタンの開く・閉じるの切り替え)
        return;
      }
      // 基準要素として覚える: この要素の上の pointerdown では閉じない (閉じると、同じボタンを
      // もう一度押したとき pointerdown で閉じ → click で開き直す、になり閉じられない)
      openMeasured(el.getBoundingClientRect(), el, el);
      return;
    }
    if (!point || typeof point !== 'object') {
      console.error(`ricdom: ${options.name}().openAt needs an element, or an object with { x, y } or { clientX, clientY }.`);
      return;
    }
    const p = point as OpenAtPoint;
    const x = p.x ?? p.clientX;
    const y = p.y ?? p.clientY;
    if (typeof x !== 'number' || typeof y !== 'number' || Number.isNaN(x) || Number.isNaN(y)) {
      console.error(`ricdom: ${options.name}().openAt: x and y (or clientX and clientY) must be numbers.`);
      return;
    }
    // 点で開いたときのフォーカスの戻り先: イベントの要素、無ければいまフォーカスのある要素
    const returnTo = p.target instanceof HTMLElement ? p.target : typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    openMeasured({ top: y, bottom: y, left: x, right: x, width: 0 }, null, returnTo);
  };

  return {
    isOpen: () => isOpen,
    bindOpen: (props) => {
      Object.defineProperty(props, 'open', {
        enumerable: true,
        get: () => isOpen,
        set: (next: unknown) => {
          if ((bakedDevMode ?? isDevMode()) && typeof next === 'function') console.warn(`ricdom: open of ${options.name}() must be true or false, not a function (the component keeps whether it is open). To copy it into your state, use onOpenChange.`);
          // true には開く場所が無い。黙って何もしないのではなく知らせる
          if (next === true) {
            if ((bakedDevMode ?? isDevMode()) && !isOpen) console.warn(`ricdom: ${options.name}() opens at a place: use s.key.openAt(element) or s.key.openAt({ x, y }). open = true does nothing.`);
            return;
          }
          viaProps = true; // 変えた側 (部品の共通の仕組み) が onOpenChange(next, { reason: 'api' }) を呼ぶ
          closeFromApi();
          viaProps = false;
        },
      });
    },
    dir: () => dir,
    bodyStyle: () => ({ ...posToStyle(pos), zIndex: String(layer.z), ...(isMeasuring ? { visibility: 'hidden' } : {}) }),
    exclusiveSelf,
    closeAndRestoreFocus,
    syncListeners,
    openAt,
    dispose,
  };
};

/**
 * createMenu と createPopover の、部品としての仕上げ: 描く物・登録・後始末・openAt を inst に付ける。
 * kind はクラスと属性の名前に入る。部品ごとに違うのは、本体の属性 (attrs) と、中身の作り方 (kids) だけ。
 */
export const createFloatingPart = <I extends Part & Pick<FloatingMenu, 'openAt'>>(
  guard: AttachGuard,
  menu: FloatingMenu,
  inst: I,
  kind: 'menu' | 'popover',
  marker: string,
  attrs: Record<string, unknown>,
  kids: (h: Host) => RicNode[],
): I => {
  inst.renderPortal = (): RicNode => {
    const h = guard.ensure();
    if (!h) return null;
    // 描くたびの仕事 (画面に場所が無いので、描く関数ではなくここで行う)
    menu.syncListeners();
    const open = menu.isOpen();
    const cls = `ric-${kind}`;
    // 閉じていても描く (設計書 §85)。閉じた本体は inert で、CSS が隠す (閉じる動きのあと display: none)
    return [
      // overlay はアプリが見た目を付けられるように残すが、pointer-events: none にして onclick は持たない (cssTemplates.ts)。
      // 外側のクリックで閉じる処理は、上の handleOutsidePointerDown が document で受ける。
      div({ class: `${cls}__overlay${open ? ` ${cls}__overlay--open` : ''}` }),
      div(
        {
          class: `${cls} ${cls}--${menu.dir()}${open ? ` ${cls}--open` : ''}`,
          inert: !open,
          ...attrs,
          [`data-ricdom-${kind}-id`]: marker,
          style: menu.bodyStyle(),
          // 中身は、開いているときだけ作る。閉じている間は島にして、最後に開いていたときの中身のまま止める (§85.4)
          ...(open ? {} : { island: true as const }),
        },
        open ? kids(h) : [],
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
  inst.openAt = (point) => {
    if (guard.ensure()) menu.openAt(point); // 登録していなければ知らせる (ほかの操作と同じ)
  };
  return guard.expose(inst);
};
