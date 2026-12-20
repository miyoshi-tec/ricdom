// 実ブラウザ: テーマを state から決める書き方 (設計書 §71.3)。
//
// テーマが state にあるときは、render の中で applyTheme を呼ぶ。ほかの「state → 画面」と同じ場所に書けるので、
// 選ぶ部品は bindSelect(s, 'theme') だけでよく、テーマを変える場所ごとに applyTheme を呼び直す必要が無い。
// そのために確かめること:
//   1. render の中で呼ぶ形で、ページ全体と、portal に出る dialog の両方にテーマが届く
//   2. 同じ指定で呼び直しても、要素には何も書かれない (描くたびに呼んでも、スタイルの計算し直しが起きない)

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { applyTheme, type ThemeName } from '../../src/ui/theme.js';
import { bindSelect } from '../../src/ui/bind.js';
import { createDialog } from '../../src/ui/dialog.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogOpened, flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

// body に当てたテーマを、次のテストに残さない
afterEach(() => {
  vi.restoreAllMocks();
  document.body.removeAttribute('data-ricdom-theme');
  document.body.removeAttribute('style');
});

describe('テーマを state から決める: render の中で applyTheme を呼ぶ', () => {
  it('bindSelect で選ぶだけで、ページ全体と dialog のテーマが変わる。警告は出ない', async () => {
    const root = setupApp();
    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    const app = createApp('#app', { theme: 'light' as ThemeName, dlg: createDialog({ title: '題' }, '本文') }, (s) => {
      applyTheme(document.body, { palette: s.theme });
      // dialog は開くボタンを持たないので、render では呼ばない (画面に場所が無い、2.0.0-alpha.48)
      return [bindSelect(s, 'theme', { options: ['light', 'dark'], 'aria-label': 'theme' })];
    });

    // createApp は作った時に 1 回描くので、最初のテーマはもう当たっている
    expect(document.body.dataset.ricdomTheme).toBe('light');
    const lightBg = getComputedStyle(document.body).backgroundColor;

    await userEvent.selectOptions(root.querySelector('select')!, 'dark');
    await flush();
    expect(app.theme).toBe('dark');
    expect(document.body.dataset.ricdomTheme).toBe('dark');
    expect(getComputedStyle(document.body).backgroundColor).not.toBe(lightBg);

    // dialog は portal (最前面の層) に出るが、色の変数は body から届く
    app.dlg.open = true;
    const dlg = await dialogOpened();
    const bodyVar = getComputedStyle(document.body).getPropertyValue('--ric-color-bg');
    expect(bodyVar).not.toBe('');
    expect(getComputedStyle(dlg).getPropertyValue('--ric-color-bg')).toBe(bodyVar);

    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    app.unmount();
  });

  it('同じ指定で呼び直しても、要素には何も書かれない。指定が変われば書かれる', async () => {
    const el = document.body;
    applyTheme(el, { palette: 'dark', style: { '--ric-space': '.25em' } });
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((list) => records.push(...list));
    observer.observe(el, { attributes: true });

    applyTheme(el, { palette: 'dark', style: { '--ric-space': '.25em' } });
    await flush();
    expect(records.map((r) => r.attributeName)).toEqual([]);

    applyTheme(el, { palette: 'light', style: { '--ric-space': '.25em' } });
    await flush();
    expect(records.length).toBeGreaterThan(0);
    observer.disconnect();
  });
});
