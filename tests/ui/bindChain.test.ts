// bind… に同じ名前のイベントの関数を渡すと、state を入れたあとで呼ぶ (2.0.0-alpha.49、数独を書いている AI の依頼 2026-12-15)。
// 7 つとも、本物の DOM のイベントから確かめる (jsdom)。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/index.js';
import * as ui from '../../src/ui/index.js';
import type { RicNode } from '../../src/types.js';
import { captureConsole, type CapturedConsole } from '../_helpers/console.js';
import { setupApp } from '../_helpers/dom.js';

type Loose = (...args: unknown[]) => RicNode;

const fire = (el: Element, type: string): void => {
  el.dispatchEvent(new Event(type, { bubbles: true }));
};

let warn: CapturedConsole;
beforeEach(() => {
  warn = captureConsole('warn');
});
afterEach(() => vi.restoreAllMocks());
const messages = (): string[] => warn.messages();

interface Case {
  name: string;
  event: 'oninput' | 'onchange';
  initial: unknown;
  // 部品を描く (渡した関数を、同じ名前のイベントに入れる)
  draw: (s: { v: never }, handler: (ev: Event) => void) => RicNode;
  // 利用者の操作をまねて、DOM のイベントを起こす
  act: (root: HTMLElement) => void;
  expected: unknown;
}

const cases: Case[] = [
  {
    name: 'bindInput',
    event: 'oninput',
    initial: 'a',
    draw: (s, h) => (ui.bindInput as Loose)(s, 'v', { oninput: h }),
    act: (root) => {
      const el = root.querySelector('input') as HTMLInputElement;
      el.value = 'ab';
      fire(el, 'input');
    },
    expected: 'ab',
  },
  {
    name: 'bindTextarea',
    event: 'oninput',
    initial: 'a',
    draw: (s, h) => (ui.bindTextarea as Loose)(s, 'v', { oninput: h }),
    act: (root) => {
      const el = root.querySelector('textarea') as HTMLTextAreaElement;
      el.value = 'ab';
      fire(el, 'input');
    },
    expected: 'ab',
  },
  {
    name: 'bindCheckbox',
    event: 'onchange',
    initial: false,
    draw: (s, h) => (ui.bindCheckbox as Loose)(s, 'v', { onchange: h }, 'label'),
    act: (root) => {
      const el = root.querySelector('input[type="checkbox"]') as HTMLInputElement;
      el.checked = true;
      fire(el, 'change');
    },
    expected: true,
  },
  {
    name: 'bindSelect',
    event: 'onchange',
    initial: 'x',
    draw: (s, h) => (ui.bindSelect as Loose)(s, 'v', { options: ['x', 'y'], onchange: h }),
    act: (root) => {
      const el = root.querySelector('select') as HTMLSelectElement;
      el.value = 'y';
      fire(el, 'change');
    },
    expected: 'y',
  },
  {
    name: 'bindRange',
    event: 'oninput',
    initial: 10,
    draw: (s, h) => (ui.bindRange as Loose)(s, 'v', { min: 0, max: 100, oninput: h }),
    act: (root) => {
      const el = root.querySelector('input[type="range"]') as HTMLInputElement;
      el.value = '40';
      fire(el, 'input');
    },
    expected: 40,
  },
  {
    name: 'bindRadiobutton',
    event: 'onchange',
    initial: 'x',
    draw: (s, h) => (ui.bindRadiobutton as Loose)(s, 'v', { options: ['x', 'y'], onchange: h }),
    act: (root) => {
      const el = root.querySelectorAll('input[type="radio"]')[1] as HTMLInputElement;
      el.checked = true;
      fire(el, 'change');
    },
    expected: 'y',
  },
  {
    name: 'bindColor',
    event: 'oninput',
    initial: '#000000',
    draw: (s, h) => (ui.bindColor as Loose)(s, 'v', { oninput: h }),
    act: (root) => {
      const el = root.querySelector('input[type="color"]') as HTMLInputElement;
      el.value = '#ff0000';
      fire(el, 'input');
    },
    expected: '#ff0000',
  },
];

