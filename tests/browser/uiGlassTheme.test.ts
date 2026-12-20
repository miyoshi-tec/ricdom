// 実ブラウザ回帰テスト: glass テーマの backdrop-filter (設計書 §8、2.0.0-alpha.18)。
// jsdom は backdrop-filter の computed style を実装しないため (常に空文字を返す)、
// 実ブラウザでのみ「実際にぼかしがかかっているか」を検証できる — 他のテーマテスト
// (tests/browser/uiTheme.test.ts の color-scheme/background 検証) と同じ構成。
//
// **各 it は必ず新しい setupApp() の要素に対して 1 つのテーマだけを適用する**
// (glass → light のように同一要素へ applyTheme を 2 回呼んで切り替えるテスト構成には
// しない)。同一要素上でのテーマ切替時の古いキー残留は 2.0.0-alpha.21 (App-B 報告 #6) で
// applyTheme 自体が新しい vars に無い inline `--ric-*` プロパティを removeProperty する
// ように直り、tests/ui/theme.test.ts で単体テスト済み (cyber → dark の再現も含む) —
// この構成はそれとは独立に「テーマごとに新しい要素で backdrop-filter を検証する」という
// 本ファイル本来の単純さのために保っている (同一要素の切替アニメーション待ちなどを
// 絡めず、各テーマの静的な computed style だけを見る)。
//
// 検証方針:
//   - フローティング面 (dialog/menu/toast/popover) と panel は glass テーマの
//     要素下で computed backdropFilter が 'none' ではなく blur( を含むこと。
//     ツールチップは 2.0.0-alpha.55 (CSS の B 案) から、文字の色を地にした不透明な面で、ぼかさない。
//   - 同じ面が light テーマの要素下では backdropFilter === 'none' のままであること
//     (--ric-blur の既定値 none)。
//   - 入力コントロール (uiInput) は glass 下でも backdropFilter は 'none' のまま
//     (コストの高い backdrop-filter を大量に存在しうるコントロール類には掛けない方針、
//     SPEC §8 FACT) だが、背景は rgba(...) の半透明であること。
//   - transparent bg (Electron 対応、docs/GUIDE.md §6): テーマの style で background: transparent を渡すと、
//     [data-ricdom-theme] 要素自身の computed background-color が rgba(0, 0, 0, 0) になり、浮かぶ面と面の地は残ること
//     (2.0.0-alpha.55 から。alpha.54 までは --ric-color-bg: transparent で、浮かぶ面は別の変数を読んでいた)。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { uiButton } from '../../src/ui/button.js';
import { applyTheme } from '../../src/ui/theme.js';
import type { ThemeName } from '../../src/ui/theme.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { createPopover } from '../../src/ui/popover.js';
import { uiPanel } from '../../src/ui/panel.js';
import { uiInput } from '../../src/ui/input.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { contrast, layered } from '../_helpers/contrast.js';
import { parkPointer } from '../_helpers/pointer.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const dialogBackdropFilter = async (theme: ThemeName): Promise<string> => {
  const app = setupApp();
  applyTheme(app, { palette: theme });
  // dialog は画面に場所が無いので render では呼ばない。開くボタンはアプリが書く
  createApp('#app', { dlg: createDialog({ title: 't' }, '本文') }, (s) => uiButton({ onclick: () => { s.dlg.open = true; } }, '開く'));
  await flush();
  await userEvent.click(app.querySelector('button')!);
  await flush(300); // entrance アニメーション終了待ち
  return getComputedStyle(document.querySelector('.ric-dialog')!).backdropFilter;
};

const menuBackdropFilter = async (theme: ThemeName): Promise<string> => {
  const app = setupApp();
  applyTheme(app, { palette: theme });
  // menu は画面に場所が無いので render では呼ばない。開くボタンはアプリが書き、openAt で開く
  createApp('#app', { menu: createMenu({ tag: 'button', children: ['項目'] }) }, (s) => uiButton({ onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget) }, 'メニュー'));
  await flush();
  await userEvent.click(app.querySelector('button')!);
  await flush(150);
  return getComputedStyle(document.querySelector('.ric-popup__body')!).backdropFilter;
};

const toastBackdropFilter = async (theme: ThemeName): Promise<string> => {
  const app = setupApp();
  applyTheme(app, { palette: theme });
  const handle = createApp('#app', {}, () => ({ tag: 'div' }));
  const toast = place(handle, createToast());
  await flush();
  toast.show('保存しました');
  await flush();
  return getComputedStyle(document.querySelector('.ric-toast__item')!).backdropFilter;
};

