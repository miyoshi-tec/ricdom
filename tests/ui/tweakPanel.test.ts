// createUiTweakPanel (設計書 §3.4 部品契約 + 付録 E a11y)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiTweakPanel, inferTweakType } from '../../src/ui/tweakPanel.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createUiTweakPanel: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない panel を直接呼ぶと console.error を出し null を返す', () => {
    const tweak = createUiTweakPanel();
    expect(tweak({ data: { a: 1 } })).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('inferTweakType: Tier1 型推論', () => {
  it('boolean → checkbox / number → number / plain object → folder', () => {
    expect(inferTweakType(true)).toBe('checkbox');
    expect(inferTweakType(1.5)).toBe('number');
    expect(inferTweakType({ a: 1 })).toBe('folder');
  });

  it('hex / rgba 文字列 → color、それ以外の文字列 → text', () => {
    expect(inferTweakType('#fff')).toBe('color');
    expect(inferTweakType('#ff0000')).toBe('color');
    expect(inferTweakType('rgba(1,2,3,0.5)')).toBe('color');
    expect(inferTweakType('rgb(1,2,3)')).toBe('color');
    expect(inferTweakType('hello')).toBe('text');
  });

  it('配列・class instance 等 → json (フォールバック)', () => {
    expect(inferTweakType([1, 2, 3])).toBe('json');
    expect(inferTweakType(new Map())).toBe('json');
    expect(inferTweakType(null)).toBe('json');
  });
});

describe('createUiTweakPanel: Tier1 (data のみ) — 型ごとの行生成', () => {
  it('boolean は checkbox 行 (uiCheckbox 内蔵ラベル、row 側に __label は出ない)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { flag: true };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const row = app.querySelector('.ric-tweak-row--checkbox')!;
    expect(row.querySelector('.ric-tweak-row__label')).toBeNull();
    const input = row.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(input.checked).toBe(true);
  });

  it('number は <label> + type=number input', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { size: 10 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const row = app.querySelector('.ric-tweak-row') as HTMLLabelElement;
    expect(row.tagName).toBe('LABEL');
    const input = row.querySelector('input[type="number"]') as HTMLInputElement;
    expect(input.value).toBe('10');
    expect(row.querySelector('.ric-tweak-row__label')!.textContent).toBe('size');
  });

  it('hex 文字列は color 行 (input[type=color])', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { tint: '#ff0000' };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    expect(app.querySelector('input[type="color"]')).not.toBeNull();
  });

  it('通常の文字列は text 行', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { name: 'hello' };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const input = app.querySelector('input[type="text"]') as HTMLInputElement;
    expect(input.value).toBe('hello');
  });

  it('配列値は json プレビュー (<pre>) にフォールバックする', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { list: [1, 2, 3] };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const pre = app.querySelector('.ric-tweak-row__json') as HTMLElement;
    expect(pre).not.toBeNull();
    expect(pre.textContent).toContain('1');
  });

  it('plain object は folder になり、子の行を再帰生成する', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    expect(app.querySelector('.ric-tweak-folder')).not.toBeNull();
    expect(app.querySelector('.ric-tweak-folder__label')!.textContent).toBe('nested');
    // 初期状態は閉じている (inert)。一度も開いていないので、子行はまだ無い (2.0.0-alpha.54)
    const body = app.querySelector('.ric-tweak-folder__body') as HTMLElement;
    expect(body.hasAttribute('inert')).toBe(true);
    expect(body.querySelector('[data-ricdom-tweak-key="nested.inner"]')).toBeNull();
  });
});

describe('createUiTweakPanel: 値の変更が data に反映される (set)', () => {
  it('number 行の oninput が data[k] を更新する', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { size: 10 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const input = app.querySelector('input[type="number"]') as HTMLInputElement;
    input.value = '42';
    input.dispatchEvent(new Event('input'));
    expect(data.size).toBe(42);
  });

  it('checkbox 行の onchange が data[k] を更新する', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { flag: false };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const input = app.querySelector('input[type="checkbox"]') as HTMLInputElement;
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    expect(data.flag).toBe(true);
  });

  it('nested folder 内の行も set が正しいパスの値を更新する', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel({ openFolders: ['nested'] }));
    await flush();

    const input = app.querySelector('.ric-tweak-folder input[type="number"]') as HTMLInputElement;
    input.value = '99';
    input.dispatchEvent(new Event('input'));
    expect(data.nested.inner).toBe(99);
  });
});

