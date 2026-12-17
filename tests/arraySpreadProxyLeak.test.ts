// 深い更新の正規の書き方 (canon) `app.pages = [...app.pages]` で、渡したオブジェクトに Proxy が入らないこと。
//
// 経緯: 2.0.0-alpha.11〜13 は、開発用のビルドだけが 2 段目の値を警告用の Proxy で包んでいたため、spread で
// 読んだ要素がその Proxy になり、渡したオブジェクトに書き戻っていた (パイロット第 9 号 App-A の報告。
// `structuredClone(state)` が DataCloneError)。alpha.13 は代入した値を奥までたどって元の物に戻して直した。
// 2.0.0-alpha.49 で警告用の Proxy そのものを廃止し (設計書 §79)、2 段目の値は両方のビルドで入れた物そのものを
// 返す。spread で読んだ要素は元の物なので、たどって戻す処理が無くても Proxy は入らない。

import { types } from 'node:util';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createReactiveState } from '../src/reactivity.js';

describe.each(['development', 'production'])('配列の spread で、渡したオブジェクトに Proxy が入らない (%s)', (env) => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', env); // テストのあとに tests/_helpers/setupUnit.ts が元に戻す
  });

  it('spread の前もあとも、渡したオブジェクトの要素は元の物 (Proxy ではない)', () => {
    const raw = { pages: [{ x: 1 }] };
    const first = raw.pages[0];
    const state = createReactiveState(raw, () => {});
    state.pages = [...state.pages];
    expect(types.isProxy(raw.pages)).toBe(false);
    expect(raw.pages[0]).toBe(first);
  });

  it('入れ子の spread ({ ...pages[0], nodes: [...pages[0].nodes] }) でも Proxy が入らない', () => {
    const raw = { pages: [{ page: { width: 1 }, nodes: [1, 2] as number[] }] };
    const state = createReactiveState(raw, () => {});
    state.pages[0]!.page.width = 2;
    state.pages = [{ ...state.pages[0]!, nodes: [...state.pages[0]!.nodes] }];
    expect(types.isProxy(raw.pages[0])).toBe(false);
    expect(types.isProxy(raw.pages[0]!.nodes)).toBe(false);
    expect(types.isProxy(raw.pages[0]!.page)).toBe(false);
  });

  it('spread を 3 回繰り返しても structuredClone(渡したオブジェクト) が通る', () => {
    const raw = { pages: [{ page: { width: 1 }, nodes: [1, 2] as number[] }] };
    const state = createReactiveState(raw, () => {});
    for (let i = 0; i < 3; i++) {
      state.pages[0]!.page.width = i;
      state.pages = [...state.pages];
    }
    expect(() => structuredClone(raw)).not.toThrow();
  });

  it('代入した配列は、写さずにそのまま入る', () => {
    const raw: { pages: unknown[] } = { pages: [{ x: 1 }] };
    const state = createReactiveState(raw, () => {});
    const fresh = [{ x: 9 }];
    state.pages = fresh;
    expect(raw.pages).toBe(fresh);
  });
});
