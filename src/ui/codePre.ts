// ricdom/ui — uiCodePre (設計書 §3.4 純粋関数部品)
//
// v1 (ric_ui/text/ui_code_pre.js) の camelCase 移植。コード・JSON を <pre> で
// 表示する部品。地は文字色を薄く混ぜた色で、テーマの明暗に従う (2.0.0-alpha.55、CSS の B 案。それまでは
// --ric-code-bg/fg の変数で、パレットごとの色だった)。window.hljs (highlight.js) が存在する場合は自動でシンタックスハイライトを
// 適用する。
//
// 使い方:
//   uiCodePre('const x = 1;')
//   uiCodePre({ lang: 'javascript' }, code)
//   uiCodePre({ obj: { count: s.count, name: s.name } })       // JSON.stringify → json ハイライト
//   uiCodePre({ obj: s, maxHeight: '200px' })                  // 高さ制限 (超えるとスクロール)

import { component } from '../tags.js';
import type { AttrsOf, StyleValue } from '../types.js';
import { hljsKnows, warnHljsMissing } from './internal/hljs.js';
import { UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { code, pre } from './internal/tags.js';

/** `<pre>` の属性とイベント + 次の props。子は文字列 */
export interface UiCodePreProps extends AttrsOf<'pre'> {
  /** JSON.stringify して表示するオブジェクト (渡すと子より優先される) */
  obj?: unknown;
  /** hljs 言語ヒント ('auto' | 'javascript' | 'json' | ...)。obj を渡した場合は自動で 'json' */
  lang?: string;
  /** 最大高さ ('200px' 等)。省略で制限なし */
  maxHeight?: string;
}

// window.hljs でシンタックスハイライトを試みる。成功時は hljs が生成した HTML 文字列、失敗時は null。
const tryHighlight = (raw: string, lang: string): string | null => {
  if (typeof window === 'undefined') return null; // SSR / Node 環境
  if (typeof window.hljs === 'undefined') {
    warnHljsMissing(); // dev hint (一度だけ)
    return null;
  }
  if (lang !== 'auto' && !hljsKnows(lang)) return null;
  try {
    const result = lang === 'auto' ? window.hljs.highlightAuto(raw) : window.hljs.highlight(raw, { language: lang });
    return result.value;
  } catch {
    return null; // 未知の言語や hljs エラーはプレーンテキストにフォールバック
  }
};

/**
 * コード・JSON をダークテーマの `<pre>` で表示する (`window.hljs` があれば自動ハイライト)。
 *   uiCodePre({ obj: s.params, maxHeight: '200px' })
 */
export const uiCodePre = /* @__PURE__ */ component<UiCodePreProps, string>(({ obj, lang = 'auto', maxHeight, style, class: extraClass, ...rest }, children) => {
  const raw = obj !== undefined ? JSON.stringify(obj, null, 2) : children.join('');
  const effectiveLang = obj !== undefined ? 'json' : lang;

  const highlighted = tryHighlight(raw, effectiveLang);
  const codeNode = highlighted !== null ? code({ class: 'hljs', innerHTML: highlighted }) : code(raw);

  const baseStyle: StyleValue = maxHeight ? { maxHeight, overflowY: 'auto' } : {};
  const mergedStyle: StyleValue = { ...baseStyle, ...(style ?? {}) };

  return pre(
    {
      ...rest,
      class: mergeClass('ric-code-pre', extraClass),
      'data-ricdom-role': UI_ROLE.codePre,
      ...(Object.keys(mergedStyle).length ? { style: mergedStyle } : {}),
    },
    codeNode,
  );
});
