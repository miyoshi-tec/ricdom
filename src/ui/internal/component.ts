// ricdom/ui — Component<P> 契約の内部ヘルパー (設計書 §3.4/A)
//
// 状態を持つ部品は、アプリの state の 1 段目に置かれて初めて host ({ notify, portal, roots, app, rendering }) を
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
//   ('close-button' / 'escape' / 'overlay')。
// - どの項目かは、名前の付いた欄で渡す (accordion の `key`、tweakPanel の `path`)。利用者の操作のときだけ入る。
// 型は、各部品の props にそのまま書く (名前の付いた型を作らない。エディタで中身がそのまま見える)。
/** 部品に渡す指定。`on…` 以外は、関数でも渡せる。V は、値でしか渡せない指定の名前 (menu と popover の `open`) */
type Given<P, V extends keyof P = never> = { [K in keyof P]: K extends `on${string}` | V ? P[K] : Lazy<P[K]> };
/** 部品に渡す子。関数は描くときに呼ばれる */
type Kid<C> = Arg<C> | ((s: any) => Arg<C>);

/**
 * 状態を持つ部品の型。作る・変える・描くを、同じ `f(props?, ...children)` で書く。
 *   作る: createX(props, ...children)   必須の指定は、ここで渡す
 *   変える: part(props, ...children)     render の外で呼ぶ。渡した指定だけが変わり、子は渡したときだけ入れ替わる
 *   子の引数を書いたら、それが新しい子 (空の配列や null でも)。書かなければ (part()、part(props))、前の子のまま
 *   描く: part()                         render の中で呼ぶ (指定を渡すと、変えてから描く)
 * 指定は、ふつうのオブジェクトと同じように読み書きもできる (設計書 §72): part.open = true は part({ open: true }) と同じ。
 * C は受け取る子の型で、省略 (never) なら子を取らない部品。
 */
export type Component<P, C = never, V extends keyof P = never> = {
  (...children: Kid<C>[]): RicNode;
  (props: Partial<Given<P, V>> | undefined, ...children: Kid<C>[]): RicNode;
} & ComponentLifecycle & Partial<P> & ([C] extends [never] ? unknown : { children?: Kid<C>[] });
/** `createX(...)` の引数。必須の指定があるときは、props を省略できない */
export type CreateArgs<P, C = never, V extends keyof P = never> = {} extends P ? [props?: Given<P, V>, ...children: Kid<C>[]] | Kid<C>[] : [props: Given<P, V>, ...children: Kid<C>[]];

export interface ComponentLifecycle {
  /** state の 1 段目に置かれたときに、アプリが呼ぶ。host を受け取って初めて notify/portal が使える。 */
  attach(host: Host): void;
  /** キーが消えた・入れ替わった・アプリが外れたときに呼ばれる。イベント解除・内部状態のリセットを行う。 */
  dispose(): void;
  /**
   * app の render サイクルごとに portal へ描画すべき内容を返す (コアの `Part.renderPortal`
   * に当たる)。dialog/menu/popover/toast/tooltip/theme はこれを実装する。状態を持たず
   * portal も使わない部品 (uiButton 等) には無い。
   */
  renderPortal?(): RicNode;
}

