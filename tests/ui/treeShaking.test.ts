// 一部の部品だけを import したアプリに、使わない部品が入らないこと (2.0.0-alpha.42、設計書 §65)。
// 部品は component() の戻り値なので、呼び出しに /* @__PURE__ */ が無いと、束ねる道具は消してよいか分からず全部残す。
// @vitest-environment node
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const esbuild = createRequire(require.resolve('tsup'))('esbuild') as typeof import('esbuild');

const bundle = (from: string, name: string): string =>
  esbuild.buildSync({
    stdin: { contents: `import { ${name} } from './src/${from}'; console.log(${name});`, resolveDir: process.cwd(), loader: 'ts' },
    bundle: true,
    minify: true,
    format: 'esm',
    write: false,
  }).outputFiles[0]!.text;

describe('tree shaking', () => {
  it('uiSeparator だけを import すると、ほかの部品もほかのタグの関数も入らない', () => {
    const code = bundle('ui/index.ts', 'uiSeparator');
    expect(code).toContain('ric-separator');
    for (const other of ['ric-checkbox', 'ric-code-pre', 'ric-md-pre', 'ric-progress', 'ric-panel', 'ric-grid', 'ric-dialog', '"blockquote"', '"fieldset"']) expect(code).not.toContain(other);
  });

  it('createApp だけを import すると、tags (Proxy) は入らない', () => {
    expect(bundle('index.ts', 'createApp')).not.toContain('toJSON');
  });
});
