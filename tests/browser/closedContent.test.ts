// 実ブラウザ: 閉じた部品の中身 (2.0.0-alpha.53、設計書 §85.4)。
//
// dialog・menu・popover・collapseBox・accordion・splitter は、中身を初めて開いたときに作り、閉じても文書に残す。
// 閉じている間は中身の関数を呼ばず、中身の箱を島 (island) にして、最後に開いていたときの中身のまま止める。
// 開くと、今の state で描き直す (コアは、島になる前に描いた子から比べる)。
//
// 確かめること:
//   1. 閉じている間に state を変えても、開き直すと、同じ state で最初から開いて作ったアプリ (お手本) と
//      中身 (HTML・入力欄の値・チェック) が同じになる。開閉と変更の順番を 6 通り、6 部品で。
//   2. 一度も開いていない部品は中身を作らない。閉じている間は中身の関数を呼ばない。
//   3. 閉じた中身の DOM は、閉じたときのまま (フォームの送信も、閉じたときの値になる)。資料に書く事実。
//   4. dialog を閉じたとき、戻す先が無ければフォーカスを外す (閉じた入力欄が編集中のまま残らない)。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { bindCheckbox, bindInput } from '../../src/ui/bind.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, until } from '../_helpers/dom.js';

injectStyles(document);
const { div, span, ul, li } = tags as any;

const running = (): Animation[] => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
const settle = async (app: any): Promise<void> => {
  await until(() => running().length === 0, '動きが終わる', 6000);
  await flush();
  app.renderNow();
  await until(() => running().length === 0, '動きが終わる', 6000);
  await flush();
};

type Plain = { text: string; flag: boolean; name: string; chk: boolean; items: { id: number; label: string }[]; innerOpen: boolean };
const initial = (): Plain => ({ text: 'A', flag: false, name: 'x', chk: false, items: [{ id: 1, label: 'one' }, { id: 2, label: 'two' }, { id: 3, label: 'three' }], innerOpen: false });

// 中身: 文字・key 付きの一覧・条件で出る要素・入力欄・チェック・中に入れた collapseBox
const view = (s: any) => [
  span({ class: s.flag ? 'txt on' : 'txt' }, s.text),
  ul(s.items.map((it: any) => li({ key: it.id }, it.label))),
  s.flag ? span({ class: 'extra' }, 'extra') : null,
  bindInput(s, 'name', { 'aria-label': 'name' }),
  bindCheckbox(s, 'chk', 'check'),
  s.inner({ open: s.innerOpen }, span(`inner ${s.text}`)),
];
// menu の項目は文字だけ (入力欄は項目にしない)
const menuView = (s: any) => [
  div({ class: s.flag ? 'txt on' : 'txt' }, s.text),
  ...s.items.map((it: any) => div({ key: it.id }, it.label)),
  s.flag ? div({ class: 'extra' }, 'extra') : null,
];

interface Kind {
  name: string;
  make: (openAtStart: boolean) => { parts: Record<string, unknown>; render: (s: any) => unknown };
  setOpen: (app: any, v: boolean) => void;
  content: (root: Element) => Element | null;
}
const KINDS: Kind[] = [
  {
    name: 'dialog',
    make: (o) => ({ parts: { part: createDialog({ title: 't', open: o }, (s: any) => view(s)) }, render: () => span('main') }),
    setOpen: (app, v) => { app.part.open = v; },
    content: (r) => r.querySelector('.ric-dialog__body'),
  },
  {
    name: 'popover',
    make: () => ({ parts: { part: createPopover((s: any) => view(s)) }, render: () => span('main') }),
    // menu と popover は、開く場所を openAt で渡す (open = true では開かない)
    setOpen: (app, v) => { if (v) app.part.openAt({ x: 20, y: 20 }); else app.part.open = false; },
    content: (r) => r.querySelector('.ric-popover'),
  },
  {
    name: 'menu',
    make: () => ({ parts: { part: createMenu((s: any) => menuView(s)) }, render: () => span('main') }),
    setOpen: (app, v) => { if (v) app.part.openAt({ x: 20, y: 20 }); else app.part.open = false; },
    content: (r) => r.querySelector('.ric-menu'),
  },
  {
    name: 'collapseBox',
    make: (o) => ({ parts: { part: createUiCollapseBox({ open: o }, (s: any) => view(s)) }, render: (s) => s.part() }),
    setOpen: (app, v) => { app.part.open = v; },
    content: (r) => r.querySelector('.ric-collapse-box__inner'),
  },
  {
    name: 'accordion',
    make: (o) => ({ parts: { part: createUiAccordion({ value: o ? ['a'] : [], items: [{ key: 'a', label: 'A', children: (s: any) => view(s) }] }) }, render: (s) => s.part() }),
    setOpen: (app, v) => { app.part.value = v ? ['a'] : []; },
    content: (r) => r.querySelector('.ric-accordion__body-inner'),
  },
  {
    name: 'splitter',
    make: (o) => ({ parts: { part: createUiSplitter({ open: o, side: (s: any) => view(s) }, span('main')) }, render: (s) => div({ style: { height: '300px' } }, s.part()) }),
    setOpen: (app, v) => { app.part.open = v; },
    content: (r) => r.querySelector('.ric-splitter__side'),
  },
];

