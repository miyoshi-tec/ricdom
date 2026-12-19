// 実ブラウザ契約テスト: 兄弟が消えても、残る key 付きの入力欄はスクロール位置とフォーカスを保つ (2.0.0-alpha.44)。
//
// App-C の報告 (alpha.43 の取り込み): 本文の上のエラー表示が消えると、本文の <textarea> のスクロールが
// 先頭に戻り、blur が 1 回出て、IME の変換中の文字がその時点で確定した。原因はコア: keyed の照合が、
// 消える要素を最後に取り除く作りで、その前へ残る要素を 1 つずつ移していた (要素は同じでも、
// 一度 DOM から外れる)。消える要素を先に取り除けば、残る要素は動かない。
//
// jsdom にはスクロールも「外すとフォーカスが外れる」も無いので、実ブラウザで確かめる。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { setupApp } from '../_helpers/dom.js';
import { expectScrollTop } from '../_helpers/scroll.js';

const LONG = Array.from({ length: 60 }, (_, i) => 'line ' + i).join('\n');

const mount = (noteKey: string | undefined) => {
  setupApp();
  const handle = createApp('#app', { note: true }, (s) => ({
    tag: 'div',
    children: [
      s.note ? { tag: 'p', key: noteKey, children: ['これは消える兄弟'] } : null,
      { tag: 'textarea', key: 'ta', value: LONG, style: { height: '120px' } },
      { tag: 'input', key: 'in', value: 'input' },
    ],
  }));
  handle.renderNow();
  const textarea = document.querySelector('textarea')!;
  const counts = { blur: 0, focusout: 0 };
  textarea.addEventListener('blur', () => { counts.blur += 1; });
  textarea.addEventListener('focusout', () => { counts.focusout += 1; });
  return { handle, textarea, counts };
};

describe('実ブラウザ: 兄弟が消えても、残る key 付きの入力欄は動かない (2.0.0-alpha.44)', () => {
  for (const [label, noteKey] of [['key なしの兄弟', undefined], ['key ありの兄弟', 'note']] as const) {
    it(`${label}が消えても、スクロール位置とフォーカスが残り、blur が出ない`, () => {
      const { handle, textarea, counts } = mount(noteKey);
      textarea.focus();
      textarea.scrollTop = 300;
      expectScrollTop(textarea, 300, '前提: スクロールできる高さがある');

      handle.note = false;
      handle.renderNow();

      expect(document.querySelector('p')).toBeNull();
      expect(document.querySelector('textarea')).toBe(textarea);
      expectScrollTop(textarea, 300, '兄弟が消えたあと');
      expect(document.activeElement).toBe(textarea);
      expect(counts).toEqual({ blur: 0, focusout: 0 });
    });
  }

  // 並べ替え: 先頭の行が末尾へ移るとき、移るのはその行だけ。ほかの行の入力欄は外れない。
  it('先頭の行が末尾へ移っても、ほかの行の入力欄はスクロール位置とフォーカスが残る', () => {
    setupApp();
    const handle = createApp('#app', { rows: ['a', 'b', 'c'] }, (s) => ({
      tag: 'div',
      children: s.rows.map((k) => ({ tag: 'textarea', key: k, id: 'ta-' + k, value: LONG, style: { height: '120px', display: 'block' } })),
    }));
    handle.renderNow();
    const textarea = document.getElementById('ta-b') as HTMLTextAreaElement;
    let blurs = 0;
    textarea.addEventListener('blur', () => { blurs += 1; });
    textarea.focus();
    textarea.scrollTop = 300;
    expectScrollTop(textarea, 300, '前提: スクロールできる高さがある');

    handle.rows = ['b', 'c', 'a'];
    handle.renderNow();

    expect([...document.querySelectorAll('textarea')].map((e) => e.id)).toEqual(['ta-b', 'ta-c', 'ta-a']);
    expectScrollTop(textarea, 300, '並べ替えのあと');
    expect(document.activeElement).toBe(textarea);
    expect(blurs).toBe(0);
  });
});
