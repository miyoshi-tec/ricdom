// 開発用か本番用か (開発用だけの知らせを出すかどうか) の見分け。コア・ricdom/ui・md-editor が、ここから直接 import する。
//
// 見分け方:
//   - `.iife.min.js` と `.iife.js`: ビルドの時に決まる。tsup.config.ts の define が __RICDOM_DEV__ (型は src/env.d.ts) に
//     false / true を焼き込み、`.iife.min.js` からは知らせのコードと文が消える。
//   - ESM・CJS と、ビルドしないソース (テスト): 動く時に process.env.NODE_ENV を毎回読む (値を覚えないので、途中で切り替えられる)。
//     'production' なら本番用。process が無くて分からなければ開発用とみなす (黙って何も知らせないより、知らせるほうを選ぶ)。
//     この判定だけでは `.iife.min.js` に足りない: ブラウザには process が無いので、本番用でも開発用とみなされ、知らせが出る。
//
// 使う所の決まり (破ると、動きは正しいまま、`.iife.min.js` に知らせのコードと文が残る。esbuild 0.27.7 で確かめた):
//   - `(bakedDevMode ?? isDevMode()) && 条件` と、定数を左に置いて書く。`false ?? …` と `false && …` は右側ごと消えるが、
//     `条件 && (bakedDevMode ?? isDevMode())` は残る。isDevMode() だけでも残る (esbuild は、関数の返す値が決まっていても、
//     呼び出しを値に置き換えない)。
//   - 知らせを出す関数を別に作るときは、その関数の中で `typeof __RICDOM_DEV__ === 'boolean'` を直接見る。別のファイルの定数では、
//     呼び出しは消えても、関数の中身が残る (normalize.ts の notNode、checkProps.ts)。
//   - このファイルには、この 2 つのほかに何も置かない。定数より前に、オブジェクト・new・関数呼び出しを代入する宣言が
//     1 つでもあると、esbuild は使う所に定数を埋め込まず、知らせが全部残る。reactivity.ts などと同じファイルにしないのは、
//     ui と md-editor の束に、関係の無いコアのコードを入れないためでもある。

/** ビルドの時に焼き込んだ値。ESM・CJS と、ビルドしないソースでは undefined */
export const bakedDevMode: boolean | undefined = typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : undefined;

/** 開発用なら true。これだけを条件に書くと、本番用に知らせが残る (上の決まり) */
export const isDevMode = (): boolean => {
  if (bakedDevMode !== undefined) return bakedDevMode;
  try {
    return typeof process === 'undefined' || typeof process.env === 'undefined' || process.env.NODE_ENV !== 'production';
  } catch {
    return true;
  }
};