const mount = (kind: Kind, plain: Plain, openAtStart: boolean, id: string) => {
  const root = document.createElement('div');
  root.id = id;
  document.body.appendChild(root);
  const { parts, render } = kind.make(openAtStart);
  const app = createApp(`#${id}`, { ...structuredClone(plain), inner: createUiCollapseBox(), ...parts } as any, render as any);
  if (openAtStart && (kind.name === 'menu' || kind.name === 'popover')) kind.setOpen(app, true);
  return { root, app };
};

// 中身の比べ方: HTML (部品が振る番号は消す) と、入力欄の値・チェック
const snapshot = (el: Element | null) => ({
  html: (el?.innerHTML ?? '<none>').replace(/(ricdom-[a-z-]*?)\d+/g, '$1N'),
  values: [...(el?.querySelectorAll('input') ?? [])].map((i) => (i.type === 'checkbox' ? String(i.checked) : i.value)),
});

const M1 = (app: any): void => {
  app.text = 'B'; app.flag = true; app.name = 'typed'; app.chk = true; app.innerOpen = true;
  app.items = [app.items[2], app.items[0], app.items[1]];
};
const M2 = (app: any): void => {
  app.text = 'C'; app.flag = false; app.innerOpen = false;
  app.items = [...app.items.filter((it: any) => it.id !== 1), { id: 4, label: 'four' }];
};
const M3 = (app: any): void => {
  app.text = 'D'; app.name = ''; app.chk = false; app.items = [];
};

type Step = 'open' | 'close' | 'wait' | 'now' | 'm1' | 'm2' | 'm3';
const SEQS: Record<string, Step[]> = {
  '閉じきってから変えて開く': ['open', 'wait', 'close', 'wait', 'm1', 'open', 'wait'],
  '閉じる途中で変えて開き直す': ['open', 'wait', 'close', 'now', 'm1', 'open', 'wait'],
  '一度も開かずに変えて開く': ['m1', 'open', 'wait'],
  '閉じている間に 2 回変える・2 回開き直す': ['open', 'wait', 'close', 'wait', 'm1', 'wait', 'm2', 'open', 'wait', 'close', 'now', 'm3', 'wait', 'open', 'wait'],
  '連打と変更を描画なしで混ぜる': ['open', 'wait', 'close', 'open', 'm1', 'close', 'm2', 'open', 'close', 'now', 'open', 'now', 'close', 'm3', 'open', 'wait'],
  '閉じた状態で終える (閉じている間の中身は見ない)': ['open', 'wait', 'm1', 'close', 'wait', 'm2', 'open', 'wait', 'close', 'wait'],
};

let errors: ReturnType<typeof vi.spyOn>;
let warns: ReturnType<typeof vi.spyOn> | undefined;
afterEach(() => {
  errors?.mockRestore();
  warns?.mockRestore();
  warns = undefined;
  document.body.innerHTML = '';
});

