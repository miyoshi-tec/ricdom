// 属性とイベントは操作する要素に、class・style・key・title は外の箱に付く (2.0.0-alpha.57。title は 2.0.0-alpha.58)。
// 箱と操作する要素が同じ部品 (uiInput など) も、同じ表で見る。bind… と createUiMdEditor も同じ。
// 欄が複数の uiRadiobutton は、イベントはすべての欄に、属性は外の箱 (role="radiogroup") に付く。選択肢 1 つずつは uiCheckbox と同じ。
// uiSelect の選択肢に書いた物は、その <option> に付く (2.0.0-alpha.57。それまで value と label のほかは黙って捨てていた)。
// 読み上げの名前・<label for>・フォームの送信は、実ブラウザの tests/browser/attrTargets.test.ts。
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { flush, setupApp } from '../_helpers/dom.js';

type Any = any;
const state = (): Any => ({ on: false, n: 1, t: 'a', c: '#112233', md: createUiMdEditor(), tweak: ui.createUiTweakPanel() });

// [名前, 描く関数, 操作する要素, 外の箱]
const PARTS: [string, (s: Any, p: Any) => Any, string, string][] = [
  ['uiCheckbox', (_s, p) => ui.uiCheckbox(p, '同意'), 'input', '.ric-checkbox'],
  ['bindCheckbox', (s, p) => ui.bindCheckbox(s, 'on', p, '同意'), 'input', '.ric-checkbox'],
  ['uiRange', (_s, p) => ui.uiRange(p), 'input', '.ric-range'],
  ['bindRange', (s, p) => ui.bindRange(s, 'n', p), 'input', '.ric-range'],
  ['uiColor (hex)', (_s, p) => ui.uiColor(p), 'input', '.ric-color'],
  ['uiColor (rgba)', (_s, p) => ui.uiColor({ ...p, value: 'rgba(1,2,3,0.5)' }), 'input[type=color]', '.ric-color'],
  ['bindColor', (s, p) => ui.bindColor(s, 'c', p), 'input', '.ric-color'],
  ['createUiMdEditor', (s, p) => s.md(p), 'textarea', '.ric-md-editor'],
  ["createUiMdEditor (highlight: 'none')", (s, p) => s.md({ ...p, highlight: 'none' }), 'textarea', '.ric-md-editor'],
  ['createUiMdEditor (上限を超えた本文)', (s, p) => s.md({ ...p, value: 'abc', maxHighlightLength: 2 }), 'textarea', '.ric-md-editor'],
  ['uiInput', (_s, p) => ui.uiInput(p), 'input', '.ric-input'],
  ['uiTextarea', (_s, p) => ui.uiTextarea(p), 'textarea', '.ric-textarea'],
  ['uiSelect', (_s, p) => ui.uiSelect(p), 'select', '.ric-select'],
  ['uiButton', (_s, p) => ui.uiButton(p, 'x'), 'button', '.ric-button'],
];
// 選択肢の箱は、グループの箱の中にある (key は下の別のテスト)
const tweakRow = (type: string) => (s: Any, p: Any) => s.tweak({ data: { t: 'a' }, keys: { t: { type, options: [{ value: 'b', ...p }] } } });
const OPTIONS: typeof PARTS = [
  ['uiRadiobutton の選択肢', (_s, p) => ui.uiRadiobutton({ name: 'n', options: [{ value: 'a', ...p }] }), 'input', '.ric-radio'],
  ['bindRadiobutton の選択肢', (s, p) => ui.bindRadiobutton(s, 't', { options: [{ value: 'b', ...p }] }), 'input', '.ric-radio'],
  ['createUiTweakPanel の radiobutton の選択肢', tweakRow('radiobutton'), 'input', '.ric-radio'],
  ['uiSelect の選択肢', (_s, p) => ui.uiSelect({ options: [{ value: 'a', ...p }] }), 'option', 'option'],
  ['bindSelect の選択肢', (s, p) => ui.bindSelect(s, 't', { options: [{ value: 'b', ...p }] }), 'option', 'option'],
  ['createUiTweakPanel の select の選択肢', tweakRow('select'), 'option', 'option'],
];

