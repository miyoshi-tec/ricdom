// ricdom/ui — Component<P> 契約の内部ヘルパー (設計書 §3.4/A)
//
// 状態を持つ部品は、アプリの state の 1 段目に置かれて初めて host ({ notify, portal, roots, app, rendering }) を
// 受け取る。置かれていない部品を描くと「初回だけ console.error し、何も描画しない」。
// 作る・描くを同じ `f(props?, ...children)` で受ける仕組み (guard.part) も、ここの 1 か所。設計書 §70。
//
// 原則 (2.0.0-alpha.57): 描画によって、部品が持っている物は書き換わらない。規則は 2 つ。
//   - 呼ぶ = 描く。渡した指定と子は、その描画の、その場所だけで使う (次に省けば、持っている物に戻る)
//   - 代入 = 変える。代入した値は、次に代入するまで残る
// 描く値は「渡した値 → 持っている値 → 部品の既定」の順に、最初にあった物。決めるのは下の pick の 1 か所。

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
// - `reason`: 何が変えたか。'api' = アプリのコードが代入で変えた。'user' = 利用者の操作。
//   dialog は開き方・閉じ方が何通りもあるので、'user' の代わりに、使ったものの名前が入る
//   ('close-button' / 'escape' / 'overlay')。
// - どの項目かは、名前の付いた欄で渡す (accordion の `key`、tweakPanel の `path`)。利用者の操作のときだけ入る。
// 型は、各部品の props にそのまま書く (名前の付いた型を作らない。エディタで中身がそのまま見える)。
/** 部品に渡す指定。`on…` 以外は、関数でも渡せる。V は、値でしか渡せない指定の名前 (menu と popover の `open`) */
type Given<P, V extends keyof P = never> = { [K in keyof P]: K extends `on${string}` | V ? P[K] : Lazy<P[K]> };
/** 部品に渡す子。関数は描くときに呼ばれる */
type Kid<C> = Arg<C> | ((s: any) => Arg<C>);

/**
 * 状態を持つ部品の型。作る・描くを、同じ `f(props?, ...children)` で書き、変えるのは代入。
 *   作る: createX(props, ...children)   必須の指定は、ここで渡す
 *   描く: part(props?, ...children)      render の中で呼ぶ。渡した指定と子は、その描画のその場所だけで使う。
 *         渡さなかった物と、undefined を渡した指定は、部品が持っている物。子の引数を書いたら、空の配列や null でも、それが子
 *   変える: part.open = true             次に代入するまで残る。子は part.children = […]
 *   読む: part.open                      部品が持っている値 (描くときに渡した値ではない)
 * render の外で指定や子を渡して呼ぶと、エラーを出して何も変えない (2.0.0-alpha.57。設計書 §72・§80)。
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

/** 描くときに渡された指定。子の引数を書いたら children も入る。描いた場所ごとの物で、部品には残さない */
export type PlaceProps = Record<string, any>;

export interface AttachGuard {
  readonly host: Host | null;
  /** 部品が持っている指定: 作るときに渡した物と、代入した物。描画では書き換えない */
  readonly props: Record<string, any>;
  /** 部品が自分で変える値の既定。持っている値が無いときに、読むたびに決める (createPartValue が入れる) */
  readonly defaults: Record<string, () => unknown>;
  attach: (host: Host) => void;
  dispose: () => void;
  /** host が無ければ (= 登録されていなければ) 初回だけ console.error して null を返す */
  ensure: () => Host | null;
  /** 今の値: 渡した値 → 持っている値 → 部品の既定。関数で渡した物は、アプリの state で呼ぶ (on… は呼ばない) */
  pick: (name: string, given?: PlaceProps) => unknown;
  /**
   * 描くのに使う指定と子を、アプリの state で今の値にする (関数で渡したものを呼ぶ。on… は呼ばない)。
   * その場で描く関数 (part) と、浮かぶ層に描く renderPortal の両方が使う。浮かぶ部品 (dialog・menu・popover) は、
   * 描くたびの仕事を renderPortal で行うので、render の中で呼ばれなくても動く (2.0.0-alpha.48、設計書 §77)
   */
  view: (h: Host, given?: PlaceProps) => [props: Record<string, unknown>, children: RicNode[]];
  /** 子を今の値にする。子を lazy にした部品が、開いているときだけ呼ぶ (閉じている間は中身の関数を呼ばない) */
  kids: (h: Host, given?: PlaceProps) => RicNode[];
  /** 値が変わったことを onXChange に知らせる。given は、操作した場所を描いたときの指定 (代入のときは省く) */
  tell: (name: string, next: unknown, detail: object, given?: PlaceProps) => void;
  /**
   * 描く関数を、部品の本体にする。登録の確認・props と子の分け方・指定の検査を
   * ここでまとめて行い、attach / dispose の既定も付ける。検査の表 (known) は開発用のビルドでだけ渡す。
   * 描く関数の最後の引数 given は、この場所で渡された指定 (createPartValue と kids に渡す)。
   *
   * 画面に場所の無い部品 (dialog・menu・popover・toast・theme) は、描く関数の代わりに「代わりにどう書くか」の文を渡す
   * (開発用のビルドでだけ。製品用は false)。render で呼ぶのは、画面のその場所に何かが出る部品だけ (uiButton と同じ、
   * 設計書 §77) なので、render の中で呼ばれたら 1 回知らせる。指定を渡していたらエラー (製品用も) で、何も変えない
   */
  part: <I extends ComponentLifecycle, P extends object>(
    known: PropShapes<P> | false,
    render: ((props: P, children: RicNode[], host: Host, given: PlaceProps) => RicNode) | string | false,
  ) => I;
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
  /**
   * 閉じている間は作らない中身 (2.0.0-alpha.53、設計書 §85.4)。view は、ここに挙げた指定を関数のまま返し、
   * 'children' を挙げたら子を返さない。部品は開いているときだけ、子は kids()、指定は now() で今の値にする
   */
  lazy?: string[];
}

