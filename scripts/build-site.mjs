// docs サイト (GitHub Pages 等で配信する静的サイト) の `_site/` を組み立てる。
//
// 事前に `npm run build` で dist/ ができている前提 (npm script `build:site` が先に build する)。
// 配信は GitHub Actions (.github/workflows/pages.yml) が main への push で行う。この
// スクリプトは「_site/ を作る」ことだけを担当し、デプロイには一切触れない。
//
// _site/ の構成 (相対パスがそのまま効くようにする。examples は `../dist/`、site は `dist/` を参照):
//   _site/index.html, tutorial.html, spec.html, icons.html, _site.css   ← site/**
//   _site/examples/**                                                   ← examples/**
//   _site/docs/*.md                                                     ← docs/ のうち SITE_DOCS の 4 本だけ (サイトのページが fetch して描く)
//   _site/dist/**                                                       ← dist/ のうちブラウザが直接読むもの
//   _site/README.md, README.ja.md, CHANGELOG.md, LICENSE, THIRD_PARTY_NOTICES.md, llms.txt, llms-full.txt
//   _site/.nojekyll                                                     ← Jekyll 処理を止める (アンダースコア始まりのファイルを配信するため)

import { cp, mkdir, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(repoRoot, '_site');

const exists = async (p) => {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
};

// サイトに置く文書。docs/ の中身を丸ごと写さず、サイトのページが描く物だけを名前で挙げる (2026-12-08、設計書 §64)。
// docs/ には設計の記録や調査の記録もある。それらは GitHub で読める物で、サイトには置かない:
//   - 丸ごと写すと、docs/ に新しく置いたファイルが、誰も決めないままサイトに出る
//   - サイトのどこからもリンクしていないのに URL の直接指定で読め、過去の記録が「今の使い方」として読まれる
// サイトに文書を足すときは、ここに名前を足し、それを描くページを site/ に作る (scripts/examplesSmoke.mjs の
// SITE_DOCS も同じ並びにする。食い違えば test:examples が落ちる)。
const SITE_DOCS = ['GUIDE.md', 'SPEC.md', 'TUTORIAL.ja.md', 'TUTORIAL.md'];

// dist/ の中でブラウザから直接読むもの: IIFE 2 種 (dev / min)、CSS、アイコンの ESM (icons.js)、
// それぞれの .map。型定義 (.d.ts) や CJS、CLI は配信しない。
const isBrowserDistFile = (name) => {
  const base = name.replace(/\.map$/, '');
  return /\.iife(\.min)?\.js$/.test(base) || base.endsWith('.css') || base === 'icons.js';
};

const main = async () => {
  const distDir = join(repoRoot, 'dist');
  if (!(await exists(join(distDir, 'ricdom.iife.min.js')))) {
    console.error('[build-site] dist/ がありません。先に `npm run build` を実行してください。');
    process.exitCode = 1;
    return;
  }

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  // site/** → _site/ (ランディング・チュートリアル・仕様・アイコン)
  const siteDir = join(repoRoot, 'site');
  if (await exists(siteDir)) await cp(siteDir, outDir, { recursive: true });

  // examples/** → _site/examples/
  await cp(join(repoRoot, 'examples'), join(outDir, 'examples'), { recursive: true });

  // docs/ → _site/docs/ は、名前を挙げた物だけ (SITE_DOCS)。1 本でも無ければ、半端なサイトを作らずに止める。
  await mkdir(join(outDir, 'docs'), { recursive: true });
  for (const name of SITE_DOCS) {
    if (!(await exists(join(repoRoot, 'docs', name)))) {
      console.error(`[build-site] docs/${name} がありません (SITE_DOCS に挙げた文書)。`);
      process.exitCode = 1;
      return;
    }
    await cp(join(repoRoot, 'docs', name), join(outDir, 'docs', name));
  }

  // dist/ のブラウザ向けファイルだけ
  await mkdir(join(outDir, 'dist'), { recursive: true });
  for (const name of await readdir(distDir)) {
    if (isBrowserDistFile(name)) await cp(join(distDir, name), join(outDir, 'dist', name));
  }

  // リポジトリ直下のファイル (サイトからリンクする)
  // llms.txt と llms-full.txt は AI 向けの文書 (scripts/build-llms.mjs が作る、設計書 §67)
  for (const name of ['README.md', 'README.ja.md', 'CHANGELOG.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'llms.txt', 'llms-full.txt']) {
    if (await exists(join(repoRoot, name))) await cp(join(repoRoot, name), join(outDir, name));
  }

  await writeFile(join(outDir, '.nojekyll'), '');

  console.log('[build-site] _site/ を作成しました');
};

await main();
