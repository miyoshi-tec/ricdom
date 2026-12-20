// 実ブラウザ: 開閉の動きを、どこで中断しても、最後に state と DOM が一致する (アニメーションの版、設計書 §85)。
//
// 部品は、閉じた要素を文書に残し、隠すのはブラウザに任せる (CSS の transition と `display` の allow-discrete)。
// ricdom は動きの終わりを待たない (保険のタイマーも、animationend / transitionend も使わない)。
// 例外は toast の 1 件で、閉じた物を文書から外すために、その要素自身の動きが終わるのを待つ (getAnimations)。
//
// 確かめる中断: 開閉の連打 / 動きの途中でテーマの時間を変える / 無限の動き / 長い動き (2 秒) /
// 動きの途中で unmount / 時間 0。どれも「動きが全部終わったあと」に、表示・inert・フォーカス・背景が
// その時点の state と一致することを見る。長い動きでは「途中で切れない」(0.7 秒の保険で消えない) ことも見る。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { uiButton } from '../../src/ui/button.js';
import { uiInput } from '../../src/ui/input.js';
import { uiIcon } from '../../src/ui/icon.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, setupApp, until } from '../_helpers/dom.js';
import { DISPLAY_TRANSITIONS } from '../_helpers/displayTransition.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';

injectStyles(document);

// 有限の長さで、いま動いている物 (無限の動き・止めた動きは数えない)
const running = (): Animation[] =>
  document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
// 動きが全部終わるまで待ち、そのあと描画を 1 回待つ。遅い CI の WebKit では、動きが終わり (playState が running で
// なくなる) になった時点で、閉じた要素の display がまだ none に変わっていないことがあった (直後には隠れている。
// 2026-12 の CI で dialog・menu・tooltip の 3 件、毎回別のテスト)。確かめる中身は変えず、待ちを 1 描画延ばすだけ
const allSettled = async (timeout = 6000): Promise<void> => {
  await until(() => running().length === 0, '有限の動きが全部終わる', timeout);
  await flush();
};
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const shown = (el: Element | null): boolean => !!el && getComputedStyle(el).display !== 'none';
const isInert = (el: Element | null): boolean => !!el?.closest('[inert]');
const SPIN = { p: 'M12 2v4' };

let errors: ReturnType<typeof vi.spyOn>;
const startErrors = (): void => {
  errors = vi.spyOn(console, 'error');
};
afterEach(() => {
  errors?.mockRestore();
});
const noErrors = (): void => {
  expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
};

// ── dialog ──────────────────────────────────────────────────────────────

const mountDialog = (duration: string, body: () => unknown = () => uiInput({ 'aria-label': 'name' })) => {
  const root = setupApp();
  root.style.setProperty('--ric-duration', duration);
  const app = createApp('#app', { dlg: createDialog({ title: 't' }, body as never) }, (s) =>
    uiButton({ id: 'open', onclick: () => { s.dlg.open = true; } }, '開く'),
  );
  const dlg = (): HTMLElement | null => document.querySelector('[role="dialog"]');
  const opener = (): HTMLElement => root.querySelector('#open') as HTMLElement;
  const expectOpen = (): void => {
    expect(shown(dlg())).toBe(true);
    expect(isInert(dlg())).toBe(false);
    expect(dlg()!.contains(document.activeElement)).toBe(true);
    expect(isInert(opener())).toBe(true);
  };
  const expectClosed = (): void => {
    expect(shown(dlg())).toBe(false);
    expect(isInert(opener())).toBe(false);
    expect(document.activeElement).toBe(opener());
  };
  return { root, app, dlg, opener, expectOpen, expectClosed };
};

