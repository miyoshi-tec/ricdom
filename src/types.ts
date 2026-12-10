// RicDOM 2 — 型定義
//
// 設計書 (docs/DESIGN.ja.md) §3.1 の記述をそのまま実装するが、`Node` / `Element` という
// 型名は DOM 標準の `lib.dom.d.ts` が既にグローバルへ ambient 宣言しているため、
// そのまま同名でエクスポートすると利用側ファイルで DOM の `Node`/`Element` を
// import で shadow してしまう事故が起きる (このライブラリ自身が `Element` を
// 内部で multiple 回使うのもあり、テストコードで混乱しやすい)。
// そのため本実装では `RicNode` / `RicElementNode` という名前でエクスポートする
// (設計書との差異。詳細は最終報告に記載)。

// =====================================================================
// class / style
// =====================================================================

// v1 は文字列/配列のみ。v2 は React 由来の Record<string,boolean> も足した。
/** class の 3 形態 (文字列 / 配列 / 真偽値マップ `Record<string, boolean>`) */
export type ClassValue = string | string[] | Record<string, boolean>;

// v1 の string/object/array 3 形態を 1 つに統一した (設計書 §3.1)。
/** inline style の値。object 限定 */
export type StyleValue = Record<string, string | number>;

// =====================================================================
// 属性型の導出 (タグ名 → 属性型)
// =====================================================================

// 属性の型はここの 1 か所だけで作る。ノードの型 (RicElementNode)・タグの関数 (tags.ts)・
// ricdom/ui の部品の props は、どれも AttrsOf<タグ名> から作る (2.0.0-alpha.42、設計書 §65)。

// data-*/aria-* は全タグ共通で許可する (React 等の慣例に合わせる)。
// テンプレートリテラル型のキーなので、他の未知プロパティまでは許可しない
// (= href のような無関係な属性は依然として型エラーになる)。
// aria-* に boolean は書けない: コアは true を「空文字の属性」にするので (SPEC §2.1)、
// `aria-pressed=""` となって読み上げに伝わらない。'true' / 'false' と書く (2.0.0-alpha.42)。
// null / undefined は「付けない」。
type DataAriaAttrs = {
  [key: `data-${string}`]: string | number | boolean | null | undefined;
  [key: `aria-${string}`]: string | number | null | undefined;
};

// IDL プロパティのうち「プリミティブ値を持つもの」だけを属性候補として拾う。
// 関数 (メソッド) や複雑なオブジェクト (dataset, style, classList, files, ...) は
// 自動的に除外される。null 許容の IDL (href, textContent 等) も拾えるよう
// null/undefined を許容範囲に含める。
type PrimitiveIdlValue = string | number | boolean | null | undefined;

// コアは属性を名前のまま setAttribute する (DOM プロパティとして代入するのは下の DomPropertyKeys だけ)。
// そのため「IDL の名前」と「HTML の属性名」が違うものは、属性名の方を書けるようにする
// (2.0.0-alpha.41 までは型が htmlFor を勧め、書くと `htmlfor` という無意味な属性になっていた)。
interface RenamedAttrs {
  htmlFor: 'for';
  httpEquiv: 'http-equiv';
  acceptCharset: 'accept-charset';
  popoverTargetElement: 'popovertarget';
}
// 値が object の IDL のうち、属性としては文字列を書くもの (list は <datalist> の id、など)。
type ObjectIdlAttrs = 'list' | 'form' | 'sandbox' | 'sizes' | 'part' | 'htmlFor' | 'popoverTargetElement';
// 真偽値の IDL だが、属性としては決まった語を書くもの (有無の属性ではない。false と書くと属性そのものが付かない)。
interface KeywordAttrs {
  draggable: 'true' | 'false';
  spellcheck: 'true' | 'false';
  translate: 'yes' | 'no';
  autocorrect: 'on' | 'off';
}
// src/dom.ts の DOM_PROPERTY_KEYS のうち、大文字を含むもの。プロパティなので小文字では書けない。
type DomPropertyKeys = 'innerHTML' | 'textContent' | 'innerText' | 'scrollTop' | 'scrollLeft';
// 属性にならない IDL: Node の定数やツリーの情報、ariaLabel 等 (属性は aria-label)、個別に型を決める class / id。
type ExcludedIdlKeys = Exclude<keyof Node, 'textContent'> | Exclude<keyof ARIAMixin, 'role'> | 'className' | 'id';

