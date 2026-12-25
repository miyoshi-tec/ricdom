// npm から使うアプリの、製品用のビルド。束ねる道具が `process.env.NODE_ENV` を "production" に置き換えたら、process の無い
// ブラウザでも、開発用の知らせは出ない (SPEC §3)。分からないときは開発用とみなすので、「process が無い」を先に見ると、
// 製品の利用者のコンソールに知らせが出る。
// @vitest-environment node
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const esbuild = createRequire(require.resolve('tsup'))('esbuild') as typeof import('esbuild');
const { JSDOM } = require('jsdom') as { JSDOM: new (html: string, options: object) => { window: Window & typeof globalThis } };

/** ブラウザと同じく process の無い所で動かして、コンソールに出た文と、process を見に行った回数を返す */
const run = (define: Record<string, string>): { said: string[]; looked: number } => {
  const contents = `
    import { createApp } from './src/index.ts';
    import { uiButton, uiInput } from './src/ui/index.ts';
    createApp('#app', {}, () => [uiButton({ size: 'large' }, 'a'), uiInput({ className: 'b' })]);`;
  const code = esbuild.buildSync({ stdin: { contents, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', platform: 'neutral', define, logLevel: 'error' }).outputFiles[0]!.text;
  const { window } = new JSDOM('<!doctype html><style>.ric-button {}</style><div id="app"></div>', { runScripts: 'outside-only' });
  const said: string[] = [];
  for (const kind of ['warn', 'error'] as const) window.console[kind] = (text: unknown) => said.push(String(text));
  let looked = 0;
  Object.defineProperty(window, 'process', { get: () => void (looked += 1) });
  window.eval(code);
  expect(window.document.querySelector('#app')!.textContent).toBe('a');
  return { said, looked };
};

describe('npm から使うアプリのビルド', () => {
  it('製品用 (NODE_ENV を "production" に置き換える) では、開発用の知らせが出ない', () => {
    expect(run({ 'process.env.NODE_ENV': '"production"' })).toEqual({ said: [], looked: 0 });
  });

  it('開発用に置き換えると、出る', () => {
    expect(run({ 'process.env.NODE_ENV': '"development"' }).said).toHaveLength(2);
  });

  // 束ねない ESM (`<script type="module">` で dist/index.js を直接読む) も、この形。見分けは属性を 1 つ書くたびに要るので、
  // 毎回 process を見に行って例外を捕まえると、描き直しが約 7 倍遅くなる (要素 3,000 個で 10ms → 70ms)
  it('何も置き換えないと (process が無くて分からない)、出る。process を見に行くのは 1 回だけ', () => {
    const { said, looked } = run({});
    expect(said).toHaveLength(2);
    expect(looked).toBe(1);
  });
});
