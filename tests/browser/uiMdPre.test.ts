// 実ブラウザ回帰テスト: uiMdPre の javascript: リンクが href を持たない (設計書 F)。
// jsdom でも同じロジックの単体テストは既にあるが (tests/ui/mdPre.test.ts)、実ブラウザの
// <a> 要素として本当に href 属性が無い (= クリックしても遷移しない) ことを DOM から確認する。

import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { uiCodePre } from '../../src/ui/codePre.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { uiMdPre } from '../../src/ui/mdPre.js';
import { flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: uiMdPre の危険スキームリンク', () => {
  it('javascript: リンクは実 DOM 上で href 属性を持たない', async () => {
    const app = setupApp();
    createApp('#app', {}, () => uiMdPre('[click me](javascript:alert(1))'));
    await flush();

    const a = app.querySelector('a')!;
    expect(a).not.toBeNull();
    expect(a.hasAttribute('href')).toBe(false);
    expect(a.textContent).toBe('click me');
  });

  it('通常の https: リンクは href 属性を持つ (対照確認)', async () => {
    const app = setupApp();
    createApp('#app', {}, () => uiMdPre('[go](https://example.com)'));
    await flush();

    const a = app.querySelector('a')!;
    expect(a.getAttribute('href')).toBe('https://example.com');
  });
});

// highlight.js の配布テーマ (11.10.0 の GitHub など) の規則。同じ文字列を書いて、ファイルは読まない
const HLJS_THEME = 'pre code.hljs { display: block; overflow-x: auto; padding: 1em } code.hljs { padding: 3px 5px }';

describe('実ブラウザ: highlight.js のテーマの余白は、コードの箱の中では効かない (2.0.0-alpha.57)', () => {
  const w = window as unknown as { hljs?: unknown };
  afterEach(() => {
    delete w.hljs;
    document.querySelector('#hljs-theme')?.remove();
  });

  it.each([['前', 'prepend'], ['後', 'append']] as const)('テーマを ricdom-ui の CSS の%sに読んでも、中の余白は 0 で、箱の高さはテーマが無いときと同じ', (_n, where) => {
    w.hljs = { highlight: (raw: string) => ({ value: raw }), highlightAuto: (raw: string) => ({ value: raw }), getLanguage: () => ({}) };
    const app = setupApp();
    createApp('#app', {}, () => [uiCodePre({ lang: 'js' }, 'const a = 1;'), uiMdPre('```js\nconst a = 1;\n```')]);
    const codes = [...app.querySelectorAll<HTMLElement>('pre > code')];
    expect(codes.map((c) => c.classList.contains('hljs'))).toEqual([true, true]); // テーマの規則が当たる要素であること
    const heights = (): number[] => codes.map((c) => c.parentElement!.getBoundingClientRect().height);
    const before = heights();
    const theme = document.createElement('style');
    theme.id = 'hljs-theme';
    theme.textContent = HLJS_THEME;
    document.head[where](theme);
    expect(codes.map((c) => [getComputedStyle(c).padding, getComputedStyle(c).overflowX])).toEqual([['0px', 'visible'], ['0px', 'visible']]);
    expect(heights()).toEqual(before);
  });
});
