// npm に公開する中身の検査 (`npm run check:package`)。`prepublishOnly` と CI から、ビルドの後に呼ぶ。
//
// npm に公開した版は、同じ番号では出し直せない。そこで、公開してからでは直せない間違いを、
// 公開の前に機械的に止める (2.0.0-alpha.39、npm への最初の公開の準備、設計書 §60)。
//
//  1. package.json の exports / main / module / types / unpkg / jsdelivr / bin が指すファイルが、
//     ビルドの結果 (dist/) に実際にある。
//  2. dist/ に .map が混ざっていない。JS と CSS の末尾に sourceMappingURL の行も無い
//     (tsup.config.ts の「ソースマップは出さない」が守られている)。
//  3. dist/ に焼き込んだ version が、package.json の version と同じ (古いビルドのまま公開しない)。
//  4. 版と配布タグの組み合わせが正しい。
//     - pre-release (2.0.0-alpha.N など) は、publishConfig.tag がその種類 (alpha など) と同じ。
//       これが無いと、alpha 版が「最新の安定版」(latest) として公開される。
//     - 正式版 (2.0.0 など) は、publishConfig.tag を持たない。
//       残っていると、正式版が alpha タグで公開され、`npm install ricdom` で入らない。
//  5. 配布する JS と CSS が、どれも 1 行のライセンス表記で始まる (2.0.0-alpha.40、設計書 §61)。
//     `/*! ricdom <版> | MIT License | (c) <LICENSE の著作権者> */`。
//     `<script>` 用のファイルだけをアプリの中にコピーして配る使い方が多く、そのとき LICENSE を
//     写し忘れても、名前・版・ライセンス・著作権者がファイルと一緒に動くようにする。
//     版と著作権者は package.json と LICENSE から求めるので、書き写しの間違いもここで止まる。
//  6. 実際にパッケージに入るファイル (`npm pack --dry-run` の一覧) を、1 つ残らず調べる。
//     - 入ってよい場所と名前だけである (dist/ の中、LICENSE、README、THIRD_PARTY_NOTICES.md、CHANGELOG.md、
//       llms.txt、llms-full.txt、package.json)。下書きや設定のファイルが混ざったまま公開すると、取り消せない。
//     - 改行が LF (CRLF が混ざっていない)。alpha.39 は Windows の作業フォルダから作ったので、
//       LICENSE・README・THIRD_PARTY_NOTICES.md だけ CRLF だった (dist/ は LF)。
//       作る PC によって中身が変わらないようにする (.gitattributes と対)。
//     名前を並べた一覧で調べると、並べ忘れたファイルは調べられない (alpha.40 の準備で、package.json の
//     CRLF を見落とした)。だから、npm が実際に入れる一覧から調べる。
//  7. CHANGELOG.md がパッケージに入り、いちばん上の見出しが、公開する版と同じ (2.0.0-alpha.40、設計書 §61)。
//     古い版から上げるアプリは、入れた場所 (node_modules/ricdom/) で変更点を読む。
//     版を上げて、変更点を書かずに公開することも、ここで止まる。
//  8. 配布する JS と CSS に、開発用のコメントが入っていない (2.0.0-alpha.40、設計書 §62)。
//     残してよいのは、ライセンスの 1 行、`@__PURE__` の印、bundler が付ける元のファイルの印だけ
//     (scripts/lib/distComments.mjs)。alpha.39 までは、CSS のテンプレートの中のコメント 12 個が
//     `ricdom-ui.css` と ui の全ファイルに入り、minify していないファイルにはソースのメモが 100 個以上
//     残っていた (報告元の名前や経緯を含む)。消すのは strip-dist-comments.mjs とソースの書き方で、
//     ここは「消えていること」を、配布する全ファイルについて確かめる。
//  9. 製品用の ESM (exports の "production" 条件) が、いつもの ESM と同じ名前を持ち、開発用の知らせを含まない。

import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { findComments, findCssCommentsInStrings, isAllowedComment } from './lib/distComments.mjs';

const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));
const errors = [];

