// createUiTabs (設計書 §3.4 部品契約 + 付録 E a11y)
// 矢印キー移動で実フォーカスが動くことの確認は jsdom のフォーカス/レイアウト非対応のため
// tests/browser/uiTabs.test.ts (実ブラウザ) で検証する。ここでは構造・ARIA・
// value の持ち方・roving tabindex の状態・登録忘れの検知を確認する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

const ITEMS = [
  { key: 'a', label: 'A', children: [{ tag: 'span', children: ['content-a'] }] },
  { key: 'b', label: 'B', children: [{ tag: 'span', children: ['content-b'] }] },
  { key: 'c', label: 'C', children: [{ tag: 'span', children: ['content-c'] }] },
];

describe('createUiTabs: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない tabs を直接呼ぶと console.error を出し null を返す', () => {
    const tabs = createUiTabs({ items: ITEMS });
    expect(tabs()).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createUiTabs: 構造 / ARIA', () => {
  it('role=tablist/tab/tabpanel + aria-selected + roving tabindex', async () => {
    const app = setupApp();
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: ITEMS }));
    await flush();

    expect(app.querySelector('[role="tablist"]')).not.toBeNull();
    expect(app.querySelector('.ric-tabs__bar')).not.toBeNull();
    const tabEls = Array.from(app.querySelectorAll('[role="tab"]')) as HTMLElement[];
    expect(tabEls.length).toBe(3);
    expect(tabEls[0]!.getAttribute('aria-selected')).toBe('true'); // 既定で先頭
    expect(tabEls[0]!.getAttribute('tabindex')).toBe('0');
    expect(tabEls[1]!.getAttribute('aria-selected')).toBe('false');
    expect(tabEls[1]!.getAttribute('tabindex')).toBe('-1');

    const panel = app.querySelector('[role="tabpanel"]')!;
    expect(panel.getAttribute('aria-labelledby')).toBe(tabEls[0]!.id);
    expect(tabEls[0]!.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.textContent).toBe('content-a');
  });

  it('variant:"pill" で ric-tabs--pill クラスが付く', async () => {
    const app = setupApp();
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: ITEMS, variant: 'pill' }));
    await flush();
    expect(app.querySelector('.ric-tabs')!.className).toContain('ric-tabs--pill');
  });
});

describe('createUiTabs: 部品が選択を持つ', () => {
  it('クリックでアクティブが切り替わり、roving tabindex が移動する', async () => {
    const app = setupApp();
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: ITEMS }));
    await flush();

    (Array.from(app.querySelectorAll('[role="tab"]'))[1] as HTMLElement).click();
    await flush();

    const tabEls = Array.from(app.querySelectorAll('[role="tab"]')) as HTMLElement[];
    expect(tabEls[1]!.getAttribute('aria-selected')).toBe('true');
    expect(tabEls[1]!.getAttribute('tabindex')).toBe('0');
    expect(tabEls[0]!.getAttribute('tabindex')).toBe('-1');
    expect(app.querySelector('[role="tabpanel"]')!.textContent).toBe('content-b');
    expect(tabs!.value).toBe('b');
  });

  it('作るときに value を渡すと、そのタブが最初から選ばれている', async () => {
    const app = setupApp();
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: ITEMS, value: 'c' }));
    await flush();
    expect(app.querySelector('[role="tabpanel"]')!.textContent).toBe('content-c');
    expect(tabs.value).toBe('c');
  });

  it('矢印キー (ArrowRight/Home/End) でアクティブが切り替わる (フォーカス移動自体は実ブラウザで検証)', async () => {
    const app = setupApp();
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: ITEMS }));
    await flush();

    const firstTab = () => app.querySelectorAll('[role="tab"]')[0] as HTMLElement;
    firstTab().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await flush();
    expect(tabs!.value).toBe('b');

    const activeTab = () => app.querySelector('[aria-selected="true"]') as HTMLElement;
    activeTab().dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await flush();
    expect(tabs!.value).toBe('c');

    activeTab().dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await flush();
    expect(tabs!.value).toBe('a');
  });

  it('描いたあとに items の配列からそのタブを消し、描き直す前にキーを押しても、何も選ばない', () => {
    const app = setupApp();
    const items = [...ITEMS];
    const chosen: string[] = [];
    createApp('#app', { tabs: createUiTabs({ items, onValueChange: (key) => chosen.push(key) }) }, (s) => s.tabs());
    const first = app.querySelectorAll('[role="tab"]')[0]!;
    const errors: unknown[] = [];
    const onError = (ev: ErrorEvent): void => void errors.push(ev.message);
    window.addEventListener('error', onError);
    for (const left of [ITEMS.slice(1), []]) {
      items.splice(0, items.length, ...left);
      for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) first.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }
    window.removeEventListener('error', onError);
    expect({ errors, chosen }).toEqual({ errors: [], chosen: [] });
  });
});

