// createUiTweakPanel の number 行: 画面の数と data の数が食い違わないこと (2.0.0-alpha.56)。
//
// 設計や計算のアプリでは、入力した数が黙って変わるのは重大な不具合になる。決まりは 2 つ:
//   1. data が変わるのは、利用者が打ったとき (と、打った数を min / max に収めるとき) だけ。触っただけでは変わらない。
//   2. 欄を離れたら、欄の文字は data の値になる。
// 本物のキーの入力と、ウィンドウを離れる動きは tests/browser/uiTweakPanelNumber.test.ts。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiTweakPanel, type TweakKeyOverride } from '../../src/ui/tweakPanel.js';
import { setupApp } from '../_helpers/dom.js';

// 行を 1 つ描く。type() は打つ (欄の文字を変えて input を送る)、leave() は離れる
const mountRow = (value: unknown, override: TweakKeyOverride = {}) => {
  const el = setupApp();
  const app = createApp(el, { d: { v: value } as Record<string, unknown>, p: createUiTweakPanel({ data: (s) => s.d, keys: { v: { type: 'number', ...override } } }) }, (s) => s.p());
  const field = el.querySelector('input') as HTMLInputElement;
  const type = (text: string): void => {
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  field.focus();
  expect(document.activeElement).toBe(field);
  return { app, field, type, leave: () => field.blur(), data: () => app.d.v };
};

describe('number 行: 触っただけの欄は、値を変えない', () => {
  it.each([undefined, null, NaN, Infinity, 'abc', ''])('%s は空の欄のままで、data も変わらない (min があっても)', (value) => {
    const row = mountRow(value, { min: 10 });
    expect(row.field.value).toBe('');
    row.leave();
    row.app.renderNow();
    expect(row.data()).toBe(value);
    expect(row.field.value).toBe('');
  });

  it('アプリが入れた min / max の外の値は、触って離れても、そのまま', () => {
    const row = mountRow(999, { max: 100 });
    row.leave();
    expect([row.data(), row.field.value]).toEqual([999, '999']);
  });

  it('文字列の数は、文字列のまま', () => {
    const row = mountRow('12', { min: 10 });
    row.leave();
    expect([row.data(), row.field.value]).toEqual(['12', '12']);
  });
});

describe('number 行: 離れたら、欄の文字は data の値になる', () => {
  it('描き直しの前に離れても、打った数を max に収める', () => {
    const row = mountRow(10, { max: 10 });
    row.type('999');
    row.leave(); // 描き直しは次のフレームなので、ここまで一度も描いていない
    expect([row.data(), row.field.value]).toEqual([10, '10']);
  });

  it('描き直しの前に「5」と打って消して離れると、欄は 5 (data と同じ)', () => {
    const row = mountRow(10);
    row.type('5');
    row.type('');
    row.leave();
    expect([row.data(), row.field.value]).toEqual([5, '5']);
  });

  it('触っている間にアプリが値を変えたら、離れたときに古い数で上書きしない', () => {
    const row = mountRow(5);
    row.app.d.v = 7;
    row.app.renderNow();
    expect(row.field.value).toBe('5'); // フォーカスがある間は書き換えない (編集中ガード)
    row.leave();
    expect([row.data(), row.field.value]).toEqual([7, '7']);
  });

  it('打ったあとにアプリが値を変えたら、アプリの値が残る (ほかの入力の部品と同じ)', () => {
    const row = mountRow(5);
    row.type('6');
    row.app.d.v = 7;
    row.app.renderNow();
    row.leave();
    expect([row.data(), row.field.value]).toEqual([7, '7']);
  });

  it('set の無い計算値の行に打った字は、離れると計算値に戻る。min / max にも収めない', () => {
    const row = mountRow(0, { get: () => 200, max: 100 });
    row.type('99');
    row.leave();
    expect([row.data(), row.field.value]).toEqual([0, '200']);
  });

  it('set が値を丸めたら、丸めた値が出る', () => {
    let kept = 10;
    const row = mountRow(0, { get: () => kept, set: (v) => { kept = Math.round((v as number) / 10) * 10; } });
    row.type('42');
    row.leave();
    expect([kept, row.field.value]).toEqual([40, '40']);
  });

  it('打った数を、片方だけの min / max に収める', () => {
    const low = mountRow(30, { min: 10 });
    low.type('1');
    low.app.renderNow();
    low.leave();
    expect([low.data(), low.field.value]).toEqual([10, '10']);
  });

  it('桁の多い数・指数・-0 は、data と欄が同じ数になる', () => {
    for (const [text, value, shown] of [['1e-7', 1e-7, '1e-7'], ['1e21', 1e21, '1e+21'], ['0.12345678901234567890', 0.12345678901234568, '0.12345678901234568'], ['-0', 0, '0'], ['-0.5', -0.5, '-0.5']] as const) {
      const row = mountRow(3);
      row.type(text);
      row.leave();
      expect(row.data()).toBe(value); // toBe は -0 と 0 を区別する
      expect(row.field.value).toBe(shown);
    }
  });
});

describe('number 行: ウィンドウを離れたまま、欄が無くなる', () => {
  // ウィンドウを離れたときの形 (activeElement はそのままで blur だけ起きる)
  const leaveWindow = (field: HTMLElement): void => void field.dispatchEvent(new FocusEvent('blur'));

  it('unmount しても例外は出ず、打った数が data に残る', () => {
    const row = mountRow(3);
    row.type('1.5');
    leaveWindow(row.field);
    row.app.unmount();
    expect(row.data()).toBe(1.5);
  });

  it('行が消えて、また出ると、data の値が出る', () => {
    const el = setupApp();
    const app = createApp(el, { d: { v: 3 }, show: true, p: createUiTweakPanel({ data: (s) => s.d, keys: (s) => ({ v: s.show && {} }) }) }, (s) => s.p());
    const field = el.querySelector('input') as HTMLInputElement;
    field.focus();
    field.value = '4';
    field.dispatchEvent(new Event('input'));
    field.value = '';
    leaveWindow(field);
    app.show = false;
    app.renderNow();
    expect(el.querySelector('input')).toBeNull();
    app.show = true;
    app.renderNow();
    expect([app.d.v, el.querySelector('input')!.value]).toEqual([4, '4']);
  });
});
