// 実ブラウザ: createUiTweakPanel の閉じた folder (2.0.0-alpha.54 の試作、設計書 §85.5)。
//
// 6 部品 (dialog・menu・popover・collapseBox・accordion・splitter) と同じ扱いにそろえる:
// folder の行は初めて開いたときに作り、閉じても文書に残す (inert)。閉じている間は行を作らず
// (`keys` の `get` も呼ばない)、本文の箱を島にして、閉じたときの DOM のまま止める。開くと、今の state で描き直す。
//
// 確かめること (tests/browser/closedContent.test.ts と同じ形):
//   1. 閉じている間に state を変えても、開き直すと、同じ state で最初から開いて作ったパネル (お手本) と
//      中身 (HTML・入力欄の値・チェック・select の値) が同じになる。開閉と変更の順番を 6 通り。入れ子の folder の開閉も混ぜる。
//   2. 一度も開いていない folder は行を作らない。閉じている間は get を呼ばず、DOM は閉じたときのまま。
//   3. 入れ子: 親を閉じると子もまとめて止まる。親が閉じている間に openFolders で子を開いても、親を開くと正しく出る。
//   4. folder の中の欄にフォーカスがあるまま、state で閉じて値を変えて同じ処理で開き直しても、欄に今の値が出る。
//   5. summary は閉じている間だけ、inert と ARIA は今までどおり。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, until } from '../_helpers/dom.js';

injectStyles(document);
const { span } = tags as any;

const running = (): Animation[] => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
const settle = async (app: any): Promise<void> => {
  await until(() => running().length === 0, '動きが終わる', 6000);
  await flush();
  app.renderNow();
  await until(() => running().length === 0, '動きが終わる', 6000);
  await flush();
};

// パネルのデータ: 上の段の行 1 つと、folder f (中に入れ子の folder f.sub)
type Params = { top: number; f: Record<string, unknown> };
type Plain = { params: Params; fOpen: boolean; subOpen: boolean };
const initialParams = (): Params => ({
  top: 1,
  f: { num: 1, txt: 'A', chk: false, color: '#ff0000', mode: 'a', sub: { deep: 1, dtxt: 'x' } },
});

// 描く関数。get の呼ばれた回数を数える (閉じている間は呼ばれないこと)
const counter = { fGet: 0, subGet: 0, topGet: 0 };
const render = (s: any) =>
  s.tweak({
    data: s.params,
    // 開閉はアプリが持つ (利用アプリと同じ形)。f.sub は f が閉じていても openFolders に入れられる
    openFolders: [...(s.fOpen ? ['f'] : []), ...(s.subOpen ? ['f.sub'] : [])],
    keys: {
      topCalc: { get: () => { counter.topGet += 1; return s.params.top * 2; } },
      f: {
        summary: `sum ${String((s.params.f as any).txt)}`,
        keys: {
          mode: { type: 'select', options: ['a', 'b', 'c'] },
          calc: { get: () => { counter.fGet += 1; return Number((s.params.f as any).num) * 10; } },
          sub: {
            summary: `subsum ${String(((s.params.f as any).sub as any)?.dtxt)}`,
            keys: { dcalc: { get: () => { counter.subGet += 1; return Number(((s.params.f as any).sub as any)?.deep) + 100; } } },
          },
        },
        // folder の末尾の自由な行 (Tier3 の folder 版)
        rows: [span({ class: 'frow' }, `rows ${String((s.params.f as any).txt)}`)],
      },
    },
  });

const mount = (plain: Plain, id: string) => {
  const root = document.createElement('div');
  root.id = id;
  document.body.appendChild(root);
  const app: any = createApp(`#${id}`, { ...structuredClone(plain), tweak: createUiTweakPanel() } as any, render as any);
  return { root, app };
};

const fInner = (root: Element): Element | null => root.querySelector('[data-ricdom-tweak-key="f"] > .ric-tweak-folder__body > .ric-tweak-folder__body-inner');
const subInner = (root: Element): Element | null => root.querySelector('[data-ricdom-tweak-key="f.sub"] > .ric-tweak-folder__body > .ric-tweak-folder__body-inner');

