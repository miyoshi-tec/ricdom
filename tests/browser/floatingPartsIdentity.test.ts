// 実ブラウザ: 浮かぶ部品 (dialog・menu・popover・tooltip・toast) は、ほかの部品が出入りしても、自分の要素を保つ
// (2.0.0-alpha.53)。
//
// 浮かぶ部品は、アプリの置き場所 (portal) に、state に置いた順で並ぶ。alpha.52 までは、置き場所の子を位置で
// 比べていたので、前の部品の要素の数が変わると、後ろの部品は別の部品の要素から描き直されていた。
//   - state で dialog より前に置いた toast を出すと、開いている dialog が作り直され、入力中の文字とフォーカスが消えた
//   - 部品を state で入れ替えると、新しい部品の閉じた要素に、前の部品の中身が残った (閉じた中身を残す alpha.53 で表に出た)
// 今は、部品ごとに自分の要素を key で見分ける。
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { bindInput } from '../../src/ui/bind.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createToast } from '../../src/ui/toast.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, until } from '../_helpers/dom.js';

const { span } = tags as any;
injectStyles();
afterEach(() => {
  document.body.innerHTML = '';
});

describe('浮かぶ部品は、ほかの部品が出入りしても自分の要素を保つ', () => {
  it('開いた dialog の前に置いた toast を出しても、dialog の入力欄とフォーカスはそのまま', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app: any = createApp('#app', { name: 'x', toast: createToast(), dlg: createDialog({ title: 't' }, (s: any) => bindInput(s, 'name', { 'aria-label': 'n' })) } as any, () => span('main'));
    app.dlg.open = true;
    await flush();
    await until(() => !!document.querySelector('.ric-dialog__body input'), '入力欄');
    const input = document.querySelector<HTMLInputElement>('.ric-dialog__body input')!;
    input.focus();
    input.value = 'typed';
    app.toast.show('saved');
    await flush();
    expect(document.querySelector('.ric-dialog__body input')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('typed');
    app.unmount();
  });

  it('dialog を state で入れ替えると、前の dialog の中身は残らない', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    document.body.style.setProperty('--ric-duration', '0s');
    const app: any = createApp('#app', { a: createDialog({ title: 'A' }, span('content-A')), b: createDialog({ title: 'B' }, span('content-B')) } as any, () => span('main'));
    await flush();
    app.b.open = true;
    await flush();
    app.b.open = false;
    await flush();
    app.b = createDialog({ title: 'B2' }, span('content-B2'));
    await flush();
    expect(document.getElementById('app')!.textContent).not.toContain('content-B');
    app.a = createDialog({ title: 'A2' }, span('content-A2'));
    await flush();
    expect(document.querySelectorAll('.ric-dialog__body').length).toBe(2);
    app.unmount();
  });
});
