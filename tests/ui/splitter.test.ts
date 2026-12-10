// createSplitter (設計書 §3.4 部品契約 + 付録 E a11y)
// 実ドラッグ (pointer events) と矢印キーでの実リサイズは jsdom のレイアウト非対応のため
// tests/browser/uiSplitter.test.ts (実ブラウザ) で検証する。ここでは ARIA 属性・
// 開閉と大きさをアプリが持つ場合・部品が持つ場合・use() 忘れ検知を確認する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createSplitter } from '../../src/ui/splitter.js';
import { flush, setupApp } from '../_helpers/dom.js';

describe('createSplitter: use() 忘れ検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('use() されていない splitter を直接呼ぶと console.error を出し null を返す', () => {
    const split = createSplitter();
    expect(split({})).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createSplitter: 構造 / ARIA (placement="left" 既定)', () => {
  it('side/divider/main の順で並び、divider に role=separator + aria-orientation=vertical を持つ', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({ side: [{ tag: 'span', children: ['S'] }], defaultSize: 200, minSize: 60, maxSize: 400 }, { tag: 'span', children: ['M'] }) : null));
    split = handle.use(createSplitter());
    await flush();

    const root = app.querySelector('.ric-splitter')!;
    const children = Array.from(root.children);
    expect(children[0]!.className).toContain('ric-splitter__side');
    expect(children[1]!.className).toContain('ric-splitter__divider');
    expect(children[2]!.className).toContain('ric-splitter__main');

    const divider = app.querySelector('.ric-splitter__divider')!;
    expect(divider.getAttribute('role')).toBe('separator');
    expect(divider.getAttribute('aria-orientation')).toBe('vertical');
    expect(divider.getAttribute('aria-valuenow')).toBe('200');
    expect(divider.getAttribute('aria-valuemin')).toBe('60');
    expect(divider.getAttribute('aria-valuemax')).toBe('400');
    expect(divider.getAttribute('tabindex')).toBe('0');
  });

  it('maxSize 省略時は aria-valuemax を持たない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = handle.use(createSplitter());
    await flush();
    expect(app.querySelector('.ric-splitter__divider')!.hasAttribute('aria-valuemax')).toBe(false);
  });

  it('placement="right"/"top"/"bottom" で並び順と aria-orientation が変わる', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({ placement: 'top' }) : null));
    split = handle.use(createSplitter());
    await flush();

    const root = app.querySelector('.ric-splitter')!;
    expect(root.className).toContain('ric-splitter--vertical');
    expect(Array.from(root.children)[0]!.className).toContain('ric-splitter__side'); // top はサイドが先
    expect(app.querySelector('.ric-splitter__divider')!.getAttribute('aria-orientation')).toBe('horizontal');
  });

  it('collapsible:false では折り畳みボタンを描画しない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({ collapsible: false }) : null));
    split = handle.use(createSplitter());
    await flush();
    expect(app.querySelector('.ric-splitter__collapse-btn')).toBeNull();
  });
});

describe('createSplitter: uncontrolled の折り畳み', () => {
  it('collapse-btn クリックで toggle し、collapsed クラスが付く', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = handle.use(createSplitter());
    await flush();

    expect(split!.isOpen()).toBe(true);
    (app.querySelector('.ric-splitter__collapse-btn') as HTMLElement).click();
    await flush();
    expect(split!.isOpen()).toBe(false);
    expect(app.querySelector('.ric-splitter')!.className).toContain('ric-splitter--collapsed');
    expect(app.querySelector('.ric-splitter__side')!.className).toContain('ric-splitter__side--collapsed');
  });

  it('inst.toggle() でも同様に切り替わる', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = handle.use(createSplitter());
    await flush();
    split!.toggle();
    await flush();
    expect(split!.isOpen()).toBe(false);
  });
});

describe('createSplitter: controlled の折り畳み', () => {
  it('open で表示が決まり、ボタンクリックは onOpenChange を呼ぶだけで内部状態を変えない', async () => {
    const app = setupApp();
    const calls: boolean[] = [];
    let split: ReturnType<typeof createSplitter>;
    const state = { nav: true };
    const handle = createApp('#app', state, (s) =>
      split
        ? split({
            open: s.nav,
            onOpenChange: (v) => {
              calls.push(v);
            },
          })
        : null,
    );
    split = handle.use(createSplitter());
    await flush();

    (app.querySelector('.ric-splitter__collapse-btn') as HTMLElement).click();
    await flush();
    expect(calls).toEqual([false]);
    expect(split!.isOpen()).toBe(true);
    split!.toggle(); // 命令でも、アプリに頼む形になる
    expect(calls).toEqual([false, false]);
    // 親が open を更新しない限り見た目は変わらない (controlled)
    expect(app.querySelector('.ric-splitter')!.className).not.toContain('ric-splitter--collapsed');

    handle.nav = false;
    await flush();
    expect(app.querySelector('.ric-splitter')!.className).toContain('ric-splitter--collapsed');
  });
});

describe('createSplitter: 大きさ', () => {
  it('getSize() は minSize / maxSize に収めた大きさを返す', async () => {
    setupApp();
    let split: ReturnType<typeof createSplitter>;
    const state = { size: 500 };
    const handle = createApp('#app', state, (s) => (split ? split({ size: s.size, minSize: 50, maxSize: 200 }) : null));
    split = handle.use(createSplitter());
    await flush();

    expect(split!.getSize()).toBe(200);
    handle.size = 10;
    await flush();
    expect(split!.getSize()).toBe(50);
    handle.size = 120;
    await flush();
    expect(split!.getSize()).toBe(120);
  });

  it('矢印キー: 部品が大きさを持てば変わり、アプリが持てば onSizeChange だけが呼ばれる', async () => {
    const app = setupApp();
    const calls: number[] = [];
    let own: ReturnType<typeof createSplitter>;
    let held: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (own !== undefined && held !== undefined
      ? [own({ defaultSize: 100, onSizeChange: (px) => calls.push(px) }), held({ size: 100, onSizeChange: (px) => calls.push(px) })]
      : null));
    own = handle.use(createSplitter());
    held = handle.use(createSplitter());
    await flush();
    for (const divider of app.querySelectorAll('.ric-splitter__divider')) divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await flush();
    expect(calls.length).toBe(2);
    expect(calls[0]).toBeGreaterThan(100);
    expect(own!.getSize()).toBe(calls[0]);
    expect(held!.getSize()).toBe(100);
  });

  it('defaultOpen: false なら、最初から折り畳まれていて、アニメーションはしない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({ defaultOpen: false }) : null));
    split = handle.use(createSplitter());
    await flush();
    expect(split!.isOpen()).toBe(false);
    expect(app.querySelector('.ric-splitter__side')!.className).toContain('ric-splitter__side--collapsed');
    expect(app.querySelector('.ric-splitter')!.className).not.toContain('toggling');
  });
});

describe('createSplitter: dispose', () => {
  it('unmount 後は再登録するまで描画されない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = handle.use(createSplitter());
    await flush();
    expect(app.querySelector('.ric-splitter')).not.toBeNull();

    handle.unmount();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => split!({})).not.toThrow();
    expect(split!({})).toBeNull();
    errorSpy.mockRestore();
  });
});
