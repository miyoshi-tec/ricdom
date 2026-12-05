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

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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

if (errors.length > 0) {
  console.error(`check:package: NG ${errors.length} 件`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(`check:package: OK (${pkg.name}@${pkg.version}、配布タグ ${tag ?? 'latest'}、dist ${files.length} ファイル、指す先 ${targets.size} 個)`);
