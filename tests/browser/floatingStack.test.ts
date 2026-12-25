// 実ブラウザ契約テスト: 浮かぶ部品 (dialog・menu・popover・tooltip) が重なったときの前後とキー操作 (2.0.0-alpha.56)。
//
// 規則は 1 つ: あとから開いた物が前に出て、キーは一番前の物だけが受ける。
//
// alpha.55 までは、前後が部品の種類 (z-index は dialog 501 > menu・popover・tooltip 401) と state の順で決まり、
// 開いた部品がそれぞれ document の keydown を聞いて、自分が一番前かを見なかった。そのため:
//   - dialog の中から開いた menu・popover・tooltip が dialog の後ろに隠れ、押せなかった
//   - dialog を 2 枚重ねると、Tab が上の dialog の ✕ から進まず、Escape 1 回で両方閉じた
//   - あとから開いた dialog が、state で先に書いてあると、前の dialog の後ろに出た
// 重なりの順 (elementFromPoint) と本物のフォーカスの移動は jsdom では見られないので、実ブラウザで確かめる。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import type { RicNode } from '../../src/types.js';
import { createDialog } from '../../src/ui/dialog.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { uiSelect } from '../../src/ui/select.js';
import { applyTheme } from '../../src/ui/theme.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { flush, motionDone, openOne, pressKey, settled } from '../_helpers/dom.js';
import { parkPointer } from '../_helpers/pointer.js';

injectStyles(document);

type AnyApp = Record<string, any> & { unmount: () => void; renderNow: () => void };
const mounted: AnyApp[] = [];
const mount = (host: string, state: object, render: (s: any) => RicNode = () => null): AnyApp => {
  const app = createApp(host, state as never, render as never) as unknown as AnyApp;
  mounted.push(app);
  return app;
};
const setup = (): void => {
  document.body.innerHTML = '<div id="app"></div><div id="app2"></div>';
  applyTheme(document.body, { palette: 'light' });
};
afterEach(async () => {
  for (const app of mounted.splice(0)) app.unmount();
  vi.restoreAllMocks();
  await parkPointer();
});

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const btn = (id: string, onclick?: (ev: MouseEvent) => void): RicNode => ({ tag: 'button', id, onclick, children: [id] }) as unknown as RicNode;
const box = (px = 220): RicNode => ({ tag: 'div', style: { height: `${px}px`, width: '320px' } }) as unknown as RicNode;
// 要素の真ん中にある物が、その要素 (か中の物) か = 前に出ていて押せるか
const isFront = (el: Element): boolean => {
  const r = el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
};
const dialogOf = (id: string): HTMLElement => $(id).closest<HTMLElement>('[role="dialog"]')!;
// 今フォーカスのある物の名前 (id、無ければ読み上げ名)
const at = (): string => {
  const a = document.activeElement;
  if (!a || a === document.body) return 'body';
  return a.id || `${a.closest('[role="dialog"]')?.querySelector('.ric-dialog__title')?.textContent ?? ''}${a.textContent}`;
};
const tabs = async (n: number, shift = false): Promise<string[]> => {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    await userEvent.tab({ shift });
    out.push(at());
  }
  return out;
};
const open = async (app: AnyApp, key: string): Promise<void> => {
  app[key].open = true;
  await motionDone();
};
// Escape と矢印は部品が document で受けるだけ、Enter はフォーカスのあるボタンを押すだけなので、本物のキーは使わない。
// Firefox の試験環境では、並んで走るほかのファイルがマウスを使うと、本物のキーがこのページに届かないことがある
// (2026-12-22 の CI)。ブラウザの動きを確かめる Tab だけは、本物を使う (tabs)。
const key = async (name: 'Escape' | 'Enter' | 'ArrowDown'): Promise<void> => {
  const el = document.activeElement as HTMLElement;
  if (name === 'Enter') el.click();
  else pressKey(el, name);
  await flush();
};

