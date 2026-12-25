// uiCodePre (設計書 §3.4)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { uiCodePre } from '../../src/ui/codePre.js';
import { _resetHljsWarningForTest, warnHljsMissing } from '../../src/ui/internal/hljs.js';
import { captureConsole } from '../_helpers/console.js';
import { setupApp } from '../_helpers/dom.js';

interface TestCodeNode {
  tag: string;
  class: string;
  innerHTML?: string;
  children?: string[];
}
interface TestPreNode {
  tag: string;
  class: string;
  style?: Record<string, unknown>;
  children: [TestCodeNode];
  [key: string]: unknown;
}

// highlight.js を読み込んでいないときの案内 (console.warn、1 回だけ) は、下の専用のテストで見る。
// ほかのテストでは、始まる前に出し終えた状態にしておく (どのテストでも案内が流れるのを防ぐ。ほかの警告は隠さない)
beforeEach(() => {
  const warn = captureConsole('warn');
  warnHljsMissing();
  warn.restore();
});

afterEach(() => {
  _resetHljsWarningForTest();
  delete (window as unknown as { hljs?: unknown }).hljs;
});

describe('uiCodePre', () => {
  it('children のテキストをそのまま <pre><code> に表示する (hljs 未読込)', () => {
    const node = uiCodePre('const x = 1;') as unknown as TestPreNode;
    expect(node.tag).toBe('pre');
    expect(node.class).toBe('ric-code-pre');
    expect(node.children[0].children).toEqual(['const x = 1;']);
  });

  it('obj を渡すと JSON.stringify されて lang が json 扱いになる', () => {
    const node = uiCodePre({ obj: { a: 1 } }) as unknown as TestPreNode;
    expect(node.children[0].children).toEqual([JSON.stringify({ a: 1 }, null, 2)]);
  });

  it('obj は children より優先される', () => {
    const node = uiCodePre({ obj: { x: 1 } }, 'ignored') as unknown as TestPreNode;
    expect(node.children[0].children).toEqual([JSON.stringify({ x: 1 }, null, 2)]);
  });

  it('maxHeight を指定すると style に maxHeight/overflowY が入る', () => {
    const node = uiCodePre({ maxHeight: '200px' }, 'x') as unknown as TestPreNode;
    expect(node.style?.maxHeight).toBe('200px');
    expect(node.style?.overflowY).toBe('auto');
  });

  it('rest.style と maxHeight ベースの style がマージされる (rest が優先)', () => {
    const node = uiCodePre({ maxHeight: '100px', style: { maxHeight: '999px', color: 'red' } }, 'x') as unknown as TestPreNode;
    expect(node.style?.maxHeight).toBe('999px');
    expect(node.style?.color).toBe('red');
    expect(node.style?.overflowY).toBe('auto');
  });

  it('hljs があればハイライトされた HTML を innerHTML として使う', () => {
    (window as unknown as { hljs: unknown }).hljs = {
      highlight: (raw: string, opts: { language: string }) => ({ value: `<span data-lang="${opts.language}">${raw}</span>` }),
      highlightAuto: (raw: string) => ({ value: `<span>${raw}</span>` }),
    };
    const node = uiCodePre({ lang: 'javascript' }, 'x') as unknown as TestPreNode;
    expect(node.children[0].class).toBe('hljs');
    expect(node.children[0].innerHTML).toBe('<span data-lang="javascript">x</span>');
  });

  it("lang: 'auto' は highlightAuto を使う", () => {
    const highlightAuto = vi.fn((raw: string) => ({ value: `<b>${raw}</b>` }));
    (window as unknown as { hljs: unknown }).hljs = { highlight: vi.fn(), highlightAuto };
    const node = uiCodePre('x') as unknown as TestPreNode; // lang 既定 'auto'
    expect(highlightAuto).toHaveBeenCalledWith('x');
    expect(node.children[0].innerHTML).toBe('<b>x</b>');
  });

  it('hljs 未読込なら console.warn (初回のみ) してプレーン表示のまま', () => {
    _resetHljsWarningForTest(); // まだ案内を出していない状態から始める
    const warn = captureConsole('warn');
    const node = uiCodePre('x') as unknown as TestPreNode;
    expect(warn.messages().length).toBe(1);
    expect(warn.said('ricdom: uiMdPre and uiCodePre highlight the syntax when window.hljs (highlight.js) is loaded.')).toBe(true);
    expect(node.children[0].children).toEqual(['x']); // プレーン表示
    uiCodePre('y');
    expect(warn.messages().length).toBe(1); // 2 回目は warn しない
    warn.restore();
  });

  it('style は、文字列でも効く', () => {
    const node = uiCodePre({ style: 'color: red' as never, maxHeight: '9px' }, 'x') as unknown as TestPreNode;
    expect(node.style).toEqual({ maxHeight: '9px', overflowY: 'auto', color: 'red' });
  });

  it('rest スプレッドで id/class 等を透過する (class は連結)', () => {
    const node = uiCodePre({ id: 'c1', class: 'extra' }, 'x') as unknown as TestPreNode;
    expect(node.id).toBe('c1');
    expect(node.class).toBe('ric-code-pre extra');
  });

  it('hljs をあとから読み込んでも、中身は消えずに色が付く。言語が変わって hljs の対象から外れても残る', () => {
    const warn = captureConsole('warn');
    const root = setupApp();
    const app = createApp(root, { lang: 'js' }, (s) => uiCodePre({ lang: s.lang }, 'let x'));
    expect(root.querySelector('code')!.innerHTML).toBe('let x');
    (window as unknown as { hljs: unknown }).hljs = { highlight: (raw: string) => ({ value: `<b>${raw}</b>` }), highlightAuto: vi.fn(), getLanguage: (l: string) => l === 'js' };
    app.renderNow();
    expect(root.querySelector('code')!.innerHTML).toBe('<b>let x</b>');
    app.lang = 'j';
    app.renderNow();
    expect(root.querySelector('code')!.innerHTML).toBe('let x');
    warn.restore();
  });
});
