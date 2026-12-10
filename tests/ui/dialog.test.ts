// createDialog (設計書 §3.4 部品契約 + §5/付録 E a11y)。
// 実フォーカス移動 (Tab 循環・Esc 復帰) は jsdom のレイアウト非対応のため
// tests/browser/uiDialog.test.ts (実ブラウザ) で検証する。ここでは:
//   - state に置いていない部品の呼び出しの NOOP (console.error)
//   - 開閉を部品が持つ場合・アプリが持つ場合・ARIA 属性・onOpenChange(next, reason)
//   - dispose() でイベント解除

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createDialog: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない dialog を直接呼ぶと console.error を出し null を返す', () => {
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

describe('createDialog: 部品が開閉を持つ', () => {
  it('render の外で dlg({ open: true }) と呼ぶと開き、role/aria 属性を持つ dialog が portal に現れる。ボタンは描かない', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 'タイトル' }, '本文') : null));
    dlg = place(handle, createDialog());
    await flush();
    expect(app.querySelector('button')).toBeNull();
    expect(app.querySelector('[role="dialog"]')).toBeNull(); // まだ閉じている

    (dlg!({ open: true }));
    await flush();

    const dialogEl = app.querySelector('[role="dialog"]')!;
    expect(dialogEl).not.toBeNull();
    expect(dialogEl.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialogEl.getAttribute('aria-labelledby')!;
    expect(document.getElementById(labelledBy)!.textContent).toBe('タイトル');
    const describedBy = dialogEl.getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)!.textContent).toBe('本文');
    expect(dlg!.props.open).toBe(true);
    expect(dialogEl.getAttribute('data-ricdom-role')).toBe('dialog'); // portal ルートの安定セレクタ
  });

  it('render の外で dlg({ open: false }) と呼ぶと閉じ、Esc ハンドラも解除される', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 't' }) : null));
    dlg = place(handle, createDialog());
    await flush();

    (dlg!({ open: true }));
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();

    (dlg!({ open: false }));
    await flush();
    // jsdom は onanimationend プロパティハンドラを dispatchEvent(new Event(...)) では
    // 起動しない (onclick 等と違い CSS Animations イベントの IDL 配線が無いため)。
    // 実ブラウザでは実アニメーション終了で自然に発火する (tests/browser/ で確認)。
    // ここではハンドラ関数を直接呼び出して「アニメーション終了後の後片付け」を検証する。
    (app.querySelector('.ric-dialog') as unknown as { onanimationend: (ev: Partial<AnimationEvent>) => void }).onanimationend({ animationName: 'ric-dlg-out' });
    await flush();
    expect(app.querySelector('[role="dialog"]')).toBeNull();
    expect(dlg!.props.open).toBe(false);
  });

  it('作るときに渡した title と子が、そのまま描かれる', async () => {
    const app = setupApp();
    const handle = createApp('#app', { dlg: createDialog({ title: '作るときの題', open: true }, '作るときの本文') }, (s) => s.dlg());
    await flush();
    expect(app.querySelector('.ric-dialog__header')!.textContent).toContain('作るときの題');
    expect(app.querySelector('.ric-dialog__body')!.textContent).toBe('作るときの本文');
    expect(handle.dlg.props.title).toBe('作るときの題');
  });
});

describe('createDialog: trigger', () => {
  it('trigger を渡さなければ、その場には何も描かない', async () => {
    const app = setupApp();
    createApp('#app', { dlg: createDialog({ title: 't' }, '本文') }, (s) => ({ tag: 'div', id: 'here', children: [s.dlg()] }));
    await flush();
    expect(app.querySelector('#here')!.childNodes.length).toBe(0);
  });

  it('trigger のボタンをその場に描き、押すと開いて onOpenChange(true, { reason: "trigger" }) が来る', async () => {
    const app = setupApp();
    const calls: unknown[][] = [];
    const clicked = vi.fn();
    const trigger = { tag: 'button', id: 'opener', onclick: clicked, children: ['開く'] };
    const handle = createApp('#app', { dlg: createDialog({ trigger, title: 't', onOpenChange: (...a: unknown[]) => calls.push(a) }, '本文') }, (s) => s.dlg());
    await flush();

    const btn = app.querySelector('#opener') as HTMLButtonElement;
    expect(btn.textContent).toBe('開く');
    expect(btn.getAttribute('data-ricdom-role')).toBe('dialog-trigger');
    expect(btn.getAttribute('aria-haspopup')).toBe('dialog');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(app.querySelector('[role="dialog"]')).toBeNull();

    btn.click();
    await flush();
    expect(clicked).toHaveBeenCalledTimes(1); // 利用者の onclick も呼ばれる
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    expect(handle.dlg.props.open).toBe(true);
    expect(calls).toEqual([[true, { reason: 'trigger' }]]);
    expect((app.querySelector('#opener') as HTMLElement).getAttribute('aria-expanded')).toBe('true');
  });

  it('trigger が文字なら、ふつうのボタンの中身になる', async () => {
    const app = setupApp();
    createApp('#app', { dlg: createDialog({ trigger: '設定', title: 't' }, '本文') }, (s) => s.dlg());
    await flush();
    const btn = app.querySelector('[data-ricdom-role="dialog-trigger"]') as HTMLButtonElement;
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.textContent).toBe('設定');
    btn.click();
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
  });
});

