// 実ブラウザ: bindInput の数の欄を、本物のキーで打つ (2.0.0-alpha.57)。
//
// type: 'number' は、打つたびに数を state に入れて描き直す。「-」や「1e」の間は数として読めないので NaN になり、欄に渡す文字は
// 空になる。それでも打っている欄の文字とカーソルが残ること (コアの編集中ガードが、フォーカスのある欄の value を書かない)。
// 書きかけの文字は JavaScript から読めない (.value は空の文字列、選択の位置は null) ので、次の 3 つで確かめる:
//   - ricdom の無い素の欄に同じキーを打ち、.value と badInput が 1 打ごとに同じ
//   - 打っている間に、欄の value に何も書かれない
//   - 続けて打った結果の数が正しい (文字が消えたり、カーソルが動いたりすると、違う数になる)

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { bindInput } from '../../src/ui/bind.js';
import { flush, setupApp } from '../_helpers/dom.js';

const mount = (n: number) => {
  const el = setupApp();
  const app = createApp(el, { n, other: 0 }, (s) => [bindInput(s, 'n', { type: 'number', step: 'any' }), String(s.other)]);
  const field = el.querySelector('input')!;
  // 欄の value に書いた回数を数える (打鍵は、この入れ物を通らない)
  const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
  const writes: string[] = [];
  Object.defineProperty(field, 'value', {
    get: () => native.get!.call(field) as string,
    set: (v: string) => {
      writes.push(v);
      native.set!.call(field, v);
    },
  });
  return { app, field, writes };
};
const look = (el: HTMLInputElement): [string, boolean] => [el.value, el.validity.badInput];

/** 素の欄に同じキーを打って、1 打ごとの [.value, badInput] を取る */
const plain = async (keys: string[]): Promise<[string, boolean][]> => {
  const el = document.createElement('input');
  el.type = 'number';
  el.step = 'any';
  setupApp().append(el);
  el.focus();
  const seen: [string, boolean][] = [];
  for (const key of keys) {
    await userEvent.keyboard(key);
    seen.push(look(el));
  }
  return seen;
};

describe('実ブラウザ: bindInput の数の欄を打つ', () => {
  it.each([
    [['1', '.', '5'], 1.5],
    [['-', '3'], -3],
    [['-', '0', '.', '5'], -0.5],
    [['1', 'e', '2'], 100],
    [['1', '5', '{ArrowLeft}', '.'], 1.5], // カーソルを戻して、間に打つ
    [['1', '2', '{Backspace}', '{Backspace}'], NaN], // 全部消す
    [['1', '.', '{Backspace}', '{Backspace}', '7'], 7],
  ] as [string[], number][])('%j と打つ間、毎回描き直しても欄の文字とカーソルは壊れず、state は %d', async (keys, want) => {
    const expected = await plain(keys);
    const { app, field, writes } = mount(NaN);
    await flush();
    field.focus();
    writes.length = 0;
    for (const [i, key] of keys.entries()) {
      await userEvent.keyboard(key);
      await flush(); // state に数が入ったことによる描き直し
      app.other++; // 別の理由の描き直し
      app.renderNow();
      expect(look(field), `${i + 1} 打目`).toEqual(expected[i]);
      expect(app.n, `${i + 1} 打目の state`).toBe(expected[i]![0] === '' ? NaN : Number(expected[i]![0]) + 0); // + 0: 「-0」は 0 が入る
    }
    expect(app.n).toBe(want);
    expect(writes).toEqual([]);
    expect(document.activeElement).toBe(field);
  });

  it('前からある数を選んで打ち直す: 書きかけの間は NaN、前の数は残らない', async () => {
    const { app, field } = mount(12);
    field.focus();
    field.select();
    await userEvent.keyboard('-');
    await flush();
    expect([app.n, field.validity.badInput]).toEqual([NaN, true]);
    await userEvent.keyboard('4');
    await flush();
    expect([app.n, field.value]).toEqual([-4, '-4']);
  });
});

describe('実ブラウザ: bindInput の数の欄に、外から値を入れる', () => {
  it('フォーカスの無い欄には、NaN も別の数もすぐ出る', async () => {
    const { app, field } = mount(12);
    for (const [n, shown] of [[NaN, ''], [42, '42'], [0, '0'], [-1.5, '-1.5'], [Infinity, '']] as const) {
      app.n = n;
      await flush();
      expect(look(field)).toEqual([shown, false]);
    }
  });

  it('書きかけの「-」を残して離れた欄にも、別の数と NaN が出る (書きかけの文字は消える)', async () => {
    for (const [n, shown] of [[5, '5'], [NaN, '']] as const) {
      const { app, field } = mount(12);
      field.focus();
      field.select();
      await userEvent.keyboard('-');
      await flush();
      field.blur();
      expect([app.n, field.validity.badInput]).toEqual([NaN, true]);
      app.n = n;
      await flush();
      expect(look(field)).toEqual([shown, false]);
    }
  });

  it('フォーカスのある欄は打った文字のままで、離れたあとの描き直しで state の数になる (ほかの type と同じ)', async () => {
    const { app, field } = mount(1);
    field.focus();
    app.n = 99;
    await flush();
    expect(field.value).toBe('1');
    field.blur();
    app.other++;
    await flush();
    expect(field.value).toBe('99');
  });
});
