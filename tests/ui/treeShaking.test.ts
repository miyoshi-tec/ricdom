// 一部の部品だけを import したアプリに、使わない部品が入らないこと (2.0.0-alpha.42、設計書 §65)。
// 部品は component() の戻り値なので、呼び出しに /* @__PURE__ */ が無いと、束ねる道具は消してよいか分からず全部残す。
// @vitest-environment node
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const esbuild = createRequire(require.resolve('tsup'))('esbuild') as typeof import('esbuild');

// 配布物と同じく、先に入口ごと 1 ファイルにしてから、そこから import する。ソースを直接束ねると、使わないファイルが
// 丸ごと落ちるので、1 ファイルになった後で残るもの (全部品の CSS) を見逃す。
const build = (contents: string, minify: boolean): string =>
  esbuild.buildSync({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, minify, format: 'esm', write: false }).outputFiles[0]!.text;
const bundle = (from: string, name: string): string => {
  const [code] = build(`export * from './src/${from}';`, false).split('export {');
  return build(`${code}console.log(${name});`, true);
};

describe('tree shaking', () => {
  it('uiSeparator だけを import すると、ほかの部品もほかのタグの関数も入らない', () => {
    const code = bundle('ui/index.ts', 'uiSeparator');
    expect(code).toContain('ric-separator');
    for (const other of ['ric-checkbox', 'ric-code-pre', 'ric-md-pre', 'ric-progress', 'ric-panel', 'ric-grid', 'ric-dialog', '"blockquote"', '"fieldset"']) expect(code).not.toContain(other);
  });

  it('uiButton だけを import すると、スタイルシートの文字列は入らない (CSS は別のファイルか injectStyles で読む)', () => {
    expect(bundle('ui/index.ts', 'uiButton')).not.toContain('display: ');
    expect(bundle('ui/index.ts', 'injectStyles')).toContain('display: ');
  });

  it('createApp だけを import すると、tags (Proxy) は入らない', () => {
    expect(bundle('index.ts', 'createApp')).not.toContain('toJSON');
  });
});
