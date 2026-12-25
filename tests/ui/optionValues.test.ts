// 選択肢の value (2.0.0-alpha.60、第 4 回の AI の実験の報告): 選ぶと、選択肢に書いた value がそのまま state に入る。
// 規則は bindSelect・bindRadiobutton・調整パネルの select / radiobutton の行で同じ。DOM の value は必ず文字列なので、
// 前は数の選択肢を選ぶと state が文字列に変わり (`s.size + 1` が '121')、[8, 10] と書いた選択肢は「undefined」と出ていた。

import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { bindRadiobutton, bindSelect } from '../../src/ui/bind.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { uiSelect } from '../../src/ui/select.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';

type Loose = (...args: any[]) => any;
const texts = (root: ParentNode, selector: string): string[] => [...root.querySelectorAll(selector)].map((el) => el.textContent ?? '');
const choose = (root: ParentNode, value: string): void => {
  const select = root.querySelector('select')!;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
};
const press = (root: ParentNode, index: number): void => root.querySelectorAll<HTMLInputElement>('input[type=radio]')[index]!.click();

describe('選択肢に数を書く', () => {
  it('uiSelect と uiRadiobutton: 数だけを並べると、その数が表示と値になる', () => {
    const root = setupApp();
    createApp(root, {}, () => [uiSelect({ value: 10, options: [8, 10] }), uiRadiobutton({ name: 'n', value: 10, options: [8, 10] })]);
    expect(texts(root, 'option')).toEqual(['8', '10']);
    expect(root.querySelector('select')!.value).toBe('10');
    expect(texts(root, '.ric-radio')).toEqual(['8', '10']);
    expect([...root.querySelectorAll<HTMLInputElement>('input')].map((el) => el.checked)).toEqual([false, true]);
  });

  it.each([
    ['数だけの並び', [8, 10, 12]],
    ['{ value, label }', [{ value: 8, label: '小' }, { value: 10, label: '中' }, { value: 12, label: '大' }]],
  ])('bindSelect と bindRadiobutton: state は数のまま (%s)', async (_name, options) => {
    const root = setupApp();
    const app = createApp(root, { a: 10, b: 10 }, (s) => [(bindSelect as Loose)(s, 'a', { options }), (bindRadiobutton as Loose)(s, 'b', { options })]);
    choose(root, '12');
    press(root, 0);
    expect([app.a, app.b]).toEqual([12, 8]);
    await flush();
    expect(root.querySelector('select')!.value).toBe('12');
    expect([...root.querySelectorAll<HTMLInputElement>('input')].map((el) => el.checked)).toEqual([true, false, false]);
  });

  it('0・負の数・小数と、真偽の値も、書いたまま入る', () => {
    const root = setupApp();
    const app = createApp(root, { n: 1 as number, on: true as boolean }, (s) => [
      bindSelect(s, 'n', { options: [-1, 0, 0.1] }),
      bindRadiobutton(s, 'on', { options: [{ value: true, label: 'あり' }, { value: false, label: 'なし' }] }),
    ]);
    for (const n of [0, -1, 0.1]) {
      choose(root, String(n));
      expect(app.n).toBe(n);
    }
    press(root, 1);
    expect(app.on).toBe(false);
  });

  it('渡した onchange が呼ばれた時点で、state は数になっている', () => {
    const root = setupApp();
    const seen: unknown[] = [];
    const app = createApp(root, { a: 8, b: 8 }, (s) => [
      bindSelect(s, 'a', { options: [8, 10], onchange: () => seen.push(app.a) }),
      bindRadiobutton(s, 'b', { options: [8, 10], onchange: () => seen.push(app.b) }),
    ]);
    choose(root, '10');
    press(root, 1);
    expect(seen).toEqual([10, 10]);
  });

  it('placeholder: 数の state が null の間は何も選ばれず、選ぶと数が入る', () => {
    const root = setupApp();
    const app = createApp(root, { size: null as number | null }, (s) => bindSelect(s, 'size', { placeholder: '選ぶ', options: [8, 10] }));
    expect(root.querySelector('select')!.selectedIndex).toBe(0);
    choose(root, '8');
    expect(app.size).toBe(8);
  });

  it('uiSelect の value が null のときも、省略したときと同じ (placeholder が出る)', () => {
    const root = setupApp();
    createApp(root, {}, () => uiSelect({ value: null, placeholder: '選ぶ', options: [8] }));
    expect(root.querySelector('select')!.selectedIndex).toBe(0);
  });

  it('文字列の選択肢は、今までどおり文字列 (数に見える文字も数にしない)', () => {
    const root = setupApp();
    const app = createApp(root, { a: '5', b: '5' }, (s) => [bindSelect(s, 'a', { options: ['5', '0.1'] }), bindRadiobutton(s, 'b', { options: ['5', '0.1'] })]);
    choose(root, '0.1');
    press(root, 1);
    expect([app.a, app.b]).toEqual(['0.1', '0.1']);
  });
});