describe('dialog: どこで中断しても、最後に state と DOM が一致する', () => {
  it('開閉の連打 (描画をはさむ・はさまない) のあと、開いた状態と閉じた状態がそろう', async () => {
    startErrors();
    const t = mountDialog('150ms');
    await flush();
    t.opener().focus();
    for (let i = 0; i < 21; i += 1) {
      t.app.dlg.open = i % 2 === 0; // 最後は true
      if (i % 3 === 0) await flush(0);
    }
    await flush();
    await allSettled();
    expect(t.app.dlg.open).toBe(true);
    t.expectOpen();
    for (let i = 0; i < 21; i += 1) {
      t.app.dlg.open = i % 2 === 1; // 最後は false
      if (i % 4 === 0) await flush(0);
    }
    await flush();
    await allSettled();
    expect(t.app.dlg.open).toBe(false);
    t.expectClosed();
    noErrors();
  });

  it('開いたら、開く動きを待たずに本文へフォーカスが入る (2 秒の動きでも)', async () => {
    const t = mountDialog('2s');
    await flush();
    t.opener().focus();
    t.app.dlg.open = true;
    await flush(0);
    expect(t.dlg()!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.tagName).toBe('INPUT');
  });

  // 閉じる途中に見えていることを見るので、`display` を transition するブラウザだけ (Firefox は 141 でも無い。
  // Mozilla bug 1834877。公開されている資料による)。無いブラウザでの閉じ方は closingWithoutDisplayTransition.test.ts
  it.runIf(DISPLAY_TRANSITIONS)('長い動き (2 秒) は途中で切れない。閉じる途中は操作できず、終わると隠れる', async () => {
    const t = mountDialog('2s');
    await flush();
    t.opener().focus();
    t.app.dlg.open = true;
    await flush();
    await allSettled();
    t.app.dlg.open = false;
    await flush(0);
    // 閉じる途中: まだ見えている。操作はできない。フォーカスと背景は、もう閉じた状態
    await sleep(1000);
    expect(shown(t.dlg())).toBe(true);
    expect(isInert(t.dlg())).toBe(true);
    expect(isInert(t.opener())).toBe(false);
    expect(document.activeElement).toBe(t.opener());
    await allSettled();
    t.expectClosed();
  });

  it('動きの途中でテーマの時間を変えても、終わったあとは閉じた状態になる', async () => {
    const t = mountDialog('1s');
    await flush();
    t.opener().focus();
    t.app.dlg.open = true;
    await sleep(100);
    t.root.style.setProperty('--ric-duration', '50ms');
    await flush();
    await allSettled();
    t.expectOpen();
    t.root.style.setProperty('--ric-duration', '1s');
    t.app.dlg.open = false;
    await sleep(100);
    t.root.style.setProperty('--ric-duration', '0s');
    await flush();
    await allSettled();
    t.expectClosed();
  });

  it('中に無限の動き (回るアイコン) があっても、閉じ終わる', async () => {
    const t = mountDialog('100ms', () => [uiInput({ 'aria-label': 'name' }), uiIcon(SPIN, { spin: true })]);
    await flush();
    t.opener().focus();
    t.app.dlg.open = true;
    await flush();
    await allSettled();
    t.app.dlg.open = false;
    await flush();
    await allSettled();
    t.expectClosed();
  });

  it('時間 0 なら、次の描画でそろう', async () => {
    const t = mountDialog('0s');
    await flush();
    t.opener().focus();
    t.app.dlg.open = true;
    await flush(0);
    t.expectOpen();
    t.app.dlg.open = false;
    await flush(0);
    t.expectClosed();
  });

  it('閉じる途中で unmount しても、背景の inert とリスナーが残らない', async () => {
    startErrors();
    const t = mountDialog('1s');
    await flush();
    t.app.dlg.open = true;
    await flush();
    t.app.dlg.open = false;
    await sleep(100);
    t.app.unmount();
    await sleep(1200);
    expect(document.querySelector('[inert]')).toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    noErrors();
  });

  it('閉じた dialog は文書に残り、操作できない (開き直すと同じ要素)', async () => {
    const t = mountDialog('0s');
    await flush();
    t.app.dlg.open = true;
    await flush(0);
    const input = t.dlg()!.querySelector('input') as HTMLInputElement;
    await userEvent.click(input);
    t.app.dlg.open = false;
    await flush(0);
    expect(t.dlg()).not.toBeNull();
    expect(isInert(t.dlg())).toBe(true);
    t.app.dlg.open = true;
    await flush(0);
    expect(t.dlg()!.querySelector('input')).toBe(input);
  });
});

// ── menu・popover ───────────────────────────────────────────────────────

