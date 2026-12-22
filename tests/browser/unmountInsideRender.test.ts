// 実ブラウザ: 描画の途中に unmount() を呼んでも、描き終わったところで、ふつうの unmount と同じに片付く (2.0.0-alpha.56)。
//
// alpha.55 までは、その場で片付けてから描画の残りが進んだので、描いた物・document のリスナー・テーマの属性が残り、
// もう一度 unmount() しても消えなかった。描き直しで消える欄の onblur の中では、Chromium で NotFoundError が出た。
// 今は、描画の途中の renderNow() と同じ考え方で、印だけ付けて、その描画が終わってから片付ける (src/app.ts の gone)。
//
// 片付けが終わる前に、同じ要素に createApp() したアプリは、片付けのあとに描き始める。古いアプリの片付けが
// 新しいアプリの画面・部品・テーマに触らないこと。
//
// 描く所が違う代表だけを置く (組み合わせ 107 通りは、作ったときに別に流した)。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createTheme } from '../../src/ui/theme.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, until } from '../_helpers/dom.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';

injectStyles(document);
const { div, span, input, button } = tags as any;

const $ = (selector: string) => document.querySelector(selector) as HTMLElement;
let said: string[] = [];
let listeners: string[] = []; // document に付いたままのリスナー

const setup = (): void => {
  vi.restoreAllMocks();
  document.body.innerHTML = '<div id="app" class="mine" style="color: red">loading</div><div id="pt"><p>own</p></div>';
  said = [];
  listeners = [];
  for (const level of ['error', 'warn'] as const) vi.spyOn(console, level).mockImplementation((...a: unknown[]) => void said.push(a.map(String).join(' ')));
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation((type: string, fn: any, o?: any) => {
    listeners.push(type);
    add(type, fn, o);
  });
  vi.spyOn(document, 'removeEventListener').mockImplementation((type: string, fn: any, o?: any) => {
    const i = listeners.indexOf(type);
    if (i >= 0) listeners.splice(i, 1);
    remove(type, fn, o);
  });
};
beforeEach(setup);
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

/** ふつうの unmount のあとと同じか: 描いた物・リスナー・テーマ・inert が無く、エラーも出ていない */
const expectGone = (app: any): void => {
  expect($('#app').outerHTML).toBe('<div id="app" class="mine" style="color: red"></div>');
  expect($('#pt').innerHTML).toBe('<p>own</p>');
  expect(document.querySelectorAll('[inert]').length).toBe(0);
  expect(listeners).toEqual([]);
  expect(said).toEqual([]);
  // もう何も描かない
  app.n = 5;
  app.renderNow();
  app.unmount();
  expect($('#app').innerHTML).toBe('');
};

/** 同じ要素に作った次のアプリが、テーマも部品も動いているか */
const nextApp = () =>
  createApp('#app', { n: 0, theme: createTheme({ palette: 'light' }), dlg: createDialog({ title: 'new' }, 'body') }, (s) =>
    button({ id: 'next', onclick: () => { s.n++; } }, `n${s.n}`)) as any;
const expectNextWorks = async (next: any): Promise<void> => {
  expect($('#next').textContent).toBe('n0');
  expect($('#app').getAttribute('data-ricdom-theme')).toBe('light');
  $('#next').click();
  next.renderNow();
  expect($('#app').querySelectorAll('button#next').length).toBe(1);
  expect($('#next').textContent).toBe('n1');
  next.dlg.open = true;
  next.renderNow();
  await until(() => $('.ric-dialog').contains(document.activeElement), '新しいアプリの dialog が開く');
  expect(document.querySelectorAll('.ric-dialog').length).toBe(1);
  expect(said).toEqual([]);
  next.unmount();
  expectGone(next);
};

