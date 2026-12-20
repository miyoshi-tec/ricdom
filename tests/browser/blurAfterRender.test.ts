// 実ブラウザ: 閉じた部品の中のフォーカスは、描画が終わってから外す (2.0.0-alpha.54、設計書 §85.5)。
//
// 部品を state で閉じると、コアはその描画で中身に inert を付ける。中の欄にフォーカスがあれば、コアが外す
// (focusLeavesInert.test.ts)。外すと、欄の blur / focusout の処理がその場で同期に走る。アプリの処理が
// app.renderNow() を呼ぶと、外側の描画の途中で描画が入れ子に走る。外側の描画は、そのあと自分の (古い state で
// 作った) 木で残りを描き、その木を「前の木」として覚える。DOM は入れ子の描画が描いた今の state なのに、
// 前の木は古い state になり、次に state をその古い値へ戻したとき、前の木と同じなので何も書かず、DOM が state と
// 食い違ったまま残る。
// ブラウザ自身は inert の中のフォーカスを次のフレームで (描画の外で) 外す。ricdom も、描画が全部終わってから外す。
//
// 確かめること (collapseBox と dialog で):
//   - 欄の onblur が state を書いて app.renderNow() を呼んでも、エラーが出ない
//   - 描き終えた DOM が state と同じ (blur が 1 回記録され、log を映す要素がすべて今の log)
//   - 部品は閉じて inert、フォーカスは inert の中に残らない
//   - そのあと log を [] に戻して描くと、DOM も空になる (前の木が DOM と同じ)

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogOpened, flush } from '../_helpers/dom.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';

injectStyles(document);
const { div, span, input } = tags as any;

let errors: ReturnType<typeof vi.spyOn>;
afterEach(() => {
  errors?.mockRestore();
  document.body.innerHTML = '';
});

// どのテストも、欄の onblur (本物の blur イベント) が呼ばれることを確かめる。Firefox では文書にフォーカスが無いと
// blur が起きないので、文書にフォーカスがある状態で走らせる (tests/_helpers/windowFocus.ts)。途中でフォーカスを
// 失って落ちたときだけ、描いたアプリを外してやり直す。
const mounted: { unmount: () => void }[] = [];
const focused = (run: () => Promise<void>): Promise<void> =>
  withWindowFocus(run, () => {
    for (const app of mounted.splice(0)) app.unmount();
    errors?.mockRestore();
    document.body.innerHTML = '';
  });

// 部品の中身を除いた、アプリの DOM (部品が振る番号は消す)。閉じた中身は閉じたときのままなので、比べない
const outside = (root: Element): string => {
  const clone = root.cloneNode(true) as Element;
  for (const el of clone.querySelectorAll('.ric-collapse-box__inner')) el.innerHTML = '';
  return clone.innerHTML.replace(/(ricdom-[a-z-]*?)\d+/g, '$1N');
};