describe('bind…: 同じ名前のイベントの関数は、state を入れたあとで呼ばれる', () => {
  it.each(cases)('$name: 関数が呼ばれた時点で、state は新しい値になっている', (c) => {
    const el = setupApp();
    const seen: unknown[] = [];
    const app = createApp(el, { v: c.initial as never }, (s) =>
      c.draw(s, () => {
        seen.push(s.v);
      }),
    );
    c.act(el);
    expect(app.v).toEqual(c.expected);
    expect(seen).toEqual([c.expected]); // 1 回だけ、新しい値で
    expect(messages().filter((m) => m.includes('is not used'))).toEqual([]);
  });

  it.each(cases)('$name: 関数を渡さなければ、今までどおり値を入れるだけ', (c) => {
    const el = setupApp();
    const app = createApp(el, { v: c.initial as never }, (s) => c.draw(s, undefined as never));
    c.act(el);
    expect(app.v).toEqual(c.expected);
  });

  it.each(cases)('$name: 関数の中でほかの state を変えても、描き直しは 1 回', async (c) => {
    const el = setupApp();
    let renders = 0;
    const app = createApp(el, { v: c.initial as never, other: 0, more: 0 }, (s) => {
      renders++;
      return c.draw(s as never, () => {
        s.other += 1;
        s.more += 1;
      });
    });
    const before = renders;
    c.act(el);
    await app.nextRender();
    expect(app.other).toBe(1);
    expect(app.more).toBe(1);
    expect(renders - before).toBe(1);
  });
});

describe('bind…: 値と checked は今までどおり bind のもの', () => {
  it('value / checked を渡すと知らせる。イベントの関数では知らせない', () => {
    const s = { name: 'x', agree: false };
    const node = (ui.bindInput as Loose)(s, 'name', { value: 'HACK', oninput: () => {} }) as unknown as { value: string };
    (ui.bindCheckbox as Loose)(s, 'agree', { checked: true, onchange: () => {} }, 'ok');
    expect(node.value).toBe('x');
    expect(messages()).toEqual([
      'ricdom: "value" given to bindInput is not used. bindInput reads it from the state.',
      'ricdom: "checked" given to bindCheckbox is not used. bindCheckbox reads it from the state.',
    ]);
  });
});

describe('bind…: 型', () => {
  it('同じ名前のイベントの関数は型でも書ける。value / checked は型のエラーのまま', () => {
    const s = { name: '', agree: false, vol: 1, role: 'a', c: '#000000' };
    ui.bindInput(s, 'name', { oninput: (ev) => void ev });
    ui.bindTextarea(s, 'name', { oninput: (ev) => void ev });
    ui.bindCheckbox(s, 'agree', { onchange: (ev) => void ev }, 'ok');
    ui.bindSelect(s, 'role', { options: ['a'], onchange: (ev) => void ev });
    ui.bindRange(s, 'vol', { oninput: (ev) => void ev });
    ui.bindRadiobutton(s, 'role', { options: ['a'], onchange: (ev) => void ev });
    ui.bindColor(s, 'c', { oninput: (ev) => void ev });
    // @ts-expect-error value は bind が state から読む
    ui.bindInput(s, 'name', { value: 'x' });
    // @ts-expect-error checked は bind が state から読む
    ui.bindCheckbox(s, 'agree', { checked: true }, 'ok');
    // 知らせは名前ごとに 1 回なので、ここでは数えない (上のテストが数えている)。型だけを見る
    expect(s.name).toBe('');
  });
});

