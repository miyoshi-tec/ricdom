// onXChange(next, detail): 2 番目の引数は、どの部品でも同じ形のオブジェクト (設計書 §70.13)。
//   detail.reason  何が変えたか。アプリのコード (s.x({ … })) なら 'api'。利用者の操作なら 'user'。
//                  dialog は閉じ方・開き方が何通りもあるので、'user' の代わりに使ったものの名前
//                  ('trigger' / 'close-button' / 'escape' / 'overlay')
//   detail.key     accordion: 押された項目の key (利用者の操作のときだけ)
//   detail.path    tweakPanel: 押されたフォルダの path (利用者の操作のときだけ)
// 前は 2 番目の引数が文字列で、部品ごとに意味が違った (dialog は理由、accordion は key、tweakPanel は path、
// アプリが変えたときは 'api')。key が 'api' の項目は、アプリが変えたときと区別できなかった。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createAccordion } from '../../src/ui/accordion.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createDropdown } from '../../src/ui/dropdown.js';
import { createPopup } from '../../src/ui/popup.js';
import { createSplitter } from '../../src/ui/splitter.js';
import { createTabs } from '../../src/ui/tabs.js';
import { createTweakPanel } from '../../src/ui/tweakPanel.js';
import { dialogOpened, flush, setupApp } from '../_helpers/dom.js';

// 後片付け: 作ったアプリは、テストの終わりに unmount する。
// 閉じる途中の dialog / popup は、700ms 後のタイマー (ANIMATION_FALLBACK_MS) で描き直しを頼む。
// テストがそれより先に終わると、jsdom が片付いたあとでタイマーが動き、
// 「requestAnimationFrame is not defined」が後から出る (2026-12-11 の CI。テストは全部通っていた)。
// unmount すれば部品は host を手放すので、あとから動くタイマーは何も頼まない。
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
const key = (el: Element | Document, k: string): void => {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
};

describe("アプリのコードが変えたとき: どの部品でも detail は { reason: 'api' }", () => {
  it('dialog / popup / dropdown / tabs / accordion / splitter / tweakPanel', async () => {
    setupApp();
    const seen: unknown[][] = [];
    const on = (name: string) => (...a: unknown[]) => seen.push([name, ...a]);
    const app = mount(
      '#app',
      {
        params: { f: { x: 1 } },
        dlg: createDialog({ onOpenChange: on('dlg') }, 'b'),
        menu: createPopup({ trigger: 'M', onOpenChange: on('menu') }, 'i'),
        dd: createDropdown({ trigger: 'D', onOpenChange: on('dd') }, 'b'),
        tabs: createTabs({ items: ITEMS, onValueChange: on('tabs') }),
        acc: createAccordion({ items: ITEMS, onValueChange: on('acc') }),
        split: createSplitter({ side: 's', onSizeChange: on('size'), onOpenChange: on('split') }, 'm'),
        panel: createTweakPanel({ data: (s) => s.params, onOpenFoldersChange: on('panel') }),
      },
      (s) => [s.dlg(), s.menu(), s.dd(), s.tabs(), s.acc(), s.split(), s.panel()],
    );
    await flush();
    app.dlg({ open: true });
    app.menu({ open: true });
    await flush();
    app.dd({ open: true });
    app.tabs({ value: 'api' });
    app.acc({ value: ['a'] });
    app.split({ size: 300 });
    app.split({ open: false });
    app.panel({ openFolders: ['f'] });
    expect(seen).toEqual([
      ['dlg', true, { reason: 'api' }],
      ['menu', true, { reason: 'api' }],
      ['menu', false, { reason: 'user' }], // dropdown が開いたので、メニューが自分から閉じた (開くのは 1 つだけ)
      ['dd', true, { reason: 'api' }],
      ['tabs', 'api', { reason: 'api' }],
      ['acc', ['a'], { reason: 'api' }],
      ['size', 300, { reason: 'api' }],
      ['split', false, { reason: 'api' }],
      ['panel', ['f'], { reason: 'api' }],
    ]);
  });
});

