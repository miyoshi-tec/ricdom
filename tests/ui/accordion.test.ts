// createUiAccordion (設計書 §3.4 部品契約 + 付録 E a11y)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

const ITEMS = [
  { key: 'a', label: 'タイトル A', children: [{ tag: 'span', children: ['本文 A'] }] },
  { key: 'b', label: 'タイトル B', children: [{ tag: 'span', children: ['本文 B'] }] },
];

describe('createUiAccordion: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない accordion を直接呼ぶと console.error を出し null を返す', () => {
    const acc = createUiAccordion({ items: ITEMS });
    expect(acc()).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createUiAccordion: 構造 / ARIA', () => {
  it('ヘッダは button+aria-expanded+aria-controls、パネルは role=region+aria-labelledby', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    expect(app.querySelector('.ric-accordion')!.getAttribute('data-ricdom-role')).toBe('accordion');
    // UI_ROLE 経由の直書き解消 (docs/API_AUDIT.ja.md 参照)。title は独自の data-ricdom-role を持つ。
    // arrow は uiIcon() 経由で描画されるため data-ricdom-role は常に uiIcon 自身の 'icon' になる
    // (icon.ts が rest 展開後に上書きするため、呼び出し側からは指定できない — 意図どおり)。
    expect(app.querySelector('.ric-accordion__title')!.getAttribute('data-ricdom-role')).toBe('accordion-title');
    expect(app.querySelector('.ric-accordion__arrow')!.getAttribute('data-ricdom-role')).toBe('icon');

    const headers = app.querySelectorAll('.ric-accordion__header');
    expect(headers.length).toBe(2);
    const header = headers[0] as HTMLElement;
    expect(header.tagName).toBe('BUTTON');
    expect(header.getAttribute('aria-expanded')).toBe('false');

    const panel = app.querySelectorAll('.ric-accordion__body')[0] as HTMLElement;
    expect(panel.getAttribute('role')).toBe('region');
    expect(panel.getAttribute('aria-labelledby')).toBe(header.id);
    expect(header.getAttribute('aria-controls')).toBe(panel.id);
  });

  it('閉じたパネルは inert 属性を持ち、開くと外れる (フォーカス・a11y ツリーから除外)', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    const panel = () => app.querySelectorAll('.ric-accordion__body')[0] as HTMLElement;
    // 初期状態: 両方閉じている → inert 属性が付く。role="region" は維持される。
    expect(panel().hasAttribute('inert')).toBe(true);
    expect(panel().hasAttribute('hidden')).toBe(false); // alpha.23 から hidden は付けない
    expect(panel().getAttribute('role')).toBe('region');

    const header = app.querySelectorAll('.ric-accordion__header')[0] as HTMLElement;
    header.click();
    await flush();
    expect(panel().hasAttribute('inert')).toBe(false);
    expect(panel().getAttribute('role')).toBe('region');

    header.click();
    await flush();
    expect(panel().hasAttribute('inert')).toBe(true);
  });

  it('label に VDOM 配列 (アイコン混在) を渡せる', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const items = [{ key: 'x', label: [{ tag: 'b', children: ['★'] }, ' write_file'], children: ['本文'] }];
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items }));
    await flush();
    const titleEl = app.querySelector('.ric-accordion__title')!;
    expect(titleEl.querySelector('b')!.textContent).toBe('★');
    expect(titleEl.textContent).toContain('write_file');
  });
});

describe('createUiAccordion: 開閉 (multi:true 既定)', () => {
  it('ヘッダクリックでトグルし、複数を同時に開ける', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();
    expect(acc!.value).toEqual([]); // 最初の描画で、何も開いていない状態に決まる

    const headers = () => Array.from(app.querySelectorAll('.ric-accordion__header')) as HTMLElement[];
    headers()[0]!.click();
    await flush();
    expect(acc!.value).toEqual(['a']);
    expect(headers()[0]!.getAttribute('aria-expanded')).toBe('true');
    expect(headers()[0]!.className).toContain('ric-accordion__header--open');

    headers()[1]!.click();
    await flush();
    expect(acc!.value).toEqual(['a', 'b']); // multi:true なので a は開いたまま
    expect(headers()[1]!.getAttribute('aria-expanded')).toBe('true');
  });

  it('再クリックで閉じる', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    const header = () => app.querySelector('.ric-accordion__header') as HTMLElement;
    header().click();
    await flush();
    expect(acc!.value).toEqual(['a']);
    header().click();
    await flush();
    expect(acc!.value).toEqual([]);
    expect(header().getAttribute('aria-expanded')).toBe('false');
  });
});

describe('createUiAccordion: 排他モード (multi:false)', () => {
  it('1 つ開くと他が閉じる', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS, multi: false }));
    await flush();

    const headers = () => Array.from(app.querySelectorAll('.ric-accordion__header')) as HTMLElement[];
    headers()[0]!.click();
    await flush();
    expect(acc!.value).toEqual(['a']);

    headers()[1]!.click();
    await flush();
    expect(acc!.value).toEqual(['b']);
    expect(headers()[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(headers()[1]!.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('createUiAccordion: 最初の value', () => {
  it('作るときに value を渡すと、その項目が最初から開いている', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS, value: ['b'] }));
    await flush();
    expect(acc!.value).toEqual(['b']);
    expect(app.querySelectorAll('.ric-accordion__header')[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(app.querySelectorAll('.ric-accordion__header')[1]!.getAttribute('aria-expanded')).toBe('true');
  });

  it('render の外で value を渡すと、開いている項目が変わり、onValueChange(next, { reason: "api" }) が来る', async () => {
    const app = setupApp();
    const calls: unknown[][] = [];
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS, onValueChange: (...a: unknown[]) => calls.push(a) }));
    await flush();

    acc.value = ['a'];
    await flush();
    expect(app.querySelectorAll('.ric-accordion__header')[0]!.getAttribute('aria-expanded')).toBe('true');
    expect(calls).toEqual([[['a'], { reason: 'api' }]]);
  });
});