const mount = (draw: (s: Any) => Any) => {
  const root = setupApp();
  const app = createApp('#app', state(), (s) => draw(s)) as Any;
  return { app, root };
};

describe('属性とイベントは操作する要素に、class・style・key・title は外の箱に', () => {
  it.each([...PARTS, ...OPTIONS])('%s: 属性', (_n, draw, field, box) => {
    const { app, root } = mount((s) => draw(s, { id: 'x', title: 't', 'aria-label': '名前', 'data-k': 'v', tabindex: 3, autofocus: true, required: true, ref: 'r', class: 'c', style: { width: '9px' } }));
    const f = root.querySelector(field)!;
    const b = root.querySelector<HTMLElement>(box)!;
    expect(b.parentElement!.matches('#app, .ric-radiogroup, select')).toBe(true); // 外の箱
    expect(['id', 'aria-label', 'data-k', 'tabindex', 'autofocus', 'required'].map((n) => f.getAttribute(n))).toEqual(['x', '名前', 'v', '3', '', '']);
    expect(app.refs.get('r')).toBe(f);
    expect([...root.querySelectorAll('[title]')]).toEqual([b]); // 箱だけ (同じ説明を 2 か所に付けない)
    expect(b.title).toBe('t');
    expect(b.classList.contains('c')).toBe(true);
    expect(b.style.width).toBe('9px');
    if (f === b) return;
    expect(['id', 'aria-label', 'data-k', 'tabindex', 'autofocus', 'required', 'data-ricdom-ref'].filter((n) => b.hasAttribute(n))).toEqual([]);
    expect(f.classList.contains('c')).toBe(false);
    expect((f as HTMLElement).style.width).toBe('');
  });

  it.each([...PARTS, ...OPTIONS])('%s: title を渡さなければ、どこにも title が付かない', (_n, draw) => {
    expect(mount((s) => draw(s, {})).root.querySelector('[title]')).toBe(null);
  });

  it.each([...PARTS, ...OPTIONS])('%s: イベントは、操作する要素に来た物で 1 回ずつ呼ばれる', (_n, draw, field) => {
    const on = Object.fromEntries(['focus', 'blur', 'keydown', 'click', 'wheel', 'input', 'change'].map((t) => [`on${t}`, vi.fn()]));
    const { root } = mount((s) => draw(s, on));
    const f = root.querySelector<HTMLInputElement>(field)!;
    for (const type of ['focus', 'blur']) f.dispatchEvent(new FocusEvent(type));
    f.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    // 横のホイール: uiRange は値を変えない (縦のホイールは range.test.ts)
    for (const type of ['wheel', 'input', 'change']) f.dispatchEvent(new Event(type, { bubbles: true }));
    f.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    // チェックボックスとラジオの click は、ブラウザが input と change も起こす
    const twice = f.type === 'checkbox' || f.type === 'radio' ? 2 : 1;
    expect(Object.fromEntries(Object.entries(on).map(([k, fn]) => [k, fn.mock.calls.length]))).toEqual({
      onfocus: 1, onblur: 1, onkeydown: 1, onclick: 1, onwheel: 1, oninput: twice, onchange: twice,
    });
  });

  it.each(PARTS)('%s: key は並びの目印なので外の箱。並べ替えると、要素ごと動く', async (_n, draw, field) => {
    const root = setupApp();
    const app = createApp('#app', { ...state(), list: ['a', 'b'] }, (s: Any) => s.list.map((k: string) => draw(s, { key: k, id: k }))) as Any;
    const a = root.querySelector(`${field}#a`);
    app.list = ['b', 'a'];
    await flush();
    expect(root.querySelector(`${field}#a`)).toBe(a);
    expect([...root.querySelectorAll('#a, #b')].map((e) => e.id)).toEqual(['b', 'a']);
  });
});

