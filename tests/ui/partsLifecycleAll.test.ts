// 全部の部品を通して、登録・通知・破棄を確かめる。
// 前の版 (プロトタイプ) で起きた問題が、部品を増やしても戻らないようにするための表:
//   1. 登録を忘れても黙って動かないだけだった        → 登録していない部品は、エラーを出して何も描かない
//   2. 画面の外へ出す部品 (dialog など) が出ない置き場所があった → 1 段目に置けば、最初の描画から出る
//   3. 部品が自分で変わっても、描き直しが起きない置き方があった   → 部品の変更は、必ずアプリの描き直しになる
//   4. 外した部品が document のイベントを聞き続けた    → 消す・置き換える・unmount のどれでも、聞くのをやめる
//   5. 外した部品が、あとからアプリを描き直した        → 破棄した部品は、もう描き直しを頼まない
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import type { RicNode } from '../../src/types.js';
import {
  createUiAccordion,
  createUiCollapseBox,
  createDialog,
  createPopover,
  createMenu,
  createUiScrollPane,
  createUiSplitter,
  createUiTabs,
  createToast,
  createUiTooltip,
  createUiTweakPanel,
} from '../../src/ui/index.js';
import { flush, setupApp } from '../_helpers/dom.js';

type AnyPart = ((...a: unknown[]) => RicNode) & { props?: Record<string, unknown> };
const btn = { tag: 'button', children: ['b'] } as RicNode;
const items = [{ key: 'a', label: 'A', children: 'x' }, { key: 'b', label: 'B', children: 'y' }];

// 部品ごとに: 作り方、描き方、「部品が自分で変わる」操作 (あれば)。
// 画面に場所の無い部品 (dialog・menu・popover・toast) は render で呼ばない (draw は null。2.0.0-alpha.48、設計書 §77)
type OpensAt = { openAt: (p: { x: number; y: number }) => void };
const PARTS: Record<string, { make: () => AnyPart; draw?: (p: AnyPart) => RicNode; poke?: (p: AnyPart, root: HTMLElement) => void }> = {
  dialog: { make: () => createDialog({ title: 't', open: true }, 'body') as AnyPart, draw: () => null },
  menu: { make: () => createMenu(btn) as AnyPart, draw: () => null, poke: (p) => (p as unknown as OpensAt).openAt({ x: 1, y: 1 }) },
  popover: { make: () => createPopover('panel') as AnyPart, draw: () => null, poke: (p) => (p as unknown as OpensAt).openAt({ x: 1, y: 1 }) },
  tooltip: { make: () => createUiTooltip({ content: 'hint' }, btn) as AnyPart, poke: (_p, root) => root.querySelector('.ric-tooltip')!.dispatchEvent(new Event('mouseenter')) },
  toast: { make: () => createToast() as unknown as AnyPart, draw: () => null, poke: (p) => (p as unknown as { show: (m: string) => void }).show('saved') },
  tabs: { make: () => createUiTabs({ items }) as AnyPart, poke: (_p, root) => (root.querySelectorAll('[role="tab"]')[1] as HTMLElement).click() },
  accordion: { make: () => createUiAccordion({ items }) as AnyPart, poke: (_p, root) => (root.querySelector('.ric-accordion__header') as HTMLElement).click() },
  collapseBox: { make: () => createUiCollapseBox({ open: true }, 'box') as AnyPart },
  splitter: { make: () => createUiSplitter({ side: 'S' }, 'M') as AnyPart, poke: (_p, root) => root.querySelector('.ric-splitter__divider')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) },
  scrollPane: { make: () => createUiScrollPane({}, 'long') as AnyPart },
  tweakPanel: { make: () => createUiTweakPanel({ data: { n: 1, f: { m: 2 } } }) as AnyPart },
  mdEditor: { make: () => createUiMdEditor({ value: '# a', oninput: () => {} }) as AnyPart },
};
const names = Object.keys(PARTS);

// document と window に付けたリスナーを数える (付けた数 − 外した数)
const watchListeners = () => {
  const live = new Map<string, number>();
  const key = (who: string, type: string, fn: unknown, opt: unknown): string => {
    const capture = typeof opt === 'boolean' ? opt : !!(opt as AddEventListenerOptions | undefined)?.capture;
    return `${who}:${type}:${capture}:${ids.get(fn as object) ?? ids.set(fn as object, ids.size).get(fn as object)}`;
  };
  const ids = new Map<object, number>();
  const spies = [document, window].flatMap((target) => {
    const who = target === document ? 'document' : 'window';
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    return [
      vi.spyOn(target as EventTarget, 'addEventListener').mockImplementation((type, fn, opt) => {
        live.set(key(who, type, fn, opt), 1);
        add(type, fn as EventListener, opt);
      }),
      vi.spyOn(target as EventTarget, 'removeEventListener').mockImplementation((type, fn, opt) => {
        live.delete(key(who, type, fn, opt));
        remove(type, fn as EventListener, opt);
      }),
    ];
  });
  return { left: (): string[] => [...live.keys()].map((k) => k.split(':').slice(0, 2).join(':')), restore: (): void => spies.forEach((s) => s.mockRestore()) };
};

