// onXChange(next, detail): 2 番目の引数は、どの部品でも同じ形のオブジェクト (設計書 §70.13)。
//   detail.reason  何が変えたか。アプリのコード (s.x({ … })) なら 'api'。利用者の操作なら 'user'。
//                  dialog は閉じ方が何通りもあるので、'user' の代わりに使ったものの名前
//                  ('close-button' / 'escape' / 'overlay')。開くのはアプリのコード (s.dlg.open = true) なので 'api'
//                  (2.0.0-alpha.47 までの 'trigger' は、trigger の廃止で無くなった。設計書 §77)
//   detail.key     accordion: 押された項目の key (利用者の操作のときだけ)
//   detail.path    tweakPanel: 押されたフォルダの path (利用者の操作のときだけ)
// 前は 2 番目の引数が文字列で、部品ごとに意味が違った (dialog は理由、accordion は key、tweakPanel は path、
// アプリが変えたときは 'api')。key が 'api' の項目は、アプリが変えたときと区別できなかった。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { uiButton } from '../../src/ui/button.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createPopover } from '../../src/ui/popover.js';
import { createMenu } from '../../src/ui/menu.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { dialogOpened, flush, pressKey, setupApp } from '../_helpers/dom.js';

// 後片付け: 作ったアプリは、テストの終わりに unmount する。
// 2.0.0-alpha.52 までは、閉じる途中の dialog / menu が 700ms 後のタイマー (ANIMATION_FALLBACK_MS) で描き直しを頼み、
// テストがそれより先に終わると、jsdom が片付いたあとでタイマーが動いて「requestAnimationFrame is not defined」が
// 後から出た (2026-12-11 の CI)。alpha.53 でタイマーは無くなったが、作ったアプリを片付ける決まりとして残す。
const mounted: { unmount: () => void }[] = [];
const mount = ((...args: Parameters<typeof createApp>) => {
  const app = createApp(...args);
  mounted.push(app);
  return app;
}) as typeof createApp;
afterEach(() => {
  for (const app of mounted.splice(0)) app.unmount();
  vi.restoreAllMocks();
});

const ITEMS = [{ key: 'a', label: 'A', children: 'body a' }, { key: 'api', label: 'API', children: 'body api' }];
const press = (el: Element | null | undefined): void => {
  if (!el) throw new Error('押す要素が無い');
  (el as HTMLElement).click();
};

describe("アプリのコードが変えたとき: どの部品でも detail は { reason: 'api' }", () => {
  it('dialog / menu / popover / tabs / accordion / splitter / tweakPanel / mdEditor', async () => {
    setupApp();
    const seen: unknown[][] = [];
    const on = (name: string) => (...a: unknown[]) => seen.push([name, ...a]);
    const app = mount(
      '#app',
      {
        params: { f: { x: 1 } },
        dlg: createDialog({ onOpenChange: on('dlg') }, 'b'),
        menu: createMenu({ onOpenChange: on('menu') }, 'i'),
        pop: createPopover({ onOpenChange: on('pop') }, 'b'),
        tabs: createUiTabs({ items: ITEMS, onValueChange: on('tabs') }),
        acc: createUiAccordion({ items: ITEMS, onValueChange: on('acc') }),
        split: createUiSplitter({ side: 's', onSizeChange: on('size'), onOpenChange: on('split') }, 'm'),
        panel: createUiTweakPanel({ data: (s) => s.params, onOpenFoldersChange: on('panel') }),
        md: createUiMdEditor({ onValueChange: on('md') }),
      },
      // dialog・menu・popover は画面に場所が無いので render では呼ばない (2.0.0-alpha.48)
      (s) => [s.tabs(), s.acc(), s.split(), s.panel(), s.md()],
    );
    await flush();
    app.dlg.open = true;
    // menu と popover は開く場所が要るので、openAt で開く (openAt は利用者の操作と同じ扱いで 'user')。
    // アプリのコードで閉じる (open = false) と 'api'
    app.menu.openAt({ x: 1, y: 1 });
    await flush();
    app.menu.open = false;
    app.pop.openAt({ x: 1, y: 1 });
    app.pop.open = false;
    app.tabs.value = 'api';
    app.acc.value = ['a'];
    app.split.size = 300;
    app.split.open = false;
    app.panel.openFolders = ['f'];
    app.md.value = '# a';
    expect(seen).toEqual([
      ['dlg', true, { reason: 'api' }],
      ['menu', true, { reason: 'user' }],
      ['menu', false, { reason: 'api' }],
      ['pop', true, { reason: 'user' }],
      ['pop', false, { reason: 'api' }],
      ['tabs', 'api', { reason: 'api' }],
      ['acc', ['a'], { reason: 'api' }],
      ['size', 300, { reason: 'api' }],
      ['split', false, { reason: 'api' }],
      ['panel', ['f'], { reason: 'api' }],
      ['md', '# a', { reason: 'api' }],
    ]);
  });
});

