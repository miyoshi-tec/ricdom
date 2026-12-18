// 文書の例は、開発用のビルド (`ricdom.iife.js`・`ricdom-ui.iife.js`) を読み込む。公開するときに本番用
// (`.iife.min.js`) に替える (2.0.0-alpha.51、設計書 §80)。
//
// なぜ:
//  - 2026-12-18 の評価で、AI が書いた 6 ページはすべて本番用だけを読み込んでいた (文書の例が本番用だったので)。
//    間違いを仕込んだ 19 ページを実ブラウザで動かすと、本番用が知らせたのは 7 件、開発用は 13 件。
//    開発用の警告は、書いている最中に読まれて初めて役に立つ。
//  - 原則は 1 つ: 開発するときは開発用、公開するときは本番用。AI 向けの資料も、人向けの README・ガイド・
//    チュートリアル・サイトのトップも、同じ書き方にそろえる (オーナーの決定)。
//  - 動きは 2 つのビルドで同じ (設計書 §79) なので、替えるのはファイル名の `.min` だけ。
//
// 文書の例が開発用で警告 0 件で動くことと、`.min` に替えても動くことは、scripts/checkLlms.mjs が実ブラウザで見る。
// サイト自身のページとサンプル (site/*.html・examples/*.html の自分の <script>) は、公開している物なので本番用。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf-8');

// 利用者 (人と AI) が読んで、そのまま貼り付けて書きはじめる文書
const DOCS = [
  'README.md',
  'README.ja.md',
  'docs/TUTORIAL.md',
  'docs/TUTORIAL.ja.md',
  'docs/GUIDE.md',
  'site/index.html',
  'docs/llms/llms.md',
  'docs/llms/llms-full.md',
  'llms.txt',
  'llms-full.txt',
];

// 例の中の、CDN から読む <script> (HTML に書いた例は &lt;script)。`{{cdn}}` は llms の元の文書の置き換え前
const CDN_SCRIPT = /(?:<|&lt;)script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/ricdom@[^/"]+\/dist|\{\{cdn\}\})\/([\w-]+\.iife(?:\.min)?\.js)"/g;

describe('文書の例は開発用のビルドを読み込む', () => {
  for (const doc of DOCS) {
    it(`${doc}: 例の <script> は、どれも .iife.js (.min ではない)`, () => {
      const files = [...read(doc).matchAll(CDN_SCRIPT)].map((m) => m[1]!);
      expect(files.length, '例の <script> の数').toBeGreaterThan(0);
      expect(files.filter((f) => f.includes('.min.'))).toEqual([]);
    });

    it(`${doc}: 公開するときに読み込むファイル (ricdom.iife.min.js) を書いている`, () => {
      expect(read(doc)).toContain('ricdom.iife.min.js');
    });
  }
});
