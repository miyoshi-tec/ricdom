// 実ブラウザ契約テスト: uiProgress (2.0.0-alpha.33、App-O の依頼)。
//
// 棒は <progress> ではなく div + role="progressbar" で描く。<progress> の見た目は UA 任せで
// (色はテーマの明暗に追従するが、不定のときの動きや prefers-reduced-motion の扱いはブラウザ
// ごとに違う)、alpha.32 の方針「見た目をブラウザ既定に預けない」に合わせた。そのため、幅・色・
// 動きは ricdom-ui の CSS が決めていて、jsdom では検証できない。

import { afterEach, describe, expect, it } from 'vitest';
import { commands } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { uiProgress } from '../../src/ui/progress.js';
import { uiIcon } from '../../src/ui/icon.js';
import { loader } from '../../src/icons/index.js';
import { flush, settled, setupApp } from '../_helpers/dom.js';

injectStyles(document);

const themedApp = (width = 400): HTMLDivElement => {
  const app = setupApp();
  applyTheme(app, { palette: 'light' });
  app.style.width = `${width}px`;
  return app;
};

// OS の「動きを減らす」を当てる / 外す。vitest.config.ts のコマンド (Playwright の page.emulateMedia) で、
// どのブラウザでも同じに動く (2.0.0-alpha.53 までは CDP で当てていて、Chromium でしか動かなかった)
declare module '@vitest/browser/context' {
  interface BrowserCommands {
    emulateReducedMotion: (on: boolean) => Promise<void>;
  }
}
const emulateReducedMotion = (on: boolean): Promise<void> => commands.emulateReducedMotion(on);

afterEach(async () => {
  await emulateReducedMotion(false);
});