describe('閉じている間に変えた state が、開き直すと出る', () => {
  for (const kind of KINDS) {
    for (const [title, seq] of Object.entries(SEQS)) {
      it(`${kind.name}: ${title}`, async () => {
        errors = vi.spyOn(console, 'error');
        warns = vi.spyOn(console, 'warn');
        document.body.innerHTML = '';
        document.body.style.setProperty('--ric-duration', '120ms');
        const t = mount(kind, initial(), false, 'app');
        await flush();
        let isOpen = false;
        for (const step of seq) {
          if (step === 'open') { kind.setOpen(t.app, true); isOpen = true; }
          else if (step === 'close') { kind.setOpen(t.app, false); isOpen = false; }
          else if (step === 'wait') await settle(t.app);
          else if (step === 'now') t.app.renderNow();
          else ({ m1: M1, m2: M2, m3: M3 })[step](t.app);
        }
        await settle(t.app);
        // 編集中の欄 (フォーカスのある input) は、state が変わっても入れ直さない決まり (設計書 §3.2) がある。
        // 描画をはさまずに「閉じる → 変える → 開く」と書くと、描画から見れば開いたままで、入力欄のフォーカスも残る。
        // その欄は編集中なので、フォーカスを外して描き直してから比べる
        (document.activeElement as HTMLElement | null)?.blur?.();
        t.app.renderNow();
        const got = snapshot(kind.content(t.root));
        // 開いて中身が出ていること (お手本と同じでも、両方とも空では確かめにならない)
        if (isOpen) expect(kind.content(t.root)!.textContent).toContain(t.app.text);
        // お手本: 同じ state で、最初から開いて作ったアプリ
        const plain: Plain = { text: t.app.text, flag: t.app.flag, name: t.app.name, chk: t.app.chk, items: t.app.items.map((x: any) => ({ ...x })), innerOpen: t.app.innerOpen };
        if (isOpen) {
          const o = mount(kind, plain, true, 'oracle');
          await settle(o.app);
          const want = snapshot(kind.content(o.root));
          o.app.unmount();
          expect(got).toEqual(want);
        } else {
          // 閉じて終えたら、開いて比べる (閉じている間の中身は、閉じたときのまま)
          kind.setOpen(t.app, true);
          await settle(t.app);
          (document.activeElement as HTMLElement | null)?.blur?.();
          t.app.renderNow();
          const reopened = snapshot(kind.content(t.root));
          expect(kind.content(t.root)!.textContent).toContain(t.app.text);
          const o = mount(kind, plain, true, 'oracle');
          await settle(o.app);
          const want = snapshot(kind.content(o.root));
          o.app.unmount();
          expect(reopened).toEqual(want);
        }
        t.app.unmount();
        expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
        expect(warns!.mock.calls.map((c) => String(c[0]))).toEqual([]);
      });
    }
  }

  it('閉じる動きの途中で unmount しても、エラーが出ない', async () => {
    errors = vi.spyOn(console, 'error');
    for (const kind of KINDS) {
      document.body.innerHTML = '';
      document.body.style.setProperty('--ric-duration', '300ms');
      const t = mount(kind, initial(), false, 'app');
      kind.setOpen(t.app, true); await settle(t.app);
      kind.setOpen(t.app, false); t.app.renderNow();
      t.app.unmount();
      await new Promise((r) => setTimeout(r, 500)); // 閉じる動き (300ms) が終わるはずだった時刻のあとまで、何も起きないことを確かめる
    }
    expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
  });
});

