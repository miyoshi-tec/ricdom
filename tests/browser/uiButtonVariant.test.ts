// 実ブラウザ回帰テスト: uiButton の variant: 'link' (v1 からの復活、App-B からの報告、
// 2.0.0-alpha.8) が実際に「背景・枠・上下の余白を外したテキスト風ボタン」になっている
// ことを computed style で確認する。class の付与だけは tests/ui/buttonInput.test.ts
// (unit) で検証済みなので、ここでは cssTemplates.ts の BUTTON_CSS 側 (実際に読み込まれた
// CSS が computed style に反映されるか) を見る。

import { describe, expect, it } from 'vitest';
import { uiButton } from '../../src/ui/button.js';
import { createApp } from '../../src/app.js';
import { applyTheme } from '../../src/ui/theme.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, setupApp } from '../_helpers/dom.js';
import { parkPointer } from '../_helpers/pointer.js';

injectStyles(document);

describe('実ブラウザ: uiButton variant: "link" (v1 からの復活)', () => {
  it('background/border-color が透明になり、パディングも小さいテキスト風の見た目になる', async () => {
    const app = setupApp();
    // テーマを当てて、ページの文字色・地の上で見る (変数の既定値は :where(:root) にあるので、当てなくても色は付く)
    applyTheme(app, { palette: 'light' });
    // 何も操作していないときの見た目を見るので、前のテストが残したポインタを先に退避する
    // (ボタンを描く前に。描いた後だと hover の色が抜ける途中を測ってしまう)
    await parkPointer();
    createApp(app, {}, () => uiButton({ variant: 'link' }, '詳細'));
    await flush();

    const link = app.querySelector('.ric-button--link') as HTMLElement;
    const computed = getComputedStyle(link);
    expect(link.matches(':hover'), '前提: ポインタが乗っていない (乗っていると hover の背景色になる)').toBe(false);
    expect(computed.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    // border-color: transparent を指定している (border-width 自体は .ric-button の
    // 1px solid を継承するが、色が透明なら見た目には出ない)。
    expect(computed.borderColor).toBe('rgba(0, 0, 0, 0)');
    // 2.0.0-alpha.55 (CSS の B 案): link は上下の余白を持たず (文字の行に沿う)、左右の余白はほかのボタンと同じ式
    expect(computed.paddingTop).toBe('0px');
    expect(computed.paddingBottom).toBe('0px');
  });

  // ボタンの size は 2.0.0-alpha.55 で無くした (CSS の B 案)。link もほかのボタンも、大きさは文字に付いてくる
  it('variant: "link" の大きさは文字に付いてくる (高さ = 行の高さ + 枠。文字を大きくすると大きくなる)', async () => {
    const app = setupApp();
    applyTheme(app, { palette: 'light' });
    await parkPointer();
    createApp(app, {}, () => ({
      tag: 'div',
      children: [uiButton({ id: 'l', variant: 'link' }, 'x'), uiButton({ id: 'big', variant: 'link', style: { fontSize: '1.5em' } }, 'x'), uiButton({ id: 'd' }, 'x')],
    }));
    await flush();
    const el = (id: string): HTMLElement => document.getElementById(id)!;
    const h = (id: string): number => el(id).getBoundingClientRect().height;
    expect(h('l')).toBe(parseFloat(getComputedStyle(el('l')).lineHeight) + 2);
    expect(getComputedStyle(el('l')).paddingLeft, '左右の余白はふつうのボタンと同じ').toBe(getComputedStyle(el('d')).paddingLeft);
    expect(h('l')).toBeLessThan(h('big'));
  });

  it('通常の (default) ボタンは背景色を持ち、高さも link より大きい (対照実験)', async () => {
    const app = setupApp();
    applyTheme(app, { palette: 'light' });
    createApp(app, {}, () => {
      return {
        tag: 'div',
        children: [uiButton('保存'), uiButton({ variant: 'link' }, '詳細')],
      };
    });
    await flush();

    const defaultBtn = app.querySelector('.ric-button:not(.ric-button--link)') as HTMLElement;
    const linkBtn = app.querySelector('.ric-button--link') as HTMLElement;
    expect(getComputedStyle(defaultBtn).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    // link は上下の余白が 0 なので、上下に --ric-space の余白を持つ default ボタンより低くなる。
    expect(linkBtn.offsetHeight).toBeLessThan(defaultBtn.offsetHeight);
  });
});
