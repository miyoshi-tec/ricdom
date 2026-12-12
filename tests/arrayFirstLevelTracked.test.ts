// 1 段目の配列は、1 段目のオブジェクトと同じに扱う (2.0.0-alpha.47、設計書 §75)。
//
// 前は「state に直接置いた配列の中は追跡しない」という例外があった。規則は
// 「`s.x = …` と `s.x.y = …` は追跡される」の 1 つになる。`s.values[i] = n` は
// `s.x.y = …` の形なので、追跡される。
//
// 包むのは配列そのものだけで、要素は元の物のまま返す (`indexOf` や `===` が今までどおり
// 使える)。2 段目より深い所 (`s.users[i].name = …`、2 次元の盤の `s.grid[r][c] = …`) は、
// 今までどおり追跡しない。開発用のビルドは警告する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReactiveState } from '../src/reactivity.js';
import { flushMicrotasks } from './_helpers/dom.js';

describe.each(['production', 'development'])('1 段目の配列 (%s)', (env) => {
  let originalNodeEnv: string | undefined;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = env;
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    warnSpy.mockRestore();
  });

  it('要素への代入 (s.values[i] = n) で描き直しを頼み、警告しない', async () => {
    const notify = vi.fn();
    const raw = { values: [1, 2, 3] };
    const s = createReactiveState(raw, notify);
    s.values[1] = 9;
    expect(notify).toHaveBeenCalled();
    expect(raw.values).toEqual([1, 9, 3]);
    await flushMicrotasks();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['push', (a: number[]) => a.push(4)],
    ['pop', (a: number[]) => a.pop()],
    ['splice', (a: number[]) => a.splice(0, 1)],
    ['sort', (a: number[]) => a.sort((x, y) => y - x)],
    ['reverse', (a: number[]) => a.reverse()],
    ['length = 0', (a: number[]) => { a.length = 0; }],
    ['delete a[0]', (a: number[]) => { delete a[0]; }],
  ] as const)('%s で描き直しを頼み、警告しない', async (_name, op) => {
    const notify = vi.fn();
    const s = createReactiveState({ values: [3, 1, 2] }, notify);
    op(s.values);
    expect(notify).toHaveBeenCalled();
    await flushMicrotasks();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('1 行だけ差し替える (s.todos[i] = { ...s.todos[i], done: true }) で描き直しを頼む', () => {
    const notify = vi.fn();
    const raw = { todos: [{ text: 'a', done: false }] };
    const s = createReactiveState(raw, notify);
    s.todos[0] = { ...s.todos[0]!, done: true };
    expect(notify).toHaveBeenCalled();
    expect(raw.todos[0]).toEqual({ text: 'a', done: true });
  });

  it('読むだけ (map / filter / for...of / length / Array.isArray / JSON.stringify) では描き直しを頼まない', async () => {
    const notify = vi.fn();
    const s = createReactiveState({ values: [1, 2, 3] }, notify);
    expect(s.values.map((v) => v * 2)).toEqual([2, 4, 6]);
    expect(s.values.filter((v) => v > 1)).toEqual([2, 3]);
    const seen: number[] = [];
    for (const v of s.values) seen.push(v);
    expect(seen).toEqual([1, 2, 3]);
    expect(s.values.length).toBe(3);
    expect(Array.isArray(s.values)).toBe(true);
    expect(JSON.stringify(s.values)).toBe('[1,2,3]');
    expect(notify).not.toHaveBeenCalled();
    await flushMicrotasks();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('2 段目より深い所 (s.users[i].name、s.grid[r][c]) は追跡しない。開発用のビルドだけ警告する', async () => {
    const notify = vi.fn();
    const s = createReactiveState({ users: [{ name: 'a' }], grid: [[0, 0], [0, 0]] }, notify);
    s.users[0]!.name = 'z';
    s.grid[1]![1] = 5;
    expect(notify).not.toHaveBeenCalled();
    await flushMicrotasks();
    const messages = warnSpy.mock.calls.map((c) => String(c[0]));
    if (env === 'development') {
      expect(messages.some((m) => m.includes('"users[0].name"'))).toBe(true);
      expect(messages.some((m) => m.includes('"grid[1][1]"'))).toBe(true);
    } else {
      expect(messages).toEqual([]);
    }
  });

  it('2 段目の配列のメソッド (s.grid[0].push) は追跡しない。開発用のビルドの警告は、代入と同じ説明', async () => {
    const notify = vi.fn();
    const s = createReactiveState({ grid: [[0]] }, notify);
    s.grid[0]!.push(1);
    expect(notify).not.toHaveBeenCalled();
    await flushMicrotasks();
    if (env === 'development') {
      expect(warnSpy).toHaveBeenCalledTimes(1);
      const message = String(warnSpy.mock.calls[0]![0]);
      expect(message).toContain('"grid[0].push()"');
      expect(message).toContain('only app.x = … and app.x.y = … are tracked');
    } else {
      expect(warnSpy).not.toHaveBeenCalled();
    }
  });

  it('ignore の下の配列は追跡しない', () => {
    const notify = vi.fn();
    const s = createReactiveState({ ignore: { cache: [1] } as { cache: number[] }, list: [1] }, notify);
    s.ignore.cache.push(2);
    expect(notify).not.toHaveBeenCalled();
  });

  it('state から読んだ物を配列に入れる (s.history.push(s.current)) と、渡したオブジェクトには元の物が入る', () => {
    const raw = { current: { n: 1 }, history: [] as Array<{ n: number }> };
    const s = createReactiveState(raw, () => {});
    s.history.push(s.current);
    s.history[1] = s.current;
    expect(raw.history[0]).toBe(raw.current);
    expect(raw.history[1]).toBe(raw.current);
    expect(() => structuredClone(raw)).not.toThrow();
  });

  it('同じ配列を入れ直す (s.values = s.values) と、渡したオブジェクトには元の配列が入る', () => {
    const raw = { values: [1, 2] };
    const original = raw.values;
    const s = createReactiveState(raw, () => {});
    s.values = s.values;
    expect(raw.values).toBe(original);
    expect(() => structuredClone(raw)).not.toThrow();
  });
});

describe('1 段目の配列: 本番用のビルドの同一性と複製', () => {
  let originalNodeEnv: string | undefined;

  beforeEach(() => {
    originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('要素は元の物のまま返す: push した物を indexOf で探せ、=== で比べられる', () => {
    const raw = { users: [{ name: 'a' }] };
    const s = createReactiveState(raw, () => {});
    const u = { name: 'b' };
    s.users.push(u);
    expect(s.users.indexOf(u)).toBe(1);
    expect(s.users.includes(u)).toBe(true);
    expect(s.users[1]).toBe(u);
    expect(s.users[0]).toBe(raw.users[0]);
    expect(() => structuredClone(s.users[0])).not.toThrow();
  });

  it('state から読んだ配列そのものは structuredClone できない (Proxy)。渡したオブジェクトと写しはできる', () => {
    const raw = { values: [1, 2, 3] };
    const s = createReactiveState(raw, () => {});
    expect(() => structuredClone(s.values)).toThrow();
    expect(() => structuredClone(raw.values)).not.toThrow();
    expect(() => structuredClone([...s.values])).not.toThrow();
  });
});
