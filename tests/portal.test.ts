// portal 層 (設計書 §3.5) — mount 単位の portal ホスト。
//   - target 直下の末尾に `<div data-ricdom-role="portal">` を自動生成 (既定)
//   - `portalTo` で任意要素へ差し替え可能 (v1 の portal_to 要望を吸収)
//   - 複数 createApp = 複数 portal (独立)
//   - portal 内容は登録済み part の renderPortal() を毎 render 集めて差分パッチする
//     (v1 の _page_portal_queue の後継。page への依存が無い)

import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { fakePart, flush, place, setupApp } from './_helpers/dom.js';

describe('portal: 既定 (自動生成)', () => {
  it('target 直下の末尾に data-ricdom-role="portal" が 1 つだけ生成される', async () => {
    const app = setupApp();
    createApp('#app', {}, () => ({ tag: 'div', id: 'main' }));
    await flush();

    const portals = app.querySelectorAll(':scope > [data-ricdom-role="portal"]');
    expect(portals.length).toBe(1);
    // メインツリーの後ろ (target の末尾) に置かれる
    expect(app.lastElementChild).toBe(portals[0]);
    expect(app.querySelector('#main')).not.toBeNull();
  });

  it('メインツリーの再描画を挟んでも portal 要素は同一の DOM ノードのまま維持される', async () => {
    const app = setupApp();
    const handle = createApp('#app', { n: 0 }, (s) => ({ tag: 'div', children: [String(s.n)] }));
    await flush();
    const portalBefore = app.querySelector('[data-ricdom-role="portal"]');

    handle.n = 1;
    handle.n = 2;
    await flush();
    const portalAfter = app.querySelector('[data-ricdom-role="portal"]');
    expect(portalAfter).toBe(portalBefore);
  });

  it('render のトップレベルが invisible (null) を返しても portal は保持される', async () => {
    const app = setupApp();
    const handle = createApp('#app', { show: false }, (s) => (s.show ? { tag: 'div', id: 'x' } : null));
    await flush();
    expect(app.querySelector('[data-ricdom-role="portal"]')).not.toBeNull();
    expect(app.querySelector('#x')).toBeNull();

    handle.show = true;
    await flush();
    expect(app.querySelector('#x')).not.toBeNull();
    expect(app.querySelector('[data-ricdom-role="portal"]')).not.toBeNull();
  });

  it('メインツリーが invisible → visible に変わっても portal の DOM ノード・内容は保持される (回帰: portal に key が無いと index ズレで作り直されるバグ)', async () => {
    // 実装中に発見: normalizeChildren は invisible な子を除去するため、
    // [mainTree, PORTAL_SENTINEL] の「配列上のインデックス」は mainTree が
    // invisible な render とそうでない render とで 0 だったり 1 だったりズレる。
    // PORTAL_SENTINEL に key が無いと位置ベース reconciliation がこれを
    // 「型が変わった」と誤判定し、portal の実 DOM ノードを破棄して新しい
    // ノードを作ってしまう (キャッシュ済みの portal 要素参照が浮遊し、以後の
    // portal パッチが画面に繋がっていないノードに対して行われる)。
    const app = setupApp();
    const handle = createApp('#app', { show: false }, (s) => (s.show ? { tag: 'div', id: 'x' } : null));
    place(handle, fakePart({ renderPortal: () => ({ tag: 'span', id: 'out', children: ['portal-content'] }) }));
    await flush();

    const portalBefore = app.querySelector('[data-ricdom-role="portal"]');
    expect(portalBefore).not.toBeNull();
    expect(app.querySelector('#out')!.textContent).toBe('portal-content');

    handle.show = true; // メインツリーが invisible → visible に変わる
    await flush();

    const portalAfter = app.querySelector('[data-ricdom-role="portal"]');
    expect(portalAfter).toBe(portalBefore); // 同一 DOM ノードのまま
    expect(app.querySelector('#out')!.textContent).toBe('portal-content'); // 内容も生きている
    expect(app.querySelector('#x')).not.toBeNull(); // メインツリーも正しく描画されている
  });

  it('renderPortal() の戻り値が render サイクルごとに portal へ差分反映される', async () => {
    const app = setupApp();
    const handle = createApp('#app', { label: 'a' }, (s) => ({ tag: 'div', children: [s.label] }));
    place(handle, fakePart({ renderPortal: () => ({ tag: 'span', id: 'out', children: [(handle as unknown as { label: string }).label] }) }));
    await flush();
    expect(app.querySelector('#out')!.textContent).toBe('a');

    handle.label = 'b';
    await flush();
    expect(app.querySelector('#out')!.textContent).toBe('b');
  });
});

