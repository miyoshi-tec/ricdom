// 配布する JS から、開発用のコメントを取り除く (`npm run build` の中で、tsup の後に走る)。
// 2.0.0-alpha.40、設計書 §62、オーナー指示「他のコードも不要なコメントが無いか確認して削除してください」。
//
// なぜ要るか: minify した 3 本 (`*.iife.min.js`) はコメントが消えるが、minify していないファイル
// (ESM・CJS・開発用の `.iife.js`) には、bundler (esbuild) がソースのコメントの一部をそのまま残す
// (オブジェクトや配列や引数の中に書いたものだけが残る。全部でも、選んだものでもない)。
// alpha.39 までは、ui だけで 100 個以上の開発用のメモ (報告元の名前や経緯) が配布物に入っていた。
// esbuild には「minify せずにコメントだけ消す」設定が無いので、ビルドの後にここで消す。
//
// 残すもの (scripts/lib/distComments.mjs の isAllowedComment): ライセンスの 1 行、`@__PURE__` の印、
// bundler が付ける元のファイルの印 (`// src/…`)。型定義 (`.d.ts`) は触らない — そこのコメントは
// エディタに出る説明で、利用者のためのもの。
//
// 動くコードを変えないことの確かめ: 消す前と消した後を、それぞれ esbuild で minify して比べる。
// コメントだけを消したのなら、結果は 1 文字も変わらない。違ったらビルドを止める。

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { findComments, isAllowedComment } from './lib/distComments.mjs';

// esbuild は、このプロジェクトが直接入れている道具ではなく、tsup が連れてくるもの。
// 「tsup が使っている esbuild」を名指しで読む (置き場所が変わっても、ビルドと同じものを使う)。
const require = createRequire(import.meta.url);
const { transformSync } = createRequire(require.resolve('tsup'))('esbuild');

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const minified = (code) => transformSync(code, { minify: true, legalComments: 'none', loader: 'js' }).code;

let total = 0;
for (const file of walk('dist').filter((f) => /\.(js|cjs)$/.test(f))) {
  const before = readFileSync(file, 'utf-8');
  const targets = findComments(before).filter((c) => !isAllowedComment(c.text));
  if (targets.length === 0) continue;

  // 後ろから消す (前の位置がずれないように)
  let after = before;
  for (const c of targets.reverse()) {
    const lineStart = after.lastIndexOf('\n', c.pos - 1) + 1;
    let lineEnd = after.indexOf('\n', c.end);
    if (lineEnd === -1) lineEnd = after.length;
    const head = after.slice(lineStart, c.pos);
    const tail = after.slice(c.end, lineEnd);
    if (head.trim() === '' && tail.trim() === '') {
      // コメントだけの行: 行ごと消す
      after = after.slice(0, lineStart) + after.slice(Math.min(lineEnd + 1, after.length));
    } else {
      // コードの途中や後ろ: コメントと、その前の空白を消す。複数行のコメントは改行 1 つに置き換える
      // (複数行のコメントは、文の区切りの判定で改行として扱われるため)
      const cutFrom = c.pos - (head.length - head.trimEnd().length);
      after = after.slice(0, cutFrom) + (c.text.includes('\n') ? '\n' : tail.trim() === '' ? '' : ' ') + after.slice(c.end);
    }
  }

  const left = findComments(after).filter((c) => !isAllowedComment(c.text));
  if (left.length > 0) throw new Error(`[strip-dist-comments] ${file}: 消しきれないコメントがある: ${left[0].text.slice(0, 80)}`);
  if (minified(before) !== minified(after)) throw new Error(`[strip-dist-comments] ${file}: コメント以外が変わった (minify した結果が一致しない)。書き出さずに止める`);

  writeFileSync(file, after, 'utf-8');
  total += targets.length;
  console.log(`[strip-dist-comments] ${file.replace(/\\/g, '/')}: ${targets.length} 個`);
}
console.log(`[strip-dist-comments] 合計 ${total} 個のコメントを取り除いた`);