// --- 1. package.json が指すファイル
const targets = new Set();
const collect = (value) => {
  if (typeof value === 'string') targets.add(value);
  else if (value && typeof value === 'object') Object.values(value).forEach(collect);
};
collect(pkg.exports);
collect(pkg.bin);
for (const key of ['main', 'module', 'types', 'unpkg', 'jsdelivr']) collect(pkg[key]);
for (const target of targets) {
  if (!existsSync(target)) errors.push(`package.json が指すファイルが無い: ${target}`);
}
// bin の指す先は `./` を付けない。付けると、npm が公開のときに書き換えて
// 「script name … was invalid and removed」と警告する (実際には消されないが、消えたように読める)。
for (const [name, target] of Object.entries(pkg.bin ?? {})) {
  if (target.startsWith('./')) errors.push(`bin["${name}"] の先頭の ./ を外す (npm が公開時に警告する): ${target}`);
}

// --- 2. ソースマップが混ざっていない
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const files = existsSync('dist') ? walk('dist') : [];
if (files.length === 0) errors.push('dist/ が空 (先に npm run build を実行する)');
for (const file of files) {
  if (file.endsWith('.map')) errors.push(`ソースマップが混ざっている: ${file}`);
  else if (/\.(js|cjs|css)$/.test(file) && readFileSync(file, 'utf-8').includes('sourceMappingURL=')) {
    errors.push(`sourceMappingURL の行が残っている: ${file}`);
  }
}

// --- 3. 焼き込んだ version
for (const file of ['dist/index.js', 'dist/ricdom.iife.min.js', 'dist/ui.js', 'dist/ricdom-ui.iife.min.js']) {
  if (existsSync(file) && !readFileSync(file, 'utf-8').includes(`"${pkg.version}"`)) {
    errors.push(`${file} に version ${pkg.version} が焼き込まれていない (古いビルド?)`);
  }
}

// --- 4. 版と配布タグ
const preRelease = pkg.version.includes('-') ? pkg.version.split('-')[1].split('.')[0] : null;
const tag = pkg.publishConfig?.tag;
if (preRelease && tag !== preRelease) {
  errors.push(`pre-release (${pkg.version}) なのに publishConfig.tag が "${preRelease}" ではない (いまは ${JSON.stringify(tag)})`);
}
if (!preRelease && tag) {
  errors.push(`正式版 (${pkg.version}) なのに publishConfig.tag ("${tag}") が残っている。外してから公開する`);
}

// --- 5. ライセンスの 1 行
// LICENSE の「Copyright (c) 2026 Miyoshi Seisakusyo」から「(c) 2026 Miyoshi Seisakusyo」を作る。
const copyright = /^Copyright (\(c\) .+)$/m.exec(readFileSync('LICENSE', 'utf-8').replace(/\r/g, ''));
if (!copyright) errors.push('LICENSE に「Copyright (c) …」の行が無い');
const banner = `/*! ${pkg.name} ${pkg.version} | MIT License | ${copyright ? copyright[1] : ''} */`;
for (const file of files) {
  if (!/\.(js|cjs|css)$/.test(file)) continue;
  const lines = readFileSync(file, 'utf-8').split('\n');
  // CLI (dist/cli/…) は 1 行目が `#!/usr/bin/env node` なので、表記は 2 行目。
  const first = lines[0].startsWith('#!') ? lines[1] : lines[0];
  if (first !== banner) errors.push(`ライセンスの 1 行で始まっていない: ${file} (期待: ${banner})`);
}