// string extends K は <form> の「どんな名前でも any」(form.fieldName で欄を取る DOM の機能)。属性ではない。
type AttrName<K> = string extends K
  ? never
  : K extends ExcludedIdlKeys
    ? never
    : K extends keyof RenamedAttrs
      ? RenamedAttrs[K]
      : K extends DomPropertyKeys
        ? K
        : K | Lowercase<K & string>; // HTML の属性名は大文字と小文字を区別しない (readOnly でも readonly でもよい)

// 属性は文字列になるので、文字列の属性には数値も書ける (<input min> など)。
type AttrValue<K, V> = K extends ObjectIdlAttrs ? string : K extends keyof KeywordAttrs ? KeywordAttrs[K] : V extends string ? V | number : V;

/** タグ固有の属性型 (例: HTMLInputElement → value/checked/placeholder... ) */
type TagAttrs<T> = {
  [K in keyof T as T[K] extends PrimitiveIdlValue ? AttrName<K> : K extends ObjectIdlAttrs ? AttrName<K> : never]?: AttrValue<K, T[K]> | null;
} & DataAriaAttrs;

// SVG の属性 (2.0.0-alpha.42、設計書 §66)。IDL では多くが SVGAnimatedLength 等の object なので、HTML と同じ
// 「プリミティブ値の IDL を拾う」導き方では 1 つも拾えない。次の 2 つを合わせる:
//   1. 要素ごとの属性 (viewBox, cx, r, x1, gradientUnits …): IDL のうち baseVal を持つもの (SVGAnimated*) から導く
//   2. IDL に無い属性: 下の SvgAttrName に並べる。どの要素に書けるかまでは区別しない (表示属性は、もともと
//      どの SVG 要素にも書ける)
// SVG 要素の属性名は大文字と小文字を区別する (viewBox を viewbox と書くと効かない) ので、HTML のような別名は足さない。
// 足りない属性は、この一覧に足す。
type SvgAttrName =
  // 表示属性 (SVG 2 の presentation attributes)
  | 'alignment-baseline' | 'baseline-shift' | 'clip-path' | 'clip-rule' | 'color' | 'color-interpolation' | 'color-interpolation-filters'
  | 'cursor' | 'direction' | 'display' | 'dominant-baseline' | 'fill' | 'fill-opacity' | 'fill-rule' | 'filter' | 'flood-color' | 'flood-opacity'
  | 'font-family' | 'font-size' | 'font-size-adjust' | 'font-stretch' | 'font-style' | 'font-variant' | 'font-weight' | 'image-rendering'
  | 'letter-spacing' | 'lighting-color' | 'marker-end' | 'marker-mid' | 'marker-start' | 'mask' | 'mask-type' | 'opacity' | 'overflow'
  | 'paint-order' | 'pointer-events' | 'shape-rendering' | 'stop-color' | 'stop-opacity' | 'stroke' | 'stroke-dasharray' | 'stroke-dashoffset'
  | 'stroke-linecap' | 'stroke-linejoin' | 'stroke-miterlimit' | 'stroke-opacity' | 'stroke-width' | 'text-anchor' | 'text-decoration'
  | 'text-overflow' | 'text-rendering' | 'transform' | 'transform-origin' | 'unicode-bidi' | 'vector-effect' | 'visibility' | 'white-space'
  | 'word-spacing' | 'writing-mode'
  // 図形・マーカー・フィルター (IDL の名前や形が属性と違うもの)
  | 'd' | 'points' | 'orient' | 'in' | 'stdDeviation' | 'baseFrequency' | 'order' | 'radius' | 'kernelUnitLength'
  // アニメーション
  | 'attributeName' | 'begin' | 'dur' | 'end' | 'min' | 'max' | 'restart' | 'repeatCount' | 'repeatDur' | 'calcMode' | 'values' | 'keyTimes'
  | 'keySplines' | 'keyPoints' | 'from' | 'to' | 'by' | 'additive' | 'accumulate' | 'path' | 'origin' | 'type' | 'rotate'
  // 参照と、そのほか (xlink:href は書けない。名前空間つきの属性で、setAttribute では効かない。href を使う)
  | 'href' | 'crossorigin' | 'side' | 'version' | 'systemLanguage' | 'requiredExtensions'
  // どの要素にも書ける属性
  | 'xmlns' | 'lang' | 'tabindex' | 'role' | 'textContent' | 'innerHTML';

