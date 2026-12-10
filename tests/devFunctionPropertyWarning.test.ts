// dev: DOM プロパティ (disabled / value / checked など) に関数が渡ったときの警告。
//
// 文書だけを読んだ利用者が `uiButton({ disabled: (s) => s.busy })` と書いた
// (「関数は描くときに呼ばれる」は部品の指定と子の規則で、素の要素の属性には当てはまらない)。
// プロパティへの代入は関数を true として扱うので、ボタンは黙って押せないままになっていた。
// 属性と同じく、知らせて、何も設定しない。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { _resetFunctionAttrWarningsForTest } from '../src/dom.js';
import { uiButton } from '../src/ui/button.js';
import { flush, setupApp } from './_helpers/dom.js';

describe('dev: DOM プロパティに関数が渡ったときの警告', () => {
  let originalNodeEnv: string | undefined;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    _resetFunctionAttrWarningsForTest();
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    warnSpy.mockRestore();
    _resetFunctionAttrWarningsForTest();
  });

  it('disabled に関数を渡すと知らせて、要素は disabled にならない (最初の描画)', async () => {
    const app = setupApp();
    createApp('#app', {}, () => ({ tag: 'button', disabled: () => true, children: ['x'] }));
    await flush();

    expect(warnSpy.mock.calls.some((c: unknown[]) => String(c[0]).includes('"disabled"'))).toBe(true);
    expect((app.querySelector('button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('描き直しで関数に変わったときも同じ', async () => {
    const app = setupApp();
    const handle = createApp('#app', { fn: false }, (s) => ({ tag: 'input', checked: s.fn ? () => true : false }));
    await flush();
    handle.fn = true;
    await flush();

    expect(warnSpy.mock.calls.some((c: unknown[]) => String(c[0]).includes('"checked"'))).toBe(true);
    expect((app.querySelector('input') as HTMLInputElement).checked).toBe(false);
  });

  it('uiButton の disabled に関数を渡しても同じ', async () => {
    const app = setupApp();
    createApp('#app', {}, () => uiButton({ disabled: (() => true) as unknown as boolean }, 'x'));
    await flush();

    expect(warnSpy.mock.calls.some((c: unknown[]) => String(c[0]).includes('"disabled"'))).toBe(true);
    expect((app.querySelector('button') as HTMLButtonElement).disabled).toBe(false);
  });
});
