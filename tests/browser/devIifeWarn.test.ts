// 実ブラウザ回帰テスト: dist の開発用 IIFE (`ricdom.iife.js`) と本番用 IIFE (`ricdom.iife.min.js`)。
//
// 1. 開発用だけの警告が、`process` の無いブラウザでも開発用でだけ出ること (2.0.0-alpha.10 の穴):
//    `isDevMode()` は `typeof process === 'undefined' || …` の OR 連鎖で、tsup の `define` は
//    `process.env.NODE_ENV` だけを置き換えていた。`process` の無い素のブラウザ (`<script>` で読む、主な配布の形)
//    では `.iife.min.js` でも開発用と判定され、警告のコードも残っていた。対策 (src/reactivity.ts の
//    isDevMode 定義直前のコメント): ビルド時の定数 `__RICDOM_DEV__` を `bakedDevMode` に焼き込み、
//    `.iife.min.js` では警告のコードごと消す。代表として、兄弟の key の重複の警告 (dom.ts) で確かめる。
// 2. state から読んだ物と、state に入る物が、2 つのビルドで同じこと (2.0.0-alpha.49、設計書 §79)。
//    alpha.48 までは開発用だけが 2 段目の値を警告用の Proxy で包んでいて、`indexOf`・`===`・structuredClone の
//    結果が違った。
//
// このテストは `window.process` を注入しない (Playwright/chromium の実ブラウザには元々 `process` が無い)。
// dist は事前にビルドされている必要がある (package.json の `pretest:browser`)。
import { describe, expect, it, vi } from 'vitest';
import { commands } from '@vitest/browser/context';
import { flush, setupApp } from '../_helpers/dom.js';

interface RicdomGlobal {
  createApp: (target: string | Element, state: object, render: (s: never) => unknown) => Record<string, unknown>;
}

const loadScript = (code: string): void => {
  const script = document.createElement('script');
  script.textContent = code;
  document.head.appendChild(script);
};

const loadCore = async (file: string): Promise<RicdomGlobal> => {
  loadScript(await commands.readFile(file));
  const ricdom = (window as unknown as { ricdom?: RicdomGlobal }).ricdom;
  expect(ricdom).toBeTruthy();
  return ricdom!;
};

it('window.process が存在しないこと (このテストの前提)', () => {
  expect((window as unknown as { process?: unknown }).process).toBeUndefined();
});