// --- 6. 実際にパッケージに入るファイル
// `npm pack --dry-run --json` は、.tgz を作らずに「入れるファイルの一覧」だけを返す。
let packed = [];
try {
  packed = JSON.parse(execSync('npm pack --dry-run --json', { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].files.map((f) => f.path);
} catch (e) {
  errors.push(`npm pack --dry-run が失敗した: ${e.message}`);
}
if (packed.length === 0) errors.push('パッケージに入るファイルの一覧が空');
const ALLOWED = /^(dist\/.+|LICENSE|README\.md|README\.ja\.md|THIRD_PARTY_NOTICES\.md|CHANGELOG\.md|llms\.txt|llms-full\.txt|package\.json)$/;
for (const file of packed) {
  if (!ALLOWED.test(file)) errors.push(`パッケージに入ってはいけないファイル: ${file}`);
  else if (readFileSync(file, 'utf-8').includes('\r\n')) errors.push(`改行が CRLF: ${file}`);
}
// dist/ の中身は、ビルドの結果と同じ数だけ入る (古いファイルが残っていない、入れ忘れが無い)。
const packedDist = packed.filter((f) => f.startsWith('dist/')).length;
if (packed.length > 0 && packedDist !== files.length) errors.push(`dist/ のファイル数が合わない: パッケージ ${packedDist}、ビルドの結果 ${files.length}`);

// --- 7. CHANGELOG.md
if (!(pkg.files ?? []).includes('CHANGELOG.md')) errors.push('package.json の files に CHANGELOG.md が無い');
const firstHeading = /^## \[([^\]]+)\]/m.exec(readFileSync('CHANGELOG.md', 'utf-8'));
if (!firstHeading || firstHeading[1] !== pkg.version) {
  errors.push(`CHANGELOG.md のいちばん上の見出しが ${pkg.version} ではない (いまは ${firstHeading ? firstHeading[1] : '見出しなし'})`);
}

// --- 8. 開発用のコメント
// 型定義 (.d.ts / .d.cts) は調べない: そこのコメントは、エディタに出る利用者向けの説明。
for (const file of files) {
  const shown = file.replace(/\\/g, '/');
  if (/\.css$/.test(file)) {
    // CSS: 1 行目 (ライセンスの 1 行) の後ろに、コメントが 1 つも無い
    const body = readFileSync(file, 'utf-8').split('\n').slice(1).join('\n');
    const found = body.match(/\/\*[\s\S]*?\*\//);
    if (found) errors.push(`CSS に開発用のコメントが残っている: ${shown}: ${found[0].slice(0, 60).replace(/\s+/g, ' ')}`);
  } else if (/\.(js|cjs)$/.test(file)) {
    const text = readFileSync(file, 'utf-8');
    const extra = findComments(text).filter((c) => !isAllowedComment(c.text));
    if (extra.length > 0) errors.push(`JS に開発用のコメントが残っている: ${shown}: ${extra.length} 個 (例: ${extra[0].text.slice(0, 60).replace(/\s+/g, ' ')})`);
    // CSS を含む .js: 文字列の中の CSS コメント (minify しても消えない)
    const inStrings = findCssCommentsInStrings(text);
    if (inStrings.length > 0) errors.push(`JS の文字列の中に CSS のコメントが残っている: ${shown}: ${inStrings.length} 個 (例: ${inStrings[0].slice(0, 60).replace(/\s+/g, ' ')})`);
  }
}

// --- 9. 製品用の ESM (exports の "production" 条件)
// 名前は、いつもの ESM と同じ。開発用の知らせ (文) は入っていない。
for (const [name, conditions] of Object.entries(pkg.exports)) {
  const { production, default: normal } = conditions.import ?? {};
  if (!production) continue;
  const [a, b] = await Promise.all([production, normal].map((f) => import(new URL(`../${f}`, import.meta.url).href)));
  if (Object.keys(a).join() !== Object.keys(b).join()) errors.push(`${name}: ${production} と ${normal} の export が違う`);
  const text = readFileSync(production, 'utf-8');
  for (const dev of ['has no prop', 'two siblings', 'isDevMode()', 'NODE_ENV']) if (text.includes(dev)) errors.push(`${production} に開発用の知らせが残っている: ${dev}`);
}

if (errors.length > 0) {
  console.error(`check:package: NG ${errors.length} 件`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(`check:package: OK (${pkg.name}@${pkg.version}、配布タグ ${tag ?? 'latest'}、パッケージ ${packed.length} ファイル (うち dist ${files.length})、指す先 ${targets.size} 個)`);
