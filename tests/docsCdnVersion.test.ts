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
//  - 公開後、文書は読み込み方を並べるだけで「どれを選ぶか」が無く、GUIDE には「ネットワークなしで
//    使うならソースを取得してビルド」という古い案内が残っていた (設計書 §60 の追記、2026-12-07)。
//    選び方の節があること、古い案内が戻ってこないこと、`npm install` の行の版も同じことを確かめる。

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// vitest はプロジェクトルートから実行される (tests/version.test.ts と同じ読み方)。
const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf-8');
const pkg = JSON.parse(read('package.json')) as { version: string };

// 利用者が読んで、そのまま貼り付ける文書。CHANGELOG と設計書は「過去の版の記録」なので対象外。
// site/index.html はサイトのトップで、「まず動かす」の例を HTML にそのまま書いている (設計書 §64)。
const DOCS = ['README.md', 'README.ja.md', 'docs/TUTORIAL.md', 'docs/TUTORIAL.ja.md', 'docs/GUIDE.md', 'docs/SPEC.md', 'site/index.html'];

// `cdn.jsdelivr.net/npm/ricdom@<版>/…` と `esm.sh/ricdom@<版>` の <版> を取り出す。
// 版の終わりは `/` か、URL の終わり (引用符・空白・バッククォート・閉じ括弧)。
const CDN_VERSION = /(?:cdn\.jsdelivr\.net\/npm|unpkg\.com|esm\.sh)\/ricdom@([^/'"`\s)]+)/g;

// `npm install … ricdom@<版>` の <版> を取り出す。`ricdom@alpha` は配布タグ (版ではない) なので、比べるときに外す。
// 版 (またはタグ) に使える文字だけを取る: HTML の中では `ricdom@alpha</code>` や `ricdom@alpha,` のように、
// すぐ後ろに空白でない文字が続く。
const NPM_INSTALL_VERSION = /npm install[^\n]*\bricdom@([\w.-]+)/g;

describe('文書の CDN の URL', () => {
  for (const doc of DOCS) {
    it(`${doc}: 版はすべて package.json の version (${pkg.version}) と同じ`, () => {
      const versions = [...read(doc).matchAll(CDN_VERSION)].map((m) => m[1]);
      expect(versions.filter((v) => v !== pkg.version)).toEqual([]);
    });
  }

  it('README・TUTORIAL (英・日) と GUIDE は、CDN から読む例を少なくとも 1 つ持つ', () => {
    for (const doc of ['README.md', 'README.ja.md', 'docs/TUTORIAL.md', 'docs/TUTORIAL.ja.md', 'docs/GUIDE.md']) {
      expect([...read(doc).matchAll(CDN_VERSION)].length, doc).toBeGreaterThan(0);
    }
  });

  for (const doc of DOCS) {
    it(`${doc}: npm install の行に書いた版は package.json の version (${pkg.version}) と同じ`, () => {
      const versions = [...read(doc).matchAll(NPM_INSTALL_VERSION)].map((m) => m[1]);
      expect(versions.filter((v) => v !== 'alpha' && v !== pkg.version)).toEqual([]);
    });
  }

  // 2026-12-08 の外部レビュー (設計書 §64): サイトのトップに導入の手順が無く、α 版であることも
  // 書いていなかった。npm の `latest` は 2.0.0 を出すまで α を指さないので、`@alpha` を付けない
  // `npm install ricdom` を案内すると、別の版が入る。
  it('サイトのトップ (site/index.html) に、版を固定した例と npm install ricdom@alpha があり、いまの版を書いている', () => {
    const top = read('site/index.html');
    expect([...top.matchAll(CDN_VERSION)].length).toBeGreaterThan(0);
    expect(top).toContain('npm install ricdom@alpha');
    expect(top).toContain(`<code>${pkg.version}</code>`);
    // `@alpha` も版も付けない `npm install ricdom` を、利用者向けの文書に書かない。
    for (const doc of DOCS) {
      expect(/npm install(?: --[a-z-]+)* ricdom(?![@\w-])/.test(read(doc)), doc).toBe(false);
    }
  });

  // ricdom を入れていない場所で `npx ricdom-icon` と打つと、npm は `ricdom-icon` という名前の
  // 別のパッケージを探しに行く (ricdom のものではない)。パッケージを名指しする形を案内する。
  it('アイコンの CLI は、ricdom を入れていない場所で動く形 (npx --package=ricdom@alpha ricdom-icon) も案内する', () => {
    for (const doc of ['docs/SPEC.md', 'site/icons.html']) {
      expect(read(doc), doc).toContain('npx --package=ricdom@alpha ricdom-icon');
    }
  });

  it('GUIDE に「どの読み込み方を選ぶか」の節があり、README・TUTORIAL (英・日) がそこを指す', () => {
    const guide = read('docs/GUIDE.md');
    expect(guide).toContain('### Which way to load ricdom');
    // コピーする形の写し元と、一緒に写すライセンスのファイルを、名前で書いてある。
    expect(guide).toContain('node_modules/ricdom/dist/');
    expect(guide).toContain('node_modules/ricdom/LICENSE');
    for (const doc of ['README.md', 'README.ja.md']) {
      expect(read(doc), doc).toContain('docs/GUIDE.md#which-way-to-load-ricdom');
    }
    for (const doc of ['docs/TUTORIAL.md', 'docs/TUTORIAL.ja.md']) {
      expect(read(doc), doc).toContain('GUIDE.md#which-way-to-load-ricdom');
    }
  });

  it('「ネットワークなしで使うなら、ソースを取得してビルドする / ファイルをダウンロードする」という古い案内が残っていない', () => {
    for (const doc of DOCS) {
      const text = read(doc);
      expect(/To work offline, or to keep your own copy of the files, get the source|download\s+that file and point/i.test(text), doc).toBe(false);
      expect(/このファイルをダウンロードして/.test(text), doc).toBe(false);
    }
  });

  it('「npm に未公開」という古い案内が残っていない', () => {
    for (const doc of [...DOCS, 'SECURITY.md', 'examples/index.html']) {
      const text = read(doc);
      expect(/not on npm yet|not yet published to npm|until the npm release|After the npm release|returns? 404 today/i.test(text), doc).toBe(false);
      expect(/まだ npm に公開していない|まだ npm に公開していません|npm には未公開|npm 公開後|npm 公開まで|いまは 404 を返します/.test(text), doc).toBe(false);
    }
  });
});