describe('createUiTweakPanel: blur 時の clamp (v1 継承、部品固有の責務)', () => {
  it('min/max を超えた値は blur で clamp され、set() で書き戻される', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { size: 10 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { size: { min: 0, max: 100 } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const input = app.querySelector('input[type="number"]') as HTMLInputElement;
    input.value = '999';
    input.dispatchEvent(new Event('input'));
    expect(data.size).toBe(999); // oninput はそのまま反映 (clamp は blur の責務)
    input.dispatchEvent(new Event('blur'));
    expect(data.size).toBe(100);
    expect(input.value).toBe('100');
  });

  it('badInput 相当 (NaN) の blur は直近の確定値へフォールバックする', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { size: 10 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { size: { min: 0, max: 100 } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const input = app.querySelector('input[type="number"]') as HTMLInputElement;
    input.value = '';
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('10');
  });
});

describe('createUiTweakPanel: Tier2 (keys で部分上書き)', () => {
  it('type: select + options', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { mode: 'a' };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { mode: { type: 'select', options: ['a', 'b', 'c'] } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const select = app.querySelector('select') as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect(select.value).toBe('a');
    expect(select.querySelectorAll('option').length).toBe(3);
  });

  it('type: range + min/max/step', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { size: 10 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { size: { type: 'range', min: 0, max: 20, step: 2 } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const range = app.querySelector('input[type="range"]') as HTMLInputElement;
    expect(range).not.toBeNull();
    expect(range.min).toBe('0');
    expect(range.max).toBe('20');
    expect(range.step).toBe('2');
  });

  it('type: radiobutton + options (fieldset/legend で構成される)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { mode: 'a' };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { mode: { type: 'radiobutton', options: ['a', 'b'] } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const fieldset = app.querySelector('fieldset.ric-tweak-row--radiobutton') as HTMLFieldSetElement;
    expect(fieldset).not.toBeNull();
    expect(fieldset.querySelector('legend')!.textContent).toBe('mode');
    expect(fieldset.querySelectorAll('input[type="radio"]').length).toBe(2);
  });

  it('label 上書き、disabled、placeholder/maxlength (text)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nm: 'x' };
    const handle = createApp('#app', {}, () =>
      tweak ? tweak({ data, keys: { nm: { label: 'Name', disabled: true, placeholder: 'ph', maxlength: 5 } } }) : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const row = app.querySelector('.ric-tweak-row') as HTMLElement;
    expect(row.querySelector('.ric-tweak-row__label')!.textContent).toBe('Name');
    const input = row.querySelector('input') as HTMLInputElement;
    expect(input.disabled).toBe(true);
    expect(input.placeholder).toBe('ph');
    expect(input.maxLength).toBe(5);
  });

  it('false を指定すると行が非表示になる', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { a: 1, b: 2 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { b: false } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const labels = Array.from(app.querySelectorAll('.ric-tweak-row__label')).map((n) => n.textContent);
    expect(labels).toEqual(['a']);
  });
});

describe('createUiTweakPanel: Tier3 (rows にカスタム RicNode)', () => {
  it('自動生成行の後ろに rows がそのまま追加される', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { a: 1 };
    const handle = createApp('#app', {}, () =>
      tweak ? tweak({ data, rows: [{ tag: 'div', class: 'my-custom-row', children: ['custom'] }] }) : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const custom = app.querySelector('.my-custom-row');
    expect(custom).not.toBeNull();
    expect(custom!.textContent).toBe('custom');
    // 自動行の後ろに位置する
    const children = Array.from(app.querySelector('.ric-tweak')!.children);
    expect(children[children.length - 1]!.className).toBe('my-custom-row');
  });

  it('data 省略 + rows のみ (stateless 相当の使い方)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const handle = createApp('#app', {}, () => (tweak ? tweak({ title: 'T', rows: [{ tag: 'span', children: ['x'] }] }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    expect(app.querySelector('.ric-tweak__title')!.textContent).toBe('T');
    expect(app.querySelector('span')!.textContent).toBe('x');
  });
});

describe('createUiTweakPanel: width', () => {
  it('数値は px 化、文字列はそのまま style.width に反映', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const handle = createApp('#app', {}, () => (tweak ? tweak({ width: 240 }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();
    expect((app.querySelector('.ric-tweak') as HTMLElement).style.width).toBe('240px');
  });
});

describe('createUiTweakPanel: folder 開閉', () => {
  it('ヘッダは button+aria-expanded+aria-controls、クリックで開閉しトグルする', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const header = app.querySelector('.ric-tweak-folder__header') as HTMLButtonElement;
    expect(header.tagName).toBe('BUTTON');
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(tweak!.openFolders).toEqual([]);

    const body = () => app.querySelector('.ric-tweak-folder__body') as HTMLElement;
    expect(body().getAttribute('role')).toBe('region');
    expect(body().hasAttribute('inert')).toBe(true);
    expect(body().getAttribute('aria-labelledby')).toBe(header.id);
    expect(header.getAttribute('aria-controls')).toBe(body().id);

    header.click();
    await flush();
    expect(tweak!.openFolders).toEqual(['nested']);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(body().hasAttribute('inert')).toBe(false);

    header.click();
    await flush();
    expect(tweak!.openFolders).toEqual([]);
    expect(body().hasAttribute('inert')).toBe(true);
  });

  it('作るときに openFolders を渡すと、その folder が最初から開いている', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel({ openFolders: ['nested'] }));
    await flush();
    expect(tweak!.openFolders).toEqual(['nested']);
    expect((app.querySelector('.ric-tweak-folder__header') as HTMLElement).getAttribute('aria-expanded')).toBe('true');
    expect((app.querySelector('.ric-tweak-folder__body') as HTMLElement).hasAttribute('inert')).toBe(false);
  });

  it('render の外で openFolders を渡すと開閉が変わり、onOpenFoldersChange(next, { reason: "api" }) が来る', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const calls: unknown[][] = [];
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel({ onOpenFoldersChange: (...a: unknown[]) => calls.push(a) }));
    await flush();
    const header = app.querySelector('.ric-tweak-folder__header') as HTMLElement;
    expect(header.getAttribute('aria-expanded')).toBe('false');

    tweak.openFolders = ['nested'];
    await flush();
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(calls).toEqual([[['nested'], { reason: 'api' }]]);
  });

  it('ネストした folder は path (a.b 形式) で区別される', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { outer: { inner: { deep: 1 } } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel({ openFolders: ['outer', 'outer.inner'] }));
    await flush();
    const expanded = Array.from(app.querySelectorAll('.ric-tweak-folder__header')).map((n) => n.getAttribute('aria-expanded'));
    expect(expanded).toEqual(['true', 'true']);
    // 深い階層のフォルダも DOM に現れる (両方開いているので祖先を辿れる)
    const headers = app.querySelectorAll('.ric-tweak-folder__label');
    const texts = Array.from(headers).map((n) => n.textContent);
    expect(texts).toEqual(['outer', 'inner']);
  });
});