/**
 * 状態を持つ部品で共有する「host 未接続検知」の実装。
 * `componentName` はエラーメッセージに使う (例: 'createDialog')。
 */
export const createAttachGuard = (componentName: string, options: AttachGuardOptions = {}): AttachGuard => {
  let host: Host | null = null;
  let warned = false;
  const { topLayer = false, args } = options;
  const lazy = new Set(options.lazy);
  // 部品が持っている指定と子。書き換えるのは、作るとき・代入・利用者の操作だけ (描画では書き換えない)
  const stored: Record<string, any> = Object.create(null); // 原型なし: `k in stored` が toString などに当たらない (`${s.tabs}` が例外になっていた)
  let kids: unknown[] = [];
  const defaults: Record<string, () => unknown> = Object.create(null); // 原型が無い理由は stored と同じ
  // 今の回の描画で渡された指定を、描いた場所の全部で合わせた物。代入の知らせ (onXChange) を、render で渡された関数に
  // 届けるためだけに使う。描く値には使わない (描く値は場所ごとの given)。
  // 1 回の描画の中で何か所にも描かれるので、描くたびに入れ替えると、後の場所が on… を渡さないだけで届かなくなる。
  // 描き直されていない間 (閉じた dialog の中で止まっている、など) は、最後に描いた回の物のまま
  let drawn: PlaceProps = {};
  let passDone = true;
  // 指定の検査の表 (開発用のビルドでだけ入る)。part() が受け取る
  let known: Record<string, PropShape> | false = (bakedDevMode ?? isDevMode()) && {};
  const told = new Set<string>();
  const check = (props: Record<string, unknown>, children: unknown[]): void => {
    if ((bakedDevMode ?? isDevMode()) && known) checkProps(componentName, children.length && !known.children ? { ...props, children } : props, known, told);
  };
  const isOn = (k: string): boolean => k.startsWith('on');
  const has = (k: string): boolean => k in stored || k in defaults;
  const orDefault = (k: string, v: unknown): unknown => v ?? (k in defaults ? defaults[k]!() : v);
  const pick = (k: string, given: PlaceProps = stored): unknown => {
    const v = k in given ? given[k] : stored[k];
    return orDefault(k, typeof v === 'function' && !isOn(k) && host ? v(host.app) : v);
  };
  // 関数で渡された指定と子を、ここで呼ぶ (on… は呼ばない)
  const view = (h: Host, given: PlaceProps = {}): [Record<string, unknown>, RicNode[]] => {
    const props: Record<string, unknown> = {};
    for (const k in { ...stored, ...given }) if (k !== 'children') props[k] = lazy.has(k) ? (k in given ? given : stored)[k] : pick(k, given);
    return [props, lazy.has('children') ? [] : kidsOf(h, given)];
  };
  const kidsOf = (h: Host, given: PlaceProps = {}): RicNode[] =>
    ((given.children ?? kids) as unknown[]).map((c) => now(c, h)).flat(Infinity as 1).filter((c) => c != null && c !== false) as RicNode[];
  const tell = (k: string, next: unknown, detail: object, given = drawn): void => {
    if (k in drawn) drawn[k] = next; // 次に描くまで、知らせた値を「アプリが持っている値」とみなす (下の set の比べ方)
    const name = `on${k[0]!.toUpperCase()}${k.slice(1)}Change`;
    (given[name] ?? stored[name])?.(next, detail);
  };
  let refused = false;
  const guard: AttachGuard = {
    get host() {
      return host;
    },
    props: stored,
    defaults,
    pick,
    view,
    kids: kidsOf,
    tell,
    attach: (h: Host) => {
      if (host && host.app !== h.app) console.error(`ricdom: one ${componentName}() component is in two apps. Make one for each app.`);
      host = h;
      warned = false; // 登録し直されたら警告状態もリセットする
      if (typeof document !== 'undefined') warnIfStylesMissing(document);
      if (topLayer) promotePortalToTopLayer(h.portal);
    },
    dispose: () => {
      host = null;
      drawn = {};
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
    part: <I extends ComponentLifecycle, P extends object>(
      table: PropShapes<P> | false,
      render: ((props: P, children: RicNode[], host: Host, given: PlaceProps) => RicNode) | string | false,
    ): I => {
      known = table as Record<string, PropShape> | false;
      // 子を渡したかは、子の引数を書いたこと (空の配列や null でも)。component() は子を平らにして見えない値を除くので、
      // 部品が受け取った children が空でも、渡さなかったのか空を渡したのかは分からない。呼んだときの引数で決める (設計書 §76)
      let gave = false; // 今の呼び出しで子の引数を書いたか (下の inst が、component() に渡す前に数える)
      const call = component<any, unknown>((given, children) => {
        const h = guard.ensure(); // 毎回の描画で、portal を最前面の層に上げ直す (topLayer の部品)
        if (!h) return null;
        // undefined を渡した指定は、渡していないのと同じ (ui… の部品の引数の既定と同じ)。null は渡した値
        for (const k in given) if (given[k] === undefined) delete given[k];
        if (!h.rendering || typeof render !== 'function') {
          // 呼ぶ = 描く。描く所でなければ、渡された物は使わない。黙って捨てずに知らせる (開発用と製品用の両方)。
          // render の中は描くたびに通るので 1 回だけ。何も渡さない呼び出しは、render の外では何も起きない
          if (gave || Object.keys(given).length) {
            if (!h.rendering || !refused)
              console.error(
                `ricdom: a ${componentName}() component was called with props or children ${h.rendering ? 'in render, but it has no place on the page' : 'outside render'}. Nothing changes. To change it, assign: s.key.prop = …`,
              );
            refused ||= h.rendering;
          } else if ((bakedDevMode ?? isDevMode()) && h.rendering && !told.has('()')) {
            // この if の中では const / let を宣言しない: 宣言があると、製品用のビルドで esbuild が中身を消さずに残す。
            // 「知らせた」の印 '()' は、指定の検査と同じ told に入れる (指定の名前と重ならない文字列)
            told.add('()');
            console.warn(`ricdom: render calls a ${componentName}() component that has no place on the page. Do not call it in render; ${render as string}`);
          }
          return null;
        }
        check(given, children);
        if (gave) given.children = children;
        if (passDone) {
          // この回で最初に描いた場所。回の終わりは、描画を呼んだ処理の終わり (tooltip.ts の場所の数え方と同じ)
          passDone = false;
          drawn = {};
          queueMicrotask(() => {
            passDone = true;
          });
        }
        Object.assign(drawn, given);
        const [p, c] = view(h, given);
        return render(p as P, c, h, given);
      }) as (...a: unknown[]) => unknown;
      const inst = ((...a: unknown[]) => {
        gave = gaveChildren(a);
        return call(...a);
      }) as unknown as I;
      // createX(props, ...children)
      if (args?.length)
        (component<any, unknown>((props, children) => {
          check(props, children);
          Object.assign(stored, props);
          if (gaveChildren(args)) kids = children;
          return null;
        }) as (...a: unknown[]) => unknown)(...args);
      inst.attach = guard.attach;
      inst.dispose = guard.dispose;
      return inst;
    },
    // 指定をプロパティとして読み書きする (設計書 §72)。部品は関数なので、名前の重なりを次の順で決める:
    //   1. 部品のメソッド (本体に付けた関数: attach・dispose・renderPortal・openAt・show など): 読める。代入は知らせて無視
    //   2. 指定 (stored): 読み書きできる。読むのは、いつも部品が持っている値 (描くときに渡した値ではない)。delete で消せる。
    //      関数で渡した指定 (on… 以外) は、読むとアプリの state で呼んだ値になる (render が見る値と同じ)。アプリに置く前は関数のまま
    //   3. 関数がもともと持つ name・length は見せない (指定の name と取り違えないため。無ければ undefined)
    //   4. それ以外 (call・bind・Symbol など) は関数のまま
    // スナップショット ({ ...part }・Object.keys・for…in) は、どの部品でも同じ規則 (設計書 §72.4):
    //   - 並ぶのは、部品が持っている指定: 渡した指定と、部品が自分で変える値 (渡さなくても既定の値で並ぶ)。children とメソッドは並ばない
    //   - 値は、読んだときと同じ (関数で渡した指定は state で呼んだ値。on… は関数のまま)
    //   - 浅いコピー (配列やオブジェクトは、部品が持っているものそのもの)
    // 部品は関数なので、JSON.stringify(part) は undefined、JSON.stringify(app) からは抜ける (JavaScript の関数と同じ)。
    // toJSON は持たせない: 持たせると JSON.stringify(app) に部品が入り、読み込みで Object.assign(app, saved) と
    // 書くと部品がただのオブジェクトに置き換わって外れる (設計書 §70.6 の「保存しても困らない」が崩れる)。JSON は { ...part } から作る。
    expose: <I extends object>(inst: I): I => {
      const own = (t: object, k: string): boolean => Object.prototype.hasOwnProperty.call(t, k) && k !== 'name' && k !== 'length';
      // 代入: 持っている値を変え、値が変わったら onXChange に知らせて (利用者の操作で変わったときと同じ。理由は 'api')、
      // 描き直しを頼む。render で値を渡している間は、見た目は渡した値のまま。持っている値が同じでも、渡されている値と
      // 違えば知らせる (値を持っているアプリに「この値にする」が届かないと、代入が黙って効かない)
      const assign = (k: string, v: unknown): void => {
        const was = orDefault(k, stored[k]);
        if (k === 'children') check({}, (kids = Array.isArray(v) ? v : [v]));
        else {
          check({ [k]: v }, []);
          stored[k] = v;
        }
        const h = guard.ensure(); // 登録されていなければ、初回だけ知らせる (指定は持っておく)
        if (!h) return;
        if (k !== 'children' && typeof stored[k] !== 'function') {
          const next = pick(k);
          if (next !== was || next !== pick(k, drawn)) tell(k, next, { reason: 'api' });
        }
        h.notify();
      };
      return new Proxy(inst, {
        get: (t, k) => {
          if (typeof k !== 'string') return Reflect.get(t, k);
          if (own(t, k)) return (t as Record<string, unknown>)[k];
          if (k === 'children') return kids;
          if (has(k) || k === 'name' || k === 'length') return pick(k);
          return Reflect.get(t, k);
        },
        set: (t, k, v) => {
          if (typeof k !== 'string') return Reflect.set(t, k, v);
          if (own(t, k)) console.error(`ricdom: ${k} of ${componentName} is a method; it cannot be assigned.`);
          else assign(k, v);
          return true;
        },
        deleteProperty: (_t, k) => {
          if (typeof k === 'string' && k in stored) {
            delete stored[k];
            guard.host?.notify();
          }
          return true;
        },
        has: (t, k) => (typeof k === 'string' && has(k)) || Reflect.has(t, k),
        ownKeys: () => Object.keys({ ...stored, ...defaults }),
        getOwnPropertyDescriptor: (_t, k) => (typeof k === 'string' && has(k) ? { value: pick(k), writable: true, enumerable: true, configurable: true } : undefined),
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
// 部品が自分で変える値。描いた場所ごとに 1 つ作る (createPartValue(…)(given))。イベントの関数はこれを閉じ込めて、操作した
// 場所の値と on… を使う (1 つの部品を 2 か所に描いて、片方にだけ値を渡しても、混ざらない)。
//   - 値を渡していない場所: 利用者の操作で、部品が持っている値を変えて描き直す
//   - 値を渡した場所: 部品が持っている値は変えず、onXChange で知らせるだけ。関数で持っている値 (アプリの state から決まる) も同じ
export interface PartValue<T> {
  /** 今の値 (渡した値 → 持っている値 → 部品の既定) */
  get(): T;
  /** 利用者の操作による変更。detail は onXChange の 2 番目の引数に足す欄 (reason を渡さなければ 'user') */
  change(next: T, detail?: object): void;
}

/** fallback は部品の既定。読むたびに決めるので、何も書き込まない (渡さなくても {...part} に並び、描く前から読める) */
export const createPartValue = <T>(guard: AttachGuard, name: string, fallback: () => T): ((given?: PlaceProps) => PartValue<T>) => {
  guard.defaults[name] = fallback;
  return (given = {}) => ({
    get: () => guard.pick(name, given) as T,
    change: (next, detail) => {
      // 渡された値は、次に描くまでの間だけ書き換える: 描画を待たずに続けて操作したとき (矢印キーの連打など)、
      // 前の操作の続きから数える。描き直せば、アプリが渡した値になる
      const from = name in given ? given : guard.props;
      if (typeof from[name] !== 'function') from[name] = next;
      guard.host?.notify();
      guard.tell(name, next, { reason: 'user', ...detail }, given);
    },
  });
};
