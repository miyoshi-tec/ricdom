// ricdom/ui — テーマ (設計書 §4、§72、§87)
//
// 2.0.0-alpha.55 (設計書 §87、CSS の B 案): テーマの指定は `{ palette, style }` の 2 つになった。
//   - palette: パレットの名前。要素に data-ricdom-theme="名前" を書くだけで、値は CSS にある (cssTemplates.ts の THEME_CSS)。
//     'auto' は OS の明暗に従う (CSS の color-scheme: light dark)。
//   - style: テーマを当てる要素の style (CSS の変数も、ふつうのプロパティも)。強調の色を変える・行ごと詰めるなど。
//   alpha.54 までの density (余白の組 3 つ)・fontSize (文字の大きさ 3 つ)・vars (変数を直接) は無くした (互換の処理は持たない、
//   オーナー決定)。余白は style の '--ric-space'、文字の大きさは style の fontSize、変数は style にそのまま書く。
//   古い指定を渡すと、知らない指定として開発用のビルドが知らせる (createTheme は部品の props の検査、applyTheme は下の検査)。
//   テーマは文字の大きさを持たない: 部品はページの文字を受け継ぐ (ブラウザの既定 16px なら 1 行の部品は 42px)。
//
// 2.0.0-alpha.46 (設計書 §72): テーマは state に置く部品 `createTheme(…)` になった。アプリのマウント先 (と portalTo の入れ物) に
// 当て、`s.theme.palette = 'dark'` で変わり、アプリを外すと消える。`applyTheme(el, 同じ指定)` は、アプリの外の要素に当てるために残す。
//
// v1 (ric_ui/context.js の make_css_vars) からの違い: 文字列を返さず要素に直接当てる。`:root` は使わない (同じページの要素ごとに
// 別のテーマを持てる、v1 踏襲)。無効なパレットの名前は黙って既定にせず知らせる (2.0.0-alpha.7。ricdom/ui はコアへの実行時の
// 依存を持たないので、開発用かどうかは internal/pureHelpers.ts の複製で見る)。

import { type Component, type CreateArgs, createAttachGuard } from './internal/component.js';
import { bakedDevMode, isDevMode } from './internal/pureHelpers.js';
import type { StyleValue } from '../types.js';

export type ThemeName = 'light' | 'dark' | 'teal' | 'cyber' | 'aqua' | 'glass' | 'glass-dark' | 'auto';

/** テーマの指定。createTheme の props と applyTheme の 2 番目の引数で同じ */
export interface ThemeProps {
  /** 色と形 (既定 'light')。'auto' は OS の明暗 (prefers-color-scheme) に従う */
  palette?: ThemeName;
  /**
   * テーマを当てる要素の style。CSS の変数も、ふつうのプロパティも書ける (コアの style と同じ形):
   *   { '--ric-color-accent': '#be185d', '--ric-space': '.25em', fontSize: '14px', background: 'transparent' }
   */
  style?: StyleValue;
}

// パレットの名前の一覧。名前ごとの値は CSS にある (cssTemplates.ts の THEME_CSS。`[data-ricdom-theme="名前"]`)。
// 型 (ThemeName) とこの一覧の食い違いは型のエラーになる (satisfies で、型の名前をすべて持つことを確かめる)。
const PALETTE_NAMES = ['light', 'dark', 'teal', 'cyber', 'aqua', 'glass', 'glass-dark', 'auto'] as const satisfies readonly ThemeName[];
type MissingPalette = Exclude<ThemeName, (typeof PALETTE_NAMES)[number]>;
// 一覧に足りない名前があると、この行が型のエラーになる (MissingPalette が never でなくなる)
const paletteNamesComplete: MissingPalette extends never ? true : never = true;
void paletteNamesComplete;

// 凍結する (2.0.0-alpha.57): 上の一覧そのもので、名前の検査も使う。書き換えられると、ページのほかのアプリの検査まで変わる
/** `palette` に渡せる名前の一覧 (書き換えられない)。選択欄の候補に使う: `bindSelect(s.theme, 'palette', { options: palettes })` */
export const palettes: readonly ThemeName[] = /* @__PURE__ */ Object.freeze(PALETTE_NAMES);

