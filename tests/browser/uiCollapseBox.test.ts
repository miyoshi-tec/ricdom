// 実ブラウザ回帰テスト: createUiCollapseBox の開閉で実 height が変わる (設計書 F)。
// jsdom はレイアウトと transition を持たないため、ここでのみ検証できる。
// 2.0.0-alpha.53 (設計書 §85) から、伸び縮みは CSS の grid の行 (列) の 0fr → 1fr だけで、JS は中身を測らず、
// 動きの終わりも待たない。閉じても中身は文書に残り、箱は inert。時間はテーマの --ric-duration
// (部品の `duration` / `easing` / `isAnimating()` は廃止)。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { createTheme } from '../../src/ui/theme.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, place, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

// 有限の長さで動いている物が全部終わるまで待ち、そのあと描画を 1 回待つ。遅い CI の WebKit では、動きが終わりになった
// 時点で、箱がまだ最後の大きさになっていないことがあった (高さ 0 のはずが 0.09px。2026-12-23 の CI で 1 回)。
// animationInterrupt.test.ts の allSettled と同じ待ち方
const motionDone = async (): Promise<void> => {
  await until(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity), '動きが終わる');
  await flush();
};

describe('実ブラウザ: createUiCollapseBox', () => {
  it('開くと実 height (getBoundingClientRect) が content の自然サイズまで変化する。inline の height は使わない', async () => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '50ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    let visible = false;
    const handle = createApp('#app', {}, () =>
      box ? box({ open: visible }, { tag: 'p', style: { margin: '0', height: '120px' }, children: ['content'] }) : null,
    );
    box = place(handle, createUiCollapseBox());
    await flush();
    // 閉じていても箱は文書にある。高さ 0 で、操作できない
    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    expect(el).not.toBeNull();
    expect(el.getBoundingClientRect().height).toBe(0);
    expect(el.inert).toBe(true);

    visible = true;
    handle.renderNow();
    await flush();
    await motionDone();

    expect(app.querySelector('.ric-collapse-box')).toBe(el);
    expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(119);
    expect(el.inert).toBe(false);
    expect(el.style.height).toBe('');
  });

  it('閉じると実 height が 0 に向けて変化し、完了後は高さ 0 で隠れる (中身は文書に残る)', async () => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '50ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    let visible = true;
    const handle = createApp('#app', {}, () =>
      box ? box({ open: visible }, { tag: 'p', style: { margin: '0', height: '120px' }, children: ['content'] }) : null,
    );
    box = place(handle, createUiCollapseBox());
    await flush();
    await motionDone(); // 開く動きが終わるのを待つ
    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(119);

    visible = false;
    handle.renderNow();
    await flush();
    await motionDone();

    expect(el.getBoundingClientRect().height).toBe(0);
    expect(el.inert).toBe(true);
    expect(getComputedStyle(el).visibility).toBe('hidden');
    expect(el.querySelector('p')!.textContent).toBe('content');
  });
});

// 2.0.0-alpha.36: サンプル 14 (JSON エディタ) を書く過程で見つかった。中身が空のまま開くと、
// 測った大きさが 0 なので `height: 0px → 0px` になり、transition が起きない = transitionend が
// 来ない。「開いている途中」の状態が 700ms の保険のタイマーまで続き、その間は height: 0px が
// 付いたままなので、**開いた直後に足した中身が見えない** (空のフォルダを開いてから値を足す操作)。
// 2.0.0-alpha.53 からは中身を測らず「途中」の状態も無いが、回帰の見張りとして残す。
describe('実ブラウザ: createUiCollapseBox を中身が空のまま開いても、後から足した中身がすぐ見える (2.0.0-alpha.36)', () => {
  const mount = async (direction: 'vertical' | 'horizontal' | 'both') => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '50ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    const data = { visible: false, rows: [] as string[] };
    const handle = createApp('#app', {}, () =>
      box ? box({ direction, open: data.visible }, data.rows.map((r) => ({ tag: 'p', style: { margin: '0', height: '30px', width: '80px' }, children: [r] }))) : null,
    );
    box = place(handle, createUiCollapseBox());
    await flush();
    return { app, handle, data };
  };

  for (const direction of ['vertical', 'horizontal', 'both'] as const) {
    it(`direction: '${direction}' — 空で開いて 100ms 後に中身を足すと、すぐ見える`, async () => {
      const { app, handle, data } = await mount(direction);
      data.visible = true;
      handle.renderNow();
      await flush(100);
      const el = app.querySelector('.ric-collapse-box') as HTMLElement;
      expect(el, '前提: 箱は描かれている').not.toBeNull();

      const t0 = performance.now();
      data.rows = ['a', 'b'];
      handle.renderNow();
      await until(() => el.getBoundingClientRect().height >= 59 && el.getBoundingClientRect().width >= 79, '中身が見える大きさになる', 2000);
      expect(performance.now() - t0, '時間切れを待っていない').toBeLessThan(300);
      handle.unmount();
    });
  }

  it('中身があるときの開くアニメーションは途中の高さを通る', async () => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '300ms');
    let box: ReturnType<typeof createUiCollapseBox>;
    const data = { visible: false };
    const handle = createApp('#app', {}, () => (box ? box({ open: data.visible }, { tag: 'p', style: { margin: '0', height: '200px' }, children: ['x'] }) : null));
    box = place(handle, createUiCollapseBox());
    await flush();
    data.visible = true;
    handle.renderNow();
    const seen: number[] = [];
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const el = app.querySelector('.ric-collapse-box') as HTMLElement | null;
      if (el) seen.push(Math.round(el.getBoundingClientRect().height));
    }
    expect(seen.some((h) => h > 5 && h < 195), `途中の高さがある: ${seen.join(',')}`).toBe(true);
    handle.unmount();
  });
});

