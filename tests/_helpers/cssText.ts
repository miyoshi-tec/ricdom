// 実ブラウザのテスト用: ricdom-ui の CSS に、ある規則が入っているかを文字列で確かめる。
//
// ブラウザは、知らないプロパティの宣言を CSSOM (cssRules) からも computed style からも落とす。
// そのため「このブラウザには無い機能のための宣言を、ricdom-ui の CSS が配っているか」は、
// injectStyles が入れた <style> の文字列 (= 配布する ricdom-ui.css と同じ buildStylesheet() の出力) で見る。

/**
 * injectStyles が入れた ricdom-ui の CSS から、セレクタが `selector` と一致する規則の中身 (`{` と `}` の間) を返す。
 * 無ければ null。injectStyles(document) を呼んだあとで使う。
 */
export const ricdomRuleBody = (selector: string): string | null => {
  const css = document.querySelector('style[data-ricdom-role="styles"]')?.textContent ?? '';
  const head = `\n${selector} {`;
  const start = css.indexOf(head);
  if (start < 0) return null;
  const open = start + head.length;
  const close = css.indexOf('}', open);
  return close < 0 ? null : css.slice(open, close);
};