describe("利用者の操作のとき: reason は 'user'。どの項目かは、名前の付いた欄で渡す", () => {
  it("tabs: { reason: 'user' }", async () => {
    const root = setupApp();
    const onValueChange = vi.fn();
    mount('#app', { tabs: createTabs({ items: ITEMS, onValueChange }) }, (s) => s.tabs());
    await flush();
    press(root.querySelectorAll('[role="tab"]')[1]);
    expect(onValueChange.mock.calls).toEqual([['api', { reason: 'user' }]]);
  });

  it("accordion: { reason: 'user', key }。key が 'api' の項目も、アプリが変えたときと区別できる", async () => {
    const root = setupApp();
    const onValueChange = vi.fn();
    const app = mount('#app', { acc: createAccordion({ items: ITEMS, multi: true, onValueChange }) }, (s) => s.acc());
    await flush();
    press(root.querySelectorAll('.ric-accordion__header')[1]); // key が 'api' の項目
    app.acc({ value: [] });
    expect(onValueChange.mock.calls).toEqual([
      [['api'], { reason: 'user', key: 'api' }],
      [[], { reason: 'api' }],
    ]);
  });

  it("tweakPanel: { reason: 'user', path }", async () => {
    const root = setupApp();
    const onOpenFoldersChange = vi.fn();
    mount('#app', { params: { f: { x: 1 } }, panel: createTweakPanel({ data: (s) => s.params, onOpenFoldersChange }) }, (s) => s.panel());
    await flush();
    press(root.querySelector('.ric-tweak-folder__header'));
    expect(onOpenFoldersChange.mock.calls).toEqual([[['f'], { reason: 'user', path: 'f' }]]);
  });

  it("splitter: 矢印キーで大きさを変える → { reason: 'user' }", async () => {
    const root = setupApp();
    const onSizeChange = vi.fn();
    mount('#app', { split: createSplitter({ side: 's', size: 200, onSizeChange }, 'm') }, (s) => s.split());
    await flush();
    key(root.querySelector('[role="separator"]')!, 'ArrowRight');
    expect(onSizeChange.mock.calls).toEqual([[210, { reason: 'user' }]]);
  });

  it("popup: トリガーで開く・Escape で閉じる → { reason: 'user' }", async () => {
    const root = setupApp();
    const onOpenChange = vi.fn();
    mount('#app', { menu: createPopup({ trigger: 'M', onOpenChange }, 'item') }, (s) => s.menu());
    await flush();
    press(root.querySelector('[data-ricdom-role="popup-trigger"]'));
    await flush();
    key(document, 'Escape');
    expect(onOpenChange.mock.calls).toEqual([
      [true, { reason: 'user' }],
      [false, { reason: 'user' }],
    ]);
  });

  it("popup: open: true で作ると、最初に描いたあとで開く。アプリのコードが開いたので { reason: 'api' }", async () => {
    setupApp();
    const onOpenChange = vi.fn();
    mount('#app', { menu: createPopup({ trigger: 'M', open: true, onOpenChange }, 'item') }, (s) => s.menu());
    await flush();
    expect(onOpenChange.mock.calls).toEqual([[true, { reason: 'api' }]]);
  });
});

describe('dialog: reason は、使ったものの名前', () => {
  it("trigger で開く → 'trigger'。Escape → 'escape'", async () => {
    const root = setupApp();
    const onOpenChange = vi.fn();
    mount('#app', { dlg: createDialog({ trigger: 'Open', onOpenChange }, 'body') }, (s) => s.dlg());
    await flush();
    press(root.querySelector('[data-ricdom-role="dialog-trigger"]'));
    await dialogOpened();
    key(document, 'Escape');
    expect(onOpenChange.mock.calls).toEqual([
      [true, { reason: 'trigger' }],
      [false, { reason: 'escape' }],
    ]);
  });

  it("幕 → 'overlay'。✕ → 'close-button'", async () => {
    setupApp();
    const onOpenChange = vi.fn();
    const app = mount('#app', { dlg: createDialog({ open: true, onOpenChange }, 'body') }, (s) => s.dlg());
    await dialogOpened();
    press(document.querySelector('.ric-dialog__overlay'));
    app.dlg({ open: true });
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
    expect(createTabs({ items: ITEMS }).props.value).toBe('a');
  });

  it('value を渡せば、それが残る', () => {
    expect(createTabs({ items: ITEMS, value: 'api' }).props.value).toBe('api');
  });

  it('項目が関数のときは、state が無いと決められない。最初の描画で決まる', () => {
    setupApp();
    const tabs = createTabs({ items: () => ITEMS });
    expect(tabs.props.value).toBeUndefined();
    mount('#app', { tabs }, (s) => s.tabs());
    expect(tabs.props.value).toBe('a');
  });

  it('項目が空のときは undefined のまま。あとで項目を渡すと、描いたときに決まる', () => {
    setupApp();
    const tabs = createTabs({ items: [] });
    expect(tabs.props.value).toBeUndefined();
    const app = mount('#app', { tabs }, (s) => s.tabs());
    app.tabs({ items: ITEMS });
    app.renderNow();
    expect(tabs.props.value).toBe('a');
  });
});