// 1 つの部品を一覧の行ごとに `key` で描く使い方 (2.0.0-alpha.54、利用アプリの報告)。部品の `key` は、描く箱の要素の
// key にもなる。alpha.53 では `id` (idFor) にだけ使われ、要素の key にならなかったので、増えた行の箱が、key の無い
// 兄弟 (末尾の「新しいフォルダ」の div) と位置で合わされて、その要素が使い回された。使い回された要素には
// @starting-style が当たらず、開く動きにならなかった。
describe('実ブラウザ: createUiCollapseBox の key は要素の key にもなる', () => {
  const rowsApp = (rows: string[]) => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '300ms');
    const handle: any = createApp('#app', { rows, box: createUiCollapseBox() } as any, (s: any) => ({
      tag: 'div',
      class: 'list',
      children: [
        ...s.rows.map((p: string) => s.box({ key: p, open: true }, { tag: 'span', children: [p] })),
        { tag: 'div', class: 'new-folder', children: ['new folder'] }, // key の無い兄弟
      ],
    }));
    const boxOf = (p: string): HTMLElement | null => app.querySelector(`#${CSS.escape(handle.box.idFor(p))}`);
    return { app, handle, boxOf };
  };

  it('key の無い兄弟の前に増えた行の箱は、新しい要素で、開く動きで現れる (兄弟の要素は使い回さない)', async () => {
    const { app, handle, boxOf } = rowsApp([]);
    await flush();
    const sibling = app.querySelector('.new-folder') as HTMLElement;
    expect(sibling).not.toBeNull();

    handle.rows = ['a'];
    handle.renderNow();
    const a = boxOf('a')!;
    expect(a).not.toBeNull();
    expect(a).not.toBe(sibling); // 兄弟の要素を使い回していない
    expect(app.querySelector('.new-folder')).toBe(sibling); // 兄弟は同じ要素のまま
    expect(sibling.isConnected).toBe(true);
    expect(getComputedStyle(a).getPropertyValue('--ric-duration').trim()).toBe('300ms');
    expect(a.getAnimations().length, '開く動きが走っている').toBeGreaterThan(0);
    await motionDone();

    // すでにある行の前に増えた行も同じ。前からある行の箱は同じ要素のまま
    handle.rows = ['b', 'a'];
    handle.renderNow();
    const b = boxOf('b')!;
    expect(b).not.toBe(a);
    expect(boxOf('a')).toBe(a);
    expect(app.querySelector('.new-folder')).toBe(sibling);
    expect(b.getAnimations().length, '開く動きが走っている').toBeGreaterThan(0);
    // 数えるのは動いている物だけ。終わった動き (playState が 'finished') は、次の画面の更新まで getAnimations() に残ることが
    // あり、上の motionDone はそれを待たない (2026-12-22 の CI の WebKit で落ちた。重い状態の WebKit で 2,687 回中 579 回残った)
    expect(a.getAnimations().filter((m) => m.playState !== 'finished').length, '前からある行は動かない').toBe(0);
    handle.unmount();
  });
});

