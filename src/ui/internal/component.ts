// ricdom/ui — Component<P> 契約の内部ヘルパー (設計書 §3.4/A)
//
// 状態を持つ部品は、アプリの state の 1 段目に置かれて初めて host ({ notify, portal, app }) を
// 受け取る。置かれていない部品を描くと「初回だけ console.error し、何も描画しない」。
// 作る・変える・描くを同じ `f(props?, ...children)` で受ける仕組み (guard.part) も、ここの 1 か所。
// 設計書 §70。

// パッケージ内部では相対パスでコア (`ricdom`) を参照する (self-reference は npm link 等が
// 無いと解決できないため。公開後の consumer は `import type { Host } from 'ricdom'` を使う)。
import { type Arg, component } from '../../tags.js';
import type { Host, RicNode } from '../../types.js';
import { warnIfStylesMissing } from '../injectStyles.js';
import { bakedDevMode, isDevMode } from './pureHelpers.js';
import { promotePortalToTopLayer } from './topLayer.js';

export type { Host };

/** 値の代わりに関数を渡すと、描くときに呼ばれる (引数はアプリの state)。値を渡すと、渡した時点の内容のまま */
export type Lazy<T> = T | ((s: any) => T);

// `onXChange(next, detail)` の 2 番目の引数は、どの部品でも同じ形のオブジェクト (設計書 §70.13)。
// - `reason`: 何が変えたか。'api' = アプリのコードが `s.x({ … })` で変えた。'user' = 利用者の操作。
//   dialog は開き方・閉じ方が何通りもあるので、'user' の代わりに、使ったものの名前が入る
//   ('trigger' / 'close-button' / 'escape' / 'overlay')。
// - どの項目かは、名前の付いた欄で渡す (accordion の `key`、tweakPanel の `path`)。利用者の操作のときだけ入る。
// 型は、各部品の props にそのまま書く (名前の付いた型を作らない。エディタで中身がそのまま見える)。
/** 部品に渡す指定。`on…` 以外は、関数でも渡せる。V は、値でしか渡せない指定の名前 (popup と dropdown の `open`) */
export type Given<P, V extends keyof P = never> = { [K in keyof P]: K extends `on${string}` | V ? P[K] : Lazy<P[K]> };
/** 部品に渡す子。関数は描くときに呼ばれる */
export type Kid<C> = Arg<C> | ((s: any) => Arg<C>);

/**
 * 状態を持つ部品の型。作る・変える・描くを、同じ `f(props?, ...children)` で書く。
 *   作る: createX(props, ...children)   必須の指定は、ここで渡す
 *   変える: part(props, ...children)     render の外で呼ぶ。渡した指定だけが変わり、子は渡したときだけ入れ替わる
 *   描く: part()                         render の中で呼ぶ (指定を渡すと、変えてから描く)
 * C は受け取る子の型で、省略 (never) なら子を取らない部品。
 */
export type Component<P, C = never, V extends keyof P = never> = {
  (...children: Kid<C>[]): RicNode;
  (props: Partial<Given<P, V>> | undefined, ...children: Kid<C>[]): RicNode;
} & ComponentLifecycle & {
    /** 部品が今持っている指定。変えるときは部品を呼ぶ: part({ open: true }) */
    readonly props: Readonly<Given<P, V>>;
  };
/** `createX(...)` の引数。必須の指定があるときは、props を省略できない */
export type CreateArgs<P, C = never, V extends keyof P = never> = {} extends P ? [props?: Given<P, V>, ...children: Kid<C>[]] | Kid<C>[] : [props: Given<P, V>, ...children: Kid<C>[]];

