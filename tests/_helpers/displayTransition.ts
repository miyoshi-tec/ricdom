// 実ブラウザのテスト用: ブラウザが `display` を transition するか (閉じる動きが出るか) を、機能で調べる。
//
// dialog・menu・popover・tooltip は、閉じた要素を `transition: … display … allow-discrete` で動きの終わりまで
// 見せてから隠す (2.0.0-alpha.53、設計書 §85)。`display` を transition しないブラウザでは、閉じた描画で
// その場で隠れる (閉じる動きが出ない。開く動きは @starting-style で出る。state・inert・フォーカスは同じ)。
// 2026-12 時点で、Chrome 117・Safari 17.4 から対応、Firefox は 141 でも未対応 (Mozilla bug 1834877。
// 公開されている資料による。この PC の Chromium 140・WebKit 26 では true、CI の Firefox 141 では false のはず)。
//
// テストはブラウザの名前ではなく、この結果で分ける。どのブラウザでも「閉じる動きの無い」側を確かめるため、
// 対応しているブラウザでは withoutDisplayTransition() で一時的に同じ状態を作る。

/**
 * `display` を transition するか。`transition: display 1s allow-discrete` の要素を `display: none` にし、
 * 同じ処理の中でスタイルを計算させて、まだ表示されている (または transition が走っている) かを見る。
 * フレームは待たない (getComputedStyle がスタイルを計算し、そこで transition が始まる)。
 * `allow-discrete` を知らないブラウザでは宣言ごと無視されるので、false になる。
 */
export const transitionsDisplay = (): boolean => {
  const el = document.createElement('div');
  el.style.cssText = 'position: fixed; top: 0; left: 0; width: 1px; height: 1px; transition: display 1s allow-discrete;';
  document.body.appendChild(el);
  try {
    void getComputedStyle(el).display; // 最初のスタイル (block)
    el.style.display = 'none';
    return getComputedStyle(el).display !== 'none' || el.getAnimations().length > 0;
  } finally {
    el.remove();
  }
};

/** このブラウザが `display` を transition するか (ファイルを読み込んだ時点で 1 回調べる) */
export const DISPLAY_TRANSITIONS = transitionsDisplay();

/**
 * `display` を transition するブラウザで、しないブラウザと同じ状態を作る: `transition-behavior: normal` を全部の要素に
 * `!important` で当てる (`allow-discrete` が無いと、`display` は transition せずにその場で変わる。opacity などの
 * transition はそのまま)。返した関数で外す。しないブラウザでは何もしない。
 */
export const withoutDisplayTransition = (): (() => void) => {
  const style = document.createElement('style');
  style.textContent = '* { transition-behavior: normal !important; }';
  document.head.appendChild(style);
  return () => style.remove();
};
