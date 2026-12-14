// 実ブラウザ: フォーカスを移す書き方 (2.0.0-alpha.48 で createFocusWhen を廃止、設計書 §77)。
// 専用の部品は持たず、既にある API の組み合わせで書く。その 2 つの形が実際にフォーカスを移すことを、ここで固定する。
//   1. 条件を変えるアクションの中で: app.x = …; app.renderNow(); app.refs.get('名前')?.focus();
//   2. ダイアログの中の欄: autofocus を付ける (開いたときにダイアログが見る。§10.3.1c)
// あわせて、autofocus がダイアログの外の、あとから描いた要素には効かないこと (ブラウザの事実) も固定する。
// 文書で「ダイアログの外は 1 の形」と案内する根拠なので、ブラウザが変われば、ここで気づける。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import * as ui from '../../src/ui/index.js';
import { createApp } from '../../src/app.js';
import { createDialog } from '../../src/ui/dialog.js';
import { uiButton } from '../../src/ui/button.js';
import { uiInput } from '../../src/ui/input.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogOpened, flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: フォーカスを移す書き方', () => {
  it('createFocusWhen は無い (2.0.0-alpha.48 で廃止)', () => {
    expect('createFocusWhen' in ui).toBe(false);
  });

  it('アクションの中で renderNow のあと refs の要素に focus() すると、いま描いた入力欄にフォーカスが入る', async () => {
    const root = setupApp();
    const app = createApp('#app', { editing: false }, (s) => (s.editing
      ? uiInput({ ref: 'name', 'aria-label': 'name' })
      : uiButton({ id: 'rename', onclick: () => { app.editing = true; app.renderNow(); (app.refs.get('name') as HTMLElement | undefined)?.focus(); } }, '名前を変更')));
    await flush();
    await userEvent.click(root.querySelector('#rename')!);
    expect(document.activeElement).toBe(root.querySelector('input'));
  });

  it('ダイアログの中の 2 番目の欄に autofocus を付けると、開いたときにそこへ入る (render で呼ばないダイアログでも)', async () => {
    const root = setupApp();
    createApp(
      '#app',
      { dlg: createDialog({ title: '報告' }, uiInput({ 'aria-label': 'subject' }), uiInput({ 'aria-label': 'details', autofocus: true })) },
      (s) => uiButton({ id: 'open', onclick: () => { s.dlg.open = true; } }, '開く'),
    );
    await flush();
    await userEvent.click(root.querySelector('#open')!);
    const dlg = await dialogOpened();
    expect(document.activeElement).toBe(dlg.querySelector('[aria-label="details"]'));
  });

  it('ダイアログの外で、あとから描いた要素の autofocus は効かない (ブラウザの事実)', async () => {
    const root = setupApp();
    const app = createApp('#app', { editing: false }, (s) => (s.editing
      ? uiInput({ 'aria-label': 'name', autofocus: true })
      : uiButton({ id: 'rename' }, '名前を変更')));
    await flush();
    (root.querySelector('#rename') as HTMLElement).focus();
    app.editing = true;
    app.renderNow();
    await flush(50);
    expect(root.querySelector('input')).not.toBeNull();
    expect(document.activeElement).not.toBe(root.querySelector('input'));
  });
});
