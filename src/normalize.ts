// RicDOM 2 — ノード正規化・比較ユーティリティ
//
// render が返した物は、次の順で通る。
//   1. normalizeChildren: 描く木に写す (描くたびに 1 回。app.ts の drawOnce)
//   2. normalizeNode: 1 つの要素の書き方 (class の 3 つの形、style のキーの 2 つの形など) を 1 つにそろえる。差分を当てる所で呼ぶ

import { bakedDevMode, isDevMode } from './devMode.js';
import type { RicElementNode, RicNode, StyleValue } from './types.js';

// =====================================================================
// style 正規化
// =====================================================================

// ハイフンケース → キャメルケース変換。CSS Custom Property (`--*`) はそのまま返す
// (変換すると先頭 `--` が壊れて CSS variable として認識されなくなるため、v1 と同じ)。
const convertStyleKeyToCamel = (key: string): string => {
  if (key.startsWith('--')) return key;
  return key.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
};

// 文字列の style (HTML の書き方) を object に直す。型は object だけを許すので、来るのは主に JavaScript から。
// component() も同じ関数を通す: 部品は `{ ...style, gap }` のように重ねるので、描く前に object になっている必要がある。
// 区切りの `;` は、引用符と括弧の中 (url(data:…;base64,…)) では区切りと見ない。inline の style は
// もともと通常の規則に勝つので、`!important` は外して値だけを使う (DOM の style への代入は、付いていると無視する)。
let toldStringStyle = false;
export const styleToObject = <T>(style: T): T | Record<string, string> => {
  if (typeof style !== 'string') return style;
  const result: Record<string, string> = {};
  for (const [, key, value] of style.matchAll(/([\w-]+)\s*:((?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\))+)/g)) result[convertStyleKeyToCamel(key!)] = value!.replace(/!important/i, '').trim();
  if ((bakedDevMode ?? isDevMode()) && !toldStringStyle) {
    toldStringStyle = true;
    console.info(`ricdom: a style string works, but an object is better (each value is patched on its own, and the types are checked).
  "${style}"
  → style: ${JSON.stringify(result)}`);
  }
  return result;
};

/** キーをキャメルケースに統一して返す。undefined・null・false の値は、書いていないのと同じ (前の描画の値は消える)。 */
export const normalizeStyle = (style: StyleValue | string | undefined): Record<string, string | number> => {
  if (!style) return {};
  const result: Record<string, string | number> = {};
  for (const [key, val] of Object.entries(styleToObject(style))) {
    if (val != null && val !== false) result[convertStyleKeyToCamel(key)] = val;
  }
  return result;
};

// =====================================================================
// class 正規化
// =====================================================================

type ClassValueLike = string | (string | false | null | undefined)[] | Record<string, boolean> | undefined;

export const normalizeClass = (value: ClassValueLike): string[] => {
  if (!value) return [];
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean);
  if (Array.isArray(value)) return value.filter(Boolean) as string[]; // false / null / undefined / 空文字を取り除く
  // Record<string, boolean>: 真な値のキーだけを採用する
  return Object.keys(value).filter((k) => value[k]);
};

// =====================================================================
// 描く木と、正規化した 1 つのノード
// =====================================================================

/** normalizeChildren を通った木のノード。入れ子の配列と、描かない物は無い。children も同じ (島の children だけは、書いたまま) */
export type DrawnNode = string | number | (Omit<RicElementNode, 'children'> & { children?: DrawnNode[] });

interface NormalizedText {
  kind: 'text';
  text: string;
}

export interface NormalizedElement {
  kind: 'element';
  tag: string;
  id: string | null;
  class: string[];
  style: Record<string, string | number>;
  children: DrawnNode[];
  ref: string | null;
  key: string | number | null;
  island: boolean;
  /** tag/id/class/style/children/ref/key/island を除いた残り (属性・プロパティ・イベント) */
  attrs: Record<string, unknown>;
}

export type NormalizedNode = NormalizedText | NormalizedElement;

