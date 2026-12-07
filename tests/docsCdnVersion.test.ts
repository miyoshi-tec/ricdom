// 文書に書いた CDN の URL が、package.json の version と同じ版を指していることを確かめる
// (2.0.0-alpha.39、npm への最初の公開の準備、設計書 §60)。
//
// なぜ要るか:
//  - 2.0.0 までは pre-release (alpha) しか npm に無い。`ricdom@2` のような範囲指定は
//    pre-release に一致しないので、CDN の URL には版を全部書く必要がある。
//  - 版を全部書くと、版を上げるたびに文書の URL も直す必要がある。直し忘れると、
//    「README のとおりに書いたのに古い版が読み込まれる」ことになる。このテストがそれを止める。
//  - 2026-12 に「npm に無いのに CDN を案内していて、初めての人が Quick start で止まる」という
//    指摘を受けた (設計書 §59)。範囲指定の URL が文書に戻ってくるのも、ここで止める。
//  - 公開後、文書は読み込み方を並べるだけで「どれを選ぶか」が無く、TUTORIAL には「ネットワークなしで
//    使うならソースを取得してビルド」という古い案内が残っていた (2.0.0-alpha.40、設計書 §61)。
//    選び方の節があること、古い案内が戻ってこないこと、`npm install` の行の版も同じことを確かめる。

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// vitest はプロジェクトルートから実行される (tests/version.test.ts と同じ読み方)。
const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf-8');
const pkg = JSON.parse(read('package.json')) as { version: string };

// 利用者が読んで、そのまま貼り付ける文書。CHANGELOG と設計書は「過去の版の記録」なので対象外。
const DOCS = ['README.md', 'README.ja.md', 'docs/TUTORIAL.md', 'docs/SPEC.md'];

// `cdn.jsdelivr.net/npm/ricdom@<版>/…` と `esm.sh/ricdom@<版>` の <版> を取り出す。
// 版の終わりは `/` か、URL の終わり (引用符・空白・バッククォート・閉じ括弧)。
const CDN_VERSION = /(?:cdn\.jsdelivr\.net\/npm|unpkg\.com|esm\.sh)\/ricdom@([^/'"`\s)]+)/g;

// `npm install … ricdom@<版>` の <版> を取り出す。`ricdom@alpha` は配布タグ (版ではない) なので、比べるときに外す。
const NPM_INSTALL_VERSION = /npm install[^\n]*\bricdom@([^\s`'")]+)/g;

describe('文書の CDN の URL', () => {
  for (const doc of DOCS) {
    it(`${doc}: 版はすべて package.json の version (${pkg.version}) と同じ`, () => {
      const versions = [...read(doc).matchAll(CDN_VERSION)].map((m) => m[1]);
      expect(versions.filter((v) => v !== pkg.version)).toEqual([]);
    });
  }

  it('README (英・日) と TUTORIAL は、CDN から読む例を少なくとも 1 つ持つ', () => {
    for (const doc of ['README.md', 'README.ja.md', 'docs/TUTORIAL.md']) {
      expect([...read(doc).matchAll(CDN_VERSION)].length, doc).toBeGreaterThan(0);
    }
  });

  for (const doc of DOCS) {
    it(`${doc}: npm install の行に書いた版は package.json の version (${pkg.version}) と同じ`, () => {
      const versions = [...read(doc).matchAll(NPM_INSTALL_VERSION)].map((m) => m[1]);
      expect(versions.filter((v) => v !== 'alpha' && v !== pkg.version)).toEqual([]);
    });
  }

  it('TUTORIAL に「どの読み込み方を選ぶか」の節があり、README (英・日) がそこを指す', () => {
    const tutorial = read('docs/TUTORIAL.md');
    expect(tutorial).toContain('### Which way to load ricdom');
    // コピーする形の写し元と、一緒に写すライセンスのファイルを、名前で書いてある。
    expect(tutorial).toContain('node_modules/ricdom/dist/');
    expect(tutorial).toContain('node_modules/ricdom/LICENSE');
    for (const doc of ['README.md', 'README.ja.md']) {
      expect(read(doc), doc).toContain('docs/TUTORIAL.md#which-way-to-load-ricdom');
    }
  });

  it('「ネットワークなしで使うなら、ソースを取得してビルドする」という古い案内が残っていない', () => {
    for (const doc of DOCS) {
      expect(/To work offline, or to keep your own copy of the files, get the source/i.test(read(doc)), doc).toBe(false);
    }
  });

  it('「npm に未公開」という古い案内が残っていない', () => {
    for (const doc of [...DOCS, 'SECURITY.md', 'examples/index.html', 'examples/hello.html']) {
      const text = read(doc);
      expect(/not on npm yet|not yet published to npm|until the npm release|After the npm release/i.test(text), doc).toBe(false);
      expect(/まだ npm に公開していません|npm には未公開|npm 公開後 \(まだ使えません\)|npm 公開までの手順/.test(text), doc).toBe(false);
    }
  });
});
