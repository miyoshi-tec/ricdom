// 前の版にあって、今は公開口に無い名前。うっかり戻したり、別名として残したりしないように、1 か所で見る
// (今ある名前は tests/publicExports.test.ts と tests/ui/partsNoPlace.test.ts、tests/ui/partNames.test.ts)。
//
// 名前ではなく、使い方として無くなったものは、それぞれの場所で見る:
//   - app.use (部品の登録は state に置くことだけ)          → tests/refsPartsUnmount.test.ts
//   - createApp の options の setup (知らない名前として知らせる) → tests/createAppOptions.test.ts
//   - 部品の指定 trigger・defaultOpen など (知らない名前として知らせる) → tests/ui/partProps.test.ts、tests/ui/partsNoPlace.test.ts
import { describe, expect, it } from 'vitest';
import * as coreEntry from '../src/index.js';
import * as mdEditorEntry from '../src/mdEditor/index.js';
import * as uiEntry from '../src/ui/index.js';

describe('公開口から外した名前', () => {
  // [外した名前, 今の書き方]
  const GONE_FROM_UI: [string, string][] = [
    // 2.0.0-alpha.48 (設計書 §77): 専用の部品をやめた。renderNow のあと refs の要素に focus() するか、autofocus を付ける
    ['createFocusWhen', 'app.renderNow(); app.refs.get(name)?.focus()'],
    // 2.0.0-alpha.48: 画面に場所の無い部品は create…、その場所に出る部品は createUi…
    ['createPopup', 'createMenu'],
    ['createDropdown', 'createPopover'],
    ['createTabs', 'createUiTabs'],
    ['createAccordion', 'createUiAccordion'],
    ['createCollapseBox', 'createUiCollapseBox'],
    ['createSplitter', 'createUiSplitter'],
    ['createScrollPane', 'createUiScrollPane'],
    ['createTweakPanel', 'createUiTweakPanel'],
    ['createTooltip', 'createUiTooltip'],
    // 2.0.0-alpha.57 (設計書 §89): 使っているアプリが無く、中身は ricdom/ui.css と同じだった
    ['buildStylesheet', 'ricdom/ui.css を読む。別の文書に入れるなら injectStyles(doc)'],
    // 2.0.0-alpha.57: 調整パネルの中だけの判断。欄の種類は keys で指定できる
    ['inferTweakType', 'keys: { x: { type } }'],
  ];

  it.each(GONE_FROM_UI)('ricdom/ui は %s を出さない (今は %s)', (name) => {
    expect(name in uiEntry).toBe(false);
  });

  it('ricdom は createNoopApp を出さない (createApp が失敗したときに返す物としては残っている。tests/noopApp.test.ts)', () => {
    expect('createNoopApp' in coreEntry).toBe(false);
  });

  it('ricdom/md-editor は createMdEditor を出さない (今は createUiMdEditor)', () => {
    expect('createMdEditor' in mdEditorEntry).toBe(false);
  });
});
