// RicDOM 2 — タグの関数と部品の呼び方 (2.0.0-alpha.42、設計書 §65)
//
// HTML のタグも、ricdom/ui の部品も、アプリの自作の部品も、同じ形で呼ぶ:
//     f(props?, ...children)
// 返すのは plain object のノード (types.ts の RicNode) で、これが UI の唯一の正規のデータ構造。
// 関数はノードを作る手段の 1 つで、コア (描画・差分) はここを知らない。オブジェクトを直接書いても同じ。
//
// 引数の分け方は component() の 1 か所だけで決める。タグの関数も component() で作る。
//   - 最初の引数が「tag を持たない object」なら props。それ以外 (文字列・配列・ノード・null) は子。
//     ノードは必ず文字列の tag を持つので、props と取り違えない
//   - 子の配列は何段でも平らにし、見えない子 (null / undefined / false) は除く。部品は「子があるか」を
//     children.length だけで判断できる
//   - props の中に children があれば、先頭の子にする。型では書けないが、変数で渡したときや
//     型検査の無い JavaScript から来る。捨てると無言で消えるので、捨てない

import { notNode, styleToObject } from './normalize.js';
import { bakedDevMode, isDevMode } from './reactivity.js';
import type { AttrsOf, KnownTag, RicElementNode, RicNode } from './types.js';

export type Arg<C> = C | C[] | null | undefined | false;

/**
 * `f(props?, ...children)` の形で呼べる関数の型。必須の props があるときは props を省略できない。
 * C は受け取る子の型 (文字だけの部品は string、子を取らない部品は never)。
 */
// props のある形を最後に置く: `Parameters<typeof uiX>[0]` は最後の形を見るので、props の型が取れる。
// 型が合わないときのエラーも最後の形について出る (「variant の打ち間違いでは」まで出る)。
export type ComponentFn<P, C = RicNode, R = RicNode> = {} extends P
  ? { (...children: Arg<C>[]): R; (props: P | undefined, ...children: Arg<C>[]): R }
  : (props: P, ...children: Arg<C>[]) => R;

const warnedMaps = /* @__PURE__ */ new WeakSet<object>();

const isProps = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && typeof (v as { tag?: unknown }).tag !== 'string';

/**
 * 部品を作る。props と子を分けて受け取る関数を渡すと、タグと同じ `f(props?, ...children)` で呼べる関数になる。
 *   const card = component<{ title: string }>(({ title }, children) => section({ class: 'card' }, h2(title), ...children));
 *   card({ title: 'Settings' }, p('…'))
 */
// ricdom/ui では、呼び出しの前に /* @__PURE__ */ (呼んでも副作用が無い、の印) を付ける。部品はファイルを読んだ
// 時点で component() を呼んで作るので、印が無いと、一部の部品だけを import したアプリに全部の部品が入る
// (uiButton だけの利用で gzip 約 3.4KB)。付け忘れは tests/ui/treeShaking.test.ts が見つける。
// tag と children という名前の props は、型で断る (tag はノードと見分けが付かず、children は子になる)。
export const component = <P extends { tag?: never; children?: never; [name: string]: any } = {}, C = RicNode, R = RicNode>(
  render: (props: P, children: C[]) => R,
): ComponentFn<P, C, R> =>
  ((...args: unknown[]): R => {
    // items.map(li) は li(値, 番号, 配列) と呼ぶので、番号と配列まで子になる。型では止められない (どれも子に
    // できる値) ので、開発用のビルドで知らせる。関数ごとに 1 回
    const [item, index, list] = args;
    if ((bakedDevMode ?? isDevMode()) && args.length === 3 && Array.isArray(list) && typeof index === 'number' && index in list && list[index] === item && !warnedMaps.has(render)) {
      warnedMaps.add(render);
      console.warn('ricdom: .map(li) also passes the index and the array as children. Write .map((x) => li(x)).', item);
    }
    const { children, ...props } = isProps(args[0]) ? (args.shift() as Record<string, unknown>) : {};
    if (props.style) props.style = styleToObject(props.style);
    return render(props as P, [children, ...args].flat(Infinity).filter((c) => c != null && c !== false) as C[]);
  }) as ComponentFn<P, C, R>;

/** タグ 1 つ分の関数を作る (ricdom/ui の中ではこれを直接使う)。 */
export const createTag = <K extends KnownTag>(tag: K): TagFn<K> =>
  // 子が無ければ children を付けない (ノードをデータとして書き出す・比べるときに、余分なキーを残さない)
  component<AttrsOf<K>, RicNode, RicElementNode>((attrs, children) => {
    // ノードでない子は、呼んだ所で知らせる (文は normalize.ts の notNode)。条件をここに直接書くのは、ricdom/ui の本番用に
    // notNode を残さないため: 別のファイルの bakedDevMode では、条件が消えるのが書き出しのときになり、関数の本体が残る
    if (typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : isDevMode()) notNode(children, tag);
    return { ...attrs, tag, ...(children.length ? { children } : {}) } as unknown as RicElementNode;
  }) as TagFn<K>;

export type TagFn<K extends KnownTag> = ComponentFn<AttrsOf<K>, RicNode, RicElementNode>;
/** 名前に `-` のあるタグ (custom element) は、どの HTML 要素にもある属性を書ける。オブジェクトで書くときと同じ */
export type Tags = { readonly [K in KnownTag]: TagFn<K> } & { readonly [name: `${string}-${string}`]: TagFn<'section'> };

// 関数は最初に参照されたときに作る。全部のタグ名の一覧を持つ案は、コアの gzip が約 650 バイト多い。
// 「JavaScript 自身が聞いてくる名前」はタグにしない: then があると await で止まり、toJSON があると
// JSON.stringify が壊れる。toString などは Object.prototype にあるので `in` で、記号は typeof で外れる。
const made: Record<PropertyKey, unknown> = { then: undefined, toJSON: undefined };

/**
 * HTML / SVG のタグの関数。使う分だけ取り出す。
 *   const { div, button } = tags;
 *   div({ class: 'panel' }, button({ onclick: save }, 'OK'))
 */
export const tags = /* @__PURE__ */ new Proxy(made, {
  get: (o, name) => (typeof name === 'symbol' || name in o ? o[name] : (o[name] = createTag(name as KnownTag))),
}) as unknown as Tags;