/**
 * onanimationend で完了させる処理 (close 後の DOM 除去・open 後の初期フォーカス等) の
 * フォールバック猶予 (ms)。
 *
 * dialog/menu/popover/toast の状態遷移の「完了」を実 CSS アニメーションの animationend に
 * 委ねている箇所は、consumer が `ricdom-ui.css` を読み込み忘れる (または CSS を独自に
 * 差し替えてアニメーションを持たない) と、対応するイベントが永久に発火せず処理が
 * 完了しない (dialog が閉じられない・toast が消えない 等) — 実ブラウザテストで発見した
 * 実害のあるバグ。コアの描画スケジューラが rAF + setTimeout バックストップの二重化
 * (v1 FACT A6) を持つのと同じ考え方で、animationend を待つ全箇所に setTimeout の
 * バックストップを併設する。組み込みテーマの最大 duration (aqua の 600ms) より
 * 十分長く取り、実アニメーションを踏み台にしない。ハンドラ側は「2 回呼ばれても安全」
 * (べき等) であることが前提 (dialog/menu/popover/toast 側で保証)。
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
   * 今の指定と子を、アプリの state で今の値にする (関数で渡したものを呼ぶ。on… は呼ばない)。
   * その場で描く関数 (part) と、浮かぶ層に描く renderPortal の両方が使う。浮かぶ部品 (dialog・menu・popover) は、
   * 描くたびの仕事を renderPortal で行うので、render の中で呼ばれなくても動く (2.0.0-alpha.48、設計書 §77)
   */
  view: (h: Host) => [props: Record<string, unknown>, children: RicNode[]];
  /**
   * 画面に場所の無い部品が render の中で呼ばれたら、開発用のビルドで 1 回だけ知らせる (2.0.0-alpha.48、設計書 §77)。
   * render で呼ぶのは、画面のその場所に何かが出る部品だけ (uiButton と同じ)。how は、代わりにどう書くか
   */
  noPlace: (how: string) => void;
  /**
   * 描く関数を、部品の本体にする。登録の確認・props と子の分け方・指定の検査・指定を持つことを
   * ここでまとめて行い、attach / dispose の既定も付ける。検査の表 (known) は開発用のビルドでだけ渡す。
   */
  part: <I extends ComponentLifecycle, P extends object>(known: PropShapes<P> | false, render: (props: P, children: RicNode[], host: Host) => RicNode) => I;
  /**
   * 指定を変える。render の外で部品を呼んだときと、プロパティに代入したときの、共通の入口 (設計書 §72)。
   * 渡した指定を重ね、子は渡したときだけ入れ替え、値が変わった指定の onXChange に知らせて ({ reason: 'api' })、描き直しを頼む。
   */
  update: (patch: Record<string, unknown>, children?: unknown[]) => void; // children を渡したら (空の配列でも) 入れ替える
  /**
   * 部品を、指定をプロパティとして読み書きできる形にして返す (設計書 §72)。部品を作る関数の最後に 1 回呼ぶ。
   * メソッド (attach・dispose・renderPortal・openAt・show など) は、ここまでに本体に付けておく。
   */
  expose: <I extends object>(inst: I) => I;
}

// ── 指定の検査 (2.0.0-alpha.43、設計書 §68) ──
// JavaScript から使うと型検査が無く、知らない名前・違う形の値は何も言わずに無視されていた。
// 表は `PropShapes<P>` で型と突き合わせるので、props を足して表に書き忘れると型エラーになる。

/** 値の形。'any' は形を見ない */
type PropShape = 'any' | 'boolean' | 'string' | 'number' | 'function' | 'array' | 'node' | 'items';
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

interface AttachGuardOptions {
  /**
   * portal に描画する浮遊部品 (dialog / menu / popover / toast / tooltip) は true。
   * attach 時と毎 render (ensure) で、アプリ専用 portal を top layer に上げる
   * (internal/topLayer.ts、2.0.0-alpha.26)。
   */
  topLayer?: boolean;
  /** `createX(...)` に渡された引数。最初の指定と子になる */
  args?: unknown[];
}

/**
 * 状態を持つ部品で共有する「host 未接続検知」の実装。
 * `componentName` はエラーメッセージに使う (例: 'createDialog')。
 */