describe('閉じている間は中身を作らない・中身の関数を呼ばない', () => {
  for (const kind of KINDS) {
    it(`${kind.name}: 開く前は中身が無い。閉じている間は呼ばず、DOM は閉じたときのまま。開くと今の state で描く`, async () => {
      document.body.innerHTML = '';
      document.body.style.setProperty('--ric-duration', '0s');
      let calls = 0;
      // 中身の関数が呼ばれた回数を数える
      const wrapView = (f: (s: any) => unknown) => (s: any) => { calls += 1; return f(s); };
      const parts: Record<string, Kind['make']> = {
        dialog: () => ({ parts: { part: createDialog({ title: 't' }, wrapView(view) as any) }, render: () => span('main') }),
        popover: () => ({ parts: { part: createPopover(wrapView(view) as any) }, render: () => span('main') }),
        menu: () => ({ parts: { part: createMenu(wrapView(menuView) as any) }, render: () => span('main') }),
        collapseBox: () => ({ parts: { part: createUiCollapseBox(wrapView(view) as any) }, render: (s) => s.part() }),
        accordion: () => ({ parts: { part: createUiAccordion({ items: [{ key: 'a', label: 'A', children: wrapView(view) as any }] }) }, render: (s) => s.part() }),
        splitter: () => ({ parts: { part: createUiSplitter({ open: false, side: wrapView(view) as any }, span('main')) }, render: (s) => div({ style: { height: '300px' } }, s.part()) }),
      };
      const t = mount({ ...kind, make: parts[kind.name]! }, initial(), false, 'app');
      await flush();
      t.app.text = 'B'; t.app.renderNow();
      expect(calls).toBe(0);
      expect(kind.content(t.root)?.children.length ?? 0).toBe(0);

      kind.setOpen(t.app, true); await settle(t.app);
      expect(calls).toBeGreaterThan(0);
      expect(kind.content(t.root)!.textContent).toContain('B');

      kind.setOpen(t.app, false); await settle(t.app);
      calls = 0;
      t.app.text = 'C'; t.app.renderNow();
      t.app.text = 'D'; t.app.renderNow();
      expect(calls).toBe(0);
      expect(kind.content(t.root)!.textContent).toContain('B'); // 閉じたときのまま
      expect(kind.content(t.root)!.textContent).not.toContain('D');

      kind.setOpen(t.app, true); await settle(t.app);
      expect(kind.content(t.root)!.textContent).toContain('D');
      expect(kind.content(t.root)!.textContent).not.toContain('B');
      t.app.unmount();
    });
  }
});

// 資料に書く事実: 閉じた中身の DOM は閉じたときのまま。アプリを <form> で包むと、送信も閉じたときの値になり、
// 一度も開いていない部品の欄は送信に入らない。値は state から読む。
describe('閉じた中身とフォームの送信 (事実)', () => {
  for (const name of ['dialog', 'collapseBox'] as const) {
    it(`${name}: 開く前は送信に入らない。開いて閉じたあとは、閉じたときの値で入る。開き直すと今の値になる`, async () => {
      document.body.innerHTML = '<form id="f"><div id="app"></div></form>';
      document.body.style.setProperty('--ric-duration', '0s');
      const field = (s: any) => tags.input({ name: 'field', value: s.v, 'aria-label': 'field' });
      const part = name === 'dialog' ? createDialog({ title: 't' }, field as any) : createUiCollapseBox(field as any);
      const app: any = createApp('#app', { v: 'one', part } as any, (s: any) => (name === 'dialog' ? span('main') : s.part()));
      const sent = (): unknown => new FormData(document.getElementById('f') as HTMLFormElement).get('field');
      await flush();
      expect(sent()).toBeNull();
      app.part.open = true; await settle(app);
      expect(sent()).toBe('one');
      app.part.open = false; await settle(app);
      app.v = 'two'; app.renderNow();
      expect(sent()).toBe('one');
      app.part.open = true; await settle(app);
      expect(sent()).toBe('two');
      app.unmount();
    });
  }
});

describe('dialog を閉じたとき、戻す先が無ければフォーカスを外す', () => {
  it('同じ処理の中で閉じて値を変えて開き直しても、入力欄に今の値が出る', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    document.body.style.setProperty('--ric-duration', '0s');
    const app: any = createApp('#app', { name: 'x', dlg: createDialog({ title: 't' }, (s: any) => bindInput(s, 'name', { 'aria-label': 'n' })) } as any, () => null);
    await flush();
    app.dlg.open = true; app.renderNow();
    await until(() => document.activeElement?.tagName === 'INPUT', '入力欄にフォーカス');
    const input = document.activeElement as HTMLInputElement;
    app.dlg.open = false; app.renderNow();
    // 戻す先が無い (開く前のフォーカスは body)。閉じた dialog の中にフォーカスを残さない
    expect(input.closest('[role="dialog"]')!.contains(document.activeElement)).toBe(false);
    app.name = 'new';
    app.dlg.open = true; app.renderNow();
    await settle(app);
    expect(input.value).toBe('new');
    app.unmount();
  });
});