describe('調整パネルの select と radiobutton の行も同じ', () => {
  const panel = (options: unknown[], data: Record<string, unknown>): { root: HTMLElement; data: Record<string, unknown> } => {
    const root = setupApp();
    const keys = { a: { type: 'select', options }, b: { type: 'radiobutton', options } };
    createApp(root, { tweak: createUiTweakPanel({ data: data as any, keys: keys as any }) }, (s) => s.tweak());
    return { root, data };
  };

  it('数', () => {
    const { root, data } = panel([8, 10], { a: 8, b: 8 });
    choose(root, '10');
    press(root, 1);
    expect(data).toEqual({ a: 10, b: 10 });
  });

  it('真偽の値', () => {
    const { root, data } = panel([{ value: true, label: 'あり' }, { value: false, label: 'なし' }], { a: true, b: true });
    choose(root, 'false');
    press(root, 1);
    expect(data).toEqual({ a: false, b: false });
  });

  // 前は radiobutton の行だけ、'true' と 'false' を真偽の値に変えていた。書いた物がそのまま入る規則にそろえる
  it("文字列の 'true' と 'false' は、文字列のまま", () => {
    const { root, data } = panel(['true', 'false'], { a: 'true', b: 'true' });
    choose(root, 'false');
    press(root, 1);
    expect(data).toEqual({ a: 'false', b: 'false' });
  });
});

// state の値と選択肢の値の種類が違うと、最初の表示は合うのに、選んだあとで state の種類が変わる。描いた時点で知らせる
describe('開発用の知らせ: state と選択肢で、値の種類が違う', () => {
  let warn: ReturnType<typeof captureConsole>;
  afterEach(() => warn.restore());

  it('数の state に文字列の選択肢を渡すと、直し方を 1 回だけ知らせる', async () => {
    warn = captureConsole('warn');
    const root = setupApp();
    const app = createApp(root, { size: 8, n: 0 }, (s) => [(bindSelect as Loose)(s, 'size', { options: ['8', '10'] }), String(s.n)]);
    app.n = 1;
    await flush();
    expect(warn.messages()).toEqual([
      'ricdom: bindSelect(s, \'size\'): the state holds the number 8, but the option is the string "8". A choice puts the value of the option into the state as it is. Write the options as numbers: [8, …] or { value: 8, label: … }.',
    ]);
  });

  it('真偽の値と、調整パネルの行', () => {
    warn = captureConsole('warn');
    const root = setupApp();
    const data = { on: true };
    createApp(root, { tweak: createUiTweakPanel({ data, keys: { on: { type: 'radiobutton', options: ['true', 'false'] } } }) }, (s) => s.tweak());
    expect(warn.messages()).toHaveLength(1);
    expect(warn.said('the state holds the boolean true, but the option is the string "true"')).toBe(true);
    expect(warn.said('{ value: true, label: … }')).toBe(true);
  });

  it('値がまだ無い・選択肢に無い・種類が同じなら、黙っている', () => {
    warn = captureConsole('warn');
    const root = setupApp();
    createApp(root, { a: null, b: 3, c: 'x', d: 8 }, (s) => [
      (bindSelect as Loose)(s, 'a', { options: ['8', '10'] }),
      (bindSelect as Loose)(s, 'b', { options: ['8', '10'] }),
      (bindSelect as Loose)(s, 'c', { options: ['x', 'y'] }),
      (bindSelect as Loose)(s, 'd', { options: [8, 10] }),
    ]);
    expect(warn.messages()).toEqual([]);
  });
});
