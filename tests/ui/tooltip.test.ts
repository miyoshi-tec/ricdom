// createUiTooltip (設計書 §3.4 部品契約 + §5/付録 E a11y)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { flush, place, pressKey, setupApp } from '../_helpers/dom.js';

describe('createUiTooltip: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない tooltip を直接呼ぶと console.error を出し null を返す', () => {
    const tip = createUiTooltip({ content: 'x' }, 'y');
    expect(tip()).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createUiTooltip: aria-describedby / 表示', () => {
  // aria-describedby は、フォーカスを受ける子の要素に付く (2.0.0-alpha.36。以前は包む側の span)
  it('子の要素に aria-describedby が付き、対応する id を持つ tooltip 要素が hover で現れる', async () => {
    const app = setupApp();
    let tip: ReturnType<typeof createUiTooltip>;
    const handle = createApp('#app', {}, () => (tip ? tip() : null));
    tip = place(handle, createUiTooltip({ content: 'ヒント' }, { tag: 'button', children: ['?'] }));
    await flush();

    const trigger = app.querySelector('.ric-tooltip')!;
    const describedBy = trigger.querySelector('button')!.getAttribute('aria-describedby')!;
    expect(describedBy).toBeTruthy();
    expect(trigger.hasAttribute('aria-describedby')).toBe(false);
    // 隠れていても文書にある (2.0.0-alpha.53、設計書 §85)。説明の参照先がいつもある
    expect(app.querySelector(`#${describedBy}`)!.classList.contains('ric-tooltip__popup--open')).toBe(false);

    trigger.dispatchEvent(new Event('mouseenter'));
    await flush();

    const popup = document.getElementById(describedBy)!;
    expect(popup).not.toBeNull();
    expect(popup.getAttribute('role')).toBe('tooltip');
    expect(popup.textContent).toBe('ヒント');
  });

  it('mouseleave で消える', async () => {
    const app = setupApp();
    let tip: ReturnType<typeof createUiTooltip>;
    const handle = createApp('#app', {}, () => (tip ? tip('x') : null));
    tip = place(handle, createUiTooltip({ content: 'ヒント' }));
    await flush();

    const trigger = app.querySelector('.ric-tooltip')!;
    trigger.dispatchEvent(new Event('mouseenter'));
    await flush();
    const popup = app.querySelector('.ric-tooltip__popup--open');
    expect(popup).not.toBeNull();
    expect(popup!.getAttribute('data-ricdom-role')).toBe('tooltip'); // portal ルートの安定セレクタ

    trigger.dispatchEvent(new Event('mouseleave'));
    await flush();
    expect(app.querySelector('.ric-tooltip__popup--open')).toBeNull();
  });

  // focus / blur はバブリングしないので、部品は document の focusin / focusout を聞く (2.0.0-alpha.36)。
  // 以前のこのテストは span に直接 `new Event('focus')` を dispatch していて、本物のブラウザでは
  // 起きない経路を通していた (Tab で移動しても出ない不具合を見逃した)。本物のフォーカス移動での
  // 検証は tests/browser/uiTooltip.test.ts。
  it('中の要素の focusin で表示し、Esc で消える。focusout でも消える', async () => {
    const app = setupApp();
    let tip: ReturnType<typeof createUiTooltip>;
    const handle = createApp('#app', {}, () => (tip ? tip() : null));
    tip = place(handle, createUiTooltip({ content: 'ヒント' }, { tag: 'button', children: ['x'] }));
    await flush();

    const button = app.querySelector('.ric-tooltip button')!;
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await flush();
    expect(app.querySelector('.ric-tooltip__popup--open')).not.toBeNull();

    pressKey(document, 'Escape');
    await flush();
    expect(app.querySelector('.ric-tooltip__popup--open')).toBeNull();

    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await flush();
    expect(app.querySelector('.ric-tooltip__popup--open')).not.toBeNull();
    button.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await flush();
    expect(app.querySelector('.ric-tooltip__popup--open')).toBeNull();
    handle.unmount();
  });
});
