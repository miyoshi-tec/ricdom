// 実ブラウザ: bind… に渡した同じ名前のイベントの関数 (2.0.0-alpha.49、数独を書いている AI の依頼 2026-12-15)。
// 本物のキー入力・クリックで、state を入れたあとに関数が呼ばれること、描き直しの回数、
// 関数の中で同じ state を変えたときの入力欄の見え方 (編集中ガード) を確かめる。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { bindCheckbox, bindColor, bindInput, bindRange, bindSelect } from '../../src/ui/bind.js';
import { uiCol } from '../../src/ui/col.js';
import { uiText } from '../../src/ui/text.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: bind… に渡したイベントの関数', () => {
  it('bindInput: 1 文字打つたびに 1 回、新しい値が入ったあとで呼ばれる。ほかの state を変えても描き直しは打鍵ごとに 1 回', async () => {
    const root = setupApp();
    const seen: string[] = [];
    let renders = 0;
    const app = createApp('#app', { name: '', count: 0, log: '' }, (s) => {
      renders++;
      return uiCol(
        bindInput(s, 'name', {
          'aria-label': 'name',
          oninput: () => {
            seen.push(s.name);
            s.count = s.name.length;
            s.log = `typed ${s.name}`;
          },
        }),
        uiText({ id: 'out' }, `${s.count} / ${s.log}`),
      );
    });
    await flush();
    const before = renders;
    const input = root.querySelector('input') as HTMLInputElement;
    for (const ch of ['a', 'b', 'c']) {
      await userEvent.type(input, ch);
      await flush();
    }
    expect(seen).toEqual(['a', 'ab', 'abc']);
    expect(app.count).toBe(3);
    expect(root.querySelector('#out')!.textContent).toBe('3 / typed abc');
    expect(renders - before).toBe(3); // 打鍵 3 回 = 描き直し 3 回 (関数の中の代入 2 つが増やさない)
    expect(input.value).toBe('abc');
  });

  it('bindInput: 関数の中で同じ state を変えると、state はその値。フォーカスのある欄は打った文字のままで、キャレットも動かない', async () => {
    const root = setupApp();
    const app = createApp('#app', { code: '', tick: 0 }, (s) =>
      bindInput(s, 'code', {
        'aria-label': 'code',
        oninput: () => {
          s.code = s.code.toUpperCase();
        },
      }),
    );
    await flush();
    const input = root.querySelector('input') as HTMLInputElement;
    await userEvent.type(input, 'abd');
    await flush();
    expect(app.code).toBe('ABD');
    expect(input.value).toBe('abd'); // 編集中ガード: フォーカスのある欄の value は書き戻さない
    // 途中に 1 文字入れても、キャレットは打った場所の次に残る
    input.setSelectionRange(2, 2);
    await userEvent.keyboard('c');
    await flush();
    expect(app.code).toBe('ABCD');
    expect(input.value).toBe('abcd');
    expect(input.selectionStart).toBe(3);
    // フォーカスが外れた次の描画で、欄も state の値になる
    input.blur();
    app.tick += 1;
    await flush();
    expect(input.value).toBe('ABCD');
  });

  it('bindCheckbox: クリックで state が入り、そのあとで呼ばれる。関数が元に戻すと、チェックも戻る', async () => {
    const root = setupApp();
    const seen: boolean[] = [];
    const app = createApp('#app', { agree: false, locked: true }, (s) =>
      bindCheckbox(
        s,
        'agree',
        {
          onchange: () => {
            seen.push(s.agree);
            if (s.locked) s.agree = false;
          },
        },
        'agree',
      ),
    );
    await flush();
    const box = root.querySelector('input') as HTMLInputElement;
    await userEvent.click(box);
    await flush();
    expect(seen).toEqual([true]);
    expect(app.agree).toBe(false);
    expect(box.checked).toBe(false);
    app.locked = false;
    await userEvent.click(box);
    await flush();
    expect(app.agree).toBe(true);
    expect(box.checked).toBe(true);
  });

  it('bindSelect: 選ぶと state が入り、そのあとで呼ばれる', async () => {
    const root = setupApp();
    const seen: string[] = [];
    const app = createApp('#app', { role: 'viewer', note: '' }, (s) =>
      uiCol(
        bindSelect(s, 'role', {
          options: ['viewer', 'editor', 'admin'],
          'aria-label': 'role',
          onchange: () => {
            seen.push(s.role);
            s.note = `role is ${s.role}`;
          },
        }),
        uiText({ id: 'note' }, s.note),
      ),
    );
    await flush();
    await userEvent.selectOptions(root.querySelector('select') as HTMLSelectElement, 'admin');
    await flush();
    expect(seen).toEqual(['admin']);
    expect(app.role).toBe('admin');
    expect(root.querySelector('#note')!.textContent).toBe('role is admin');
  });

  it('bindRange: キーで動かすと数で入り、そのあとで呼ばれる', async () => {
    const root = setupApp();
    const seen: number[] = [];
    const app = createApp('#app', { vol: 10 }, (s) =>
      bindRange(s, 'vol', {
        min: 0,
        max: 100,
        step: 1,
        oninput: () => {
          seen.push(s.vol);
        },
      }),
    );
    await flush();
    const range = root.querySelector('input[type="range"]') as HTMLInputElement;
    range.focus();
    await userEvent.keyboard('{ArrowRight}');
    await flush();
    expect(app.vol).toBe(11);
    expect(seen).toEqual([11]);
  });

  it('bindColor (rgba): 透明度を動かすと rgba の文字で入り、関数には { target: { value } } だけの物が渡る', async () => {
    const root = setupApp();
    const got: { fromEvent: string; fromState: string; isEvent: boolean }[] = [];
    const app = createApp('#app', { c: 'rgba(0,0,0,0.5)' }, (s) =>
      bindColor(s, 'c', {
        oninput: (ev: Event) => {
          got.push({ fromEvent: (ev.target as HTMLInputElement).value, fromState: s.c, isEvent: ev instanceof Event });
        },
      }),
    );
    await flush();
    const alpha = root.querySelector('input[type="range"]') as HTMLInputElement;
    alpha.focus();
    await userEvent.keyboard('{ArrowRight}');
    await flush();
    expect(got.length).toBe(1);
    expect(got[0]!.fromEvent).toBe(app.c);
    expect(got[0]!.fromState).toBe(app.c);
    expect(got[0]!.isEvent).toBe(false);
    expect(app.c).not.toBe('rgba(0,0,0,0.5)');
  });
});