// 資料に書く事実: 開いた状態で新しく作られた箱 (要素) は、開く動きで現れる。アプリの最初の描画で開いている箱も同じ
// (ページを開いたとき、開いている箱は 0 の高さから開く)。
describe('実ブラウザ: 開いた状態で作られた箱 (事実)', () => {
  it('最初の描画で開いている箱も、開く動きで現れる', async () => {
    const app = setupApp();
    app.style.setProperty('--ric-duration', '300ms');
    const handle: any = createApp('#app', { box: createUiCollapseBox({ open: true }, { tag: 'p', style: { margin: '0', height: '100px' }, children: ['x'] }) } as any, (s: any) => s.box());
    const el = app.querySelector('.ric-collapse-box') as HTMLElement;
    expect(el.getAnimations().length).toBeGreaterThan(0);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(el.getBoundingClientRect().height).toBeLessThan(99); // 途中の高さ
    await motionDone();
    expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(99);
    handle.unmount();
  });
});

// 資料 (SPEC の createUiCollapseBox、llms-full の collapse box) に載せた書き方の見張り (2.0.0-alpha.54、設計書 §85.7):
// ページを開いたときの開く動きを止めたいアプリは、最初の描画の間だけ、自分のマウント先の中の --ric-duration を 0s にし、
// ブラウザにスタイルを計算させてから戻す。新しい API は無い。ページ全体の切り替え (<html> のクラス) は使わない:
// 同じページのほかのアプリは、それぞれの最初の描画で今までどおり動く。あとで開いた箱・足した箱も動く。
// 計り方: transitionrun のできごとを数える (getAnimations や大きさの読み取りはスタイルを計算させ、結果を変えるので使わない)。
// 試した形と結果は設計書 §85.7 (すぐ戻すと動く。rAF 1 回のあとで戻すと Chromium では動く)。
describe('実ブラウザ: 最初の描画の開く動きを止める書き方 (資料の例)', () => {
  it('そのアプリの最初の描画で開いている箱は動かない。あとの箱と、同じページのほかのアプリの箱は動く (テーマ付き)', async () => {
    const rule = document.createElement('style');
    rule.textContent = '.starting * { --ric-duration: 0s !important; }';
    document.head.appendChild(rule);
    document.body.innerHTML = '<div id="app"></div><div id="app2"></div>';
    const runs: string[] = [];
    const onRun = (e: Event): void => {
      const t = e.target as HTMLElement;
      if (t.classList?.contains('ric-collapse-box')) runs.push(t.textContent ?? '');
    };
    document.addEventListener('transitionrun', onRun);
    const text = (t: string) => ({ tag: 'p', style: { margin: '0', height: '40px' }, children: [t] });
    const el = document.getElementById('app')!;
    try {
      // ── 資料の例と同じ形 (クラスはこのアプリのマウント先に) ──
      el.classList.add('starting');
      const handle: any = createApp(el, {
        theme: createTheme({ palette: 'aqua' }), // テーマがマウント先に書く --ric-duration (600ms) より、!important の規則が勝つ
        rows: ['a', 'b'],
        one: createUiCollapseBox({ open: true }, text('one')),
        later: createUiCollapseBox({ open: false }, text('later')),
        list: createUiCollapseBox(),
      } as any, (s: any) => ({ tag: 'div', children: [s.one(), s.later(), ...s.rows.map((r: string) => s.list({ key: r, open: true }, text(r)))] }));
      // 同じページのほかのアプリ (同じ処理の中で作る)。こちらは何もしないので、最初の描画で開く動きが出る
      const other: any = createApp('#app2', { box: createUiCollapseBox({ open: true }, text('other')) } as any, (s: any) => s.box());
      expect(el.classList.contains('starting'), '前提: createApp とテーマはマウント先のクラスに触らない').toBe(true);
      void el.offsetHeight; // ブラウザが、ここで最初のスタイルを動きの時間 0 で当てる
      el.classList.remove('starting');
      // ──
      await flush(100);
      expect(runs, 'そのアプリの最初の描画で開いている箱は動かず、ほかのアプリの箱は動く').toEqual(['other']);
      const one = el.querySelector('.ric-collapse-box') as HTMLElement;
      expect(one.getBoundingClientRect().height).toBeGreaterThanOrEqual(39);
      runs.length = 0;

      handle.later.open = true;
      handle.rows = ['a', 'b', 'c'];
      await flush(100);
      expect(new Set(runs), 'あとで開いた箱と、あとで足した行の箱は動く').toEqual(new Set(['later', 'c']));
      expect(getComputedStyle(one).getPropertyValue('--ric-duration').trim(), 'テーマの時間に戻っている').toBe('600ms');
      handle.unmount();
      other.unmount();
    } finally {
      document.removeEventListener('transitionrun', onRun);
      el.classList.remove('starting');
      rule.remove();
    }
  });
});
