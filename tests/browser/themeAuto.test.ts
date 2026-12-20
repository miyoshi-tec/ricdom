// 実ブラウザ: パレット 'auto' は OS の明暗 (prefers-color-scheme) に従う (2.0.0-alpha.55、CSS の B 案、オーナー決定)。
//
// 'auto' は color-scheme: light dark を当てるだけで、色は light-dark() の既定値 (light と dark と同じ値) から決まる。
// OS の設定を変えると、描き直さずに (JavaScript を通さずに) その場で変わる。

import { afterEach, describe, expect, it } from 'vitest';
import { commands } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { createTheme } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { flush } from '../_helpers/dom.js';
import { layered } from '../_helpers/contrast.js';
import { parkPointer } from '../_helpers/pointer.js';

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    emulateColorScheme: (scheme: 'light' | 'dark' | null) => Promise<void>;
  }
}

injectStyles(document);

afterEach(async () => {
  await commands.emulateColorScheme(null);
});

// 同じページに light と dark のアプリを並べ、'auto' のアプリと色を比べる
const draw = async (): Promise<{ auto: HTMLElement; light: HTMLElement; dark: HTMLElement }> => {
  // マウスがボタンに乗っていると、乗せたときの地を測ってしまう (前のテストのポインタを退ける)
  await parkPointer();
  // setupApp は #app を 1 つ作る。ここでは 3 つ使うので自前で置く
  document.body.innerHTML = '<div id="auto"></div><div id="light"></div><div id="dark"></div>';
  const els = { auto: document.getElementById('auto')!, light: document.getElementById('light')!, dark: document.getElementById('dark')! };
  for (const palette of ['auto', 'light', 'dark'] as const) {
    createApp(els[palette], { theme: createTheme({ palette }) }, () => uiButton({ class: 'b' }, 'ボタン'));
  }
  await flush();
  return els;
};
const paint = (el: HTMLElement): string => `${layered(getComputedStyle(el).backgroundColor).join()} / ${getComputedStyle(el).color}`;
const buttonPaint = (el: HTMLElement): string => paint(el.querySelector('.b') as HTMLElement);

describe("実ブラウザ: パレット 'auto' (2.0.0-alpha.55)", () => {
  it('OS が明るい配色なら light と同じ色、暗い配色なら dark と同じ色', async () => {
    await commands.emulateColorScheme('light');
    let els = await draw();
    expect(els.auto.getAttribute('data-ricdom-theme')).toBe('auto');
    expect(paint(els.auto)).toBe(paint(els.light));
    expect(buttonPaint(els.auto)).toBe(buttonPaint(els.light));

    await commands.emulateColorScheme('dark');
    els = await draw();
    expect(paint(els.auto)).toBe(paint(els.dark));
    expect(buttonPaint(els.auto)).toBe(buttonPaint(els.dark));
    expect(paint(els.auto)).not.toBe(paint(els.light));
  });

  it('描いたあとで OS の配色を変えると、描き直さずにその場で変わる', async () => {
    await commands.emulateColorScheme('light');
    const els = await draw();
    const before = paint(els.auto);
    await commands.emulateColorScheme('dark');
    expect(paint(els.auto)).not.toBe(before);
    expect(paint(els.auto)).toBe(paint(els.dark));
  });
});
