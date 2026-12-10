// createDropdown (設計書 §3.4 部品契約 + §5/付録 E a11y)
// 実測位置 (below/above flip・横 clamp) は jsdom のレイアウト非対応のため
// tests/browser/uiDropdown.test.ts (実ブラウザ) で検証する。ここでは ARIA 属性・
// 登録忘れの検知・排他制御 (host.app 単位) を確認する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { uiButton } from '../../src/ui/button.js';
import { createDropdown } from '../../src/ui/dropdown.js';
import { createPopup } from '../../src/ui/popup.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createDropdown: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない dropdown を直接呼ぶと console.error を出し null を返す', () => {
    const dd = createDropdown({ trigger: 'x' });
    expect(dd()).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createDropdown: trigger (2.0.0-alpha.43。詳しい検査は popup.test.ts、同じ処理を使う)', () => {
  it('uiButton でも文字でも渡せて、aria-haspopup="dialog" と aria-expanded が付く', async () => {
    for (const trigger of [uiButton({ variant: 'ghost' }, '選択肢'), '選択肢']) {
      const app = setupApp();
      let dd: ReturnType<typeof createDropdown>;
      const handle = createApp('#app', {}, () => (dd ? dd() : null));
      dd = place(handle, createDropdown({ trigger }));
      await flush();
      expect(app.querySelectorAll('button').length).toBe(1);
      const button = app.querySelector('button')!;
      expect(button.getAttribute('aria-haspopup')).toBe('dialog');
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(button.textContent).toBe('選択肢');
    }
  });
});

describe('createDropdown: 開閉', () => {
  it('クリックで開き aria-expanded=true、本体が portal に現れる (role は持たない汎用 Popover)', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: 'x' }, { tag: 'span', children: ['中身'] }));
    await flush();

    app.querySelector('button')!.click();
    await flush();
    await flush();

    expect(app.querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
    const body = app.querySelector('.ric-dropdown__body');
    expect(body).not.toBeNull();
    expect(body!.textContent).toBe('中身');
    expect(body!.getAttribute('data-ricdom-role')).toBe('dropdown'); // portal ルートの安定セレクタ
    expect(dd!.props.open).toBe(true);
  });

  it('render の外で dd({ open: true }) と呼ぶと、trigger の位置に開く', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: 'x' }, '中身'));
    await flush();
    expect(dd!.props.open).toBe(false);

    dd!({ open: true });
    await flush();
    await flush();
    expect(dd!.props.open).toBe(true);
    expect(app.querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
    expect(app.querySelector('.ric-dropdown__body')!.textContent).toBe('中身');
  });

  it('render の外で dd({ open: false }) と呼ぶと閉じる', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: 'x' }));
    await flush();

    app.querySelector('button')!.click();
    await flush();
    await flush();
    expect(dd!.props.open).toBe(true);

    (dd!({ open: false }));
    (app.querySelector('.ric-dropdown__body') as unknown as { onanimationend: () => void }).onanimationend();
    await flush();
    expect(dd!.props.open).toBe(false);
    expect(app.querySelector('.ric-dropdown__body')).toBeNull();
  });

  it('Esc で閉じる', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: 'x' }));
    await flush();

    app.querySelector('button')!.click();
    await flush();
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dd!.props.open).toBe(false); // 閉じ始めたら false (2.0.0-alpha.43)。本体はアニメーションの間だけ残る
    expect(app.querySelector('.ric-dropdown__body')).not.toBeNull();
    (app.querySelector('.ric-dropdown__body') as unknown as { onanimationend: () => void }).onanimationend();
    await flush();
    expect(dd!.props.open).toBe(false);
    expect(app.querySelector('.ric-dropdown__body')).toBeNull();
  });

  it('overlay に data-ricdom-role="popup-overlay" が付く (createPopup と共有、2.0.0-alpha.2)', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: 'x' }));
    await flush();
    app.querySelector('button')!.click();
    await flush();
    await flush();

    expect(app.querySelector('.ric-popup__overlay')!.getAttribute('data-ricdom-role')).toBe('popup-overlay');
  });
});

describe('createDropdown: 排他制御 (host.app 単位、popup 系で共有)', () => {
  it('同じ app 内で dropdown を開くと、開いていた popup が閉じる', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    let menu: ReturnType<typeof createPopup>;
    const handle = createApp('#app', {}, () => (dd !== undefined && menu !== undefined ? [dd(), menu()] : null));
    dd = place(handle, createDropdown({ trigger: 'DD' }));
    menu = place(handle, createPopup({ trigger: ['M'] }));
    await flush();

    const buttons = () => Array.from(app.querySelectorAll('button'));
    buttons()[1]!.click(); // popup を開く
    await flush();
    await flush();
    expect(menu!.props.open).toBe(true);

    buttons()[0]!.click(); // dropdown を開く → popup の close (closing 開始) がトリガーされる
    await flush();
    await flush();
    expect(dd!.props.open).toBe(true);
    expect(menu!.props.open).toBe(false);
    await new Promise((r) => setTimeout(r, 750)); // アニメーションが無くても、時間で片付く
    expect(app.querySelector('.ric-popup__body')).toBeNull();
  });

  it('別 app の dropdown/popup は互いに影響しない', async () => {
    document.body.innerHTML = '<div id="appA"></div><div id="appB"></div>';
    let ddA: ReturnType<typeof createDropdown>;
    let ddB: ReturnType<typeof createDropdown>;
    const handleA = createApp('#appA', {}, () => (ddA ? ddA() : null));
    const handleB = createApp('#appB', {}, () => (ddB ? ddB() : null));
    ddA = place(handleA, createDropdown({ trigger: 'A' }));
    ddB = place(handleB, createDropdown({ trigger: 'B' }));
    await flush();

    document.querySelector('#appA button')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush();
    await flush();
    document.querySelector('#appB button')!.dispatchEvent(new Event('click', { bubbles: true }));
    await flush();
    await flush();

    expect(ddA!.props.open).toBe(true);
    expect(ddB!.props.open).toBe(true); // 別 app なので閉じない
  });
});

describe('createDropdown: dispose', () => {
  it('unmount 後は再度呼んでも描画されない', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: 'x' }));
    await flush();
    handle.unmount();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(dd!()).toBeNull();
    errorSpy.mockRestore();
  });
});
