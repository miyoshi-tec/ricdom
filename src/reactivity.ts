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
//
// dev/prod の切り替えは本来 `process.env.NODE_ENV` を都度読む設計だった (モジュール
// 読み込み時に 1 回だけ判定してキャッシュすると、テストで dev/prod 両方を切り替えて
// 検証できないため)。IIFE 配布版は tsup の define で 'production' を静的に焼き込み、
// この判定式ごと esbuild の dead-code elimination で消える —はずだったが、
// 2.0.0-alpha.10 で判明した穴 (統括確認済み): tsup/esbuild の `define` は
// `process.env.NODE_ENV` という「式全体」をトークンとして置換するだけで、OR 連鎖の
// 前 2 節 (`typeof process === 'undefined'` / `typeof process.env === 'undefined'`) は
// 置換対象外のまま生きたコードとして残る。`<script>` タグ直読みなど `process`
// グローバルが存在しないブラウザでは、この 2 節が常に true になり production ビルド
// (`.iife.min.js`) でも isDevMode() が true を返し続けてしまい、警告コードごと DCE
// されるという SPEC.md の記述が事実に反していた (grep で warn 文字列が min に残る
// ことを確認)。
//
// 対策の実装中にさらに判明した点 (esbuild の実機検証で確認、統括確認済み): 単に
// `isDevMode()` の中身を `typeof __RICDOM_DEV__ === 'boolean' ? ... : ...` という
// 定数畳み込み可能な形に書き換えるだけでは不十分だった。esbuild は「関数の中身が
// 定数に畳み込める」ことと「その関数の呼び出し箇所を定数に置き換える」ことを
// 結び付けない (関数呼び出しをまたいだ定数伝播/インライン化を行わない —
// `var f=()=>false; if(f()){...}` は実際にビルドしても `f` も `f()&&{...}` も
// 丸ごと残る。関数境界を越えると DCE が止まる)。呼び出し式 `isDevMode()` 自体を
// `if` の条件式から追い出さない限り、内部がどれだけ定数化されても warn コードは
// 物理的に残ってしまう。
//
// 正しい対策: `??` の左辺が「null/undefined でないと静的にわかる」場合、esbuild は
// 右辺を評価すらせず定数畳み込みできる (実測済み: `false ?? f()` → `false` に畳み込まれ
// `f` 呼び出しごと消える。逆に `X && false` のように定数を `&&` の右側に置くと、
// 左が非定数変数だと esbuild は畳み込まない — dom.ts 側で実際にこの順序違いで
// 一度ハマった。定数は必ず左に置くこと)。そこで、ビルド時に焼き込まれる生の値を
// トップレベル定数 `bakedDevMode` として先に確定させ (`typeof __RICDOM_DEV__` の
// 判定はここで一度だけ)、呼び出し側 (app.ts・dom.ts・normalize.ts・tags.ts の
// 開発用の警告) は `isDevMode()` を直接呼ばず、必ず定数を左に
// 置いた `bakedDevMode ?? isDevMode()` の形で参照する。`.iife.min.js`
// (`__RICDOM_DEV__: 'false'` → `bakedDevMode` が定数 `false`) では
// `false ?? isDevMode()` が `false` に畳み込まれ、`isDevMode()` 呼び出しと
// それに続く console.warn のコードごと dead-code elimination される。
// `.iife.js` (`__RICDOM_DEV__: 'true'`) では `true ?? isDevMode()` が `true` に
// 畳み込まれ、警告コードが無条件に残る。ESM/CJS やバンドラを経由しない実行
// (ts-node、bundler なしの生 ESM import 等) では `__RICDOM_DEV__` は未定義のままなので
// `bakedDevMode` は `undefined` になり、`undefined ?? isDevMode()` は毎回
// `isDevMode()` を呼んで `process.env.NODE_ENV` を都度読む (テストで dev/prod を
// 切り替えて検証できる、従来どおりの動的挙動を維持)。`process` 自体が存在しない
// 環境では「判定不能なら dev 扱い」という方針を維持する (「silent failure を
// 増やさない」という本ライブラリの一貫した方針を、判定不能なケースでも優先するため)。
// `declare const __RICDOM_DEV__` の型宣言は src/env.d.ts。
//
// dom.ts の key 重複警告 (#13) も同じ判定規則を使うため `isDevMode` と `bakedDevMode`
// の両方を export する。1 箇所に定義を寄せて重複定義を避ける (dom.ts はここから
// import する)。`isDevMode()` 単体 (`bakedDevMode` を経由しない素の呼び出し) は
// 外部 API・テスト用途に残す — DCE 対象にならないことを許容した上での「常に正しい
// 判定を返す関数」としての役割は変わらない。
export const bakedDevMode: boolean | undefined = typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : undefined;

export const isDevMode = (): boolean => {
  if (bakedDevMode !== undefined) return bakedDevMode;
  try {
    return typeof process === 'undefined' || typeof process.env === 'undefined' || process.env.NODE_ENV !== 'production';
  } catch {
    return true;
  }
};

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
