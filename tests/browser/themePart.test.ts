// 実ブラウザ: createTheme (state に置くテーマの部品、設計書 §72)。
//
// テーマは、アプリのマウント先 (と portalTo のときのアプリの入れ物) に当てる。document.body には触らない。
// dialog・メニュー・toast は最前面の層 (top layer) に上がるが、CSS 変数の受け継ぎは DOM の親子に従うので、
// マウント先の中にある portal から描けば、そのアプリのテーマで描かれる。ここを実ブラウザで確かめる:
//   1. マウント先の中の dialog が、そのアプリのテーマの色で描かれる (top layer にいても)
//   2. 2 つのアプリが別のテーマを持ち、それぞれの dialog がそれぞれの色になる
//   3. portalTo のとき、外の要素に出した dialog にもアプリのテーマが届く
//   4. s.theme.palette = … で、開いている dialog の色も変わる

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createTheme } from '../../src/ui/theme.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogOpened, flush } from '../_helpers/dom.js';

injectStyles(document);

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

const mount = (): void => {
  document.body.innerHTML = '<div id="a"></div><div id="b"></div><div id="layer"></div>';
};
// dialog の面の色 (テーマの --ric-color-bg か --ric-panel-bg から来る)
const surface = (root: ParentNode): string => getComputedStyle(root.querySelector('.ric-dialog__panel, .ric-dialog')!).backgroundColor;
const textColor = (root: ParentNode): string => getComputedStyle(root.querySelector('.ric-dialog')!).color;

describe('実ブラウザ: createTheme はアプリのマウント先に当たり、そのアプリの dialog に届く', () => {
  it('top layer に上がった dialog も、アプリのテーマの色になる。body には何も書かない', async () => {
    mount();
    const app = createApp('#a', { theme: createTheme({ palette: 'light' }), dlg: createDialog({ title: '題', open: true }, '本文') }, (s) => s.dlg());
    await dialogOpened();
    const light = textColor(document);
    app.theme.palette = 'dark';
    await flush();
    expect(textColor(document)).not.toBe(light);
    expect(document.body.getAttribute('style')).toBeNull();
    expect(document.body.hasAttribute('data-ricdom-theme')).toBe(false);
  });

  it('2 つのアプリの dialog は、それぞれのアプリのテーマで描かれる', async () => {
    mount();
    createApp('#a', { theme: createTheme({ palette: 'light' }), dlg: createDialog({ title: 'A', open: true }, 'A') }, (s) => s.dlg());
    createApp('#b', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({ title: 'B', open: true }, 'B') }, (s) => s.dlg());
    await flush(); // 2 つ開いているので、フォーカスは片方にしか入らない (描かれるのを待つだけ)
    const a = document.getElementById('a')!;
    const b = document.getElementById('b')!;
    expect(textColor(a)).not.toBe(textColor(b));
    expect(surface(a)).not.toBe(surface(b));
  });

  it('外すと、前からあった --ric-* と color-scheme が、値も !important も元どおりになる', () => {
    mount();
    const a = document.getElementById('a')!;
    a.style.setProperty('--ric-color-accent', 'rgb(9, 9, 9)', 'important');
    a.style.setProperty('color-scheme', 'dark', 'important');
    const app = createApp('#a', { theme: createTheme({ palette: 'light' }) }, () => 'x');
    expect(a.style.getPropertyValue('--ric-color-accent')).not.toBe('rgb(9, 9, 9)');
    app.unmount();
    expect(a.style.getPropertyValue('--ric-color-accent')).toBe('rgb(9, 9, 9)');
    expect(a.style.getPropertyPriority('--ric-color-accent')).toBe('important');
    expect(a.style.getPropertyValue('color-scheme')).toBe('dark');
    expect(a.style.getPropertyPriority('color-scheme')).toBe('important');
    expect(a.hasAttribute('data-ricdom-theme')).toBe(false);
  });

  it('portalTo の要素に出した dialog にも、アプリのテーマが届く (portalTo の要素そのものには当てない)', async () => {
    mount();
    const layer = document.getElementById('layer')!;
    createApp('#a', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({ title: '題', open: true }, '本文') }, (s) => s.dlg(), { portalTo: layer });
    await dialogOpened();
    const darkInApp = getComputedStyle(document.getElementById('a')!).color;
    expect(layer.contains(document.querySelector('.ric-dialog'))).toBe(true);
    expect(textColor(layer)).toBe(darkInApp);
    expect(layer.hasAttribute('data-ricdom-theme')).toBe(false);
  });
});
