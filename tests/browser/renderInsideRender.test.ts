// 実ブラウザ: 描画の途中に起きたイベントから renderNow() を呼んでも、描画は入れ子にならない (2.0.0-alpha.54、設計書 §85.5)。
//
// 描画の途中で部品がフォーカスを動かすと (dialog を閉じて、開いたボタンへフォーカスを戻す)、欄の blur・ボタンの focus の
// 処理がその場で同期に走る。そこからアプリが app.renderNow() を呼ぶと、alpha.53 までは描きかけの木の上で描画が
// 入れ子に走った。外側の描画は、そのあと自分の (古い state で作った) 木で残りを描き、その木を前の木として覚えるので、
// DOM が state と食い違った。ricdom は、同じアプリの描画の途中に呼ばれた renderNow() をその場で描かず、
// その描画が終わった直後にもう一度描く。
//
// 確かめること (dialog・menu・popover を state で閉じる。アプリ自身の inert):
//   - エラーが出ない。描き終えた DOM が state と同じ (log を映す要素がすべて今の log)
//   - そのあと log を [] に戻して描くと、DOM も空になる (前の木が DOM と同じ)
//   - フォーカスは inert の中に残らない

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { dialogOpened, flush, until } from '../_helpers/dom.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';

injectStyles(document);
const { div, span, input, button } = tags as any;

let errors: ReturnType<typeof vi.spyOn>;
afterEach(() => {
  errors?.mockRestore();
  document.body.innerHTML = '';
});

// log を書いて、すぐ描く (アプリの処理の形)。app は呼ばれたときに読む (最初の描画では、まだ createApp が返していない)
let app: any = null;
const logNow = (word: string) => () => {
  app.log = [...app.log, word];
  app.renderNow();
};

// どのテストも、欄の onblur とボタンの onfocus (本物の blur・focus イベント) が呼ばれることを確かめる。Firefox では
// 文書にフォーカスが無いとこれらが起きないので、文書にフォーカスがある状態で走らせる (tests/_helpers/windowFocus.ts)。
// 途中でフォーカスを失って落ちたときだけ、描いたアプリを外してやり直す。
const focused = (run: () => Promise<void>): Promise<void> =>
  withWindowFocus(run, () => {
    app?.unmount();
    errors?.mockRestore();
    document.body.innerHTML = '';
  });

// log を映す要素がすべて今の log か。そのあと log を [] に戻して描き、すべて空になるか
const expectDomFollowsLog = (app: any): void => {
  const shown = () => [...document.querySelectorAll('.show-log')].map((el) => el.textContent);
  expect(shown().length).toBeGreaterThan(0);
  expect(shown()).toEqual(shown().map(() => app.log.join(',')));
  app.log = [];
  app.renderNow();
  expect(shown()).toEqual(shown().map(() => ''));
};

describe('描画の途中に呼ばれた renderNow() は、その描画が終わってから描く', () => {
  it('dialog: 閉じて開いたボタンへフォーカスを戻すとき、欄の onblur とボタンの onfocus が renderNow を呼ぶ', () =>
    focused(async () => {
      errors = vi.spyOn(console, 'error');
      document.body.innerHTML = '<div id="app"></div>';
      document.body.style.setProperty('--ric-duration', '0s');
      app = createApp(
        '#app',
        {
          log: [] as string[],
          dlg: createDialog(
            { title: 't', actions: (s: any) => [span({ class: 'show-log' }, s.log.join(','))] },
            () => input({ class: 'field', 'aria-label': 'field', onblur: logNow('blur') }),
          ),
        } as any,
        (s: any) => [button({ class: 'opener', onfocus: logNow('focus') }, 'open'), span({ class: 'show-log' }, s.log.join(','))],
      );
      await flush();
      const opener = document.querySelector('.opener') as HTMLElement;
      opener.focus();
      app.log = [];
      app.dlg.open = true;
      app.renderNow();
      await dialogOpened();
      expect((document.activeElement as HTMLElement).className).toContain('field');

      app.dlg.open = false;
      app.renderNow();
      await flush();
      expect(document.activeElement).toBe(opener);
      expect(app.log).toEqual(['blur', 'focus']);
      expect((document.querySelector('.ric-dialog') as HTMLElement).inert).toBe(true);
      expectDomFollowsLog(app);
      app.unmount();
      expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
    }),
  );

  for (const name of ['menu', 'popover'] as const) {
    it(`${name}: アプリが state で閉じ、開いたボタンへフォーカスが戻るとき、欄の onblur とボタンの onfocus が renderNow を呼ぶ`, () =>
      focused(async () => {
        errors = vi.spyOn(console, 'error');
        document.body.innerHTML = '<div id="app"></div>';
        document.body.style.setProperty('--ric-duration', '0s');
          // 中身は閉じると閉じたときのまま止まる (closed content) ので、log は中身の外に映す
        const content = () => input({ class: 'field', 'aria-label': 'field', onblur: logNow('blur') });
        app = createApp(
          '#app',
          { log: [] as string[], part: name === 'menu' ? createMenu(content as any) : createPopover(content as any) } as any,
          (s: any) => [button({ class: 'opener', onfocus: logNow('focus') }, 'open'), span({ class: 'show-log' }, s.log.join(',')), span({ class: 'show-log' }, s.log.join(','))],
        );
        await flush();
        const opener = document.querySelector('.opener') as HTMLElement;
        opener.focus();
        app.part.openAt(opener);
        app.renderNow();
        await flush();
        const field = document.querySelector('.ric-popup__body .field, .ric-dropdown__body .field') as HTMLInputElement;
        field.focus();
        await until(() => document.activeElement === field, '欄にフォーカス');
        app.log = [];
        app.renderNow();

        app.part.open = false;
        app.renderNow();
        await flush();
        expect(document.activeElement).toBe(opener);
        expect(app.log).toEqual(['blur', 'focus']);
        expect(field.closest('[inert]')).not.toBeNull();
        expectDomFollowsLog(app);
        app.unmount();
        expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
      }),
    );
  }

  it('アプリ自身の inert (部品なし): フォーカスのある欄の onblur が renderNow を呼ぶ', () =>
    focused(async () => {
      errors = vi.spyOn(console, 'error');
      document.body.innerHTML = '<div id="app"></div>';
      app = createApp(
        '#app',
        { log: [] as string[], closed: false } as any,
        (s: any) =>
          div(
            span({ class: 'show-log' }, s.log.join(',')),
            div({ class: 'region', inert: s.closed }, input({ class: 'field', 'aria-label': 'field', onblur: logNow('blur') })),
            span({ class: 'show-log' }, s.log.join(',')),
          ),
      );
      await flush();
      const field = document.querySelector('.field') as HTMLInputElement;
      field.focus();
      app.closed = true;
      app.renderNow();
      await flush();
      const region = document.querySelector('.region') as HTMLElement;
      expect(region.inert).toBe(true);
      expect(region.contains(document.activeElement)).toBe(false);
      expect(app.log).toEqual(['blur']);
      expectDomFollowsLog(app);
      app.unmount();
      expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
    }),
  );
});
