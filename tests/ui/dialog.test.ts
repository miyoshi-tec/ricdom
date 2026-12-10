// createDialog (設計書 §3.4 部品契約 + §5/付録 E a11y)。
// 実フォーカス移動 (Tab 循環・Esc 復帰) は jsdom のレイアウト非対応のため
// tests/browser/uiDialog.test.ts (実ブラウザ) で検証する。ここでは:
//   - use() を経由しない呼び出しの NOOP (console.error)
//   - 開閉を部品が持つ場合・アプリが持つ場合・ARIA 属性・onOpenChange(next, reason)
//   - dispose() でイベント解除

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { flush, setupApp } from '../_helpers/dom.js';

describe('createDialog: use() 忘れ検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('use() されていない dialog を直接呼ぶと console.error を出し null を返す', () => {
    const dlg = createDialog();
    const result = dlg({ open: true, title: 'x' });
    expect(result).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('console.error はインスタンスごとに 1 回だけ (spam しない)', () => {
    const dlg = createDialog();
    dlg({ open: true });
    dlg({ open: true });
    dlg({ open: true });
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});

describe('createDialog: uncontrolled', () => {
  it('dlg.open() で開き、role/aria 属性を持つ dialog が portal に現れる。ボタンは描かない', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 'タイトル' }, '本文') : null));
    dlg = handle.use(createDialog());
    await flush();
    expect(app.querySelector('button')).toBeNull();
    expect(app.querySelector('[role="dialog"]')).toBeNull(); // まだ閉じている

    dlg!.open();
    await flush();

    const dialogEl = app.querySelector('[role="dialog"]')!;
    expect(dialogEl).not.toBeNull();
    expect(dialogEl.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialogEl.getAttribute('aria-labelledby')!;
    expect(document.getElementById(labelledBy)!.textContent).toBe('タイトル');
    const describedBy = dialogEl.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)!.textContent).toBe('本文');
    expect(dlg!.isOpen()).toBe(true);
    expect(dialogEl.getAttribute('data-ricdom-role')).toBe('dialog'); // portal ルートの安定セレクタ
  });

  it('dlg.close() で閉じ、Esc ハンドラも解除される', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 't' }) : null));
    dlg = handle.use(createDialog());
    await flush();

    dlg!.open();
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();

    dlg!.close();
    await flush();
    // jsdom は onanimationend プロパティハンドラを dispatchEvent(new Event(...)) では
    // 起動しない (onclick 等と違い CSS Animations イベントの IDL 配線が無いため)。
    // 実ブラウザでは実アニメーション終了で自然に発火する (tests/browser/ で確認)。
    // ここではハンドラ関数を直接呼び出して「アニメーション終了後の後片付け」を検証する。
    (app.querySelector('.ric-dialog') as unknown as { onanimationend: (ev: Partial<AnimationEvent>) => void }).onanimationend({ animationName: 'ric-dlg-out' });
    await flush();
    expect(app.querySelector('[role="dialog"]')).toBeNull();
    expect(dlg!.isOpen()).toBe(false);
  });
});

describe('createDialog: サブパーツの data-ricdom-role (2.0.0-alpha.2、§14 方針の拡張)', () => {
  it('overlay/header/body/footer/close にそれぞれの role が付く', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 't', actions: [{ tag: 'button', children: ['OK'] }] }, '本文') : null));
    dlg = handle.use(createDialog());
    await flush();
    dlg.open();
    await flush();

    expect(app.querySelector('.ric-dialog__overlay')!.getAttribute('data-ricdom-role')).toBe('dialog-overlay');
    expect(app.querySelector('.ric-dialog__header')!.getAttribute('data-ricdom-role')).toBe('dialog-header');
    expect(app.querySelector('.ric-dialog__body')!.getAttribute('data-ricdom-role')).toBe('dialog-body');
    expect(app.querySelector('.ric-dialog__footer')!.getAttribute('data-ricdom-role')).toBe('dialog-footer');
    expect(app.querySelector('.ric-dialog__close')!.getAttribute('data-ricdom-role')).toBe('dialog-close');
  });
});

describe('createDialog: controlled', () => {
  it('open で開閉し、onOpenChange に次の値と reason が渡る', async () => {
    const app = setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const state = { show: true };
    const handle = createApp('#app', state, (s) =>
      dlg
        ? dlg({
            open: s.show,
            onOpenChange: (next, reason) => {
              calls.push([next, reason]);
              s.show = next;
            },
            title: 't',
          })
        : null,
    );
    dlg = handle.use(createDialog());
    await flush();

    const dialogEl = app.querySelector('[role="dialog"]');
    expect(dialogEl).not.toBeNull();

    app.querySelector('.ric-dialog__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush();
    expect(calls).toEqual([[false, 'close-button']]);
  });

  it('アプリが開閉を持つときは、open() / close() は onOpenChange を呼ぶだけ', async () => {
    const app = setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', { show: false }, (s) => (dlg ? dlg({ title: 't', open: s.show, onOpenChange: (next, reason) => calls.push([next, reason]) }) : null));
    dlg = handle.use(createDialog());
    await flush();
    dlg!.close(); // 開いていないので何も起きない
    dlg!.open();
    await flush();
    expect(calls).toEqual([[true, 'api']]);
    expect(dlg!.isOpen()).toBe(false); // アプリが変えなければ開かない
    handle.show = true;
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    dlg!.close();
    expect(calls[1]).toEqual([false, 'api']);
    expect(dlg!.isOpen()).toBe(true);
  });

  it('部品が開閉を持つときも onOpenChange が呼ばれる (開く・閉じるの両方)', async () => {
    setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 't', onOpenChange: (next, reason) => calls.push([next, reason]) }) : null));
    dlg = handle.use(createDialog());
    await flush();
    dlg!.open();
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flush();
    expect(calls).toEqual([[true, 'api'], [false, 'escape']]);
    expect(dlg!.isOpen()).toBe(false); // 閉じ始めたら false
  });
});

describe('createDialog: 背景の inert (2.0.0-alpha.43)', () => {
  const page = { tag: 'main', id: 'page', children: ['x'] };
  const inert = (): boolean => (document.querySelector('#page') as HTMLElement).inert;
  const finish = (app: HTMLElement): void => (app.querySelector('.ric-dialog') as unknown as { onanimationend: (ev: Partial<AnimationEvent>) => void }).onanimationend({ animationName: 'ric-dlg-out' });

  for (const props of [{ defaultOpen: true }, { open: true }]) {
    it(`最初の描画から開いていても (${Object.keys(props)[0]})、背景は inert になる`, async () => {
      setupApp();
      let dlg!: ReturnType<typeof createDialog>;
      createApp('#app', {}, () => [page, dlg({ title: 't', ...props })], { setup: (a) => { dlg = a.use(createDialog()); } });
      await flush(50);
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();
      expect(inert()).toBe(true);
    });
  }

  it('閉じている途中で開き直して閉じても、背景の inert が残らない', async () => {
    const app = setupApp();
    let dlg!: ReturnType<typeof createDialog>;
    createApp('#app', {}, () => [page, dlg({ title: 't' })], { setup: (a) => { dlg = a.use(createDialog()); } });
    dlg.open();
    await flush(50);
    expect(inert()).toBe(true);
    dlg.close();
    await flush();
    dlg.open(); // アニメーションの途中
    await flush(50);
    expect(dlg.isOpen()).toBe(true);
    expect(inert()).toBe(true);
    dlg.close();
    await flush();
    finish(app);
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(inert()).toBe(false);
  });
});