type SvgAttrs<T> = {
  [K in keyof T as K extends 'className' ? never : T[K] extends { readonly baseVal: unknown } ? K : never]?: string | number | null;
} & { [K in SvgAttrName]?: string | number | null } & DataAriaAttrs;

// on* イベントハンドラ。HTMLElementEventMap の全イベント種に対して型付きハンドラを導出する。
// (要素種別ごとの厳密なイベント発火可否までは区別しない = 実用上十分な粒度)
// ハンドラの `this` は型に入れない: 入れると、部品が受け取ったハンドラをそのまま呼べない (2.0.0-alpha.42)。
// 要素は ev.currentTarget で取る。
type EventProps = {
  [K in keyof HTMLElementEventMap as `on${K}`]?: ((ev: HTMLElementEventMap[K]) => void) | null;
};

// interface にしない: 利用者が component() の部品を export して .d.ts を作るとき、公開していない interface は
// 名前を書けずエラー (TS4023) になる。type なら中身が展開される。
type BaseNodeProps = {
  /** DOM の id 属性 */
  id?: string;
  /** class の 3 形態 (文字列 / 配列 / 真偽値マップ) */
  class?: ClassValue;
  // v1 の string/array 形態は廃止した。
  /** inline style。object のみ */
  style?: StyleValue;
  // v1 の「ctx 省略で島扱い」を廃止し、明示フラグに変更した (設計書 §3.1 判断 e)。
  /** 島フラグ。true の要素は子孫の diff/build を一切行わない。 */
  island?: true;
  // 設計書 §3.2 / v1 A5 継承。
  /** key-based reconciliation 用の論理 ID */
  key?: string | number;
  /** app.refs.get(name) で参照できる名前 (data-ricdom-ref 属性として管理) */
  ref?: string;
};

// HTMLElementTagNameMap と SVGElementTagNameMap は 'a'/'title'/'script'/'style' 等の
// タグ名が重複しており、両者を単純に `&` でマージすると href のようなプロパティの型が
// `string & SVGAnimatedString` のような充足不可能な交差型になってしまう。
// タグ名が重複する場合は HTML 側の定義を優先する (SVG 内 `<a>` 等の稀なケースより、
// 通常の HTML 要素として使われる頻度の方が圧倒的に高いため)。
type TagElementMap = Omit<SVGElementTagNameMap, keyof HTMLElementTagNameMap> & HTMLElementTagNameMap;
/** HTML / SVG の既知のタグ名 */
export type KnownTag = keyof TagElementMap;

/** 要素 E に書ける属性とイベント (tag と children を除く) */
type ElementAttrs<E extends Element> = BaseNodeProps & (E extends SVGElement ? SvgAttrs<E> : TagAttrs<E>) & EventProps;

/**
 * タグ K に書ける属性とイベント (子は含まない)。自分の部品の props を「土台のタグの属性 + 自分の props」に
 * するときに使う。
 *   type CardProps = AttrsOf<'section'> & { heading: string };
 */