export interface ComponentLifecycle {
  /** state の 1 段目に置かれたときに、アプリが呼ぶ。host を受け取って初めて notify/portal が使える。 */
  attach(host: Host): void;
  /** キーが消えた・入れ替わった・アプリが外れたときに呼ばれる。イベント解除・内部状態のリセットを行う。 */
  dispose(): void;
  /**
   * app の render サイクルごとに portal へ描画すべき内容を返す (コアの `Part.renderPortal`
   * に当たる)。dialog/popup/toast/tooltip はこれを実装する。状態を持たず
   * portal も使わない部品 (uiButton 等) には無い。
   */
  renderPortal?(): RicNode;
}

/**
 * onanimationend で完了させる処理 (close 後の DOM 除去・open 後の初期フォーカス等) の
 * フォールバック猶予 (ms)。
 *
 * dialog/popup/toast の状態遷移の「完了」を実 CSS アニメーションの animationend に
 * 委ねている箇所は、consumer が `ricdom-ui.css` を読み込み忘れる (または CSS を独自に
 * 差し替えてアニメーションを持たない) と、対応するイベントが永久に発火せず処理が
 * 完了しない (dialog が閉じられない・toast が消えない 等) — 実ブラウザテストで発見した
 * 実害のあるバグ。コアの描画スケジューラが rAF + setTimeout バックストップの二重化
 * (v1 FACT A6) を持つのと同じ考え方で、animationend を待つ全箇所に setTimeout の
 * バックストップを併設する。組み込みテーマの最大 duration (aqua の 600ms) より
 * 十分長く取り、実アニメーションを踏み台にしない。ハンドラ側は「2 回呼ばれても安全」
 * (べき等) であることが前提 (dialog/popup/toast 側で保証)。
 */
export const ANIMATION_FALLBACK_MS = 700;

export interface AttachGuard {
  readonly host: Host | null;
  /** 部品が持っている指定。作るとき・変えるとき・描くときに渡したものを、ここに重ねていく */
  readonly props: Record<string, any>;
  attach: (host: Host) => void;
  dispose: () => void;
  /** host が無ければ (= 登録されていなければ) 初回だけ console.error して null を返す */
  ensure: () => Host | null;
  /**
   * この回の render で描かれたか。dialog / popup / dropdown の renderPortal が、開発用のビルドで読む:
   * 開いているのに描かれていなければ、1 回だけ知らせる (描いていない dialog は開いても何も出ず、開いたあとで
   * 描くのをやめると閉じられない。popup は中身が空で出る)。読んだあと false に戻す。知らせたあとは null のまま。
   */
  drawn: boolean | null;
  /**
   * 描く関数を、部品の本体にする。登録の確認・props と子の分け方・指定の検査・指定を持つことを
   * ここでまとめて行い、attach / dispose の既定も付ける。検査の表 (known) は開発用のビルドでだけ渡す。
   */
  part: <I extends ComponentLifecycle, P extends object>(known: PropShapes<P> | false, render: (props: P, children: RicNode[], host: Host) => RicNode) => I;
}

// ── 指定の検査 (2.0.0-alpha.43、設計書 §68) ──
// JavaScript から使うと型検査が無く、知らない名前・違う形の値は何も言わずに無視されていた。
// 表は `PropShapes<P>` で型と突き合わせるので、props を足して表に書き忘れると型エラーになる。

