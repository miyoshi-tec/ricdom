// dist/ricdom-ui.css 生成スクリプト (設計書 §4)
//
// buildStylesheet() (src/ui/cssTemplates.ts) を「1 枚の CSS」の単一ソースとして、
// ソースから読み込んで dist/ricdom-ui.css に書き出す (2.0.0-alpha.57 で公開をやめたので、dist/ui.js からは読めない。
// TypeScript を読むための esbuild は、tsup が持っている物を使う)。
// injectStyles() (実行時注入) も同じ buildStylesheet() を使うため、
// <link> 読み込みと実行時注入で内容が食い違うことは構造的に起きない。
//
// `npm run build` = `tsup && node scripts/strip-dist-comments.mjs && node scripts/build-css.mjs` (package.json)。
// tsup が先に dist/ui.js (ricdom/ui サブパスの ESM ビルド) を生成している前提。
//
// ファイルの先頭には、JS と同じ 1 行のライセンス表記を置く (2.0.0-alpha.40、設計書 §61)。
// 書式は tsup.config.ts の licenseBanner だけに書き、ここではビルド済みの dist/ui.js の 1 行目から読み取る
// (2 か所に書くと、片方だけ直して食い違う)。実行時に注入する CSS (injectStyles) には付けない:
// 表記は「配るファイル」に付けるもので、<style> の中身は buildStylesheet() のままにする。

import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const distUiUrl = new URL('../dist/ui.js', import.meta.url);
const outUrl = new URL('../dist/ricdom-ui.css', import.meta.url);

const require = createRequire(import.meta.url);
const esbuild = createRequire(require.resolve('tsup'))('esbuild');
const { outputFiles } = await esbuild.build({ entryPoints: [fileURLToPath(new URL('../src/ui/cssTemplates.ts', import.meta.url))], bundle: true, format: 'esm', write: false });
const { buildStylesheet } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const banner = (await readFile(fileURLToPath(distUiUrl), 'utf8')).split('\n')[0];
if (!banner.startsWith('/*! ricdom ')) throw new Error(`[build-css] dist/ui.js がライセンスの 1 行で始まっていない: ${banner.slice(0, 60)}`);
await writeFile(fileURLToPath(outUrl), `${banner}\n${buildStylesheet()}`, 'utf8');

console.log(`[build-css] wrote ${fileURLToPath(outUrl)}`);