describe('実ブラウザ: dialog の中から開いた物は、dialog の前に出る', () => {
  // state の順がどちらでも同じ
  for (const menuFirst of [false, true]) {
    const order = menuFirst ? 'menu・popover が先' : 'dialog が先';
    const mountParts = (picked: string[] = []): AnyApp => {
      setup();
      const dlg = createDialog({ title: 'D' }, (s: any) => [btn('m', (e) => s.menu.openAt(e.currentTarget)), btn('p', (e) => s.pop.openAt(e.currentTarget)), box()]);
      const menu = createMenu(btn('i1', () => picked.push('i1')), btn('i2', () => picked.push('i2')));
      const pop = createPopover(btn('q1', () => picked.push('q1')), btn('q2'));
      return mount('#app', menuFirst ? { menu, pop, dlg } : { dlg, menu, pop }, (s) => btn('page', () => { s.dlg.open = true; }));
    };

    it(`menu: 見えていて押せる。Escape は menu だけを閉じ、次の Escape で dialog が閉じる (state は ${order})`, async () => {
      const picked: string[] = [];
      const app = mountParts(picked);
      $('page').focus();
      await open(app, 'dlg');
      await userEvent.click($('m'));
      await settled(() => openOne('[role="menu"]'));
      expect([isFront($('i1')), isFront($('i2'))]).toEqual([true, true]);
      await userEvent.click($('i2'));
      await flush();
      expect(picked).toEqual(['i2']);
      expect([app.menu.open, app.dlg.open, at()]).toEqual([false, true, 'm']);

      await userEvent.click($('m'));
      await settled(() => openOne('[role="menu"]'));
      await key('ArrowDown');
      expect(at(), '矢印は menu が受ける').toBe('i1');
      await key('Escape');
      expect([app.menu.open, app.dlg.open, at()]).toEqual([false, true, 'm']);
      await key('Escape');
      expect([app.dlg.open, at()]).toEqual([false, 'page']);
    });

    it(`popover: 見えていて押せる。Tab は dialog と popover の中を回り、Escape は 1 枚ずつ (state は ${order})`, async () => {
      const picked: string[] = [];
      const app = mountParts(picked);
      $('page').focus();
      await open(app, 'dlg');
      await userEvent.click($('p'));
      await settled(() => openOne('.ric-popover'));
      expect([isFront($('q1')), isFront($('q2'))]).toEqual([true, true]);
      await userEvent.click($('q1'));
      expect(picked).toEqual(['q1']);
      expect(app.pop.open).toBe(true);

      $('q1').focus();
      expect(await tabs(5)).toEqual(['q2', 'D✕', 'm', 'p', 'q1']);
      expect(await tabs(5, true)).toEqual(['p', 'm', 'D✕', 'q2', 'q1']);

      await key('Escape');
      expect([app.pop.open, app.dlg.open, at()]).toEqual([false, true, 'p']);
      expect(await tabs(3), 'popover が閉じたら、dialog の中だけを回る').toEqual(['D✕', 'm', 'p']);
      await key('Escape');
      expect([app.dlg.open, at()]).toEqual([false, 'page']);
    });
  }

  it('tooltip: dialog の前に出る。toast は、dialog・menu・tooltip より前に出る', async () => {
    setup();
    const app = mount('#app', {
      toast: createToast(),
      tip: createUiTooltip(),
      menu: createMenu(btn('i1')),
      dlg: createDialog({ title: 'D' }, (s: any) => [btn('first'), s.tip({ content: 'hint', placement: 'bottom' }, btn('q')), box()]),
    });
    await open(app, 'dlg');
    app.toast.show('saved', { duration: 0 });
    await motionDone();
    const r = document.querySelector('.ric-toast__item')!.getBoundingClientRect();
    app.menu.openAt({ x: r.x + 5, y: r.y - 5 }); // toast に重ねて開く
    await motionDone();
    // tooltip は、出したときに開いているどれよりも前。本物のマウスで載せないのは、待つ間に載せた状態が失われるため (次のテスト)
    $('q').parentElement!.dispatchEvent(new MouseEvent('mouseenter'));
    await motionDone();
    const tip = await settled(() => document.querySelector<HTMLElement>('.ric-tooltip__popup--open'));
    tip.style.pointerEvents = 'auto'; // ふだんは素通しなので、重なりを見るために受けるようにする
    expect(isFront(tip)).toBe(true);
    const z = (sel: string): number => Number(getComputedStyle(document.querySelector(sel)!).zIndex);
    expect(z('.ric-menu')).toBeGreaterThan(z('.ric-dialog'));
    expect(z('.ric-tooltip__popup')).toBeGreaterThan(z('.ric-menu'));
    expect(z('.ric-toast')).toBeGreaterThan(z('.ric-tooltip__popup'));
    expect(isFront(document.querySelector('.ric-toast__item')!)).toBe(true);
  });

  // Firefox の試験環境では、ほかのファイルのマウスで、載せた状態が途中で失われることがある。何が起きたかを記録し、
  // 「載っている間は出ている、外れたら消えている」を確かめる (どの順で起きても成り立つ)
  it('dialog と menu が開いていても、本物のマウスを載せると tooltip が出る', async () => {
    setup();
    const app = mount('#app', {
      tip: createUiTooltip(),
      menu: createMenu(btn('i1')),
      dlg: createDialog({ title: 'D' }, (s: any) => [btn('first'), s.tip({ content: 'hint' }, btn('q'))]),
    });
    await open(app, 'dlg');
    app.menu.openAt({ x: 5, y: 5 });
    await motionDone();
    const seen: string[] = [];
    for (const type of ['mouseenter', 'mouseleave']) $('q').parentElement!.addEventListener(type, () => seen.push(type));
    await userEvent.hover($('q'));
    app.renderNow();
    expect(seen).toContain('mouseenter');
    expect(!!document.querySelector('.ric-tooltip__popup--open'), seen.join(' → ')).toBe(seen[seen.length - 1] === 'mouseenter');
  });
});

