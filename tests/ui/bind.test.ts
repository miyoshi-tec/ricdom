// bindInput / bindTextarea / bindCheckbox / bindSelect / bindRange (設計書 §3.4)
// state の一段目 Proxy へ双方向バインドする「流儀」の検証: 生成された RicNode の
// value/checked が s[key] を反映し、ハンドラを呼ぶと s[key] が更新されることを確認する。

import { describe, expect, it } from 'vitest';
import { bindCheckbox, bindColor, bindInput, bindRadiobutton, bindRange, bindSelect, bindTextarea } from '../../src/ui/bind.js';
import { captureConsole } from '../_helpers/console.js';

interface TestNodeWithInput {
  value?: string;
  checked?: boolean;
  oninput?: (ev: unknown) => void;
  onchange?: (ev: unknown) => void;
  [key: string]: unknown;
}

describe('bindInput', () => {
  it('value に s[key] が反映される', () => {
    const s = { name: 'yamada' };
    const node = bindInput(s, 'name') as unknown as TestNodeWithInput;
    expect(node.value).toBe('yamada');
  });

  it('oninput で s[key] が更新される (双方向)', () => {
    const s = { name: 'yamada' };
    const node = bindInput(s, 'name') as unknown as TestNodeWithInput;
    node.oninput?.({ target: { value: 'tanaka' } });
    expect(s.name).toBe('tanaka');
  });

  it('options (placeholder 等) を透過しつつ value は上書きできない (渡した value は使わないと知らせる)', () => {
    const warn = captureConsole('warn');
    const s = { name: 'x' };
    const node = bindInput(s, 'name', { placeholder: 'p', value: 'HACK' } as { placeholder: string }) as unknown as TestNodeWithInput;
    expect(node.placeholder).toBe('p');
    expect(node.value).toBe('x'); // options.value を渡しても計算済みの value が勝つ
    expect(warn.messages()).toEqual(['ricdom: "value" given to bindInput is not used. bindInput reads it from the state.']);
    warn.restore();
  });

  it('s[key] が undefined のときは空文字にフォールバックする', () => {
    const s: { name?: string } = {};
    const node = bindInput(s, 'name') as unknown as TestNodeWithInput;
    expect(node.value).toBe('');
  });
});

// 2.0.0-alpha.57: 数の欄 (type: 'number' と 'range') は、state に数を入れる。alpha.56 までは文字列が入り、`s.age + 1` が '121' になった
describe('bindInput: 数の欄', () => {
  type Loose = (s: object, key: string, options: object) => TestNodeWithInput;
  const bind = bindInput as unknown as Loose;

  it.each([
    [undefined, ''], [null, ''], [NaN, ''], ['', ''], [Infinity, ''], ['abc', ''],
    [0, '0'], [-3, '-3'], [1.5, '1.5'], ['12', '12'],
  ])('state が %o のとき、欄の文字は %o', (value, shown) => {
    for (const type of ['number', 'range']) expect(bind({ v: value }, 'v', { type }).value).toBe(shown);
  });

  it.each([
    ['12', 12], ['1.5', 1.5], ['-3', -3], ['1e2', 100], ['0', 0], ['-0', 0], ['', NaN],
  ])('欄が %o になると、state は数の %d (空と書きかけは、欄の値が空の文字列なので NaN)', (typed, want) => {
    for (const type of ['number', 'range']) {
      const s: { v: unknown } = { v: 7 };
      bind(s, 'v', { type }).oninput?.({ target: { value: typed } });
      expect(s.v).toBe(want); // toBe は Object.is: NaN は NaN と同じ、文字列の '12' と -0 は落ちる
    }
  });

  it('渡した oninput は、数が state に入ったあとで呼ばれる', () => {
    const s = { age: 1 };
    const seen: unknown[] = [];
    const node = bindInput(s, 'age', { type: 'number', min: 0, oninput: () => seen.push(s.age) }) as unknown as TestNodeWithInput;
    expect([node.type, node.min]).toEqual(['number', 0]);
    node.oninput?.({ target: { value: '42' } });
    node.oninput?.({ target: { value: '' } });
    expect(seen).toEqual([42, NaN]);
  });

  it('ほかの type は、今までどおり文字列', () => {
    for (const type of [undefined, 'text', 'date', 'tel', 'color']) {
      const s: { v: unknown } = { v: '1' };
      const node = bind(s, 'v', { type });
      expect(node.value).toBe('1');
      node.oninput?.({ target: { value: '12' } });
      expect(s.v).toBe('12');
    }
  });
});

