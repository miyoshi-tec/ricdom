// 入力の部品に、JavaScript で書けてしまう間違った形を渡したとき (2.0.0-alpha.56)。型はどれも止める。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { RicNode } from '../../src/types.js';
import { check } from '../../src/icons/index.js';
import { uiIcon } from '../../src/ui/icon.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { uiSelect } from '../../src/ui/select.js';
import { uiTextarea } from '../../src/ui/textarea.js';
import { createUiScrollPane } from '../../src/ui/scrollPane.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { captureConsole } from '../_helpers/console.js';
import { setupApp } from '../_helpers/dom.js';

const draw = (node: () => RicNode): HTMLElement => {
  const el = setupApp();
  createApp(el, {}, node);
  return el;
};

describe('style を文字列で渡しても描ける (タグの関数と同じ。alpha.55 までは例外で描画が止まった)', () => {
  it('uiIcon', () => {
    const icon = draw(() => uiIcon(check, { size: 20, style: 'color: red; margin-left: 4px' as never })).querySelector('svg') as SVGElement;
    expect([icon.style.color, icon.style.marginLeft, icon.style.width]).toEqual(['red', '4px', '20px']);
  });

  it('autoResize 付きの uiTextarea', () => {
    const area = draw(() => uiTextarea({ autoResize: { minRows: 2 }, style: 'color: red' as never })).querySelector('textarea') as HTMLTextAreaElement;
    expect(area.style.color).toBe('red');
    expect(area.style.getPropertyValue('--ric-textarea-min-rows')).toBe('2');
  });

  it('createUiScrollPane (関数で渡した値と、代入した値)', () => {
    const el = setupApp();
    const app = createApp(el, { p: createUiScrollPane({ style: (() => 'color: red') as never }, 'x') }, (s) => s.p());
    const pane = el.querySelector('[data-ricdom-role="scroll-pane"]') as HTMLElement;
    expect([pane.style.color, pane.style.overflowY]).toEqual(['red', 'auto']);
    app.p.style = 'color: blue' as never;
    app.renderNow();
    expect(pane.style.color).toBe('blue');
  });

  it('createUiTweakPanel (作るときの値は前から動いた。関数で渡した値と、代入した値)', () => {
    const el = setupApp();
    const app = createApp(el, { p: createUiTweakPanel({ width: 200, style: (() => 'color: red') as never }) }, (s) => s.p());
    const panel = el.querySelector('.ric-tweak') as HTMLElement;
    expect([panel.style.color, panel.style.width]).toEqual(['red', '200px']);
    app.p.style = 'color: blue' as never;
    app.renderNow();
    expect([panel.style.color, panel.style.width]).toEqual(['blue', '200px']);
  });
});

describe('選択肢の label に関数を渡すと知らせる (関数のソースが画面に出る)', () => {
  const options = [{ value: 'a', label: () => 'A' }] as never;

  it.each([
    ['uiSelect', () => uiSelect({ value: 'a', options })],
    ['uiRadiobutton', () => uiRadiobutton({ name: 'fn-label', value: 'a', options })],
  ])('%s: 部品ごとに 1 回、原因と直し方を出す', (name, node) => {
    const warn = captureConsole('warn');
    draw(node);
    draw(node);
    const said = warn.matching(`"label" in the options of ${name} is a function`);
    expect(said.length).toBe(1);
    expect(said[0]).toContain('Give the value itself');
    expect(said[0]).toContain('make the whole prop a function');
  });
});
