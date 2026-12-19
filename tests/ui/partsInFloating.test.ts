// 浮かぶ部品 (dialog・menu・popover) の中身に、その場で描く部品 (collapseBox・tabs・accordion) を入れても描かれる
// (2.0.0-alpha.53)。浮かぶ部品の中身は、アプリの render のあとに描く (renderPortal、2.0.0-alpha.48、設計書 §77)。
// alpha.48〜52 は、その段階を「render の中」と数えていなかったので、中身の中で呼んだ部品が「render の外で変える」
// 呼び方として扱われ、何も描かれなかった (開発用のビルドは、廃止予定の呼び方だと知らせた)。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';

const { span } = tags;
afterEach(() => vi.restoreAllMocks());

const inner = () => ({
  box: createUiCollapseBox({ open: true }, span('in-box')),
  tabs: createUiTabs({ items: [{ key: 'a', label: 'TabA', children: span('in-tab') }] }),
  acc: createUiAccordion({ value: ['a'], items: [{ key: 'a', label: 'AccA', children: span('in-acc') }] }),
});
const content = (s: any) => [s.box(), s.tabs(), s.acc()];

describe('浮かぶ部品の中身に入れた部品も描かれる', () => {
  it('dialog', async () => {
    const warn = captureConsole('warn');
    setupApp();
    const app: any = createApp('#app', { ...inner(), dlg: createDialog({ title: 't' }, content as never) } as any, () => span('main'));
    app.dlg.open = true;
    await flush();
    const body = document.querySelector('.ric-dialog__body')!;
    expect(body.textContent).toContain('in-box');
    expect(body.textContent).toContain('TabA');
    expect(body.textContent).toContain('in-tab');
    expect(body.textContent).toContain('in-acc');
    expect(warn.messages()).toEqual([]);
  });

  it('menu と popover', async () => {
    const warn = captureConsole('warn');
    setupApp();
    const app: any = createApp('#app', {
      ...inner(),
      menu: createMenu((s: any) => [span({ role: 'none' }, s.box())]),
      pop: createPopover((s: any) => [s.tabs()]),
    } as any, () => span('main'));
    app.menu.openAt({ x: 10, y: 10 });
    await flush();
    expect(document.querySelector('.ric-popup__body')!.textContent).toContain('in-box');
    app.menu.open = false;
    app.pop.openAt({ x: 10, y: 10 });
    await flush();
    expect(document.querySelector('.ric-dropdown__body')!.textContent).toContain('in-tab');
    expect(warn.messages()).toEqual([]);
  });
});

describe('tooltip を、dialog の中と外の両方で使う', () => {
  // 部品を置く順 (tooltip が dialog より先か後か) で、浮かぶ部品の中身を描く順が変わる。どちらでも、場所ごとの content が出る
  for (const order of ['tooltip が先', 'dialog が先'] as const) {
    it(`ホバーした場所の content が出る (${order})`, async () => {
      setupApp();
      const tip = createUiTooltip();
      const dlg = createDialog({ title: 't' }, ((s: any) => s.tip({ content: 'in-dialog' }, tags.button({ id: 'b' }, 'B'))) as never);
      const state: any = order === 'tooltip が先' ? { tip, dlg } : { dlg, tip };
      const app: any = createApp('#app', state, (s: any) => s.tip({ content: 'in-main' }, tags.button({ id: 'a' }, 'A')));
      app.dlg.open = true;
      await flush();
      const wrap = (id: string): Element => document.getElementById(id)!.closest('[data-ricdom-role="tooltip-trigger"]')!;
      const shown = (): string | null | undefined => document.querySelector('.ric-tooltip__popup--open')?.textContent;
      wrap('b').dispatchEvent(new Event('mouseenter'));
      await flush();
      expect(shown()).toBe('in-dialog');
      wrap('b').dispatchEvent(new Event('mouseleave'));
      await flush();
      app.dlg.open = false;
      await flush();
      wrap('a').dispatchEvent(new Event('mouseenter'));
      await flush();
      expect(shown()).toBe('in-main');
      // 描き直しても、同じ場所の content のまま
      app.renderNow();
      await flush();
      expect(shown()).toBe('in-main');
    });
  }
});