// 中身の比べ方: HTML (部品が振る番号は消す) と、入力欄の値・チェック・select の値
const snapshot = (el: Element | null) => ({
  html: (el?.innerHTML ?? '<none>').replace(/(ricdom-[a-z-]*?)\d+/g, '$1N'),
  values: [...(el?.querySelectorAll('input, select') ?? [])].map((i: any) => (i.type === 'checkbox' ? String(i.checked) : i.value)),
});

// 変更: 値・行の並び・行の増減・入れ子の開閉
const M1 = (app: any): void => {
  app.params = { ...app.params, top: 2, f: { ...app.params.f, num: 2, txt: 'B', chk: true, color: '#00ff00', mode: 'b', sub: { deep: 2, dtxt: 'y' } } };
  app.subOpen = true;
};
const M2 = (app: any): void => {
  const { chk: _chk, ...rest } = app.params.f;
  // chk を消し、extra を足し、並びを変える
  app.params = { ...app.params, top: 3, f: { extra: 5, ...rest, txt: 'C', mode: 'c', sub: { deep: 3, dtxt: 'z', more: true } } };
  app.subOpen = false;
};
const M3 = (app: any): void => {
  app.params = { ...app.params, top: 4, f: { ...app.params.f, num: 4, txt: '', color: '#0000ff', sub: { deep: 4, dtxt: '' } } };
  app.subOpen = true;
};

type Step = 'open' | 'close' | 'wait' | 'now' | 'm1' | 'm2' | 'm3';
const SEQS: Record<string, Step[]> = {
  '閉じきってから変えて開く': ['open', 'wait', 'close', 'wait', 'm1', 'open', 'wait'],
  '閉じる途中で変えて開き直す': ['open', 'wait', 'close', 'now', 'm1', 'open', 'wait'],
  '一度も開かずに変えて開く': ['m1', 'open', 'wait'],
  '閉じている間に 2 回変える・2 回開き直す': ['open', 'wait', 'close', 'wait', 'm1', 'wait', 'm2', 'open', 'wait', 'close', 'now', 'm3', 'wait', 'open', 'wait'],
  '連打と変更を描画なしで混ぜる': ['open', 'wait', 'close', 'open', 'm1', 'close', 'm2', 'open', 'close', 'now', 'open', 'now', 'close', 'm3', 'open', 'wait'],
  '閉じた状態で終える (閉じている間の中身は見ない)': ['open', 'wait', 'm1', 'close', 'wait', 'm2', 'open', 'wait', 'close', 'wait'],
};

let errors: ReturnType<typeof vi.spyOn> | undefined;
let warns: ReturnType<typeof vi.spyOn> | undefined;
afterEach(() => {
  errors?.mockRestore();
  warns?.mockRestore();
  errors = undefined;
  warns = undefined;
  document.body.innerHTML = '';
});

const plainOf = (app: any): Plain => ({ params: structuredClone({ top: app.params.top, f: app.params.f }), fOpen: true, subOpen: app.subOpen });