describe('実ブラウザ: dialog を重ねる', () => {
  // confirm は edit の中のボタンから開く。state の順は両方
  const mountTwo = (confirmFirst: boolean): AnyApp => {
    setup();
    const edit = createDialog({ title: 'E' }, (s: any) => [btn('e1'), btn('del', () => { s.confirm.open = true; }), box(260)]);
    const confirm = createDialog({ title: 'C' }, (s: any) => [btn('c1'), btn('yes', () => { s.confirm.open = false; s.edit.open = false; })]);
    return mount('#app', confirmFirst ? { confirm, edit } : { edit, confirm }, (s) => btn('page', () => { s.edit.open = true; }));
  };
  const openBoth = async (): Promise<void> => {
    $('page').focus();
    await key('Enter');
    await motionDone();
    $('del').focus();
    await key('Enter');
    await motionDone();
  };

  for (const confirmFirst of [false, true]) {
    const order = confirmFirst ? '逆' : '同じ';
    it(`あとから開いた dialog が前に出て、下の dialog は幕の後ろになる (state の順は開く順と${order})`, async () => {
      mountTwo(confirmFirst);
      await openBoth();
      expect(isFront(dialogOf('c1'))).toBe(true);
      const e = dialogOf('e1').getBoundingClientRect();
      const corner = document.elementFromPoint(e.x + 6, e.y + 6)!; // confirm より大きい edit の、はみ出した角
      expect(corner.className).toContain('ric-dialog__overlay');
      expect(corner.nextElementSibling, 'confirm の幕').toBe(dialogOf('c1'));
    });

    it(`Tab は上の dialog の中を回り、Escape は 1 枚ずつ閉じて、開いた元へ戻る (state の順は開く順と${order})`, async () => {
      const app = mountTwo(confirmFirst);
      await openBoth();
      expect(at()).toBe('c1');
      expect(await tabs(4)).toEqual(['yes', 'C✕', 'c1', 'yes']);
      expect(await tabs(3, true)).toEqual(['c1', 'C✕', 'yes']);
      await key('Escape');
      expect([app.confirm.open, app.edit.open, at()]).toEqual([false, true, 'del']);
      expect($('page').inert, '下の dialog が開いている間、背景は操作できない').toBe(true);
      expect(await tabs(3)).toEqual(['E✕', 'e1', 'del']);
      await key('Escape');
      expect([app.edit.open, at(), $('page').inert]).toEqual([false, 'page', false]);
    });

    it(`2 枚を一度に閉じると、ページの開いた元へ戻る (state の順は開く順と${order})`, async () => {
      const app = mountTwo(confirmFirst);
      await openBoth();
      $('yes').focus();
      await key('Enter');
      await motionDone();
      expect([app.confirm.open, app.edit.open, at(), $('page').inert]).toEqual([false, false, 'page', false]);
    });

    it(`下の dialog が先に閉じても、背景は操作できないまま。上を閉じると、ページの開いた元へ戻る (state の順は開く順と${order})`, async () => {
      const app = mountTwo(confirmFirst);
      await openBoth();
      app.edit.open = false;
      await motionDone();
      expect([$('page').inert, at()]).toEqual([true, 'c1']);
      await key('Escape');
      expect([app.confirm.open, $('page').inert, at()]).toEqual([false, false, 'page']);
    });
  }

  it('閉じてすぐ開き直した dialog は、あとから開いた物として前に出る', async () => {
    setup();
    const app = mount('#app', { a: createDialog({ title: 'A' }, btn('a1')), b: createDialog({ title: 'B' }, btn('b1')) });
    await open(app, 'a');
    await open(app, 'b');
    app.a.open = false;
    app.renderNow();
    app.a.open = true;
    app.renderNow();
    await motionDone();
    expect(isFront(dialogOf('a1'))).toBe(true);
    await key('Escape');
    expect([app.a.open, app.b.open]).toEqual([false, true]);
    await key('Escape');
    expect(app.b.open).toBe(false);
  });
});

