// 実ブラウザ: 属性とイベントは操作する要素に、class・style・key・title は外の箱に付く (2.0.0-alpha.57。title は 2.0.0-alpha.58)。
// どの要素に付くかの表は tests/ui/attrTargets.test.ts。ここは、付いた結果としてブラウザがすることを見る:
// 読み上げの名前・<label for>・説明 (title) の出る範囲・文字を押したときの click の数・フォーカス。

import { describe, expect, it } from 'vitest';
import { page, userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import { bindCheckbox, bindRadiobutton, createUiTweakPanel, uiCheckbox, uiColor, uiRadiobutton, uiRange } from '../../src/ui/index.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { tags } from '../../src/tags.js';
import { flush, setupApp } from '../_helpers/dom.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';

injectStyles(document);
const { div, input, label, li, span } = tags;
const RGBA = 'rgba(1,2,3,0.5)';

describe('実ブラウザ: 読み上げの名前', () => {
  it('aria-label が欄の名前になる。radiobutton は、まとまりの名前になる', () => {
    const app = setupApp();
    createApp(app, { md: createUiMdEditor() }, (s) => [
      uiCheckbox({ 'aria-label': '通知' }),
      uiRange({ 'aria-label': '音量' }),
      uiColor({ value: RGBA, 'aria-label': '背景' }),
      s.md({ 'aria-label': '本文' }),
      uiRadiobutton({ name: 'k', options: ['a', 'b'], 'aria-label': '種類' }),
      span({ id: 'size' }, 'サイズ'),
      uiRadiobutton({ name: 'z', options: ['s', 'l'], 'aria-labelledby': 'size' }),
    ]);
    const named = (role: Parameters<typeof page.getByRole>[0], name: string): Element | null => page.getByRole(role, { name, exact: true }).query();
    expect(named('checkbox', '通知')).toBe(app.querySelector('.ric-checkbox input'));
    expect(named('slider', '音量')).toBe(app.querySelector('.ric-range input'));
    expect(named('slider', '背景 α')).toBe(app.querySelector('.ric-color__alpha'));
    expect(page.getByLabelText('背景', { exact: true }).query()).toBe(app.querySelector('.ric-color__picker'));
    expect(named('textbox', '本文')).toBe(app.querySelector('textarea'));
    expect(named('radiogroup', '種類')).toBe(app.querySelectorAll('.ric-radiogroup')[0]);
    expect(named('radiogroup', 'サイズ')).toBe(app.querySelectorAll('.ric-radiogroup')[1]);
  });

  // 文字の無い <label> の中の欄は、ブラウザが <label> の title を名前にする。alpha.57 では title が <input> に付き、名前が空だった。
  // 名前が 'T' になることは、ここでは見られない: getByRole の名前の計算は、文字の無い <label> の title を読まない (Chromium の
  // 本物の名前は、CDP の Accessibility.getFullAXTree で確かめた)。そこで、<label> に付くことだけを見る。
  it('文字の無い uiCheckbox: title は、名前の元になる <label> に付く。aria-label も渡せば、そちらが名前', () => {
    const app = setupApp();
    createApp(app, {}, () => [uiCheckbox({ title: 'T' }), uiCheckbox({ title: '説明', 'aria-label': 'A' })]);
    const [a, b] = app.querySelectorAll('input');
    expect(a!.labels![0]!.title).toBe('T');
    expect(page.getByRole('checkbox', { name: 'A', exact: true }).query()).toBe(b);
  });

  it('uiRadiobutton の選択肢の aria-label は、その欄の名前になる', () => {
    const app = setupApp();
    createApp(app, {}, () => uiRadiobutton({ name: 'k', 'aria-label': '並び', options: [{ value: 'l', label: '←', 'aria-label': '左' }, { value: 'r', label: '右' }] }));
    const named = (name: string): Element | null => page.getByRole('radio', { name, exact: true }).query();
    expect([named('左'), named('右')]).toEqual([...app.querySelectorAll('input')]);
  });

  it('tweakPanel のラジオの行は、名前の付いた group が 1 つだけで、押すと値が変わる', () => {
    const app = setupApp();
    const data = { mode: 'a' };
    createApp(app, { panel: createUiTweakPanel({ data, keys: { mode: { type: 'radiobutton', options: ['a', 'b'] } } }) }, (s) => s.panel());
    expect(page.getByRole('radiogroup').query()).toBe(null);
    expect(page.getByRole('group', { name: 'mode', exact: true }).query()).toBe(app.querySelector('fieldset'));
    app.querySelectorAll<HTMLElement>('.ric-radio__label')[1]!.click();
    expect(data.mode).toBe('b');
  });

  it('<label for> で指せる', () => {
    const app = setupApp();
    createApp(app, { md: createUiMdEditor() }, (s) => [
      ...['chk', 'vol', 'hex', 'rgba', 'md'].map((id) => label({ for: id }, id)),
      uiCheckbox({ id: 'chk' }),
      uiRange({ id: 'vol' }),
      uiColor({ id: 'hex' }),
      uiColor({ id: 'rgba', value: RGBA }),
      s.md({ id: 'md' }),
    ]);
    const labels = [...app.querySelectorAll<HTMLLabelElement>('label[for]')];
    // 属性の type で見る (この PC の WebKit は色の欄を持たず、プロパティの type は 'text' になる)
    expect(labels.map((l) => l.control?.getAttribute('type') ?? l.control?.tagName)).toEqual(['checkbox', 'range', 'color', 'color', 'TEXTAREA']);
    labels[0]!.click();
    expect(app.querySelector<HTMLInputElement>('#chk')!.checked).toBe(true);
  });
});

// 説明は、マウスの下の要素か、いちばん近い祖先の title が出る。alpha.57 では title が <input> に付き、文字とすき間では出なかった
describe('実ブラウザ: title の説明は、箱のどこでも出る', () => {
  it.each([
    ['uiCheckbox', () => uiCheckbox({ title: 'T' }, '同意する'), '.ric-checkbox'],
    ['uiRadiobutton の選択肢', () => uiRadiobutton({ name: 'k', options: [{ value: 'a', label: '方式A', title: 'T' }, 'b'] }), '.ric-radio'],
  ])('%s: 欄・すき間・文字の上', (_n, make, selector) => {
    const app = setupApp();
    createApp(app, {}, make);
    const box = app.querySelector(selector)!;
    const field = box.querySelector('input')!.getBoundingClientRect();
    const text = box.querySelector('span')!.getBoundingClientRect();
    expect(text.left).toBeGreaterThan(field.right); // すき間がある
    const y = text.top + text.height / 2;
    for (const x of [field.left + field.width / 2, (field.right + text.left) / 2, text.left + text.width / 2]) {
      expect(document.elementFromPoint(x, y)!.closest('[title]')).toBe(box);
    }
  });
});

describe('実ブラウザ: uiCheckbox の onclick', () => {
  // 同じ状態を、素の HTML でも作って比べる
  const KINDS = [
    ['素の <label><input>', (onclick: (ev: MouseEvent) => void) => label(input({ type: 'checkbox', onclick }), span('文字'))],
    ['uiCheckbox', (onclick: (ev: MouseEvent) => void) => uiCheckbox({ onclick }, '文字')],
    ['bindCheckbox', (onclick: (ev: MouseEvent) => void) => bindCheckbox({ on: false }, 'on', { onclick }, '文字')],
  ] as const;

  it.each(KINDS)('%s: 文字を押しても、欄を押しても、1 回だけ呼ばれる', (_n, make) => {
    const app = setupApp();
    let calls = 0;
    createApp(app, {}, () => make(() => { calls += 1; }));
    app.querySelector('span')!.click();
    expect(calls).toBe(1);
    app.querySelector('input')!.click();
    expect(calls).toBe(2);
  });

  // 文字を押すと、click は「文字 (label)」と「ブラウザが起こす、欄の click」の 2 つ。欄の onclick で止まるのは後の方だけ
  it.each(KINDS)('%s: onclick で stopPropagation すると、欄を押したときは行に届かず、文字を押したときは 1 回届く', (_n, make) => {
    const app = setupApp();
    let row = 0;
    createApp(app, {}, () => li({ onclick: () => { row += 1; } }, make((ev) => ev.stopPropagation())));
    app.querySelector('input')!.click();
    expect(row).toBe(0);
    app.querySelector('span')!.click();
    expect(row).toBe(1);
  });

  it.each(KINDS)('%s: 外を包んで止めれば、どこを押しても行に届かず、チェックは入る', (_n, make) => {
    const app = setupApp();
    let row = 0;
    createApp(app, {}, () => li({ onclick: () => { row += 1; } }, div({ onclick: (ev) => ev.stopPropagation() }, make(() => {}))));
    app.querySelector('span')!.click();
    expect(app.querySelector('input')!.checked).toBe(true);
    app.querySelector('input')!.click();
    expect(app.querySelector('input')!.checked).toBe(false);
    expect(row).toBe(0);
  });
});

describe('実ブラウザ: uiRadiobutton の on… は、操作した欄に来た物で 1 回ずつ', () => {
  const start = (draw: (on: object) => unknown) => {
    const app = setupApp();
    const seen: string[] = [];
    const on = Object.fromEntries(['focus', 'blur', 'click', 'change'].map((t) => [`on${t}`, (ev: Event) => seen.push(`${t} ${(ev.target as HTMLInputElement).value}`)]));
    createApp(app, {}, () => draw(on) as never);
    return { app, seen };
  };
  const KINDS: [string, (on: object) => unknown][] = [
    ['グループ', (on) => uiRadiobutton({ name: 'k', value: 'a', options: ['a', 'b'], ...on })],
    ['選択肢', (on) => uiRadiobutton({ name: 'k', value: 'a', options: [{ value: 'a', ...on }, { value: 'b', ...on }] })],
    ['bindRadiobutton', (on) => bindRadiobutton({ v: 'a' }, 'v', { options: ['a', 'b'], ...on })],
  ];

  it.each(KINDS)('%s: 文字を押す・欄を押す', async (_n, draw) => {
    for (const target of ['.ric-radio__label', 'input']) {
      const { app, seen } = start(draw);
      await userEvent.click(app.querySelectorAll(target)[1]!);
      expect(seen.filter((x) => !/focus|blur/.test(x))).toEqual(['click b', 'change b']);
      // WebKit は、マウスで押してもラジオにフォーカスを移さない (素の HTML と同じ)。移すときは 1 回
      expect(seen.filter((x) => /focus|blur/.test(x)).join()).toMatch(/^(focus b)?$/);
    }
  });

  it.each(KINDS)('%s: キーで動かす。フォーカスが来た欄と離れた欄の両方が分かる', async (_n, draw) => {
    await withWindowFocus(async () => {
      const { app, seen } = start(draw);
      const [a, b] = app.querySelectorAll('input');
      a!.focus();
      await userEvent.keyboard('{ArrowDown}');
      await flush();
      expect(document.activeElement).toBe(b);
      expect([...seen].sort()).toEqual(['blur a', 'change b', 'click b', 'focus a', 'focus b']);
      b!.blur();
      expect(seen.filter((x) => x === 'blur b').length).toBe(1);
    });
  });
});