describe('tweakPanel の folder: 閉じている間に変えた state が、開き直すと出る', () => {
  for (const [title, seq] of Object.entries(SEQS)) {
    it(title, async () => {
      errors = vi.spyOn(console, 'error');
      warns = vi.spyOn(console, 'warn');
      document.body.style.setProperty('--ric-duration', '120ms');
      const t = mount({ params: initialParams(), fOpen: false, subOpen: false }, 'app');
      await flush();
      let isOpen = false;
      for (const step of seq) {
        if (step === 'open') { t.app.fOpen = true; isOpen = true; }
        else if (step === 'close') { t.app.fOpen = false; isOpen = false; }
        else if (step === 'wait') await settle(t.app);
        else if (step === 'now') t.app.renderNow();
        else ({ m1: M1, m2: M2, m3: M3 })[step](t.app);
      }
      await settle(t.app);
      // 編集中の欄 (フォーカスのある input) は入れ直さない決まり (設計書 §3.2)。closedContent.test.ts と同じく外してから比べる
      (document.activeElement as HTMLElement | null)?.blur?.();
      t.app.renderNow();
      if (!isOpen) {
        // 閉じて終えたら、開いて比べる
        t.app.fOpen = true;
        await settle(t.app);
        (document.activeElement as HTMLElement | null)?.blur?.();
        t.app.renderNow();
      }
      const got = snapshot(fInner(t.root));
      // 開いて中身が出ていること (お手本と同じでも、両方とも空では確かめにならない)
      expect(fInner(t.root)!.textContent).toContain(`rows ${String(t.app.params.f.txt)}`);
      expect(fInner(t.root)!.querySelector('[data-ricdom-tweak-key="f.calc"] input')).not.toBeNull();
      const o = mount(plainOf(t.app), 'oracle');
      await settle(o.app);
      const want = snapshot(fInner(o.root));
      o.app.unmount();
      expect(got).toEqual(want);
      t.app.unmount();
      expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
      expect(warns.mock.calls.map((c) => String(c[0]))).toEqual([]);
    });
  }
});

describe('tweakPanel の folder: 閉じている間は行を作らない・get を呼ばない', () => {
  it('一度も開いていない folder は行が無い。開くと作り、閉じても残る', async () => {
    document.body.style.setProperty('--ric-duration', '0s');
    const t = mount({ params: initialParams(), fOpen: false, subOpen: false }, 'app');
    await flush();
    // folder の見出しと本文の箱はある
    expect(t.root.querySelector('[data-ricdom-tweak-key="f"]')).not.toBeNull();
    expect(fInner(t.root)).not.toBeNull();
    // 行は無い (入れ子の folder も無い)
    expect(fInner(t.root)!.children.length).toBe(0);
    expect(t.root.querySelector('[data-ricdom-tweak-key="f.num"]')).toBeNull();
    expect(t.root.querySelector('[data-ricdom-tweak-key="f.sub"]')).toBeNull();
    // 上の段の行はある
    expect(t.root.querySelector('[data-ricdom-tweak-key="top"]')).not.toBeNull();

    t.app.fOpen = true; await settle(t.app);
    expect(t.root.querySelector('[data-ricdom-tweak-key="f.num"]')).not.toBeNull();
    expect(t.root.querySelector('[data-ricdom-tweak-key="f.sub"]')).not.toBeNull();

    t.app.fOpen = false; await settle(t.app);
    // 閉じても文書に残る (inert)
    const num = t.root.querySelector('[data-ricdom-tweak-key="f.num"]');
    expect(num).not.toBeNull();
    expect((t.root.querySelector('[data-ricdom-tweak-key="f"] > .ric-tweak-folder__body') as HTMLElement).inert).toBe(true);
    t.app.unmount();
  });

  it('閉じている間は get を呼ばず、DOM は閉じたときのまま。開くと今の state で描く', async () => {
    document.body.style.setProperty('--ric-duration', '0s');
    const t = mount({ params: initialParams(), fOpen: false, subOpen: true }, 'app');
    await flush();
    counter.fGet = 0; counter.subGet = 0; counter.topGet = 0;
    t.app.params = { ...t.app.params, f: { ...t.app.params.f, num: 5 } }; t.app.renderNow();
    // 一度も開いていない: folder の中の get は呼ばない。上の段の get は呼ぶ
    expect(counter.fGet).toBe(0);
    expect(counter.subGet).toBe(0);
    expect(counter.topGet).toBeGreaterThan(0);

    t.app.fOpen = true; await settle(t.app);
    expect(counter.fGet).toBeGreaterThan(0);
    expect(counter.subGet).toBeGreaterThan(0);
    const calcInput = () => t.root.querySelector('[data-ricdom-tweak-key="f.calc"] input') as HTMLInputElement;
    expect(calcInput().value).toBe('50');
    expect(fInner(t.root)!.textContent).toContain('rows A');

    t.app.fOpen = false; await settle(t.app);
    counter.fGet = 0; counter.subGet = 0;
    t.app.params = { ...t.app.params, f: { ...t.app.params.f, num: 6, txt: 'C' } }; t.app.renderNow();
    t.app.params = { ...t.app.params, f: { ...t.app.params.f, num: 7, txt: 'D' } }; t.app.renderNow();
    expect(counter.fGet).toBe(0);
    expect(counter.subGet).toBe(0);
    // 閉じたときのまま
    expect(calcInput().value).toBe('50');
    expect((t.root.querySelector('[data-ricdom-tweak-key="f.num"] input') as HTMLInputElement).value).toBe('5');
    expect(fInner(t.root)!.textContent).toContain('rows A');
    expect(fInner(t.root)!.textContent).not.toContain('rows D');
    // 見出しの summary は閉じている間も今の state (見出しは止めない)
    expect(t.root.querySelector('[data-ricdom-tweak-key="f"] > .ric-tweak-folder__header .ric-tweak-folder__summary')!.textContent).toBe('sum D');

    t.app.fOpen = true; await settle(t.app);
    expect(calcInput().value).toBe('70');
    expect((t.root.querySelector('[data-ricdom-tweak-key="f.num"] input') as HTMLInputElement).value).toBe('7');
    expect(fInner(t.root)!.textContent).toContain('rows D');
    t.app.unmount();
  });
});

