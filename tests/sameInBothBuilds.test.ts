// 開発用と本番用のビルドで、state から読んだ物と、state に入る物が同じになる (2.0.0-alpha.49、設計書 §79)。
//
// alpha.48 までは、開発用のビルドだけが 2 段目のオブジェクトと配列を警告用の Proxy で包んで返し、代入した値を
// 奥までたどって元の物に戻していた。そのため `s.items.indexOf(元の物)`・`===`・`Set`・`structuredClone` の
// 結果が、開発用と本番用で違った。警告用の Proxy は廃止し、規則は次の 2 つになった:
//   1. `s.x` で読んだ 1 段目の値は ricdom の Proxy (`s.x.y = …` を追跡するため)。それより深い所は、入れた物そのもの
//   2. 代入した物が、そのまま入る (ricdom は何も入れ替えない)
// このファイルは、その 2 つと、そこから導ける外との受け渡しの事実を、両方のビルドで確かめる。

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createReactiveState } from '../src/reactivity.js';
import { flush, setupApp } from './_helpers/dom.js';

const canClone = (v: unknown): boolean => {
  try {
    structuredClone(v);
    return true;
  } catch {
    return false;
  }
};

describe.each(['development', 'production'])('state から読んだ物と、入る物 (%s)', (env) => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', env); // テストのあとに tests/_helpers/setupUnit.ts が元に戻す
  });

  describe('読んだ物: 2 段目より深い所は、入れた物そのもの', () => {
    const make = () => {
      const item = { id: 1 };
      const addr = { city: 'Kyoto' };
      const tags = ['a'];
      const raw = { items: [{ id: 0 }, item], user: { name: 'n', addr, tags } };
      return { item, addr, tags, raw, s: createReactiveState(raw, () => {}) };
    };

    it('配列の要素: indexOf・includes・=== で、入れた物が見つかる', () => {
      const { item, s } = make();
      expect(s.items.indexOf(item)).toBe(1);
      expect(s.items.includes(item)).toBe(true);
      expect(s.items[1]).toBe(item);
      expect(s.items.find((x) => x === item)).toBe(item);
    });

    it('オブジェクトの中のオブジェクトと配列も、入れた物そのもの', () => {
      const { addr, tags, s } = make();
      expect(s.user.addr).toBe(addr);
      expect(s.user.tags).toBe(tags);
    });

    it('読んだ物を Set・Map・WeakMap のキーにしても、入れた物で引ける', () => {
      const { item, s } = make();
      expect(new Set([item]).has(s.items[1]!)).toBe(true);
      expect(new Map([[item, 'v']]).get(s.items[1]!)).toBe('v');
      expect(new WeakMap([[item, 'v']]).get(s.items[1]!)).toBe('v');
    });

    it('読んだ要素は structuredClone できる。1 段目の値そのもの (Proxy) はできない', () => {
      const { s } = make();
      expect(canClone(s.items[1])).toBe(true);
      expect(canClone(s.user.addr)).toBe(true);
      expect(canClone(s.items)).toBe(false);
      expect(canClone(s.user)).toBe(false);
    });

    it('2 段目より深い所への代入は追跡せず、警告もしない (ricdom を通らない、ただの代入)', async () => {
      const notify = vi.fn();
      const raw = { todos: [{ done: false }], user: { addr: { city: 'a' } } };
      const s = createReactiveState(raw, notify);
      s.todos[0]!.done = true;
      s.user.addr.city = 'b';
      await flush();
      expect(notify).not.toHaveBeenCalled();
      expect(raw.todos[0]!.done).toBe(true);
      expect(raw.user.addr.city).toBe('b');
      // 受け取っていない console.warn があれば、tests/_helpers/setupUnit.ts がこのテストを落とす
    });
  });

  describe('入る物: 代入した物が、そのまま入る', () => {
    const make = () => {
      const cur = { id: 1, x: 0 };
      const raw: { cur: typeof cur; hist: (typeof cur)[]; copy?: typeof cur; box?: { inner: typeof cur } } = { cur, hist: [] };
      const notify = vi.fn();
      return { cur, raw, notify, s: createReactiveState(raw, notify) };
    };

    it('push と spread で、同じ物 (s.cur で読んだ Proxy) が入る', () => {
      const a = make();
      a.s.hist.push(a.s.cur);
      const b = make();
      b.s.hist = [...b.s.hist, b.s.cur];
      expect(a.raw.hist[0]).toBe(a.s.cur);
      expect(b.raw.hist[0]).toBe(b.s.cur);
      expect(a.raw.hist[0]).not.toBe(a.cur);
      expect(b.raw.hist[0]).not.toBe(b.cur);
    });

    it('1 段目への代入 (s.copy = s.cur) とオブジェクトの中 ({ inner: s.cur }) も同じ', () => {
      const { s, raw } = make();
      s.copy = s.cur;
      s.box = { inner: s.cur };
      expect(raw.copy).toBe(s.cur);
      expect(raw.box!.inner).toBe(s.cur);
    });

    it('入れた Proxy を通して書くと、s.cur.x = … と同じに追跡する (push でも spread でも)', () => {
      for (const form of ['push', 'spread'] as const) {
        const { s, notify, cur } = make();
        if (form === 'push') s.hist.push(s.cur);
        else s.hist = [...s.hist, s.cur];
        notify.mockClear();
        s.hist[0]!.x = 5;
        expect(notify).toHaveBeenCalledTimes(1);
        expect(cur.x).toBe(5);
      }
    });

    it('写して入れれば Proxy は入らない: 元のオブジェクトを structuredClone できる', () => {
      const { s, raw } = make();
      s.hist = [...s.hist, { ...s.cur }];
      expect(canClone(raw)).toBe(true);
      s.hist.push(s.cur);
      expect(canClone(raw)).toBe(false);
    });

    it('state から外した物の Proxy に書いても、そのアプリの描き直しを頼む (画面は今の state から描く)', () => {
      const { s, notify } = make();
      const old = s.cur;
      s.cur = { id: 2, x: 0 };
      notify.mockClear();
      old.x = 9;
      expect(notify).toHaveBeenCalledTimes(1);
    });
  });

  describe('外との受け渡し', () => {
    it('浅い写しは、中に入れた Proxy を写さない (写した物の中に残る)', () => {
      const raw = { cur: { id: 1 }, doc: { title: 't' } as { title: string; owner?: unknown } };
      const s = createReactiveState(raw, () => {});
      s.doc = { ...s.doc, owner: s.cur };
      expect(canClone({ ...s.doc })).toBe(false);
      expect(canClone(raw.doc)).toBe(false);
    });

    it('JSON の往復は Proxy があっても通る。JSON に無い型は変わる (Date は文字列、Map は空、undefined は消える)', () => {
      const raw = { cur: { when: new Date(0), m: new Map([[1, 2]]), u: undefined as unknown }, hist: [] as unknown[] };
      const s = createReactiveState(raw, () => {});
      s.hist = [s.cur];
      const back = JSON.parse(JSON.stringify(raw)) as { hist: { when: unknown; m: unknown; u?: unknown }[] };
      expect(canClone(back)).toBe(true);
      expect(typeof back.hist[0]!.when).toBe('string');
      expect(back.hist[0]!.m).toEqual({});
      expect('u' in back.hist[0]!).toBe(false);
    });
  });

  describe('createApp', () => {
    it('部品を別のキーへ移しても (app.b = app.a)、同じ部品として扱う', () => {
      setupApp();
      const attach = vi.fn();
      const part = Object.assign(() => null, { attach });
      const state: Record<string, unknown> = { a: part };
      const app = createApp('#app', state, () => null) as unknown as Record<string, unknown>;
      expect(attach).toHaveBeenCalledTimes(1);
      app.b = app.a;
      delete app.a;
      expect(attach).toHaveBeenCalledTimes(1);
    });

    it('unmount のあとは、古い Proxy に書いても描かない', async () => {
      setupApp();
      let renders = 0;
      const state = { cur: { x: 0 } };
      const app = createApp('#app', state, () => {
        renders++;
        return null;
      });
      const kept = app.cur;
      app.unmount();
      renders = 0;
      kept.x = 1;
      await flush();
      expect(renders).toBe(0);
    });
  });
});
