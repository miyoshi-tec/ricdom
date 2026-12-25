// 実ブラウザ契約テスト: key 付きの並べ替えで要素が移されても、その要素の動き (CSS の animation と
// transition) が切れない (2.0.0-alpha.52)。
//
// key 付きの子の並べ替えは、要素を DOM の中で移す (dom.ts)。insertBefore で移すと、要素は一度
// DOM から外れた扱いになり、走っている @keyframes は 0 秒に戻り、transition は打ち切られる
// (回り続けるアイコンや、色が変わる途中の行が、並べ替えのたびにやり直しになる)。ブラウザに
// Element.moveBefore() があれば、それで移す — 要素の状態 (動き・フォーカス・スクロール位置) を
// 保ったまま移せる。無いブラウザ (2026-12 時点の Safari、Firefox 143 まで) では、従来どおり insertBefore で移す。
//
// フォーカスのある要素を含む行だけは、moveBefore のあるブラウザでも insertBefore で移す。Chromium 140 の
// moveBefore は、フォーカスのある入力欄ごと移すと、フォーカスは残るのにカーソルが消えて文字が入らなく
// なるため (入力欄の側の確かめは focusOnReorder.test.ts)。
//
// テストは moveBefore の有無で分ける (ブラウザの名前では分けない):
//   - moveBefore のあるブラウザ: 移された要素の動きとスクロール位置が続く
//   - moveBefore の無いブラウザ: 従来どおり並べ替わる。移されない行の動き・スクロール位置・フォーカスは続く。
//     どのブラウザでも確かめるため、moveBefore のあるブラウザでは、一時的に消して同じテストを走らせる
//
// jsdom には CSS の動きも moveBefore も無いので、実ブラウザで確かめる。

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { motionAt, setupApp, until } from '../_helpers/dom.js';
import { expectScrollTop } from '../_helpers/scroll.js';

type RowsState = { rows: string[]; hot: string };

// 4 行の keyed のリスト。どの行も回り続け (animation)、hot の行は色が 1 秒かけて変わる (transition)
const mountRows = () => {
  const app = setupApp();
  const style = document.createElement('style');
  style.textContent = `
    @keyframes rkm-spin { to { rotate: 360deg; } }
    .rkm { animation: rkm-spin 4s linear infinite; opacity: 1; transition: opacity 1s linear; width: 80px; height: 40px; overflow: auto; }
    .rkm.hot { opacity: 0; }
    .rkm > div { height: 200px; }`;
  document.head.appendChild(style);
  const handle = createApp('#app', { rows: ['a', 'b', 'c', 'd'], hot: '' } as RowsState, (s) => ({
    tag: 'ul',
    children: s.rows.map((k) => ({ tag: 'li', key: k, id: `rkm-${k}`, class: { rkm: true, hot: s.hot === k }, children: [{ tag: 'div', children: [k, { tag: 'input', id: `rkm-in-${k}` }] }] })),
  }));
  handle.renderNow();
  const order = (): string => [...app.querySelectorAll('li')].map((li) => li.id.slice(-1)).join('');
  return { app, handle, order, cleanup: () => style.remove() };
};

const spinOf = (el: Element): Animation => el.getAnimations().find((a) => (a as CSSAnimation).animationName === 'rkm-spin')!;
const rowOf = (k: string): HTMLElement => document.getElementById(`rkm-${k}`)!;

// 機能の検出: Element.moveBefore。公開資料では Chrome 133 から。Firefox は 144 から (CI の Firefox 141 には無い)、Safari (WebKit 26) には無い
const HAS_MOVE_BEFORE = 'moveBefore' in Element.prototype;

// moveBefore の無いブラウザと同じ状態にして fn を走らせる (あれば一時的に消し、終わったら戻す。無ければそのまま)
const withoutMoveBefore = async (fn: () => Promise<void> | void): Promise<void> => {
  const proto = Element.prototype as unknown as { moveBefore?: unknown };
  const saved = Object.getOwnPropertyDescriptor(proto, 'moveBefore');
  if (saved) Object.defineProperty(proto, 'moveBefore', { value: undefined, configurable: true, writable: true });
  try {
    await fn();
  } finally {
    if (saved) Object.defineProperty(proto, 'moveBefore', saved);
  }
};

let cleanup: (() => void) | undefined;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});