// style のキーを、CSSStyleDeclaration の setProperty に渡せる名前にする (fontSize → font-size。--ric-* と kebab はそのまま)。
// コアの style (dom.ts) は el.style[key] に書くが、ここでは !important を外す・前の値を覚えて戻すために、
// getPropertyValue / getPropertyPriority / removeProperty と同じ名前で扱う。
const cssName = (key: string): string => (key.startsWith('--') ? key : key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));

// applyTheme が前回その要素に書いた style の名前。今回の指定に無い名前は消す (前のテーマの値を残さない。2.0.0-alpha.21、App-B 報告 #6)。
const written = new WeakMap<Element, string[]>();

// v1 の make_css_vars 後継 (`:root` を使わないのは設計書 §4)。2.0.0-alpha.55 で、パレットの値を CSS に移した
// (alpha.54 までは、パレット・密度・文字の大きさの表から CSS 変数 30 個ほどを要素の style に書いていた)。
/**
 * 要素にテーマを当てる: `data-ricdom-theme` 属性にパレットの名前を書き、`style` を要素の inline style に書く。
 * 色・余白・角・動きの値はパレットごとに ricdom-ui.css にあり、属性で選ばれる。要素の地と文字の色を塗るのも CSS
 * (`:where([data-ricdom-theme])`、詳細度 0)。`:root` は使わない (同じページの要素ごとに別のテーマを持てる)。
 *
 * 前回この関数が書いた style のうち、今回の `style` に無いものは消す。ほかの inline style (アプリが自分で書いた物) には触らない。
 * 属性は、変わったときだけ書く (同じ指定で呼び直しても要素に何も書かない)。
 */
export const applyTheme = (el: Element, opts: ThemeProps = {}): void => {
  if (!el || typeof (el as HTMLElement).style === 'undefined') {
    console.error('ricdom: the first argument of applyTheme must be a DOM element.');
    return;
  }
  const { palette, style: own = {} } = opts;
  let name: ThemeName = palette ?? 'light';
  // 知らない指定と知らない名前は、黙って既定にせず知らせる (開発用のビルドだけ。alpha.54 までの density・fontSize・vars もここで知らせる)
  if (bakedDevMode ?? isDevMode()) {
    for (const key of Object.keys(opts)) {
      if (key !== 'palette' && key !== 'style') console.warn(`ricdom: applyTheme has no option "${key}". Available: palette, style`);
    }
  }
  if (!(PALETTE_NAMES as readonly string[]).includes(name)) {
    (bakedDevMode ?? isDevMode()) && console.warn(`ricdom: theme: palette "${String(name)}" is not valid (valid: ${PALETTE_NAMES.join(' / ')}). The default light is used.`);
    name = 'light';
  }
  const style = (el as HTMLElement).style;
  const keys = Object.keys(own).map(cssName);
  for (const key of written.get(el) ?? []) if (!keys.includes(key)) style.removeProperty(key);
  // !important の付いた値は、先に消してから書く (2.0.0-alpha.54)。WebKit は、!important のカスタムプロパティを priority なしの
  // setProperty で書いても何も変えない (例外も出ない)。Chromium と Firefox は置き換える。3 つのブラウザでテーマの値が入るように
  // そろえる。!important の無い値は消さない (同じ値なら、ブラウザは何もしない)。
  for (const [key, val] of Object.entries(own)) {
    const prop = cssName(key);
    if (style.getPropertyPriority(prop)) style.removeProperty(prop);
    if (style.getPropertyValue(prop) !== String(val)) style.setProperty(prop, String(val));
  }
  written.set(el, keys);
  if (el.getAttribute('data-ricdom-theme') !== name) el.setAttribute('data-ricdom-theme', name);
};

// ── createTheme: アプリのテーマを持つ部品 (2.0.0-alpha.46、設計書 §72) ──
// state の 1 段目に置く。アプリのマウント先 (host.roots) に applyTheme で当てる。portal はマウント先の中にあるので、
// dialog や toast にも届く (portalTo のときは、アプリ専用の入れ物にも当てる)。document.body には触らない。
// 描かなくても効く (createToast と同じ)。指定の変化は、部品を呼んでも代入しても同じ入口を通って描き直しになり、
// 描くたびに当て直す (関数で渡した指定が state に従うため。同じ指定なら applyTheme は要素に何も書かない)。