describe('tweakPanel の folder: 入れ子', () => {
  it('親を閉じると子もまとめて止まる。開き直すと、どの段も今の state', async () => {
    document.body.style.setProperty('--ric-duration', '0s');
    const t = mount({ params: initialParams(), fOpen: true, subOpen: true }, 'app');
    await settle(t.app);
    const deep = () => t.root.querySelector('[data-ricdom-tweak-key="f.sub.deep"] input') as HTMLInputElement;
    const dcalc = () => t.root.querySelector('[data-ricdom-tweak-key="f.sub.dcalc"] input') as HTMLInputElement;
    expect(deep().value).toBe('1');
    expect(dcalc().value).toBe('101');

    t.app.fOpen = false; await settle(t.app);
    counter.subGet = 0;
    t.app.params = { ...t.app.params, f: { ...t.app.params.f, num: 9, sub: { deep: 8, dtxt: 'w' } } }; t.app.renderNow();
    // 子の folder は開いたまま (openFolders に入っている) だが、親が閉じているので止まる
    expect(counter.subGet).toBe(0);
    expect(deep().value).toBe('1');
    expect(dcalc().value).toBe('101');

    t.app.fOpen = true; await settle(t.app);
    expect(deep().value).toBe('8');
    expect(dcalc().value).toBe('108');
    expect((t.root.querySelector('[data-ricdom-tweak-key="f.num"] input') as HTMLInputElement).value).toBe('9');
    t.app.unmount();
  });

  it('親が閉じている間に openFolders で子を開いても、親を開くと子が開いて今の state で出る', async () => {
    document.body.style.setProperty('--ric-duration', '0s');
    const t = mount({ params: initialParams(), fOpen: true, subOpen: false }, 'app');
    await settle(t.app);
    // 子は閉じている (一度も開いていない) ので、子の行は無い
    expect(subInner(t.root)!.children.length).toBe(0);
    t.app.fOpen = false; await settle(t.app);
    t.app.subOpen = true;
    t.app.params = { ...t.app.params, f: { ...t.app.params.f, sub: { deep: 3, dtxt: 'q' } } };
    await settle(t.app);
    // 親が閉じている間は、子の見出しも閉じたときのまま (aria-expanded="false")
    const subHeader = () => t.root.querySelector('[data-ricdom-tweak-key="f.sub"] > .ric-tweak-folder__header') as HTMLElement;
    expect(subHeader().getAttribute('aria-expanded')).toBe('false');
    expect(subInner(t.root)!.children.length).toBe(0);

    t.app.fOpen = true; await settle(t.app);
    expect(subHeader().getAttribute('aria-expanded')).toBe('true');
    expect((t.root.querySelector('[data-ricdom-tweak-key="f.sub"] > .ric-tweak-folder__body') as HTMLElement).inert).toBe(false);
    expect((t.root.querySelector('[data-ricdom-tweak-key="f.sub.deep"] input') as HTMLInputElement).value).toBe('3');
    expect((t.root.querySelector('[data-ricdom-tweak-key="f.sub.dtxt"] input') as HTMLInputElement).value).toBe('q');
    t.app.unmount();
  });
});

