// 実ブラウザ: キーボードで移ったときの枠 (:focus-visible の outline) が、部品自身の箱に切られずに 4 辺とも見える
// (2.0.0-alpha.56、App-K・L の報告)。alpha.55 で枠を外側 1px にそろえたとき、中身を切り取る箱 (overflow: hidden) の
// 端にある見出しと仕切りで、辺が消えた。ここでは、枠の外側の線が、切り取る祖先の箱からはみ出す px を測る。
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/index.js';
import { createUiAccordion, createUiSplitter, createUiTabs, createUiTweakPanel, injectStyles, uiButton } from '../../src/ui/index.js';
import { flush } from '../_helpers/dom.js';

let app: { unmount: () => void } | undefined;
afterEach(() => app?.unmount());

const cutBy = (el: HTMLElement): number => {
  const c = getComputedStyle(el);
  const out = parseFloat(c.outlineOffset) + parseFloat(c.outlineWidth);
  const r = el.getBoundingClientRect();
  let worst = 0;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflowX === 'visible') continue;
    const q = p.getBoundingClientRect();
    worst = Math.max(worst, q.top - (r.top - out), r.right + out - q.right, r.bottom + out - q.bottom, q.left - (r.left - out));
  }
  return worst;
};

describe('実ブラウザ: フォーカスの枠が切れない', () => {
  it('アコーディオン・調整パネルのフォルダ・タブ・仕切り', async () => {
    injectStyles(document);
    document.body.innerHTML = '<div id="app" style="padding: 20px"></div>';
    app = createApp('#app', {
      acc: createUiAccordion({ items: [{ key: 'a', label: 'A', children: 'a' }, { key: 'b', label: 'B', children: 'b' }] }),
      tabs: createUiTabs({ items: [{ key: 'a', label: 'A', children: 'a' }] }),
      tweak: createUiTweakPanel({ data: { folder: { n: 1 } } } as never),
      split: createUiSplitter({ side: 'side' } as never, 'main'),
    }, (s: any) => [uiButton({ id: 'first' }, 'x'), s.acc(), s.tabs(), s.tweak(), { tag: 'div', style: { height: '200px' }, children: [s.split()] }] as never) as never;
    await flush();
    document.getElementById('first')!.focus();
    await userEvent.keyboard('{Shift}'); // このあとの focus() で、キーボードの枠が出る
    const targets = document.querySelectorAll<HTMLElement>('.ric-accordion__header, .ric-tweak-folder__header, .ric-tabs__tab, .ric-splitter__divider');
    const seen: Record<string, number> = {};
    for (const el of targets) {
      el.focus();
      expect(getComputedStyle(el).outlineStyle, el.className).toBe('solid');
      const name = el.className.split(' ')[0]!;
      seen[name] = Math.max(seen[name] ?? 0, cutBy(el));
    }
    expect(seen).toEqual({ 'ric-accordion__header': 0, 'ric-tweak-folder__header': 0, 'ric-tabs__tab': 0, 'ric-splitter__divider': 0 });
  });

  it('仕切りのたたむボタンは、文字 14px のとき 20 × 40px 以上 (指で押せる大きさ。alpha.54 と同じ)', async () => {
    injectStyles(document);
    document.body.innerHTML = '<div id="app" style="font-size: 14px; height: 200px"></div>';
    app = createApp('#app', { split: createUiSplitter({ side: 'side' } as never, 'main') }, (s: any) => s.split() as never) as never;
    await flush();
    const r = document.querySelector('.ric-splitter__collapse-btn')!.getBoundingClientRect();
    expect(r.width).toBeGreaterThanOrEqual(20);
    expect(r.height).toBeGreaterThanOrEqual(40);
  });
});
