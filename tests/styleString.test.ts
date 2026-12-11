// style に文字列を渡しても動き、オブジェクトで書くように 1 回だけ案内する (2.0.0-alpha.43、設計書 §68)。
// 以前は、文字列の 1 文字ずつを CSS のプロパティとして代入しようとして例外になっていた。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupApp } from './_helpers/dom.js';

let info: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.resetModules(); // 「1 回だけ」の記録を、テストごとに戻す
  info = vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
const load = async () => ({ ...(await import('../src/normalize.js')), ...(await import('../src/index.js')), ui: await import('../src/ui/index.js') });
const loose = (v: unknown): any => v;

describe('style の文字列', () => {
  it.each([
    ['color: red; margin-top: 4px', { color: 'red', marginTop: '4px' }],
    ['color:red;', { color: 'red' }],
    ['--gap: 4px; padding: var(--gap)', { '--gap': '4px', padding: 'var(--gap)' }],
    ['background: url(data:image/png;base64,AA==) no-repeat; color: red', { background: 'url(data:image/png;base64,AA==) no-repeat', color: 'red' }],
    ['content: "a;b:c"; width: calc((1px + 2px) * 3)', { content: '"a;b:c"', width: 'calc((1px + 2px) * 3)' }],
    ['color: red !important', { color: 'red' }],
    ['-webkit-line-clamp: 2', { WebkitLineClamp: '2' }],
  ])('%s', async (text, expected) => {
    const { styleToObject } = await load();
    expect(styleToObject(text)).toEqual(expected);
  });

  it('タグの関数・手書きのオブジェクト・部品のどれでも効き、描き直しで差し替わる', async () => {
    const { createApp, tags, ui } = await load();
    const root = setupApp();
    const app = createApp('#app', { style: 'color: red; width: 10px' }, (s) => [
      tags.div(loose({ id: 'a', style: s.style })),
      loose({ tag: 'div', id: 'b', style: s.style }),
      ui.uiRow(loose({ id: 'c', style: s.style, gap: 4 })),
    ]);
    const styles = () => ['a', 'b', 'c'].map((id) => (root.querySelector(`#${id}`) as HTMLElement).style);
    for (const style of styles()) expect([style.color, style.width]).toEqual(['red', '10px']);
    app.style = 'color: blue';
    app.renderNow();
    for (const style of styles()) expect([style.color, style.width]).toEqual(['blue', '']);
  });

  it('案内は 1 回だけで、書き換えた形を見せる。オブジェクトなら何も言わない', async () => {
    const { tags } = await load();
    tags.div({ style: { color: 'red' } });
    expect(info).not.toHaveBeenCalled();
    tags.div(loose({ style: 'margin-top: 4px' }));
    tags.div(loose({ style: 'color: red' }));
    expect(info).toHaveBeenCalledTimes(1);
    expect(String(info.mock.calls[0]![0])).toContain('an object is better');
    expect(String(info.mock.calls[0]![0])).toContain('style: {"marginTop":"4px"}');
  });

  it('型はオブジェクトだけを受ける (TypeScript では、書いた時点で分かる)', async () => {
    const { tags } = await load();
    // @ts-expect-error -- 文字列の style
    tags.div({ style: 'color: red' });
  });
});
