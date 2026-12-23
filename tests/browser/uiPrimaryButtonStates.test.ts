// 実ブラウザ: 主ボタンの、ふだん・マウスを乗せた・押したの色 (2.0.0-alpha.57)。
//
// alpha.56 までは文字の色を混ぜていたので、押すほど文字が読みにくくなった (light で 5.17 → 4.03 → 3.38)。文字と反対の色を混ぜて、
// 押すほど読みやすくする。文字との差が初めから 12:1 より大きいとき (黒い主ボタンなど) だけ、文字の色の側へ動かす
// (反対へは動かす余地が無く、押しても色が変わらない)。規則は src/ui/cssTemplates.ts の HOVER_CSS。
//
// 乗せる・押すは本物のマウス (vitest.config.ts の mouseDown)。色の変化の途中を測らないよう、テーマの style で動きの時間を 0 にする。

import { describe, expect, it } from 'vitest';
import { commands, userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme, palettes, type ThemeName } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { flush, setupApp } from '../_helpers/dom.js';
import { contrast, layered } from '../_helpers/contrast.js';
import { parkPointer } from '../_helpers/pointer.js';

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    mouseDown: (selector: string, offsetX?: number, offsetY?: number) => Promise<void>;
    mouseUp: () => Promise<void>;
  }
}

injectStyles(document);

type Rgb = [number, number, number];
interface Look { bg: Rgb; ratio: number }

/** 主ボタンの [ふだん, 乗せた, 押した] の地の色と、文字とのコントラスト比 */
const threeStates = async (palette: ThemeName, vars: Record<string, string> = {}): Promise<[Look, Look, Look]> => {
  const el = setupApp();
  applyTheme(el, { palette, style: { ...vars, '--ric-duration': '0s' } });
  await parkPointer();
  createApp(el, {}, () => uiButton({ id: 'b', variant: 'primary' }, '保存'));
  await flush();
  const button = document.querySelector<HTMLElement>('#b')!;
  const look = (): Look => {
    expect(button.getAnimations(), '色の変化の途中を測らない').toEqual([]);
    const style = getComputedStyle(button);
    const bg = layered(style.backgroundColor);
    return { bg, ratio: contrast(layered(style.color), bg) };
  };
  expect(button.matches(':hover')).toBe(false);
  const rest = look();
  await userEvent.hover(button);
  expect([button.matches(':hover'), button.matches(':active')]).toEqual([true, false]);
  const hover = look();
  await commands.mouseDown('#b');
  try {
    expect(button.matches(':active')).toBe(true);
    return [rest, hover, look()];
  } finally {
    await commands.mouseUp();
  }
};
const distance = (a: Rgb, b: Rgb): number => Math.hypot(...a.map((v, i) => v - b[i]!));
const expectThreeColors = ([rest, hover, press]: Look[]): void => {
  // 0〜255 の 3 色の距離。文字と反対の色を混ぜるだけでは、黒い主ボタンがここで落ちる (黒に黒を混ぜても変わらない)
  expect(distance(rest!.bg, hover!.bg)).toBeGreaterThan(10);
  expect(distance(hover!.bg, press!.bg)).toBeGreaterThan(10);
  expect(distance(rest!.bg, press!.bg)).toBeGreaterThan(distance(rest!.bg, hover!.bg)); // 同じ向きに動く
};

describe('実ブラウザ: 主ボタンの 3 つの色 (2.0.0-alpha.57)', () => {
  it.each([...palettes])('%s: どの状態でも文字が 4.5:1 以上で、押すほど読みやすく、色が 3 段階に変わる', async (palette) => {
    const looks = await threeStates(palette);
    for (const { ratio } of looks) expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(looks[1].ratio).toBeGreaterThan(looks[0].ratio);
    expect(looks[2].ratio).toBeGreaterThan(looks[1].ratio);
    expectThreeColors(looks);
  });

  // 文字の白か黒は自動で選ばれる。黒・白・紺・ほぼ黒は文字との差が大きい側、灰と赤は小さい側
  it.each(['#000', '#fff', '#facc15', '#1e3a8a', '#808080', '#767676', '#dc2626', '#111827'])('強調の色 %s: どの状態でも 4.5:1 以上で、色が 3 段階に変わる', async (accent) => {
    const looks = await threeStates('light', { '--ric-color-accent': accent });
    for (const { ratio } of looks) expect(ratio).toBeGreaterThanOrEqual(4.5);
    expectThreeColors(looks);
  });

  it.each([
    ['#facc15', '#1e3a8a'],
    ['#1e3a8a', '#fde68a'],
    ['#f97316', '#fff'],
    ['#808080', '#0a3d0a'],
  ])('強調の色 %s に --ric-color-accent-fg: %s を書いても、文字の色との差で決まる (ふだんより読みにくくならない)', async (accent, fg) => {
    const looks = await threeStates('light', { '--ric-color-accent': accent, '--ric-color-accent-fg': fg });
    expect(looks[1].ratio).toBeGreaterThan(looks[0].ratio);
    expect(looks[2].ratio).toBeGreaterThan(looks[1].ratio);
    expectThreeColors(looks);
  });
});