describe('tweakPanel の folder: フォーカスのある欄', () => {
  it('folder の中の欄にフォーカスがあるまま state で閉じ、値を変えて同じ処理で開き直しても、欄に今の値が出る', async () => {
    document.body.style.setProperty('--ric-duration', '0s');
    const t = mount({ params: initialParams(), fOpen: true, subOpen: false }, 'app');
    await settle(t.app);
    const input = t.root.querySelector('[data-ricdom-tweak-key="f.txt"] input') as HTMLInputElement;
    input.focus();
    expect(document.activeElement).toBe(input);
    // 見出しを押さずに、state で閉じる
    t.app.fOpen = false; t.app.renderNow();
    t.app.params = { ...t.app.params, f: { ...t.app.params.f, txt: 'new' } };
    t.app.fOpen = true; t.app.renderNow();
    await settle(t.app);
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe('new');
    t.app.unmount();
  });
});

describe('tweakPanel の folder: 見出しと ARIA は今までどおり', () => {
  it('summary は閉じている間だけ。inert・aria-expanded・aria-controls・role は開閉で今までどおり', async () => {
    document.body.style.setProperty('--ric-duration', '0s');
    const t = mount({ params: initialParams(), fOpen: false, subOpen: false }, 'app');
    await flush();
    const header = () => t.root.querySelector('[data-ricdom-tweak-key="f"] > .ric-tweak-folder__header') as HTMLElement;
    const body = () => t.root.querySelector('[data-ricdom-tweak-key="f"] > .ric-tweak-folder__body') as HTMLElement;
    const summary = () => header().querySelector('.ric-tweak-folder__summary');
    expect(summary()!.textContent).toBe('sum A');
    expect(header().getAttribute('aria-expanded')).toBe('false');
    expect(header().getAttribute('aria-controls')).toBe(body().id);
    expect(body().getAttribute('aria-labelledby')).toBe(header().id);
    expect(body().getAttribute('role')).toBe('region');
    expect(body().inert).toBe(true);
    expect(body().hasAttribute('hidden')).toBe(false);

    t.app.fOpen = true; await settle(t.app);
    expect(summary()).toBeNull();
    expect(header().getAttribute('aria-expanded')).toBe('true');
    expect(body().inert).toBe(false);

    t.app.fOpen = false; await settle(t.app);
    expect(summary()!.textContent).toBe('sum A');
    expect(body().inert).toBe(true);
    t.app.unmount();
  });

  it('見出しを押すと onOpenFoldersChange(next, { reason: "user", path }) が来る (アプリが開閉を持つ)', async () => {
    document.body.style.setProperty('--ric-duration', '0s');
    document.body.innerHTML = '<div id="app"></div>';
    const calls: unknown[][] = [];
    const app: any = createApp('#app', { params: initialParams(), open: [] as string[], tweak: createUiTweakPanel() } as any, (s: any) =>
      s.tweak({ data: s.params, openFolders: s.open, onOpenFoldersChange: (next: string[], d: unknown) => { calls.push([next, d]); app.open = next; } }),
    );
    await flush();
    const header = () => document.querySelector('[data-ricdom-tweak-key="f"] > .ric-tweak-folder__header') as HTMLElement;
    header().click(); await settle(app);
    expect(calls).toEqual([[['f'], { reason: 'user', path: 'f' }]]);
    expect(document.querySelector('[data-ricdom-tweak-key="f.num"]')).not.toBeNull();
    header().click(); await settle(app);
    expect(calls[1]).toEqual([[], { reason: 'user', path: 'f' }]);
    expect(header().getAttribute('aria-expanded')).toBe('false');
    app.unmount();
  });
});
