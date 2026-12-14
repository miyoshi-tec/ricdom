// 文書とサンプルを新しい記法に書き直している間に見つけた 3 件 (設計書 §70.12)。
// どれも「黙って違う動きをする」か「理由のない警告が出る」もの。
//   1. 部品が自分で深い場所に書いて、描き直しも頼んだのに、「was not followed by a redraw」が出る
//      (tweakPanel のフォルダの中の値。alpha.44 でも同じ)
//   2. 部品が決める既定値 (dialog の open = false など) が、最初の描画まで props に無い
//   3. (2.0.0-alpha.48 で変わった) 開いたのに render の中で描いていない dialog / popup (今の menu) / dropdown (今の popover) は、何も出ないか、空で出ていた。
//      今は、画面に場所の無い部品は描かなくても動く (tests/ui/partsNoPlace.test.ts、設計書 §77)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { flush, flushMicrotasks, setupApp } from '../_helpers/dom.js';

let warn: ReturnType<typeof vi.spyOn>;
const warnings = (): string[] => warn.mock.calls.map((c) => String(c[0]));
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('部品が深い場所に書いて描き直しを頼んだとき、発火忘れの警告は出ない', () => {
  it('tweakPanel のフォルダの中の値を変えても、警告が出ない (画面は変わる)', async () => {
    const root = setupApp();
    const app = createApp(
      '#app',
      { params: { top: 1, border: { on: true } }, panel: createUiTweakPanel({ data: (s) => s.params, openFolders: ['border'] }) },
      (s) => [s.panel(), { tag: 'output', children: [JSON.stringify(s.params)] }],
    );
    await flush();
    const box = root.querySelector<HTMLInputElement>('[data-ricdom-tweak-key="border.on"] input')!;
    box.click();
    await flushMicrotasks();
    await flush();
    expect(app.params.border.on).toBe(false);
    expect(root.querySelector('output')!.textContent).toBe('{"top":1,"border":{"on":false}}');
    expect(warnings().filter((w) => w.includes('was not followed by a redraw'))).toEqual([]);
  });

  it('アプリが深い場所に書いただけのとき (描き直しを頼んでいない) は、今までどおり警告が出る', async () => {
    setupApp();
    const app = createApp('#app', { params: { border: { on: true } } }, (s) => String(s.params.border.on));
    app.params.border.on = false;
    await flushMicrotasks();
    expect(warnings().filter((w) => w.includes('was not followed by a redraw'))).toHaveLength(1);
  });
});

describe('部品が決める既定値は、作った時から props にある', () => {
  it('dialog の open、accordion の value、splitter の open と size、tweakPanel の openFolders', () => {
    expect(createDialog().open).toBe(false);
    expect(createUiAccordion({ items: [] }).value).toEqual([]);
    expect(createUiSplitter().open).toBe(true);
    expect(createUiSplitter().size).toBe(240);
    expect(createUiTweakPanel({ data: {} }).openFolders).toEqual([]);
  });

  it('渡した値は、既定で上書きされない', () => {
    expect(createDialog({ open: true }).open).toBe(true);
    expect({ ...createUiSplitter({ open: false, size: 300 }) }).toMatchObject({ open: false, size: 300 });
    expect(createUiAccordion({ items: [], value: ['a'] }).value).toEqual(['a']);
  });

  it('最初の描画より前に読んでも、既定値が読める (render の中で、描く前に読む形)', () => {
    setupApp();
    const seen: unknown[] = [];
    createApp('#app', { split: createUiSplitter({ side: 'side' }, 'main') }, (s) => {
      seen.push(s.split.open, s.split.size);
      return s.split();
    });
    expect(seen.slice(0, 2)).toEqual([true, 240]);
  });

  it('tabs の value は先頭の項目。項目が配列なら、作った時から読める (関数のときは changeDetail.test.ts)', () => {
    setupApp();
    const tabs = createUiTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] });
    expect(tabs.value).toBe('a');
    createApp('#app', { tabs }, (s) => s.tabs());
    expect(tabs.value).toBe('a');
  });

  it('既定と同じ値を render の外で渡しても、変わっていないので onXChange は呼ばれない', () => {
    setupApp();
    const seen: unknown[][] = [];
    const app = createApp('#app', { dlg: createDialog({ onOpenChange: (...a: unknown[]) => seen.push(a) }, 'x') }, (s) => s.dlg());
    app.dlg({ open: false });
    expect(seen).toEqual([]);
    app.dlg({ open: true });
    expect(seen).toEqual([[true, { reason: 'api' }]]);
  });
});
