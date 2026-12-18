// 部品の呼び方 (2.0.0-alpha.42、設計書 §65): どの部品も f(props?, ...children)。
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import * as ui from '../../src/ui/index.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import { warnHljsMissing } from '../../src/ui/internal/hljs.js';
import { allowCallToChange, captureConsole } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';
import type { RicNode } from '../../src/types.js';

type AnyFn = (...args: unknown[]) => unknown;
const { uiButton, uiCheckbox, uiCodePre, uiCol, uiGrid, uiMdPre, uiPanel, uiProgress, uiRow, uiText } = ui;

describe('子を取る、状態を持たない部品', () => {
  const parts = { uiButton, uiCheckbox, uiCodePre, uiCol, uiGrid, uiMdPre, uiPanel, uiProgress, uiRow, uiText } as unknown as Record<string, AnyFn>;

  // uiCodePre は、highlight.js を読み込んでいないと案内を 1 回出す (tests/ui/codePre.test.ts が見る)。
  // ここでは関係が無いので、始まる前に出し終えた状態にしておく
  beforeEach(() => {
    const warn = captureConsole('warn');
    warnHljsMissing();
    warn.restore();
  });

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
  // open のある 3 つ (dialog・menu・popover) は画面に場所の無い部品で、render では呼ばない (2.0.0-alpha.48、設計書 §77)。
  // 残りの 3 つ (createUi…) は、render で呼んだ場所に出る
  const cases: Record<string, { create: AnyFn; props: object; open?: (p: never) => void }> = {
    createDialog: { create: ui.createDialog as AnyFn, props: {}, open: (p: ui.DialogInstance) => { p.open = true; } },
    createMenu: { create: ui.createMenu as AnyFn, props: {}, open: (p: ui.MenuInstance) => p.openAt({ x: 1, y: 1 }) },
    createPopover: { create: ui.createPopover as AnyFn, props: {}, open: (p: ui.PopoverInstance) => p.openAt({ x: 1, y: 1 }) },
    createUiTooltip: { create: ui.createUiTooltip as AnyFn, props: { content: 'c' } },
    createUiCollapseBox: { create: ui.createUiCollapseBox as AnyFn, props: { open: true } },
    createUiScrollPane: { create: ui.createUiScrollPane as AnyFn, props: {} },
  };
  const forms: Record<string, (p: AnyFn, props: object) => unknown> = {
    '子を引数で渡す': (p, props) => p(props, { tag: 'b', children: ['abc'] }),
    '子を配列で渡す': (p, props) => p(props, [{ tag: 'b', children: ['abc'] }]),
    'props の中の children': (p, props) => p({ ...props, children: [{ tag: 'b', children: ['abc'] }] }),
  };
  const pairs = (names: string[]) => names.flatMap((c) => Object.keys(forms).map((f) => [c, f] as const));
  // 画面に場所の無い部品も、render で呼んで子を渡せば同じ受け取り方をする (動きは変わらない)。
  // そのとき開発用のビルドは「render で呼ばなくてよい」と 1 回知らせる (tests/ui/partsNoPlace.test.ts)
  it.each(pairs(Object.keys(cases)))('%s: 描くときに %s', async (name, form) => {
    const warn = captureConsole('warn');
    setupApp();
    const { create, props, open } = cases[name]!;
    const app = createApp('#app', { part: create() as AnyFn }, (s) => forms[form]!(s.part, props) as RicNode);
    open?.(app.part as never);
    await flush();
    expect(document.querySelector('#app b')?.textContent).toBe('abc');
    expect(warn.messages()).toEqual(open ? [expect.stringContaining(`ricdom: render calls a ${name}() component that has no place on the page.`)] : []);
    app.unmount();
  });

  it.each(pairs(Object.keys(cases)))('%s: 作るときに %s', async (name, form) => {
    setupApp();
    const { create, props, open } = cases[name]!;
    const app = createApp('#app', { part: forms[form]!(create, props) as AnyFn }, (s) => (open ? null : (s.part() as RicNode)));
    open?.(app.part as never);
    await flush();
    expect(document.querySelector('#app b')?.textContent).toBe('abc');
    app.unmount();
  });

  // 廃止予定の書き方 (2.0.0 で削除)。それまでは、作るとき・描くときと同じ受け取り方をする
  it.each(pairs(Object.keys(cases)))('%s: render の外で変えるときに %s', async (name, form) => {
    allowCallToChange();
    setupApp();
    const { create, props, open } = cases[name]!;
    const app = createApp('#app', { part: create(props, '前の子') as AnyFn }, (s) => (open ? null : (s.part() as RicNode)));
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
      // 作るときも同じ形。必須の指定 (tabs と accordion の items) は、作るときに渡す
      ui.createDialog({ title: 'T', open: true }, 'body', uiButton('OK'));
      ui.createDialog('body');
      ui.createUiTabs({ items: [] })();
      ui.createUiTabs({ items: [] })({ value: 'a' });
      ui.createUiAccordion({ items: [], value: ['a'] });
      ui.createPopover('body');
      // on… 以外の指定と子は、関数でも渡せる (描くときに、アプリの state で呼ばれる)
      ui.createDialog({ title: (s) => String(s.title), open: (s) => !!s.shown }, (s) => String(s.body));
      dlg({ title: () => 'T' }, () => 'body');
      // @ts-expect-error -- on… は関数そのものが値。next は boolean
      ui.createDialog({ onOpenChange: (next: string) => next });
      // @ts-expect-error -- items は必須
      ui.createUiTabs();
      // @ts-expect-error -- items は必須
      ui.createUiAccordion({ value: ['a'] });
      ui.createPopover(); // 中身は後から渡せる (2.0.0-alpha.47 までは trigger が必須だった)
      // @ts-expect-error -- trigger は無い (2.0.0-alpha.48 で廃止。開くボタンはアプリが書く。設計書 §77)
      ui.createPopover({ trigger: 'x' });
      // @ts-expect-error -- trigger は無い
      ui.createMenu({ trigger: 'x' });
      // @ts-expect-error -- trigger は無い
      ui.createDialog({ trigger: 'x' });
      // @ts-expect-error -- 打ち間違い
      ui.createDialog({ titel: 'T' }, 'body');
      // @ts-expect-error -- defaultOpen は無い (最初の値は open で渡す)
      ui.createDialog({ defaultOpen: true });
      // @ts-expect-error -- tabs の中身は items で渡す
      ui.createUiTabs({ items: [] }, 'x');
      // menu と popover の open は値だけ (開閉は部品が持つ。設計書 §70.7)
      ui.createMenu({ open: true })({ open: false });
      // @ts-expect-error -- 関数は渡せない
      ui.createMenu({ open: () => true });
      // @ts-expect-error -- 関数は渡せない
      ui.createPopover({ open: (s) => !!s.on });
      // @ts-expect-error -- 変えるときも同じ
      ui.createPopover()({ open: () => true });
      // 指定は、プロパティに代入しても変えられる (dlg({ open: true }) と同じ)
      dlg.open = true;
      // @ts-expect-error -- open() は無い
      dlg.open();
      // tooltip と collapseBox も同じ形
      ui.createUiTooltip({ content: 'c' }, 'x').content;
      ui.createUiCollapseBox({ open: true }, 'x').isAnimating();
      // @ts-expect-error -- duration は show に渡す (toast の指定は closeLabel だけ)
      ui.createToast({ duration: 1 });
      ui.createUiScrollPane()({ class: 'x' }, ['a']);
      ui.createToast()();
      ui.createUiTooltip({ content: 'c' })({ content: 'd' }, 'x');
      createUiMdEditor()({ value: '', rows: 3 });
      // @ts-expect-error -- value は文字列だけ (数値は表示されない)
      createUiMdEditor()({ value: 3 });
      // @ts-expect-error -- 打ち間違い
      dlg({ titel: 'T' }, 'body');
      ui.createUiTooltip('x'); // content は、作るときには省ける (描くときに渡せばよい)
      ui.createUiTooltip();
      // @ts-expect-error -- tabs の中身は items で渡す
      ui.createUiTabs({ items: [] })({ items: [] }, 'x');
    };
    expect(check).toBeTypeOf('function');
  });
});
