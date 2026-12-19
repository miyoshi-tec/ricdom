// 実ブラウザ: 閉じた部品の中にフォーカスを残さない (2.0.0-alpha.54、設計書 §85.5)。
//
// 閉じた部品は文書に残り、inert になる (2.0.0-alpha.53)。中の入力欄にフォーカスがあるまま state で閉じると、
// ブラウザは inert の中のフォーカスを次のフレームで外すが、それまではフォーカスが残る。コアは、フォーカスのある
// 入力欄を「編集中」として value を入れ直さない (設計書 §3.2、SPEC §2.4) ので、同じ処理の中で値を変えて開き直すと、
// 欄は古い値のまま残っていた (開き直すと inert が外れ、フォーカスは残り続ける)。
// コアは、要素に inert を付けた描画の最後に、その中にフォーカスがあれば外す (ブラウザが次のフレームで
// することを、次の描画より前にする。描画の途中で外さない理由は blurAfterRender.test.ts)。
//
// 確かめること:
//   1. 7 部品 (accordion・collapseBox・tweakPanel の folder・splitter・menu・popover・dialog) で、中の欄に
//      フォーカス → state で閉じて描く → 値を変えて開いて描く (同じ処理) → 欄に今の値が出る。
//      閉じたとき、フォーカスは inert の中に残らない。
//   2. inert を付けた要素の外にフォーカスがあれば、触らない (blur しない)。
//   3. inert の値が前の描画と同じなら、コアは何もしない (中にフォーカスがあっても)。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { bindInput } from '../../src/ui/bind.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, until } from '../_helpers/dom.js';

injectStyles(document);
const { div, span, input } = tags as any;

const running = (): Animation[] => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
const settle = async (app: any): Promise<void> => {
  await until(() => running().length === 0, '動きが終わる', 6000);
  await flush();
  app.renderNow();
  await until(() => running().length === 0, '動きが終わる', 6000);
  await flush();
};

const field = (s: any) => bindInput(s, 'name', { 'aria-label': 'name' });

interface Kind {
  name: string;
  state: () => Record<string, unknown>;
  render: (s: any) => unknown;
  setOpen: (app: any, v: boolean) => void;
  // 欄の値を変える (tweakPanel は params の中の値)
  setValue: (app: any, v: string) => void;
  field: (root: Element) => HTMLInputElement | null;
}

const KINDS: Kind[] = [
  {
    name: 'accordion',
    state: () => ({ name: 'old', part: createUiAccordion({ value: [], items: [{ key: 'a', label: 'A', children: field as any }] }) }),
    render: (s) => s.part(),
    setOpen: (app, v) => { app.part.value = v ? ['a'] : []; },
    setValue: (app, v) => { app.name = v; },
    field: (r) => r.querySelector('.ric-accordion__body-inner input'),
  },
  {
    name: 'collapseBox',
    state: () => ({ name: 'old', part: createUiCollapseBox(field as any) }),
    render: (s) => s.part(),
    setOpen: (app, v) => { app.part.open = v; },
    setValue: (app, v) => { app.name = v; },
    field: (r) => r.querySelector('.ric-collapse-box__inner input'),
  },
  {
    name: 'tweakPanel folder',
    state: () => ({ params: { f: { txt: 'old' } }, fOpen: false, part: createUiTweakPanel() }),
    render: (s) => s.part({ data: s.params, openFolders: s.fOpen ? ['f'] : [] }),
    setOpen: (app, v) => { app.fOpen = v; },
    setValue: (app, v) => { app.params = { ...app.params, f: { ...app.params.f, txt: v } }; },
    field: (r) => r.querySelector('[data-ricdom-tweak-key="f.txt"] input'),
  },
  {
    name: 'splitter',
    state: () => ({ name: 'old', part: createUiSplitter({ open: false, side: field as any }, span('main')) }),
    render: (s) => div({ style: { height: '300px' } }, s.part()),
    setOpen: (app, v) => { app.part.open = v; },
    setValue: (app, v) => { app.name = v; },
    field: (r) => r.querySelector('.ric-splitter__side input'),
  },
  {
    name: 'menu',
    state: () => ({ name: 'old', part: createMenu(field as any) }),
    render: () => span('main'),
    setOpen: (app, v) => { if (v) app.part.openAt({ x: 20, y: 20 }); else app.part.open = false; },
    setValue: (app, v) => { app.name = v; },
    field: (r) => r.querySelector('.ric-popup__body input'),
  },
  {
    name: 'popover',
    state: () => ({ name: 'old', part: createPopover(field as any) }),
    render: () => span('main'),
    setOpen: (app, v) => { if (v) app.part.openAt({ x: 20, y: 20 }); else app.part.open = false; },
    setValue: (app, v) => { app.name = v; },
    field: (r) => r.querySelector('.ric-dropdown__body input'),
  },
  {
    name: 'dialog',
    state: () => ({ name: 'old', part: createDialog({ title: 't' }, field as any) }),
    render: () => span('main'),
    setOpen: (app, v) => { app.part.open = v; },
    setValue: (app, v) => { app.name = v; },
    field: (r) => r.querySelector('.ric-dialog__body input'),
  },
];