const mountFloating = (kind: 'menu' | 'popover', duration: string) => {
  const root = setupApp();
  root.style.setProperty('--ric-duration', duration);
  const part = kind === 'menu'
    ? createMenu(uiButton({ id: 'item1' }, 'A'), uiButton({ id: 'item2' }, 'B'))
    : createPopover(uiButton({ id: 'item1' }, 'A'));
  const app = createApp('#app', { m: part }, (s) =>
    uiButton({ id: 'anchor', onclick: (ev: MouseEvent) => s.m.openAt(ev.currentTarget as Element) }, '…'),
  );
  const body = (): HTMLElement | null => document.querySelector(kind === 'menu' ? '[data-ricdom-role="popup"]' : '[data-ricdom-role="dropdown"]');
  const anchor = (): HTMLElement => root.querySelector('#anchor') as HTMLElement;
  return { root, app, body, anchor };
};

describe.each(['menu', 'popover'] as const)('%s: どこで中断しても、最後に state と DOM が一致する', (kind) => {
  it('開閉の連打のあと、最後の状態にそろう。閉じたあとはキーを拾わない', async () => {
    startErrors();
    const t = mountFloating(kind, '150ms');
    await flush();
    for (let i = 0; i < 15; i += 1) {
      t.app.m.openAt(t.anchor()); // 同じ要素でもう一度 = 閉じる
      if (i % 3 === 0) await flush(0);
    }
    await flush();
    await allSettled();
    expect(t.app.m.open).toBe(true); // 15 回目は開く
    expect(shown(t.body())).toBe(true);
    expect(isInert(t.body())).toBe(false);
    t.app.m.open = false;
    await flush();
    await allSettled();
    expect(shown(t.body())).toBe(false);
    // 閉じたあと、↓ を押しても項目へフォーカスが移らない
    t.anchor().focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(t.anchor());
    noErrors();
  });

  // 閉じる途中に見えていることを見るので、`display` を transition するブラウザだけ (Firefox は 141 でも無い。
  // Mozilla bug 1834877。公開されている資料による)。無いブラウザでの閉じ方は closingWithoutDisplayTransition.test.ts
  it.runIf(DISPLAY_TRANSITIONS)('長い動き (2 秒) は途中で切れない。閉じる途中は操作できない', async () => {
    const t = mountFloating(kind, '2s');
    await flush();
    t.app.m.openAt(t.anchor());
    await flush();
    await allSettled();
    t.app.m.open = false;
    await flush(0);
    await sleep(1000);
    expect(shown(t.body())).toBe(true);
    expect(isInert(t.body())).toBe(true);
    await allSettled();
    expect(shown(t.body())).toBe(false);
  });

  it('時間 0 なら、次の描画でそろう。閉じる途中で unmount してもエラーが出ない', async () => {
    startErrors();
    const t = mountFloating(kind, '0s');
    await flush();
    t.app.m.openAt(t.anchor());
    await flush();
    expect(shown(t.body())).toBe(true);
    t.app.m.open = false;
    await flush(0);
    expect(shown(t.body())).toBe(false);
    t.root.style.setProperty('--ric-duration', '1s');
    t.app.m.openAt(t.anchor());
    await flush();
    t.app.m.open = false;
    await sleep(50);
    t.app.unmount();
    await sleep(1100);
    expect(t.body()).toBeNull();
    noErrors();
  });
});

// ── toast ───────────────────────────────────────────────────────────────

const mountToast = (duration: string) => {
  const root = setupApp();
  root.style.setProperty('--ric-duration', duration);
  const app = createApp('#app', { toast: createToast() }, () => 'page');
  const items = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-ricdom-role="toast-item"]'));
  const closeAll = (): void => items().forEach((el) => (el.querySelector('button') as HTMLButtonElement).click());
  return { root, app, items, closeAll };
};

