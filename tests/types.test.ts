// 型テスト (設計書 §2 G2: 型でオブジェクトツリーの補完・検査が効く)。
// vitest の expectTypeOf は型レベルのアサーションで実行時は no-op。
// 「型エラーになるべき」ケースは `@ts-expect-error` で表現する (次の行が実際に型エラーに
// ならないと `tsc --noEmit` 自体がこのディレクティブを "unused" として弾くため、
// これ自体が生きた回帰テストになる)。

import { describe, expect, expectTypeOf, it } from 'vitest';
import { createApp } from '../src/app.js';
import { component, tags } from '../src/tags.js';
import type { App, AttrsOf, RicElementNode, RicNode } from '../src/types.js';
import { bindInput, bindRadiobutton, bindSelect } from '../src/ui/bind.js';
import { uiRadiobutton, type UiRadiobuttonProps } from '../src/ui/radiobutton.js';
import { uiSelect, type UiSelectOption, type UiSelectProps } from '../src/ui/select.js';
import { captureConsole } from './_helpers/console.js';
import { setupApp } from './_helpers/dom.js';

describe('型テスト: App<S>', () => {
  it('state のプロパティに型付きでアクセスできる', () => {
    const fakeApp = {} as App<{ count: number }>;
    expectTypeOf(fakeApp.count).toEqualTypeOf<number>();
    expectTypeOf(fakeApp.renderNow).toEqualTypeOf<() => void>();
    expectTypeOf(fakeApp.nextRender).toEqualTypeOf<() => Promise<void>>();
    expectTypeOf(fakeApp.refs).toEqualTypeOf<ReadonlyMap<string, Element>>();
    expect(true).toBe(true);
  });
});

describe('型テスト: createApp(target, state, render) の 3 引数 (設計書 §12)', () => {
  it('render 内の `s` は state から推論され、既知プロパティは正しい型で補完される', () => {
    // render を第 3 引数として独立させたことで、state に「render を同梱する」形の
    // 自己参照が無くなり、render コールバック内の `s` が `any` に落ちずに完全に型付く
    // ことを確認する。
    setupApp(); // マウント先を用意する (無いと「target "#app" was not found」が出て、render も呼ばれない)
    createApp('#app', { count: 0 }, (s) => {
      expectTypeOf(s.count).toEqualTypeOf<number>();
      return { tag: 'div', children: [String(s.count)] };
    });
    expect(true).toBe(true);
  });

  it('render 内で state に存在しないプロパティへのアクセスは型エラーになる', () => {
    setupApp();
    createApp('#app', { count: 0 }, (s) => {
      // @ts-expect-error -- `nope` は state に存在しないプロパティ
      const _bad = s.nope;
      return { tag: 'div' };
    });
    expect(true).toBe(true);
  });

  it('state に render を同梱する v1 形式のオーバーロードは存在しない (2 引数呼び出しは型エラー)', () => {
    // 型を無視して呼ぶと、実行時はエラーで知らせて何も描かない
    const root = setupApp();
    const error = captureConsole('error');
    // @ts-expect-error -- render を state に同梱する 2 引数の呼び出しは canon から削除された
    createApp('#app', { count: 0, render: (s: { count: number }) => ({ tag: 'div', children: [s.count] }) });
    expect(error.messages().length).toBe(1);
    expect(error.said('ricdom: the third argument of createApp (render) must be a function.')).toBe(true);
    expect(root.innerHTML).toBe('');
    error.restore();
  });
});