export const createAttachGuard = (componentName: string, options: AttachGuardOptions = {}): AttachGuard => {
  let host: Host | null = null;
  let warned = false;
  const { topLayer = false, args } = options;
  const stored: Record<string, any> = {};
  let kids: unknown[] = [];
  // 指定の検査の表 (開発用のビルドでだけ入る)。part() が受け取る
  let known: Record<string, PropShape> | false = (bakedDevMode ?? isDevMode()) && {};
  const told = new Set<string>();
  const check = (props: Record<string, unknown>, children: unknown[]): void => {
    if ((bakedDevMode ?? isDevMode()) && known) checkProps(componentName, children.length && !known.children ? { ...props, children } : props, known, told);
  };
  // 作るとき・変えるとき・描くときで、同じ受け取り方をする: 渡された指定を重ね、子は渡されたときだけ入れ替える。
  // 「渡した」は子の引数を書いたこと (空の配列や null でも)。component() は子を平らにして見えない値を除くので、
  // 部品が受け取った children が空でも、渡さなかったのか空を渡したのかは分からない。呼んだときの引数で決める (gave)。
  // 2.0.0-alpha.46 までは children.length で決めていて、s.x([])・s.x(null)・s.x.children = [] が黙って前の子を残した (設計書 §76)
  const take = (props: Record<string, unknown>, children: unknown[], gave: boolean): null => {
    check(props, children);
    Object.assign(stored, props);
    if (gave) kids = children;
    return null;
  };
  let toldNoPlace = false;
  // 関数で渡された指定と子を、ここで呼ぶ (on… は呼ばない)
  const view = (h: Host): [Record<string, unknown>, RicNode[]] => {
    const now = (v: unknown): unknown => (typeof v === 'function' ? v(h.app) : v);
    const props: Record<string, unknown> = {};
    for (const k in stored) props[k] = k.startsWith('on') ? stored[k] : now(stored[k]);
    return [props, kids.map(now).flat(Infinity as 1).filter((c) => c != null && c !== false) as RicNode[]];
  };
  const guard: AttachGuard = {
    get host() {
      return host;
    },
    props: stored,
    view,
    noPlace: (how) => {
      if ((bakedDevMode ?? isDevMode()) && host?.rendering && !toldNoPlace) {
        toldNoPlace = true;
        console.warn(`ricdom: render calls a ${componentName}() component that has no place on the page. Do not call it in render; ${how}`);
      }
    },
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
            `Put it on the first level of the state: createApp('#app', { part: ${componentName}() }, render)\n` +
            '(a component made inside render, or placed deeper than the first level, is not registered)',
        );
      }
      return null;
    },
    part: <I extends ComponentLifecycle, P extends object>(table: PropShapes<P> | false, render: (props: P, children: RicNode[], host: Host) => RicNode): I => {
      known = table as Record<string, PropShape> | false;
      let gave = false; // 今の呼び出しで子の引数を書いたか (下の inst が、component() に渡す前に数える)
      const call = component<any, unknown>((props, children) => {
        // render の外で呼ばれた = 変えるだけ。プロパティへの代入と同じ入口 (update) を通る。
        // この書き方は廃止予定 (2.0.0-alpha.50)。開発用のビルドは、部品ごとに 1 回、代入での書き方を知らせる。
        // 2.0.0 でこの分岐ごと削除する (設計書 §80)。何も渡さない呼び出しは、変える物が無いので知らせない。
        // アプリに置いていない部品は、render の中か外か分からない。そちらは下の update が「置いていない」と知らせる
        // この if の中では const / let を宣言しない: 宣言があると、本番用のビルドで esbuild が if (false) の中身を
        // 消さずに残す (実測で ricdom-ui.iife.min.js が gzip +170 バイト)。宣言が無ければ、文ごと消える。
        // 「知らせた」の印 '()' は、指定の検査と同じ told に入れる (指定の名前と重ならない文字列。変数や定数を増やすと本番用に残る)
        if (!guard.host?.rendering) {
          if ((bakedDevMode ?? isDevMode()) && guard.host && !told.has('()') && (gave || Object.keys(props).length)) {
            told.add('()');
            console.warn(
              `ricdom: a ${componentName}() component was called outside render to change it. This form is deprecated and 2.0.0 removes it. Assign instead: ${
                Object.keys(props).length + (gave ? 1 : 0) > 1
                  ? `Object.assign(s.key, { ${[...Object.keys(props).map((k) => `${k}: …`), ...(gave ? ['children: […]'] : [])].join(', ')} })`
                  : gave
                    ? 's.key.children = […]'
                    : `s.key.${Object.keys(props)[0]} = …`
              }`,
            );
          }
          guard.update(props, gave ? children : undefined);
          return null;
        }
        take(props, children, gave);
        const h = guard.ensure()!; // 毎回の描画で、portal を最前面の層に上げ直す (topLayer の部品)
        const [p, c] = view(h);
        return render(p as P, c, h);
      }) as (...a: unknown[]) => unknown;
      const inst = ((...a: unknown[]) => {
        gave = gaveChildren(a);
        return call(...a);
      }) as unknown as I;
      if (args?.length) (component<any, unknown>((p, c) => take(p, c, gaveChildren(args))) as (...a: unknown[]) => unknown)(...args); // createX(props, ...children)
      inst.attach = guard.attach;
      inst.dispose = guard.dispose;
      return inst;
    },
    update: (patch, children) => {
      const before = { ...stored };
      take(patch, children ?? [], children !== undefined);
      const h = guard.ensure(); // 登録されていなければ、初回だけ知らせる (指定は持っておく)
      if (!h) return;
      // 値が変わったら onXChange にも知らせる (利用者の操作で変わったときと同じ。理由は 'api')。
      for (const k in patch) if (before[k] !== stored[k] && typeof stored[k] !== 'function') stored[`on${k[0]!.toUpperCase()}${k.slice(1)}Change`]?.(stored[k], { reason: 'api' });
      h.notify();
    },
    // 指定をプロパティとして読み書きする (設計書 §72)。部品は関数なので、名前の重なりを次の順で決める:
    //   1. 部品のメソッド (本体に付けた関数: attach・dispose・renderPortal・openAt・show など): 読める。代入は知らせて無視
    //   2. 指定 (stored): 読み書きできる。代入は update と同じ (部品を呼んだときと同じ)。delete で消せる。
    //      関数で渡した指定 (on… 以外) は、読むとアプリの state で呼んだ値になる (render が見る値と同じ)。アプリに置く前は関数のまま
    //   3. 関数がもともと持つ name・length は見せない (指定の name と取り違えないため。無ければ undefined)
    //   4. それ以外 (call・bind・Symbol など) は関数のまま
    // スナップショット ({ ...part }・Object.keys・for…in) は、どの部品でも同じ規則 (設計書 §72.4):
    //   - 並ぶのは、部品が持っている指定: 渡した指定と、部品の値 (渡さなくても既定の値で入っている)。children とメソッドは並ばない
    //   - 値は、読んだときと同じ (関数で渡した指定は state で呼んだ値。on… は関数のまま)
    //   - 浅いコピー (配列やオブジェクトは、部品が持っているものそのもの)
    // 部品は関数なので、JSON.stringify(part) は undefined、JSON.stringify(app) からは抜ける (JavaScript の関数と同じ)。
    // toJSON は持たせない: 持たせると JSON.stringify(app) に部品が入り、読み込みで Object.assign(app, saved) と
    // 書くと部品がただのオブジェクトに置き換わって外れる (設計書 §70.6 の「保存しても困らない」が崩れる)。JSON は { ...part } から作る。
    expose: <I extends object>(inst: I): I => {
      const own = (t: object, k: string): boolean => Object.prototype.hasOwnProperty.call(t, k) && k !== 'name' && k !== 'length';
      const read = (k: string): unknown => (typeof stored[k] === 'function' && !k.startsWith('on') && guard.host ? stored[k](guard.host.app) : stored[k]);
      return new Proxy(inst, {
        get: (t, k) => {
          if (typeof k !== 'string') return Reflect.get(t, k);
          if (own(t, k)) return (t as Record<string, unknown>)[k];
          if (k === 'children') return kids;
          if (k in stored || k === 'name' || k === 'length') return read(k);
          return Reflect.get(t, k);
        },
        set: (t, k, v) => {
          if (typeof k !== 'string') return Reflect.set(t, k, v);
          if (own(t, k)) console.error(`ricdom: ${k} of ${componentName} is a method; it cannot be assigned.`);
          else if (k === 'children') guard.update({}, Array.isArray(v) ? v : [v]);
          else guard.update({ [k]: v });
          return true;
        },
        deleteProperty: (_t, k) => {
          if (typeof k === 'string' && k in stored) {
            delete stored[k];
            guard.host?.notify();
          }
          return true;
        },
        has: (t, k) => (typeof k === 'string' && k in stored) || Reflect.has(t, k),
        ownKeys: () => Object.keys(stored),
        getOwnPropertyDescriptor: (_t, k) => (typeof k === 'string' && k in stored ? { value: read(k), writable: true, enumerable: true, configurable: true } : undefined),
      });
    },
  };
  return guard;
};

/**
 * 子の引数を書いたか。component() と同じ分け方: 最初の引数が「tag を持たない object」なら props で、その後ろが子。
 * props の中の children も子。最初の引数の undefined は「props を省いた」(f(props?, ...children) の型どおり) として数えない
 */
const gaveChildren = (args: unknown[]): boolean => {
  const first = args[0];
  if (first === undefined) return args.length > 1;
  if (typeof first === 'object' && first !== null && !Array.isArray(first) && typeof (first as { tag?: unknown }).tag !== 'string') return args.length > 1 || 'children' in first;
  return true;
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
  // 既定値は、作った時から props にある (描く前に s.x.open を読んでも、既定が読める)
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