describe('bind…: 関数の中で、同じ state をもう一度変える', () => {
  it('bindInput: state は関数が入れた値になる。フォーカスの無い欄は、次の描画でその値になる', async () => {
    const el = setupApp();
    const app = createApp(el, { v: '' }, (s) =>
      ui.bindInput(s, 'v', {
        oninput: () => {
          s.v = s.v.toUpperCase();
        },
      } as never),
    );
    const input = el.querySelector('input') as HTMLInputElement;
    input.value = 'abc';
    fire(input, 'input');
    expect(app.v).toBe('ABC');
    await app.nextRender();
    expect(input.value).toBe('ABC'); // フォーカスが無いので、描き直しで state の値になる
  });

  it('bindInput: フォーカスのある欄は、打った文字のまま (編集中ガード)。フォーカスが外れた次の描画でそろう', async () => {
    const el = setupApp();
    const app = createApp(el, { v: '', tick: 0 }, (s) =>
      ui.bindInput(s, 'v', {
        oninput: () => {
          s.v = s.v.toUpperCase();
        },
      } as never),
    );
    const input = el.querySelector('input') as HTMLInputElement;
    input.focus();
    input.value = 'abc';
    fire(input, 'input');
    await app.nextRender();
    expect(app.v).toBe('ABC');
    expect(input.value).toBe('abc');
    input.blur();
    app.tick += 1;
    await app.nextRender();
    expect(input.value).toBe('ABC');
  });

  it('bindCheckbox: 関数が元に戻すと、次の描画でチェックも戻る (checked はガードの外)', async () => {
    const el = setupApp();
    const app = createApp(el, { v: false }, (s) =>
      (ui.bindCheckbox as Loose)(s, 'v', {
        onchange: () => {
          s.v = false;
        },
      }),
    );
    const box = el.querySelector('input') as HTMLInputElement;
    box.focus();
    box.checked = true;
    fire(box, 'change');
    expect(app.v).toBe(false);
    await app.nextRender();
    expect(box.checked).toBe(false);
  });
});

describe('bind…: 本物のイベントでない物が渡る場面', () => {
  it('bindColor (rgba): 関数に渡るのは { target: { value } } だけの物。state は先に入っている', () => {
    const el = setupApp();
    const got: { value: string; state: string; isEvent: boolean }[] = [];
    const app = createApp(el, { v: 'rgba(0,0,0,0.5)' }, (s) =>
      ui.bindColor(s, 'v', {
        oninput: (ev: Event) => {
          got.push({ value: (ev.target as HTMLInputElement).value, state: s.v, isEvent: ev instanceof Event });
        },
      } as never),
    );
    const color = el.querySelector('input[type="color"]') as HTMLInputElement;
    color.value = '#ff0000';
    fire(color, 'input');
    expect(app.v).toBe('rgba(255,0,0,0.5)');
    expect(got).toEqual([{ value: 'rgba(255,0,0,0.5)', state: 'rgba(255,0,0,0.5)', isEvent: false }]);
  });

  it('bindRange (ホイール): 関数に渡るのは target (本物の input) だけの物。state は数で先に入っている', () => {
    const el = setupApp();
    const got: { value: string; state: number; isEvent: boolean; asNumber: number }[] = [];
    const app = createApp(el, { v: 10 }, (s) =>
      ui.bindRange(s, 'v', {
        min: 0,
        max: 100,
        step: 1,
        oninput: (ev: Event) => {
          got.push({ value: (ev.target as HTMLInputElement).value, state: s.v, isEvent: ev instanceof Event, asNumber: (ev.target as HTMLInputElement).valueAsNumber });
        },
      } as never),
    );
    const range = el.querySelector('input[type="range"]') as HTMLInputElement;
    range.focus();
    range.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
    expect(app.v).not.toBe(10);
    expect(got.length).toBe(1);
    expect(got[0]!.state).toBe(app.v);
    expect(got[0]!.value).toBe(String(app.v));
    expect(got[0]!.asNumber).toBe(app.v);
    expect(got[0]!.isEvent).toBe(false);
  });
});
