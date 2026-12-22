import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import type { BrowserCommandContext } from 'vitest/node';

// `version` export (v1→v2 パリティ一括監査 #3、2.0.0-alpha.14) のテスト用: tsup を
// 経由しない vitest 実行では __RICDOM_VERSION__ (src/env.d.ts) が define されず
// `typeof __RICDOM_VERSION__ === 'string'` が false になってしまうため、tsup.config.ts と
// 同じ package.json の version を vite の define で焼き込み、`version === package.json.version`
// をテストで検証できるようにする (src/index.ts / src/ui/index.ts のコメント参照)。
const pkgVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string }).version;

// 実ブラウザのテスト (browser プロジェクト) を走らせるブラウザ。環境変数 RICDOM_TEST_BROWSER で
// chromium / firefox / webkit を選ぶ。無ければ chromium (手元の `npm run test:browser` と CI の
// 本番の job はこれまでどおり Chromium)。CI の Firefox と WebKit の job (.github/workflows/ci.yml の
// browser-others、失敗しても全体は赤にしない) がこの変数を渡す。
// 知らない名前は黙って Chromium で走らせず、ここで止める (別のブラウザで通ったと誤解しないため)。
const TEST_BROWSERS = ['chromium', 'firefox', 'webkit'] as const;
type TestBrowser = (typeof TEST_BROWSERS)[number];
const testBrowserEnv = process.env['RICDOM_TEST_BROWSER'] ?? 'chromium';
if (!(TEST_BROWSERS as readonly string[]).includes(testBrowserEnv)) {
  throw new Error(`RICDOM_TEST_BROWSER must be one of ${TEST_BROWSERS.join(' / ')} (got "${testBrowserEnv}")`);
}
const testBrowser = testBrowserEnv as TestBrowser;

// 実ブラウザのテストから呼ぶコマンド (テストでは `import { commands } from '@vitest/browser/context'` の
// `commands.emulateReducedMotion(true)`)。OS の「動きを減らす」(prefers-reduced-motion) を、テストを
// 動かしているページに当てる / 外す。Playwright の page.emulateMedia は Chromium・Firefox・WebKit の
// どれでも動く (2.0.0-alpha.53 までは CDP で当てていて、Chromium でしか動かなかった)。
type MediaPage = { emulateMedia: (options: { reducedMotion: 'reduce' | null }) => Promise<void> };
const emulateReducedMotion = async (ctx: BrowserCommandContext, on: boolean): Promise<void> => {
  const page = (ctx as BrowserCommandContext & { page?: MediaPage }).page;
  if (!page) throw new Error('emulateReducedMotion: the browser tests must run with the playwright provider');
  await page.emulateMedia({ reducedMotion: on ? 'reduce' : null }); // null = 当てていたものを外す
};

// OS の明暗 (prefers-color-scheme) を当てる / 外す (2.0.0-alpha.55、パレット 'auto' のテスト)。上と同じ emulateMedia。
type SchemePage = { emulateMedia: (options: { colorScheme: 'light' | 'dark' | null }) => Promise<void> };
const emulateColorScheme = async (ctx: BrowserCommandContext, scheme: 'light' | 'dark' | null): Promise<void> => {
  const page = (ctx as BrowserCommandContext & { page?: SchemePage }).page;
  if (!page) throw new Error('emulateColorScheme: the browser tests must run with the playwright provider');
  await page.emulateMedia({ colorScheme: scheme });
};

// 本物のマウスのボタンとキーを「押したまま」にする (2.0.0-alpha.55、押している間だけ 1px 沈む決まりのテスト)。
// userEvent の click や keyboard は押して離すまでを 1 度に行うので、:active の間を見られない。
// 位置は、テストのページ (iframe) の中の要素を CSS セレクタで指し、要素の左上から offsetX・offsetY (省略は真ん中) の所。
// Playwright の boundingBox は一番外のページの座標で返すので、iframe の位置や倍率を気にしなくてよい。
type PressContext = BrowserCommandContext & {
  page?: {
    mouse: { move: (x: number, y: number) => Promise<void>; down: () => Promise<void>; up: () => Promise<void> };
    keyboard: { down: (key: string) => Promise<void>; up: (key: string) => Promise<void> };
  };
  iframe?: { locator: (selector: string) => { first: () => { boundingBox: () => Promise<{ x: number; y: number; width: number; height: number } | null> } } };
};
const pressPage = (ctx: BrowserCommandContext): NonNullable<PressContext['page']> => {
  const page = (ctx as PressContext).page;
  if (!page) throw new Error('mouseDown / keyDown: the browser tests must run with the playwright provider');
  return page;
};
const mouseDown = async (ctx: BrowserCommandContext, selector: string, offsetX?: number, offsetY?: number): Promise<void> => {
  const page = pressPage(ctx);
  const box = await (ctx as PressContext).iframe?.locator(selector).first().boundingBox();
  if (!box) throw new Error(`mouseDown: "${selector}" is not on the page`);
  await page.mouse.move(box.x + (offsetX ?? box.width / 2), box.y + (offsetY ?? box.height / 2));
  await page.mouse.down();
};
const mouseUp = async (ctx: BrowserCommandContext): Promise<void> => {
  await pressPage(ctx).mouse.up();
};
const keyDown = async (ctx: BrowserCommandContext, key: string): Promise<void> => {
  await pressPage(ctx).keyboard.down(key);
};
const keyUp = async (ctx: BrowserCommandContext, key: string): Promise<void> => {
  await pressPage(ctx).keyboard.up(key);
};