describe('name とフォームの値', () => {
  const sent = (draw: (s: Any) => Any): [string, unknown][] => {
    const root = setupApp();
    createApp('#app', state(), (s) => ({ tag: 'form', children: [draw(s)] }));
    return [...new FormData(root.querySelector('form')!).entries()];
  };

  it('uiCheckbox・uiRange・uiColor・createUiMdEditor に name を渡すと、値が送られる', () => {
    expect(sent(() => [ui.uiCheckbox({ name: 'a', checked: true }), ui.uiCheckbox({ name: 'b', value: 'yes', checked: true }), ui.uiCheckbox({ name: 'c' })])).toEqual([['a', 'on'], ['b', 'yes']]);
    expect(sent(() => ui.uiRange({ name: 'v', value: 40 }))).toEqual([['v', '40']]);
    expect(sent(() => ui.uiColor({ name: 'c', value: '#112233' }))).toEqual([['c', '#112233']]);
    expect(sent((s) => s.md({ name: 'body', value: '# a' }))).toEqual([['body', '# a']]);
  });

  it('bindCheckbox の value は、フォームで送る値。使わない指定として知らせない', () => {
    expect(sent((s) => { s.on = true; return ui.bindCheckbox(s, 'on', { name: 'a', value: 'yes' }); })).toEqual([['a', 'yes']]);
  });

  it('uiColor (rgba): 送られるのは 1 つで、渡した value と同じ rgba(…)。disabled なら送られない', () => {
    const value = 'rgba(1,2,3,0.5)';
    expect(sent(() => ui.uiColor({ name: 'c', value }))).toEqual([['c', value]]);
    expect(sent(() => ui.uiColor({ name: 'c', value, disabled: true }))).toEqual([]);
    expect(sent(() => ui.uiColor({ value }))).toEqual([]);
  });

  it('uiColor (rgba): form (離れたフォームの id) も効く', () => {
    const root = setupApp();
    createApp('#app', {}, () => [{ tag: 'form', id: 'f' }, ui.uiColor({ name: 'c', form: 'f', value: 'rgba(1,2,3,0.5)' })]);
    expect([...new FormData(root.querySelector('form')!).entries()]).toEqual([['c', 'rgba(1,2,3,0.5)']]);
  });
});

describe('uiColor (rgba) の 2 つの欄', () => {
  const mountRgba = (props: Any) => {
    const { root } = mount(() => ui.uiColor({ value: 'rgba(1,2,3,0.5)', ...props }));
    return { color: root.querySelector<HTMLInputElement>('[type=color]')!, alpha: root.querySelector<HTMLInputElement>('[type=range]')! };
  };

  it('イベントは両方の欄で受ける。id などの属性は色の欄だけ', () => {
    const on = { onfocus: vi.fn(), onblur: vi.fn(), onkeydown: vi.fn() };
    const { alpha } = mountRgba({ ...on, id: 'x' });
    for (const [name, fn] of Object.entries(on)) {
      alpha.dispatchEvent(new Event(name.slice(2)));
      expect(fn).toHaveBeenCalledTimes(1);
    }
    expect(alpha.id).toBe('');
  });

  it.each(['input', 'change'])('on%s: どちらの欄を動かしても、受け取るのは色全体の rgba(…) と name', (type) => {
    const seen: unknown[] = [];
    const { color, alpha } = mountRgba({ name: 'c', [`on${type}`]: (ev: Any) => seen.push([ev.target.name, ev.target.value]) });
    color.value = '#0a141e';
    color.dispatchEvent(new Event(type));
    alpha.value = '0.8';
    alpha.dispatchEvent(new Event(type));
    expect(seen).toEqual([['c', 'rgba(10,20,30,0.5)'], ['c', 'rgba(1,2,3,0.8)']]);
  });

  it('透明度の欄にも読み上げの名前がある', () => {
    expect(mountRgba({}).alpha.getAttribute('aria-label')).toBe('α');
    expect(mountRgba({ 'aria-label': '背景' }).alpha.getAttribute('aria-label')).toBe('背景 α');
  });
});