describe('型テスト: RicElementNode (タグ → 属性型)', () => {
  it('未知の属性は既知タグでは型エラーになる ({ tag: "input", href: "" })', () => {
    // @ts-expect-error -- HTMLInputElement に href は存在しない
    const bad: RicElementNode = { tag: 'input', href: '' };
    expect(true).toBe(true);
  });

  it('a タグには href を書ける (正の確認、input との対比)', () => {
    const ok: RicElementNode = { tag: 'a', href: 'https://example.com' };
    expect(ok.tag).toBe('a');
  });

  it('style は object のみ許可される (v1 の string 形態は廃止)', () => {
    // @ts-expect-error -- style に string は渡せない
    const bad: RicElementNode = { tag: 'div', style: 'color:red' };
    expect(true).toBe(true);
  });

  it('input には value (string) を書ける (FORCE_REAPPLY 対象キーの型導出確認)', () => {
    const ok: RicElementNode = { tag: 'input', value: 'x' };
    expect(ok.tag).toBe('input');
  });

  it('tag は型上必須。省略 ({}) は型エラーになる (設計書 §12)', () => {
    // @ts-expect-error -- tag が無いノードは RicElementNode を満たさない (v1 の暗黙 div 扱いは廃止)
    const bad: RicElementNode = {};
    expect(true).toBe(true);
  });

  it('tag のみでも RicElementNode として妥当 (必須なのは tag だけ)', () => {
    const ok: RicElementNode = { tag: 'div' };
    expect(ok.tag).toBe('div');
  });
});

describe('型テスト: RicNode', () => {
  it('children はネストした配列を受け付ける', () => {
    const tree: RicNode = {
      tag: 'ul',
      children: [{ tag: 'li', children: ['a'] }, ['b', 'c']],
    };
    expect(tree).toBeTruthy();
  });

  it('null/false/undefined/文字列/数値はいずれも RicNode として妥当', () => {
    const a: RicNode = null;
    const b: RicNode = false;
    const c: RicNode = undefined;
    const d: RicNode = 'text';
    const e: RicNode = 42;
    expect([a, b, c, d, e]).toBeDefined();
  });
});

describe('型テスト: 属性の名前と値 (2.0.0-alpha.42、設計書 §65)', () => {
  it('HTML の属性名で書ける (IDL の名前と違うもの・小文字)', () => {
    const ok: RicElementNode[] = [
      { tag: 'label', for: 'name' },
      { tag: 'input', readonly: true, maxlength: 10, tabindex: 0, list: 'names' },
      { tag: 'input', readOnly: true, maxLength: 10, tabIndex: 0 },
      { tag: 'input', type: 'number', min: 0, max: '10', step: 0.1 },
      { tag: 'div', draggable: 'true', 'aria-pressed': 'false', 'aria-label': undefined, 'data-on': true },
      { tag: 'iframe', sandbox: 'allow-scripts' },
    ];
    expect(ok).toHaveLength(6);
  });

  it('書いても効かない名前と値は型エラーになる', () => {
    // @ts-expect-error -- 属性名は for。htmlFor と書くと `htmlfor` という無意味な属性になる
    const a: RicElementNode = { tag: 'label', htmlFor: 'name' };
    // @ts-expect-error -- 属性名は aria-label。ariaLabel は IDL の名前
    const b: RicElementNode = { tag: 'div', ariaLabel: 'x' };
    // @ts-expect-error -- true は `aria-pressed=""` になり、読み上げに伝わらない
    const c: RicElementNode = { tag: 'button', 'aria-pressed': true };
    // @ts-expect-error -- 有無の属性ではないので 'true' と書く
    const d: RicElementNode = { tag: 'div', draggable: true };
    // @ts-expect-error -- innerHTML は DOM プロパティ。小文字では効かない
    const e: RicElementNode = { tag: 'div', innerhtml: 'x' };
    // @ts-expect-error -- 関数は on* にしか書けない
    const f: RicElementNode = { tag: 'div', title: () => 'x' };
    expect([a, b, c, d, e, f]).toHaveLength(6);
  });
});