describe('実ブラウザ: menu・popover の中から dialog を開く', () => {
  it('menu の項目から dialog を開く: dialog が前に出て、閉じると menu を開いたボタンへ戻る', async () => {
    setup();
    const app = mount('#app', { dlg: createDialog({ title: 'D' }, btn('d1')), menu: createMenu((s: any) => btn('i1', () => { s.dlg.open = true; })) }, (s) => btn('m', (e) => s.menu.openAt(e.currentTarget)));
    $('m').focus();
    await key('Enter');
    await settled(() => openOne('[role="menu"]'));
    await key('ArrowDown');
    await key('Enter');
    await motionDone();
    expect([app.menu.open, app.dlg.open, at(), isFront(dialogOf('d1'))]).toEqual([false, true, 'd1', true]);
    await key('Escape');
    expect([app.dlg.open, at()]).toEqual([false, 'm']);
  });

  for (const dialogFirst of [false, true]) {
    const mountPop = (): AnyApp => {
      setup();
      const dlg = createDialog({ title: 'D' }, btn('d1'));
      const pop = createPopover((s: any) => btn('q1', () => { s.dlg.open = true; }));
      return mount('#app', dialogFirst ? { dlg, pop } : { pop, dlg }, (s) => btn('p', (e) => s.pop.openAt(e.currentTarget)));
    };
    const openDialog = async (): Promise<void> => {
      $('p').focus();
      await key('Enter');
      await settled(() => openOne('.ric-popover'));
      $('q1').focus();
      await key('Enter');
      await motionDone();
    };
    it(`popover の中から dialog を開く: Escape は dialog だけを閉じ、popover の中のボタンへ戻る (state は ${dialogFirst ? 'dialog' : 'popover'} が先)`, async () => {
      const app = mountPop();
      await openDialog();
      expect([at(), isFront(dialogOf('d1'))]).toEqual(['d1', true]);
      expect(await tabs(3)).toEqual(['D✕', 'd1', 'D✕']);
      await key('Escape');
      expect([app.dlg.open, app.pop.open, at()]).toEqual([false, true, 'q1']);
      await key('Escape');
      expect([app.pop.open, at()]).toEqual([false, 'p']);
    });

    it(`dialog を押して下の popover が閉じたときは、dialog を閉じると popover を開いたボタンへ戻る (state は ${dialogFirst ? 'dialog' : 'popover'} が先)`, async () => {
      const app = mountPop();
      await openDialog();
      await userEvent.click(dialogOf('d1').querySelector('.ric-dialog__close')!);
      await motionDone();
      expect([app.dlg.open, app.pop.open, at()]).toEqual([false, false, 'p']);
    });
  }
});