describe('uiRadiobutton: 欄が複数なので、イベントはすべての欄に、属性は外の箱に', () => {
  it('role="radiogroup" の箱に、id・aria-*・title が付く。name・disabled は欄に付く', () => {
    const { root } = mount(() => ui.uiRadiobutton({ name: 'n', options: ['a', 'b'], id: 'x', 'aria-label': '種類', title: 't', disabled: true }));
    const box = root.firstElementChild!;
    expect(['role', 'id', 'aria-label', 'title', 'name', 'disabled'].map((n) => box.getAttribute(n))).toEqual(['radiogroup', 'x', '種類', 't', null, null]);
    const fields = [...root.querySelectorAll('input')];
    expect(fields.map((f) => [f.name, f.disabled])).toEqual([['n', true], ['n', true]]);
  });

  it.each([
    ['uiRadiobutton', (p: Any) => ui.uiRadiobutton({ name: 'n', options: ['a', 'b'], ...p })],
    ['bindRadiobutton', (p: Any) => ui.bindRadiobutton({ v: 'a' }, 'v', { options: ['a', 'b'], ...p })],
  ])('%s: on… は、どの欄に来た物でも 1 回ずつ呼ばれ、target はその欄', (_n, draw) => {
    const seen: string[] = [];
    const types = ['focus', 'blur', 'keydown', 'wheel', 'input', 'change', 'click'];
    const { root } = mount(() => draw(Object.fromEntries(types.map((t) => [`on${t}`, (ev: Event) => seen.push(`${ev.type} ${(ev.target as HTMLInputElement).value}`)]))));
    for (const f of root.querySelectorAll('input')) {
      f.checked = true; // click で input と change が重ねて起きないように
      for (const t of types) f.dispatchEvent(new Event(t, { bubbles: !/focus|blur/.test(t) }));
    }
    expect(seen).toEqual(['a', 'b'].flatMap((v) => types.map((t) => `${t} ${v}`)));
  });

  // 選択肢の関数が呼ばれた時点で、bindRadiobutton の state は新しい値になっている
  it('グループの on… と選択肢の on… は両方呼ばれる。グループ → 選択肢の順', () => {
    const seen: unknown[] = [];
    const s = { v: 'a' };
    const log = (who: string) => (ev: Event) => seen.push([who, ev.type, s.v]);
    const { root } = mount(() => ui.bindRadiobutton(s, 'v', {
      onclick: log('グループ'), onchange: log('グループ'),
      options: ['a', { value: 'b', onclick: log('b'), onchange: log('b'), onfocus: log('b'), onblur: null }],
    }));
    const b = root.querySelectorAll('input')[1]!;
    b.dispatchEvent(new Event('focus'));
    b.dispatchEvent(new Event('blur'));
    b.click();
    expect(seen).toEqual([['b', 'focus', 'a'], ['グループ', 'click', 'a'], ['b', 'click', 'a'], ['グループ', 'change', 'b'], ['b', 'change', 'b']]);
  });

  it('選択肢ごとの disabled: その欄だけ押せず、見た目の class も付く。グループの disabled は全部', () => {
    const draw = (disabled: boolean) => {
      const { root } = mount(() => ui.uiRadiobutton({ name: 'n', disabled, options: ['a', { value: 'b', disabled: true }, { value: 'c', disabled: false }] }));
      return [...root.querySelectorAll('label')].map((l) => [l.className, l.querySelector('input')!.disabled]);
    };
    const [on, off] = [['ric-radio', false], ['ric-radio ric-radio--disabled', true]];
    expect(draw(false)).toEqual([on, off, on]);
    expect(draw(true)).toEqual([off, off, off]);
  });

  it('選択肢の key は label に付き、並べ替えると要素ごと動く', async () => {
    const root = setupApp();
    const app = createApp('#app', { list: ['a', 'b'] }, (s: Any) => ui.uiRadiobutton({ name: 'n', options: s.list.map((k: string) => ({ value: k, key: k })) })) as Any;
    const [a] = root.querySelectorAll('input');
    app.list = ['b', 'a'];
    await flush();
    expect([...root.querySelectorAll('input')].map((f) => f.value)).toEqual(['b', 'a']);
    expect(root.querySelectorAll('input')[1]).toBe(a);
  });
});

