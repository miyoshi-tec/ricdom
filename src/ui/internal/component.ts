// ricdom/ui — Component<P> 契約の内部ヘルパー (設計書 §3.4/A)
//
// 状態を持つ部品 (dialog/popup/toast/tooltip) は `app.use(createXxx())` で登録して
// 初めて host ({ notify, portal, app }) を受け取る。use() を経由せず render 内で
// 直接呼ばれた場合は「初回だけ console.error し、何も描画しない (NOOP)」ことで
// 検知する — v1 の __notify 暗黙注入と違い、置き場所を間違えようがない構造にする
// (設計書 A)。4 部品共通のこの挙動を 1 箇所にまとめる。

// パッケージ内部では相対パスでコア (`ricdom`) を参照する (self-reference は npm link 等が
// 無いと解決できないため。公開後の consumer は `import type { Host } from 'ricdom'` を使う)。
import { component, type ComponentFn } from '../../tags.js';
import type { Host, RicNode } from '../../types.js';
import { warnIfStylesMissing } from '../injectStyles.js';
import { bakedDevMode, isDevMode } from './pureHelpers.js';
import { promotePortalToTopLayer } from './topLayer.js';

export type { Host };

// 設計書 A。
/**
 * `app.use(part)` に渡す部品の型。呼び方はタグや状態を持たない部品と同じ `part(props?, ...children)`。
 * C は受け取る子の型で、省略 (never) なら子を取らない部品。
 */
export type Component<P, C = never> = ComponentFn<P, C> & ComponentLifecycle;

export interface ComponentLifecycle {
  /** app.use() が登録時に呼ぶ。host を経由して初めて notify/portal が使えるようになる。 */
  attach(host: Host): void;
  /** app.unmount() 等で登録解除される際に呼ばれる。イベント解除・内部状態のリセットを行う。 */
  dispose(): void;
  /**
   * app の render サイクルごとに portal へ描画すべき内容を返す (コアの `UsePart.renderPortal`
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
  attach: (host: Host) => void;
  dispose: () => void;
  /** host が無ければ (= use() されていなければ) 初回だけ console.error して null を返す */
  ensure: () => Host | null;
  /**
   * 描く関数を、部品の本体にする。登録の確認・props と子の分け方・指定の検査をここでまとめて行い、
   * attach / dispose の既定も付ける。検査の表 (known) は開発用のビルドでだけ渡す (呼び出し側の DEV && {...})。
   */
  part: <I extends Component<any, any>, P extends object>(known: PropShapes<P> | false, render: (props: P, children: RicNode[], host: Host) => RicNode) => I;
}

// ── 指定の検査 (2.0.0-alpha.43、設計書 §68) ──
// JavaScript から使うと型検査が無く、知らない名前・違う形の値は何も言わずに無視されていた。
// 表は `PropShapes<P>` で型と突き合わせるので、props を足して表に書き忘れると型エラーになる。

/** 値の形。'any' は形を見ない */
export type PropShape = 'any' | 'boolean' | 'string' | 'number' | 'function' | 'array' | 'map' | 'node' | 'items';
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
      any: '', boolean: 'true か false ', string: '文字列', number: '数値', function: '関数', array: '配列',
      map: '{ キー: true } の形のオブジェクト', node: '文字列か uiButton(…) などのノード', items: '[{ key, label, children }] の形の配列',
    };
    const fits = (v: unknown, shape: PropShape): boolean => {
      if (shape === 'any' || v === null) return true;
      if (shape === 'array') return Array.isArray(v);
      if (shape === 'map') return isObject(v);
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
          ? `ricdom: ${name} の "${key}" には、${hints[shape]}を渡してください。`
          : `ricdom: ${name} に "${key}" という指定はありません。使えるのは: ${Object.keys(known).join(', ')}`,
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
  /** `create…()` に渡された引数。どの部品も引数を取らないので、渡されていたら開発用のビルドで知らせる */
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
  if ((bakedDevMode ?? isDevMode()) && isObject(args?.[0])) {
    console.warn(`ricdom: ${componentName}() は引数を取りません。指定は、描くときに渡してください: part({ ${Object.keys(args![0] as object).join(', ')} })`);
  }

  const guard: AttachGuard = {
    get host() {
      return host;
    },
    attach: (h: Host) => {
      host = h;
      warned = false; // 再 attach (再 use()) されたら警告状態もリセットする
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
          `RicDOM UI: ${componentName}() は app.use() で登録されていません。\n` +
            `✅ 例: const part = app.use(${componentName}()); render 内で part({ ... }) を呼んでください。\n` +
            '   (use() を経由しない呼び出しは host が無いため、何も描画されません)',
        );
      }
      return null;
    },
    part: <I extends Component<any, any>, P extends object>(known: PropShapes<P> | false, render: (props: P, children: RicNode[], host: Host) => RicNode): I => {
      const told = new Set<string>();
      const inst = component<any>((props, children) => {
        const h = guard.ensure();
        if (!h) return null;
        if ((bakedDevMode ?? isDevMode()) && known) checkProps(componentName, children.length && !known.children ? { ...props, children } : props, known as Record<string, PropShape>, told);
        return render(props as P, children, h);
      }) as unknown as I;
      inst.attach = guard.attach;
      inst.dispose = guard.dispose;
      return inst;
    },
  };
  return guard;
};

// ── 状態の持ち方 (2.0.0-alpha.43、設計書 §68) ──
// 状態 x を持つ部品は、どれも x (アプリが持つ値) / defaultX (最初の値だけ渡し、部品が持つ) /
// onXChange(next, …) (変わる、または変えたい) の 3 つで受ける。以前は部品ごとに書いていて、
// 通知がアプリ持ちのときだけ来る部品と、いつも来る部品があった。

export interface PartValue<T> {
  /** 毎 render 呼ぶ。今の値を返す */
  read(value: T | undefined, first: T | undefined, onChange: ((next: T, ...info: any[]) => void) | undefined): T;
  get(): T;
  /** 利用者の操作か、ハンドルのメソッドによる変更。アプリが値を持つときは知らせるだけ */
  change(next: T, ...info: unknown[]): void;
}

export const createPartValue = <T>(guard: AttachGuard, initial: T): PartValue<T> => {
  let current = initial;
  let controlled = false;
  let settled = false; // defaultX は最初の 1 回だけ効く
  let onChange: ((next: T, ...info: any[]) => void) | undefined;
  return {
    read: (value, first, handler) => {
      controlled = value !== undefined;
      if (value !== undefined) current = value;
      else if (!settled && first !== undefined) current = first;
      if (controlled || first !== undefined) settled = true;
      onChange = handler;
      return current;
    },
    get: () => current,
    change: (next, ...info) => {
      settled = true;
      if (!controlled) {
        current = next;
        guard.host?.notify();
      }
      onChange?.(next, ...info);
    },
  };
};