describe('実ブラウザ: 2 つのアプリの部品が重なる', () => {
  for (const [first, second] of [['a', 'b'], ['b', 'a']] as const) {
    it(`あとから開いた dialog が前に出て、キーを受ける (${first} → ${second})`, async () => {
      setup();
      const apps = {
        a: mount('#app', { dlg: createDialog({ title: 'A' }, { tag: 'input', id: 'a1' } as unknown as RicNode, btn('a2')) }),
        b: mount('#app2', { dlg: createDialog({ title: 'B' }, { tag: 'input', id: 'b1' } as unknown as RicNode, btn('b2')) }),
      };
      await open(apps[first], 'dlg');
      ($(`${first}1`) as HTMLInputElement).value = 'typed';
      await open(apps[second], 'dlg');
      expect(isFront(dialogOf(`${second}1`))).toBe(true);
      const S = second.toUpperCase();
      expect(await tabs(3)).toEqual([`${second}2`, `${S}✕`, `${second}1`]);
      await key('Escape');
      expect([apps[first].dlg.open, apps[second].dlg.open, at()]).toEqual([true, false, `${first}1`]);
      expect(($(`${first}1`) as HTMLInputElement).value).toBe('typed');
      await motionDone();
      expect(isFront(dialogOf(`${first}1`))).toBe(true);
      await key('Escape');
      expect(apps[first].dlg.open).toBe(false);
    });
  }

  it('A の dialog → B の dialog → A の menu と開いても、開いた順に前へ出て、1 枚ずつ閉じる', async () => {
    setup();
    const a = mount('#app', { menu: createMenu(btn('i1'), btn('i2')), dlg: createDialog({ title: 'A' }, btn('a1')) });
    const b = mount('#app2', { dlg: createDialog({ title: 'B' }, btn('b1')) });
    await open(a, 'dlg');
    await open(b, 'dlg');
    a.menu.openAt($('b1'));
    await motionDone();
    expect([isFront($('i1')), at()], 'フォーカスは B の dialog に残る').toEqual([true, 'b1']);
    await key('Escape');
    await motionDone();
    expect([a.menu.open, b.dlg.open, a.dlg.open, isFront(dialogOf('b1')), at()]).toEqual([false, true, true, true, 'b1']);
    await key('Escape');
    await motionDone();
    expect([b.dlg.open, a.dlg.open, isFront(dialogOf('a1')), at()]).toEqual([false, true, true, 'a1']);
  });

  it('前に出し直しても、開いている部品のフォーカス・スクロールの位置・動きは変わらない', async () => {
    setup();
    const a = mount('#app', { one: createDialog({ title: 'A' }, btn('a1'), box(3000)), menu: createMenu(btn('i1')) });
    const b = mount('#app2', { pop: createPopover(btn('q1')) });
    await open(a, 'one');
    const body = dialogOf('a1').querySelector('.ric-dialog__body')!; // スクロールするのは本文 (2.0.0-alpha.60)
    body.scrollTop = 40;
    const scrolled = body.scrollTop; // Firefox は画面の点に合わせた端数にする (39.8…)
    expect(scrolled).toBeGreaterThan(30);
    const seen: string[] = [];
    $('a1').addEventListener('blur', () => seen.push('blur'));
    b.pop.openAt({ x: 5, y: 5 });
    await motionDone();
    a.menu.openAt({ x: 5, y: 5 }); // A の入れ物を前に出し直す (中に、開いた dialog とフォーカスがある)
    a.renderNow();
    // 終わった動き ('finished') は、次の画面の更新まで残ることがあるので数えない (uiCollapseBox.test.ts と同じ)
    expect(dialogOf('a1').getAnimations().filter((m) => m.playState !== 'finished').length, '開く動きをやり直さない').toBe(0);
    await motionDone();
    expect([isFront($('i1')), at(), body.scrollTop, seen]).toEqual([true, 'a1', scrolled, []]);
  });
});

