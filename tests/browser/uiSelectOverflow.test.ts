// 実ブラウザ契約テスト: uiSelect は、選んだ選択肢の文字が幅より長くても 1 行に収まり、
// 「…」で省略される (2.0.0-alpha.30、App-K の報告)。
//
// 背景: `.ric-select` は `appearance: base-select` で描く。この見た目では、選んだ文字は
// 普通の文字として流し込まれ、幅が足りないと折り返す (OS の見た目のセレクトは 1 行で切る)。
// 高さは `--ric-control-h` 固定なので、折り返した行が枠の上下にはみ出して前後の行と重なる。
// tweak パネルの行 (セレクトの幅は 100px 前後) では「S45C（炭素鋼）」程度の長さで起きる。
// `.ric-select` に nowrap / overflow / text-overflow を足すだけでは直らない (文字は切れるが
// 「…」が出ず、右端の矢印が枠の外へ押し出される。実測)。
//
// 直し方: セレクトの先頭に `<button><selectedcontent></selectedcontent></button>` を置く。
// `<selectedcontent>` は、選んだ option の中身をブラウザが写して入れる要素で、ここに
// 省略の CSS を当てる。中身はブラウザが書くので ricdom の差分の対象から外す (island)。
//
// jsdom にはレイアウトも base-select も無いので、実ブラウザでしか検証できない。
//
// base-select の有無で分ける (ブラウザの名前では分けない)。無いブラウザでは、<select> は option 以外の子
// (先頭の <button> と <selectedcontent>) を描かず、OS の見た目で、選ばれている option の文字を 1 行で描く。
// そのブラウザで ricdom が約束するのは: 枠の高さは 1 行分のまま / 値・選択・フォーカスは state と利用者の
// 操作のとおり / 中のボタンは Tab で止まらない / <selectedcontent> を知らないブラウザでは写し直しの代入を
// しない (src/dom.ts の reapplySelectValue)。これらは、どのブラウザでも走るテストで確かめる。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { uiSelect } from '../../src/ui/select.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { flush, place, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

const LONG = 'PLA（樹脂・3Dプリント用）';
const OPTIONS = [LONG, 'POM（樹脂・ポリアセタール）', 'S45C（炭素鋼）', 'A5052（アルミ）', '任意'];

// 詰めた行 (alpha.54 までの density: 'compact' の代わりに --ric-space を小さく) の中で確かめる
const themedApp = (width: number): HTMLDivElement => {
  const app = setupApp();
  applyTheme(app, { palette: 'light', style: { '--ric-space': '.25em' } });
  app.style.width = `${width}px`;
  app.style.fontSize = '13px';
  return app;
};

const selectOf = (root: ParentNode): HTMLSelectElement => root.querySelector('select.ric-select') as HTMLSelectElement;
const shownText = (sel: HTMLSelectElement): string => sel.querySelector('selectedcontent')?.textContent ?? '(selectedcontent なし)';

// 機能の検出: appearance: base-select (と <selectedcontent>)。公開資料では Chromium 135+ にあり、
// Firefox と Safari (CI の Firefox 141・WebKit 26) には無い
const HAS_BASE_SELECT = CSS.supports('appearance', 'base-select');

// 外形の高さが 1 行分のままか。base-select のブラウザでは、枠の内側に中身が収まっているか (折り返しも横あふれも
// 無い) も見る (中身を流し込むのは base-select だけ。無いブラウザは OS の見た目で 1 行に切って描く)
// 1 行分の外形 = 行の高さ + 上下の余白 + 枠 (2.0.0-alpha.55、CSS の B 案。alpha.54 までは --ric-control-h)
const expectFits = (sel: HTMLSelectElement, label: string): void => {
  const cs = getComputedStyle(sel);
  const oneLine = parseFloat(cs.lineHeight) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 2;
  expect(oneLine, `${label}: 前提 = 行の高さが数で決まっている`).toBeGreaterThan(0);
  expect(sel.getBoundingClientRect().height, `${label}: 外形の高さ`).toBeCloseTo(oneLine, 0);
  if (!HAS_BASE_SELECT) return;
  expect(getComputedStyle(sel).appearance, `${label}: 前提 = base-select で描いている`).toBe('base-select');
  expect(sel.scrollHeight, `${label}: 中身の高さ ≤ 枠の内寸`).toBeLessThanOrEqual(sel.clientHeight);
  expect(sel.scrollWidth, `${label}: 中身の幅 ≤ 枠の内寸`).toBeLessThanOrEqual(sel.clientWidth);
};

