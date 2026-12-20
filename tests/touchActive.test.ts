// iOS の Safari で、押している間の :active が付くようにする受け手 (2.0.0-alpha.55、オーナー決定「iPhone・iPadへの対応は
// 案aで進めてください。スクロールへの影響、unmount時の解除、アプリの独立性に配慮してください。」)。
//
// iOS の Safari は、触れた要素か祖先に touchstart の受け手が無いと :active を付けない (WebKit の bug 138816 などの
// 公開されている資料による。iOS はこの PC で動かせないので確かめていない)。押している間だけ 1px 沈む決まり
// (ricdom-ui の CSS) と、アプリが自分で書いた :active が、指で押したときにも効くように、createApp がアプリの描く場所
// (マウント先と、portalTo を渡したときはその中のこのアプリの入れ物) に、何もしない受け手を 1 つずつ置く。
//   - passive: true (preventDefault をしないと宣言する。スクロールを待たせない)
//   - document と window には置かない (同じページのほかのアプリやページの物に関わらない)
//   - unmount で外す
// jsdom で、置いた・外したを確かめる (iOS での効き目は確かめられない)。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';

type Call = [type: string, listener: unknown, options?: unknown];
const watch = (target: EventTarget): { added: Call[]; removed: Call[] } => {
  const added: Call[] = [];
  const removed: Call[] = [];
  const add = target.addEventListener.bind(target);
  const remove = target.removeEventListener.bind(target);
  vi.spyOn(target, 'addEventListener').mockImplementation((type: string, listener: any, options?: any) => {
    added.push([type, listener, options]);
    add(type, listener, options);
  });
  vi.spyOn(target, 'removeEventListener').mockImplementation((type: string, listener: any, options?: any) => {
    removed.push([type, listener, options]);
    remove(type, listener, options);
  });
  return { added, removed };
};
const touches = (calls: Call[]): Call[] => calls.filter(([type]) => type === 'touchstart');

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('createApp: iOS の :active のための touchstart の受け手', () => {
  it('マウント先に 1 つ、passive で置き、unmount で同じ受け手を外す', () => {
    document.body.innerHTML = '<div id="a"></div>';
    const el = document.getElementById('a')!;
    const seen = watch(el);
    const app = createApp(el, {}, () => ({ tag: 'button', children: ['x'] }));
    const added = touches(seen.added);
    expect(added.length).toBe(1);
    expect(added[0]![2]).toEqual({ passive: true });
    expect(touches(seen.removed)).toEqual([]);
    app.unmount();
    const removed = touches(seen.removed);
    expect(removed.length).toBe(1);
    expect(removed[0]![1]).toBe(added[0]![1]);
  });

  it('document と window には置かない', () => {
    document.body.innerHTML = '<div id="a"></div>';
    const doc = watch(document);
    const win = watch(window);
    const app = createApp('#a', {}, () => ({ tag: 'div' }));
    expect(touches(doc.added)).toEqual([]);
    expect(touches(win.added)).toEqual([]);
    app.unmount();
  });

  it('アプリごとに自分の要素に置き、片方を unmount しても、もう片方の受け手は残る', () => {
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    const a = document.getElementById('a')!;
    const b = document.getElementById('b')!;
    const seenA = watch(a);
    const seenB = watch(b);
    const appA = createApp(a, {}, () => ({ tag: 'div' }));
    const appB = createApp(b, {}, () => ({ tag: 'div' }));
    expect(touches(seenA.added).length).toBe(1);
    expect(touches(seenB.added).length).toBe(1);
    appA.unmount();
    expect(touches(seenA.removed).length).toBe(1);
    expect(touches(seenB.removed)).toEqual([]);
    appB.unmount();
    expect(touches(seenB.removed).length).toBe(1);
  });

  it('portalTo を渡したときは、その中のこのアプリの入れ物にも置き (portalTo の要素そのものには置かない)、unmount で外す', () => {
    document.body.innerHTML = '<div id="a"></div><div id="layer"></div>';
    const layer = document.getElementById('layer')!;
    // 入れ物は createApp の中で作られるので、どの要素に置いたかを EventTarget の側で記録する
    const added: [EventTarget, string, unknown][] = [];
    const removed: [EventTarget, string][] = [];
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation(function (this: EventTarget, type: string, listener: any, options?: any) {
      if (type === 'touchstart') added.push([this, type, options]);
      add.call(this, type, listener, options);
    });
    vi.spyOn(EventTarget.prototype, 'removeEventListener').mockImplementation(function (this: EventTarget, type: string, listener: any, options?: any) {
      if (type === 'touchstart') removed.push([this, type]);
      remove.call(this, type, listener, options);
    });
    const app = createApp('#a', {}, () => ({ tag: 'div' }), { portalTo: layer });
    const box = layer.firstElementChild!;
    expect(added.map(([t]) => t)).toEqual([document.getElementById('a'), box]);
    expect(added.every(([, , o]) => (o as { passive?: boolean }).passive === true)).toBe(true);
    app.unmount();
    expect(removed.map(([t]) => t)).toEqual([document.getElementById('a'), box]);
  });
});
