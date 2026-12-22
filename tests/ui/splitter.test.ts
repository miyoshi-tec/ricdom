// createUiSplitter (設計書 §3.4 部品契約 + 付録 E a11y)
// 実ドラッグ (pointer events) と矢印キーでの実リサイズは jsdom のレイアウト非対応のため
// tests/browser/uiSplitter.test.ts (実ブラウザ) で検証する。ここでは ARIA 属性・
// 開閉と大きさをアプリが持つ場合・部品が持つ場合・登録忘れの検知を確認する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createUiSplitter: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない splitter を直接呼ぶと console.error を出し null を返す', () => {
    const split = createUiSplitter();
    expect(split({})).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createUiSplitter: 構造 / ARIA (placement="left" 既定)', () => {
  it('side/divider/main の順で並び、divider に role=separator + aria-orientation=vertical を持つ', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ side: [{ tag: 'span', children: ['S'] }], size: 200, minSize: 60, maxSize: 400 }, { tag: 'span', children: ['M'] }));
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
    expect(root.querySelector('.ric-splitter__side')!.textContent).toBe('S');
    expect(root.querySelector('.ric-splitter__main')!.textContent).toBe('M');
  });

  it('maxSize 省略時は aria-valuemax を持たない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = place(handle, createUiSplitter());
    await flush();
    expect(app.querySelector('.ric-splitter__divider')!.hasAttribute('aria-valuemax')).toBe(false);
  });

  it('placement="right"/"top"/"bottom" で並び順と aria-orientation が変わる', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({ placement: 'top' }) : null));
    split = place(handle, createUiSplitter());
    await flush();

    const root = app.querySelector('.ric-splitter')!;
    expect(root.className).toContain('ric-splitter--vertical');
    expect(Array.from(root.children)[0]!.className).toContain('ric-splitter__side'); // top はサイドが先
    expect(app.querySelector('.ric-splitter__divider')!.getAttribute('aria-orientation')).toBe('horizontal');
  });

  it('collapsible:false では折り畳みボタンを描画しない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({ collapsible: false }) : null));
    split = place(handle, createUiSplitter());
    await flush();
    expect(app.querySelector('.ric-splitter__collapse-btn')).toBeNull();
  });
});

describe('createUiSplitter: 部品が開閉を持つ', () => {
  it('collapse-btn クリックで toggle し、collapsed クラスが付く', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = place(handle, createUiSplitter());
    await flush();

    expect(split!.open).toBe(true);
    (app.querySelector('.ric-splitter__collapse-btn') as HTMLElement).click();
    await flush();
    expect(split!.open).toBe(false);
    expect(app.querySelector('.ric-splitter')!.className).toContain('ric-splitter--collapsed');
    expect(app.querySelector('.ric-splitter__side')!.className).toContain('ric-splitter__side--collapsed');
  });

  it('render の外で split.open = false と書いても、同じように切り替わる', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = place(handle, createUiSplitter());
    await flush();
    split!.open = false;
    await flush();
    expect(split!.open).toBe(false);
    expect(app.querySelector('.ric-splitter')!.className).toContain('ric-splitter--collapsed');
  });
});

describe('createUiSplitter: 描くたびに open を渡す (アプリが状態を持つ)', () => {
  it('渡した open で表示が決まり、ボタンを押しても、アプリが open を変えるまで表示は変わらない', async () => {
    const app = setupApp();
    const calls: boolean[] = [];
    let split: ReturnType<typeof createUiSplitter>;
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
    split = place(handle, createUiSplitter());
    await flush();

    (app.querySelector('.ric-splitter__collapse-btn') as HTMLElement).click();
    await flush();
    expect(calls).toEqual([false]);
    expect(split!.open).toBe(true);
    split!.open = false; // render の外からの変更も onOpenChange に届く
    expect(calls).toEqual([false, false]);
    await flush();
    // 代入は部品が持っている値を変える。アプリが open を渡している間、見た目は渡した値のまま
    expect(split!.open).toBe(false);
    expect(app.querySelector('.ric-splitter')!.className).not.toContain('ric-splitter--collapsed');

    handle.nav = false;
    await flush();
    expect(app.querySelector('.ric-splitter')!.className).toContain('ric-splitter--collapsed');
  });
});

