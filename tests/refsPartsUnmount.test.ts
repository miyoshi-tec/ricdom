// refs (data-ricdom-ref) / state に置いた部品が受け取るもの / unmount() の確認。

import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { fakePart, flush, place, setupApp } from './_helpers/dom.js';
import type { Host } from '../src/types.js';

describe('refs', () => {
  it('ref 名で DOM 要素を取得できる (data-ricdom-ref 属性)', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div', children: [{ tag: 'input', ref: 'nameInput' }] }));
    await flush();
    const el = handle.refs.get('nameInput');
    expect(el).toBeInstanceOf(HTMLElement);
    expect(el).toBe(app.querySelector('input'));
    expect((el as HTMLElement).getAttribute('data-ricdom-ref')).toBe('nameInput');
  });

  it('render ごとに refs が再収集される', async () => {
    setupApp();
    const handle = createApp('#app', { show: true }, (s) => ({
      tag: 'div',
      children: [s.show ? { tag: 'input', ref: 'x' } : null],
    }));
    await flush();
    expect(handle.refs.get('x')).toBeTruthy();

    handle.show = false;
    await flush();
    expect(handle.refs.get('x')).toBeUndefined();
  });

  it('portal 内の ref は同じ render サイクル内で取得できる (2.0.0-alpha.2、コアのバグ修正)', async () => {
    // 修正前: doRender は「target パッチ → registerRefs(targetEl) → portal パッチ」の
    // 順で、portal 内に新しく現れた ref はその render では registerRefs に拾われず、
    // 次の render まで app.refs.get() で取れなかった。registerRefs を portal パッチの
    // 「後」に動かし、target + portal 両方から集めるよう修正した。
    setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    // 初回 render のあとで state に置く → 登録の直後に描き直しが予約される
    place(handle, fakePart({ renderPortal: () => ({ tag: 'input', ref: 'portalRef' }) }));
    await flush();
    expect(handle.refs.get('portalRef')).toBeInstanceOf(HTMLInputElement);
  });

  it('portalTo (外部要素) 側の ref も収集される', async () => {
    document.body.innerHTML = '<div id="app"></div><div id="external"></div>';
    const external = document.getElementById('external')!;
    const handle = createApp('#app', {}, () => ({ tag: 'div' }), { portalTo: external });
    place(handle, fakePart({ renderPortal: () => ({ tag: 'input', ref: 'extRef' }) }));
    await flush();
    expect(handle.refs.get('extRef')).toBe(external.querySelector('input'));
  });
});

describe('state に置いた部品が受け取るもの (部品の契約、設計書 §3.4)', () => {
  it('あとから state に置いた部品の attach が、host (notify/portal/app) 付きで呼ばれる', () => {
    setupApp();
    const handle = createApp('#app', {} as { part?: unknown }, () => ({ tag: 'div' }));

    let receivedHost: Host | undefined;
    handle.part = fakePart({
      attach: (host) => {
        receivedHost = host;
      },
    });
    expect(typeof receivedHost?.notify).toBe('function');
    expect(receivedHost?.portal).toBeInstanceOf(Element);
    expect(receivedHost?.app).toBe(handle);
  });

  // 2 つのキーにある部品をいつ破棄するかは、createAppPartKeys.test.ts
  it('同じ部品を 2 つのキーに置いても、attach は 1 回だけ', () => {
    setupApp();
    const calls: string[] = [];
    const part = fakePart({ attach: () => { calls.push('attach'); }, dispose: () => { calls.push('dispose'); } });
    const handle = createApp('#app', { a: part } as Record<string, unknown>, () => ({ tag: 'div' }));
    handle.b = part;
    handle.a = part; // 同じ部品の代入し直し
    expect(calls).toEqual(['attach']);
    handle.unmount();
    expect(calls).toEqual(['attach', 'dispose']);
  });

  it('host.notify() で再描画がトリガーされる', async () => {
    const app = setupApp();
    let n = 0;
    const handle = createApp('#app', {}, () => ({ tag: 'div', children: [String(n)] }));
    place(handle, fakePart({
      attach: (host) => {
        n = 1;
        host.notify();
      },
    }));
    await flush();
    expect(app.querySelector('div')!.textContent).toBe('1');
  });

  it('renderPortal() が返す内容が portal 要素に描画される', async () => {
    const app = setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    place(handle, fakePart({ renderPortal: () => ({ tag: 'span', id: 'portal-out', children: ['hello'] }) }));
    await flush();
    const portalEl = app.querySelector('[data-ricdom-role="portal"]')!;
    expect(portalEl.querySelector('#portal-out')!.textContent).toBe('hello');
  });

  it('app.use は無い (部品を登録する方法は、state に置くことだけ)', () => {
    setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    expect((handle as unknown as { use?: unknown }).use).toBeUndefined();
  });

  it('use は予約された名前ではない: ふつうの state のキーとして使える', async () => {
    const app = setupApp();
    const handle = createApp('#app', { use: 'a' }, (s) => ({ tag: 'div', children: [s.use] }));
    expect(app.querySelector('div')!.textContent).toBe('a');
    handle.use = 'b';
    await flush();
    expect(app.querySelector('div')!.textContent).toBe('b');
  });
});