// 枠に出る文字。どのブラウザでも、選ばれている option の文字を見る (base-select の無いブラウザは、これをそのまま
// 描く)。base-select のブラウザでは、枠の中の <selectedcontent> (ブラウザが写した文字) も見る
const expectShown = (sel: HTMLSelectElement, text: string, what = '枠の中の文字'): void => {
  expect(sel.selectedOptions[0]?.textContent, `${what}: 選ばれている option`).toBe(text);
  if (HAS_BASE_SELECT) expect(shownText(sel), `${what}: <selectedcontent>`).toBe(text);
};

describe('実ブラウザ: uiSelect は選んだ文字が長くても枠に収まる (2.0.0-alpha.30)', () => {
  it('幅 112px で、どの選択肢を選んでも 1 行に収まり、長いものは省略される', async () => {
    const app = themedApp(112);
    const handle = createApp('#app', { v: LONG }, (s) => uiSelect({ value: s.v, options: OPTIONS }));
    await flush();
    const sel = selectOf(app);

    for (const opt of OPTIONS) {
      handle.v = opt;
      handle.renderNow();
      expect(sel.value).toBe(opt);
      expectFits(sel, opt);
      expectShown(sel, opt, `${opt}: 枠の中の文字`);
    }
  });

  it.runIf(HAS_BASE_SELECT)('base-select: 幅 112px で長い選択肢は「…」で省略され、右端の矢印の分の余白が残る', async () => {
    const app = themedApp(112);
    const handle = createApp('#app', { v: LONG }, (s) => uiSelect({ value: s.v, options: OPTIONS }));
    await flush();
    const sel = selectOf(app);

    // 長い選択肢は「…」で切れている (= 文字の箱が縮み、中身のほうが広い)。右端の矢印の分の
    // 余白が残っている (文字の箱の右端が、枠の右端より内側にある)
    handle.v = LONG;
    handle.renderNow();
    const sc = sel.querySelector('selectedcontent') as HTMLElement;
    expect(getComputedStyle(sc).textOverflow).toBe('ellipsis');
    expect(sc.scrollWidth).toBeGreaterThan(sc.clientWidth);
    expect(sc.getBoundingClientRect().right).toBeLessThan(sel.getBoundingClientRect().right - 10);
  });

  // 枠の中の文字の箱 (<selectedcontent>) は base-select だけにある。無いブラウザの 1 行の描き方は OS が決める
  it.runIf(HAS_BASE_SELECT)('base-select: 幅が足りていれば省略されず、全文が出る', async () => {
    const app = themedApp(320);
    createApp('#app', {}, () => uiSelect({ value: LONG, options: OPTIONS }));
    await flush();
    const sel = selectOf(app);
    expectFits(sel, LONG);
    expectShown(sel, LONG);
    const sc = sel.querySelector('selectedcontent') as HTMLElement;
    expect(sc.scrollWidth).toBeLessThanOrEqual(sc.clientWidth);
  });

  it('tweak パネルの行 (ラベルと並ぶ狭いセレクト) でも収まる', async () => {
    const app = themedApp(220);
    let tweak: ReturnType<typeof createUiTweakPanel>;
    const data = { material: LONG };
    const handle = createApp('#app', {}, () => (tweak ? tweak({ data, keys: { material: { type: 'select', options: OPTIONS } } }) : null));
    tweak = place(handle, createUiTweakPanel());
    await flush();
    const sel = selectOf(app);
    expect(sel.getBoundingClientRect().width).toBeLessThan(140); // 前提: 長い選択肢が入らない幅
    expectFits(sel, 'tweak の行');
    expectShown(sel, LONG);
  });

  it('一覧から選ぶと枠の中の文字が変わり、change が出る', async () => {
    const app = themedApp(112);
    const changes: string[] = [];
    const handle = createApp('#app', { v: LONG }, (s) =>
      uiSelect({
        value: s.v,
        options: OPTIONS,
        onchange: (ev) => {
          const next = (ev.target as HTMLSelectElement).value;
          changes.push(next);
          handle.v = next;
        },
      }),
    );
    await flush();
    const sel = selectOf(app);

    await userEvent.selectOptions(sel, '任意');
    await flush();
    expect(changes).toEqual(['任意']);
    expect(sel.value).toBe('任意');
    expectShown(sel, '任意');
    expectFits(sel, '選び直した後');
  });

  // ブラウザは、選ばれている option の文字が後から変わっても <selectedcontent> を写し直さない。
  // フォーカスが無ければ、コアが毎 render で select.value を入れ直すのでその render で追従する。
  // フォーカス中は編集中ガードで value を入れ直さないが、コアが「枠の中が古い」ときだけ
  // 写し直させる (2.0.0-alpha.35。alpha.30〜34 は、フォーカスが外れた後の render まで古い文字が
  // 残る「既知の制限」だった)。
  it('選んでいる選択肢の文字が後から変わったら、枠の中の文字も変わる (フォーカス中でも、その render で)', async () => {
    const app = themedApp(320);
    const handle = createApp('#app', { lang: 'en' }, (s) =>
      uiSelect({
        value: 'ja',
        options: [
          { value: 'en', label: s.lang === 'en' ? 'English' : '英語' },
          { value: 'ja', label: s.lang === 'en' ? 'Japanese' : '日本語' },
        ],
      }),
    );
    await flush();
    const sel = selectOf(app);
    expectShown(sel, 'Japanese');

    // フォーカスなし
    handle.lang = 'ja';
    handle.renderNow();
    expectShown(sel, '日本語');

    // フォーカスあり: 同じ render で枠の中も変わる。選択とフォーカスは動かない
    sel.focus();
    expect(document.activeElement).toBe(sel);
    handle.lang = 'en';
    handle.renderNow();
    expect(sel.options[1]!.textContent).toBe('Japanese'); // 前提: option の文字は変わった
    expectShown(sel, 'Japanese');
    expect(sel.value).toBe('ja');
    expect(document.activeElement).toBe(sel);
  });

  // ── フォーカス中の写し直し (2.0.0-alpha.35、コア src/dom.ts の reapplySelectValue) ──
  // 写し直させる手段は `selectedIndex = selectedIndex` (選択を変えずにブラウザに写し直させる)。
  // 編集中ガードが守っているもの (利用者がいま選んでいる途中の状態) を壊さないよう、
  // 「枠の中が、選ばれている option の中身と違うとき」だけ実行する。
  describe('フォーカス中の写し直しは、枠の中が古いときだけ行う (2.0.0-alpha.35)', () => {
    // selectedIndex への代入回数を数える (要素自身にプロパティを被せ、本来の動作へ中継する)
    const countIndexWrites = (sel: HTMLSelectElement): (() => number) => {
      const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex')!;
      let n = 0;
      Object.defineProperty(sel, 'selectedIndex', {
        configurable: true,
        get: () => proto.get!.call(sel),
        set: (v: number) => {
          n += 1;
          proto.set!.call(sel, v);
        },
      });
      return () => n;
    };
    const labels = (lang: string): { value: string; label: string }[] => [
      { value: 'en', label: lang === 'en' ? 'English' : '英語' },
      { value: 'ja', label: lang === 'en' ? 'Japanese' : '日本語' },
    ];

    it('文字が変わっていない render では何も代入しない / 変わった render で 1 回だけ', async () => {
      const app = themedApp(320);
      const handle = createApp('#app', { lang: 'en', tick: 0 }, (s) => ({ tag: 'div', 'data-tick': s.tick, children: [uiSelect({ value: 'ja', options: labels(s.lang) })] }));
      await flush();
      const sel = selectOf(app);
      sel.focus();
      const writes = countIndexWrites(sel);

      handle.tick = 1;
      handle.renderNow();
      handle.tick = 2;
      handle.renderNow();
      expect(writes(), '文字が変わらない render').toBe(0);

      handle.lang = 'ja';
      handle.renderNow();
      expectShown(sel, '日本語');
      // base-select のブラウザでは、写し直させる代入が 1 回。<selectedcontent> を知らないブラウザでは、写す仕組みが
      // 無いので代入しない (src/dom.ts の reapplySelectValue。代入すると毎 render 「古い」と判定されてしまう)
      expect(writes(), '文字が変わった render').toBe(HAS_BASE_SELECT ? 1 : 0);

      handle.tick = 3;
      handle.renderNow();
      expect(writes(), 'その後の render').toBe(HAS_BASE_SELECT ? 1 : 0);
    });

    it('利用者が選び直した選択 (state はまだ古い) を、写し直しが巻き戻さない', async () => {
      const app = themedApp(320);
      // onchange を受けない = state.v は 'ja' のまま。フォーカス中は利用者の選択を残すのが編集中ガード
      const handle = createApp('#app', { lang: 'en' }, (s) => uiSelect({ value: 'ja', options: labels(s.lang) }));
      await flush();
      const sel = selectOf(app);
      sel.focus();
      sel.selectedIndex = 0; // 利用者が English を選んだ状態
      expectShown(sel, 'English');

      handle.lang = 'ja'; // 選ばれている option の文字が変わる render
      handle.renderNow();
      expect(sel.value, '選択は利用者のまま').toBe('en');
      expectShown(sel, '英語', '枠の中は、利用者が選んだ option の新しい文字');
    });

    it('同じ value の option が複数あっても、選択が先頭へ移らない', async () => {
      const app = themedApp(320);
      const handle = createApp('#app', { suffix: '' }, (s) =>
        uiSelect({
          value: 'x',
          options: [
            { value: 'x', label: `first${s.suffix}` },
            { value: 'x', label: `second${s.suffix}` },
          ],
        }),
      );
      await flush();
      const sel = selectOf(app);
      sel.focus();
      sel.selectedIndex = 1;
      handle.suffix = '!';
      handle.renderNow();
      expect(sel.selectedIndex).toBe(1);
      expectShown(sel, 'second!');
    });

    // base-select の一覧 (ページの中に描かれ、キーボードで選んでいる位置にフォーカスがある) のテスト。無いブラウザの
    // 一覧は OS が描き、ページからは開いているかも見えない。フォーカス中の render が選択を巻き戻さないことは、
    // 上の「利用者が選び直した選択を…」が、どのブラウザでも確かめる
    it.runIf(HAS_BASE_SELECT)('一覧を開いてキーボードで選んでいる最中でも、一覧は閉じず、選んでいる位置も動かない', async () => {
      const app = themedApp(320);
      const handle = createApp('#app', { lang: 'en' }, (s) => uiSelect({ value: 'ja', options: [...labels(s.lang), { value: 'fr', label: s.lang === 'en' ? 'French' : 'フランス語' }] }));
      await flush();
      const sel = selectOf(app);
      await userEvent.click(sel);
      await until(() => sel.matches(':open') && document.activeElement !== sel && sel.contains(document.activeElement), '一覧が開き、選んでいる位置にフォーカスが入る');
      expect(sel.matches(':open'), '前提: 一覧が開いている').toBe(true);
      await userEvent.keyboard('{ArrowDown}');
      const focused = document.activeElement;

      handle.lang = 'ja';
      handle.renderNow();
      expect(sel.matches(':open'), '一覧は開いたまま').toBe(true);
      expect(document.activeElement, 'キーボードで選んでいる位置').toBe(focused);
      expect(sel.value, '確定済みの選択').toBe('ja');
      expect(shownText(sel)).toBe('日本語');
      await userEvent.keyboard('{Escape}');
    });

    it('value を渡していない素の <select> でも、選ばれている option の文字が変われば枠の中が変わる', async () => {
      const app = themedApp(320);
      const handle = createApp('#app', { lang: 'en' }, (s) => ({
        tag: 'select',
        class: 'ric-select',
        children: [{ tag: 'button', children: [{ tag: 'selectedcontent', island: true }] }, ...labels(s.lang).map((o) => ({ tag: 'option', value: o.value, children: [o.label] }))],
      }));
      await flush();
      const sel = selectOf(app);
      expectShown(sel, 'English');
      handle.lang = 'ja';
      handle.renderNow();
      expectShown(sel, '英語', 'フォーカスなし');
      sel.focus();
      handle.lang = 'en';
      handle.renderNow();
      expectShown(sel, 'English', 'フォーカスあり');
    });

    it('multiple の <select> には手を出さない (複数の選択が 1 つに潰れない)', async () => {
      const app = themedApp(320);
      const handle = createApp('#app', { lang: 'en' }, (s) => ({
        tag: 'select',
        multiple: true,
        children: [{ tag: 'button', children: [{ tag: 'selectedcontent', island: true }] }, ...labels(s.lang).map((o) => ({ tag: 'option', value: o.value, children: [o.label] }))],
      }));
      await flush();
      const sel = app.querySelector('select') as HTMLSelectElement;
      sel.options[0]!.selected = true;
      sel.options[1]!.selected = true;
      sel.focus();
      const writes = countIndexWrites(sel);
      handle.lang = 'ja';
      handle.renderNow();
      expect(Array.from(sel.selectedOptions).map((o) => o.value)).toEqual(['en', 'ja']);
      expect(writes()).toBe(0);
    });
  });

  it('中のボタンは Tab で止まらない', async () => {
    const app = themedApp(112);
    createApp('#app', {}, () => ({
      tag: 'div',
      children: [{ tag: 'input', id: 'before' }, uiSelect({ value: LONG, options: OPTIONS }), { tag: 'input', id: 'after' }],
    }));
    await flush();
    const sel = selectOf(app);

    (app.querySelector('#before') as HTMLElement).focus();
    await userEvent.tab();
    expect(document.activeElement, 'Tab 1 回でセレクト自身に止まる').toBe(sel);
    await userEvent.tab();
    expect(document.activeElement, '次の Tab で中のボタンに止まらず先へ進む').toBe(app.querySelector('#after'));
  });

  // base-select の一覧はページの中に描かれる (無いブラウザの一覧は OS が描き、ページからは測れない)
  it.runIf(HAS_BASE_SELECT)('base-select: 開いた一覧では、選択肢の全文が見える (枠より広くなっても省略しない)', async () => {
    const app = themedApp(112);
    createApp('#app', {}, () => uiSelect({ value: LONG, options: OPTIONS }));
    await flush();
    const sel = selectOf(app);

    await userEvent.click(sel);
    await until(() => sel.matches(':open'), '一覧が開く');
    expect(sel.matches(':open'), '前提: 一覧が開いている').toBe(true);
    const first = sel.options[0]!;
    expect(first.scrollWidth, '一覧の中の選択肢は省略されない').toBeLessThanOrEqual(first.clientWidth);
    expect(first.getBoundingClientRect().width).toBeGreaterThan(sel.getBoundingClientRect().width);
    await userEvent.keyboard('{Escape}');
  });

  // 2.0.0-alpha.35: 中の <button> は <selectedcontent> を置くための入れ物で、見た目を持たない
  // (display: contents)。それでも継承されるプロパティ (文字の大きさ・書体・色など) は、ボタンを
  // 経由して枠の中の文字に届く。ページが `button { font-size: 1.2rem; }` のように要素名で
  // ボタンを装飾していると、セレクトの枠の中の文字だけがその大きさになった
  // (サンプル 01-hello のナビで実際に起きた。開いた一覧の文字は影響を受けない)。
  // 枠の中の文字は、ページのボタン向けの規則ではなく `.ric-select` 自身に従う。
  // base-select だけの問題 (中のボタンを通って枠の中の文字に届く)。無いブラウザは中のボタンを描かないので
  // 届く先が無い — それは下の「base-select の無いブラウザ: …」で確かめる
  describe.runIf(HAS_BASE_SELECT)('ページの button 向けの規則は、枠の中の文字に届かない (2.0.0-alpha.35)', () => {
    const INHERITED = ['fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'color', 'letterSpacing', 'wordSpacing', 'textTransform', 'lineHeight', 'cursor'] as const;
    const pick = (el: Element): Record<string, string> => {
      const cs = getComputedStyle(el);
      return Object.fromEntries(INHERITED.map((k) => [k, cs[k]]));
    };
    const withPageCss = async (css: string, run: (sel: HTMLSelectElement, sc: HTMLElement) => void): Promise<void> => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style); // injectStyles より後ろ = 同じ強さならページ側が勝つ並び
      try {
        const app = themedApp(320);
        createApp('#app', {}, () => ({ tag: 'div', class: 'toolbar', children: [uiSelect({ value: LONG, options: OPTIONS }), { tag: 'button', id: 'plain', children: ['+'] }] }));
        await flush();
        const sel = selectOf(app);
        run(sel, sel.querySelector('selectedcontent') as HTMLElement);
      } finally {
        style.remove();
      }
    };
    const PAGE_BUTTON = 'font-size: 30px; font-family: serif; font-weight: 700; font-style: italic; color: rgb(255, 0, 0); letter-spacing: 3px; word-spacing: 5px; text-transform: uppercase; line-height: 3; cursor: wait;';

    it('要素名だけの規則 (button { … })', async () => {
      await withPageCss(`button { ${PAGE_BUTTON} }`, (sel, sc) => {
        expect(getComputedStyle(document.getElementById('plain')!).fontSize, '前提: ページの規則は普通のボタンに効いている').toBe('30px');
        expect(pick(sc)).toEqual(pick(sel));
        expectFits(sel, 'ページの button 規則あり');
      });
    });

    it('クラスや id を含む、より強い規則 (.toolbar button / #app button)', async () => {
      await withPageCss(`.toolbar button { ${PAGE_BUTTON} } #app button { font-size: 28px; color: rgb(0, 0, 255); }`, (sel, sc) => {
        expect(getComputedStyle(document.getElementById('plain')!).fontSize, '前提: ページの規則は普通のボタンに効いている').toBe('28px');
        expect(pick(sc)).toEqual(pick(sel));
        expectFits(sel, 'ページの強い button 規則あり');
      });
    });

    it('枠の中の文字を変えたいときは selectedcontent を指す規則が効く', async () => {
      await withPageCss('.ric-select selectedcontent { font-weight: 700; }', (sel, sc) => {
        expect(getComputedStyle(sc).fontWeight).toBe('700');
        expect(getComputedStyle(sel).fontWeight).toBe('400');
      });
    });
  });

  it('placeholder・選択肢の入れ替え・選択肢なしでも、先頭の子はボタンのままで高さは変わらない', async () => {
    const app = themedApp(112);
    const handle = createApp('#app', { v: '', opts: OPTIONS as string[] }, (s) => uiSelect({ value: s.v, options: s.opts, placeholder: '材質を選んでください' }));
    await flush();
    const sel = selectOf(app);
    expectShown(sel, '材質を選んでください');
    expectFits(sel, 'placeholder');

    handle.opts = ['鉄（一般構造用圧延鋼材）', '銅'];
    handle.v = '鉄（一般構造用圧延鋼材）';
    handle.renderNow();
    expect(sel.firstElementChild!.tagName).toBe('BUTTON');
    expect(Array.from(sel.options).map((o) => o.value)).toEqual(['', '鉄（一般構造用圧延鋼材）', '銅']);
    expectShown(sel, '鉄（一般構造用圧延鋼材）');
    expectFits(sel, '入れ替え後');

    handle.opts = [];
    handle.v = '';
    handle.renderNow();
    expectShown(sel, '材質を選んでください');
    expectFits(sel, '選択肢なし');
  });

  // 上の「ページの button 向けの規則は…」と対になる。base-select の無いブラウザでは、中の <button> は描かれず
  // (箱が無い)、ページの button の規則があっても、枠の文字は .ric-select の書体のまま
  it.runIf(!HAS_BASE_SELECT)('base-select の無いブラウザ: 中のボタンは描かれず、ページの button の規則は枠の文字に届かない', async () => {
    const style = document.createElement('style');
    style.textContent = 'button { font-size: 30px; color: rgb(255, 0, 0); }';
    document.head.appendChild(style);
    try {
      const app = themedApp(320);
      createApp('#app', {}, () => uiSelect({ value: LONG, options: OPTIONS }));
      await flush();
      const sel = selectOf(app);
      expect(sel.firstElementChild!.tagName, '前提: 先頭の子はボタン').toBe('BUTTON');
      expect(sel.firstElementChild!.getClientRects().length, '中のボタンは描かれない').toBe(0);
      expect(getComputedStyle(sel).fontSize).toBe('13px');
      expect(getComputedStyle(sel).color).not.toBe('rgb(255, 0, 0)');
      expectFits(sel, 'ページの button 規則あり');
      expectShown(sel, LONG);
    } finally {
      style.remove();
    }
  });
});