// =====================================================================
// ノードでない子の知らせ
// =====================================================================
//
// 開発用のビルドは「何が来たか・どの要素の子か・直し方」を、本番用は短い 1 文を出す。調べる所は、早い順に 2 つ:
//   - タグの関数を呼んだ所 (tags.ts の createTag)。console の呼び出しの列に、書いた人の行が入る
//   - 描く木に写す所 (下の normalizeChildren): render が返した物、オブジェクトで書いたノードの子。本番用の知らせもここ
// 同じ文は 1 回。1 つの間違いは上の 1 か所だけで知らせる: 要素の名前つきで言った物は、名前なしでも「言った」に入れる。
// コアと ricdom/ui は別の束になり、このファイルも 1 つずつ入るので、「言った」の印はページに 1 つ置く (Symbol.for)。
// 条件を `bakedDevMode ?? isDevMode()` でなく、ここに直接書くのは、開発用の文を本番用に残さないため: 別のファイルの定数では、
// 条件が決まるのが書き出しのときになり、esbuild が中身を残すことがある (実測でコアの本番用が gzip +792 バイト)。
const told = (): Set<string> => ((globalThis as Record<symbol, unknown>)[Symbol.for('ricdom.told')] ??= new Set()) as Set<string>;

const explain = (raw: unknown, parent?: string): void => {
  if (Array.isArray(raw)) return raw.forEach((child) => explain(child, parent));
  if (raw == null || raw === false || typeof raw === 'string' || typeof raw === 'number' || typeof (raw as { tag?: unknown }).tag === 'string') return;

  let what = String(typeof raw === 'object' || typeof raw === 'function' ? '' : raw); // true など
  let fix = 'A child is a string, a number, a node, an array of these, or null / undefined / false.';
  const kind = Object.prototype.toString.call(raw).slice(8, -1);
  if (typeof raw === 'function' && 'attach' in raw) {
    // attach を持つ関数は、create… / createUi… で作った部品。どちらで作ったのかは、部品からは分からない
    what = 'a component that is not called';
    fix = 'Call a createUi… component where it is drawn: s.tabs(). A create… component (dialog, menu, popover, toast, theme) is not drawn in render: remove it.';
  } else if (typeof raw === 'function') {
    what = 'a function';
    fix = "Pass the value, not a function: s.count, not (s) => s.count. Call a tag or a ui… function: span('a'), uiButton('OK').";
  } else if (typeof raw === 'object' && kind !== 'Object') {
    what = `an instance of ${kind}`;
    if (kind === 'Promise') fix = 'await it in an event handler, and assign the result to the state.';
  } else if (typeof raw === 'object' && 'tag' in raw) {
    what = 'an object whose tag is not a string';
    fix = "Write the name of the tag: { tag: 'div', children: […] }.";
  } else if (typeof raw === 'object') {
    const keys = Object.keys(raw);
    what = keys.length ? `an object { ${keys.slice(0, 4).join(', ')} } without a tag` : 'an empty object {}';
    fix = 'type' in raw && ('children' in raw || 'props' in raw)
      ? "A node has tag, not type: { tag: 'p', children: […] }."
      : 'Props go first: f(props, …children). To show data, pass one of its values: s.user.name.';
  }

  if (told().has(parent === undefined ? what : `${parent}: ${what}`)) return;
  told().add(what).add(`${parent}: ${what}`);
  console.error(`ricdom: ${parent ? `a child of <${parent}>` : parent === '' ? 'what render returned' : 'a child'} is ${what}, and is not shown. ${fix}`, raw);
};
/** 子に置けない値を知らせる。開発用は配列の中も調べる。parent は、子を持つ要素の名前 (空の文字列は、render が返した物) */
export const notNode = (raw: unknown, parent?: string): void => {
  if (typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : isDevMode()) explain(raw, parent);
  else console.error('ricdom: a child is not a node');
};

/**
 * render が undefined を返したとき (開発用だけ。本番用では、呼ぶ所ごと消える)、`return` の書き忘れなら 1 回知らせる。
 * undefined になる正しい書き方 (`(s) => s.data && div(…)`、`if (!s.data) return;`) を責めないように、関数の文字列を見て、
 * 波かっこの本体があり、中身が空でなく、`return` が 1 つも無いときだけにする (見分けられない形では黙る)。
 */