let errors: ReturnType<typeof vi.spyOn> | undefined;
afterEach(() => {
  errors?.mockRestore();
  errors = undefined;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('閉じた部品の中にフォーカスを残さない', () => {
  for (const kind of KINDS) {
    it(`${kind.name}: 中の欄にフォーカスがあるまま state で閉じ、値を変えて同じ処理で開き直すと、欄に今の値が出る`, async () => {
      errors = vi.spyOn(console, 'error');
      document.body.innerHTML = '<div id="app"></div>';
      document.body.style.setProperty('--ric-duration', '120ms');
      const root = document.getElementById('app')!;
      const app: any = createApp('#app', kind.state() as any, kind.render as any);
      await flush();
      kind.setOpen(app, true);
      await settle(app);
      const el = kind.field(document.body)!;
      expect(el).not.toBeNull();
      el.focus();
      expect(document.activeElement).toBe(el);

      // 見出しや ✕ を押さずに、state で閉じて描く
      kind.setOpen(app, false);
      app.renderNow();
      const closed = el.closest('[inert]');
      expect(closed).not.toBeNull(); // 閉じた中身は inert
      expect.soft(closed!.contains(document.activeElement)).toBe(false); // フォーカスは inert の中に残らない

      // 同じ処理の中で、値を変えて開き直す
      kind.setValue(app, 'new');
      kind.setOpen(app, true);
      app.renderNow();
      expect(el.isConnected).toBe(true);
      expect(el.value).toBe('new');
      await settle(app);
      expect(el.value).toBe('new');
      expect(root.isConnected).toBe(true);
      app.unmount();
      expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
    });
  }
});

describe('inert を付けても、外のフォーカスには触らない', () => {
  it('inert を付けた要素の外にフォーカスがあれば、blur しない', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app: any = createApp('#app', { closed: false } as any, (s: any) =>
      div(input({ class: 'outside', 'aria-label': 'outside' }), div({ class: 'box', inert: s.closed }, input({ class: 'inside', 'aria-label': 'inside' }))),
    );
    await flush();
    const outside = document.querySelector('.outside') as HTMLInputElement;
    outside.focus();
    const blurs = vi.fn();
    outside.addEventListener('blur', blurs);
    app.closed = true;
    app.renderNow();
    expect((document.querySelector('.box') as HTMLElement).inert).toBe(true);
    expect(document.activeElement).toBe(outside);
    expect(blurs).not.toHaveBeenCalled();
    app.unmount();
  });

  it('inert の値が前の描画と同じなら、中にフォーカスがあっても何もしない', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app: any = createApp('#app', { n: 0 } as any, (s: any) =>
      div({ class: 'box', inert: true, 'data-n': s.n }, input({ class: 'inside', 'aria-label': 'inside' })),
    );
    await flush();
    const box = document.querySelector('.box') as HTMLElement;
    // ricdom の外で inert を外して、中の欄にフォーカスを置く (コアは VDOM の前後だけを比べる)
    box.inert = false;
    const inside = document.querySelector('.inside') as HTMLInputElement;
    inside.focus();
    expect(document.activeElement).toBe(inside);
    const blurSpy = vi.spyOn(HTMLElement.prototype, 'blur');
    app.n = 1; app.renderNow();
    app.n = 2; app.renderNow();
    expect(blurSpy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(inside);
    expect(box.getAttribute('data-n')).toBe('2');
    app.unmount();
  });
});
