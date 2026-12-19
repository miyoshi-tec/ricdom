// 実ブラウザのテスト用: スクロール位置を比べる。
//
// Firefox は、代入したスクロール位置を描画の単位にそろえて返す (CI の Firefox 141 で、300 を代入すると
// 299.92、60 は 59.73、40 は 39.82)。Chromium と WebKit は代入した整数をそのまま返す。ricdom が見るのは
// 「スクロール位置が保たれた / 引き戻されていない」なので、1px 以内の差は同じ位置とみなす
// (保たれなかったときの差は、先頭に戻る・末尾へ引き戻されるなど、どれも数十 px 以上)。
import { expect } from 'vitest';

/** 要素の scrollTop が `expected` から 1px 以内にあることを確かめる */
export const expectScrollTop = (el: Element, expected: number, what = 'scrollTop'): void => {
  const actual = el.scrollTop;
  expect(Math.abs(actual - expected), `${what}: ${actual} が ${expected} から 1px 以内`).toBeLessThanOrEqual(1);
};
