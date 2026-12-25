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
import * as ui from '../src/ui/index.js';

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

  // 2026-12-18 の AI 4 件の評価 (設計書 §80): サイトのトップの HTML だけを読んだ AI が、ricdom/ui の
  // グローバルを `ricdom.ui` と推測し、CSS も読み込まなかった (トップの例はコアだけだった)。
  // トップの 2 つ目の例は llms.txt の最初の例と同じ物にして、二重に直さなくて済むようにする。
  it('サイトのトップの 2 つ目の例 (ricdom/ui) は、llms.txt の最初の例と同じ', () => {
    const pres = [...read('site/index.html').replace(/\r\n/g, '\n').matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)];
    const unescaped = (pres[1]?.[1] ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const first = /^```html\n(<!doctype[\s\S]*?)\n```$/m.exec(read('llms.txt').replace(/\r\n/g, '\n'))?.[1];
    expect(first).toContain('ricdomUI');
    expect(unescaped).toBe(first);
  });

  // ricdom を入れていない場所で `npx ricdom-icon` と打つと、npm は `ricdom-icon` という名前の
  // 別のパッケージを探しに行く (ricdom のものではない)。パッケージを名指しする形を案内する。
  // 2.0.0-alpha.60: JavaScript を動かさずに HTML だけを読む AI が、部品の有無を知らずに自作していた
  it('サイトのトップの、JavaScript 無しで読める部分に、公開している部品が全部ある', () => {
    const list = /<h2>Components<\/h2>[\s\S]*?<\/ul>/.exec(read('site/index.html'))![0];
    const written = [...list.matchAll(/<code>((?:ui|bind|create)[A-Z]\w+)<\/code>/g)].map((m) => m[1]!);
    const exported = [...Object.keys(ui), 'createUiMdEditor'].filter((name) => /^(ui|bind|create)[A-Z]/.test(name));
    expect([...new Set(written)].sort()).toEqual(exported.sort());
  });

  it('アイコンの CLI は、ricdom を入れていない場所で動く形 (npx --package=ricdom@alpha ricdom-icon) も案内する', () => {
    for (const doc of ['docs/SPEC.md', 'site/icons.html']) {
      expect(read(doc), doc).toContain('npx --package=ricdom@alpha ricdom-icon');
    }
  });

  // 2026-12-08 の GitHub のレビュー (設計書 §64): README は「ソースからのビルドに Node.js 18 以上」と
  // 書いていたが、開発用の道具 (Vite) は 18 で動かない。パッケージを使う側の要件 (package.json の engines) と、
  // ソースからビルドする側の要件は別なので、分けて書く。書いた版が、道具の要件と CI の版に合っていることを確かめる。
  it('ソースからのビルドに要る Node.js の版は、開発用の道具の要件と CI の版に合っている (README 英・日、CONTRIBUTING)', () => {
    const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, { engines?: { node?: string } }> };
    const vite = lock.packages['node_modules/vite']?.engines?.node ?? '';
    const ci = /node-version: (\d+)/.exec(read('.github/workflows/ci.yml'))?.[1];
    for (const doc of ['README.md', 'README.ja.md', 'CONTRIBUTING.md']) {
      const stated = /\[Node\.js\]\(https:\/\/nodejs\.org\/\) (\d+)\.(\d+)/.exec(read(doc));
      expect(stated, `${doc}: Node.js の版 (例: 22.12) を書いている`).not.toBeNull();
      const [major, minor] = [Number(stated![1]), Number(stated![2])];
      // CI と同じ系列で、Vite の要件 (`>=<major>.<minor>.0`) を満たす
      expect(String(major), doc).toBe(ci);
      const need = new RegExp(`>=${major}\\.(\\d+)\\.0`).exec(vite);
      expect(need, `${doc}: Vite の engines (${vite}) に、${major} 系の下限がある`).not.toBeNull();
      expect(minor, doc).toBeGreaterThanOrEqual(Number(need![1]));
      expect(/Node\.js\]\(https:\/\/nodejs\.org\/\) 18/.test(read(doc)), doc).toBe(false);
    }
  });

  it('README (英・日) は、α 版の説明が食い違わず、3 つの入口と 2 つの規則を持つ', () => {
    const en = read('README.md');
    const ja = read('README.ja.md');
    // 「API は確定」と「名前を変えることがある」を並べない。
    expect(en).not.toContain('API-complete');
    expect(ja).not.toContain('API は確定');
    for (const heading of ['**Where to start**', '## Two rules to know first']) expect(en, heading).toContain(heading);
    for (const heading of ['**どこから始めるか**', '## 最初に知っておく 2 つの規則']) expect(ja, heading).toContain(heading);
    // 入口から指す先が、同じ文書の中にある
    expect(en).toContain('(#two-rules-to-know-first)');
    expect(ja).toContain('(#最初に知っておく-2-つの規則)');
  });

  it('GUIDE とチュートリアルは、「そのまま動く完全な例」と「断片」の区別を冒頭で説明している', () => {
    const guide = read('docs/GUIDE.md');
    // 「どのコードも貼れば動く」とは書かない (import で書いた断片が大半なので)。
    expect(/copy any snippet/i.test(guide)).toBe(false);
    expect(guide).toContain('**How to read the code.**');
    expect(read('docs/TUTORIAL.md')).toContain('**How to read the code from here on.**');
    expect(read('docs/TUTORIAL.ja.md')).toContain('**ここから先のコードの読み方。**');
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
