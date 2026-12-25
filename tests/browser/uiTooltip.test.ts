// 実ブラウザ契約テスト: createUiTooltip はキーボードのフォーカスでも出て、説明が読み上げの対象になる
// (2.0.0-alpha.36)。
//
// 背景 (サンプル 13 を書く過程で見つかった): tooltip は包む側の `<span class="ric-tooltip">` に
// `onfocus` / `onblur` を付けていたが、**focus / blur はバブリングしない**。フォーカスを受けるのは
// 中のボタンなので、span のハンドラは一度も呼ばれず、Tab で移動してもツールチップは出なかった
// (SPEC は「shown on hover or focus」)。jsdom のテストは span に直接 `new Event('focus')` を
// dispatch していたので、この食い違いを見逃していた。関連して:
//   - `aria-describedby` も span に付いていて、フォーカスを受けるボタンには付いていなかった
//     (読み上げは、フォーカスのある要素の describedby しか読まない)
//   - Escape は span の `onkeydown` で受けていたので、ホバーだけで出したときは消せなかった
//     (ポインタを動かさずに消せること、が WCAG 1.4.13 の要件)
//
// 本物のフォーカス移動 (Tab) と本物のホバーでしか検証できないので、実ブラウザで確かめる。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { hiddenAfterMotion, place, settled, setupApp, until } from '../_helpers/dom.js';
import { parkPointer } from '../_helpers/pointer.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';

injectStyles(document);

// 出ているツールチップ。隠れたツールチップも文書に残り、出ている印 (--open) が無い (2.0.0-alpha.53、設計書 §85)
const popup = (): HTMLElement | null => document.querySelector('[role="tooltip"].ric-tooltip__popup--open');
// 隠れきる: 出ている印が外れ、消える動きのあと display: none
const gone = async (): Promise<void> => {
  await until(() => popup() === null, 'ツールチップが消える');
  await hiddenAfterMotion(() => document.querySelector('[role="tooltip"]'), 'ツールチップが隠れる');
};

// フォーカスとホバーで出る動きのテストは、文書にフォーカスがある状態で走らせる (tests/_helpers/windowFocus.ts。
// 2026-12-20 の CI の Firefox で、同時に走るほかのファイルのマウスで文書がフォーカスを失い、「文書のフォーカス: false」で
// 3 本が落ちた)。途中でフォーカスを失って落ちたときだけ、描いたアプリを外してやり直す。
const mounted: { unmount: () => void }[] = [];
const unmountAll = (): void => {
  for (const handle of mounted.splice(0)) handle.unmount();
};
const focused = (run: () => Promise<void>): Promise<void> => withWindowFocus(run, unmountAll);

const mount = async (children: unknown = [{ tag: 'button', id: 'target', children: ['Save'] }]) => {
  const app = setupApp();
  applyTheme(app, { palette: 'light' });
  app.style.padding = '80px';
  await parkPointer(); // 前のテストが残したポインタでホバーにならないように
  let tip: ReturnType<typeof createUiTooltip>;
  const handle = createApp('#app', {}, () => ({
    tag: 'div',
    children: [{ tag: 'button', id: 'before', children: ['before'] }, tip ? tip({ content: '保存します' }, children as never) : null, { tag: 'button', id: 'after', children: ['after'] }],
  }));
  tip = place(handle, createUiTooltip({ content: '保存します' }));
  handle.renderNow();
  mounted.push(handle);
  return { app, handle };
};

