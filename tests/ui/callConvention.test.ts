// 部品の呼び方 (2.0.0-alpha.42、設計書 §65): どの部品も f(props?, ...children)。
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectTypeOf } from 'expect-type';
import { createApp } from '../../src/app.js';
import * as ui from '../../src/ui/index.js';
import { createMdEditor } from '../../src/mdEditor/index.js';
import { flush, setupApp } from '../_helpers/dom.js';
import type { RicNode } from '../../src/types.js';

type AnyFn = (...args: unknown[]) => unknown;
const { uiButton, uiCheckbox, uiCodePre, uiCol, uiGrid, uiMdPre, uiPanel, uiProgress, uiRow, uiText } = ui;

describe('子を取る、状態を持たない部品', () => {
  const parts = { uiButton, uiCheckbox, uiCodePre, uiCol, uiGrid, uiMdPre, uiPanel, uiProgress, uiRow, uiText } as unknown as Record<string, AnyFn>;

  it.each(Object.keys(parts))('%s: props の省略・子の配列・props の中の children が、どれも同じ結果になる', (name) => {
    const f = parts[name]!;
    const expected = f({}, 'abc');
    expect(JSON.stringify(expected)).toContain('abc');
    expect(f('abc')).toEqual(expected);
    expect(f(['abc'])).toEqual(expected);
    expect(f({ children: ['abc'] })).toEqual(expected); // 型では書けない。JavaScript や変数から来ても消えない
    expect(f({ children: 'abc' })).toEqual(expected);
  });

  it.each(Object.keys(parts))('%s: 子が見えない値だけなら、子が無いときと同じ', (name) => {
    const f = parts[name]!;
    const expected = f({});
    for (const empty of [undefined, null, false, [null]]) expect(f({}, empty)).toEqual(expected);
    expect(f(undefined)).toEqual(expected);
    expect(f({ children: null })).toEqual(expected);
  });

  it('bindCheckbox: s と key の後ろが (props?, ...children)', () => {
    const s = { agree: true };
    const html = (n: RicNode): string => JSON.stringify(n);
    expect(html(ui.bindCheckbox(s, 'agree', '同意する'))).toBe(html(ui.bindCheckbox(s, 'agree', {}, '同意する')));
    expect(html(ui.bindCheckbox(s, 'agree', { class: 'x' }, '同意する'))).toContain('同意する');
    // @ts-expect-error -- 打ち間違い
    ui.bindCheckbox(s, 'agree', { clas: 'x' }, '同意する');
  });
});

describe('子を取る、状態を持つ部品', () => {
  afterEach(() => vi.restoreAllMocks());
  const cases: Record<string, { create: () => unknown; props: object; open?: (p: never) => void }> = {
    createDialog: { create: ui.createDialog, props: {}, open: (p: ui.DialogInstance) => p.open() },
    createPopup: { create: ui.createPopup, props: {}, open: (p: ui.PopupInstance) => p.openAt({ x: 1, y: 1 }) },
    createDropdown: { create: ui.createDropdown, props: { label: 'l' }, open: () => document.querySelector<HTMLElement>('[data-ricdom-role="dropdown-trigger"]')!.click() },
    createTooltip: { create: ui.createTooltip, props: { content: 'c' } },
    createCollapseBox: { create: ui.createCollapseBox, props: { visible: true } },
    createScrollPane: { create: ui.createScrollPane, props: {} },
  };
  const forms: Record<string, (p: AnyFn, props: object) => unknown> = {
    '子を引数で渡す': (p, props) => p(props, { tag: 'b', children: ['abc'] }),
    '子を配列で渡す': (p, props) => p(props, [{ tag: 'b', children: ['abc'] }]),
    'props の中の children': (p, props) => p({ ...props, children: [{ tag: 'b', children: ['abc'] }] }),
  };
  it.each(Object.keys(cases).flatMap((c) => Object.keys(forms).map((f) => [c, f] as const)))('%s: %s', async (name, form) => {
    setupApp();
    const { create, props, open } = cases[name]!;
    let part!: AnyFn;
    const app = createApp('#app', {}, () => forms[form]!(part, props) as RicNode, { setup: (a) => { part = a.use(create() as never) as AnyFn; } });
    open?.(part as never);
    await flush();
    expect(document.querySelector('#app b')?.textContent).toBe('abc');
    app.unmount();
  });
});

describe('型テスト: 部品の props', () => {
  it('土台のタグの属性と自分の props だけを書ける (打ち間違いは型エラー)', () => {
    uiButton({ variant: 'primary', type: 'submit', 'aria-label': 'x', 'data-id': 1, onclick: (ev) => expectTypeOf(ev).toMatchTypeOf<MouseEvent>() }, 'OK');
    uiText({ variant: 'label', for: 'name' }, 'Name');
    ui.uiInput({ type: 'number', min: 0, readonly: true });
    ui.uiIcon({ p: 'M0 0' }, { size: 16, class: ['a', 'b'], 'stroke-width': 1 });
    // @ts-expect-error -- variant の打ち間違い
    uiButton({ varient: 'primary' }, 'OK');
    // @ts-expect-error -- 属性の打ち間違い
    uiButton({ disabeld: true }, 'OK');
    // @ts-expect-error -- 子は引数で渡す
    uiButton({ children: ['OK'] });
    // @ts-expect-error -- 打ち間違い
    ui.uiInput({ placehodler: 'x' });
    // @ts-expect-error -- 打ち間違い
    ui.uiSelect({ option: [] });
    expectTypeOf<Parameters<typeof uiButton>[0]>().toEqualTypeOf<ui.UiButtonProps | undefined>();
    // 省略できる props を、そのまま渡せる
    const save = (props?: ui.UiButtonProps): RicNode => uiButton(props, 'Save');
    expect(save()).toEqual(uiButton('Save'));
    const agree = (props?: ui.UiCheckboxProps): RicNode => ui.bindCheckbox({ ok: true }, 'ok', props);
    expect(JSON.stringify(agree())).not.toContain('span');
    uiCodePre({ lang: 'js' }, undefined);
  });

  it('状態を持つ部品も同じ。子を取らない部品に子は渡せない', () => {
    const check = (): void => {
      const dlg = ui.createDialog();
      dlg({ title: 'T' }, 'body', uiButton('OK'));
      dlg('body');
      ui.createScrollPane()({ class: 'x' }, ['a']);
      ui.createToast()();
      ui.createTooltip()({ content: 'c' }, 'x');
      createMdEditor()({ value: '', rows: 3 });
      // @ts-expect-error -- value は文字列だけ (数値は表示されない)
      createMdEditor()({ value: 3 });
      // @ts-expect-error -- 打ち間違い
      dlg({ titel: 'T' }, 'body');
      // @ts-expect-error -- content は必須
      ui.createTooltip()('x');
      // @ts-expect-error -- tabs の中身は items で渡す
      ui.createTabs()({ items: [] }, 'x');
    };
    expect(check).toBeTypeOf('function');
  });
});