describe('createDialog: サブパーツの data-ricdom-role (2.0.0-alpha.2、§14 方針の拡張)', () => {
  it('overlay/header/body/footer/close にそれぞれの role が付く', async () => {
    const app = setupApp();
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 't', actions: [{ tag: 'button', children: ['OK'] }] }, '本文') : null));
    dlg = place(handle, createDialog());
    await flush();
    (dlg({ open: true }));
    await flush();

    expect(app.querySelector('.ric-dialog__overlay')!.getAttribute('data-ricdom-role')).toBe('dialog-overlay');
    expect(app.querySelector('.ric-dialog__header')!.getAttribute('data-ricdom-role')).toBe('dialog-header');
    expect(app.querySelector('.ric-dialog__body')!.getAttribute('data-ricdom-role')).toBe('dialog-body');
    expect(app.querySelector('.ric-dialog__footer')!.getAttribute('data-ricdom-role')).toBe('dialog-footer');
    expect(app.querySelector('.ric-dialog__close')!.getAttribute('data-ricdom-role')).toBe('dialog-close');
  });
});

describe('createDialog: 描くたびに open を渡す (アプリが状態を持つ)', () => {
  it('open で開閉し、onOpenChange に次の値と reason が渡る', async () => {
    const app = setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const state = { show: true };
    const handle = createApp('#app', state, (s) =>
      dlg
        ? dlg({
            open: s.show,
            onOpenChange: (next, { reason }) => {
              calls.push([next, reason]);
              s.show = next;
            },
            title: 't',
          })
        : null,
    );
    dlg = place(handle, createDialog());
    await flush();

    const dialogEl = app.querySelector('[role="dialog"]');
    expect(dialogEl).not.toBeNull();

    app.querySelector('.ric-dialog__close')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush();
    expect(calls).toEqual([[false, 'close-button']]);
  });

  it('render の外で open を変えても、onOpenChange が来るだけで、次の描画で渡している値に戻る', async () => {
    const app = setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', { show: false }, (s) => (dlg ? dlg({ title: 't', open: s.show, onOpenChange: (next, d) => calls.push([next, d.reason]) }) : null));
    dlg = place(handle, createDialog());
    await flush();
    dlg!({ open: false }); // 値が変わらないので何も起きない
    expect(calls).toEqual([]);
    dlg!({ open: true });
    await flush();
    expect(calls).toEqual([[true, 'api']]);
    expect(dlg!.props.open).toBe(false); // アプリが変えなければ開かない
    expect(app.querySelector('[role="dialog"]')).toBeNull();
    handle.show = true;
    await flush();
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    dlg!({ open: false });
    expect(calls[1]).toEqual([false, 'api']);
    await flush();
    expect(dlg!.props.open).toBe(true); // アプリが変えなければ閉じない
    expect(app.querySelector('[role="dialog"]')).not.toBeNull();
    expect(app.querySelector('.ric-dialog--out')).toBeNull(); // 閉じ始めてもいない
  });

  it('部品が開閉を持つときも onOpenChange が呼ばれる (開く・閉じるの両方)', async () => {
    setupApp();
    const calls: [boolean, string][] = [];
    let dlg: ReturnType<typeof createDialog>;
    const handle = createApp('#app', {}, () => (dlg ? dlg({ title: 't', onOpenChange: (next, d) => calls.push([next, d.reason]) }) : null));
    dlg = place(handle, createDialog());
    await flush();
    (dlg!({ open: true }));
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flush();
    expect(calls).toEqual([[true, 'api'], [false, 'escape']]);
    expect(dlg!.props.open).toBe(false); // 閉じ始めたら false
  });
});

describe('createDialog: 背景の inert (2.0.0-alpha.43)', () => {
  const page = { tag: 'main', id: 'page', children: ['x'] };
  const inert = (): boolean => (document.querySelector('#page') as HTMLElement).inert;
  const finish = (app: HTMLElement): void => (app.querySelector('.ric-dialog') as unknown as { onanimationend: (ev: Partial<AnimationEvent>) => void }).onanimationend({ animationName: 'ric-dlg-out' });

  it('最初の描画から開いていても (作るときに open: true)、背景は inert になる', async () => {
    setupApp();
    createApp('#app', { dlg: createDialog({ title: 't', open: true }) }, (s) => [page, s.dlg()]);
    await flush(50);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(inert()).toBe(true);
  });

  it('最初の描画から開いていても (描くときに open: true)、背景は inert になる', async () => {
    setupApp();
    createApp('#app', { dlg: createDialog({ title: 't' }) }, (s) => [page, s.dlg({ open: true })]);
    await flush(50);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(inert()).toBe(true);
  });

  it('閉じている途中で開き直して閉じても、背景の inert が残らない', async () => {
    const app = setupApp();
    const dlg = createDialog({ title: 't' });
    createApp('#app', { dlg }, (s) => [page, s.dlg()]);
    (dlg({ open: true }));
    await flush(50);
    expect(inert()).toBe(true);
    (dlg({ open: false }));
    await flush();
    (dlg({ open: true })); // アニメーションの途中
    await flush(50);
    expect(dlg.props.open).toBe(true);
    expect(inert()).toBe(true);
    (dlg({ open: false }));
    await flush();
    finish(app);
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(inert()).toBe(false);
  });
});
