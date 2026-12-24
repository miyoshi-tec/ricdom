// ricdom/ui — 状態を持たない部品 (control/layout/text) 共通ヘルパー
//
// v1 (ric_ui/control/*.js, ric_ui/layout/*.js) では各ファイルが同じ 4 行の
// class 連結ロジックをコピペしていた。v2 でも当初は uiButton/uiInput が
// 同じコピペを踏襲していたが、button.ts/input.ts もここに合流させた。
// 部品の要素を指す名前はクラスだけ (2.0.0-alpha.57 で data-ricdom-role をやめた。設計書 §89)。名前の規則は
// 「いちばん外の要素は .ric-<関数の名前>、中の要素は __名前、種類と状態は --名前」。資料で約束するクラスは
// tests/ui/publicClasses.test.ts が守る。

import type { ClassValue } from '../../types.js';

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