describe('createUiSplitter: 大きさ', () => {
  it('size は minSize / maxSize に収めて描く (部品の size は代入した値のまま)', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const state = { size: 500 };
    const handle = createApp('#app', state, (s) => (split ? split({ size: s.size, minSize: 50, maxSize: 200 }) : null));
    split = place(handle, createUiSplitter({ size: 700 }));
    await flush();

    const side = () => app.querySelector('.ric-splitter__side') as HTMLElement;
    const divider = () => app.querySelector('.ric-splitter__divider')!;
    expect(side().style.flexBasis).toBe('200px');
    expect(divider().getAttribute('aria-valuenow')).toBe('200');
    expect(split!.size).toBe(700); // 描くときに渡した値ではなく、部品が持っている値
    handle.size = 10;
    await flush();
    expect(side().style.flexBasis).toBe('50px');
    expect(divider().getAttribute('aria-valuenow')).toBe('50');
    handle.size = 120;
    await flush();
    expect(side().style.flexBasis).toBe('120px');
  });

  it('矢印キー: 部品が大きさを持てば変わり、描くたびに size を渡していれば onSizeChange だけが呼ばれる', async () => {
    const app = setupApp();
    const calls: number[] = [];
    let own: ReturnType<typeof createUiSplitter>;
    let held: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (own !== undefined && held !== undefined
      ? [own(), held({ size: 100 })]
      : null));
    own = place(handle, createUiSplitter({ size: 100, onSizeChange: (px) => calls.push(px) }));
    held = place(handle, createUiSplitter({ onSizeChange: (px) => calls.push(px) }));
    await flush();
    for (const divider of app.querySelectorAll('.ric-splitter__divider')) divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await flush();
    expect(calls).toEqual([110, 110]);
    expect(own!.size).toBe(110);
    expect(held!.size).toBe(240); // 部品が持っている値 (既定) は変わらない
    const dividers = app.querySelectorAll('.ric-splitter__divider');
    expect(dividers[0]!.getAttribute('aria-valuenow')).toBe('110');
    expect(dividers[1]!.getAttribute('aria-valuenow')).toBe('100');
  });

  // 利用アプリの報告 (alpha.43): アプリが size を持つ形で、1 フレームの間に矢印キーを 2 回押すと 1 回分しか動かなかった
  // (部品が、次の描画で size を読むまで、前の値から数えていた)。
  it('矢印キーを続けて押すと、描画を待たずに、押した回数だけ進む (部品が持つ形)', async () => {
    const app = setupApp();
    const sizes: number[] = [];
    const handle = createApp('#app', { split: createUiSplitter({ side: 'S', size: 200, onSizeChange: (px) => sizes.push(px) }, 'M') }, (s) => s.split());
    await flush();
    const divider = app.querySelector('.ric-splitter__divider')!;
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(sizes).toEqual([210, 220]);
    expect(handle.split.size).toBe(220);
  });

  it('矢印キーを続けて押すと、描画を待たずに、押した回数だけ進む (アプリが持つ形: size を関数で渡す)', async () => {
    const app = setupApp();
    const handle = createApp(
      '#app',
      { px: 200, split: createUiSplitter({ side: 'S', size: (s: { px: number }) => s.px, onSizeChange: (px) => { handle.px = px; } }, 'M') },
      (s) => s.split(),
    );
    await flush();
    const divider = app.querySelector('.ric-splitter__divider')!;
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(handle.px).toBe(220);
  });

  it('矢印キーを続けて押すと、描画を待たずに、押した回数だけ進む (アプリが持つ形: 描くたびに size を渡す)', async () => {
    const app = setupApp();
    const handle = createApp('#app', { px: 200, split: createUiSplitter({ side: 'S', onSizeChange: (px) => { handle.px = px; } }, 'M') }, (s) => s.split({ size: s.px }));
    await flush();
    const divider = app.querySelector('.ric-splitter__divider')!;
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    divider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(handle.px).toBe(220);
  });

  it('保存した大きさを、あとから戻す: split({ size }) (以前の setSize)', async () => {
    const app = setupApp();
    const handle = createApp('#app', { split: createUiSplitter({ side: 'S' }, 'M') }, (s) => s.split());
    await flush();
    handle.split.size = 320;
    handle.renderNow();
    expect((app.querySelector('.ric-splitter__side') as HTMLElement).style.flexBasis).toBe('320px');
  });

  it('作るときに open: false を渡すと、最初から折り畳まれていて、アニメーションはしない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split() : null));
    split = place(handle, createUiSplitter({ open: false }));
    await flush();
    expect(split!.open).toBe(false);
    expect(app.querySelector('.ric-splitter__side')!.className).toContain('ric-splitter__side--collapsed');
    expect(app.querySelector('.ric-splitter')!.className).not.toContain('toggling');
  });
});

describe('createUiSplitter: dispose', () => {
  it('unmount 後は再登録するまで描画されない', async () => {
    const app = setupApp();
    let split: ReturnType<typeof createUiSplitter>;
    const handle = createApp('#app', {}, () => (split ? split({}) : null));
    split = place(handle, createUiSplitter());
    await flush();
    expect(app.querySelector('.ric-splitter')).not.toBeNull();

    handle.unmount();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => split!({})).not.toThrow();
    expect(split!({})).toBeNull();
    errorSpy.mockRestore();
  });
});
