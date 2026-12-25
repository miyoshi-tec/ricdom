// 配る CSS を 1 行にする (build-css.mjs と tsup.config.ts が使う)。取り除くのは空白と改行だけで、値と規則の順は変えない。
// 読むための CSS はソース (src/ui/cssTemplates.ts) と、ブラウザの開発者ツール (整形して見せる) にある。

import { createRequire } from 'node:module';

const esbuild = createRequire(createRequire(import.meta.url).resolve('tsup'))('esbuild');

/** src/ui/cssTemplates.ts の buildStylesheet() をビルドのときに呼び、空白と改行を取り除いた文字列にする */
export const stylesheetOf = async (file) => {
  const { outputFiles } = await esbuild.build({ entryPoints: [file], bundle: true, format: 'esm', write: false });
  const { buildStylesheet } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
  return esbuild.transformSync(buildStylesheet(), { loader: 'css', minifyWhitespace: true }).code.trimEnd();
};

/** esbuild の plugin: cssTemplates.ts を、上の文字列を返す関数 1 つに置き換える (injectStyles が入れる CSS) */
export const squeezedCss = {
  name: 'squeezed-css',
  setup(build) {
    // 関数のままにするのは、CSS を使わない部品だけを import したアプリの束から消えるようにするため
    build.onLoad({ filter: /[\\/]cssTemplates\.ts$/ }, async ({ path }) => ({ contents: `export const buildStylesheet = () => ${JSON.stringify(await stylesheetOf(path))};`, loader: 'js' }));
  },
};