describe('uiSelect の選択肢ごとの指定', () => {
  const draw = (draws: () => Any): HTMLOptionElement[] => {
    mount(draws);
    return [...document.querySelectorAll('option')];
  };

  it('disabled・title・class・data-* が <option> に付く。書かない選択肢と、文字だけの選択肢には何も付かない', () => {
    const options = draw(() => ui.uiSelect({ value: 'a', options: ['a', { value: 'b', label: 'B', disabled: true, title: '在庫なし', class: ['x', false], 'data-k': 1 }, { value: 'c' }] }));
    expect(options.map((o) => [o.text, Object.fromEntries([...o.attributes].map((x) => [x.name, x.value]))])).toEqual([
      ['a', { value: 'a' }],
      ['B', { value: 'b', disabled: '', title: '在庫なし', class: 'x', 'data-k': '1' }],
      ['c', { value: 'c' }],
    ]);
  });

  it('placeholder の選択肢は変わらない (先頭、空の値、選べない)', () => {
    const [first] = draw(() => ui.uiSelect({ placeholder: '選ぶ', options: [{ value: 'a', title: 't' }] }));
    expect(first!.outerHTML).toBe('<option value="" disabled="">選ぶ</option>');
    expect(first!.selected).toBe(true);
  });

  it('選ばれている値は、uiSelect の value が決める (選択肢に selected を書いても、value が勝つ)', () => {
    const [a, b] = draw(() => ui.uiSelect({ value: 'a', options: ['a', { value: 'b', selected: true } as Any] }));
    expect([a!.selected, b!.selected]).toEqual([true, false]);
  });

  it('key を渡すと、並べ替えで要素ごと動く', async () => {
    const root = setupApp();
    const app = createApp('#app', { list: ['a', 'b'] }, (s: Any) => ui.uiSelect({ value: 'a', options: s.list.map((k: string) => ({ value: k, key: k })) })) as Any;
    const [a] = root.querySelectorAll('option');
    app.list = ['b', 'a'];
    await flush();
    expect(root.querySelectorAll('option')[1]).toBe(a);
    expect(root.querySelector('select')!.value).toBe('a');
  });
});

it('型: 操作する要素の属性を書ける。type は部品が決める', () => {
  void (() => {
    ui.uiCheckbox({ required: true, name: 'a', value: 'yes', 'data-x': 1 }, 'x');
    ui.uiRange({ name: 'v', required: true, 'aria-label': 'x', onblur: () => {} });
    ui.uiColor({ name: 'c', form: 'f' });
    ui.uiRadiobutton({ name: 'n', onfocus: () => {}, options: [{ value: 'a', disabled: true, required: true, 'data-x': 1, onclick: () => {} }] });
    // @ts-expect-error name はグループに渡す
    ui.uiRadiobutton({ name: 'n', options: [{ value: 'a', name: 'm' }] });
    // @ts-expect-error 選ばれている値は、グループの value で渡す
    ui.uiRadiobutton({ name: 'n', options: [{ value: 'a', checked: true }] });
    ui.uiSelect({ options: [{ value: 'a', label: 1, disabled: true, title: 't', class: ['x'], 'data-x': 1, onclick: () => {} }] });
    ui.bindSelect({ v: 'a' }, 'v', { options: [{ value: 'a', disabled: true }] });
    ui.createUiTweakPanel({ data: { v: 'a' }, keys: { v: { type: 'select', options: [{ value: 'a', disabled: true }] } } });
    // @ts-expect-error 選ばれている値は、uiSelect の value で渡す
    ui.uiSelect({ options: [{ value: 'a', selected: true }] });
    // @ts-expect-error 知らない名前
    ui.uiSelect({ options: [{ value: 'a', dsabled: true }] });
    // @ts-expect-error type は部品が決める
    ui.uiCheckbox({ type: 'radio' }, 'x');
    // @ts-expect-error 知らない名前
    ui.uiRange({ nme: 'v' });
  });
});