describe.runIf(HAS_MOVE_BEFORE)('実ブラウザ: moveBefore のあるブラウザでは、key 付きの並べ替えで移された要素の動きが切れない (2.0.0-alpha.52)', () => {
  it('先頭の行が末尾へ移っても、その行の @keyframes は続きから走る (0 秒に戻らない)', async () => {
    const m = mountRows();
    cleanup = m.cleanup;
    const a = rowOf('a');
    const spin = spinOf(a);
    await motionAt(() => a, 150);
    const before = Number(spin.currentTime);
    expect(before).toBeGreaterThan(50);
    m.handle.rows = ['b', 'c', 'd', 'a'];
    m.handle.renderNow();
    expect(m.order()).toBe('bcda');
    expect(rowOf('a')).toBe(a); // 要素は作り直されていない
    expect(spinOf(a)).toBe(spin); // 同じ動きが続いている
    expect(Number(spin.currentTime)).toBeGreaterThanOrEqual(before);
  });

  it('逆順の並べ替え (4 個中 3 個が移される) でも、どの行の @keyframes も続きから走る', async () => {
    const m = mountRows();
    cleanup = m.cleanup;
    const els = ['a', 'b', 'c', 'd'].map(rowOf);
    const spins = els.map(spinOf);
    for (const el of els) await motionAt(() => el, 150);
    const before = spins.map((s) => Number(s.currentTime));
    m.handle.rows = ['d', 'c', 'b', 'a'];
    m.handle.renderNow();
    expect(m.order()).toBe('dcba');
    els.forEach((el, i) => {
      expect(spinOf(el)).toBe(spins[i]);
      expect(Number(spins[i]!.currentTime)).toBeGreaterThanOrEqual(before[i]!);
    });
  });

  it('transition の途中の行が移されても、transition は打ち切られない (途中の値から続く)', async () => {
    const m = mountRows();
    cleanup = m.cleanup;
    const a = rowOf('a');
    expect(getComputedStyle(a).opacity).toBe('1'); // 変える前の値をブラウザに計算させる (無いと transition が始まらない)
    m.handle.hot = 'a';
    m.handle.renderNow();
    await until(() => Number(getComputedStyle(a).opacity) < 0.8, '薄くなる途中 (1 秒のうち 0.2 秒) まで進む');
    const mid = Number(getComputedStyle(a).opacity);
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(0);
    m.handle.rows = ['b', 'c', 'd', 'a'];
    m.handle.renderNow();
    expect(m.order()).toBe('bcda');
    const after = Number(getComputedStyle(a).opacity);
    // 打ち切られると、終わりの値 (0) に飛ぶ
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(mid);
    expect(a.getAnimations().some((x) => x instanceof CSSTransition)).toBe(true);
  });

  it('移された行のスクロール位置が残る', () => {
    const m = mountRows();
    cleanup = m.cleanup;
    const a = rowOf('a');
    a.scrollTop = 60;
    expectScrollTop(a, 60, '前提: スクロールできる高さがある');
    m.handle.rows = ['b', 'c', 'd', 'a'];
    m.handle.renderNow();
    expect(m.order()).toBe('bcda');
    expectScrollTop(a, 60, '移された行');
  });

  it('並べ替えと同時に新しい行を足しても、足した行は入り、移された行の動きは続く', async () => {
    const m = mountRows();
    cleanup = m.cleanup;
    const a = rowOf('a');
    const spin = spinOf(a);
    await motionAt(() => a, 150);
    const before = Number(spin.currentTime);
    m.handle.rows = ['x', 'b', 'c', 'd', 'a', 'y'];
    m.handle.renderNow();
    expect(m.order()).toBe('xbcday');
    expect(spinOf(a)).toBe(spin);
    expect(Number(spin.currentTime)).toBeGreaterThanOrEqual(before);
  });

  it('ほかの行の入力欄にフォーカスがあっても、移された行の動きは続き、フォーカスも入力欄に残る', async () => {
    const m = mountRows();
    cleanup = m.cleanup;
    const a = rowOf('a');
    const input = document.getElementById('rkm-in-c') as HTMLInputElement;
    input.focus(); // 行が回り続けているので、クリックではなく focus() で当てる
    await userEvent.keyboard('hello');
    const spin = spinOf(a);
    await motionAt(() => a, 150);
    const before = Number(spin.currentTime);
    m.handle.rows = ['b', 'c', 'd', 'a'];
    m.handle.renderNow();
    expect(m.order()).toBe('bcda');
    expect(spinOf(a)).toBe(spin);
    expect(Number(spin.currentTime)).toBeGreaterThanOrEqual(before);
    expect(document.activeElement).toBe(input);
    await userEvent.keyboard('X');
    expect(input.value).toBe('helloX');
  });
});