// 選択とキーの動きは tests/browser/radioGroups.test.ts
describe('createUiTweakPanel: radiobutton 行の name は、パネルと path ごとに別 (2.0.0-alpha.56)', () => {
  it('同じ label の行が、別の folder と別のパネルにあっても、name は重ならない', async () => {
    const app = setupApp();
    const kind = { label: '種類', type: 'radiobutton' as const, options: ['a', 'b'] };
    const props = () => ({ data: { mode: 'a', sub: { mode: 'b' } }, keys: { mode: kind, sub: { keys: { mode: kind } } }, openFolders: ['sub'] });
    createApp('#app', { left: createUiTweakPanel(props()), right: createUiTweakPanel(props()) }, (s) => [s.left(), s.right()]);
    await flush();

    const radios = Array.from(app.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    expect(radios.length).toBe(8);
    expect(new Set(radios.map((el) => el.name)).size).toBe(4);
    expect(radios.filter((el) => el.checked).map((el) => el.value)).toEqual(['a', 'b', 'a', 'b']);
  });
});

describe('createUiTweakPanel: keys の get/set (計算値の行、data に無いキーもキーだけで宣言できる)', () => {
  it('data に存在するキーでも get/set があれば data[k] を触らずそちらに委ねる', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { size: 10 };
    let backing = 5;
    const handle = createApp('#app', {}, () =>
      tweak
        ? tweak({
            data,
            keys: {
              size: {
                get: () => backing,
                set: (v) => {
                  backing = v as number;
                },
              },
            },
          })
        : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const input = app.querySelector('input[type="number"]') as HTMLInputElement;
    expect(input.value).toBe('5'); // get() の戻り値 (5) が表示される。data.size (10) ではない
    input.value = '42';
    input.dispatchEvent(new Event('input'));
    expect(backing).toBe(42);
    expect(data.size).toBe(10); // data[k] には一切書き込まれない
  });

  it('data に無いキーでも keys.get だけで行を宣言できる (計算値、App-K のユースケース)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { module: 2, teeth: 20 };
    const handle = createApp('#app', {}, () =>
      tweak
        ? tweak({
            data,
            keys: {
              // 中心距離 a = module * teeth / 2 (data に存在しない計算値)
              centerDistance: { label: '中心距離', get: () => (data.module * data.teeth) / 2 },
            },
          })
        : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const labels = Array.from(app.querySelectorAll('.ric-tweak-row__label')).map((n) => n.textContent);
    expect(labels).toEqual(['module', 'teeth', '中心距離']); // data 由来の行の後ろに置かれる
    const rows = app.querySelectorAll('[data-ricdom-tweak-key]');
    const last = rows[rows.length - 1] as HTMLElement;
    expect(last.getAttribute('data-ricdom-tweak-key')).toBe('centerDistance');
    expect((last.querySelector('input') as HTMLInputElement).value).toBe('20');
  });

  it('get 未指定 (set のみ、または override 無し) の data に無いキーは行が生成されない', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { a: 1 };
    const handle = createApp('#app', {}, () =>
      tweak
        ? tweak({
            data,
            keys: { orphan: { set: () => {} } },
          })
        : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const labels = Array.from(app.querySelectorAll('.ric-tweak-row__label')).map((n) => n.textContent);
    expect(labels).toEqual(['a']);
  });

  it('data 省略 + keys.get のみでもパネルを組める', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const handle = createApp('#app', {}, () => (tweak ? tweak({ keys: { computed: { get: () => 'hi' } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const input = app.querySelector('input[type="text"]') as HTMLInputElement;
    expect(input.value).toBe('hi');
  });

  it('get が例外を投げても render は落ちず console.error のみ (throw しない方針)', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { a: 1 };
    const handle = createApp('#app', {}, () =>
      tweak
        ? tweak({
            data,
            keys: {
              bad: {
                get: () => {
                  throw new Error('boom');
                },
              },
            },
          })
        : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();

    expect(app.querySelector('.ric-tweak')).not.toBeNull();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

describe('createUiTweakPanel: folder override の rows (Tier3 の folder 版)', () => {
  it('folder override.rows がその folder 本体の末尾に描画される', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () =>
      tweak
        ? tweak({
            data,
            keys: {
              nested: {
                rows: [{ tag: 'div', class: 'folder-custom-row', children: ['x'] }],
              },
            },
          })
        : null,
    );
    tweak = place(handle, createUiTweakPanel({ openFolders: ['nested'] }));
    await flush();

    const body = app.querySelector('.ric-tweak-folder__body-inner') as HTMLElement;
    const children = Array.from(body.children);
    expect(children[children.length - 1]!.className).toBe('folder-custom-row');
    // 自動生成された 'inner' 行より後ろに位置する
    expect(children.length).toBe(2);
  });
});

describe('createUiTweakPanel: leaf row の安定フック (data-ricdom-role="tweak-row" + data-ricdom-tweak-key)', () => {
  it('各行種別のコンテナに role/key 属性が付く', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = {
      num: 10,
      flag: true,
      name: 'x',
      tint: '#ff0000',
    };
    const handle = createApp('#app', {}, () =>
      tweak
        ? tweak({
            data,
            keys: {
              num: { type: 'range', min: 0, max: 100 },
              mode: { type: 'select', options: ['a', 'b'] },
            },
          })
        : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const rows = app.querySelectorAll('[data-ricdom-role="tweak-row"]');
    // num(range) / flag(checkbox) / name(text) / tint(color) の 4 行 (mode は data に無いので出ない)
    expect(rows.length).toBe(4);
    const keys = Array.from(rows).map((el) => el.getAttribute('data-ricdom-tweak-key'));
    expect(keys.sort()).toEqual(['flag', 'name', 'num', 'tint']);
  });

  it('checkbox 行はラベル span が無い (uiCheckbox 内蔵の label のみ) が role/key は付く', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { flag: true };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const row = app.querySelector('[data-ricdom-role="tweak-row"]') as HTMLElement;
    expect(row.getAttribute('data-ricdom-tweak-key')).toBe('flag');
    expect(row.querySelector('.ric-tweak-row__label')).toBeNull();
  });

  it('key path はネストで dot 連結される (folder 内の行)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { outer: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel({ openFolders: ['outer'] }));
    await flush();

    const row = app.querySelector('[data-ricdom-role="tweak-row"]') as HTMLElement;
    expect(row.getAttribute('data-ricdom-tweak-key')).toBe('outer.inner');
  });

  it('計算値 (keys.get) の行にも role/key が付く', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { a: 1 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { computed: { get: () => 42 } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const rows = app.querySelectorAll('[data-ricdom-role="tweak-row"]');
    const keys = Array.from(rows).map((el) => el.getAttribute('data-ricdom-tweak-key'));
    expect(keys).toContain('computed');
  });
});

describe('createUiTweakPanel: dispose', () => {
  it('unmount 後は再度呼んでも描画されない', async () => {
    setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { a: 1 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();
    handle.unmount();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(tweak!({ data })).toBeNull();
    errorSpy.mockRestore();
  });
});

describe('createUiTweakPanel: 閉じた folder 本体は inert (hidden は付かない、2.0.0-alpha.23)', () => {
  it('閉じている間は inert 属性があり hidden 属性は無い。開くと inert が外れる', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const body = () => app.querySelector('.ric-tweak-folder__body') as HTMLElement;
    expect(body().hasAttribute('inert')).toBe(true);
    expect(body().hasAttribute('hidden')).toBe(false);
    expect(body().getAttribute('role')).toBe('region');

    (app.querySelector('.ric-tweak-folder__header') as HTMLElement).click();
    await flush();
    expect(body().hasAttribute('inert')).toBe(false);
    expect(body().hasAttribute('hidden')).toBe(false);
  });
});

describe('createUiTweakPanel: folder の summary (閉じている間だけ、alpha.23)', () => {
  const mount = async (summary: unknown, extra: Record<string, unknown> = {}) => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 }, leaf: 5 };
    const handle = createApp('#app', {}, () =>
      tweak ? tweak({ data, keys: { nested: { summary: summary as never, ...extra }, leaf: { summary: 'ignored' as never } } }) : null,
    );
    tweak = place(handle, createUiTweakPanel());
    await flush();
    return { app, tweak: tweak! };
  };
  const summaryEl = (app: HTMLElement) => app.querySelector('.ric-tweak-folder__summary') as HTMLElement | null;

  it('文字列の summary は閉じている間だけ出る (aria-hidden + role)。開くと消え、閉じると戻る', async () => {
    const { app } = await mount('M2.5 / 24T');
    const header = app.querySelector('.ric-tweak-folder__header') as HTMLElement;

    const el = summaryEl(app)!;
    expect(el).not.toBeNull();
    expect(el.textContent).toBe('M2.5 / 24T');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.getAttribute('data-ricdom-role')).toBe('tweak-folder-summary');
    // ヘッダ内の並びは label → summary → arrow
    const kids = Array.from(header.children).map((c) => c.getAttribute('class') ?? '');
    expect(kids[0]).toContain('ric-tweak-folder__label');
    expect(kids[1]).toContain('ric-tweak-folder__summary');
    expect(kids[2]).toContain('ric-tweak-folder__arrow');

    header.click();
    await flush();
    expect(summaryEl(app)).toBeNull();

    header.click();
    await flush();
    expect(summaryEl(app)!.textContent).toBe('M2.5 / 24T');
  });

  it('RicNode の summary も渡せる', async () => {
    const { app } = await mount({ tag: 'b', class: 'sum-b', children: ['bold'] });
    const el = summaryEl(app)!;
    expect(el.querySelector('b.sum-b')!.textContent).toBe('bold');
  });

  it('null / undefined / 空文字なら出さない', async () => {
    for (const v of [null, undefined, '']) {
      const { app } = await mount(v);
      expect(summaryEl(app)).toBeNull();
    }
  });

  it('leaf 行の summary は無視される (folder 専用)', async () => {
    const { app } = await mount(undefined);
    expect(app.querySelector('[data-ricdom-tweak-key="leaf"]')).not.toBeNull();
    expect(app.querySelector('.ric-tweak-folder__summary')).toBeNull();
  });
});

describe('createUiTweakPanel: folder に data-ricdom-tweak-key (alpha.23)', () => {
  it('folder コンテナに dot 連結のキー鎖が付く (ネストは a.b)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { a: { b: { c: 1 } }, top: 1 };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    // 入れ子の folder は親を開くと作られる (2.0.0-alpha.54、閉じた folder の行は作らない。設計書 §85.5)
    tweak = place(handle, createUiTweakPanel({ openFolders: ['a'] }));
    await flush();

    const folders = Array.from(app.querySelectorAll('[data-ricdom-role="tweak-folder"]'));
    expect(folders.map((f) => f.getAttribute('data-ricdom-tweak-key'))).toEqual(['a', 'a.b']);
    expect(folders[0]!.classList.contains('ric-tweak-folder')).toBe(true);
    // leaf 行は従来どおり (folder と同じ属性で取れるが role で区別できる)
    expect(app.querySelector('[data-ricdom-role="tweak-row"][data-ricdom-tweak-key="top"]')).not.toBeNull();
  });
});

// 2.0.0-alpha.54 (設計書 §85.5): 閉じた folder は 6 部品の閉じた中身と同じ。行は初めて開いたときに作り、
// 閉じても文書に残す。閉じている間は行を作らず (get も呼ばない)、本文の箱を島にして閉じたときのまま止める。
// 開閉の順番を変えた確かめと、フォーカスの確かめは実ブラウザの tests/browser/tweakFolderClosed.test.ts。
describe('createUiTweakPanel: 閉じた folder は行を作らない (alpha.54)', () => {
  const mount = async (openFolders: string[] = []) => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const counts = { inner: 0, top: 0 };
    const state = { n: 1 };
    const handle = createApp('#app', state, (s) =>
      tweak
        ? tweak({
            data: { top: s.n, nested: { inner: s.n, deeper: { x: s.n } } },
            keys: {
              topCalc: { get: () => { counts.top += 1; return s.n * 2; } },
              nested: { keys: { calc: { get: () => { counts.inner += 1; return s.n * 10; } } } },
            },
          })
        : null,
    );
    tweak = place(handle, createUiTweakPanel({ openFolders }));
    await flush();
    const value = (key: string) => (app.querySelector(`[data-ricdom-tweak-key="${key}"] input`) as HTMLInputElement | null)?.value ?? null;
    return { app, handle, tweak: tweak!, counts, value };
  };

  it('一度も開いていない folder は行が無く、get も呼ばない (上の段の get は呼ぶ)', async () => {
    const { app, handle, counts, value } = await mount();
    expect(app.querySelector('.ric-tweak-folder__body-inner')!.children.length).toBe(0);
    expect(value('nested.inner')).toBeNull();
    expect(app.querySelector('[data-ricdom-tweak-key="nested.deeper"]')).toBeNull();
    handle.n = 2;
    handle.renderNow();
    expect(counts.inner).toBe(0);
    expect(counts.top).toBeGreaterThan(0);
    expect(value('topCalc')).toBe('4');
  });

  it('開くと今の state で作り、閉じても残る。閉じている間は get を呼ばず、閉じたときの値のまま。開き直すと今の値', async () => {
    const { handle, tweak, counts, value } = await mount();
    handle.n = 2;
    tweak.openFolders = ['nested'];
    await flush();
    expect(value('nested.inner')).toBe('2');
    expect(value('nested.calc')).toBe('20');

    tweak.openFolders = [];
    await flush();
    counts.inner = 0;
    handle.n = 3;
    handle.renderNow();
    expect(counts.inner).toBe(0);
    // 閉じたときのまま (行は文書に残る)
    expect(value('nested.inner')).toBe('2');
    expect(value('nested.calc')).toBe('20');

    tweak.openFolders = ['nested'];
    await flush();
    expect(value('nested.inner')).toBe('3');
    expect(value('nested.calc')).toBe('30');
  });

  it('入れ子: 親が閉じていると、openFolders に入っている子も作らない', async () => {
    const { app, tweak } = await mount(['nested.deeper']);
    expect(app.querySelector('[data-ricdom-tweak-key="nested.deeper"]')).toBeNull();
    tweak.openFolders = ['nested.deeper', 'nested'];
    await flush();
    const header = app.querySelector('[data-ricdom-tweak-key="nested.deeper"] > .ric-tweak-folder__header') as HTMLElement;
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(app.querySelector('[data-ricdom-tweak-key="nested.deeper.x"]')).not.toBeNull();
  });
});

