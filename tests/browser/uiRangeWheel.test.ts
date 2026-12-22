// 実ブラウザ: 使えない (disabled の) スライダーは、ホイールで動かず、ページのスクロールも止めない (2.0.0-alpha.56)。
// ブラウザは、disabled の input にも wheel を送る。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import type { RicNode } from '../../src/types.js';
import { bindRange } from '../../src/ui/bind.js';
import { uiRange } from '../../src/ui/range.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { setupApp } from '../_helpers/dom.js';

type S = { v: number };
const draws: [string, (s: S, disabled: boolean) => RicNode][] = [
  ['uiRange', (s, disabled) => uiRange({ value: s.v, disabled, oninput: (ev) => { s.v = Number((ev.target as HTMLInputElement).value); } })],
  ['bindRange', (s, disabled) => bindRange(s, 'v', { disabled })],
  ['<fieldset disabled> の中の bindRange', (s, disabled) => tags.fieldset({ disabled }, bindRange(s, 'v'))],
];
const wheel = (el: HTMLElement) => {
  const slider = el.querySelector('input[type="range"]') as HTMLInputElement;
  const ev = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
  slider.dispatchEvent(ev);
  return { value: slider.value, prevented: ev.defaultPrevented };
};

describe('実ブラウザ: スライダーの上のホイール', () => {
  for (const [name, draw] of draws) {
    it(`${name}: disabled なら動かない。使えるときは 1 段動く`, () => {
      for (const [disabled, value] of [[true, 5], [false, 6]] as const) {
        const el = setupApp();
        const app = createApp(el, { v: 5 }, (s) => draw(s, disabled));
        expect(wheel(el)).toEqual({ value: String(value), prevented: !disabled });
        expect(app.v).toBe(value);
        app.unmount();
      }
    });
  }

  // 値は、つまみ (欄) と state の両方で見る
  const step = (props: object, deltaY: number, deltaX = 0) => {
    const el = setupApp();
    const app = createApp(el, { v: 0, ...props }, (s) => bindRange(s, 'v', props as never));
    const slider = el.querySelector('input') as HTMLInputElement;
    const ev = new WheelEvent('wheel', { deltaX, deltaY, bubbles: true, cancelable: true });
    slider.dispatchEvent(ev);
    const got = { value: slider.value, state: app.v, prevented: ev.defaultPrevented };
    app.unmount();
    return got;
  };

  it('横のホイールでは動かず、ページのスクロールも止めない', () => {
    expect(step({ v: 5 }, 0, 100)).toEqual({ value: '5', state: 5, prevented: false });
  });

  it('細かい step でも 1 段ずつ動く (alpha.55 までは小数 6 桁に丸めて、別の値になった)', () => {
    expect(step({ v: 5e-7, min: 0, max: 1e-5, step: 1e-7 }, -100).state).toBeCloseTo(6e-7, 12);
    expect(step({ v: 0.2, min: 0, max: 1, step: 0.1 }, -100)).toMatchObject({ value: '0.3', state: 0.3 });
  });

  it('min / max の外へは出ない', () => {
    expect(step({ v: 95, step: 10, max: 100 }, -100)).toMatchObject({ value: '100', state: 100 });
    expect(step({ v: 0, step: 10 }, 100)).toMatchObject({ value: '0', state: 0 });
  });

  it('tweakPanel の range の行', () => {
    for (const [disabled, value] of [[true, 5], [false, 6]] as const) {
      const el = setupApp();
      const app = createApp(el, { d: { v: 5 }, p: createUiTweakPanel({ data: (s) => s.d, keys: { v: { type: 'range', disabled } } }) }, (s) => s.p());
      expect(wheel(el)).toEqual({ value: String(value), prevented: !disabled });
      expect(app.d.v).toBe(value);
      app.unmount();
    }
  });
});