describe('unmount()', () => {
  it('unmount 後は state 変更で再描画されない', async () => {
    const app = setupApp();
    let draws = 0;
    const handle = createApp('#app', { n: 1 }, (s) => {
      draws += 1;
      return { tag: 'div', children: [String(s.n)] };
    });
    await flush();
    handle.unmount();

    handle.n = 2;
    await flush();
    expect(draws).toBe(1); // render は呼ばれない
    expect(app.childNodes.length).toBe(0); // 何も描かれない
  });

  it('unmount 後は dispose が呼ばれる', () => {
    setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div' }));
    let disposed = false;
    place(handle, fakePart({ dispose: () => { disposed = true; } }));
    handle.unmount();
    expect(disposed).toBe(true);
  });

  // 以前は、unmount しても描いたものが画面に残った。開いた dialog があると、幕がページを覆ったまま
  // 閉じる手段も無くなった (Escape を聞くのをやめるので)。実ブラウザで確認 (2.0.0-alpha.44 も同じ)
  it('unmount は、アプリが描いたものを画面から消す (target の中と、portal の中)', async () => {
    const app = setupApp();
    const part = fakePart({ renderPortal: () => ({ tag: 'div', class: 'floating', children: ['x'] }) });
    const handle = createApp('#app', { part }, () => ({ tag: 'p', children: ['page'] }));
    await flush();
    expect(app.querySelector('.floating')).not.toBeNull();
    handle.unmount();
    expect(app.childNodes.length).toBe(0);
  });

  it('unmount: portalTo の要素は、中身だけ消す (要素そのものは残す)', async () => {
    document.body.innerHTML = '<div id="app"></div><div id="layer"></div>';
    const layer = document.getElementById('layer')!;
    const part = fakePart({ renderPortal: () => ({ tag: 'div', class: 'floating', children: ['x'] }) });
    const handle = createApp('#app', { part }, () => ({ tag: 'p', children: ['page'] }), { portalTo: layer });
    await flush();
    expect(layer.querySelector('.floating')).not.toBeNull();
    handle.unmount();
    expect(layer.childNodes.length).toBe(0);
    expect(layer.isConnected).toBe(true);
    expect(document.getElementById('app')!.childNodes.length).toBe(0);
  });

  it('unmount したあと、同じ場所に新しいアプリを作れる', async () => {
    const app = setupApp();
    createApp('#app', {}, () => ({ tag: 'p', children: ['one'] })).unmount();
    createApp('#app', {}, () => ({ tag: 'p', children: ['two'] }));
    await flush();
    expect(app.textContent).toBe('two');
  });

  it('unmount は refs をクリアする', async () => {
    setupApp();
    const handle = createApp('#app', {}, () => ({ tag: 'div', children: [{ tag: 'input', ref: 'x' }] }));
    await flush();
    expect(handle.refs.get('x')).toBeTruthy();
    handle.unmount();
    expect(handle.refs.get('x')).toBeUndefined();
  });
});