describe('bindTextarea', () => {
  it('value に s[key] が反映され、oninput で更新される', () => {
    const s = { memo: 'hello' };
    const node = bindTextarea(s, 'memo') as unknown as TestNodeWithInput;
    expect(node.value).toBe('hello');
    node.oninput?.({ target: { value: 'world' } });
    expect(s.memo).toBe('world');
  });

  it('autoResize 等の options を透過する', () => {
    const s = { memo: '' };
    const node = bindTextarea(s, 'memo', { autoResize: { minRows: 2 } }) as unknown as { rows: number };
    expect(node.rows).toBe(2);
  });
});

describe('bindCheckbox', () => {
  it('checked に !!s[key] が反映される', () => {
    const s = { agree: true };
    const node = bindCheckbox(s, 'agree') as unknown as { children: [TestNodeWithInput] };
    expect(node.children[0].checked).toBe(true);
  });

  it('onchange で s[key] が更新される', () => {
    const s = { agree: false };
    const node = bindCheckbox(s, 'agree') as unknown as { children: [TestNodeWithInput] };
    node.children[0].onchange?.({ target: { checked: true } });
    expect(s.agree).toBe(true);
  });

  it('children (ラベル) を options 経由で渡せる', () => {
    const s = { agree: false };
    const node = bindCheckbox(s, 'agree', '同意する') as unknown as { children: unknown[] };
    expect(node.children.length).toBe(2);
  });
});

describe('bindSelect', () => {
  it('value に s[key] が反映され、onchange で更新される', () => {
    const s = { role: 'viewer' };
    const node = bindSelect(s, 'role', { options: ['viewer', 'editor'] }) as unknown as TestNodeWithInput;
    expect(node.value).toBe('viewer');
    node.onchange?.({ target: { value: 'editor' } });
    expect(s.role).toBe('editor');
  });
});

describe('bindRange', () => {
  it('value に s[key] が反映され、oninput で数値として更新される (parseFloat)', () => {
    const s = { volume: 30 };
    const node = bindRange(s, 'volume', { min: 0, max: 100 }) as unknown as { children: [TestNodeWithInput] };
    expect(node.children[0].value).toBe('30');
    node.children[0].oninput?.({ target: { value: '75' } });
    expect(s.volume).toBe(75);
  });

  it('s[key] が undefined のときは options.min にフォールバックする', () => {
    const s: { volume?: number } = {};
    const node = bindRange(s, 'volume', { min: 10 }) as unknown as { children: [TestNodeWithInput] };
    expect(node.children[0].value).toBe('10');
  });
});

// v1 bind_radiobutton.js / bind_color.js 継承 (v1→v2 パリティ一括監査 #1、alpha.14 で追加移植)
// uiRadiobutton の戻り値は div.ric-radiogroup で、`name` は各 <input> に付く (top-level には
// 付かない) — uiRadiobutton.ts の実装参照。
describe('bindRadiobutton', () => {
  interface TestRadioNode {
    children: { children: [TestNodeWithInput, unknown] }[];
  }

  it('name の既定は key とオブジェクトの番号、value/checked が s[key] を反映する', () => {
    const s = { role: 'editor' };
    const node = bindRadiobutton(s, 'role', { options: ['viewer', 'editor', 'admin'] }) as unknown as TestRadioNode;
    const editorInput = node.children[1]!.children[0];
    expect(editorInput.name).toMatch(/^role-\d+$/);
    expect(editorInput.value).toBe('editor');
    expect(editorInput.checked).toBe(true);
  });

  it('onchange で s[key] が更新される (双方向)', () => {
    const s = { role: 'viewer' };
    const node = bindRadiobutton(s, 'role', { options: ['viewer', 'editor'] }) as unknown as TestRadioNode;
    const editorInput = node.children[1]!.children[0];
    editorInput.onchange?.({ target: { value: 'editor' } });
    expect(s.role).toBe('editor');
  });

  it('options.name で既定 (key) を上書きできる (同一 key の複数グループ対策)', () => {
    const s = { role: 'viewer' };
    const node = bindRadiobutton(s, 'role', { name: 'role_ja', options: ['viewer'] }) as unknown as TestRadioNode;
    expect(node.children[0]!.children[0].name).toBe('role_ja');
  });

  it('s[key] が undefined のときは空文字にフォールバックする', () => {
    const s: { role?: string } = {};
    const node = bindRadiobutton(s, 'role', { options: ['viewer'] }) as unknown as TestRadioNode;
    const viewerInput = node.children[0]!.children[0];
    expect(viewerInput.checked).toBe(false);
  });
});

