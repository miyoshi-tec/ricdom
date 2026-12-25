// 実ブラウザ: dialog の中のキーボード操作 (2.0.0-alpha.60)。
//   - 選択肢の一覧を閉じる Escape では、dialog は閉じない
//   - 開いたときのフォーカスと Tab の輪は、ブラウザの Tab が止まる物と同じ (操作できない欄は飛ばし、summary・iframe・
//     contenteditable では止まる)

import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import type { RicNode } from '../../src/types.js';
import { uiButton } from '../../src/ui/button.js';
import { createDialog, type DialogProps } from '../../src/ui/dialog.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { createPopover } from '../../src/ui/popover.js';
import { uiSelect } from '../../src/ui/select.js';
import { dialogOpened, flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);
const { button, details, div, fieldset, iframe, input, summary } = tags;

const open = async (props: DialogProps, ...children: RicNode[]) => {
  const el = setupApp();
  const app = createApp(el, { dlg: createDialog({ title: 'Title', ...props }, ...children) }, () => null);
  app.dlg.open = true;
  await flush();
  return { app, root: await dialogOpened() };
};
const at = (): string => document.activeElement!.id || document.activeElement!.className;

describe('実ブラウザ: dialog のキーボード操作', () => {
  // 一覧を部品の CSS で描くブラウザ (appearance: base-select) では、一覧の中のキーもページに届く
  it.runIf(CSS.supports('appearance', 'base-select'))('選択肢の一覧を閉じる Escape では、dialog も popover も閉じない。次の Escape で閉じる', async () => {
    const { app } = await open({}, uiSelect({ id: 'pick', options: ['a', 'b'] }));
    await userEvent.click(document.querySelector('#pick')!);
    await flush();
    expect(document.querySelector('#pick:open'), '前提: 一覧が開いている').not.toBeNull();
    await userEvent.keyboard('{Escape}');
    await flush();
    expect(app.dlg.open).toBe(true);
    await userEvent.keyboard('{Escape}');
    await flush();
    expect(app.dlg.open).toBe(false);

    const el = setupApp();
    const app2 = createApp(el, { pop: createPopover({}, uiSelect({ id: 'pick', options: ['a', 'b'] })) }, () => button({ id: 'opener' }, 'open'));
    app2.pop.openAt(document.querySelector('#opener'));
    await flush();
    await userEvent.click(document.querySelector('#pick')!);
    await flush();
    await userEvent.keyboard('{Escape}');
    await flush();
    expect(app2.pop.open).toBe(true);
  });

  it('操作できない欄 (disabled な fieldset の中・inert の中) は、開いたときのフォーカスの相手にならない', async () => {
    await open({}, fieldset({ disabled: true }, input({ id: 'off' })), div({ inert: true }, input({ id: 'inert' })), input({ id: 'on' }));
    expect(at()).toBe('on');
  });

  it('操作できない欄が端にあっても、Tab は dialog の中を回る', async () => {
    await open({}, input({ id: 'on' }), fieldset({ disabled: true }, input({ id: 'off' })), div({ inert: true }, input({ id: 'inert' })));
    expect(at()).toBe('on');
    await userEvent.keyboard('{Tab}');
    expect(at()).toBe('ric-dialog__close');
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(at()).toBe('on');
  });

  it('summary と contenteditable にも、フォーカスが移り、Tab で止まる', async () => {
    await open({}, details(summary({ id: 'sum' }, 'More'), 'text'), div({ id: 'edit', contentEditable: 'true' }, 'words'));
    expect(at()).toBe('sum');
    await userEvent.keyboard('{Tab}');
    expect(at()).toBe('edit');
    await userEvent.keyboard('{Tab}');
    expect(at()).toBe('ric-dialog__close');
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(at()).toBe('edit');
  });

  it('最後にある iframe にも Tab で入れる', async () => {
    await open({}, uiButton({ id: 'first' }, 'First'), iframe({ id: 'frame', srcdoc: '<input>' }));
    expect(at()).toBe('first');
    await userEvent.keyboard('{Tab}');
    expect(at()).toBe('frame');
  });
});
