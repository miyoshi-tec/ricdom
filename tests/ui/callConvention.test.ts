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
  const cases: Record<string, { create: AnyFn; props: object; open?: (p: never) => void }> = {
    createDialog: { create: ui.createDialog as AnyFn, props: {}, open: (p: ui.DialogInstance) => { p({ open: true }); } },
    createPopup: { create: ui.createPopup as AnyFn, props: {}, open: (p: ui.PopupInstance) => p.openAt({ x: 1, y: 1 }) },
    createDropdown: { create: ui.createDropdown as AnyFn, props: { trigger: 'l' }, open: () => document.querySelector<HTMLElement>('[data-ricdom-role="dropdown-trigger"]')!.click() },
    createTooltip: { create: ui.createTooltip as AnyFn, props: { content: 'c' } },
    createCollapseBox: { create: ui.createCollapseBox as AnyFn, props: { open: true } },
    createScrollPane: { create: ui.createScrollPane as AnyFn, props: {} },
  };
  const forms: Record<string, (p: AnyFn, props: object) => unknown> = {
    '子を引数で渡す': (p, props) => p(props, { tag: 'b', children: ['abc'] }),
    '子を配列で渡す': (p, props) => p(props, [{ tag: 'b', children: ['abc'] }]),
    'props の中の children': (p, props) => p({ ...props, children: [{ tag: 'b', children: ['abc'] }] }),
  };
  const pairs = (names: string[]) => names.flatMap((c) => Object.keys(forms).map((f) => [c, f] as const));
  it.each(pairs(Object.keys(cases)))('%s: 描くときに %s', async (name, form) => {
    setupApp();
    const { create, props, open } = cases[name]!;
    const app = createApp('#app', { part: create() as AnyFn }, (s) => forms[form]!(s.part, props) as RicNode);
    open?.(app.part as never);
    await flush();
    expect(document.querySelector('#app b')?.textContent).toBe('abc');
    app.unmount();
  });

  it.each(pairs(Object.keys(cases)))('%s: 作るときに %s', async (name, form) => {
    setupApp();
    const { create, props, open } = cases[name]!;
    const app = createApp('#app', { part: forms[form]!(create, props) as AnyFn }, (s) => s.part() as RicNode);
    open?.(app.part as never);
    await flush();
    expect(document.querySelector('#app b')?.textContent).toBe('abc');
    app.unmount();
  });

  it.each(pairs(Object.keys(cases)))('%s: render の外で変えるときに %s', async (name, form) => {
    setupApp();
    const { create, props, open } = cases[name]!;
    const app = createApp('#app', { part: create(props, '前の子') as AnyFn }, (s) => s.part() as RicNode);
    expect(forms[form]!(app.part, {})).toBeNull(); // render の外では、変えるだけで何も返さない
    open?.(app.part as never);
    await flush();
    expect(document.querySelector('#app b')?.textContent).toBe('abc');
    expect(document.querySelector('#app')!.textContent).not.toContain('前の子');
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
      dlg();
      // 作るときも同じ形。必須の指定 (tabs と accordion の items、dropdown の trigger) は、作るときに渡す
      ui.createDialog({ title: 'T', open: true }, 'body', uiButton('OK'));
      ui.createDialog('body');
      ui.createTabs({ items: [] })();
      ui.createTabs({ items: [] })({ value: 'a' });
      ui.createAccordion({ items: [], value: ['a'] });
      ui.createDropdown({ trigger: 'x' }, 'body');
      // on… 以外の指定と子は、関数でも渡せる (描くときに、アプリの state で呼ばれる)
      ui.createDialog({ title: (s) => String(s.title), open: (s) => !!s.shown }, (s) => String(s.body));
      dlg({ title: () => 'T' }, () => 'body');
      // @ts-expect-error -- on… は関数そのものが値。next は boolean
      ui.createDialog({ onOpenChange: (next: string) => next });
      // @ts-expect-error -- items は必須
      ui.createTabs();
      // @ts-expect-error -- items は必須
      ui.createAccordion({ value: ['a'] });
      // @ts-expect-error -- trigger は必須
      ui.createDropdown();
      // @ts-expect-error -- 打ち間違い
      ui.createDialog({ titel: 'T' }, 'body');
      // @ts-expect-error -- defaultOpen は無い (最初の値は open で渡す)
      ui.createDialog({ defaultOpen: true });
      // @ts-expect-error -- tabs の中身は items で渡す
      ui.createTabs({ items: [] }, 'x');
      // popup と dropdown の open は値だけ (開閉は部品が持つ。設計書 §70.7)
      ui.createPopup({ open: true })({ open: false });
      // @ts-expect-error -- 関数は渡せない
      ui.createPopup({ open: () => true });
      // @ts-expect-error -- 関数は渡せない
      ui.createDropdown({ trigger: 'x', open: (s) => !!s.on });
      // @ts-expect-error -- 変えるときも同じ
      ui.createDropdown({ trigger: 'x' })({ open: () => true });
      // @ts-expect-error -- props は読むだけ。変えるときは部品を呼ぶ: dlg({ open: true })
      dlg.props.open = true;
      // @ts-expect-error -- open() は無い
      dlg.open();
      // tooltip と collapseBox も同じ形
      ui.createTooltip({ content: 'c' }, 'x').props.content;
      ui.createCollapseBox({ open: true }, 'x').isAnimating();
      // @ts-expect-error -- toast は引数を取らない
      ui.createToast({ duration: 1 });
      ui.createScrollPane()({ class: 'x' }, ['a']);
      ui.createToast()();
      ui.createTooltip({ content: 'c' })({ content: 'd' }, 'x');
      createMdEditor()({ value: '', rows: 3 });
      // @ts-expect-error -- value は文字列だけ (数値は表示されない)
      createMdEditor()({ value: 3 });
      // @ts-expect-error -- 打ち間違い
      dlg({ titel: 'T' }, 'body');
      ui.createTooltip('x'); // content は、作るときには省ける (描くときに渡せばよい)
      ui.createTooltip();
      // @ts-expect-error -- tabs の中身は items で渡す
      ui.createTabs({ items: [] })({ items: [] }, 'x');
    };
    expect(check).toBeTypeOf('function');
  });
});