describe('全部品: 登録・通知・破棄', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    errorSpy.mockRestore();
    document.body.innerHTML = '';
  });

  it.each(names)('%s: 登録していないと、エラーを出して何も描かない (黙って動かない、にはならない)', (name) => {
    const part = PARTS[name]!.make();
    if (name === 'toast') (part as unknown as { show: (m: string) => void }).show('x');
    else expect(part()).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });

  it.each(names)('%s: 1 段目に置けば、最初の描画から描ける。エラーは出ない', async (name) => {
    const root = setupApp();
    const { make, draw } = PARTS[name]!;
    const app = createApp('#app', { part: make() }, (s) => ({ tag: 'div', children: [(draw ?? ((p) => p()))(s.part)] }));
    await flush();
    expect(errorSpy).not.toHaveBeenCalled();
    // 画面の外へ出す部品で最初から開いているもの (dialog) は、render で呼ばなくてもアプリの portal に出ている
    if (name === 'dialog') expect(document.body.textContent).toContain('body');
    if (!['toast', 'dialog', 'menu', 'popover'].includes(name)) expect(root.firstElementChild!.childElementCount).toBeGreaterThan(0);
    app.unmount();
  });

  it.each(names.filter((n) => PARTS[n]!.poke))('%s: 部品が自分で変わると、アプリが描き直す。破棄したあとは描き直さない', async (name) => {
    const root = setupApp();
    const { make, draw, poke } = PARTS[name]!;
    let draws = 0;
    const part = make();
    const app = createApp('#app', { part }, (s) => {
      draws += 1;
      return { tag: 'div', children: [s.part ? (draw ?? ((p) => p()))(s.part) : null] };
    });
    await flush();
    const before = draws;
    poke!(part, root);
    await flush();
    expect(draws).toBeGreaterThan(before);

    // 破棄したあとで、部品が自分の予定 (タイマーなど) を持っていても、アプリは描き直されない
    if (name === 'toast') (part as unknown as { show: (m: string, o: object) => void }).show('again', { duration: 20 });
    delete (app as Record<string, unknown>).part;
    await flush();
    const afterDelete = draws;
    await flush(60);
    await flush();
    expect(draws).toBe(afterDelete);
    app.unmount();
  });

  it.each(['キーを消す', '別の部品に置き換える', 'unmount する'])('全部の部品を置いて開いたあと、%sと、document と window のリスナーが残らない', async (how) => {
    const root = setupApp();
    const watch = watchListeners();
    try {
      const state = Object.fromEntries(names.map((n) => [n, PARTS[n]!.make()]));
      const app = createApp('#app', state, (s) => ({
        tag: 'div',
        children: names.map((n) => {
          const part = (s as Record<string, AnyPart | undefined>)[n];
          return part ? (PARTS[n]!.draw ?? ((p: AnyPart) => p()))(part) : null;
        }),
      }));
      await flush();
      for (const n of names) PARTS[n]!.poke?.(state[n]!, root);
      await flush();
      expect(watch.left().length).toBeGreaterThan(0); // 開いている間は、聞いている

      const bag = app as unknown as Record<string, unknown>;
      if (how === 'キーを消す') for (const n of names) delete bag[n];
      else if (how === '別の部品に置き換える') for (const n of names) bag[n] = null;
      else app.unmount();
      await flush();
      if (how !== 'unmount する') {
        // アプリ自身が聞いているものは残ってよい。部品の分が無くなったことを、unmount との差で見る
        const whileMounted = watch.left();
        app.unmount();
        await flush();
        expect(whileMounted).toEqual(watch.left());
      }
      expect(watch.left()).toEqual([]);
      expect(document.querySelector('[role="dialog"], [role="tooltip"], .ric-toast')).toBeNull();
    } finally {
      watch.restore();
    }
  });

  it.each(names)('%s: 1 つの部品を 2 つのアプリに置くと、2 つ目でエラーになる', (name) => {
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    const part = PARTS[name]!.make();
    const a = createApp('#a', { part }, () => null);
    expect(errorSpy).not.toHaveBeenCalled();
    const b = createApp('#b', { part }, () => null);
    expect(errorSpy).toHaveBeenCalled();
    a.unmount();
    b.unmount();
  });
});