for (const portalTo of [false, true]) {
  const options = () => (portalTo ? { portalTo: $('#pt') } : undefined);
  describe(`描画の途中の unmount()${portalTo ? ' (portalTo)' : ''}`, () => {
    it('render の中 (最初の描画)', () => {
      const app = createApp('#app', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({ open: true }, 'b') }, (s: any) => {
        s.unmount();
        return div('x');
      }, options());
      expectGone(app);
    });

    it('render の中 (描き直し)。開いた dialog とテーマがある', async () => {
      const app: any = createApp('#app', { k: false, theme: createTheme({ palette: 'dark' }), dlg: createDialog({ open: true }, input()) }, (s: any) => {
        if (s.k) s.unmount();
        return div('x', span(String(s.k)));
      }, options());
      await flush();
      app.k = true;
      app.renderNow();
      expectGone(app);
    });

    it('render で描く部品 (tabs) の中身の関数の中。そのあと同じ render で描く部品も、「置いていない」と言わない', () => {
      const app: any = createApp('#app', {
        k: false,
        a: createUiTabs({ items: [{ key: 'a', label: 'A', children: (s: any) => { if (s.k) s.unmount(); return 'x'; } }] }),
        b: createUiTabs({ items: [{ key: 'b', label: 'B', children: 'y' }] }),
      }, (s: any) => div(s.a(), s.b()), options());
      app.k = true;
      app.renderNow();
      expectGone(app);
    });

    it('dialog の title・menu の closeOnSelect・テーマの palette の関数の中', async () => {
      const parts: Record<string, (f: (s: any) => void) => any> = {
        title: (f) => createDialog({ open: true, title: ((s: any) => { f(s); return 't'; }) as any }, 'b'),
        open: (f) => createDialog({ open: ((s: any) => { f(s); return s.k; }) as any }, 'b'),
        closeOnSelect: (f) => createMenu({ closeOnSelect: ((s: any) => { f(s); return true; }) as any }, button('i')),
        palette: (f) => createTheme({ palette: ((s: any) => { f(s); return 'dark'; }) as any }),
      };
      for (const [name, make] of Object.entries(parts)) {
        const app: any = createApp('#app', { k: false, p: make((s) => { if (s.k) s.unmount(); }) }, () => button({ class: 'op' }, 'o'), options());
        if (name === 'closeOnSelect') app.p.openAt($('.op'));
        await flush();
        app.k = true;
        app.renderNow();
        await flush();
        expectGone(app);
      }
      // 最初に当てるとき (部品の登録) の palette の中
      const app = createApp('#app', { p: createTheme({ palette: ((s: any) => { s.unmount(); return 'dark'; }) as any }) }, () => div('x'), options());
      expectGone(app);
    });

    it('描き直しで消える欄の onblur の中', () =>
      withWindowFocus(async () => {
        // 消える欄が、マウント先のすぐ下にある・中にある・key で並ぶ兄弟が動く、の 3 通り
        const field = (app: () => any, key?: number) => input({ class: 'f', key, onblur: () => app().unmount() });
        const shapes = [
          (s: any, app: () => any) => (s.k ? field(app) : null),
          (s: any, app: () => any) => div(s.k ? field(app) : span('gone'), span('after')),
          (s: any, app: () => any) => div((s.k ? [1, 2, 3] : [3, 2]).map((k) => (k === 1 ? field(app, k) : span({ key: k }, String(k))))),
        ];
        for (const shape of shapes) {
          const thrown: unknown[] = [];
          const app: any = createApp('#app', { k: true }, (s: any) => shape(s, () => app), options());
          $('.f').focus();
          app.k = false;
          try { app.renderNow(); } catch (e) { thrown.push(e); }
          app.unmount(); // WebKit は、消した欄の blur を知らせない (知らせるブラウザでは 2 回目で、何もしない)
          expect(thrown).toEqual([]);
          expectGone(app);
        }
      }, setup));

    it('render が、unmount() のあとに例外を投げても片付く。次のアプリも動く', async () => {
      const app: any = createApp('#app', { k: false, theme: createTheme({ palette: 'dark' }) }, (s: any) => {
        if (s.k) { s.unmount(); throw new Error('boom'); }
        return div('x');
      }, options());
      app.k = true;
      expect(() => app.renderNow()).toThrow('boom');
      expectGone(app);
      await expectNextWorks(nextApp());
    });
  });
}

describe('描画の途中に unmount() して、その場で同じ要素に createApp()', () => {
  it('render の中', async () => {
    let next: any;
    const app: any = createApp('#app', { k: false, theme: createTheme({ palette: 'dark' }) }, (s: any) => {
      if (s.k) { s.unmount(); next = nextApp(); }
      return div('old');
    });
    app.k = true;
    app.renderNow();
    await expectNextWorks(next);
  });

  it('dialog の中身の関数の中', async () => {
    let next: any;
    const app: any = createApp('#app', { k: false, theme: createTheme({ palette: 'dark' }), dlg: createDialog({ open: true }, (s: any) => {
      if (s.k && !next) { s.unmount(); next = nextApp(); }
      return input();
    }) }, () => div('old'));
    await flush();
    app.k = true;
    app.renderNow();
    await expectNextWorks(next);
  });

  it('dialog を閉じて、フォーカスが戻ったボタンの onfocus の中', () =>
    withWindowFocus(async () => {
      let next: any;
      let armed = false;
      const app: any = createApp('#app', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({}, input()) }, () =>
        button({ class: 'op', onfocus: () => { if (armed && !next) { app.unmount(); next = nextApp(); } } }, 'o'));
      $('.op').focus();
      app.dlg.open = true;
      app.renderNow();
      await until(() => $('.ric-dialog').contains(document.activeElement), 'dialog が開く');
      armed = true;
      app.dlg.open = false;
      app.renderNow();
      expect(next).toBeTruthy();
      await expectNextWorks(next);
    }, setup));

  it('描き直しで消える欄の onblur の中と、unmount() が消す欄の onblur の中', () =>
    withWindowFocus(async () => {
      for (const how of ['redraw', 'unmount'] as const) {
        let next: any;
        const swap = () => { if (!next) { app.unmount(); next = nextApp(); } };
        const app: any = createApp('#app', { k: true, theme: createTheme({ palette: 'dark' }) }, (s: any) =>
          div(s.k ? input({ class: 'f', onblur: swap }) : span('gone'), span('after')));
        $('.f').focus();
        if (how === 'redraw') { app.k = false; app.renderNow(); } else app.unmount();
        swap(); // WebKit は、消した欄の blur を知らせない
        await expectNextWorks(next);
      }
    }, setup));

  it('描き始める前の新しいアプリに、代入・部品の追加・renderNow・unmount をしてもよい', async () => {
    let next: any;
    let dropped: any;
    const app: any = createApp('#app', { k: false }, (s: any) => {
      if (s.k) {
        s.unmount();
        dropped = nextApp();
        dropped.unmount();
        next = createApp('#app', { n: 1 } as any, (x: any) => div({ id: 'late' }, `n${x.n}`, x.tabs()));
        next.n = 2;
        next.tabs = createUiTabs({ items: [{ key: 'a', label: 'A', children: 'c' }] });
        next.renderNow();
        expect($('#late')).toBeNull();
      }
      return div('old');
    });
    app.k = true;
    app.renderNow();
    expect($('#late').textContent).toBe('n2Ac');
    next.n = 3;
    await next.nextRender();
    expect($('#late').textContent).toBe('n3Ac');
    next.unmount();
    expectGone(next);
    expectGone(dropped);
  });
});
