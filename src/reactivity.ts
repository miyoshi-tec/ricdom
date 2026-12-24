// RicDOM 2 — リアクティビティ (浅い Proxy)
//
// 設計書 §3.3 の浅い Proxy (v1 と同じ)。追跡する深さ (用語は「1 段目 = s.x、2 段目 = s.x.y」):
//   - s.x = v                 … 追跡する (根の Proxy の set)
//   - s.x.y = v               … 追跡する (1 段目の値を、読むときに追跡の Proxy で包む。その set)
//   - s.list[i] = v / s.list.push(v)
//                             … 追跡する (1 段目の配列も 1 段目のオブジェクトと同じ。2.0.0-alpha.47、設計書 §75)
//   - s.x.y.z = v             … 追跡しない。2 段目の値は包まずに、入れた物そのものを返すので、その先への代入は
//                               ricdom を通らない、ただの JavaScript の代入になる
//
// 開発用と本番用は同じコード (2.0.0-alpha.49、設計書 §79)。alpha.48 までは、開発用のビルドだけが 2 段目の値を
// 警告用の Proxy で包み (3 段目より深い所への代入が描き直されなかったら警告した)、代入した値を奥までたどって元の
// 物に戻していた。そのため `s.items.indexOf(元の物)`・`===`・Set・structuredClone の結果が開発用と本番用で違い、
// 代入した値をたどる分、開発用の代入はデータの量に比例して遅かった (10 万件の配列で 47 ms)。両方とも廃止した。
//
// 格納の規則は「代入した物が、そのまま入る」。ricdom は代入された値を入れ替えない。`s.x` で読んだ 1 段目の値
// (Proxy) を別の所に入れれば、そこには Proxy が入る (`s.hist.push(s.cur)` でも `[...s.hist, s.cur]` でも同じ)。
// 入れた Proxy を通して書くと、`s.cur.y = …` と同じに追跡する。Proxy を入れたくなければ、写して入れる。

// =====================================================================
// 1 段目: 追跡の Proxy (v1 の _wrap_child 継承)
// =====================================================================

// Proxy → 元の物。1 段目の値を包む Proxy を作るたびに登録する。
// 使い道は ricdom の中だけ: Proxy が入っている所 (`s.b = s.a` のあとの `b`) から読んだときに、同じ元の物には
// 同じ Proxy を返すこと (Proxy の Proxy を作らない)、部品を別のキーへ移したときに同じ部品だと分かること。
// 格納する値は入れ替えない (上の「代入した物が、そのまま入る」)。
const rawByProxy = new WeakMap<object, object>();

/** ricdom が作った Proxy なら元の物を、それ以外はそのまま返す (ricdom の中で使う。公開しない)。 */
export const toRaw = <T>(value: T): T => {
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return value;
  return (rawByProxy.get(value as object) as T | undefined) ?? value;
};

// Proxy で包んでよい object: 普通の object とクラスのインスタンス。Map / Set / Date / DOM 要素などは、メソッドが
// Proxy 越しの this を受け付けず例外になる (`s.picked.has(id)` が TypeError、2.0.0-alpha.42 で修正) ので、包まない。
const isPlainLike = (v: unknown): v is object => ({}).toString.call(v) === '[object Object]';

// 1 段目で追跡の Proxy (wrapChild) をかける物: 部品 (関数)、普通のオブジェクト、配列。
// 配列は 2.0.0-alpha.47 から (設計書 §75)。配列も同じ set トラップで、要素への代入・
// length の代入・push などのメソッド (中で要素と length に代入する) が捕まる。
const isTrackableObject = (v: unknown): v is object => typeof v === 'function' || isPlainLike(v) || Array.isArray(v);

// `ignore` キーの扱いは v1 継承。
/**
 * state オブジェクトを浅い Proxy でラップする。
 * トップレベル代入と、1 段目オブジェクトへの代入で scheduleRender を呼ぶ。
 * `ignore` キー配下は追跡しない (内部キャッシュ用)。代入した値は、そのまま格納する。
 */
export const createReactiveState = <S extends object>(rawState: S, scheduleRender: () => void): S => {
  // 元の物 → その Proxy。同じ元の物には、いつも同じ Proxy を返す (`s.x === s.x`)。
  const childProxies = new WeakMap<object, unknown>();

  const wrapChild = (val: object): unknown => {
    // 1 段目に Proxy が入っていても (`s.b = s.a`)、元の物で引く。
    const raw = toRaw(val);
    const cached = childProxies.get(raw);
    if (cached) return cached;

    // get トラップは置かない (読むのは元の物の値そのもの。2 段目は包まない)。
    const proxy = new Proxy(raw as Record<PropertyKey, unknown>, {
      set(target, prop, value) {
        target[prop] = value;
        if (prop !== 'ignore') scheduleRender();
        return true;
      },
      deleteProperty(target, prop) {
        delete target[prop];
        if (prop !== 'ignore') scheduleRender();
        return true;
      },
    });
    childProxies.set(raw, proxy);
    rawByProxy.set(proxy, raw);
    return proxy;
  };

  const rootProxy = new Proxy(rawState as Record<PropertyKey, unknown>, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      // 1 段目の部品・オブジェクト・配列は、追跡の Proxy で返す。
      if (prop === 'ignore' || typeof prop !== 'string' || !isTrackableObject(v)) return v;
      return wrapChild(v);
    },
    set(target, prop, value) {
      target[prop] = value;
      if (prop !== 'ignore') scheduleRender();
      return true;
    },
    deleteProperty(target, prop) {
      delete target[prop];
      if (prop !== 'ignore') scheduleRender();
      return true;
    },
  });

  return rootProxy as S;
};
