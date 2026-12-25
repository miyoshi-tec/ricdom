// 文書とサンプルを新しい記法に書き直している間に見つけた 3 件 (設計書 §70.12)。
// どれも「黙って違う動きをする」か「理由のない警告が出る」もの。
//   1. 部品が自分で深い場所に書いて、描き直しも頼んだのに、「was not followed by a redraw」が出る
//      (tweakPanel のフォルダの中の値。alpha.44 でも同じ。この警告そのものは alpha.49 で廃止した)
//   2. 部品が決める既定値 (dialog の open = false など) が、最初の描画まで props に無い
//   3. (2.0.0-alpha.48 で変わった) 開いたのに render の中で描いていない dialog / popup (今の menu) / dropdown (今の popover) は、何も出ないか、空で出ていた。
//      今は、画面に場所の無い部品は描かなくても動く (tests/ui/partsNoPlace.test.ts、設計書 §77)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { captureConsole, type CapturedConsole } from '../_helpers/console.js';
import { flush, flushMicrotasks, setupApp } from '../_helpers/dom.js';

let warn: CapturedConsole;
beforeEach(() => {
  warn = captureConsole('warn');
});
afterEach(() => vi.restoreAllMocks());

describe('部品が深い場所に書いて描き直しを頼んだとき', () => {
  it('tweakPanel のフォルダの中の値を変えると、画面が変わり、警告は出ない', async () => {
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
    expect(warn.messages()).toEqual([]);
  });

  // アプリが深い場所に書いただけのときの警告は、2.0.0-alpha.49 で廃止した (設計書 §79)。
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
    app.dlg.open = false;
    expect(seen).toEqual([]);
    app.dlg.open = true;
    expect(seen).toEqual([[true, { reason: 'api' }]]);
  });
});

describe('登録していない menu と popover を開こうとしたとき', () => {
  it('ほかの部品と同じく、登録していないと 1 回知らせる', () => {
    const error = captureConsole('error');
    const button = document.createElement('button');
    for (const part of [createMenu(['a']), createPopover('x')]) {
      part.openAt(button);
      part.openAt({ x: 1, y: 1 });
      expect(part.open).toBe(false);
    }
    expect(error.messages().map((m) => /a (\w+)\(\) component is not registered/.exec(m)?.[1])).toEqual(['createMenu', 'createPopover']);
  });
});
