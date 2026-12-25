// 実ブラウザ: 使えない部品は、どれも同じ薄さ (opacity .45) と同じカーソル (not-allowed)。disabled を渡しても、
// 外の <fieldset disabled> で使えなくなっても同じ。スライダー (uiRange、uiColor の透明度) は <input> だけを薄くし、
// 横の値の文字は薄くしない (値は、使えないときも読む物)。

import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { uiButton } from '../../src/ui/button.js';
import { uiCheckbox } from '../../src/ui/checkbox.js';
import { uiColor } from '../../src/ui/color.js';
import { uiInput } from '../../src/ui/input.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { uiRange } from '../../src/ui/range.js';
import { uiSelect } from '../../src/ui/select.js';
import { uiTextarea } from '../../src/ui/textarea.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { setupApp } from '../_helpers/dom.js';

injectStyles(document);

const CONTROLS: [string, string][] = [
  ['ボタン', '.ric-button'],
  ['入力欄', '.ric-input'],
  ['select', '.ric-select'],
  ['textarea', '.ric-textarea'],
  ['スライダー', '.ric-range > input'],
  ['色', '.ric-color__picker'],
  ['透明度', '.ric-color__alpha'],
  ['チェックボックス', '.ric-checkbox'],
  ['ラジオ', '.ric-radio'],
];
const VALUES = ['.ric-range__value', '.ric-color__alpha-row > .ric-color__value'];

/** 部品を 1 つずつ描く。by: 何で使えなくするか */
const draw = (by: 'prop' | 'fieldset' | 'none'): HTMLElement => {
  const el = setupApp();
  const disabled = by === 'prop';
  createApp(el, {}, () => ({
    tag: 'fieldset',
    disabled: by === 'fieldset',
    children: [
      uiButton({ disabled }, 'ボタン'),
      uiInput({ disabled }),
      uiSelect({ disabled, options: ['a', 'b'], value: 'a' }),
      uiTextarea({ disabled }),
      uiRange({ disabled, value: 30 }),
      uiColor({ disabled, value: 'rgba(10,20,30,0.5)' }),
      uiCheckbox({ disabled }, 'チェック'),
      uiRadiobutton({ name: 'r', disabled, options: ['x', 'y'], value: 'y' }),
    ],
  }));
  return el;
};
const opacity = (el: HTMLElement, selector: string): string => getComputedStyle(el.querySelector(selector)!).opacity;

describe('実ブラウザ: 使えない部品の見え方', () => {
  for (const [how, by] of [['disabled を渡す', 'prop'], ['<fieldset disabled> の中', 'fieldset']] as const) {
    it(`どの部品も同じ薄さと同じカーソル。値の文字は薄くしない (${how})`, () => {
      const el = draw(by);
      const look = CONTROLS.map(([name, selector]) => [name, opacity(el, selector), getComputedStyle(el.querySelector(selector)!).cursor]);
      expect(look).toEqual(CONTROLS.map(([name]) => [name, '0.45', 'not-allowed']));
      expect(VALUES.map((selector) => opacity(el, selector))).toEqual(['1', '1']);
    });
  }

  // 2.0.0-alpha.60: 前は、<fieldset disabled> の中のチェックボックスとラジオだけが、使えるときと同じ見た目だった
  it('使えないチェックボックスとラジオは、マウスを乗せても地が出ない', async () => {
    for (const by of ['none', 'prop', 'fieldset'] as const) {
      const el = draw(by);
      for (const selector of ['.ric-checkbox', '.ric-radio']) {
        const label = el.querySelector<HTMLElement>(selector)!;
        label.style.transition = 'none';
        await userEvent.hover(label);
        expect([by, selector, getComputedStyle(label).backgroundColor === 'rgba(0, 0, 0, 0)']).toEqual([by, selector, by !== 'none']);
      }
      el.remove();
    }
  });

  // 行は部品の入れ物なので、中の部品が使えなくても、乗せたときの地はどの種類の行も出る
  it('調整パネルの無効の行は、どの種類も、乗せると地が出る', async () => {
    const data = { text: 'a', on: true, size: 5 };
    const el = setupApp();
    createApp(el, { panel: createUiTweakPanel({ data, keys: { text: { disabled: true }, on: { disabled: true }, size: { disabled: true, type: 'range' } } }) }, (s) => s.panel());
    for (const row of el.querySelectorAll<HTMLElement>('.ric-tweak-row')) {
      row.style.transition = 'none';
      await userEvent.hover(row);
      expect(getComputedStyle(row).backgroundColor, row.textContent!).not.toBe('rgba(0, 0, 0, 0)');
    }
    expect(el.querySelectorAll('.ric-tweak-row')).toHaveLength(3);
  });

  it('使える部品は薄くない', () => {
    const el = draw('none');
    expect(CONTROLS.map(([name, selector]) => [name, opacity(el, selector)])).toEqual(CONTROLS.map(([name]) => [name, '1']));
  });

  // 薄くする規則の強さは、どの部品もクラス 1 つ + :disabled。要素名を足すと、アプリの同じ形の規則が負ける
  it('あとに読むアプリの「クラス 1 つ + :disabled」の規則が勝つ', () => {
    const css = document.head.appendChild(document.createElement('style'));
    css.textContent = ['.ric-button', '.ric-input', '.ric-select', '.ric-textarea', '.ric-range > ', '.ric-color__picker', '.ric-color__alpha'].map((s) => `${s}:disabled`).join(', ') + ', .ric-checkbox--disabled, .ric-radio--disabled { opacity: .8; }';
    const el = draw('prop');
    const seen = CONTROLS.map(([name, selector]) => [name, opacity(el, selector)]);
    css.remove();
    expect(seen).toEqual(CONTROLS.map(([name]) => [name, '0.8']));
  });
});