describe('実ブラウザ: 重なりの列に、古い物が残らない', () => {
  // document の keydown の付け外しを数える (tooltip は使わない)
  const countKeydown = (): (() => number) => {
    const live = new Set<unknown>();
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    vi.spyOn(document, 'addEventListener').mockImplementation(((t: string, f: never, o: never) => { if (t === 'keydown') live.add(f); add(t, f, o); }) as never);
    vi.spyOn(document, 'removeEventListener').mockImplementation(((t: string, f: never, o: never) => { if (t === 'keydown') live.delete(f); remove(t, f, o); }) as never);
    return () => live.size;
  };
  const mountAll = (log: string[] = []): AnyApp => {
    setup();
    const on = (name: string) => (next: boolean) => log.push(`${name}:${next}`);
    return mount('#app', {
      a: createDialog({ title: 'A', onOpenChange: on('a') }, btn('a1')),
      b: createDialog({ title: 'B', onOpenChange: on('b') }, btn('b1')),
      menu: createMenu({ onOpenChange: on('menu') }, btn('i1')),
    }, () => btn('page'));
  };

  it('開いている間、document の keydown は 1 本だけ。全部閉じると 0 本', async () => {
    const count = countKeydown();
    const app = mountAll();
    expect(count()).toBe(0);
    await open(app, 'a');
    await open(app, 'b');
    app.menu.openAt($('b1'));
    await motionDone();
    expect(count()).toBe(1);
    for (const left of [1, 1, 0]) {
      await key('Escape');
      expect(count()).toBe(left);
    }
  });

  it('開いたまま unmount すると、キーを押しても何も起きない。背景も操作できる', async () => {
    const count = countKeydown();
    const log: string[] = [];
    const app = mountAll(log);
    await open(app, 'a');
    await open(app, 'b');
    app.menu.openAt($('b1'));
    await motionDone();
    log.length = 0;
    app.unmount();
    expect(count()).toBe(0);
    await key('Escape');
    await userEvent.tab();
    expect(log).toEqual([]);
    // 次のアプリは、いつもどおり動く
    const next = mountAll();
    $('page').focus();
    await open(next, 'a');
    await key('Escape');
    expect([next.a.open, at(), $('page').inert]).toEqual([false, 'page', false]);
  });

  it('開いた直後 (開いた描画のすぐあと) の unmount でも残らない', async () => {
    const count = countKeydown();
    const app = mountAll();
    app.a.open = true;
    app.renderNow();
    app.unmount();
    await flush();
    expect(count()).toBe(0);
  });

  it('一番前の部品を state から外すと、次の部品がキーを受ける', async () => {
    const app = mountAll();
    await open(app, 'a');
    await open(app, 'b');
    delete app.b;
    await motionDone();
    $('a1').focus();
    expect(await tabs(2)).toEqual(['A✕', 'a1']);
    expect($('page').inert).toBe(true);
    await key('Escape');
    expect([app.a.open, $('page').inert]).toEqual([false, false]);
  });

  it('閉じる動きのあいだの Escape は、次の部品が受ける (閉じた物は受けない)', async () => {
    const slow = document.head.appendChild(document.createElement('style'));
    slow.textContent = '.ric-dialog:not(.ric-dialog--open), .ric-dialog__overlay:not(.ric-dialog__overlay--open) { transition-duration: 5s !important; }';
    try {
      const log: string[] = [];
      const app = mountAll(log);
      await open(app, 'a');
      await open(app, 'b');
      log.length = 0;
      await key('Escape');
      await key('Escape');
      await key('Escape');
      expect(log).toEqual(['b:false', 'a:false']);
    } finally {
      slow.remove();
    }
  });

  it('開閉を連打しても、列・背景・フォーカスが合っている', async () => {
    const count = countKeydown();
    const app = mountAll();
    $('page').focus();
    for (let i = 0; i < 10; i++) {
      app.a.open = true;
      if (i % 3 === 0) app.renderNow();
      if (i % 2 === 0) await flush(0);
      app.b.open = !app.b.open;
      if (i % 4 === 0) app.renderNow();
      app.a.open = false;
      if (i % 2 === 1) await flush(0);
    }
    app.a.open = false;
    app.b.open = false;
    await motionDone();
    expect([count(), $('page').inert, at()]).toEqual([0, false, 'page']);
    await open(app, 'a');
    await open(app, 'b');
    expect(count()).toBe(1);
    await key('Escape');
    expect([app.a.open, app.b.open]).toEqual([true, false]);
    await key('Escape');
    expect([app.a.open, count(), $('page').inert, at()]).toEqual([false, 0, false, 'page']);
  });
});