/** 値の形。'any' は形を見ない */
export type PropShape = 'any' | 'boolean' | 'string' | 'number' | 'function' | 'array' | 'node' | 'items';
/** 子を受け取る部品は children も書く */
export type PropShapes<P> = { [K in keyof Required<P>]: PropShape } & { children?: 'any' };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 知らない名前と、違う形の値を知らせる。同じことは部品ごとに 1 回だけ */
// 製品用のビルド (__RICDOM_DEV__ が false) では空の関数にする。呼び出し側は `bakedDevMode ?? isDevMode()` で消えるが、
// それは書き出しのときなので、別のファイルにある関数の中身は残る (実測で約 400 バイト)。ここはこのファイルの中だけで決まる。
export const checkProps: (name: string, props: object, known: Record<string, PropShape>, told: Set<string>) => void = /* @__PURE__ */ (() => {
  if (typeof __RICDOM_DEV__ === 'boolean' && !__RICDOM_DEV__) return () => {};
  return (name, props, known, told) => {
    const hints: Record<PropShape, string> = {
      any: '', boolean: 'true or false', string: 'a string', number: 'a number', function: 'a function', array: 'an array',
      node: 'a string or a node such as uiButton(…)', items: 'an array of { key, label, children }',
    };
    const fits = (v: unknown, shape: PropShape): boolean => {
      if (shape === 'any' || v === null || typeof v === 'function') return true; // 関数は、描くときに呼ばれる値
      if (shape === 'array') return Array.isArray(v);
      if (shape === 'node') return !isObject(v) || typeof v.tag === 'string';
      if (shape === 'items') return Array.isArray(v) && v.every((it) => isObject(it) && 'key' in it && Object.keys(it).every((k) => ['key', 'label', 'children'].includes(k)));
      return typeof v === shape;
    };
    for (const [key, value] of Object.entries(props)) {
      const shape = Object.keys(known).includes(key) ? known[key] : undefined;
      if (value === undefined || told.has(key) || (shape && fits(value, shape))) continue;
      told.add(key);
      console.warn(
        shape
          ? `ricdom: "${key}" of ${name} must be ${hints[shape]}.`
          : `ricdom: ${name} has no prop "${key}". Available: ${Object.keys(known).join(', ')}`,
      );
    }
  };
})();

export interface AttachGuardOptions {
  /**
   * portal に描画する浮遊部品 (dialog / popup / dropdown / toast / tooltip) は true。
   * attach 時と毎 render (ensure) で、アプリ専用 portal を top layer に上げる
   * (internal/topLayer.ts、2.0.0-alpha.26)。
   */
  topLayer?: boolean;
  /** `createX(...)` に渡された引数。最初の指定と子になる */
  args?: unknown[];
  /** 指定を持たない部品 (toast / focusWhen) に渡された引数。あれば知らせる */
  noArgs?: unknown[];
}

/**
 * 状態を持つ部品で共有する「host 未接続検知」の実装。
 * `componentName` はエラーメッセージに使う (例: 'createDialog')。
 */