const tooltipBackdropFilter = async (theme: ThemeName): Promise<string> => {
  const app = setupApp();
  applyTheme(app, { palette: theme });
  let tip: ReturnType<typeof createUiTooltip>;
  const handle = createApp('#app', {}, () => (tip ? tip() : null));
  tip = place(handle, createUiTooltip({ content: 'ヒント' }, { tag: 'button', children: ['?'] }));
  await flush();
  app.querySelector('.ric-tooltip')!.dispatchEvent(new Event('mouseenter'));
  await flush();
  return getComputedStyle(document.querySelector('[role="tooltip"]')!).backdropFilter;
};

const popoverBackdropFilter = async (theme: ThemeName): Promise<string> => {
  const app = setupApp();
  applyTheme(app, { palette: theme });
  createApp('#app', { pop: createPopover({ tag: 'div', children: ['項目'] }) }, (s) => uiButton({ onclick: (ev: MouseEvent) => s.pop.openAt(ev.currentTarget) }, '選択肢'));
  await flush();
  await userEvent.click(app.querySelector('button')!);
  await flush(100);
  return getComputedStyle(document.querySelector('.ric-dropdown__body')!).backdropFilter;
};

const panelBackdropFilter = async (theme: ThemeName): Promise<string> => {
  const app = setupApp();
  applyTheme(app, { palette: theme });
  createApp('#app', {}, () => uiPanel('本文'));
  await flush();
  return getComputedStyle(app.querySelector('.ric-panel')!).backdropFilter;
};

describe('実ブラウザ: glass テーマの backdrop-filter (フローティング面)', () => {
  it('dialog / menu / toast / popover / panel は glass の下で backdrop-filter に blur( を含む。tooltip はぼかさない (不透明な面)', async () => {
    expect(await dialogBackdropFilter('glass')).toContain('blur(');
    expect(await menuBackdropFilter('glass')).toContain('blur(');
    expect(await toastBackdropFilter('glass')).toContain('blur(');
    expect(await tooltipBackdropFilter('glass')).toBe('none');
    expect(await popoverBackdropFilter('glass')).toContain('blur(');
    expect(await panelBackdropFilter('glass')).toContain('blur(');
  });

  it('同じ面は light の下では backdrop-filter が none のまま (既存テーマの見た目は不変)', async () => {
    expect(await dialogBackdropFilter('light')).toBe('none');
    expect(await menuBackdropFilter('light')).toBe('none');
    expect(await toastBackdropFilter('light')).toBe('none');
    expect(await tooltipBackdropFilter('light')).toBe('none');
    expect(await popoverBackdropFilter('light')).toBe('none');
    expect(await panelBackdropFilter('light')).toBe('none');
  });

  it('コントロール (uiInput) には glass でも backdrop-filter を掛けない (コスト方針、SPEC §8) が、背景は半透明になる', async () => {
    const app = setupApp();
    applyTheme(app, { palette: 'glass' });
    createApp('#app', {}, () => uiInput({ placeholder: 'x' }));
    await flush();

    const input = app.querySelector('.ric-input') as HTMLElement;
    expect(getComputedStyle(input).backdropFilter).toBe('none');
    const bg = getComputedStyle(input).backgroundColor; // 色の書き方はブラウザで違う (rgba・oklab など)。重ねて塗って見る
    expect(layered('#fff', bg), '半透明 (白と黒の上で色が違う)').not.toEqual(layered('#000', bg));
  });
});