describe('toast: 閉じた物は、自分の動きが終わってから文書から外れる (時刻は持たない)', () => {
  it('続けて出して続けて閉じても、最後に 0 件になる', async () => {
    const t = mountToast('150ms');
    await flush();
    for (let i = 0; i < 5; i += 1) t.app.toast.show(`m${i}`, { duration: 0 });
    await flush(0);
    t.closeAll();
    t.app.toast.show('last', { duration: 0 });
    await flush();
    expect(t.items().map((el) => el.textContent?.replace('✕', ''))).toContain('last');
    t.closeAll();
    await flush();
    await allSettled();
    await until(() => t.items().length === 0, '閉じた toast が外れる');
  });

  it('長い動き (2 秒) は途中で切れない。終わると外れる', async () => {
    const t = mountToast('2s');
    await flush();
    t.app.toast.show('long', { duration: 0 });
    await flush();
    await allSettled();
    t.closeAll();
    await flush(0);
    await sleep(1000);
    expect(t.items().length).toBe(1);
    await allSettled();
    await until(() => t.items().length === 0, '閉じた toast が外れる');
  });

  it('時間 0 と、アプリが付けた無限の動きがあっても外れる', async () => {
    const style = document.createElement('style');
    style.textContent = '@keyframes app-pulse { 50% { outline: 2px solid red; } } .ric-toast__msg { animation: app-pulse 1s infinite; }';
    document.head.appendChild(style);
    try {
      const t = mountToast('0s');
      await flush();
      t.app.toast.show('a', { duration: 0 });
      await flush();
      t.closeAll();
      await until(() => t.items().length === 0, '閉じた toast が外れる');
      t.root.style.setProperty('--ric-duration', '100ms');
      t.app.toast.show('b', { duration: 0 });
      await flush();
      t.closeAll();
      await until(() => t.items().length === 0, '閉じた toast が外れる');
    } finally {
      style.remove();
    }
  });

  it('閉じる途中で unmount してもエラーが出ない', async () => {
    startErrors();
    const t = mountToast('1s');
    await flush();
    t.app.toast.show('a', { duration: 0 });
    await flush();
    t.closeAll();
    await sleep(50);
    t.app.unmount();
    await sleep(1100);
    expect(t.items().length).toBe(0);
    noErrors();
  });
});

// ── tooltip ─────────────────────────────────────────────────────────────

// tooltip はフォーカスで出る (document の focusin・focusout)。Firefox では文書にフォーカスが無いとこれらが起きないので、
// 文書にフォーカスがある状態で走らせる (tests/_helpers/windowFocus.ts)。途中でフォーカスを失って落ちたときだけ、
// 描いたアプリを外してやり直す。
const tooltipApps: { unmount: () => void }[] = [];
const focused = (run: () => Promise<void>): Promise<void> =>
  withWindowFocus(run, () => {
    for (const app of tooltipApps.splice(0)) app.unmount();
  });

describe('tooltip: 出し入れの連打のあと、最後の状態にそろう', () => {
  it('フォーカスの出し入れを連打しても、最後に隠れる。隠れた要素は文書に残り、説明の参照先になる', () =>
    focused(async () => {
      const root = setupApp();
      root.style.setProperty('--ric-duration', '150ms');
      tooltipApps.push(createApp('#app', { tip: createUiTooltip() }, (s) => [s.tip({ content: 'hint' }, uiButton({ id: 'b' }, '?')), uiButton({ id: 'other' }, 'x')]));
      await flush();
      const b = root.querySelector('#b') as HTMLElement;
      const other = root.querySelector('#other') as HTMLElement;
      for (let i = 0; i < 9; i += 1) {
        (i % 2 === 0 ? b : other).focus();
        if (i % 2 === 0) await flush(0);
      }
      await flush();
      await allSettled();
      const popup = document.querySelector('[role="tooltip"]');
      expect(shown(popup)).toBe(true); // 最後は b にフォーカス
      other.focus();
      await flush();
      await allSettled();
      expect(shown(popup)).toBe(false);
      expect(document.getElementById(b.getAttribute('aria-describedby')!)).toBe(popup);
    }),
  );
});

// ── collapseBox ─────────────────────────────────────────────────────────

const mountBox = (duration: string) => {
  const root = setupApp();
  root.style.setProperty('--ric-duration', duration);
  const app = createApp('#app', { box: createUiCollapseBox(div3()) }, (s) => s.box());
  const box = (): HTMLElement | null => document.querySelector('[data-ricdom-role="collapse-box"]');
  return { root, app, box };
};
function div3() {
  return [uiInput({ 'aria-label': 'a' }), uiInput({ 'aria-label': 'b' }), uiInput({ 'aria-label': 'c' })];
}
const boxHeight = (el: HTMLElement | null): number => el?.getBoundingClientRect().height ?? 0;