describe('portal: portalTo オプション (設計書 §3.5、v1 の portal_to 要望)', () => {
  it('portalTo で指定した要素に portal 内容が描画され、target 直下には portal 用の子要素が増えない', async () => {
    document.body.innerHTML = '<div id="app"></div><div id="external-portal"></div>';
    const app = document.getElementById('app')!;
    const external = document.getElementById('external-portal')!;

    const handle = createApp('#app', {}, () => ({ tag: 'div', id: 'main' }), { portalTo: external });
    place(handle, fakePart({ renderPortal: () => ({ tag: 'span', id: 'out', children: ['x'] }) }));
    await flush();

    expect(app.querySelector('[data-ricdom-role="portal"]')).toBeNull();
    expect(app.children.length).toBe(1); // メインツリーのみ (自前 portal を追加しない)
    expect(external.querySelector('#out')!.textContent).toBe('x');
  });

  // 2.0.0-alpha.45 (設計書 §70.7): 以前は、要素の直下に位置で照合して描いていた。もとの中身があると、
  // それをアプリの物と取り違えて、dialog などが何も描かれなかった。
  it('portalTo の要素に、もとの中身があっても描ける。もとの中身は触らない', async () => {
    document.body.innerHTML = '<div id="app"></div><div id="layer"><p id="mine">前からある</p></div>';
    const layer = document.getElementById('layer')!;
    const mine = document.getElementById('mine')!;
    const handle = createApp('#app', { n: 1 } as { n: number; part?: unknown }, () => ({ tag: 'div' }), { portalTo: layer });
    place(handle, fakePart({ renderPortal: () => ({ tag: 'span', id: 'out', children: [String(handle.n)] }) }));
    await flush();
    expect(layer.querySelector('#out')!.textContent).toBe('1');
    handle.n = 2;
    await flush();
    expect(layer.querySelector('#out')!.textContent).toBe('2');
    expect(document.getElementById('mine')).toBe(mine);
    expect(mine.textContent).toBe('前からある');
  });

  it('2 つのアプリが、同じ portalTo の要素を使える', async () => {
    document.body.innerHTML = '<div id="app1"></div><div id="app2"></div><div id="layer"></div>';
    const layer = document.getElementById('layer')!;
    const one = createApp('#app1', { show: true } as { show: boolean; part?: unknown }, () => ({ tag: 'div' }), { portalTo: layer });
    const two = createApp('#app2', {} as { part?: unknown }, () => ({ tag: 'div' }), { portalTo: layer });
    place(one, fakePart({ renderPortal: () => (one.show ? { tag: 'span', id: 'from-one', children: ['1'] } : null) }));
    place(two, fakePart({ renderPortal: () => ({ tag: 'b', id: 'from-two', children: ['2'] }) }));
    await flush();
    expect(layer.querySelector('#from-one')!.textContent).toBe('1');
    expect(layer.querySelector('#from-two')!.textContent).toBe('2');
    one.show = false;
    await flush();
    expect(layer.querySelector('#from-one')).toBeNull();
    expect(layer.querySelector('#from-two')!.textContent).toBe('2');
  });

  it('unmount は、自分が描いた物だけを消す (もとの中身と、他のアプリの物は残す)', async () => {
    document.body.innerHTML = '<div id="app1"></div><div id="app2"></div><div id="layer"><p id="mine">前からある</p></div>';
    const layer = document.getElementById('layer')!;
    const one = createApp('#app1', {} as { part?: unknown }, () => ({ tag: 'div' }), { portalTo: layer });
    const two = createApp('#app2', {} as { part?: unknown }, () => ({ tag: 'div' }), { portalTo: layer });
    place(one, fakePart({ renderPortal: () => ({ tag: 'span', id: 'from-one' }) }));
    place(two, fakePart({ renderPortal: () => ({ tag: 'b', id: 'from-two' }) }));
    await flush();
    one.unmount();
    expect(layer.querySelector('#from-one')).toBeNull();
    expect(layer.querySelector('#from-two')).not.toBeNull();
    expect(layer.querySelector('#mine')).not.toBeNull();
    two.unmount();
    expect(layer.innerHTML).toBe('<p id="mine">前からある</p>');
  });

  it('部品に渡す host.portal は、portalTo の要素そのもの (dialog は、その兄弟を操作できなくする)', () => {
    document.body.innerHTML = '<div id="app"></div><div id="layer"></div>';
    const layer = document.getElementById('layer')!;
    let got: Element | undefined;
    createApp('#app', { part: fakePart({ attach: (host) => { got = host.portal; } }) }, () => ({ tag: 'div' }), { portalTo: layer });
    expect(got).toBe(layer);
  });
});

describe('portal: 複数 app = 複数 portal (独立)', () => {
  it('別々の createApp() 呼び出しは別々の portal 要素を持つ', async () => {
    document.body.innerHTML = '<div id="app1"></div><div id="app2"></div>';
    const handle1 = createApp('#app1', {}, () => ({ tag: 'div' }));
    const handle2 = createApp('#app2', {}, () => ({ tag: 'div' }));
    place(handle1, fakePart({ renderPortal: () => ({ tag: 'span', id: 'p1', children: ['one'] }) }));
    place(handle2, fakePart({ renderPortal: () => ({ tag: 'span', id: 'p2', children: ['two'] }) }));
    await flush();

    const app1 = document.getElementById('app1')!;
    const app2 = document.getElementById('app2')!;
    expect(app1.querySelector('#p1')).not.toBeNull();
    expect(app1.querySelector('#p2')).toBeNull();
    expect(app2.querySelector('#p2')).not.toBeNull();
    expect(app2.querySelector('#p1')).toBeNull();
  });
});

describe('portal に描くのは、state の 1 段目に置いた部品だけ', () => {
  it('2 段目より深くに置いた部品と、state から消した部品の renderPortal は呼ばれない', async () => {
    const app = setupApp();
    const calls: string[] = [];
    const part = (name: string) => fakePart({ renderPortal: () => { calls.push(name); return null; } });
    const handle = createApp('#app', { top: part('top'), deep: { inner: part('deep') } } as Record<string, unknown>, () => ({ tag: 'div' }));
    await flush();
    expect(calls).toContain('top');
    expect(calls).not.toContain('deep');

    delete handle.top;
    await flush();
    calls.length = 0;
    handle.renderNow();
    expect(calls).toEqual([]);
    expect(app.querySelector('[data-ricdom-role="portal"]')).not.toBeNull();
  });
});