describe('実ブラウザ (process 未定義): 開発用だけの警告は、開発用の IIFE でだけ出る', () => {
  // 初回の描画は前と比べないので、key の重複は 2 回目の描画で知らせる (tests/keyReconciliation.test.ts)。
  const sameKeys = (s: never): unknown => ({ tag: 'ul', children: [{ tag: 'li', key: 'a', children: [String((s as { n: number }).n)] }, { tag: 'li', key: 'a' }] });

  it('dist/ricdom.iife.js (__RICDOM_DEV__=true) は、兄弟の key の重複を警告する', async () => {
    const ricdom = await loadCore('dist/ricdom.iife.js');
    setupApp();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const app = ricdom.createApp('#app', { n: 0 }, sameKeys) as { n: number };
    app.n = 1; // 重複は 2 回目の描画 (前と比べるとき) に分かる
    await flush();
    expect(warnSpy.mock.calls.some((call) => String(call[0]).includes('two siblings have the same key'))).toBe(true);
    warnSpy.mockRestore();
  });

  it('dist/ricdom.iife.min.js (__RICDOM_DEV__=false) は、process が無くても警告しない', async () => {
    const ricdom = await loadCore('dist/ricdom.iife.min.js');
    setupApp();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const app = ricdom.createApp('#app', { n: 0 }, sameKeys) as { n: number };
    app.n = 1; // 重複は 2 回目の描画 (前と比べるとき) に分かる
    await flush();
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe.each(['dist/ricdom.iife.js', 'dist/ricdom.iife.min.js'])('実ブラウザ: %s で、読んだ物と入る物', (file) => {
  type Page = { page: { width: number } };
  type Handle = { pages: Page[]; cur: { n: number }; hist: unknown[]; obj: { nested: { prop: number } } };

  const start = async (): Promise<{ handle: Handle; raw: { pages: Page[]; cur: { n: number }; hist: unknown[] }; renders: () => number }> => {
    const ricdom = await loadCore(file);
    setupApp();
    let count = 0;
    const raw = { pages: [{ page: { width: 1 } }], cur: { n: 1 }, hist: [] as unknown[], obj: { nested: { prop: 1 } } };
    const handle = ricdom.createApp('#app', raw, () => {
      count++;
      return { tag: 'div' };
    }) as unknown as Handle;
    await flush();
    return { handle, raw, renders: () => count };
  };

  it('2 段目より深い所は入れた物そのもの: indexOf・=== で見つかり、structuredClone できる', async () => {
    const { handle, raw } = await start();
    const first = raw.pages[0]!;
    expect(handle.pages.indexOf(first)).toBe(0);
    expect(handle.pages[0]).toBe(first);
    expect(handle.pages[0]!.page).toBe(first.page);
    expect(() => structuredClone(handle.pages[0])).not.toThrow();
    expect(() => structuredClone(handle.pages)).toThrow(); // 1 段目の値そのものは追跡の Proxy
  });

  it('2 段目より深い所への代入は描き直さず、警告もしない', async () => {
    const { handle, renders } = await start();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const before = renders();
    handle.obj.nested.prop = 2;
    handle.pages[0]!.page.width = 5;
    await flush();
    expect(renders()).toBe(before);
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('push と spread で同じ物 (読んだ Proxy) が入り、写して入れれば Proxy は入らない', async () => {
    const { handle, raw } = await start();
    handle.hist.push(handle.cur);
    handle.hist = [...handle.hist, handle.cur];
    expect(raw.hist[0]).toBe(handle.cur);
    expect(raw.hist[1]).toBe(handle.cur);
    expect(() => structuredClone(raw)).toThrow();
    handle.hist = [{ ...handle.cur }];
    expect(() => structuredClone(raw)).not.toThrow();
  });
});

// ricdom/ui 側の複製 (src/ui/internal/pureHelpers.ts の isDevMode/bakedDevMode) も
// コアと同じ穴を抱えていたため、同じ規則で修正した (2.0.0-alpha.10)。当時の focusWhen/
// theme/inlineMenu の警告のうち、`applyTheme` (無効なパレットの名前で warn) が最も単純に呼べるので代表としてテストする。
// 2.0.0-alpha.55: uiButton の size (廃止) の知らせも、開発用の IIFE だけが出す (製品用には知らせのコードが無い)。
interface RicdomUiGlobal {
  applyTheme: (el: Element, opts: { palette?: string }) => void;
  uiButton: (props: Record<string, unknown>, ...children: unknown[]) => unknown;
}

describe('実ブラウザ (process 未定義): ui dev IIFE (ricdom-ui.iife.js) は無効なパレットの名前と uiButton の size で warn する / production (ricdom-ui.iife.min.js) は warn しない', () => {
  it('dist/ricdom-ui.iife.js (dev、__RICDOM_DEV__=true 焼き込み) は無効なパレットの名前 (\'md\') と uiButton の size で console.warn する', async () => {
    const code = await commands.readFile('dist/ricdom-ui.iife.js');
    loadScript(code);

    const ricdomUI = (window as unknown as { ricdomUI?: RicdomUiGlobal }).ricdomUI;
    expect(ricdomUI).toBeTruthy();

    const el = document.createElement('div');
    document.body.appendChild(el);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    ricdomUI!.applyTheme(el, { palette: 'md' });
    expect(warnSpy).toHaveBeenCalled();
    expect(warnSpy.mock.calls.some((call) => String(call[0]).includes('theme: palette "md"'))).toBe(true);
    ricdomUI!.uiButton({ size: 'sm' }, 'x');
    expect(warnSpy.mock.calls.some((call) => String(call[0]).startsWith('ricdom: uiButton has no prop "size"'))).toBe(true);
    // 2.0.0-alpha.57: 決まった値だけの指定に、知らない値 (同じ値は 1 回だけ)
    for (let i = 0; i < 2; i++) ricdomUI!.uiButton({ variant: 'secondary' }, 'x');
    expect(warnSpy.mock.calls.map((call) => String(call[0])).filter((m) => m.includes('"variant"'))).toEqual([
      `ricdom: "variant" of uiButton must be 'default', 'primary', 'ghost' or 'link', not "secondary".`,
    ]);
    warnSpy.mockRestore();
    el.remove();
  });

  it('dist/ricdom-ui.iife.min.js (production、__RICDOM_DEV__=false 焼き込み) は process が無くても同じ指定で console.warn しない', async () => {
    const code = await commands.readFile('dist/ricdom-ui.iife.min.js');
    loadScript(code);

    const ricdomUI = (window as unknown as { ricdomUI?: RicdomUiGlobal }).ricdomUI;
    expect(ricdomUI).toBeTruthy();

    const el = document.createElement('div');
    document.body.appendChild(el);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    ricdomUI!.applyTheme(el, { palette: 'md' });
    ricdomUI!.uiButton({ size: 'sm' }, 'x');
    ricdomUI!.uiButton({ variant: 'secondary' }, 'x');
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
    el.remove();
  });
});

// 2.0.0-alpha.57: 指定の検査の文と、値の一覧が、製品用の 2 本に残っていないこと。開発用には入っている (探す文が古くなっていない)
it.each(['ricdom-ui', 'ricdom-md-editor'])('dist/%s.iife.min.js に、指定の検査の文と値の一覧は入っていない', async (name) => {
  const dev = await commands.readFile(`dist/${name}.iife.js`);
  const min = await commands.readFile(`dist/${name}.iife.min.js`);
  for (const text of ['must be ${', 'has no prop', 'true or false']) expect([text, dev.includes(text), min.includes(text)]).toEqual([text, true, false]);
  const list = name === 'ricdom-ui' ? ['ghost', 'muted', 'col', 'pill', 'horizontal', 'bottom', 'warning', 'radiobutton'] : ['markdown'];
  expect(list.filter((value) => new RegExp(`\\b${value}: true`).test(dev))).toEqual(list);
  expect(list.filter((value) => new RegExp(`\\b${value}:(!0|true)`).test(min))).toEqual([]);
});