export const tellNoReturn = (render: unknown): void => {
  const source = String(render);
  const isExpression = /^(async\s*)?(\([^)]*\)|[\w$]+)\s*=>\s*[^\s{]/.test(source);
  if (isExpression || /\breturn\b/.test(source) || /\{\s*\}$/.test(source)) return;
  if (told().has('return')) return;
  told().add('return');
  console.error('ricdom: render returned undefined, and nothing is shown. Did you forget `return`? To show nothing, return null.');
};

/** 描く木のノードを、書き方を 1 つにそろえた内部の形にする */
export const normalizeNode = (raw: DrawnNode): NormalizedNode => {
  if (typeof raw !== 'object') return { kind: 'text', text: String(raw) };

  // 残り (attrs) が、属性・プロパティ・イベント
  const { tag, id, class: cls, style, children, ref, key, island, ...attrs } = raw as unknown as Record<string, unknown>;
  return {
    kind: 'element',
    tag: tag as string,
    id: typeof id === 'string' || typeof id === 'number' ? String(id) : null,
    class: normalizeClass(cls as ClassValueLike),
    style: normalizeStyle(style as Record<string, string | number> | undefined),
    children: (children as DrawnNode[] | undefined) ?? [],
    ref: typeof ref === 'string' || typeof ref === 'number' ? String(ref) : null,
    key: (key as string | number | null | undefined) ?? null,
    island: island === true,
    attrs,
  };
};

// =====================================================================
// 深い等価比較 (差分更新の変化判定)
// =====================================================================

// 関数は参照同一性で比較する (異なるクロージャ → false → ハンドラが正しく更新される)。v1 と同じ。
export const isJsonEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  if (Array.isArray(a)) {
    const bArr = b as unknown[];
    if (a.length !== bArr.length) return false;
    return a.every((item, i) => isJsonEqual(item, bArr[i]));
  }

  const aObj = a as Record<string, unknown>;
  const bObj = b as Record<string, unknown>;
  const keysA = Object.keys(aObj);
  const keysB = Object.keys(bObj);
  if (keysA.length !== keysB.length) return false;
  // `in` を見るのは、{ title: undefined } と { class: 'x' } のように、値が undefined のキーと無いキーを同じとみなさないため
  return keysA.every((key) => key in bObj && isJsonEqual(aObj[key], bObj[key]));
};

// =====================================================================
// 描く木に写す
// =====================================================================

/**
 * render が返した物 (や、子) を、描く木に写す: 入れ子の配列を平らにし、描かない物 (null・undefined・false) と
 * 置けない物を落とし (置けない物は知らせる)、class・style・子をその場の値にする。dom.ts は、ここを通った木だけを見る。
 *
 * 写すのは、次の描画で「前の木」として比べるため。state の 1 段目の物 (`style: s.box`、`children: s.words`) をそのまま
 * 持つと、中身を変えたときに前の木も一緒に変わり、違いが見つからない。島の子は描かないので、触らない。
 * parent は、知らせに書く親の名前 (notNode)。
 */
export const normalizeChildren = (raw: RicNode, parent?: string): DrawnNode[] => {
  const out: DrawnNode[] = [];
  for (const child of [raw].flat(Infinity as 1) as RicNode[]) {
    if (typeof child === 'string' || typeof child === 'number') out.push(child);
    else if (typeof (child as RicElementNode | null)?.tag === 'string') {
      const node = { ...(child as RicElementNode) } as Record<string, unknown>;
      if (typeof node.class === 'object') node.class = normalizeClass(node.class as ClassValueLike);
      if (typeof node.style === 'object') node.style = { ...node.style };
      if (node.children !== undefined && node.island !== true) node.children = normalizeChildren(node.children as RicNode, node.tag as string);
      out.push(node as DrawnNode);
    } else if (child != null && child !== false) notNode(child, parent);
  }
  return out;
};
