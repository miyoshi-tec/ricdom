// target 未解決時の挙動 (設計書 §12)。
// v1 の 20 秒ポーリングは持たず、`DOMContentLoaded` を 1 回だけ待って再解決する。
// それでも見つからなければ console.error + 型付き NOOP になる。
// `<head>` 内 script のように、createApp() 呼び出し時点ではまだ target がパースされて
// いない典型ケースだけを救う、予測可能な挙動 (無限リトライはしない)。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { App } from '../src/types.js';
import { createUiTabs } from '../src/ui/tabs.js';
import { captureConsole, type CapturedConsole } from './_helpers/console.js';
import { fakePart, flush, flushMicrotasks } from './_helpers/dom.js';

/** document.readyState を 'loading' に固定する (jsdom は読み取り専用アクセサなので defineProperty で上書きする) */
const setReadyState = (value: DocumentReadyState): void => {
  Object.defineProperty(document, 'readyState', { value, configurable: true });
};

describe('target 未解決時: DOMContentLoaded を 1 回だけ待つ', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  const originalReadyState = document.readyState;

  beforeEach(() => {
    document.body.innerHTML = '';
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    errorSpy.mockRestore();
    setReadyState(originalReadyState);
  });

  it('document.readyState が loading の間に target が見つからない場合、即座には NOOP 扱いにしない (console.error を出さない)', () => {
    setReadyState('loading');
    createApp('#later', {}, () => ({ tag: 'div' }));
    // DOMContentLoaded を待っている間は「未解決かもしれない」だけなので、
    // v1 の 20 秒ポーリングのように即 console.error は出さない。
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('DOMContentLoaded 発火後に target が存在すれば、そこへ同期描画される', async () => {
    setReadyState('loading');
    const handle = createApp('#later', { n: 1 }, (s) => ({ tag: 'div', id: 'out', children: [String(s.n)] }));

    // <head> 内 script が実行された後、body のパースが進んで target が現れる想定
    const target = document.createElement('div');
    target.id = 'later';
    document.body.appendChild(target);

    document.dispatchEvent(new Event('DOMContentLoaded'));
    await flush();

    expect(target.querySelector('#out')!.textContent).toBe('1');
    expect(errorSpy).not.toHaveBeenCalled();

    // 解決後は通常の App として state 変更にも反応する
    handle.n = 2;
    await flush();
    expect(target.querySelector('#out')!.textContent).toBe('2');
  });

  it('DOMContentLoaded より前の state 変更も、解決後の初回描画に引き継がれる', async () => {
    setReadyState('loading');
    const handle = createApp('#later', { n: 1 }, (s) => ({ tag: 'div', id: 'out', children: [String(s.n)] }));

    handle.n = 5; // まだ target が無い間の変更

    const target = document.createElement('div');
    target.id = 'later';
    document.body.appendChild(target);
    document.dispatchEvent(new Event('DOMContentLoaded'));
    await flush();

    expect(target.querySelector('#out')!.textContent).toBe('5');
  });

  it('DOMContentLoaded 発火後も target が見つからなければ console.error + NOOP になる', async () => {
    setReadyState('loading');
    const handle = createApp('#never', {}, () => ({ tag: 'div' }));

    document.dispatchEvent(new Event('DOMContentLoaded'));
    await flush();

    expect(errorSpy).toHaveBeenCalled();
    // NOOP: 任意のプロパティ読み書き・メソッド呼び出しが throw しない
    expect(() => {
      void (handle as unknown as Record<string, unknown>).anything;
      (handle as unknown as Record<string, unknown>).anything = 1;
      handle.renderNow();
    }).not.toThrow();
  });

  it('document.readyState が既に loading でない場合は、待たずに即 console.error + NOOP', () => {
    setReadyState('complete');
    const app = createApp('#does-not-exist-either', {}, () => ({ tag: 'div' }));
    expect(errorSpy).toHaveBeenCalled();
    expect(app).toBeTruthy();
  });
});

// マウント先がまだ無いアプリのハンドルを、描かれたアプリのハンドルと同じに使える。違うのは、描く場所が無いので
// renderNow() が何もしないことだけ。
// 時計は偽物にして (rAF と setTimeout の両方)、「あとから描かれないこと」を待たずに確かめる。
describe('target を待っている間のハンドル', () => {
  let error: CapturedConsole;
  const originalReadyState = document.readyState;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
    setReadyState('loading');
    error = captureConsole('error');
  });
  afterEach(() => {
    vi.useRealTimers();
    error.restore();
    setReadyState(originalReadyState);
  });

  /** body のパースが進んで target が現れ、DOMContentLoaded が起きる */
  const arrive = (): HTMLElement => {
    const el = document.createElement('div');
    el.id = 'late';
    el.innerHTML = '<i>loading</i>';
    document.body.appendChild(el);
    document.dispatchEvent(new Event('DOMContentLoaded'));
    return el;
  };
  /** Promise が、いま終わっているか */
  const ended = async (promise: Promise<unknown>): Promise<boolean> => {
    let done = false;
    void promise.then(() => { done = true; });
    await flushMicrotasks();
    await flushMicrotasks();
    return done;
  };

  it('render に関数を代入すると、その関数で描き始める。読むと新しい関数で、state には書かれない', () => {
    const state = { n: 1 };
    const app = createApp('#late', state, (s) => ({ tag: 'p', children: [`old${s.n}`] }));
    const next: App<{ n: number }>['render'] = (s) => ({ tag: 'b', children: [`new${s.n}`] });
    app.render = next;
    expect(app.render).toBe(next);

    const el = arrive();
    expect(el.querySelector('b')?.textContent).toBe('new1');
    expect(el.querySelector('p')).toBeNull();
    expect(app.render).toBe(next);
    expect(Object.keys(state)).toEqual(['n']);
    expect(error.messages()).toEqual([]);
  });

  for (const when of ['待っている間', '描かれたあと']) {
    it(`予約名への違う代入は、知らせて無視する。delete も無視する (${when})`, () => {
      const state: Record<string, unknown> = { n: 1 };
      const render = (): { tag: string } => ({ tag: 'p' });
      const app = createApp('#late', state, render) as unknown as Record<string, unknown>;
      if (when === '描かれたあと') arrive();

      const names = ['render', 'renderNow', 'nextRender', 'unmount', 'refs'];
      const own = names.map((name) => app[name]);
      for (const name of names) app[name] = 1;
      expect(error.messages()).toEqual([
        'ricdom: render must be a function.',
        ...names.slice(1).map((name) => `ricdom: "${name}" is a reserved name and cannot be assigned.`),
      ]);
      for (const name of names) expect(delete app[name]).toBe(true);
      expect(names.map((name) => app[name])).toEqual(own);
      expect(app.render).toBe(render);
      expect(state).toEqual({ n: 1 });

      if (when === '待っている間') expect(arrive().querySelector('p')).not.toBeNull();
      (app as unknown as App<object>).unmount();
    });
  }

  it('unmount() すると、target が現れても描かない。そのあとは、unmount したアプリと同じ', async () => {
    let draws = 0;
    const app = createApp('#late', { n: 1 }, () => { draws += 1; return { tag: 'p' }; });
    app.unmount();
    const el = arrive();
    app.n = 2;
    app.renderNow();
    app.unmount();
    const next = app.nextRender();
    expect(await ended(next), 'すぐには終わらない (呼び直す書き方がページを止めないように)').toBe(false);
    vi.runAllTimers();
    expect(await ended(next), '次の timer で終わる').toBe(true);

    expect(draws).toBe(0);
    expect(el.innerHTML).toBe('<i>loading</i>');
    expect(app.n).toBe(2);
    expect(app.refs.size).toBe(0);
    expect(error.messages()).toEqual([]);
  });

  it('unmount() すると、target を探すのもやめる (見つからなくても知らせない)。portalTo の要素にも何も残さない', () => {
    const layer = document.body.appendChild(document.createElement('div'));
    const app = createApp('#late', {}, () => ({ tag: 'p' }), { portalTo: layer });
    app.unmount();
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(error.messages()).toEqual([]);
    expect(layer.childNodes.length).toBe(0);
  });

  it('nextRender() は、最初の描画のあとで終わる', async () => {
    const app = createApp('#late', {}, () => ({ tag: 'p' }));
    const next = app.nextRender();
    app.renderNow(); // 描く場所が無いので、何もしない
    vi.runAllTimers();
    expect(await ended(next)).toBe(false);
    arrive();
    expect(await ended(next)).toBe(true);
    app.unmount();
  });

  it('nextRender() は、描画が来ないと決まったときにも終わる (unmount、target が見つからない)', async () => {
    const one = createApp('#late', {}, () => ({ tag: 'p' }));
    const waiting = one.nextRender();
    one.unmount();
    expect(await ended(waiting), 'unmount').toBe(true);

    const two = createApp('#late', {}, () => ({ tag: 'p' }));
    const { nextRender } = two;
    const lost = two.nextRender();
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(error.messages()).toEqual(['ricdom: target "#late" was not found (also not after DOMContentLoaded).']);
    expect(await ended(lost), '見つからなかった').toBe(true);
    // 見つからなかったあとに呼んだものも終わる
    const later = [two.nextRender(), nextRender()];
    vi.runAllTimers();
    expect(await ended(Promise.all(later))).toBe(true);
  });

  it('target が見つからなかったあとは、NOOP のアプリになる (何を読んでも、書いても、呼んでも、例外にも知らせにもならない)', () => {
    const app = createApp('#late', { n: 1 }, () => ({ tag: 'p' })) as any;
    document.dispatchEvent(new Event('DOMContentLoaded'));
    error.clear();
    app.anything.deep.open = true;
    app.render = 1;
    app.refs = 1;
    app.n = 2;
    app.dlg.openAt(1);
    app.renderNow();
    app.unmount();
    expect(app.n === app.anything, 'どれを読んでも同じ物').toBe(true);
    expect(error.messages()).toEqual([]);
  });

  it('待っている間に取り出しておいた関数は、描き始めたあとも本物のアプリに届く', async () => {
    const app = createApp('#late', { n: 1 }, (s) => ({ tag: 'p', children: [String(s.n)] }));
    const { renderNow, nextRender, unmount } = app;
    const el = arrive();
    app.n = 2;
    renderNow();
    expect(el.querySelector('p')!.textContent).toBe('2');

    const next = nextRender();
    app.n = 3;
    vi.runAllTimers();
    expect(await ended(next)).toBe(true);
    expect(el.querySelector('p')!.textContent).toBe('3');

    unmount();
    expect(el.childNodes.length).toBe(0);
  });

  it('待っている間に読んでおいた 1 段目のオブジェクトと配列も、描き始めたあとの変更で描き直す', () => {
    const app = createApp('#late', { list: ['a'] }, (s) => ({ tag: 'p', children: [s.list.join()] }));
    const { list } = app;
    list.push('b');
    const el = arrive();
    expect(el.querySelector('p')!.textContent).toBe('a,b');
    list.push('c');
    vi.runAllTimers();
    expect(el.querySelector('p')!.textContent).toBe('a,b,c');
    app.unmount();
  });

  it('待っている間に何度変えても、描くのは target が現れたときの 1 回だけ', () => {
    let draws = 0;
    const app = createApp('#late', { n: 1 }, () => { draws += 1; return { tag: 'p' }; });
    app.n = 2;
    vi.runAllTimers();
    app.n = 3;
    arrive();
    expect(draws).toBe(1);
    vi.runAllTimers();
    expect(draws).toBe(1);
    app.unmount();
  });

  it('state に置いた部品も、待っている間に置き換えた部品も、最初の描画に入って動く。unmount() で描かれなければ、登録もされない', () => {
    const items = [{ key: 'a', label: 'A', children: 'first' }, { key: 'b', label: 'B', children: 'second' }];
    const app = createApp('#late', { tabs: createUiTabs({ items }), more: createUiTabs({ items }) }, (s) => ({ tag: 'section', children: [s.tabs(), s.more()] }));
    app.tabs = createUiTabs({ items, value: 'b' });
    const el = arrive();
    expect([...el.querySelectorAll('[aria-selected="true"]')].map((tab) => tab.textContent)).toEqual(['B', 'A']);
    expect(el.querySelector('[role="tabpanel"]:not([inert])')!.textContent).toBe('second');
    (el.querySelector('[role="tab"]') as HTMLElement).click();
    vi.runAllTimers();
    expect(el.querySelector('[aria-selected="true"]')!.textContent).toBe('A');
    app.unmount();
    el.remove();

    const calls: string[] = [];
    const part = fakePart({ attach: () => { calls.push('attach'); }, dispose: () => { calls.push('dispose'); } });
    const never = createApp('#late', { part } as Record<string, unknown>, () => ({ tag: 'p' }));
    never.other = part;
    never.unmount();
    arrive();
    expect(calls).toEqual([]);
    expect(error.messages()).toEqual([]);
  });

  // 前は「登録されていない。何も描かない」というエラーが出ていた (登録はまだなだけで、描かれる)
  it('待っている間に部品の指定へ代入しても、知らせは出ず、最初の描画に入る', () => {
    const items = [{ key: 'a', label: 'A', children: 'first' }, { key: 'b', label: 'B', children: 'second' }];
    const app = createApp('#late', { tabs: createUiTabs({ items }) }, (s) => s.tabs());
    app.tabs.value = 'b';
    expect(error.messages()).toEqual([]);
    expect(arrive().querySelector('[aria-selected="true"]')!.textContent).toBe('B');
    window.dispatchEvent(new Event('load'));
    expect(error.messages()).toEqual([]);
    app.unmount();
  });

  // ページの本文の <script> も、読み込みの途中に動く。登録し忘れは、読み込みが終わったところで知らせる
  it('登録されない部品への代入は、読み込みの途中なら、読み込みが終わったときに 1 回知らせる', () => {
    const tabs = createUiTabs({ items: [{ key: 'a', label: 'A' }] });
    tabs.value = 'a';
    tabs.value = 'b';
    expect(error.messages()).toEqual([]);
    window.dispatchEvent(new Event('load'));
    expect(error.messages()).toHaveLength(1);
    expect(error.messages()[0]).toContain('is not registered with an app');
  });
});