describe('実ブラウザ: 一度に閉じた部品のフォーカスは、最後に閉じた物が戻す', () => {
  // 開いた dialog の中へフォーカスが移るのは、描画のすぐあとの microtask。その前に次を開くと、どちらの戻り先もページの
  // ボタンになる。同じ描画で閉じるとき、先に閉じる物は、背景がまだ inert なので戻せない (state の順で先に閉じる)
  const dialogs = (...names: string[]): Record<string, unknown> => Object.fromEntries(names.map((n) => [n, createDialog({ title: n }, btn(`${n}1`))]));
  const openInTurn = async (app: AnyApp, ...groups: string[][]): Promise<void> => {
    $('page').focus();
    for (const names of groups) {
      for (const n of names) app[n].open = true;
      app.renderNow();
    }
    await Promise.resolve(); // 開く処理 (enter の microtask) が済むまで
  };
  const closeAll = (app: AnyApp, ...names: string[]): void => {
    for (const n of names) app[n].open = false;
    app.renderNow();
  };

  for (const [order, groups, last] of [
    ['ab', [['b'], ['a']], 'a1'],
    ['ba', [['b'], ['a']], 'a1'],
    ['abc', [['a', 'c'], ['b']], 'b1'],
    ['abc', [['c'], ['b'], ['a']], 'a1'],
  ] as [string, string[][], string][]) {
    it(`dialog: ${groups.map((g) => g.join('と')).join(' → ')} と続けて開き、一度に閉じると、ページへ戻る (state は ${order})`, async () => {
      setup();
      const app = mount('#app', dialogs(...order), () => btn('page'));
      await openInTurn(app, ...groups);
      expect(at()).toBe(last);
      closeAll(app, ...order);
      expect([at(), $('page').inert]).toEqual(['page', false]);
    });
  }

  // 右クリックした所 (フォーカスを受けない要素) から開いた menu には、戻り先が無い
  for (const [name, create] of [['menu', createMenu], ['popover', createPopover]] as const) {
    for (const dialogFirst of [false, true]) {
      it(`dialog の中の文字の所に開いた ${name} の項目で dialog も閉じると、ページへ戻る (state は ${dialogFirst ? 'dialog' : name} が先)`, async () => {
        setup();
        const dlg = createDialog({ title: 'D' }, [btn('d1'), { tag: 'span', id: 'text', children: ['text'] } as unknown as RicNode]);
        const pop = create((s: any) => btn('i1', () => { s.dlg.open = false; s.pop.open = false; }));
        const app = mount('#app', dialogFirst ? { dlg, pop } : { pop, dlg }, () => btn('page'));
        await openInTurn(app, ['dlg']);
        app.pop.openAt({ x: 40, y: 40, target: $('text') });
        await settled(() => openOne(name === 'menu' ? '[role="menu"]' : '.ric-popover'));
        $('i1').focus();
        expect(at()).toBe('i1');
        $('i1').click();
        app.renderNow();
        expect([app.dlg.open, app.pop.open, at()]).toEqual([false, false, 'page']);
      });
    }
  }

  it('アプリが dialog の外へ移したフォーカスは動かさない。戻さないと決めた dialog (returnFocus: false) の中からも動かさない', async () => {
    setup();
    $('app2').innerHTML = '<button id="other">other</button>';
    const app = mount('#app', dialogs('a', 'b'), () => btn('page'));
    await openInTurn(app, ['b'], ['a']);
    $('other').focus();
    closeAll(app, 'a', 'b');
    expect(at()).toBe('other');
    app.a.returnFocus = false;
    await openInTurn(app, ['b'], ['a']);
    expect(at()).toBe('a1');
    closeAll(app, 'a', 'b');
    expect(at()).toBe('body');
  });

  it('戻せないまま閉じた dialog を開き直したあと、下の dialog を閉じても、フォーカスを奪わない', async () => {
    setup();
    const app = mount('#app', dialogs('a', 'b'), () => btn('page'));
    await openInTurn(app, ['b']);
    app.a.returnFocus = $('page'); // b が開いている間は inert なので、戻せない
    app.a.open = true;
    app.renderNow();
    await Promise.resolve();
    closeAll(app, 'a');
    expect(at()).toBe('body');
    app.a.open = true;
    app.renderNow();
    await Promise.resolve();
    expect(at()).toBe('a1');
    closeAll(app, 'b');
    expect(at()).toBe('a1');
  });
});

describe('実ブラウザ: select を中に持つ dialog', () => {
  it('Tab は select も回り、矢印は select が受け、Escape は dialog を閉じる', async () => {
    setup();
    const app = mount('#app', { v: 'x', dlg: createDialog({ title: 'D' }, (s: any) => [uiSelect({ id: 'sel', options: ['x', 'y', 'z'], value: s.v, onchange: (e: Event) => { s.v = (e.target as HTMLSelectElement).value; } } as never), btn('d1')]) }, () => btn('page'));
    $('page').focus();
    await open(app, 'dlg');
    expect(at()).toBe('sel');
    expect(await tabs(3)).toEqual(['d1', 'D✕', 'sel']);
    await userEvent.selectOptions($('sel'), 'y');
    await flush();
    expect([app.v, app.dlg.open]).toEqual(['y', true]);
    await key('Escape');
    expect([app.dlg.open, at()]).toEqual([false, 'page']);
  });
});