describe('createUiAccordion: 描くたびに value を渡す (アプリが状態を持つ)', () => {
  it('渡した value が表示を決め、押しても、アプリが value を変えるまで表示は変わらない', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const state = { acc: ['a'] };
    const handle = createApp('#app', state, (s) => (acc ? acc({ value: s.acc, onValueChange: () => {} }) : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    const headers = () => Array.from(app.querySelectorAll('.ric-accordion__header')) as HTMLElement[];
    expect(headers()[0]!.getAttribute('aria-expanded')).toBe('true');
    expect(headers()[1]!.getAttribute('aria-expanded')).toBe('false');
    expect(acc!.value).toEqual([]); // 読めるのは、部品が持っている値

    headers()[1]!.click();
    await flush();
    expect(headers()[1]!.getAttribute('aria-expanded')).toBe('false');
  });

  it('ヘッダクリックで onValueChange(next, key) が来て、multi:true では今の value に key を足した配列になる', async () => {
    const app = setupApp();
    const calls: [string[], string][] = [];
    let acc: ReturnType<typeof createUiAccordion>;
    const state: { acc: string[] } = { acc: ['a'] };
    const handle = createApp('#app', state, (s) =>
      acc
        ? acc({
            value: s.acc,
            onValueChange: (next, d) => calls.push([next, d.key ?? d.reason]),
          })
        : null,
    );
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    const headers = () => Array.from(app.querySelectorAll('.ric-accordion__header')) as HTMLElement[];
    headers()[1]!.click();
    await flush();

    expect(calls.length).toBe(1);
    expect(calls[0]![1]).toBe('b');
    expect(calls[0]![0]).toEqual(['a', 'b']); // a はそのまま、b が足される

    // アプリが代入すれば表示に反映される (state ではなく、reactive proxy である handle に代入する)
    handle.acc = calls[0]![0];
    await flush();
    expect(headers()[1]!.getAttribute('aria-expanded')).toBe('true');
  });

  it('開いている項目を押すと、next からその key が抜ける', async () => {
    const app = setupApp();
    const calls: [string[], string][] = [];
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', { acc: ['a', 'b'] }, (s) => (acc ? acc({ value: s.acc, onValueChange: (next, d) => calls.push([next, d.key ?? d.reason]) }) : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    (app.querySelectorAll('.ric-accordion__header')[0] as HTMLElement).click();
    await flush();
    expect(calls).toEqual([[['b'], 'a']]);
  });

  it('multi:false の next は、押した項目の key だけになる', async () => {
    const app = setupApp();
    const calls: string[][] = [];
    let acc: ReturnType<typeof createUiAccordion>;
    const state = { acc: ['a'] };
    const handle = createApp('#app', state, (s) =>
      acc
        ? acc({
            multi: false,
            value: s.acc,
            onValueChange: (next) => calls.push(next),
          })
        : null,
    );
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    const headers = () => Array.from(app.querySelectorAll('.ric-accordion__header')) as HTMLElement[];
    headers()[1]!.click(); // b を開く → a は排他で閉じるはず
    await flush();

    expect(calls[0]).toEqual(['b']);
  });

  it('onValueChange 未指定なら何も起きない', async () => {
    const app = setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const state: { acc: string[] } = { acc: [] };
    const handle = createApp('#app', state, (s) => (acc ? acc({ value: s.acc }) : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();

    const header = () => app.querySelectorAll('.ric-accordion__header')[0] as HTMLElement;
    expect(() => header().click()).not.toThrow();
    await flush();
    expect(header().getAttribute('aria-expanded')).toBe('false'); // 何も変わらない
  });
});

describe('createUiAccordion: 部品が開閉を持つときの onValueChange', () => {
  it('部品が状態を持つときも呼ばれ、表示も変わる', async () => {
    const app = setupApp();
    const calls: [string[], string][] = [];
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS, value: ['a'], onValueChange: (next, d) => calls.push([next, d.key ?? d.reason]) }));
    await flush();
    (app.querySelectorAll('.ric-accordion__header')[1] as HTMLElement).click();
    await flush();
    expect(calls).toEqual([[['a', 'b'], 'b']]);
    expect(app.querySelectorAll('.ric-accordion__header')[1]!.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('createUiAccordion: dispose', () => {
  it('unmount 後は再度呼んでも描画されない', async () => {
    setupApp();
    let acc: ReturnType<typeof createUiAccordion>;
    const handle = createApp('#app', {}, () => (acc ? acc() : null));
    acc = place(handle, createUiAccordion({ items: ITEMS }));
    await flush();
    handle.unmount();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(acc!()).toBeNull();
    errorSpy.mockRestore();
  });
});

describe('createUiAccordion: items の label に関数', () => {
  it('children と同じに、描くときに state を渡して呼ぶ (2.0.0-alpha.56。言語の切り替えで items ごと関数にしなくてよい)', () => {
    const app = setupApp();
    const handle = createApp(
      '#app',
      { lang: 'en', part: createUiAccordion({ items: [{ key: 'a', label: (s: any) => (s.lang === 'ja' ? '設定' : 'Settings') }, { key: 'b', label: () => ['B', { tag: 'b', children: ['!'] }] }] }) },
      (s) => s.part(),
    );
    const labels = (): string[] => [...app.querySelectorAll('.ric-accordion__title')].map((el) => el.textContent!);
    expect(labels()).toEqual(['Settings', 'B!']);
    handle.lang = 'ja';
    handle.renderNow();
    expect(labels()).toEqual(['設定', 'B!']);
  });
});