export type AttrsOf<K extends KnownTag> = ElementAttrs<TagElementMap[K]>;

interface NodeChildren {
  // 命名は設計書 §3.1 で確定。
  /** 子要素 (v1 の `ctx` に当たる) */
  children?: RicNode | RicNode[];
}

/** 既知タグ (HTMLElementTagNameMap / SVGElementTagNameMap) の判別可能ユニオン */
type KnownElementNode = {
  [K in KnownTag]: { tag: K } & NodeChildren & AttrsOf<K>;
}[KnownTag];

/**
 * 未知タグ (custom element 等)。汎用属性 (HTMLElement 共通のプリミティブ IDL + data-* / aria-*)
 * のみを許可する。ここを `Record<string, unknown>` のような無制限の index signature に
 * すると、TypeScript の union 型に対する excess-property-check が「他の分岐で弾かれても
 * この分岐でなら通ってしまう」ため、既知タグの厳密チェック (`{ tag:'input', href:'' }` を
 * 型エラーにする) が骨抜きになる。属性を絞ることでその抜け道を作らずに未知タグにも
 * 対応できる。
 */
type GenericElementNode = { tag: string } & NodeChildren & ElementAttrs<HTMLElement>;

// 設計書 §3.1 の `Element`。tag 必須は設計書 §12: v1 は `raw_node.tag ?? 'div'` で暗黙に
// div 扱いだったが、v2 では「省略」という無記名の入力を許さず、明示を要求する。
// 実行時の扱い (throw しない方針の継承) は normalize.ts 参照。
/**
 * ノード木の要素表現。
 * `tag` は型上必須。`{}` のような tag 省略は型エラーになる。実行時に tag が文字列でない
 * ノードが渡された場合 (JS 利用側が型チェックをすり抜けた場合) は console.error を出し
 * 不可視ノードとして扱う (throw しない)。
 */
export type RicElementNode = KnownElementNode | GenericElementNode;

// 設計書 §3.1 の `Node`。不可視値の扱いは v1 継承。
/**
 * ノード木の全体表現。
 * 文字列/数値はテキスト、null/false/undefined は不可視。
 */
export type RicNode = string | number | null | false | undefined | RicElementNode | RicNode[];

// =====================================================================
// App / createApp
// =====================================================================

// 設計書 §3.4 (portal は §3.5)。
/**
 * `app.use(part)` が part に渡すホストコンテキスト。
 * `{ notify(): void; portal: Element; app: App }` 相当。
 * portal は「この app に 1 つ」の portal 要素 (`createApp` の第 4 引数
 * `portalTo` を指定しなければ自動生成される)。
 */
export interface Host {
  /** 再描画を要求する (state への代入と同じスケジューラを共有する) */
  notify(): void;
  /** この app の portal 要素。`use()` された部品はここへ描画する。 */
  portal: Element;
  // state を props 経由で明示的に渡す設計は v1 踏襲。
  /**
   * この part を登録した app インスタンス。
   * `App<S>` の `S` は part 側からは未知なので `App<any>` で受ける (`UsePart`/`Component<P>`
   * は特定の state 型に依存しない汎用部品契約であるため。state を読みたい場合は
   * render 側で `dlg(props)` の props 経由で明示的に渡す)。
   */
  app: App<any>;
}

// 設計書 §3.4 / B1 の解消: v1 の `__notify` 暗黙注入と違い、置き場所を間違えようがない構造。
/**
 * `app.use(part)` に渡す部品の契約。
 * 状態を持つ部品 (dialog/popup/toast/tooltip 等、`ricdom/ui` の `Component<P>` はこれを実装する)
 * はこのインターフェースを実装し、`app.use()` を経由して初めて `notify`/`portal` を受け取る。
 * **`use()` を経由しない呼び出しは host が無いため、部品側が「初回だけ console.error して
 * 何も描画しない」ことで検知する**。
 */