describe('実ブラウザ: フォーカスのある入力欄を含む行の並べ替え (moveBefore の有無によらず insertBefore で移す)', () => {
  it('フォーカスのある入力欄を含む行が移されたときは、続きを打てる (この行の動きだけは、やり直しになる)', async () => {
    const m = mountRows();
    cleanup = m.cleanup;
    const a = rowOf('a');
    const input = document.getElementById('rkm-in-a') as HTMLInputElement;
    input.focus(); // 行が回り続けているので、クリックではなく focus() で当てる
    await userEvent.keyboard('hello');
    input.setSelectionRange(2, 2);
    await motionAt(() => a, 150);
    m.handle.rows = ['b', 'c', 'd', 'a'];
    m.handle.renderNow();
    expect(m.order()).toBe('bcda');
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 2]);
    await userEvent.keyboard('X');
    expect(input.value).toBe('heXllo');
    expect(Number(spinOf(a).currentTime)).toBeLessThan(100); // insertBefore で移したので、0 秒からやり直し
  });
});

// moveBefore の無いブラウザで ricdom が約束すること (上の describe と対になる)。moveBefore のあるブラウザでも、
// 一時的に消して走らせる (どのブラウザの CI でも、この経路が確かめられる)
describe('実ブラウザ: moveBefore の無いブラウザでも、key 付きの並べ替えは従来どおり働く', () => {
  it('並べ替わり、要素は作り直されない。移された行の動きはやり直しになり、移されない行の動きは続く', async () => {
    await withoutMoveBefore(async () => {
      const m = mountRows();
      cleanup = m.cleanup;
      const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(rowOf);
      const stay = [b!, c!, d!];
      const staySpins = stay.map(spinOf);
      for (const el of stay) await motionAt(() => el, 150);
      const before = staySpins.map((s) => Number(s.currentTime));
      m.handle.rows = ['b', 'c', 'd', 'a'];
      m.handle.renderNow();
      expect(m.order()).toBe('bcda');
      expect(rowOf('a')).toBe(a);
      // insertBefore で移された要素の @keyframes は 0 秒からやり直しになる (ブラウザの事実)
      expect(Number(spinOf(a!).currentTime)).toBeLessThan(50);
      // 移されない行 (b・c・d) は DOM から外れないので、同じ動きが続く
      stay.forEach((el, i) => {
        expect(spinOf(el), `${el.id} の動き`).toBe(staySpins[i]);
        expect(Number(staySpins[i]!.currentTime)).toBeGreaterThanOrEqual(before[i]!);
      });
    });
  });

  it('移されない行のスクロール位置は残る', async () => {
    await withoutMoveBefore(() => {
      const m = mountRows();
      cleanup = m.cleanup;
      const b = rowOf('b');
      b.scrollTop = 60;
      expectScrollTop(b, 60, '前提: スクロールできる高さがある');
      m.handle.rows = ['b', 'c', 'd', 'a'];
      m.handle.renderNow();
      expect(m.order()).toBe('bcda');
      expectScrollTop(b, 60, '移されない行');
    });
  });

  it('並べ替えと同時に新しい行を足しても、並びは state のとおりになり、移されない行の動きは続く', async () => {
    await withoutMoveBefore(async () => {
      const m = mountRows();
      cleanup = m.cleanup;
      const b = rowOf('b');
      const spin = spinOf(b);
      await motionAt(() => b, 150);
      const before = Number(spin.currentTime);
      m.handle.rows = ['x', 'b', 'c', 'd', 'a', 'y'];
      m.handle.renderNow();
      expect(m.order()).toBe('xbcday');
      expect(spinOf(b)).toBe(spin);
      expect(Number(spin.currentTime)).toBeGreaterThanOrEqual(before);
    });
  });

  it('ほかの行の入力欄にフォーカスがあっても、フォーカスは入力欄に残り、続きを打てる', async () => {
    await withoutMoveBefore(async () => {
      const m = mountRows();
      cleanup = m.cleanup;
      const input = document.getElementById('rkm-in-c') as HTMLInputElement;
      input.focus(); // 行が回り続けているので、クリックではなく focus() で当てる
      await userEvent.keyboard('hello');
      m.handle.rows = ['b', 'c', 'd', 'a'];
      m.handle.renderNow();
      expect(m.order()).toBe('bcda');
      expect(document.activeElement).toBe(input);
      await userEvent.keyboard('X');
      expect(input.value).toBe('helloX');
    });
  });
});