describe('collapseBox: どこで中断しても、最後に state と DOM が一致する', () => {
  it('開閉の連打のあと、開けば中身の高さ、閉じれば高さ 0 で操作できない', async () => {
    const t = mountBox('150ms');
    await flush();
    for (let i = 0; i < 21; i += 1) {
      t.app.box.open = i % 2 === 0;
      if (i % 3 === 0) await flush(0);
    }
    await flush();
    await allSettled();
    expect(boxHeight(t.box())).toBeGreaterThan(30);
    expect(isInert(t.box())).toBe(false);
    t.app.box.open = false;
    await flush();
    await allSettled();
    expect(boxHeight(t.box())).toBe(0);
    expect(isInert(t.box())).toBe(true);
    // 閉じても中身は文書に残る
    expect(t.box()!.querySelectorAll('input').length).toBe(3);
  });

  it('長い動き (2 秒) は途中で切れない。時間 0 はすぐそろう', async () => {
    const t = mountBox('2s');
    await flush();
    t.app.box.open = true;
    await flush(0);
    await sleep(1000);
    const mid = boxHeight(t.box());
    expect(mid).toBeGreaterThan(0);
    await allSettled();
    const full = boxHeight(t.box());
    expect(full).toBeGreaterThan(mid);
    t.root.style.setProperty('--ric-duration', '0s');
    t.app.box.open = false;
    await flush(0);
    expect(boxHeight(t.box())).toBe(0);
  });

  it('動きの途中でテーマの時間を変えても、終わったあとは最後の状態', async () => {
    const t = mountBox('1s');
    await flush();
    t.app.box.open = true;
    await sleep(100);
    t.root.style.setProperty('--ric-duration', '50ms');
    t.app.box.open = false;
    await flush();
    await allSettled();
    expect(boxHeight(t.box())).toBe(0);
  });
});

// ── accordion ───────────────────────────────────────────────────────────

describe('accordion: 連打と時間 0', () => {
  it('ヘッダの連打のあと、最後の状態にそろう', async () => {
    const root = setupApp();
    root.style.setProperty('--ric-duration', '150ms');
    const app = createApp('#app', { acc: createUiAccordion({ items: [{ key: 'a', label: 'A', children: uiInput({ 'aria-label': 'x' }) }] }) }, (s) => s.acc());
    await flush();
    const header = root.querySelector('button') as HTMLButtonElement;
    for (let i = 0; i < 7; i += 1) header.click(); // 最後は開く
    await flush();
    await allSettled();
    expect(app.acc.value).toEqual(['a']);
    const body = root.querySelector('[role="region"]') as HTMLElement;
    expect(body.getBoundingClientRect().height).toBeGreaterThan(10);
    expect(isInert(body)).toBe(false);
    root.style.setProperty('--ric-duration', '0s');
    header.click();
    await flush(0);
    expect(body.getBoundingClientRect().height).toBe(0);
    expect(isInert(body)).toBe(true);
  });
});

// ── splitter ────────────────────────────────────────────────────────────

describe('splitter: 連打と時間 0 と長い動き', () => {
  const mountSplitter = (duration: string) => {
    const root = setupApp();
    root.style.cssText = `--ric-duration: ${duration}; height: 300px; width: 600px;`;
    const app = createApp('#app', { sp: createUiSplitter({ side: [uiInput({ 'aria-label': 'side' })] }, 'main') }, (s) => s.sp());
    const side = (): HTMLElement => document.querySelector('[data-ricdom-role="splitter-side"]') as HTMLElement;
    return { root, app, side };
  };

  it('たたみ・開きの連打のあと、最後の状態にそろう。たたんだ側は操作できない', async () => {
    const t = mountSplitter('150ms');
    await flush();
    for (let i = 0; i < 21; i += 1) {
      t.app.sp.open = i % 2 === 1; // 最後は false (たたむ)
      if (i % 3 === 0) await flush(0);
    }
    await flush();
    await allSettled();
    expect(t.side().getBoundingClientRect().width).toBe(0);
    expect(isInert(t.side())).toBe(true);
    t.app.sp.open = true;
    await flush();
    await allSettled();
    expect(t.side().getBoundingClientRect().width).toBe(240);
    expect(isInert(t.side())).toBe(false);
    expect(getComputedStyle(t.side()).overflow).toBe('auto');
  });

  it('長い動き (2 秒) は途中で切れない', async () => {
    const t = mountSplitter('2s');
    await flush();
    t.app.sp.open = false;
    await flush(0);
    await sleep(1000);
    const w = t.side().getBoundingClientRect().width;
    expect(w).toBeGreaterThan(0);
    expect(w).toBeLessThan(240);
    await allSettled();
    expect(t.side().getBoundingClientRect().width).toBe(0);
  });
});
