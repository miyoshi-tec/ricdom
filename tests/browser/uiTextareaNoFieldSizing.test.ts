// 実ブラウザ契約テスト: CSS の field-sizing の無いブラウザでの uiTextarea の autoResize (2.0.0-alpha.36、SPEC の
// 「`uiTextarea` `autoResize` sizes the field with CSS」の最後の項目)。
//
// field-sizing のあるブラウザでは、高さは CSS (.ric-textarea--auto の field-sizing: content) がブラウザに決めさせる
// (uiTextarea.test.ts)。無いブラウザ (公開資料では Chromium 122 まで・Electron 28 まで・Firefox 151 まで。CI の
// Firefox 141 もこれ) では、従来どおり input イベントのたびに script で高さを計算する。状態から値を変えたときは、
// 次に打つまで高さは前のまま (SPEC に事実として書いてある)。
//
// どのブラウザでもこの経路を確かめるため、field-sizing のあるブラウザでは「無い」状態を作ってから走らせる:
//   - CSS.supports('field-sizing', …) が false を返すようにする (textarea.ts はこれで経路を選ぶ。結果はファイルの
//     中で 1 回だけ調べて覚えるので、このファイルは最初の入力より前に差し替える。ファイルごとに別のページで動く)
//   - .ric-textarea--auto の field-sizing を fixed (既定) で上書きする (無いブラウザは、この宣言も捨てる)

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { uiTextarea } from '../../src/ui/textarea.js';
import { applyTheme } from '../../src/ui/theme.js';
import { flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const realSupports = CSS.supports.bind(CSS);
let override: HTMLStyleElement | undefined;
beforeAll(() => {
  CSS.supports = ((...args: [string, string?]) => (/field-sizing/.test(args[0]) ? false : realSupports(...(args as [string, string])))) as typeof CSS.supports;
  override = document.createElement('style');
  override.textContent = '.ric-textarea--auto { field-sizing: fixed !important; }';
  document.head.appendChild(override);
});
afterAll(() => {
  CSS.supports = realSupports as typeof CSS.supports;
  override?.remove();
});

const LINES = (n: number): string => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n');

const mount = (initial: string, autoResize: { minRows?: number; maxRows?: number }) => {
  const app = setupApp();
  applyTheme(app, { palette: 'light' }); // 余白は --ric-pad-y なので、テーマが無いと 0 になる
  app.style.width = '320px';
  const handle = createApp('#app', { text: initial }, (st) =>
    uiTextarea({
      value: st.text,
      autoResize,
      oninput: (ev) => {
        st.text = (ev.target as HTMLTextAreaElement).value;
      },
    }),
  );
  handle.renderNow();
  const ta = app.querySelector('textarea') as HTMLTextAreaElement;
  // 外形の高さの期待値: 行数 × 行の高さ + 上下の余白 + 上下の枠
  const expected = (rows: number): number => {
    const cs = getComputedStyle(ta);
    const lh = parseFloat(cs.lineHeight);
    expect(lh, '前提: 行の高さが数値で決まっている').toBeGreaterThan(0);
    expect(parseFloat(cs.paddingTop), '前提: テーマの余白が当たっている').toBeGreaterThan(0);
    return rows * lh + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
  };
  const height = (): number => ta.getBoundingClientRect().height;
  return { handle, ta, expected, height };
};

describe('実ブラウザ: field-sizing の無いブラウザでの uiTextarea の autoResize (input イベントで計算する)', () => {
  it('前提: field-sizing が無い状態になっている (CSS.supports が false、欄の field-sizing は content ではない)', () => {
    expect(CSS.supports('field-sizing', 'content')).toBe(false);
    const { ta, handle } = mount('', { minRows: 1 });
    expect(getComputedStyle(ta).getPropertyValue('field-sizing')).not.toBe('content');
    handle.unmount();
  });

  it('打つと中身の高さに伸び、消すと minRows に戻る', async () => {
    const { ta, expected, height, handle } = mount('', { minRows: 1, maxRows: 8 });
    await userEvent.fill(ta, LINES(5));
    await flush();
    expect(height(), '5 行ぶん').toBeCloseTo(expected(5), 0);
    await userEvent.fill(ta, 'x');
    await flush();
    expect(height(), '1 行ぶんに戻る').toBeCloseTo(expected(1), 0);
    handle.unmount();
  });

  it('打って maxRows を超えると、そこで止まって中がスクロールする', async () => {
    const { ta, expected, height, handle } = mount('', { minRows: 1, maxRows: 4 });
    await userEvent.fill(ta, LINES(30));
    await flush();
    expect(height(), 'maxRows = 4 で止まる').toBeCloseTo(expected(4), 0);
    expect(ta.scrollHeight).toBeGreaterThan(ta.clientHeight);
    expect(getComputedStyle(ta).overflowY).toBe('auto');
    handle.unmount();
  });

  it('状態から値を変えても、高さは次に打つまで前のまま。次に打つと中身の高さになる (SPEC に書いた事実)', async () => {
    const { ta, expected, height, handle } = mount('', { minRows: 1, maxRows: 8 });
    const one = height();
    expect(one, '前提: 1 行ぶん').toBeCloseTo(expected(1), 0);

    handle.text = LINES(4);
    handle.renderNow();
    expect(ta.value).toBe(LINES(4));
    expect(height(), '状態から変えただけでは、高さは前のまま').toBeCloseTo(one, 0);

    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    await userEvent.keyboard('!');
    await flush();
    expect(ta.value).toBe(`${LINES(4)}!`);
    expect(height(), '打つと 4 行ぶん').toBeCloseTo(expected(4), 0);
    handle.unmount();
  });
});