describe('bindColor', () => {
  interface TestColorNode {
    children: [TestNodeWithInput, unknown];
  }

  it('value に s[key] が反映される', () => {
    const s = { bgColor: '#ff00ff' };
    const node = bindColor(s, 'bgColor') as unknown as TestColorNode;
    expect(node.children[0].value).toBe('#ff00ff');
  });

  it('oninput で s[key] が更新される (双方向)', () => {
    const s = { bgColor: '#000000' };
    const node = bindColor(s, 'bgColor') as unknown as TestColorNode;
    node.children[0].oninput?.({ target: { value: '#ffffff' } });
    expect(s.bgColor).toBe('#ffffff');
  });

  it('s[key] が undefined のときは #000000 にフォールバックする', () => {
    const s: { bgColor?: string } = {};
    const node = bindColor(s, 'bgColor') as unknown as TestColorNode;
    expect(node.children[0].value).toBe('#000000');
  });
});

// 2.0.0-alpha.60: 名前を間違えると、欄は空のまま、打った文字は別のキーに入り、前は何も出なかった。よく似た名前があるときだけ
// 知らせる (無いキーに書き始めるのは正しい使い方なので、似た名前が無ければ黙っている)
describe('開発用の知らせ: キーの打ち間違い', () => {
  type Loose = (s: object, key: string, options?: object) => unknown;

  it.each([
    ['nmae', 'name'], ['username', 'userName'], ['user_name', 'userName'], ['mesage', 'message'], ['colour', 'color'],
  ])('%s と書くと、%s のことかと聞く (キーごとに 1 回)', (typo, right) => {
    const warn = captureConsole('warn');
    const s = { [right]: '', other: 1 };
    for (const _ of [1, 2]) (bindInput as Loose)(s, typo);
    expect(warn.messages()).toEqual([`ricdom: bindInput(s, '${typo}'): the object has no "${typo}". Did you mean "${right}"?`]);
    warn.restore();
  });

  it('ほかの bind… も同じ', () => {
    const warn = captureConsole('warn');
    for (const [name, bind] of Object.entries({ bindTextarea, bindCheckbox, bindSelect, bindRange, bindRadiobutton, bindColor })) {
      warn.clear();
      (bind as unknown as Loose)({ volume: null }, 'voluem', {});
      expect(warn.messages(), name).toEqual([`ricdom: ${name}(s, 'voluem'): the object has no "voluem". Did you mean "volume"?`]);
    }
    warn.restore();
  });

  it('正しい使い方は黙っている: 空のオブジェクト、あとから足すキー、単数と複数、番号違い、1 文字だけ違う別の名前、undefined の項目', () => {
    const cases: [object, string][] = [
      [{}, 'name'], [{ title: '' }, 'name'], [{ items: [] }, 'item'], [{ color1: '' }, 'color2'], [{ x1Max: 1 }, 'x2Max'], [{ name: undefined, nama: '' }, 'name'], [{ to: '' }, 'too'],
      [{ xMin: 1 }, 'yMin'], [{ name: '' }, 'game'], [{ date: '' }, 'rate'], [{ node: '' }, 'note'], [{ name: '' }, 'fname'],
    ];
    for (const [s, key] of cases) (bindInput as Loose)(s, key);
  });
});
