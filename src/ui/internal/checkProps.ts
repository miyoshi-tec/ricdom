// ricdom/ui — 指定の検査 (2.0.0-alpha.43、設計書 §68)
//
// JavaScript から使うと型検査が無く、知らない名前・違う形の値は何も言わずに無視されていた。
// 表は `PropShapes<P>` で型と突き合わせるので、props を足して表に書き忘れると型エラーになる。
//
// 2.0.0-alpha.57: 決まった値だけの指定 (variant や placement) は、形の代わりに値の一覧を書く。知らない値を、使える値と
// 並べて知らせる。状態を持たない部品 (uiButton など) も使うので、component.ts からこのファイルに分けた
// (component.ts は浮かぶ層などを読み込むので、uiButton だけのアプリに入れたくない)。

/** 値の形。'any' は形を見ない */
type PropShape = 'any' | 'boolean' | 'string' | 'number' | 'function' | 'array' | 'node' | 'items';
/** 決まった値の一覧。値をキーに書く: 型 T と過不足があると型エラーになる (配列では、足りない値が分からない) */
export type Choices<T extends string> = { readonly [V in T]: true };
/** 文字列の組み合わせの型 ('a' | 'b') には一覧、ほかは形 */
type ShapeOf<T> = [T] extends [string] ? (string extends T ? PropShape : Choices<T>) : PropShape;
/** 子を受け取る部品は children も書く */
export type PropShapes<P> = { [K in keyof Required<P>]: ShapeOf<Required<P>[K]> } & { children?: 'any' };
/** 検査の表。部品の型を消した形 */
export type KnownProps = Record<string, PropShape | Readonly<Record<string, true>>>;

/**
 * 知らない名前・違う形の値・一覧に無い値を知らせる。同じことは 1 回だけ (一覧に無い値は、値ごとに 1 回)。
 * told は、知らせたことの控え。検査の表を持つ部品は、作った 1 つごとに自分の控えを渡す。省くと、ページで 1 つの控え
 * (uiButton など。控えを部品のファイルに置くと、製品用のビルドに空の Set が残る)
 */
// 製品用のビルド (__RICDOM_DEV__ が false) では空の関数にする。呼び出し側は `bakedDevMode ?? isDevMode()` で消えるが、
// それは書き出しのときなので、別のファイルにある関数の中身は残る (実測で約 400 バイト)。ここはこのファイルの中だけで決まる。
export const checkProps: (name: string, props: object, known: KnownProps, told?: Set<string>) => void = /* @__PURE__ */ (() => {
  if (typeof __RICDOM_DEV__ === 'boolean' && !__RICDOM_DEV__) return () => {};
  // ここから下の道具も、この関数の中に置く (外に置くと、製品用のビルドに残る)
  const shared = new Set<string>();
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  return (name, props, known, told = shared) => {
    const hints: Record<PropShape, string> = {
      any: '', boolean: 'true or false', string: 'a string', number: 'a number', function: 'a function', array: 'an array',
      node: 'a string or a node such as uiButton(…)', items: 'an array of { key, label, children }',
    };
    const fits = (v: unknown, shape: KnownProps[string]): boolean => {
      if (typeof v === 'function') return true; // 関数は、描くときに呼ばれる値
      if (typeof shape === 'object') return typeof v === 'string' && Object.keys(shape).includes(v); // null も一覧に無い値
      if (shape === 'any' || v === null) return true;
      if (shape === 'array') return Array.isArray(v);
      if (shape === 'node') return !isObject(v) || typeof v.tag === 'string';
      if (shape === 'items') return Array.isArray(v) && v.every((it) => isObject(it) && 'key' in it && Object.keys(it).every((k) => ['key', 'label', 'children'].includes(k)));
      return typeof v === shape;
    };
    // 一覧に無い値の書き方: 'a', 'b' or 'c', not "x"
    const choose = (shape: object, v: unknown): string => {
      const values = Object.keys(shape).map((k) => `'${k}'`);
      const last = values.pop();
      const given = typeof v === 'string' ? JSON.stringify(v) : Array.isArray(v) ? 'an array' : isObject(v) ? 'an object' : String(v);
      return `${values.join(', ')} or ${last}, not ${given}`;
    };
    for (const [key, value] of Object.entries(props)) {
      const shape = Object.keys(known).includes(key) ? known[key] : undefined;
      if (value === undefined || (shape && fits(value, shape))) continue;
      const must = typeof shape === 'object' ? choose(shape, value) : shape && hints[shape];
      const once = `${name} ${key} ${typeof shape === 'object' ? must : ''}`;
      if (told.has(once)) continue;
      told.add(once);
      console.warn(
        must
          ? `ricdom: "${key}" of ${name} must be ${must}.`
          : `ricdom: ${name} has no prop "${key}". Available: ${Object.keys(known).join(', ')}`,
      );
    }
  };
})();
