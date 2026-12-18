// 実ブラウザ: `<script>` で読む 2 つのファイル (ricdom と ricdom/ui) の版が違うと、開発用のファイルが知らせる
// (2.0.0-alpha.51、設計書 §80)。
//
// 版の違う 2 つを読むと、新しい版にだけある物が undefined になるなど、原因の分かりにくい壊れ方をする
// (AI に書かせたページで、2 つの URL の版がずれていた例があった)。開発用の IIFE は、読み込まれたときに
// もう片方の版を見て、違えば console.warn を 1 回出す。比べるのは、あとから読まれたファイル。
// 開発用 2 本なら、どちらを先に読んでも気づく。本番用の IIFE (.min.js) には入れない (バイト数を増やさない) ので、
// 片方だけが開発用のときは、開発用をあとに読んだ場合だけ気づく。
//
// dist は事前にビルドされている必要がある (package.json の `pretest:browser`)。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commands } from '@vitest/browser/context';
import { captureConsole, type CapturedConsole } from '../_helpers/console.js';

type Globals = { ricdom?: { version: string }; ricdomUI?: { version: string } };
const globals = window as unknown as Globals;

const loadScript = (code: string): void => {
  const script = document.createElement('script');
  script.textContent = code;
  document.head.appendChild(script);
  script.remove();
};

/** dist のファイルを読む。`as` を渡すと、焼き込まれた版をその版に書き換える (別の版のファイルの代わり) */
const read = async (file: string, as?: string): Promise<string> => {
  const code = await commands.readFile(file);
  if (!as) return code;
  const now = /"(\d+\.\d+\.\d+[^"]*)"/.exec(code.slice(code.indexOf('version')))?.[1];
  expect(now, `${file} に版が見つからない`).toBeTruthy();
  expect(code.split(`"${now}"`).length - 1, `${file} の中の版の数`).toBe(1);
  return code.replace(`"${now}"`, `"${as}"`);
};

const OLD = '1.2.3-old';
let warn: CapturedConsole;
// `<script>` の一番外側の var は window から delete できないので、undefined を入れて「読んでいない」に戻す
const unload = (): void => {
  globals.ricdom = undefined;
  globals.ricdomUI = undefined;
};
beforeEach(() => {
  unload();
  warn = captureConsole('warn');
});
afterEach(() => warn.restore());

describe('開発用の IIFE: 版が違うと知らせる', () => {
  it('ricdom が古い: あとから読んだ ricdom/ui が知らせる', async () => {
    loadScript(await read('dist/ricdom.iife.js', OLD));
    expect(warn.messages()).toEqual([]);
    loadScript(await read('dist/ricdom-ui.iife.js'));
    expect(globals.ricdom!.version).toBe(OLD);
    expect(warn.messages()).toEqual([
      `ricdom: ricdom is ${OLD} and ricdom/ui is ${globals.ricdomUI!.version}. Load the same version of both files.`,
    ]);
  });

  it('ricdom/ui が古い: 同じ文で知らせる', async () => {
    loadScript(await read('dist/ricdom.iife.js'));
    loadScript(await read('dist/ricdom-ui.iife.js', OLD));
    expect(warn.messages()).toEqual([
      `ricdom: ricdom is ${globals.ricdom!.version} and ricdom/ui is ${OLD}. Load the same version of both files.`,
    ]);
  });

  it('ricdom/ui を先に読んでも、あとから読んだ ricdom が知らせる', async () => {
    loadScript(await read('dist/ricdom-ui.iife.js', OLD));
    expect(warn.messages()).toEqual([]);
    loadScript(await read('dist/ricdom.iife.js'));
    expect(warn.messages()).toEqual([
      `ricdom: ricdom is ${globals.ricdom!.version} and ricdom/ui is ${OLD}. Load the same version of both files.`,
    ]);
  });

  it('片方だけが開発用: 開発用をあとに読めば知らせる (ricdom・ricdom/ui のどちらが開発用でも)', async () => {
    loadScript(await read('dist/ricdom.iife.min.js', OLD));
    loadScript(await read('dist/ricdom-ui.iife.js'));
    expect(warn.messages()).toHaveLength(1);
    warn.clear();
    unload();
    loadScript(await read('dist/ricdom-ui.iife.min.js', OLD));
    loadScript(await read('dist/ricdom.iife.js'));
    expect(warn.messages()).toHaveLength(1);
  });

  it('片方だけが開発用: 開発用を先に、本番用をあとに読むと知らせない (あとから読んだ本番用には検査が無い)', async () => {
    loadScript(await read('dist/ricdom.iife.js'));
    loadScript(await read('dist/ricdom-ui.iife.min.js', OLD));
    expect(globals.ricdomUI!.version).toBe(OLD);
    expect(warn.messages()).toEqual([]);
  });

  it('同じ版なら知らせない。ricdom だけを読んだときも知らせない', async () => {
    loadScript(await read('dist/ricdom.iife.js'));
    expect(warn.messages()).toEqual([]);
    loadScript(await read('dist/ricdom-ui.iife.js'));
    expect(globals.ricdom!.version).toBe(globals.ricdomUI!.version);
    expect(warn.messages()).toEqual([]);
  });
});

describe('本番用の IIFE (.min.js)', () => {
  it('2 つとも本番用なら、版が違っても知らせない (検査のコードを入れていない)', async () => {
    const core = await read('dist/ricdom.iife.min.js', OLD);
    const uiCode = await read('dist/ricdom-ui.iife.min.js');
    loadScript(core);
    loadScript(uiCode);
    expect(globals.ricdom!.version).toBe(OLD);
    expect(warn.messages()).toEqual([]);
    expect(core).not.toContain('Load the same version');
    expect(uiCode).not.toContain('Load the same version');
  });
});
