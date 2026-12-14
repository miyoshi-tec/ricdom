// state の 1 段目に置いた部品は、初回 render の前に登録される。
//
// createApp は生成時に同期初回描画する。createApp に渡す state に部品を置けば、app と portal が
// 用意されたあと、初回 render の直前に登録され、初回 render から描ける。
// アプリを作ったあとで state に置いた部品は、次の描画から出る。
// 部品を登録する方法は、state の 1 段目に置くことだけ (app.use と、createApp の setup オプションは無くなった)。

import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createUiTabs } from '../src/ui/tabs.js';
import { flush, setupApp } from './_helpers/dom.js';
import type { Host, RicNode } from '../src/types.js';

// その場所に出る部品 (createUi…) の例。タブ 1 つ
const ITEMS = [{ key: 'a', label: 'タブ', children: '中身' }];

// 部品 = attach を持つ関数。登録の順番を見るための、何も描かない部品
const fakePart = (extra: { attach?: (host: Host) => void; renderPortal?: () => RicNode } = {}) =>
  Object.assign((): RicNode => null, { attach: (_host: Host): void => {}, ...extra });

describe('createApp: state に置いた部品の登録', () => {
  it('state に置いた部品 (ricdom/ui の Component) は、初回 render から描ける (プレースホルダ不要)', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setupApp();
    createApp('#app', { tabs: createUiTabs({ items: ITEMS }) }, (s) => s.tabs());

    // await flush() を挟まず、createApp() が返った直後の同期初回描画だけで
    // タブが出ている (= 登録が初回 render に間に合っている)。
    const tab = app.querySelector('[role="tab"]');
    expect(tab).not.toBeNull();
    expect(tab!.textContent).toBe('タブ');
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('アプリを作ったあとで state に置いた部品は、次の描画から出る (対比)', async () => {
    const app = setupApp();
    const handle = createApp('#app', {} as { tabs?: ReturnType<typeof createUiTabs> }, (s) => (s.tabs ? s.tabs() : null));
    handle.tabs = createUiTabs({ items: ITEMS });
    // 初回 render は既に終わっている。代入は描き直しを頼むだけなので、部品が出るのは次の描画から。
    expect(app.querySelector('[role="tab"]')).toBeNull();
    await flush();
    expect(app.querySelector('[role="tab"]')!.textContent).toBe('タブ');
  });

  it('部品は app と portal が用意された後、初回 render の直前に 1 回だけ登録される', () => {
    const app = setupApp();
    const calls: string[] = [];
    let partHost: Host | undefined;
    const part = fakePart({
      attach: (host) => {
        calls.push('attach');
        partHost = host;
      },
    });
    const handle = createApp('#app', { part }, () => {
      calls.push('render');
      return { tag: 'div', id: 'main' };
    });

    expect(calls).toEqual(['attach', 'render']);
    expect(partHost!.portal).toBeInstanceOf(Element);
    expect(partHost!.app).toBe(handle);
    expect(partHost!.rendering).toBe(false); // render 関数の外
    // portal は 1 つだけ (前倒し生成 + 通常経路の二重生成が起きていない)
    expect(app.querySelectorAll('[data-ricdom-role="portal"]').length).toBe(1);
    expect(app.querySelector('#main')).not.toBeNull();
  });

  it('host.rendering は、render 関数を呼んでいる間だけ true', () => {
    setupApp();
    let host: Host | undefined;
    const seen: boolean[] = [];
    const part = fakePart({ attach: (h) => { host = h; } });
    const handle = createApp('#app', { part }, () => {
      seen.push(host!.rendering);
      return null;
    });
    handle.renderNow();
    expect(seen).toEqual([true, true]);
    expect(host!.rendering).toBe(false);
  });

  it('render 関数が例外を投げても、host.rendering は false に戻る', () => {
    setupApp();
    let host: Host | undefined;
    let boom = false;
    const part = fakePart({ attach: (h) => { host = h; } });
    const handle = createApp('#app', { part }, () => {
      if (boom) throw new Error('boom');
      return null;
    });
    boom = true;
    expect(() => handle.renderNow()).toThrow('boom');
    expect(host!.rendering).toBe(false);
  });

  it('state に置いた部品が portal へ描画した内容も初回 render から見える', () => {
    const app = setupApp();
    const part = fakePart({ renderPortal: () => ({ tag: 'span', id: 'out', children: ['from-state'] }) });
    createApp('#app', { part }, () => ({ tag: 'div', id: 'main' }));

    expect(app.querySelector('#out')!.textContent).toBe('from-state');
  });

  it('portalTo と併用しても動作する (portal は既に確定済みなので前倒し生成は不要)', () => {
    document.body.innerHTML = '<div id="app"></div><div id="external-portal"></div>';
    const app = document.getElementById('app')!;
    const external = document.getElementById('external-portal')!;

    const part = fakePart({ renderPortal: () => ({ tag: 'span', id: 'out', children: ['x'] }) });
    createApp('#app', { part }, () => ({ tag: 'div', id: 'main' }), { portalTo: external });

    expect(external.querySelector('#out')!.textContent).toBe('x');
    expect(app.querySelector('[data-ricdom-role="portal"]')).toBeNull();
  });

  it('部品を state に置いても、通常のリアクティビティ・再描画は変わらず動く', async () => {
    const app = setupApp();
    const handle = createApp('#app', { n: 0, tabs: createUiTabs({ items: ITEMS }) }, (s) => [{ tag: 'div', id: 'out', children: [String(s.n)] }, s.tabs()]);

    expect(app.querySelector('#out')!.textContent).toBe('0');
    handle.n = 5;
    await flush();
    expect(app.querySelector('#out')!.textContent).toBe('5');
    expect(app.querySelector('[role="tab"]')!.textContent).toBe('タブ');
  });

  it('attach を持たない関数・関数でないオブジェクトは、部品として扱わない', () => {
    setupApp();
    const dispose = vi.fn();
    const renderPortal = vi.fn(() => null);
    const handle = createApp('#app', { fn: Object.assign(() => 1, { dispose, renderPortal }), obj: { attach: vi.fn(), dispose } }, () => null);
    expect(renderPortal).not.toHaveBeenCalled();
    expect(handle.obj.attach).not.toHaveBeenCalled();
    handle.unmount();
    expect(dispose).not.toHaveBeenCalled();
  });

  it('無効な target (NOOP App) では、state の部品は登録されない', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const attach = vi.fn();
    const app = createApp('#does-not-exist-and-not-loading', { part: fakePart({ attach }) }, () => null);
    void app;
    expect(attach).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