describe('実ブラウザ: uiProgress (2.0.0-alpha.33)', () => {
  it('棒の塗りは value の割合の幅になり、value が変わると追従する', async () => {
    const app = themedApp();
    const handle = createApp('#app', { v: 0.25 }, (s) => uiProgress({ value: s.v, label: 'けいさん中' }));
    await flush();
    const track = app.querySelector('.ric-progress__track') as HTMLElement;
    const fill = (): HTMLElement => app.querySelector('.ric-progress__fill') as HTMLElement;

    expect(track.getBoundingClientRect().width, '前提: 棒は幅いっぱい').toBeCloseTo(400, 0);
    expect(track.getBoundingClientRect().height).toBeGreaterThan(4);
    await settled(fill);
    expect(fill().getBoundingClientRect().width).toBeCloseTo(100, 0);

    handle.v = 0.8;
    handle.renderNow();
    await settled(fill); // 幅の transition が終わるまで
    expect(fill().getBoundingClientRect().width).toBeCloseTo(320, 0);
    expect(track.getAttribute('aria-valuenow')).toBe('80');
    expect(app.querySelector('.ric-progress__percent')!.textContent).toBe('80%');
  });

  it('色はテーマに従い、--ric-progress-bar / --ric-progress-track で上書きできる', async () => {
    const app = themedApp();
    createApp('#app', {}, () => uiProgress({ value: 0.5 }));
    await flush();
    const track = app.querySelector('.ric-progress__track') as HTMLElement;
    const fill = app.querySelector('.ric-progress__fill') as HTMLElement;
    const probe = document.createElement('div');
    app.appendChild(probe);
    const colorOf = (css: string): string => {
      probe.style.backgroundColor = css;
      return getComputedStyle(probe).backgroundColor;
    };

    expect(getComputedStyle(fill).backgroundColor).toBe(colorOf('var(--ric-color-accent)'));
    expect(getComputedStyle(track).backgroundColor).toBe(colorOf('var(--ric-color-border)'));
    expect(getComputedStyle(fill).backgroundColor).not.toBe(getComputedStyle(track).backgroundColor);

    // 棒だけの変数 (--ric-progress-bar / -track) は 2.0.0-alpha.55 で無くした。棒の色を変えるなら、強調の色と線の色を変える
    applyTheme(app, { palette: 'light', style: { '--ric-color-accent': 'rgb(1, 2, 3)' } });
    expect(getComputedStyle(fill).backgroundColor).toBe('rgb(1, 2, 3)');

    applyTheme(app, { palette: 'dark' });
    expect(getComputedStyle(fill).backgroundColor, 'ダークテーマでもテーマの色').toBe(colorOf('var(--ric-color-accent)'));
  });

  // 2.0.0-alpha.55: 動きを減らす設定では、流れる動きを止め、棒全体に斜めの縞を描く (動かない)。オーナー「OSの「動きを
  // 減らす」設定については、明滅への置き換えには慎重です。静止状態でも処理中であることが分かる表現を検討してください。」
  // e88d2ca では濃さを変え続けていた (明滅)。縞は、終わりの分からない進み具合によく使われる形で、止まっていても
  // 「進み具合の割合ではない」ことが分かる
  it('不定 (value なし) は塗りが流れ続け、prefers-reduced-motion では動きを止めて、棒全体に斜めの縞を描く (明滅しない)', async () => {
    const app = themedApp();
    createApp('#app', {}, () => uiProgress({ label: 'まっています' }));
    await flush();
    const track = app.querySelector('.ric-progress__track') as HTMLElement;
    const fill = app.querySelector('.ric-progress__fill') as HTMLElement;

    expect(track.hasAttribute('aria-valuenow')).toBe(false);
    expect(track.getAttribute('role')).toBe('progressbar');
    const running = fill.getAnimations().filter((a) => a.playState === 'running');
    expect(running.length, '動いている').toBeGreaterThan(0);
    expect(fill.getBoundingClientRect().width, '塗りは棒の一部').toBeLessThan(track.getBoundingClientRect().width);

    await emulateReducedMotion(true);
    expect(matchMedia('(prefers-reduced-motion: reduce)').matches, '前提: 設定が効いている').toBe(true);
    expect(fill.getAnimations().map((x) => (x as CSSAnimation).animationName), '動き (流れも明滅も) は無い').toEqual([]);
    expect(getComputedStyle(fill).opacity, '濃さは変えない').toBe('1');
    expect(getComputedStyle(fill).backgroundImage, '斜めの縞').toMatch(/^repeating-linear-gradient\(/);
    expect(fill.getBoundingClientRect().width, '全体を塗る').toBeCloseTo(track.getBoundingClientRect().width, 0);
    expect(track.hasAttribute('aria-valuenow'), '読み上げは同じ (割合を持たない)').toBe(false);
  });

  // 回るアイコン (uiIcon の spin) も、動きを減らす設定では止め、輪の一部が薄い形にする (回っている途中を写した形。
  // どのアイコンでも、CSS の mask で濃さを輪の向きに変える)
  it('回るアイコンは、prefers-reduced-motion では止まり、輪の一部が薄い形になる (明滅しない)', async () => {
    themedApp();
    createApp('#app', {}, () => uiIcon(loader, { spin: true, label: 'まっています' }));
    await flush();
    const icon = document.querySelector('.ric-icon--spin') as SVGElement;
    expect(icon.getAnimations().length, 'ふだんは回る').toBeGreaterThan(0);
    expect(getComputedStyle(icon).maskImage, 'ふだんは薄くしない').toBe('none');

    await emulateReducedMotion(true);
    expect(icon.getAnimations().map((x) => (x as CSSAnimation).animationName), '動きは無い').toEqual([]);
    expect(getComputedStyle(icon).opacity).toBe('1');
    expect(getComputedStyle(icon).maskImage, '輪の向きに濃さを変える').toMatch(/^conic-gradient\(/);
    expect(icon.getAttribute('aria-label'), '名前は同じ').toBe('まっています');
  });

  it('幅の狭い場所でも、見出し・棒・補足・ボタンが枠からはみ出さない', async () => {
    const app = themedApp(180);
    createApp('#app', {}, () =>
      uiProgress(
        { value: 0.42, label: 'とても長い説明の文がここに入ります', action: uiButton('やめる') },
        'はじめてから 12 びょう・のこり やく 30 びょう (めやす)',
      ),
    );
    await flush();
    const root = app.querySelector('.ric-progress') as HTMLElement;
    expect(root.getBoundingClientRect().width).toBeCloseTo(180, 0);
    expect(root.scrollWidth, '横にはみ出さない').toBeLessThanOrEqual(root.clientWidth);
    for (const sel of ['.ric-progress__head', '.ric-progress__track', '.ric-progress__foot']) {
      const r = app.querySelector(sel)!.getBoundingClientRect();
      expect(r.right, `${sel} の右端`).toBeLessThanOrEqual(root.getBoundingClientRect().right + 0.5);
    }
    // % とボタンは縮まない (読める大きさのまま右に残る)
    const percent = app.querySelector('.ric-progress__percent') as HTMLElement;
    expect(percent.scrollWidth).toBeLessThanOrEqual(percent.clientWidth);
    const btn = app.querySelector('.ric-progress__action button') as HTMLElement;
    expect(btn.getBoundingClientRect().right).toBeCloseTo(root.getBoundingClientRect().right, 0);
  });
});