export const createAttachGuard = (componentName: string, options: AttachGuardOptions = {}): AttachGuard => {
  let host: Host | null = null;
  let warned = false;
  const { topLayer = false, args, noArgs } = options;
  if ((bakedDevMode ?? isDevMode()) && noArgs?.length) console.warn(`ricdom: ${componentName}() takes no arguments.`);
  const stored: Record<string, any> = {};
  let kids: unknown[] = [];
  const guard: AttachGuard = {
    get host() {
      return host;
    },
    props: stored,
    drawn: false,
    attach: (h: Host) => {
      if (host && host.app !== h.app) console.error(`ricdom: one ${componentName}() component is in two apps. Make one for each app.`);
      host = h;
      warned = false; // 登録し直されたら警告状態もリセットする
      if (typeof document !== 'undefined') warnIfStylesMissing(document);
      if (topLayer) promotePortalToTopLayer(h.portal);
    },
    dispose: () => {
      host = null;
    },
    ensure: () => {
      if (host) {
        // 毎 render で確認する (既に上がっていれば matches 1 回で終わる)。attach 時点では
        // target が未接続だった場合や、app を別の親へ移して popover が閉じた場合の再昇格。
        if (topLayer) promotePortalToTopLayer(host.portal);
        return host;
      }
      if (!warned) {
        warned = true;
        console.error(
          `ricdom: a ${componentName}() component is not registered with an app. Nothing is drawn.\n` +
            `Put it on the first level of the state: createApp('#app', { part: ${componentName}() }, (s) => s.part({ ... }))\n` +
            '(a component made inside render, or placed deeper than the first level, is not registered)',
        );
      }
      return null;
    },
    part: <I extends ComponentLifecycle, P extends object>(known: PropShapes<P> | false, render: (props: P, children: RicNode[], host: Host) => RicNode): I => {
      const told = new Set<string>();
      const check = (props: Record<string, unknown>, children: unknown[]): void => {
        if ((bakedDevMode ?? isDevMode()) && known) checkProps(componentName, children.length && !known.children ? { ...props, children } : props, known as Record<string, PropShape>, told);
      };
      const set = (inst: I): I => {
        inst.attach = guard.attach;
        inst.dispose = guard.dispose;
        return inst;
      };
      // 作るとき・変えるとき・描くときで、同じ受け取り方をする: 渡された指定を重ね、子は渡されたときだけ入れ替える
      const take = (props: Record<string, unknown>, children: unknown[]): null => {
        check(props, children);
        Object.assign(stored, props);
        if (children.length) kids = children;
        return null;
      };
      const inst = component<any, unknown>((props, children) => {
        const before = { ...stored };
        take(props, children);
        const h = guard.ensure();
        if (!h) return null;
        if (h.rendering) {
          if (guard.drawn === false) guard.drawn = true;
          // 関数で渡された指定と子は、ここで呼ぶ (on… は呼ばない)
          const now = (v: unknown): unknown => (typeof v === 'function' ? v(h.app) : v);
          const view: Record<string, unknown> = {};
          for (const k in stored) view[k] = k.startsWith('on') ? stored[k] : now(stored[k]);
          return render(view as P, kids.map(now).flat(Infinity as 1).filter((c) => c != null && c !== false) as RicNode[], h);
        }
        // render の外で呼ばれた = 変えるだけ。次の描画で反映する。
        // 値が変わったら onXChange にも知らせる (利用者の操作で変わったときと同じ。理由は 'api')。
        for (const k in props) if (before[k] !== stored[k] && typeof stored[k] !== 'function') stored[`on${k[0]!.toUpperCase()}${k.slice(1)}Change`]?.(stored[k], { reason: 'api' });
        h.notify();
        return null;
      }) as unknown as I;
      if (args?.length) (component<any, unknown>(take) as (...a: unknown[]) => unknown)(...args); // createX(props, ...children)
      (inst as unknown as { props: object }).props = stored;
      return set(inst);
    },
  };
  return guard;
};

/** 関数で渡された中身を、今の内容にする (items の children など、部品の中で読むもの用) */
export const now = <T>(v: Lazy<T>, host: Host): T => (typeof v === 'function' ? (v as (s: unknown) => T)(host.app) : v);

// ── 部品の値 (open / value / size) ──
// 値は、部品が持っている指定 (guard.props) の中にある。利用者の操作で変わったら書き換えて描き直し、
// onXChange(next, …) で知らせる。指定が関数のとき (アプリの state から決まる値) は書き換えず、知らせるだけ。
export interface PartValue<T> {
  /** 毎 render 呼ぶ。今の値を返す。まだ値が無ければ fallback に決める (既定が項目から決まる tabs 用) */
  read(fallback?: T): T;
  get(): T;
  /** 利用者の操作による変更。detail は onXChange の 2 番目の引数に足す欄 (reason を渡さなければ 'user') */
  change(next: T, detail?: object): void;
}

export const createPartValue = <T>(guard: AttachGuard, name: string, initial?: T): PartValue<T> => {
  const p = guard.props;
  // 既定値は、作った時から props にある (描く前に s.x.props.open を読んでも、既定が読める)
  if (initial !== undefined) p[name] ??= initial;
  const get = (): T => (typeof p[name] === 'function' ? p[name](guard.host?.app) : p[name]) ?? (initial as T);
  return {
    read: (fallback) => {
      p[name] ??= fallback ?? initial;
      return get();
    },
    get,
    change: (next, detail) => {
      if (typeof p[name] !== 'function') p[name] = next;
      guard.host?.notify();
      p[`on${name[0]!.toUpperCase()}${name.slice(1)}Change`]?.(next, { reason: 'user', ...detail });
    },
  };
};
