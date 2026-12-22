// 実ブラウザ: createUiTweakPanel の number 行を、本物のキーで打つ (2.0.0-alpha.56)。
//
// ウィンドウ (や iframe) ごと離れると、欄に blur が起きるが、activeElement はその欄のまま。alpha.55 まではここで値を確定して
// 書き戻していたので、「1.」まで打って別のウィンドウへ移り、戻って 5 を打つと 15 になった。テストのページから本物の
// ウィンドウの切り替えは起こせないので、同じ形の blur (activeElement はそのまま) を送る。本物の切り替えでの確認は
// 2.0.0-alpha.56 の作業で、Chromium の 2 つのページを入れ替えて行った。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createUiTweakPanel, type TweakKeys } from '../../src/ui/tweakPanel.js';
import { flush, setupApp } from '../_helpers/dom.js';

const leaveWindow = (field: HTMLElement): void => {
  field.dispatchEvent(new FocusEvent('blur'));
  field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
};
// 欄から離れる。Firefox は、文書にフォーカスが無いと blur() でイベントが起きないので、起きなければ送る
const leaveField = (field: HTMLElement): void => {
  let fired = false;
  field.addEventListener('blur', () => { fired = true; }, { once: true });
  field.blur();
  if (!fired) field.dispatchEvent(new FocusEvent('blur'));
};
const backToWindow = (field: HTMLElement): void => void field.dispatchEvent(new FocusEvent('focus'));

const mount = (target: HTMLElement, keys: TweakKeys = {}) => {
  const app = createApp(target, { other: 0, d: { v: 3 }, p: createUiTweakPanel({ data: (s) => s.d, keys }) }, (s) => [s.p(), String(s.other)]);
  const field = target.querySelector('input') as HTMLInputElement;
  field.focus();
  field.select();
  return { app, field };
};

describe('実ブラウザ: number 行を打っている途中で、ウィンドウを離れて戻る', () => {
  for (const [first, second, want, keys] of [
    ['1.0', '5', 1.05, {}],
    ['1.', '5', 1.5, {}],
    ['0.', '3', 0.3, {}],
    ['-', '5', -5, {}],
    ['1', '5', 15, { v: { min: 10, max: 100 } }],
  ] as [string, string, number, TweakKeys][]) {
    for (const redraw of [false, true]) {
      it(`「${first}」→ 離れて${redraw ? '、描き直して' : ''}戻る →「${second}」は ${want}`, async () => {
        const { app, field } = mount(setupApp(), keys);
        await userEvent.keyboard(first);
        await flush();
        leaveWindow(field);
        if (redraw) {
          app.other++;
          app.renderNow();
        }
        backToWindow(field);
        await userEvent.keyboard(second);
        await flush();
        expect(app.d.v).toBe(want);
        expect(field.value).toBe(String(want));
      });
    }
  }

  // 打っている途中の描き直しは、ここでは見ない: コアの編集中ガード (src/dom.ts) は document.activeElement を見るので、
  // shadow root の中では、ウィンドウを離れなくても打ちかけの字が state の値に戻る (2.0.0-alpha.56 の時点)。
  it('shadow root の中: ウィンドウを離れただけでは収めず、欄から離れると収める (document.activeElement は外の host を指す)', () => {
    const host = setupApp();
    const inner = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(inner);
    const { app, field } = mount(inner, { v: { min: 10 } });
    expect(document.activeElement).toBe(host);
    field.value = '1';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    leaveWindow(field);
    expect([app.d.v, field.value]).toEqual([1, '1']);
    leaveField(field);
    expect([app.d.v, field.value]).toEqual([10, '10']);
  });

  it('ウィンドウを離れたまま folder を閉じて、開き直すと、data の値が出る', async () => {
    const el = setupApp();
    const app = createApp(el, { d: { f: { v: 3 } }, p: createUiTweakPanel({ data: (s) => s.d, openFolders: ['f'] }) }, (s) => s.p());
    const field = (): HTMLInputElement => el.querySelector('input[type="number"]') as HTMLInputElement;
    field().focus();
    field().select();
    await userEvent.keyboard('12-'); // 数として読めない字が残った欄
    leaveWindow(field());
    app.p.openFolders = [];
    app.renderNow();
    app.p.openFolders = ['f'];
    app.renderNow();
    expect([app.d.f.v, field().value, field().validity.badInput]).toEqual([12, '12', false]);
  });
});

describe('実ブラウザ: number 行を打っている途中で、前の行が増える', () => {
  it('続けて打った数は、同じ行に入る (となりの行の値を書き換えない)', async () => {
    const el = setupApp();
    // 歯数が 10 を超えると、その前に extra の行が出る
    const app = createApp(
      el,
      { d: { extra: 1, teeth: 3 }, p: createUiTweakPanel({ title: 'T', data: (s) => s.d, keys: (s) => ({ extra: s.d.teeth > 10 && {} }) }) },
      (s) => s.p(),
    );
    const teeth = el.querySelector('[data-ricdom-tweak-key="teeth"] input') as HTMLInputElement;
    teeth.focus();
    teeth.select();
    await userEvent.keyboard('12');
    await flush();
    expect(el.querySelector('[data-ricdom-tweak-key="extra"]')).not.toBeNull();
    await userEvent.keyboard('5');
    await flush();
    expect(app.d).toEqual({ extra: 1, teeth: 125 });
    expect(document.activeElement).toBe(el.querySelector('[data-ricdom-tweak-key="teeth"] input'));
  });
});