describe("利用者の操作のとき: reason は 'user'。どの項目かは、名前の付いた欄で渡す", () => {
  it("tabs: { reason: 'user' }", async () => {
    const root = setupApp();
    const onValueChange = vi.fn();
    mount('#app', { tabs: createUiTabs({ items: ITEMS, onValueChange }) }, (s) => s.tabs());
    await flush();
    press(root.querySelectorAll('[role="tab"]')[1]);
    expect(onValueChange.mock.calls).toEqual([['api', { reason: 'user' }]]);
  });

  it("accordion: { reason: 'user', key }。key が 'api' の項目も、アプリが変えたときと区別できる", async () => {
    const root = setupApp();
    const onValueChange = vi.fn();
    const app = mount('#app', { acc: createUiAccordion({ items: ITEMS, multi: true, onValueChange }) }, (s) => s.acc());
    await flush();
    press(root.querySelectorAll('.ric-accordion__header')[1]); // key が 'api' の項目
    app.acc.value = [];
    expect(onValueChange.mock.calls).toEqual([
      [['api'], { reason: 'user', key: 'api' }],
      [[], { reason: 'api' }],
    ]);
  });

  it("tweakPanel: { reason: 'user', path }", async () => {
    const root = setupApp();
    const onOpenFoldersChange = vi.fn();
    mount('#app', { params: { f: { x: 1 } }, panel: createUiTweakPanel({ data: (s) => s.params, onOpenFoldersChange }) }, (s) => s.panel());
    await flush();
    press(root.querySelector('.ric-tweak-folder__header'));
    expect(onOpenFoldersChange.mock.calls).toEqual([[['f'], { reason: 'user', path: 'f' }]]);
  });

  it("splitter: 矢印キーで大きさを変える → { reason: 'user' }", async () => {
    const root = setupApp();
    const onSizeChange = vi.fn();
    mount('#app', { split: createUiSplitter({ side: 's', size: 200, onSizeChange }, 'm') }, (s) => s.split());
    await flush();
    pressKey(root.querySelector('[role="separator"]')!, 'ArrowRight');
    expect(onSizeChange.mock.calls).toEqual([[210, { reason: 'user' }]]);
  });

  it("menu: アプリの開くボタンから openAt で開く・Escape で閉じる → { reason: 'user' }", async () => {
    const root = setupApp();
    const onOpenChange = vi.fn();
    mount('#app', { menu: createMenu({ onOpenChange }, 'item') }, (s) => uiButton({ class: 'opener', onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget) }, 'M'));
    await flush();
    press(root.querySelector('.opener'));
    await flush();
    pressKey(document, 'Escape');
    expect(onOpenChange.mock.calls).toEqual([
      [true, { reason: 'user' }],
      [false, { reason: 'user' }],
    ]);
  });

  it('menu: open: true で作っても開かない (開く場所が無い)。onOpenChange も来ない', async () => {
    setupApp();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onOpenChange = vi.fn();
    const app = mount('#app', { menu: createMenu({ open: true, onOpenChange }, 'item') }, () => null);
    await flush();
    expect(app.menu.open).toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe('dialog: reason は、使ったものの名前', () => {
  it("アプリのボタンで s.dlg.open = true → 'api'。Escape → 'escape'", async () => {
    const root = setupApp();
    const onOpenChange = vi.fn();
    mount('#app', { dlg: createDialog({ onOpenChange }, 'body') }, (s) => uiButton({ class: 'opener', onclick: () => { s.dlg.open = true; } }, 'Open'));
    await flush();
    press(root.querySelector('.opener'));
    await dialogOpened();
    pressKey(document, 'Escape');
    expect(onOpenChange.mock.calls).toEqual([
      [true, { reason: 'api' }],
      [false, { reason: 'escape' }],
    ]);
  });

  it("幕 → 'overlay'。✕ → 'close-button'", async () => {
    setupApp();
    const onOpenChange = vi.fn();
    const app = mount('#app', { dlg: createDialog({ open: true, onOpenChange }, 'body') }, () => null);
    await dialogOpened();
    press(document.querySelector('.ric-dialog__overlay'));
    app.dlg.open = true;
    await dialogOpened();
    press(document.querySelector('.ric-dialog__close'));
    expect(onOpenChange.mock.calls).toEqual([
      [false, { reason: 'overlay' }],
      [true, { reason: 'api' }],
      [false, { reason: 'close-button' }],
    ]);
  });
});

describe('tabs の value は、項目が配列なら、作った時から先頭の項目', () => {
  it('value を渡さなければ、props.value は先頭の項目の key', () => {
    expect(createUiTabs({ items: ITEMS }).value).toBe('a');
  });

  it('value を渡せば、それが残る', () => {
    expect(createUiTabs({ items: ITEMS, value: 'api' }).value).toBe('api');
  });

  it('項目が関数のときは、state が無いと決められない。最初の描画で決まる', () => {
    setupApp();
    const tabs = createUiTabs({ items: () => ITEMS });
    expect(tabs.value).toBeUndefined();
    mount('#app', { tabs }, (s) => s.tabs());
    expect(tabs.value).toBe('a');
  });

  it('項目が空のときは undefined のまま。あとで項目を渡すと、描いたときに決まる', () => {
    setupApp();
    const tabs = createUiTabs({ items: [] });
    expect(tabs.value).toBeUndefined();
    const app = mount('#app', { tabs }, (s) => s.tabs());
    app.tabs.items = ITEMS;
    app.renderNow();
    expect(tabs.value).toBe('a');
  });
});
