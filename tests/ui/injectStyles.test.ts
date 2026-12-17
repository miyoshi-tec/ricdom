// injectStyles (設計書 §4) — 1 回だけ注入 (idempotent) / 1 枚に部品規則が含まれる

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { injectStyles, warnIfStylesMissing, _resetStyleWarningForTest } from '../../src/ui/injectStyles.js';
import { buildStylesheet } from '../../src/ui/cssTemplates.js';
import { captureConsole } from '../_helpers/console.js';

// jsdom (25) は ricdom-ui.css の一部の書き方を解釈できず、<style> を文書に入れた時点で
// 「Could not parse CSS stylesheet」とスタイルシートの全文 (約 1,200 行) を console.error に出す。
// jsdom の側の制限で、ここのテストが見ていること (注入した <style> の有無と中身) には関係しないので、
// injectStyles を実際に呼ぶテストでは、このエラーだけを受け流す。ほかの console.error はそのまま通るので、
// 受け取っていない出力として落ちる (tests/_helpers/setupUnit.ts)。実ブラウザでは解釈できる
// (tests/browser/uiStylesInlineDetect.test.ts などが、注入したスタイルが効くことを見ている)。
const ignoreJsdomCssParseError = (): void => {
  const passThrough = console.error;
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).startsWith('Error: Could not parse CSS stylesheet')) return;
    passThrough(...args);
  });
};

// setupUnit.ts が head に置く <link href="ricdom-ui.css"> (= 読み込み済みの扱い) を外して、何も読み込んでいないページから始める
beforeEach(() => {
  document.head.innerHTML = '';
  _resetStyleWarningForTest();
});
afterEach(() => vi.restoreAllMocks());

describe('injectStyles', () => {
  it('<style data-ricdom-role="styles"> を document.head に注入する', () => {
    ignoreJsdomCssParseError();
    injectStyles(document);
    const styleEl = document.querySelector('style[data-ricdom-role="styles"]');
    expect(styleEl).not.toBeNull();
    expect(styleEl!.textContent).toContain('.ric-button');
  });

  it('2 回呼んでも <style> は 1 つだけ (idempotent)', () => {
    ignoreJsdomCssParseError();
    injectStyles(document);
    injectStyles(document);
    injectStyles(document);
    expect(document.querySelectorAll('style[data-ricdom-role="styles"]').length).toBe(1);
  });

  it('注入される内容は buildStylesheet() と一致する (単一ソース)', () => {
    ignoreJsdomCssParseError();
    injectStyles(document);
    const styleEl = document.querySelector('style[data-ricdom-role="styles"]')!;
    expect(styleEl.textContent).toBe(buildStylesheet());
  });

  it('1 枚に 4 部品 + 共通規則がすべて含まれる (dialog/popup/toast/tooltip/button/input)', () => {
    const css = buildStylesheet();
    expect(css).toContain('.ric-button');
    expect(css).toContain('.ric-input');
    expect(css).toContain('.ric-dialog');
    expect(css).toContain('.ric-popup__body');
    expect(css).toContain('.ric-toast__item');
    expect(css).toContain('.ric-tooltip__popup');
  });

  it('無効な Document を渡すと console.error して throw しない', () => {
    const error = captureConsole('error');
    expect(() => injectStyles(null as unknown as Document)).not.toThrow();
    expect(error.messages()).toEqual(['ricdom: injectStyles needs a Document.']);
  });
});

describe('warnIfStylesMissing', () => {
  it('スタイル未注入なら console.warn する', () => {
    const warn = captureConsole('warn');
    warnIfStylesMissing(document);
    expect(warn.messages().length).toBe(1);
    expect(warn.said('ricdom-ui.css does not seem to be loaded')).toBe(true);
  });

  it('1 回だけ warn する (spam しない)', () => {
    const warn = captureConsole('warn');
    warnIfStylesMissing(document);
    warnIfStylesMissing(document);
    warnIfStylesMissing(document);
    expect(warn.messages().length).toBe(1);
  });

  it('injectStyles 済みなら warn しない', () => {
    ignoreJsdomCssParseError();
    injectStyles(document);
    const warn = captureConsole('warn');
    warnIfStylesMissing(document);
    expect(warn.messages()).toEqual([]);
  });

  it('<link href="...ricdom-ui.css"> があれば warn しない', () => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://example.com/dist/ricdom-ui.css';
    document.head.appendChild(link);
    const warn = captureConsole('warn');
    warnIfStylesMissing(document);
    expect(warn.messages()).toEqual([]);
  });
});