describe('型テスト: tags と component (2.0.0-alpha.42、設計書 §65)', () => {
  const { div, button, input, ul, li, a, label } = tags;

  it('属性の省略・配列・条件・オブジェクト記法の混在が通り、イベントの引数が推論される', () => {
    const s = { items: [{ id: 1, name: 'a' }], show: true } as { items: { id: number; name: string }[]; show: boolean };
    const tree: RicNode = div(
      { class: { on: s.show }, style: { color: 'red' }, 'data-x': 1 },
      button({ onclick: (ev) => expectTypeOf(ev).toMatchTypeOf<MouseEvent>() }, 'OK'),
      input({ onkeydown: (ev) => expectTypeOf(ev).toEqualTypeOf<KeyboardEvent>() }),
      ul(s.items.map((it) => li({ key: it.id }, it.name))),
      s.show && div('shown'),
      { tag: 'p', children: ['object'] },
      label({ for: 'x' }, 'label'),
      a({ href: '/x' }, 'link'),
    );
    expect(tree).toBeTruthy();
  });

  it('誤りは型エラーになる', () => {
    // @ts-expect-error -- 属性名の打ち間違い
    button({ disabeld: true }, 'OK');
    // @ts-expect-error -- 属性値の型
    button({ disabled: 'yes' }, 'OK');
    // @ts-expect-error -- div に無い属性
    div({ href: '/x' });
    // @ts-expect-error -- 子は引数で渡す
    div({ children: ['x'] });
    const error = captureConsole('error'); // 型検査の無い JavaScript でも、下の 2 つは知らせる (tests/notNode.test.ts)
    // @ts-expect-error -- 子に関数は置けない
    div(() => 'x');
    // @ts-expect-error -- 属性は最初の引数だけ
    div('a', { class: 'x' });
    error.restore();
    expect(error.messages()).toHaveLength(2);
    // @ts-expect-error -- 存在しないタグ
    expect(tags.dvi).toBeTypeOf('function');
  });

  it('component: props の型が付き、必須の props があれば省略できない', () => {
    type CardProps = AttrsOf<'section'> & { heading: string };
    const card = component<CardProps>(({ heading, ...rest }, children) => tags.section(rest, tags.h2(heading), ...children));
    const box = component<{ gap?: number }>((_props, children) => div(...children));
    card({ heading: 'T', class: 'x', onclick: (ev) => expectTypeOf(ev).toMatchTypeOf<MouseEvent>() }, 'a');
    box('a');
    box({ gap: 1 }, 'a', ['b']);
    expectTypeOf<Parameters<typeof box>[0]>().toEqualTypeOf<{ gap?: number } | undefined>();
    // @ts-expect-error -- heading は必須
    card({ class: 'x' }, 'a');
    // @ts-expect-error -- props の打ち間違い
    box({ gapp: 1 }, 'a');

    // 省略できる props を、そのまま渡せる
    const wrap = (props?: { gap?: number }): RicNode => box(props, 'a');
    expect(wrap()).toEqual({ tag: 'div', children: ['a'] });
    // @ts-expect-error -- tag という名前の props は使えない (ノードと見分けが付かなくなる)
    component<{ tag: string }>(() => null);
    // @ts-expect-error -- children という名前の props は使えない (子は 2 つ目の引数で受け取る)
    component<{ children: string }>(() => null);

    // 文字だけを子に取る部品
    const code = component<{ lang?: string }, string>((_props, children) => tags.pre(children.join('')));
    expect(code('a', 'b')).toEqual({ tag: 'pre', children: ['ab'] });
    expect(code({ lang: 'js' }, undefined, false, 'a')).toEqual({ tag: 'pre', children: ['a'] });
    // @ts-expect-error -- 子は文字列だけ
    code(div());
  });
});

describe('型テスト: form', () => {
  it('打ち間違いは型エラー (DOM の HTMLFormElement は「どんな名前でも any」の型を持つので、そのまま写すと何でも通る)', () => {
    tags.form({ action: '/x', onsubmit: (ev) => ev.preventDefault() });
    // @ts-expect-error -- action の打ち間違い
    tags.form({ actoin: '/x' });
  });
});

describe('型テスト: 真偽値ではなく、決まった語を書く属性', () => {
  it('translate は yes / no、autocorrect は on / off (false と書くと属性そのものが付かない)', () => {
    tags.input({ translate: 'no', autocorrect: 'off', spellcheck: 'false', draggable: 'true' });
    tags.button({ popovertarget: 'menu', popovertargetaction: 'toggle' });
    // @ts-expect-error -- 真偽値では書けない
    tags.input({ translate: false });
    // @ts-expect-error -- 真偽値では書けない
    tags.input({ autocorrect: false });
  });
});

