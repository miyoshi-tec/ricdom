// 一部の部品だけを import したアプリに、使わない部品が入らないこと (2.0.0-alpha.42、設計書 §65)。
// 部品は component() の戻り値なので、呼び出しに /* @__PURE__ */ が無いと、束ねる道具は消してよいか分からず全部残す。
// @vitest-environment node
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import * as mdEditor from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';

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

  it('CSS の文字列が入るのは、injectStyles だけ (ほかは、どれを 1 つ import しても入らない)', () => {
    const withCss = (from: string, names: string[]): string[] => names.filter((name) => bundle(from, name).includes('display: '));
    expect(withCss('ui/index.ts', Object.keys(ui)).sort()).toEqual(['injectStyles']);
    expect(withCss('mdEditor/index.ts', Object.keys(mdEditor))).toEqual([]);
  });

  // 2.0.0-alpha.57: palettes を凍結した。Object.freeze の呼び出しに /* @__PURE__ */ が無いと、使わないアプリにも残る
  it('palettes は、使うアプリにだけ入る', () => {
    expect(bundle('ui/index.ts', 'uiSeparator')).not.toContain('glass-dark');
    expect(bundle('ui/index.ts', 'uiSeparator')).not.toContain('Object.freeze');
    expect(bundle('ui/index.ts', 'palettes')).toContain('glass-dark');
  });

  it('createApp だけを import すると、tags (Proxy) は入らない', () => {
    expect(bundle('index.ts', 'createApp')).not.toContain('toJSON');
  });
});
