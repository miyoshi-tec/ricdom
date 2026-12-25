// 開発用の知らせ (2.0.0-alpha.60、第 4 回の AI の実験の報告): 書いても何も起きない・終わらない書き方に、直し方を 1 回だけ知らせる。
// どれも、ほかのライブラリの書き方を持ち込んだときに起き、前は何も出なかった (React の className・style の数・onClick、
// render の中の代入)。正しい書き方を責めないことも、ここで確かめる。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { _resetToldForTest } from '../src/dom.js';
import { uiButton } from '../src/ui/button.js';
import { captureConsole, type CapturedConsole } from './_helpers/console.js';
import { setupApp } from './_helpers/dom.js';

type Loose = any;
let warn: CapturedConsole;
let error: CapturedConsole;
beforeEach(() => {
  _resetToldForTest();
  warn = captureConsole('warn');
  error = captureConsole('error');
});
afterEach(() => {
  warn.restore();
  error.restore();
});
const draw = (node: Loose): HTMLElement => {
  const root = setupApp();
  const app = createApp(root, {}, () => node);
  app.renderNow();
  return root;
};

describe('属性の名前', () => {
  it('className と htmlFor は、HTML の名前を知らせる', () => {
    draw([{ tag: 'p', className: 'a' }, { tag: 'label', htmlFor: 'b' }, uiButton({ className: 'c' } as Loose, 'x')]);
    expect(warn.messages()).toEqual(['ricdom: "className" has no effect. Write class.', 'ricdom: "htmlFor" has no effect. Write for.']);
  });

  it('onClick・on_click は onclick と書く。要素に無いイベントなら、名前を確かめるように知らせる', () => {
    const f = (): void => {};
    draw([{ tag: 'button', onClick: f }, { tag: 'button', on_click: f }, { tag: 'input', onOpenChange: f }, { tag: 'p', transform: f }]);
    expect(warn.messages()).toEqual([
      'ricdom: "onClick" is not an event handler and has no effect. Write onclick.',
      'ricdom: "on_click" is not an event handler and has no effect. Write onclick.',
      'ricdom: "onOpenChange" received a function and has no effect. An element takes a function only as an event handler (onclick, oninput, …). Check the name.',
      'ricdom: "transform" received a function and has no effect. An element takes a function only as an event handler (onclick, oninput, …). Check the name.',
    ]);
  });
});

describe('style の数', () => {
  it('単位が要る所に数を書くと、px を付けた書き方を知らせる (名前ごとに 1 回)', () => {
    const root = draw([{ tag: 'p', style: { marginTop: 8 } }, { tag: 'p', style: { marginTop: 4, 'font-size': 12 } }]);
    expect(root.querySelector('p')!.style.marginTop).toBe('');
    expect(warn.messages()).toEqual([
      "ricdom: style marginTop: 8 has no effect, because CSS needs a unit. Write '8px'.",
      "ricdom: style fontSize: 12 has no effect, because CSS needs a unit. Write '12px'.",
    ]);
  });

  it('数のままでよい所・0・CSS 変数・文字列は、黙っている', () => {
    draw({ tag: 'p', style: { opacity: 0.5, flex: 1, lineHeight: 1.5, zIndex: 3, fontWeight: 700, order: -1, marginTop: 0, '--n': 8, width: '8px' } });
    expect(warn.messages()).toEqual([]);
  });

  it('前の値が残る変わり方でも気づく', () => {
    const root = setupApp();
    const app = createApp(root, { w: '4px' as string | number }, (s) => ({ tag: 'p', style: { width: s.w } }));
    app.w = 9;
    app.renderNow();
    expect(warn.messages()).toEqual(["ricdom: style width: 9 has no effect, because CSS needs a unit. Write '9px'."]);
  });
});

describe('予約された名前のキー', () => {
  it('state に refs などがあると、読めないことを知らせる', () => {
    createApp(setupApp(), { refs: [1], items: [] }, () => null);
    expect(error.messages()).toEqual([
      'ricdom: "refs" in the state cannot be read: render, renderNow, nextRender, unmount and refs are reserved names. Rename the key.',
    ]);
  });
});

describe('描くたびの代入', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());
  const frames = (n: number): void => {
    for (let i = 0; i < n; i++) vi.advanceTimersToNextTimer();
  };

  it('render の中の代入が続くと、描画が終わらないことを 1 回知らせる (描画は止めない)', () => {
    let draws = 0;
    const app = createApp(setupApp(), { items: [3, 1], sorted: [] as number[] }, (s) => {
      draws++;
      s.sorted = [...s.items].sort();
      return null;
    });
    frames(90);
    expect(warn.messages()).toEqual([]);
    frames(200);
    expect(draws).toBeGreaterThan(200);
    expect(warn.messages()).toEqual([
      'ricdom: render assigns to the state in every drawing, so the page is drawn again without end. Compute the value in a const, or assign in an event handler. The stack of this message shows the line.',
    ]);
    app.unmount();
  });

  // 元の値が変わったときだけ計算し直す書き方。元の値が毎フレーム変わると、描くたびに代入があるが、止まれば描画も止まる
  it('外の代入に合わせて render の中で書き直すのは、続いても黙っている。外の代入が止まれば、描画も止まる', () => {
    let draws = 0;
    const app = createApp(setupApp(), { t: 0, key: -1, cache: 0 }, (s) => {
      draws++;
      if (s.key !== s.t) {
        s.key = s.t;
        s.cache = s.t * 2;
      }
      return String(s.cache);
    });
    for (let i = 0; i < 300; i++) {
      app.t++;
      vi.advanceTimersToNextTimer();
    }
    const before = draws;
    frames(10);
    expect(draws - before).toBeLessThan(3);
    expect(warn.messages()).toEqual([]);
    app.unmount();
  });

  it('render の外の代入 (アニメーションなど) と、何回かで落ち着く代入は、黙っている', () => {
    const app = createApp(setupApp(), { t: 0, n: 0 }, (s) => {
      if (s.n < 20) s.n++;
      return String(s.t);
    });
    for (let i = 0; i < 300; i++) {
      app.t = i;
      vi.advanceTimersToNextTimer();
    }
    expect(warn.messages()).toEqual([]);
    app.unmount();
  });
});