export interface ThemeInstance extends Component<ThemeProps> {}

// 要素にテーマを当てている部品。同じアプリに 2 つ置くと、同じ要素を取り合うので知らせる
const themeOwners = new WeakMap<Element, object>();

// テーマが触るもの: inline style のうち style の指定に書いた名前と、属性 data-ricdom-theme。
// 名前ごとに、初めて書く前の値を覚えておき、外すときに元に戻す (前からあった値は、値も !important も元どおり。無かった物は消す)。
// 部品の指定が変わって書く名前が増えても、増えた名前は初めて書く前に覚える。
interface Saved { style: Map<string, [value: string, priority: string]>; attr: string | null }
const saveStyle = (el: Element, saved: Saved, keys: string[]): void => {
  const style = (el as HTMLElement).style;
  for (const key of keys) if (!saved.style.has(key)) saved.style.set(key, [style.getPropertyValue(key), style.getPropertyPriority(key)]);
};
const restoreTheme = (el: Element, saved: Saved): void => {
  const style = (el as HTMLElement).style;
  for (const [key, [value, priority]] of saved.style) {
    style.removeProperty(key);
    if (value) style.setProperty(key, value, priority);
  }
  written.delete(el);
  if (saved.attr === null) el.removeAttribute('data-ricdom-theme');
  else el.setAttribute('data-ricdom-theme', saved.attr);
};

/**
 * アプリのテーマ。state の 1 段目に置くと、アプリのマウント先と、その中の dialog・メニュー・toast に当たる。
 *   createApp('#app', { theme: createTheme({ palette: 'light' }) }, (s) => bindSelect(s.theme, 'palette', { options: ['light', 'dark'] }));
 *   app.theme.palette = 'dark';
 */
export const createTheme: (...args: CreateArgs<ThemeProps>) => ThemeInstance = (...args: unknown[]) => {
  const guard = createAttachGuard('createTheme', { args });
  const painted = new Map<Element, Saved>(); // 当てた要素と、当てる前の値
  let told = false;
  const paint = (): void => {
    const h = guard.host;
    if (!h) return;
    const p = guard.props;
    const now = (v: unknown): any => (typeof v === 'function' ? v(h.app) : v);
    const opts: ThemeProps = { palette: now(p.palette), style: now(p.style) };
    const keys = Object.keys(opts.style ?? {}).map(cssName);
    for (const el of h.roots) {
      const owner = themeOwners.get(el);
      if (owner && owner !== guard) {
        if (!told) console.error('ricdom: this app already has a createTheme component. An app has one theme; change it with s.theme.palette = …');
        told = true;
        return;
      }
      if (!owner) {
        themeOwners.set(el, guard);
        painted.set(el, { style: new Map(), attr: el.getAttribute('data-ricdom-theme') });
      }
      saveStyle(el, painted.get(el)!, keys);
      applyTheme(el, opts);
    }
  };
  // 画面に場所が無い (アプリのマウント先と浮かぶ層に当たる)。描く関数の代わりに、代わりにどう書くかを渡す
  const inst = guard.part<ThemeInstance, ThemeProps>(
    // palette に値の一覧は書かない: 知らない名前は applyTheme が知らせる (テーマは描くたびに当てるので、文も回数も別)
    (bakedDevMode ?? isDevMode()) && { palette: 'string' as never, style: 'any' },
    (bakedDevMode ?? isDevMode()) && 'change it with s.key.palette = … (it themes the app wherever it is).',
  );
  // 渡していない指定は持たない (描くときの既定は light)。既定の値で最初から入っているのは、
  // 部品が自分で変えて onXChange で知らせる値だけ (dialog の open など、設計書 §72.4)。テーマは自分では変わらない
  inst.attach = (host) => {
    guard.attach(host);
    paint();
  };
  inst.renderPortal = () => {
    paint();
    return null;
  };
  inst.dispose = () => {
    for (const [el, saved] of painted) {
      themeOwners.delete(el);
      restoreTheme(el, saved);
    }
    painted.clear();
    guard.dispose();
  };
  return guard.expose(inst);
};
