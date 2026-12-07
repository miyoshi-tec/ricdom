// 配布する JS の中のコメントを見つける (strip-dist-comments.mjs と checkPackage.mjs が共有する)。
//
// 文字列・テンプレート・正規表現の中の `//` や `/*` をコメントと取り違えないよう、正規表現ではなく
// TypeScript の構文解析を使う (どのトークンの前後にあるコメントかを、位置で取り出す)。

import ts from 'typescript';

// 残してよいコメント。これ以外は、ソースに書いた開発用のメモが紛れ込んだものとして扱う。
//  - `/*!` で始まるもの: ライセンスの 1 行 (tsup.config.ts の licenseBanner)
//  - `@__PURE__` の印: 使わないコードを bundler が落とすための印 (消すと利用者のバンドルが大きくなる)
//  - `// src/…`・`// node_modules/…`: bundler が付ける、元のファイルの印 (読むときの手がかり)
export const isAllowedComment = (comment) => /^\/\*!/.test(comment) || /^\/\*\s*[@#]__PURE__\s*\*\/$/.test(comment) || /^\/\/ (src|node_modules)\/\S+$/.test(comment);

// JS の中のコメントを、位置つきで全部返す (位置の順)。
export const findComments = (text) => {
  const sf = ts.createSourceFile('dist.js', text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const seen = new Map();
  const add = (ranges) => {
    for (const r of ranges ?? []) if (!seen.has(r.pos)) seen.set(r.pos, { pos: r.pos, end: r.end, text: text.slice(r.pos, r.end) });
  };
  const visit = (node) => {
    add(ts.getLeadingCommentRanges(text, node.getFullStart()));
    add(ts.getTrailingCommentRanges(text, node.getEnd()));
    // getChildren はトークン (括弧やカンマ) も返す。式の途中に書いたコメントも拾える
    for (const child of node.getChildren(sf)) visit(child);
  };
  visit(sf);
  return [...seen.values()].sort((a, b) => a.pos - b.pos);
};

// 文字列・テンプレートの中に入っている CSS コメントを返す。CSS を含む .js 用。
export const findCssCommentsInStrings = (text) => {
  const sf = ts.createSourceFile('dist.js', text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const out = [];
  const visit = (node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      const found = node.getText(sf).match(/\/\*[\s\S]*?\*\//g);
      if (found) out.push(...found);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
};