describe('実ブラウザ: createUiTooltip はフォーカスでも出る (2.0.0-alpha.36)', () => {
  it('Tab で中のボタンに移ると出て、次へ移ると消える', () =>
    focused(async () => {
      const { handle } = await mount();
      document.getElementById('before')!.focus();
      expect(popup()).toBeNull();

      await userEvent.tab();
      expect(document.activeElement?.id, '前提: 中のボタンにフォーカスがある').toBe('target');
      const p = await settled(popup);
      expect(p.textContent).toBe('保存します');

      await userEvent.tab();
      expect(document.activeElement?.id).toBe('after');
      await gone();
      handle.unmount();
    }));

  it('フォーカスを受ける要素が aria-describedby を持ち、出ている間はその id の要素が説明文を持つ', () =>
    focused(async () => {
      const { app, handle } = await mount();
      const target = document.getElementById('target')!;
      const id = target.getAttribute('aria-describedby');
      expect(id, 'ボタン自身に付く').toBeTruthy();
      expect(app.querySelector('.ric-tooltip')!.hasAttribute('aria-describedby'), '包む側の span には付けない (同じ説明が 2 回読まれないように)').toBe(false);

      target.focus();
      const p = await settled(popup);
      expect(p.id).toBe(id);
      handle.unmount();
    }));

  it('ホバーで出したツールチップも、ポインタを動かさずに Escape で消せる', () =>
    focused(async () => {
      const { handle } = await mount();
      await userEvent.hover(document.getElementById('target')!);
      await settled(popup);
      expect(document.activeElement, '前提: フォーカスは中に無い').toBe(document.body);

      await userEvent.keyboard('{Escape}');
      await gone();
      handle.unmount();
    }));

  it('フォーカスで出したツールチップも Escape で消え、フォーカスは動かない', () =>
    focused(async () => {
      const { handle } = await mount();
      document.getElementById('target')!.focus();
      await settled(popup);
      await userEvent.keyboard('{Escape}');
      await gone();
      expect(document.activeElement?.id).toBe('target');
      handle.unmount();
    }));

  it('ホバーとポインタが離れる動きは従来どおり', () =>
    focused(async () => {
      const { handle } = await mount();
      await userEvent.hover(document.getElementById('target')!);
      await settled(popup);
      await userEvent.unhover(document.getElementById('target')!);
      await parkPointer();
      await gone();
      handle.unmount();
    }));

  it('中身が文字だけ (フォーカスを受ける要素が無い) のときは、包む側の span が aria-describedby を持つ', async () => {
    const { app, handle } = await mount(['?']);
    expect(app.querySelector('.ric-tooltip')!.getAttribute('aria-describedby')).toBeTruthy();
    handle.unmount();
  });

  it('利用者が子に付けた aria-describedby は残し、ツールチップの id を後ろに足す', async () => {
    const { handle } = await mount([{ tag: 'button', id: 'target', 'aria-describedby': 'own-help', children: ['Save'] }]);
    const ids = document.getElementById('target')!.getAttribute('aria-describedby')!.split(' ');
    expect(ids[0]).toBe('own-help');
    expect(ids.length).toBe(2);
    handle.unmount();
  });

  it('unmount すると、フォーカスが動いてもツールチップは出ない (document のリスナーを外している)', async () => {
    const { handle } = await mount();
    handle.unmount();
    document.body.innerHTML = '<span class="ric-tooltip"><button id="t2">x</button></span>';
    document.getElementById('t2')!.focus();
    await new Promise((r) => setTimeout(r, 100)); // 出ないことを確かめるので、決まった時間だけ待つ
    expect(popup()).toBeNull();
  });
});

describe('実ブラウザ: ツールチップを出した要素が、描き直しで変わったとき', () => {
  const list = async () => {
    const app = setupApp();
    app.style.padding = '80px';
    await parkPointer();
    const handle = createApp('#app', { tip: createUiTooltip(), rows: ['a', 'b', 'c'] }, (s) =>
      s.rows.map((r) => ({ tag: 'p', key: r, children: [s.tip({ content: `about ${r}` }, { tag: 'button', id: r, children: [r] })] })));
    mounted.push(handle);
    return handle;
  };

  it('要素が消えたら、ツールチップも消える', () =>
    focused(async () => {
      const app = await list();
      await userEvent.hover(document.getElementById('b')!);
      expect((await settled(popup)).textContent).toBe('about b');
      app.rows = ['a']; // 下の行も無くす (詰めて上がってきた行が、ポインタの下に来ないように)
      await gone();
    }));

  it('前の行が消えて場所がずれても、同じ行の文のまま。位置も付いていく', () =>
    focused(async () => {
      const app = await list();
      document.getElementById('b')!.focus();
      const before = (await settled(popup)).getBoundingClientRect().top;
      app.rows = ['b', 'c'];
      await until(() => popup() !== null && popup()!.getBoundingClientRect().top < before - 10, 'ツールチップが行に付いていく');
      expect(popup()!.textContent).toBe('about b');
    }));
});