describe('実ブラウザ: 端の場合', () => {
  for (const checked of [true, false]) {
    it(`dialog の最後がラジオの組でも、Tab は dialog の外へ出ない (${checked ? '選んである' : 'どれも選んでいない'})`, async () => {
      setup();
      const radio = (id: string, on: boolean): RicNode => ({ tag: 'input', type: 'radio', name: 'g', id, checked: on }) as unknown as RicNode;
      const app = mount('#app', { dlg: createDialog({ title: 'D' }, () => [btn('d1'), radio('r1', checked), radio('r2', false)]) }, () => btn('page'));
      await open(app, 'dlg');
      $('r1').focus();
      expect(await tabs(1)).toEqual(['D✕']);
      expect((await tabs(1, true))[0]).toMatch(checked ? /^r1$/ : /^r[12]$/);
    });
  }

  it('変換中の Escape は変換の取り消しなので、dialog は閉じない', async () => {
    setup();
    const app = mount('#app', { dlg: createDialog({ title: 'D' }, () => btn('d1')) }, () => null);
    await open(app, 'dlg');
    const esc = (isComposing: boolean): boolean => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing, bubbles: true }));
    esc(true);
    expect(app.dlg.open).toBe(true);
    esc(false);
    expect(app.dlg.open).toBe(false);
  });

  it('dialog の最後が tabindex="-1" のボタンでも、Tab は dialog の外へ出ない', async () => {
    setup();
    const app = mount('#app', { dlg: createDialog({ title: 'D' }, btn('d1'), { tag: 'button', id: 'skip', tabIndex: -1, children: ['skip'] } as unknown as RicNode) }, () => btn('page'));
    await open(app, 'dlg');
    expect(await tabs(3)).toEqual(['D✕', 'd1', 'D✕']);
    expect(await tabs(2, true)).toEqual(['d1', 'D✕']);
  });

  it('dialog の中に置いた別のアプリの dialog・menu も、開いた順に前へ出る', async () => {
    setup();
    const outer = mount('#app', { dlg: createDialog({ title: 'O' }, btn('o1'), { tag: 'div', id: 'inner', island: true } as unknown as RicNode, box()), menu: createMenu(btn('i1')) });
    await open(outer, 'dlg');
    const inner = mount('#inner', { dlg: createDialog({ title: 'I' }, btn('n1')) }, () => btn('in'));
    $('in').focus();
    await open(inner, 'dlg');
    expect([isFront(dialogOf('n1')), at()]).toEqual([true, 'n1']);
    outer.menu.openAt($('n1'));
    await motionDone();
    expect(isFront($('i1'))).toBe(true);
    await key('Escape');
    await motionDone();
    expect([outer.menu.open, inner.dlg.open, isFront(dialogOf('n1'))]).toEqual([false, true, true]);
    await key('Escape');
    expect([inner.dlg.open, outer.dlg.open, at()]).toEqual([false, true, 'in']);
  });

  it('2 つのアプリが同じ portalTo に描くときも、開いた順に前へ出る', async () => {
    setup();
    const host = document.body.appendChild(document.createElement('div'));
    const make = (sel: string, title: string, id: string): AnyApp => {
      const app = createApp(sel, { dlg: createDialog({ title }, btn(id)) }, () => null, { portalTo: host }) as unknown as AnyApp;
      mounted.push(app);
      return app;
    };
    const a = make('#app', 'A', 'a1');
    const b = make('#app2', 'B', 'b1');
    await open(b, 'dlg');
    await open(a, 'dlg');
    expect(isFront(dialogOf('a1'))).toBe(true);
    await key('Escape');
    expect([a.dlg.open, b.dlg.open]).toEqual([false, true]);
  });

  it('重なっていないときは、ほかのアプリの toast の前に出し直さない', async () => {
    setup();
    const a = mount('#app', { dlg: createDialog({ title: 'A', width: '90vw' }, btn('a1'), box(3000)) });
    const b = mount('#app2', { toast: createToast() });
    b.toast.show('saved', { duration: 0 });
    await motionDone();
    await open(a, 'dlg');
    expect(isFront(document.querySelector('.ric-toast__item')!)).toBe(true);
  });

  it('ポインタを載せて出た tooltip のボタンを押して dialog を開くと、tooltip は幕の前に残らない', async () => {
    setup();
    document.getElementById('app')!.style.padding = '60px';
    const app = mount('#app', { tip: createUiTooltip(), dlg: createDialog({ title: 'D' }, btn('d1')) }, (s) => s.tip({ content: 'hint' }, btn('t', () => { s.dlg.open = true; })));
    $('t').parentElement!.dispatchEvent(new MouseEvent('mouseenter')); // 本物のマウスで載せない理由は、上の tooltip のテストと同じ
    await settled(() => document.querySelector<HTMLElement>('.ric-tooltip__popup--open'));
    await userEvent.click($('t'));
    await motionDone();
    expect(app.dlg.open).toBe(true);
    // クリックでフォーカスが移らないブラウザ (WebKit) では、ポインタを動かすまで出たまま。そのときも dialog と幕の後ろ
    const tip = document.querySelector<HTMLElement>('.ric-tooltip__popup--open');
    if (tip) {
      tip.style.pointerEvents = 'auto';
      expect(isFront(tip)).toBe(false);
    }
  });
});
