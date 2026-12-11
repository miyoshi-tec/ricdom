// 文書とサンプルを新しい記法に書き直している間に見つけた 3 件 (設計書 §70.12)。
// どれも「黙って違う動きをする」か「理由のない警告が出る」もの。
//   1. 部品が自分で深い場所に書いて、描き直しも頼んだのに、「was not followed by a redraw」が出る
//      (tweakPanel のフォルダの中の値。alpha.44 でも同じ)
//   2. 部品が決める既定値 (dialog の open = false など) が、最初の描画まで props に無い
//   3. 開いたのに render の中で描いていない dialog / popup / dropdown は、何も出ないか、空で出る
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createAccordion } from '../../src/ui/accordion.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createDropdown } from '../../src/ui/dropdown.js';
import { createPopup } from '../../src/ui/popup.js';
import { createSplitter } from '../../src/ui/splitter.js';
import { createTabs } from '../../src/ui/tabs.js';
import { createTweakPanel } from '../../src/ui/tweakPanel.js';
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
      { params: { top: 1, border: { on: true } }, panel: createTweakPanel({ data: (s) => s.params, openFolders: ['border'] }) },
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
    expect(createDialog().props.open).toBe(false);
    expect(createAccordion({ items: [] }).props.value).toEqual([]);
    expect(createSplitter().props.open).toBe(true);
    expect(createSplitter().props.size).toBe(240);
    expect(createTweakPanel({ data: {} }).props.openFolders).toEqual([]);
  });

  it('渡した値は、既定で上書きされない', () => {
    expect(createDialog({ open: true }).props.open).toBe(true);
    expect(createSplitter({ open: false, size: 300 }).props).toMatchObject({ open: false, size: 300 });
    expect(createAccordion({ items: [], value: ['a'] }).props.value).toEqual(['a']);
  });

  it('最初の描画より前に読んでも、既定値が読める (render の中で、描く前に読む形)', () => {
    setupApp();
    const seen: unknown[] = [];
    createApp('#app', { split: createSplitter({ side: 'side' }, 'main') }, (s) => {
      seen.push(s.split.props.open, s.split.props.size);
      return s.split();
    });
    expect(seen.slice(0, 2)).toEqual([true, 240]);
  });

  it('tabs の value は先頭の項目。項目が配列なら、作った時から読める (関数のときは changeDetail.test.ts)', () => {
    setupApp();
    const tabs = createTabs({ items: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] });
    expect(tabs.props.value).toBe('a');
    createApp('#app', { tabs }, (s) => s.tabs());
    expect(tabs.props.value).toBe('a');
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

describe('開いたのに render の中で描いていない部品は、開発時に知らせる', () => {
  it('dialog: 描いていないと何も出ない → 警告 (1 回だけ)', async () => {
    setupApp();
    const app = createApp('#app', { dlg: createDialog({ title: 't' }, 'body') }, () => 'no dialog here');
    await flush();
    app.dlg({ open: true });
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    const told = warnings().filter((w) => w.includes('render does not draw it'));
    expect(told).toHaveLength(1);
    expect(told[0]).toContain('createDialog');
    app.renderNow();
    app.renderNow();
    expect(warnings().filter((w) => w.includes('render does not draw it'))).toHaveLength(1);
  });

  it('popup と dropdown も同じ (開くのを待ったままになる)', async () => {
    setupApp();
    const app = createApp('#app', { menu: createPopup({ trigger: 'M' }, 'item'), dd: createDropdown({ trigger: 'D' }, 'body') }, () => 'nothing');
    await flush();
    app.menu({ open: true });
    await flush();
    app.dd({ open: true });
    await flush();
    const told = warnings().filter((w) => w.includes('render does not draw it'));
    expect(told.filter((w) => w.includes('createPopup'))).toHaveLength(1);
    expect(told.filter((w) => w.includes('createDropdown'))).toHaveLength(1);
  });

  it('popup: 描いていないのに openAt() で開くと、中身が空で出る → 警告', async () => {
    setupApp();
    const app = createApp('#app', { menu: createPopup('item') }, () => 'nothing');
    await flush();
    app.menu.openAt({ x: 10, y: 10 });
    await flush();
    expect(warnings().filter((w) => w.includes('render does not draw it') && w.includes('createPopup'))).toHaveLength(1);
  });

  it('dialog: 開いている間だけ描く書き方 (s.show ? s.dlg() : null) は、閉じられなくなる → 警告', async () => {
    setupApp();
    const app = createApp(
      '#app',
      { show: false, dlg: createDialog({ title: 't', open: (s) => s.show, onOpenChange: (next: boolean) => { app.show = next; } }, 'body') },
      (s) => ['x', s.show ? s.dlg() : null],
    );
    app.show = true;
    await flush();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(warnings().filter((w) => w.includes('render does not draw it'))).toEqual([]);
    app.show = false; // 描くのをやめた: 閉じる処理が始まらず、画面に残る
    await flush();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(warnings().filter((w) => w.includes('render does not draw it') && w.includes('createDialog'))).toHaveLength(1);
  });

  it('描いている部品は、開いても閉じても警告が出ない', async () => {
    setupApp();
    const app = createApp(
      '#app',
      { dlg: createDialog({ title: 't' }, 'body'), menu: createPopup({ trigger: 'M' }, 'item'), dd: createDropdown({ trigger: 'D' }, 'body') },
      (s) => [s.dlg(), s.menu(), s.dd()],
    );
    await flush();
    app.dlg({ open: true });
    await flush();
    app.dlg({ open: false });
    await flush();
    app.menu({ open: true });
    await flush();
    app.dd({ open: true });
    await flush();
    expect(warnings().filter((w) => w.includes('render does not draw it'))).toEqual([]);
  });

  it('閉じている部品は、描いていなくても警告が出ない (別の画面にある部品)', async () => {
    setupApp();
    const app = createApp('#app', { page: 1, dlg: createDialog({ title: 't' }, 'body') }, (s) => (s.page === 2 ? s.dlg() : 'page 1'));
    await flush();
    app.page = 3;
    await flush();
    expect(warnings().filter((w) => w.includes('render does not draw it'))).toEqual([]);
  });
});
