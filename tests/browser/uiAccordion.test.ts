// 実ブラウザ回帰テスト: createUiAccordion の controlled モード (2.0.0-alpha.7)。
// jsdom でも動く内容だが、実ブラウザで aria-expanded / inert の反映を一度も確認していなかった
// ため (createUiTabs 同様、controlled 系は実ブラウザ回帰の対象に含める規約)。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, motionDone, place, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const ITEMS = [
  { key: 'a', label: 'A', children: ['content-a'] },
  { key: 'b', label: 'B', children: ['content-b'] },
];

describe('実ブラウザ: createUiAccordion (アプリが value を持つ)', () => {
  it('アプリの state の value を書き換えると aria-expanded と inert に反映される', async () => {
    const app = setupApp();
    // value を関数で渡す: 描くたびにアプリの state から読まれる。利用者の操作は onValueChange に届くだけ
    const acc = createUiAccordion({
      items: ITEMS,
      value: (s: { open: string[] }) => s.open,
      onValueChange: (next) => {
        handle.open = next;
      },
    });
    const handle = createApp('#app', { open: [] as string[], acc }, (s) => s.acc());
    await flush();

    const header = () => app.querySelectorAll('.ric-accordion__header')[0] as HTMLElement;
    const panel = () => app.querySelectorAll('.ric-accordion__body')[0] as HTMLElement;

    expect(header().getAttribute('aria-expanded')).toBe('false');
    expect(panel().inert).toBe(true);

    // ヘッダクリック (実ブラウザの click イベント) → onValueChange 経由でアプリの state を更新。
    // 再描画は rAF (止まっていれば 200ms のバックストップ) で走るので、固定時間ではなく
    // nextRender() で「その描画が終わった」ことを待つ (alpha.31: flush(30) は遅い CI で
    // 描画より先に assert して落ちた)。
    header().click();
    await handle.nextRender();

    expect(header().getAttribute('aria-expanded')).toBe('true');
    expect(panel().inert).toBe(false);

    expect(handle.open).toEqual(['a']);

    // アプリ側からも value を直接書き換えて閉じられる
    handle.open = [];
    await handle.nextRender();

    expect(header().getAttribute('aria-expanded')).toBe('false');
    expect(panel().inert).toBe(true);
  });
});

// ── App-M 報告 (14 番目の consumer、alpha.22 で計測): 閉じたパネルは `display: grid`
// (閉じアニメーション用) が UA の `[hidden] { display: none }` に勝つため `hidden` 属性には
// a11y 上の効果が無く、中の input が Tab でフォーカスされ AX ツリーにも残っていた。
// alpha.23 から `inert` で除外する。
describe('実ブラウザ: createUiAccordion の閉じたパネルは inert (フォーカス・AX ツリーから除外)', () => {
  const mount = async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const items = [
      {
        key: 'a',
        label: 'A',
        children: [
          { tag: 'input', type: 'number', value: '1' },
          { tag: 'input', type: 'number', value: '2' },
        ],
      },
    ];
    const handle = createApp('#app', {}, () => (acc ? [acc(), { tag: 'button', id: 'after', children: ['after'] }] : null));
    acc = place(handle, createUiAccordion({ items }));
    await flush();
    return { app };
  };

  it('閉じたパネルのヘッダから Tab すると、中の input ではなく後ろの button にフォーカスが移る', async () => {
    const { app } = await mount();
    const header = app.querySelector('.ric-accordion__header') as HTMLButtonElement;
    header.focus();
    expect(document.activeElement).toBe(header);

    await userEvent.tab();
    expect(document.activeElement).toBe(document.getElementById('after'));
  });

  it('開くと Tab で中の input に入れる (inert が外れている)', async () => {
    const { app } = await mount();
    const header = app.querySelector('.ric-accordion__header') as HTMLButtonElement;
    await userEvent.click(header);
    await flush();

    await userEvent.tab();
    expect(document.activeElement).toBe(app.querySelector('.ric-accordion__body input'));
  });

  it('body.inert は閉じている間 true、開くと false。閉じても display: grid のままで、閉じ後は高さ 0', async () => {
    const { app } = await mount();
    const header = app.querySelector('.ric-accordion__header') as HTMLButtonElement;
    const body = app.querySelector('.ric-accordion__body') as HTMLElement;

    expect(body.inert).toBe(true);
    expect(getComputedStyle(body).display).toBe('grid');
    expect(body.getBoundingClientRect().height).toBe(0);
    // 中身は、初めて開いたときに作る (2.0.0-alpha.53、設計書 §85.4)
    expect(body.querySelector('input')).toBeNull();

    await userEvent.click(header);
    await flush();
    expect(body.inert).toBe(false);
    expect(body.querySelector('input')).not.toBeNull();
    await motionDone();
    expect(body.getBoundingClientRect().height).toBeGreaterThan(0);

    await userEvent.click(header);
    await flush();
    expect(body.inert).toBe(true);
    expect(getComputedStyle(body).display).toBe('grid');
    await motionDone();
    expect(body.getBoundingClientRect().height).toBe(0);
    // 閉じても中身は残る (閉じたときのまま)
    expect(body.querySelector('input')).not.toBeNull();
  });
});