describe('閉じた部品の中のフォーカスは、描画が終わってから外す', () => {
  it('collapseBox: 欄の onblur が state を書いて renderNow を呼んでも、描き終えた DOM が state と同じ', () =>
    focused(async () => {
      errors = vi.spyOn(console, 'error');
      document.body.innerHTML = '<div id="app"></div><div id="fresh"></div>';
      document.body.style.setProperty('--ric-duration', '0s');
      const view = (s: any) =>
        div(
          span({ class: 'before' }, s.log.join(',')),
          s.box({ open: s.open }),
          span({ class: 'after' }, s.log.join(',')),
        );
      const app: any = createApp(
        '#app',
        {
          log: [] as string[],
          open: true,
          box: createUiCollapseBox((s: any) =>
            input({ class: 'field', 'aria-label': 'field', onblur: () => { s.log = [...s.log, 'blur']; app.renderNow(); } }),
          ),
        } as any,
        view as any,
      );
      mounted.push(app);
      await flush();
      const field = document.querySelector('#app .field') as HTMLInputElement;
      field.focus();
      expect(document.activeElement).toBe(field);

      app.open = false;
      app.renderNow();
      await flush();

      const box = document.querySelector('#app .ric-collapse-box') as HTMLElement;
      expect(box.inert).toBe(true);
      expect(box.contains(document.activeElement)).toBe(false);
      expect(app.log).toEqual(['blur']);
      expect(document.querySelector('#app .before')!.textContent).toBe('blur');
      expect(document.querySelector('#app .after')!.textContent).toBe('blur');
      // 同じ state で作ったアプリと、部品の中身の外が同じ
      const fresh: any = createApp('#fresh', { log: ['blur'], open: false, box: createUiCollapseBox() } as any, view as any);
      expect(outside(document.getElementById('app')!)).toBe(outside(document.getElementById('fresh')!));
      fresh.unmount();
      // log を前の値に戻す。前の木が DOM と同じなら、ここで空になる
      app.log = [];
      app.renderNow();
      expect(document.querySelector('#app .before')!.textContent).toBe('');
      expect(document.querySelector('#app .after')!.textContent).toBe('');
      app.unmount();
      expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
    }),
  );

  it('dialog: 欄の onblur が state を書いて renderNow を呼んでも、描き終えた DOM が state と同じ', () =>
    focused(async () => {
      errors = vi.spyOn(console, 'error');
      document.body.innerHTML = '<div id="app"></div>';
      document.body.style.setProperty('--ric-duration', '0s');
      const app: any = createApp(
        '#app',
        {
          log: [] as string[],
          // 本文の欄と、そのあとに描かれるフッター (log を映す)
          dlg: createDialog(
            { title: 't', actions: (s: any) => [span({ class: 'dlog' }, s.log.join(','))] },
            (s: any) => input({ class: 'field', 'aria-label': 'field', onblur: () => { s.log = [...s.log, 'blur']; app.renderNow(); } }),
          ),
        } as any,
        (s: any) => span({ class: 'after' }, s.log.join(',')),
      );
      mounted.push(app);
      await flush();
      // フォーカスが body にある状態で開く (閉じたときに戻す先が無い)
      app.dlg.open = true;
      app.renderNow();
      await dialogOpened();
      const field = document.querySelector('.ric-dialog .field') as HTMLInputElement;
      expect(document.activeElement).toBe(field);

      app.dlg.open = false;
      app.renderNow();
      await flush();

      const dialog = document.querySelector('.ric-dialog') as HTMLElement;
      expect(dialog.inert).toBe(true);
      expect(dialog.contains(document.activeElement)).toBe(false);
      expect(app.log).toEqual(['blur']);
      expect(document.querySelector('#app .after')!.textContent).toBe('blur');
      expect(document.querySelector('.ric-dialog .dlog')!.textContent).toBe('blur');
      // log を前の値に戻す。前の木が DOM と同じなら、ここで空になる
      app.log = [];
      app.renderNow();
      expect(document.querySelector('#app .after')!.textContent).toBe('');
      expect(document.querySelector('.ric-dialog .dlog')!.textContent).toBe('');
      app.unmount();
      expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
    }),
  );
});

// ブラウザ自身が inert の中のフォーカスを外すのは次のフレームで、そのとき要素に付いている処理 (いちばん新しい描画の
// 関数) が呼ばれる。ricdom が外すのも描画を終えてからなので、同じく閉じた描画の処理が呼ばれ、ページはその描画のもの。
// 描画の途中 (inert を付けたその場) で外すと、欄の onblur はまだ前の描画の関数で、ページは描きかけだった。
describe('外したときに呼ばれる処理と、そのときのページ', () => {
  it('閉じた描画の onblur (その描画の state で作った関数) が呼ばれ、ページはその描画を終えたもの', () =>
    focused(async () => {
      document.body.innerHTML = '<div id="app"></div>';
      const seen: string[] = [];
      const app: any = createApp(
        '#app',
        { closed: false, label: 'A' } as any,
        (s: any) => {
          const label = s.label; // この描画の値 (onblur の関数は、描画ごとに作り直される)
          return div(
            div({ class: 'region', inert: s.closed }, input({ class: 'field', 'aria-label': 'field', onblur: () => { seen.push(`${label} ${document.querySelector('.label')?.textContent}`); } })),
            span({ class: 'label' }, label),
          );
        },
      );
      mounted.push(app);
      await flush();
      (document.querySelector('.field') as HTMLElement).focus();
      // 同じ描画で閉じて、label も変える
      app.closed = true;
      app.label = 'B';
      app.renderNow();
      expect(seen).toEqual(['B B']);
      app.unmount();
    }),
  );
});