// テストのページのウィンドウを前に出し、テストの iframe にフォーカスを置く (2.0.0-alpha.55)。Firefox では、テストの
// ファイルごとのページが別々のウィンドウで、Playwright はマウスを動かすたびにそのページのウィンドウを前に出す
// (Juggler の Page.dispatchMouseEvent が activateAndRun で window.focus() を呼ぶ。公開されているソースで確かめた)。
// 同時に走るほかのファイルがマウスを使うと、このページの文書はフォーカスを失い (document.hasFocus() が false)、
// フォーカスのイベント (focusin) が起きない。フォーカスで出る部品のテストは、始めにこれを呼ぶ。
type FocusContext = BrowserCommandContext & {
  page?: { bringToFront: () => Promise<void> };
  frame?: () => Promise<{ evaluate: (fn: () => boolean) => Promise<boolean> }>;
};
const focusPage = async (ctx: BrowserCommandContext): Promise<boolean> => {
  const { page, frame } = ctx as FocusContext;
  if (!page || !frame) throw new Error('focusPage: the browser tests must run with the playwright provider');
  await page.bringToFront();
  return (await frame()).evaluate(() => {
    window.focus();
    return document.hasFocus();
  });
};

// jsdom 単体 (`npm test` = `vitest run --project unit`) と実ブラウザ
// (`npm run test:browser` = `vitest run --project browser`) の 2 プロジェクト構成
// (Phase 1b、設計書 §7)。Vitest 3.x の `test.projects` は旧 `vitest.workspace.ts` の後継で、
// 1 ファイルにまとめられる。
//
//  - unit: jsdom 環境 (v1 踏襲: Node 単体では動かないライブラリのため)。tests/browser/ は
//    実ブラウザ専用の DOM API・タイミング挙動 (badInput 等) に依存するため除外する。
//  - browser: Playwright provider で実ブラウザ上で実行する (既定は chromium、上の RICDOM_TEST_BROWSER で切り替え)。レイアウト・フォーカス・
//    アニメーション・実際のキーやポインタの入力など、jsdom では確かめられないものを
//    tests/browser/ に置く (部品ごとのテストと、IIFE ビルドの smoke)。dist の smoke テストが
//    あるため、実行前にビルドが要る (package.json の `pretest:browser` で `npm run build` を回す)。
// `test.projects` の各要素は独立した Vite config として解決されるため (ルート直下の
// `define` が子 project に自動継承されなかった、実測で確認)、`define` は各 project 側
// (test と同じ階層) に個別に書く。
export default defineConfig({
  test: {
    projects: [
      {
        define: {
          __RICDOM_VERSION__: JSON.stringify(pkgVersion),
        },
        test: {
          name: 'unit',
          environment: 'jsdom',
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/browser/**'],
          // 受け取っていない console.warn / console.error が出たテストを落とす、など (中身はファイルの先頭のコメント)
          setupFiles: ['tests/_helpers/setupUnit.ts'],
        },
      },
      {
        define: {
          __RICDOM_VERSION__: JSON.stringify(pkgVersion),
        },
        test: {
          name: 'browser',
          include: ['tests/browser/**/*.test.ts'],
          browser: {
            enabled: true,
            provider: 'playwright',
            headless: true,
            instances: [{ browser: testBrowser }],
            // Firefox だけ、テストのファイルを 1 つずつ順に走らせる (2026-12-22)。Firefox ではファイルごとのページが別々の
            // ウィンドウで、並んで走るほかのファイルがマウスを使うと、このページのフォーカス・ホバー・キーが失われる
            // (上の focusPage のコメント)。1 件ずつの対処 (始めに focusPage、イベントを直接送る) では、待っている間に
            // 失うことを防げず、違うテストが代わる代わる CI で落ちた。Chromium と WebKit では起きていないので並べて走らせる
            fileParallelism: testBrowser !== 'firefox',
            commands: { emulateReducedMotion, emulateColorScheme, mouseDown, mouseUp, keyDown, keyUp, focusPage },
          },
        },
      },
    ],
  },
});