describe('createUiTweakPanel: folder の openFolders / onOpenFoldersChange', () => {
  const NESTED = () => ({ outer: { inner: { deep: 1 } }, other: { x: 1 } });

  it('描くたびに openFolders を渡す: クリックは onOpenFoldersChange(next, path) を呼ぶだけで、渡す値が変わるまで表示は変わらない', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const calls: [string[], string][] = [];
    let open: string[] = ['outer'];
    const data = NESTED();
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, openFolders: open, onOpenFoldersChange: (next, d) => calls.push([next, d.path ?? d.reason]) }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();

    const header = (path: string) => app.querySelector(`[data-ricdom-tweak-key="${path}"] > .ric-tweak-folder__header`) as HTMLElement;
    expect(header('outer').getAttribute('aria-expanded')).toBe('true');
    expect(header('other').getAttribute('aria-expanded')).toBe('false');
    // 入れ子の inner は openFolders に無いので閉じている
    expect(header('outer.inner').getAttribute('aria-expanded')).toBe('false');

    header('other').click();
    await flush();
    expect(calls).toEqual([[['outer', 'other'], 'other']]);
    // アプリが渡す値を変えない限り表示は変わらない
    expect(header('other').getAttribute('aria-expanded')).toBe('false');
    expect(tweak!.openFolders).toEqual(['outer']);

    // 開いている folder のクリックは、その folder の path が抜ける
    header('outer').click();
    await flush();
    expect(calls[1]).toEqual([[], 'outer']);
    expect(header('outer').getAttribute('aria-expanded')).toBe('true');

    // 渡す値を差し替えると反映される。props.openFolders も渡した値になる
    open = ['outer', 'other', 'outer.inner'];
    handle.renderNow();
    expect(header('other').getAttribute('aria-expanded')).toBe('true');
    expect(header('outer.inner').getAttribute('aria-expanded')).toBe('true');
    expect(tweak!.openFolders).toEqual(['outer', 'other', 'outer.inner']);
  });

  it('描くたびに渡す openFolders は、作るときに渡した openFolders より優先される', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, openFolders: [] }) : null));
    tweak = place(handle, createUiTweakPanel({ openFolders: ['nested'] }));
    await flush();
    expect(tweak!.openFolders).toEqual([]);
    expect((app.querySelector('.ric-tweak-folder__header') as HTMLElement).getAttribute('aria-expanded')).toBe('false');
    expect(app.querySelector('.ric-tweak-folder__body')!.hasAttribute('inert')).toBe(true);
  });

  it('描くたびに openFolders を渡していて onOpenFoldersChange が無ければ、クリックしても何も起きない (例外も出ない)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, openFolders: [] }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();
    const header = app.querySelector('.ric-tweak-folder__header') as HTMLElement;
    header.click();
    await flush();
    expect(header.getAttribute('aria-expanded')).toBe('false');
  });

  it('部品が開閉を持つときも onOpenFoldersChange が呼ばれる (createUiAccordion と同じ)', async () => {
    const app = setupApp();
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const onOpenFoldersChange = vi.fn();
    const data = { nested: { inner: 1 } };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data }) : null));
    tweak = place(handle, createUiTweakPanel({ onOpenFoldersChange, openFolders: ['nested'] }));
    await flush();
    const header = app.querySelector('.ric-tweak-folder__header') as HTMLElement;
    expect(header.getAttribute('aria-expanded')).toBe('true');
    header.click();
    await flush();
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(tweak!.openFolders).toEqual([]);
    expect(onOpenFoldersChange.mock.calls).toEqual([[[], { reason: 'user', path: 'nested' }]]);
  });
});
