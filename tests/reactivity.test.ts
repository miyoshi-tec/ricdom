// Proxy リアクティビティ (設計書 §3.3): トップレベル代入・1段目オブジェクトへの代入は
// 追跡される。2段目以降は追跡されない (shallow copy 差し替えが canon)。ignore 配下は
// 追跡されない。v1 (tests/auto_inject_notify_child.test.js 等) の契約を移植。

import { describe, expect, it, vi } from 'vitest';
import { createReactiveState } from '../src/reactivity.js';
import { captureConsole } from './_helpers/console.js';
import { flushMicrotasks } from './_helpers/dom.js';

describe('createReactiveState', () => {
  it('トップレベル代入で notify が呼ばれる', () => {
    const notify = vi.fn();
    const state = createReactiveState({ count: 0 }, notify);
    state.count = 1;
    expect(notify).toHaveBeenCalledTimes(1);
    expect(state.count).toBe(1);
  });

  it('1段目オブジェクトのプロパティ代入でも notify が呼ばれる', () => {
    const notify = vi.fn();
    const state = createReactiveState({ user: { name: 'a' } }, notify);
    state.user.name = 'b';
    expect(notify).toHaveBeenCalledTimes(1);
    expect(state.user.name).toBe('b');
  });

  it('2段目以降 (プロパティのプロパティ) への代入は notify されない (開発時は、描き直しが続かなかったことを知らせる)', async () => {
    const warn = captureConsole('warn');
    const notify = vi.fn();
    const state = createReactiveState({ user: { address: { city: 'Tokyo' } } }, notify);
    state.user.address.city = 'Osaka'; // 代入自体は行われる (production と同じ結果)
    expect(notify).not.toHaveBeenCalled();
    expect(state.user.address.city).toBe('Osaka');
    // 警告は、同じタスクの終わり (queueMicrotask) に出る。詳しい条件は tests/devDeepAssignWarning.test.ts
    await flushMicrotasks();
    expect(warn.messages().length).toBe(1);
    expect(warn.said('the assignment to "user.address.city" was not followed by a redraw')).toBe(true);
    warn.restore();
  });

  it('1 段目の配列は、1 段目のオブジェクトと同じに中の代入も追跡する (alpha.47、設計書 §75)', () => {
    const notify = vi.fn();
    const state = createReactiveState({ list: [1, 2, 3] }, notify);
    state.list.push(4);
    expect(notify).toHaveBeenCalled();
    // 配列の置き換えも、今までどおりトップレベル代入として追跡される
    notify.mockClear();
    state.list = [...state.list, 5];
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('Map / Set / Date / DOM 要素は包まない: メソッドがそのまま使え、中身の変更は追跡しない (差し替えで再描画)', () => {
    for (const env of ['production', 'development']) {
      vi.stubEnv('NODE_ENV', env);
      const notify = vi.fn();
      const state = createReactiveState({ picked: new Set(['a']), byId: new Map([['a', 1]]), at: new Date(0), nested: { picked: new Set(['b']) } }, notify);
      expect(state.picked.has('a')).toBe(true);
      expect(state.byId.get('a')).toBe(1);
      expect(state.at.getTime()).toBe(0);
      expect(state.nested.picked.has('b')).toBe(true);
      state.picked.add('c');
      expect(notify).not.toHaveBeenCalled();
      state.picked = new Set([...state.picked, 'd']);
      expect(notify).toHaveBeenCalledTimes(1);
      expect([...state.picked]).toEqual(['a', 'c', 'd']);
      vi.unstubAllEnvs();
    }
  });

  it('クラスのインスタンスは、普通の object と同じく 1 段目まで追跡する', () => {
    const notify = vi.fn();
    class Model { n = 0; }
    const state = createReactiveState({ model: new Model() }, notify);
    state.model.n = 1;
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('深い代入の警告は、その state の形に合った書き方を勧める', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const state = createReactiveState({ user: { address: { city: 'a' } }, list: [{ n: 1 }] }, vi.fn());
    state.user.address.city = 'b';
    state.list[0]!.n = 2;
    await Promise.resolve();
    expect(warn.mock.calls.map((c) => String(c[0]).includes('app.user = { ...app.user }'))).toEqual([true, false]);
    expect(String(warn.mock.calls[1]![0])).toContain('app.list = [...app.list]');
    warn.mockRestore();
  });

  it('ignore 配下への代入は notify されない', () => {
    const notify = vi.fn();
    const state = createReactiveState<{ ignore: { cache: number } }>({ ignore: { cache: 0 } }, notify);
    state.ignore.cache = 1;
    expect(notify).not.toHaveBeenCalled();
    expect(state.ignore.cache).toBe(1);

    // ignore 自体へのトップレベル代入も notify されない
    state.ignore = { cache: 2 };
    expect(notify).not.toHaveBeenCalled();
  });

  it('delete も変更として notify される (ignore は除く)', () => {
    const notify = vi.fn();
    const state = createReactiveState<{ a?: number; ignore?: { b?: number } }>({ a: 1, ignore: { b: 1 } }, notify);
    delete state.a;
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('同じオブジェクトへの複数回アクセスは同じ子 Proxy を返す (参照安定)', () => {
    const notify = vi.fn();
    const state = createReactiveState({ user: { name: 'a' } }, notify);
    expect(state.user).toBe(state.user);
  });
});
