// ricdom/ui — 状態を持たない部品 (control/layout/text) 共通ヘルパー
//
// v1 (ric_ui/control/*.js, ric_ui/layout/*.js) では各ファイルが同じ 4 行の
// class 連結ロジックをコピペしていた。v2 でも当初は uiButton/uiInput が
// 同じコピペを踏襲していたが、button.ts/input.ts もここに合流させた。
// 部品の要素を指す名前はクラスだけ (2.0.0-alpha.57 で data-ricdom-role をやめた。設計書 §89)。名前の規則は
// 「いちばん外の要素は .ric-<関数の名前>、中の要素は __名前、種類と状態は --名前」。資料で約束するクラスは
// tests/ui/publicClasses.test.ts が守る。

import type { ClassValue } from '../../types.js';

// dev/prod 切り替え (src/reactivity.ts の isDevMode / bakedDevMode と同じ判定規則)。
// ricdom/ui はコアに実行時依存が無い (設計書 §13) ので、コア側を import せずここに複製する
// (判定規則を変えるときは両方を揃えること)。
//
// 2.0.0-alpha.10 で判明した穴 (コア側と同根、統括確認済み): 旧実装は
// `typeof process === 'undefined' || ... || process.env.NODE_ENV !== 'production'` の
// OR 連鎖だけで、tsup の define は末尾の `process.env.NODE_ENV` トークンしか置換しない
// ため、`process` グローバルが無いブラウザ (`<script src>` 直読み = 主要な配布形態) では
// 前 2 節が常に true になり、production の `.iife.min.js` でも isDevMode() が true を
// 返し続けていた。focusWhen (ref 未発見) / inlineMenu (親が unpositioned) / theme
// (無効な theme 名) の dev 専用 warn がコード・文字列ごと出荷 min に残っていた
// (\uXXXX エスケープを考慮した grep で確認)。コアの修正時点では ui 側は「別の穴」と
// して tsup.config.ts の define だけ先に足してあり、この判定側が `__RICDOM_DEV__` を
// 見ていなかったため、その define は効いていなかった。
//
// 対策もコアと同じ: ビルド時定数 `__RICDOM_DEV__` (declare は src/env.d.ts、tsup.config.ts
// の ui IIFE 2 本が true/false を焼き込む) をトップレベル定数 `bakedDevMode` として一度だけ
// 確定させ、呼び出し側 (theme.ts など。2.0.0-alpha.28 で削除した inlineMenu.ts、2.0.0-alpha.48 で削除した focusWhen.ts も同じだった) は `isDevMode()` を
// 直接呼ばず、必ず定数を **左** に置いた `bakedDevMode ?? isDevMode()` の形で参照する。
// esbuild は関数呼び出しをまたいだ定数伝播を行わない (isDevMode() の中身をどれだけ
// 定数化しても、呼び出し式が条件に残る限り warn コードは物理的に残る) が、`??`/`&&` の
// 左辺が静的に確定していれば右辺ごと畳み込む (`false ?? f()` → `false`) ので、
// `.iife.min.js` では warn コードが dead-code elimination で完全に消え、`.iife.js`
// (`true`) では無条件に残る。ESM/CJS や bundler 無しの実行では `__RICDOM_DEV__` が
// 未定義 → `bakedDevMode` は `undefined` → 従来どおり `process.env.NODE_ENV` を都度読む
// (テストで dev/prod を切り替えられる動的挙動を維持)。`process` 自体が無い環境では
// 「判定不能なら dev 扱い」(silent failure を増やさない方針) もコアと同じ。
//
// **このファイルの先頭 (import 直後) に置くこと**: 実装時に esbuild 直叩きの
// 二分探索で判明した追加条件 (esbuild 0.27.7) — トップレベル const の定数インライン化
// (呼び出し側の `bakedDevMode` を `false` に置換する処理) は、同じファイル内でそれより
// **前** にあるトップレベル宣言の初期化子にオブジェクトリテラル・`new`・関数呼び出しが
// 1 つでもあると行われない (数値・配列リテラル・アロー関数は妨げない)。当初、部品の
// 名前の一覧 (オブジェクトリテラル) の後ろに置いたところ、`bakedDevMode = !1` 自体は畳まれるのに
// 呼び出し側には変数参照のまま残り、warn コードが min に残った。コア (reactivity.ts) で
// 同じ書き方が効いていたのは、たまたま前方にそうした宣言が無かったため。
export const bakedDevMode: boolean | undefined = typeof __RICDOM_DEV__ === 'boolean' ? __RICDOM_DEV__ : undefined;

export const isDevMode = (): boolean => {
  if (bakedDevMode !== undefined) return bakedDevMode;
  try {
    return typeof process === 'undefined' || typeof process.env === 'undefined' || process.env.NODE_ENV !== 'production';
  } catch {
    return true;
  }
};

/**
 * 基底 class (例: 'ric-input') に呼び出し側の class (string/配列/真偽値マップ) を連結する。
 * 配列の中の false / null / undefined は、コアの要素と同じく取り除く (2.0.0-alpha.52。それまでは
 * `"false"` という class になっていた)。
 */
export const mergeClass = (base: string, extra: ClassValue | undefined): string => {
  if (!extra) return base;
  if (typeof extra === 'string') return `${base} ${extra}`;
  if (Array.isArray(extra)) return [base, ...extra].filter(Boolean).join(' ');
  const truthy = Object.keys(extra).filter((k) => extra[k]);
  return [base, ...truthy].join(' ');
};

// 数の欄 (調整パネルの数の行と、bindInput の type: 'number'・'range') が使う 2 つ (2.0.0-alpha.57 で tweakPanel.ts から移した)。
// 数として読めない値 (undefined・null・空の文字列・数でない文字列) は NaN にする (Number(null) と Number('') は 0 なので、
// そのまま使うと、値の無い欄が 0 に見える)。
export const toNumber = (v: unknown): number => (v == null || v === '' ? NaN : Number(v));
// 欄に出す文字。NaN と Infinity は空の欄 (type=number に入れられない)。
export const numberText = (v: unknown): string => {
  const n = toNumber(v);
  return Number.isFinite(n) ? String(n) : '';
};
