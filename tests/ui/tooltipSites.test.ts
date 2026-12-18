// 1 つの tooltip を何か所にも描く: 場所ごとに、そこで渡した content と placement が使われる。
// 以前は「最後に描いた content」がどの場所にも出ていた (設計書 §21 に既知の穴として記録していた)。
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { flush, setupApp } from '../_helpers/dom.js';

// 出ている tooltip (隠れた物も文書に残る。2.0.0-alpha.53、設計書 §85)
const hint = (): Element | null => document.querySelector('.ric-tooltip__popup--open');

describe('createUiTooltip: 1 つの部品を何か所にも描く', () => {
  const mount = () => {
    const app = setupApp();
    createApp('#app', { tip: createUiTooltip() }, (s) => ({
      tag: 'div',
      children: [
        s.tip({ content: '切り取り', placement: 'bottom' }, { tag: 'button', id: 'cut', children: ['Cut'] }),
        s.tip({ content: 'コピー', placement: 'right' }, { tag: 'button', id: 'copy', children: ['Copy'] }),
      ],
    }));
    const wrap = (id: string): Element => app.querySelector(`#${id}`)!.closest('[data-ricdom-role="tooltip-trigger"]')!;
    return { app, wrap };
  };

  it('ホバーした場所の content と placement が出る', async () => {
    const { wrap } = mount();
    await flush();
    wrap('cut').dispatchEvent(new Event('mouseenter'));
    await flush();
    expect(hint()?.textContent).toBe('切り取り');
    expect(hint()?.className).toContain('--bottom');
    wrap('cut').dispatchEvent(new Event('mouseleave'));
    await flush();
    expect(hint()).toBeNull();

    wrap('copy').dispatchEvent(new Event('mouseenter'));
    await flush();
    expect(hint()?.textContent).toBe('コピー');
    expect(hint()?.className).toContain('--right');
  });

  it('フォーカスでも、その場所の content が出る', async () => {
    const { app } = mount();
    await flush();
    app.querySelector('#cut')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await flush();
    expect(hint()?.textContent).toBe('切り取り');
  });
});