export interface UsePart {
  /** app.use() に登録された瞬間に呼ばれる。host (notify/portal/app) を受け取る。 */
  attach?: (host: Host) => void;
  /** app.unmount() 等で登録解除される際に呼ばれる。以後 attach 済みでも再度呼ばれない。 */
  dispose?: () => void;
  // v1 の `_page_portal_queue` (push/drain のグローバルバッファ) の後継 — page への
  // 依存を排除し、「自分の app の portal」に描画先が閉じる (設計書 §3.5 / B2 の解消)。
  /**
   * app の render サイクルごとに 1 回呼ばれ、portal 要素に描画すべき現在の内容を返す。
   * 未実装 (portal を使わない part) なら無視される。
   */
  renderPortal?: () => RicNode;
}

// state は v1 の shared_proxy 相当。render を第 3 引数に分離したのは設計書 §12
// (state に同梱すると `S` の推論が自己参照になるため)。
/**
 * render 関数の型。現在の state (S。renderNow/refs 等の instance API は含まない) を
 * 受け取り木を返す。
 * `createApp(target, state, render)` の第 3 引数として渡す。
 * `S` は `state` 引数から推論され、render コールバック内の `s` も完全に型付く。
 */
export type RenderFn<S extends object> = (state: S) => RicNode;

/** createApp が返すインスタンスハンドル。state そのもの (Proxy) + 操作 API。 */
export type App<S extends object> = S & {
  // 差し替え可能・差し替えで同期再描画、は v1 踏襲。
  /**
   * 現在の render 関数。`createApp` の第 3 引数として渡した関数がここに入る。
   * 後から `app.render = fn` で差し替えることもできる — 差し替えは
   * 同期的に再描画をトリガーする。
   */
  render: RenderFn<S>;
  // v1 の render_now 継承。
  /** 保留中の描画があればキャンセルして同期的に即描画する */
  renderNow(): void;
  // v1 の next_render 契約継承、設計書 §3.3。
  /** 次に完了する render を待つ Promise。render 予約が無ければ resolve しない。 */
  nextRender(): Promise<void>;
  // 設計書 §3.4。
  /** 部品を登録し、host (notify/portal/app) を渡す。戻り値は渡した part 自身。 */
  use<T extends UsePart>(part: T): T;
  /** インスタンスを破棄し、以降の再描画・タイマーを止める */
  unmount(): void;
  /** ref 名 → DOM 要素。render 後に再収集される */
  readonly refs: ReadonlyMap<string, Element>;
};

// `portalTo`: 設計書 §3.5、v1 の `portal_to` 要望を吸収。
// `setup`: パイロット移行 (App-K) の報告 #5 対応 (設計書に言及なし、
// 実装からのフィードバックで追加)。`setup` が無かった間は、初回だけ「プレースホルダを返し、
// use() 後に renderNow()」の 2 段構えが必要になっていた。
/**
 * `createApp` の第 4 引数 (省略可)。
 * `portalTo`: portal の描画先を任意の要素に差し替える。
 * 省略時は `createApp` が target 直下に `<div data-ricdom-role="portal">` を自動生成する。
 * `setup`: 初回 render の直前 (app と portal が用意された後) に 1 回だけ呼ばれる。
 * ここで `app.use()` した部品は初回 render から使える — `setup` を使わない場合、
 * `app.use()` は初回 render の*後*にしか実行できない (`createApp` は生成時に同期初回描画する)。
 */
export interface CreateAppOptions<S extends object = any> {
  portalTo?: Element;
  /**
   * 初回 render の直前に 1 回だけ呼ばれるセットアップ関数。例外は `console.error` に
   * 変換され、初回 render はそのまま続行される (throw しない方針の継承)。
   * 無効な `target`/`state`/`render` で NOOP App が返る場合は呼ばれない。
   */
  setup?: (app: App<S>) => void;
}