describe('createUiTabs: 描くたびに value を渡す (アプリが状態を持つ)', () => {
  it('value で表示が決まり、選択は onValueChange 経由でのみ反映される', async () => {
    const app = setupApp();
    const changes: string[] = [];
    let tabs: ReturnType<typeof createUiTabs>;
    const state = { tab: 'a' };
    const handle = createApp('#app', state, (s) =>
      tabs
        ? tabs({
            value: s.tab,
            onValueChange: (k) => {
              changes.push(k);
            },
          })
        : null,
    );
    tabs = place(handle, createUiTabs({ items: ITEMS }));
    await flush();

    (Array.from(app.querySelectorAll('[role="tab"]'))[1] as HTMLElement).click();
    await flush();
    expect(changes).toEqual(['b']);
    // アプリが value を変えない限り表示は変わらない
    expect(app.querySelector('[role="tabpanel"]')!.textContent).toBe('content-a');

    handle.tab = 'b';
    await flush();
    expect(app.querySelector('[role="tabpanel"]')!.textContent).toBe('content-b');
  });
});

describe('createUiTabs: dispose', () => {
  it('unmount 後は再度呼んでも描画されない', async () => {
    setupApp();
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: ITEMS }));
    await flush();
    handle.unmount();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(tabs!()).toBeNull();
    errorSpy.mockRestore();
  });
});

describe('createUiTabs: パネル無しモード (2.0.0-alpha.2、v1 parity — セグメントコントロール用途)', () => {
  const PANEL_LESS_ITEMS = [
    { key: 'a', label: 'A' },
    { key: 'b', label: 'B' },
    { key: 'c', label: 'C' },
  ];

  it('全 item に children が無ければ tabpanel を描かず、aria-controls も省略する', async () => {
    const app = setupApp();
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: PANEL_LESS_ITEMS }));
    await flush();

    expect(app.querySelector('[role="tabpanel"]')).toBeNull();
    const firstTab = app.querySelector('[role="tab"]')!;
    expect(firstTab.hasAttribute('aria-controls')).toBe(false);
  });

  it('1 つでも children があれば従来どおり tabpanel を描く', async () => {
    const app = setupApp();
    const mixedItems = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B', children: [{ tag: 'span', children: ['content-b'] }] }];
    let tabs: ReturnType<typeof createUiTabs>;
    const handle = createApp('#app', {}, () => (tabs ? tabs() : null));
    tabs = place(handle, createUiTabs({ items: mixedItems, value: 'b' }));
    await flush();

    expect(app.querySelector('[role="tabpanel"]')).not.toBeNull();
    const firstTab = app.querySelector('[role="tab"]')!;
    expect(firstTab.hasAttribute('aria-controls')).toBe(true);
  });
});

describe('createUiTabs: items の label に関数', () => {
  it('children と同じに、描くときに state を渡して呼ぶ (2.0.0-alpha.56。言語の切り替えで items ごと関数にしなくてよい)', () => {
    const app = setupApp();
    const handle = createApp(
      '#app',
      { lang: 'en', part: createUiTabs({ items: [{ key: 'a', label: (s: any) => (s.lang === 'ja' ? '設定' : 'Settings') }, { key: 'b', label: () => ['B', { tag: 'b', children: ['!'] }] }] }) },
      (s) => s.part(),
    );
    const labels = (): string[] => [...app.querySelectorAll('.ric-tabs__tab')].map((el) => el.textContent!);
    expect(labels()).toEqual(['Settings', 'B!']);
    handle.lang = 'ja';
    handle.renderNow();
    expect(labels()).toEqual(['設定', 'B!']);
  });
});