describe('実ブラウザ: 透明ウィンドウ対応 (createTheme override、2.0.0-alpha.18)', () => {
  it('createTheme({ palette: "glass", style: { background: "transparent" } }) を適用すると要素の computed background-color が透明になる', () => {
    const app = setupApp();
    applyTheme(app, { palette: 'glass', style: { background: 'transparent' } });
    expect(getComputedStyle(app).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  // 2.0.0-alpha.19: `--ric-theme` マーカーの回帰ガード。TUTORIAL.md §6 の Electron recipe
  // (createTheme 経由で glass を渡す) でも data-ricdom-theme が正しく "glass" に解決され、
  // かつフローティング面 (dialog) の backdrop-filter (blur) が実ブラウザで効いていること —
  // 修正前は data-ricdom-theme が常に空文字になっていた (theme.ts 参照)。
  it('createTheme({ palette: "glass", style: { background: "transparent" } }) でも data-ricdom-theme="glass" になり、dialog に blur がかかり、dialog の地は残る', async () => {
    const app = setupApp();
    applyTheme(app, { palette: 'glass', style: { background: 'transparent' } });
    expect(app.getAttribute('data-ricdom-theme')).toBe('glass');

    createApp('#app', { dlg: createDialog({ title: 't' }, '本文') }, (s) => uiButton({ onclick: () => { s.dlg.open = true; } }, '開く'));
    await flush();
    await userEvent.click(app.querySelector('button')!);
    await flush(300); // entrance アニメーション終了待ち
    const dialog = document.querySelector('.ric-dialog')!;
    expect(getComputedStyle(dialog).backdropFilter).toContain('blur(');
    expect(getComputedStyle(dialog).backgroundColor, 'dialog の地は残る (ページの地だけが透明)').not.toBe('rgba(0, 0, 0, 0)');
  });
});

// App-D #16 (パイロット第 2 号、2026-09-17、alpha.19): TUTORIAL.md §6 の Electron
// recipe (`createTheme('glass-dark', { '--ric-color-bg': 'transparent' })`) を適用すると、
// `.ric-panel` も `--ric-color-bg` を直接読んでいたため surface ごと透明になり、
// glass-dark のほぼ白い `--ric-color-fg` テキストが (壁紙次第で) 読めなくなっていた。
// 2.0.0-alpha.20 以降、ページ (`[data-ricdom-theme]`) 自身は透明のままで、`.ric-panel` の表面だけは
// 不透明度を保つ (alpha.55 からは、面の地は --ric-color-control。ページの地 --ric-color-bg を読まない)。
const parseAlpha = (rgba: string): number => {
  const m = rgba.match(/rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*([\d.]+)\s*)?\)/);
  if (!m) throw new Error(`rgba(...) の形式ではない: ${rgba}`);
  return m[1] === undefined ? 1 : Number(m[1]);
};

describe('実ブラウザ: .ric-panel の表面は透明ウィンドウ recipe の影響を受けない (App-D #16、2.0.0-alpha.20)', () => {
  it('glass-dark + background: transparent でも panel の computed background-color は不透明 (alpha > 0)、ページ自身は透明のまま', async () => {
    const app = setupApp();
    applyTheme(app, { palette: 'glass-dark', style: { background: 'transparent' } });
    createApp('#app', {}, () => uiPanel('本文'));
    await flush();

    // ページ (theme 適用先の要素自身) の背景は recipe どおり透明。
    expect(getComputedStyle(app).backgroundColor).toBe('rgba(0, 0, 0, 0)');

    // panel の表面は --ric-color-control (glass-dark は rgb(15 23 42 / .6)) を読むので不透明度が残る
    // (alpha.19 までは --ric-color-bg を直接読んでいたため、ここが rgba(0, 0, 0, 0) になっていた)。
    const panelBg = getComputedStyle(app.querySelector('.ric-panel')!).backgroundColor;
    expect(parseAlpha(panelBg)).toBeGreaterThan(0);
  });

  it('light/dark テーマでは panel の地は入力欄と同じ地 (light は白、dark は文字色を 7% 混ぜた半透明)', async () => {
    const light = setupApp();
    applyTheme(light, { palette: 'light' });
    createApp('#app', {}, () => uiPanel('本文'));
    await flush();
    expect(getComputedStyle(light.querySelector('.ric-panel')!).backgroundColor).toBe('rgb(255, 255, 255)');

    const dark = setupApp();
    applyTheme(dark, { palette: 'dark' });
    createApp('#app', {}, () => uiPanel('本文'));
    await flush();
    const darkPanel = getComputedStyle(dark.querySelector('.ric-panel')!).backgroundColor;
    expect(darkPanel).not.toBe('rgba(0, 0, 0, 0)');
    expect(layered('#fff', darkPanel), '半透明 (白と黒の上で色が違う)').not.toEqual(layered('#000', darkPanel));
  });
});

// glass・glass-dark の半透明の面の上の文字 (2.0.0-alpha.22、App-D 追報 2): 最悪の壁紙 (glass-dark は白、glass は黒) の上でも
// 本文の文字とのコントラスト比 4.5:1 以上。alpha.54 までは JavaScript の表の値で計算していた。alpha.55 からは値が CSS にあるので、
// ブラウザが計算した色を重ねて測る (layered: 壁紙 → 面の地)。
describe('実ブラウザ: glass・glass-dark の面の上の文字が読める (WCAG AA 4.5:1)', () => {
  const cases = [
    { palette: 'glass-dark', wall: '#fff', part: () => uiPanel('本文'), sel: '.ric-panel' },
    { palette: 'glass-dark', wall: '#fff', part: () => uiInput({ placeholder: 'x' }), sel: '.ric-input' },
    { palette: 'glass', wall: '#000', part: () => uiPanel('本文'), sel: '.ric-panel' },
    { palette: 'glass', wall: '#000', part: () => uiInput({ placeholder: 'x' }), sel: '.ric-input' },
  ] as const;
  it.each(cases)('$palette: 壁紙 $wall の上の $sel', async ({ palette, wall, part, sel }) => {
    await parkPointer(); // マウスが乗っていると、乗せたときの地 (明るく・暗く) を測ってしまう
    const app = setupApp();
    applyTheme(app, { palette, style: { background: 'transparent' } });
    createApp('#app', {}, () => part());
    await flush();
    const el = app.querySelector(sel) as HTMLElement;
    const ratio = contrast(layered(getComputedStyle(el).color), layered(wall, getComputedStyle(el).backgroundColor));
    expect(ratio, `${palette} ${sel}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
  });
});