describe('型テスト: SVG の属性 (2.0.0-alpha.42、設計書 §66)', () => {
  it('図形の属性・表示属性・アニメーションの属性を、オブジェクトでも関数でも書ける', () => {
    const { svg, g, path, circle, text, linearGradient, stop, marker, animate, animateTransform, animateMotion, textPath } = tags;
    const tree: RicNode = svg(
      { viewBox: '0 0 24 24', width: 24, height: '1em', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', preserveAspectRatio: 'xMidYMid meet' },
      g({ transform: 'translate(1 2)', opacity: 0.5 }, path({ d: 'M0 0h1', 'fill-rule': 'evenodd' })),
      circle({ cx: 5, cy: '50%', r: 4, class: 'dot', onclick: (ev) => expectTypeOf(ev).toMatchTypeOf<MouseEvent>() }),
      text({ x: 1, y: 2, 'text-anchor': 'middle' }, 'label'),
      linearGradient({ id: 'g', gradientUnits: 'userSpaceOnUse', x1: 0 }, stop({ offset: '50%', 'stop-color': 'red' })),
      marker({ refX: 1, markerWidth: 2, orient: 'auto' }),
      animate({ attributeName: 'r', values: '1;2', dur: '1s', repeatCount: 'indefinite' }),
      animateTransform({ attributeName: 'transform', type: 'rotate', from: '0', to: '360', href: '#x' }),
      animateMotion({ path: 'M0 0', rotate: 'auto' }),
      textPath({ href: '#p', side: 'right' }),
      { tag: 'polygon', points: '0,0 1,1', fill: 'red' },
    );
    expect(tree).toBeTruthy();
  });

  it('誤りは型エラーになる', () => {
    // @ts-expect-error -- SVG の属性名は大文字と小文字を区別する
    const a: RicElementNode = { tag: 'svg', viewbox: '0 0 1 1' };
    // @ts-expect-error -- 属性名は stroke-width
    const b: RicElementNode = { tag: 'path', strokeWidth: 2 };
    // @ts-expect-error -- circle に x は無い
    const c: RicElementNode = { tag: 'circle', x: 1 };
    // @ts-expect-error -- HTML の要素に SVG の属性は書けない
    const d: RicElementNode = { tag: 'div', viewBox: '0 0 1 1' };
    expect([a, b, c, d]).toHaveLength(4);
  });
});

describe('型テスト: bindInput は、state の項目の型と type の組み合わせを見る (2.0.0-alpha.57)', () => {
  interface State { n: number; t: string; opt?: number; optText?: string; nul: number | null; either: number | string; on: boolean }
  const s: State = { n: 1, t: 'a', nul: null, either: 1, on: true };

  it('数の項目には type: number か range。省略可能・null のある数も通る', () => {
    bindInput(s, 'n', { type: 'number', min: 0, max: 10, step: 1 });
    bindInput(s, 'n', { type: 'range' });
    bindInput(s, 'opt', { type: 'number' });
    bindInput(s, 'nul', { type: 'number' });
    expectTypeOf(bindInput(s, 'n', { type: 'number' })).toEqualTypeOf<RicNode>();
  });

  it('文字列の項目には type なし・text・date など', () => {
    bindInput(s, 't');
    bindInput(s, 't', { placeholder: 'p' });
    bindInput(s, 't', { type: 'text' });
    bindInput(s, 't', { type: 'date', oninput: (ev) => void ev });
    bindInput(s, 'optText', { type: 'email' });
  });

  it('組み合わせが違うと型エラーになる', () => {
    // @ts-expect-error -- type: 'number' は数を入れるので、文字列の項目には使えない
    bindInput(s, 't', { type: 'number' });
    // @ts-expect-error -- type: 'range' も同じ
    bindInput(s, 't', { type: 'range' });
    // @ts-expect-error -- type を省くと文字列を入れるので、数の項目には使えない
    bindInput(s, 'n');
    // @ts-expect-error -- type: 'text' も同じ
    bindInput(s, 'n', { type: 'text' });
    // @ts-expect-error -- 数か文字列かが決まらない項目
    bindInput(s, 'either', { type: 'number' });
    // @ts-expect-error -- 真偽値は bindCheckbox
    bindInput(s, 'on');
    // @ts-expect-error -- チェックボックスは値の持ち方が違う (bindCheckbox)
    bindInput(s, 't', { type: 'checkbox' });
    // @ts-expect-error -- 無い項目
    bindInput(s, 'nope', { type: 'number' });
  });

  it('型の決まっていない state (any) でも書ける', () => {
    const loose: any = { n: 1, t: 'a' };
    bindInput(loose, 'n', { type: 'number' });
    bindInput(loose, 't');
  });
});

describe('型テスト: 選択肢の値の型は、state の項目の型と同じ (2.0.0-alpha.60)', () => {
  const s: { n: number; t: string; on: boolean; kind: 'a' | 'b'; none: number | null; opt?: string } = { n: 1, t: 'x', on: true, kind: 'a', none: null };

  it('同じ種類なら書ける', () => {
    bindSelect(s, 'n', { options: [1, 2] });
    bindSelect(s, 'n', { options: [{ value: 1, label: 'one', disabled: true }] });
    bindSelect(s, 't', { options: ['x', { value: 'y', label: 'Y' }] });
    bindSelect(s, 'on', { options: [{ value: true, label: 'on' }, { value: false, label: 'off' }] });
    bindSelect(s, 'kind', { options: ['a', 'b'] });
    bindSelect(s, 'none', { placeholder: '-', options: [1, 2] });
    bindSelect(s, 'opt', { options: ['x'] });
    bindRadiobutton(s, 'n', { options: [1, { value: 2, label: ['two'] }] });
    const words: UiSelectOption[] = [{ value: 'x' }]; // 型の名前だけなら、値は文字列
    bindSelect(s, 't', { options: words });
    const sizes: UiSelectOption<number>[] = [{ value: 1 }];
    bindSelect(s, 'n', { options: sizes });
    uiSelect({ value: 1, options: [1, 2] });
    uiRadiobutton({ name: 'r', value: true, options: [{ value: true, label: 'on' }] });
    const loose: any = { n: 1 };
    bindSelect(loose, 'n', { options: [1, 2] });
  });

  it('選択肢や props を受け取って渡す関数も書ける (V を書かない UiSelectProps は、文字列)', () => {
    const passOptions = (options: UiSelectProps['options']) => bindSelect(s, 't', { options });
    const passProps = (props: Omit<UiSelectProps, 'value'>) => bindSelect(s, 't', props);
    const passRadio = (options: UiRadiobuttonProps['options']) => bindRadiobutton(s, 't', { options });
    const values = (options: NonNullable<UiSelectProps['options']>): string[] => options.map((o) => (typeof o === 'string' ? o : o.value));
    expect([passOptions(['x']), passProps({ options: ['x'] }), passRadio(['x']), values(['x', { value: 'y' }])]).toHaveLength(4);
  });

  it('種類が違うと型エラーになる', () => {
    // 動かすと開発用の知らせも出る (tests/ui/optionValues.test.ts) ので、呼ばずに型だけを見る
    expect(() => [
      // @ts-expect-error -- 数の項目に、文字列の選択肢
      bindSelect(s, 'n', { options: ['1', '2'] }),
      // @ts-expect-error -- 文字列の項目に、数の選択肢
      bindRadiobutton(s, 't', { options: [1, 2] }),
      // @ts-expect-error -- { value } でも同じ
      bindSelect(s, 'n', { options: [{ value: '1', label: 'one' }] }),
      // @ts-expect-error -- 無い項目
      bindSelect(s, 'nope', { options: [1] }),
    ]).toBeTypeOf('function');
  });
});
