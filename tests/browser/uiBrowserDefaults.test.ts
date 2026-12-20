// 実ブラウザ契約テスト: ricdom-ui の部品は、ブラウザ既定のスタイル (UA スタイルシート) に
// 見た目を預けない (2.0.0-alpha.32、UA 既定依存の一括監査)。
//
// alpha.24 (書体) / 25 (box-sizing) / 29 (書体の取りこぼし) / 30 (select の折り返し) /
// 31 (max-height) は、どれも「UA 既定に頼っていた箇所」が利用側の報告で 1 つずつ見つかった。
// alpha.32 では全部品を描いて、各要素の computed style を「同じタグの素の要素」「中立の div」と
// 機械的に比べ、UA 既定がそのまま出ている箇所を洗い出した (設計書 §51)。このファイルは、
// そこで直した項目を 1 つずつ固定する。書体まわりの全数走査は uiControlFont.test.ts にある。
//
// jsdom は UA スタイルシートもレイアウトも持たないので、実ブラウザでしか検証できない。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { uiButton } from '../../src/ui/button.js';
import { uiCodePre } from '../../src/ui/codePre.js';
import { uiColor } from '../../src/ui/color.js';
import { uiMdPre } from '../../src/ui/mdPre.js';
import { uiRange } from '../../src/ui/range.js';
import { uiCheckbox } from '../../src/ui/checkbox.js';
import { uiInput } from '../../src/ui/input.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { uiSelect } from '../../src/ui/select.js';
import { uiTextarea } from '../../src/ui/textarea.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createMenu } from '../../src/ui/menu.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiTooltip } from '../../src/ui/tooltip.js';
import { dialogOpened, flush, place, settled, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

// 寸法は --ric-* 変数で書かれているので、テーマを当てないと 0 になり検証にならない
const themedApp = (): HTMLDivElement => {
  const app = setupApp();
  applyTheme(app, { palette: 'light' });
  return app;
};

const px = (el: Element, prop: string): number => parseFloat(getComputedStyle(el).getPropertyValue(prop));

// ツールチップを出す・消す。このファイルで確かめるのは出たツールチップの大きさで、出し方 (本物のポインタとフォーカス) は
// uiTooltip.test.ts が確かめる。ここでは包む側の span に mouseenter / mouseleave を送って、ポインタの位置と窓のフォーカスに
// よらずに出す (2026-12-20 の CI の Firefox で、userEvent.hover のあとツールチップが出ないまま 3 秒たったことがある。
// そのとき文書はフォーカスを持っていなかった。原因は分かっていない)。
const tipEnter = (target: Element): void => void target.closest('.ric-tooltip')!.dispatchEvent(new MouseEvent('mouseenter'));
const tipLeave = (target: Element): void => void target.closest('.ric-tooltip')!.dispatchEvent(new MouseEvent('mouseleave'));

describe('実ブラウザ: ブラウザ既定のスタイルに見た目を預けない (2.0.0-alpha.32)', () => {
  it('コード表示の中の <code> は、外側の <pre> に指定したフォントで描かれ、アプリの上書きも届く', async () => {
    const app = themedApp();
    const FENCE = ['```js', 'const a = 1;', '```'].join('\n');
    createApp('#app', {}, () => ({ tag: 'div', children: [uiCodePre({ obj: { a: 1 } }), uiMdPre(FENCE)] }));
    await flush();

    // UA は <code> に font-family: monospace を当てる。部品が何もしないと、<pre> に書いた
    // フォントの並びではなく UA の monospace で描かれ、アプリが <pre> のクラスで上書きしても届かない
    for (const sel of ['.ric-code-pre', '.ric-md-pre__fence']) {
      const pre = app.querySelector(sel) as HTMLElement;
      const code = pre.querySelector('code') as HTMLElement;
      expect(code, `${sel} の中に <code> がある`).not.toBeNull();
      expect(getComputedStyle(pre).fontFamily, `前提: ${sel} はフォントの並びを指定している`).toContain('Consolas');
      expect(getComputedStyle(code).fontFamily, `${sel} > code`).toBe(getComputedStyle(pre).fontFamily);
    }

    const override = document.createElement('style');
    override.textContent = '.ric-code-pre { font-family: Georgia; }';
    document.head.appendChild(override);
    try {
      expect(getComputedStyle(app.querySelector('.ric-code-pre > code')!).fontFamily).toBe('Georgia');
    } finally {
      override.remove();
    }
  });

  it('スライダー (range) の周りに UA の余白 2px を残さない', async () => {
    const app = themedApp();
    createApp('#app', {}, () => ({ tag: 'div', children: [uiRange({ value: 3 }), uiColor({ value: 'rgba(1, 2, 3, 0.5)' })] }));
    await flush();
    for (const sel of ['.ric-range input[type="range"]', '.ric-color__alpha']) {
      const el = app.querySelector(sel)!;
      expect(el, `${sel} が描画されている`).not.toBeNull();
      for (const side of ['top', 'right', 'bottom', 'left']) expect(px(el, `margin-${side}`), `${sel} margin-${side}`).toBe(0);
    }
  });

  // 2.0.0-alpha.54: Firefox 141 は <textarea> に上下 1px の margin を付ける (Chromium と WebKit は 0)。md-editor は
  // 色付きの文字 (ミラー) を textarea に重ねて top: 0 に置くので、Firefox では文字がカーソルと選択より 1px 上に
  // 描かれていた (CI の Firefox で uiMdEditor.test.ts が検出)。外の余白もブラウザ既定に任せないよう、ricdom-ui が
  // 描くフォーム要素はすべて margin 0 であることを、部品の一覧を手で持たずにページ全体の走査で確かめる
  // (uiControlFont.test.ts の書体の走査と同じ考え方。手で持つと次の部品で漏れる)。
  it('ricdom-ui が描くフォーム要素 (button・input の各種・select・textarea) は、どれも外の余白 (margin) が 0', async () => {
    const app = themedApp();
    let acc: ReturnType<typeof createUiAccordion>;
    let tabs: ReturnType<typeof createUiTabs>;
    let split: ReturnType<typeof createUiSplitter>;
    let toast: ReturnType<typeof createToast>;
    let tweak: ReturnType<typeof createUiTweakPanel>;
    let md: ReturnType<typeof createUiMdEditor>;
    const state = { menu: createMenu(uiButton('Item')) };
    const handle = createApp('#app', state, (s) => {
      if (!acc) return null;
      toast();
      return {
        tag: 'div',
        children: [
          uiButton('Button'),
          uiInput({ value: 'text' }),
          uiInput({ type: 'number', value: '3' }),
          uiTextarea({ value: 'textarea' }),
          uiTextarea({ value: 'auto', autoResize: { minRows: 1, maxRows: 3 } }),
          uiSelect({ value: 'a', options: ['a', 'b'] }),
          uiCheckbox({ checked: true }, 'check'),
          uiRadiobutton({ name: 'r', value: 'a', options: ['a', 'b'] }),
          uiRange({ value: 3 }),
          uiColor({ value: 'rgba(1, 2, 3, 0.5)' }),
          uiButton({ onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget) }, 'Menu'),
          acc(),
          tabs(),
          split({ side: 'side' }, 'main'),
          md({ value: '# md' }),
          // 行の種類ごとに 1 つ (folder の行は開いているときだけ文書にある)
          tweak({
            data: { n: 1, r: 2, on: true, t: 'x', sel: 'a', rad: 'a', c: '#112233', f: { m: 1 } },
            keys: { r: { type: 'range', min: 0, max: 10 }, sel: { type: 'select', options: ['a', 'b'] }, rad: { type: 'radiobutton', options: ['a', 'b'] } },
            openFolders: ['f'],
          }),
        ],
      };
    });
    acc = place(handle, createUiAccordion({ items: [{ key: 'a', label: 'Header', children: ['a'] }] }));
    tabs = place(handle, createUiTabs({ items: [{ key: 'a', label: 'Tab', children: ['a'] }] }));
    split = place(handle, createUiSplitter());
    const dlg = place(handle, createDialog({ title: 't' }, 'Body'));
    toast = place(handle, createToast());
    tweak = place(handle, createUiTweakPanel());
    md = place(handle, createUiMdEditor());
    handle.renderNow();
    dlg.open = true;
    toast.show('Saved');
    await flush();
    (app.querySelector('.ric-button:not([data-ricdom-role="portal"] *)') as HTMLElement | null)?.blur();
    state.menu.openAt(app.querySelector('.ric-button')!);
    await flush();

    // 前提: 種類ごとに描かれている (描かれていなければ走査が空振りする)
    for (const sel of [
      'textarea.ric-textarea', '.ric-md-editor textarea', 'select.ric-select', 'input.ric-input[type="number"]',
      'input[type="checkbox"]', 'input[type="radio"]', 'input[type="range"]', 'input[type="color"]',
      '.ric-accordion__header', '.ric-tabs__tab', '.ric-splitter__collapse-btn', '.ric-dialog__close', '.ric-toast__close',
      '.ric-tweak-row', '[data-ricdom-role="popup"]:not([inert]) button',
    ]) {
      expect(document.querySelector(sel), `${sel} が描画されている`).not.toBeNull();
    }

    // セレクトの中の <button> は display: contents (箱が無く、余白も持たない) なので除く
    const formEls = Array.from(document.querySelectorAll<HTMLElement>('button, input, select, textarea')).filter(
      (el) => app.contains(el) && getComputedStyle(el).display !== 'contents',
    );
    expect(formEls.length).toBeGreaterThan(20);
    // ricdom-ui が自分で margin を決めている要素 (UA 既定ではない)。alpha.54 まではタブが下の線に 1px 重ねていた (-1px)。
    // 2.0.0-alpha.55 (CSS の B 案) から、帯の線は帯の内側の影 (box-shadow) で、タブも margin 0
    const DECLARED: Record<string, string> = {};
    const wrong = formEls
      .map((el) => {
        const cs = getComputedStyle(el);
        const m = [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft];
        const declared = Object.keys(DECLARED).find((c) => el.classList.contains(c));
        const ok = declared ? m.join(' ') === DECLARED[declared] : m.every((v) => v === '0px');
        return ok ? null : `${el.tagName.toLowerCase()}${el.getAttribute('type') ? `[type=${el.getAttribute('type')}]` : ''}.${String(el.className).trim().split(/\s+/)[0]} margin = ${m.join(' ')}`;
      })
      .filter((x): x is string => x !== null);
    expect([...new Set(wrong)]).toEqual([]);
  });

  // 2.0.0-alpha.55 (CSS の B 案): ✕ も大きさは文字から決まる。内側の余白は --ric-space の半分を四方に (UA の値ではない)
  it('小さなボタン (✕) は、内側の余白を UA に任せない (四方とも --ric-space の半分)', async () => {
    const app = themedApp();
    let toast: ReturnType<typeof createToast>;
    const handle = createApp('#app', {}, () => {
      if (!toast) return null;
      toast();
      return { tag: 'div' };
    });
    // dialog は画面に場所が無いので render では呼ばない (指定と本文は作るときに渡す)
    const dlg = place(handle, createDialog({ title: 'T' }, 'body'));
    toast = place(handle, createToast());
    handle.renderNow();
    dlg.open = true;
    toast.show('toast');
    await dialogOpened();

    for (const sel of ['.ric-dialog__close', '.ric-toast__close']) {
      const el = app.querySelector(sel)!;
      expect(el, `${sel} が描画されている`).not.toBeNull();
      const half = parseFloat(getComputedStyle(el).fontSize) * 0.25; // --ric-space の既定 .5em の半分
      for (const side of ['top', 'right', 'bottom', 'left']) expect(px(el, `padding-${side}`), `${sel} padding-${side}`).toBeCloseTo(half, 1);
    }
  });

  // 監査の途中で見つけた別件 (v1 から同じ指定): `white-space: nowrap` + `max-width: 200px` なので、
  // 200px を超える文は枠の外へはみ出し、ページの上に明るい文字で重なって読めなかった。
  it('ツールチップの長い文は最大幅で折り返して枠に収まり、短い文は 1 行のまま', async () => {
    const app = themedApp();
    let tipLong: ReturnType<typeof createUiTooltip>;
    let tipShort: ReturnType<typeof createUiTooltip>;
    const handle = createApp('#app', {}, () =>
      tipLong
        ? {
            tag: 'div',
            style: { padding: '120px 260px' },
            children: [
              tipLong(),
              tipShort(),
            ],
          }
        : null,
    );
    tipLong = place(handle, createUiTooltip({ content: 'とても長いツールチップの説明文です。200px を超える長さがあります。' }, uiButton({ id: 'long' }, 'long')));
    tipShort = place(handle, createUiTooltip({ content: '短い説明' }, uiButton({ id: 'short' }, 'short')));
    handle.renderNow();

    tipEnter(app.querySelector('#short')!);
    const short = await settled(() => document.querySelector('.ric-tooltip__popup--open'));
    const oneLine = short.getBoundingClientRect().height;
    expect(short.getBoundingClientRect().width, '短い文は中身の幅 (最大幅まで広がらない)').toBeLessThan(150);
    expect(short.scrollWidth).toBeLessThanOrEqual(short.clientWidth);
    tipLeave(app.querySelector('#short')!);
    await until(() => document.querySelector('.ric-tooltip__popup--open') === null, '短いツールチップが消える');

    tipEnter(app.querySelector('#long')!);
    const long = await settled(() => document.querySelector('.ric-tooltip__popup--open'));
    // 最大幅は 2.0.0-alpha.55 から 30ch (文字の大きさに付いてくる。alpha.54 までは 200px)
    expect(long.getBoundingClientRect().width, '最大幅は外形').toBeLessThanOrEqual(px(long, 'max-width') + 0.5);
    expect(long.scrollWidth, '文字が枠の外にはみ出さない').toBeLessThanOrEqual(long.clientWidth);
    expect(long.getBoundingClientRect().height, '折り返して 2 行以上になる').toBeGreaterThan(oneLine * 1.5);
    // 上に出るツールチップは下端が基準なので、行が増えてもトリガーに重ならない。
    // 包む側の <span> が inline だと基準が「行の箱」になり、ボタンに 2px 重なっていた
    // (v1 にあった .ric-tooltip { display: inline-flex } の移植漏れ)。ボタンの上端から 8px 空く
    const gap = app.querySelector('#long')!.getBoundingClientRect().top - long.getBoundingClientRect().bottom;
    expect(gap, 'ボタンの上端とツールチップの下端の間隔').toBeCloseTo(8, 0);
  });

  it('幅や高さの指定は外形の大きさを指す: dialog の width、uiCodePre の maxHeight、toast と tooltip の最大幅', async () => {
    const app = themedApp();
    let toast: ReturnType<typeof createToast>;
    let tip: ReturnType<typeof createUiTooltip>;
    const LONG = 'とても長いメッセージ '.repeat(12);
    const handle = createApp('#app', {}, () => {
      if (!tip) return null;
      toast();
      return {
        tag: 'div',
        children: [
          uiCodePre({ lang: 'text', maxHeight: '100px' }, Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n')),
          tip(),
        ],
      };
    });
    // dialog は画面に場所が無いので render では呼ばない (指定と本文は作るときに渡す)
    const dlg = place(handle, createDialog({ title: 'T', width: 300 }, 'body'));
    toast = place(handle, createToast());
    tip = place(handle, createUiTooltip({ content: LONG }, uiButton({ id: 'tip-target' }, 'hover')));
    handle.renderNow();

    // uiCodePre: maxHeight は padding と枠線を含む外形の高さ
    const pre = app.querySelector('.ric-code-pre') as HTMLElement;
    expect(px(pre, 'padding-top') + px(pre, 'border-top-width'), '前提: padding か枠線がある').toBeGreaterThan(0);
    expect(pre.scrollHeight, '前提: 中身は 100px より高い').toBeGreaterThan(100);
    expect(pre.getBoundingClientRect().height).toBeCloseTo(100, 0);

    // tooltip: max-width (30ch) は外形
    tipEnter(app.querySelector('#tip-target')!);
    const popup = await settled(() => document.querySelector('.ric-tooltip__popup--open'));
    expect(px(popup, 'padding-left'), '前提: padding がある').toBeGreaterThan(0);
    expect(popup.getBoundingClientRect().width).toBeLessThanOrEqual(px(popup, 'max-width') + 0.5);
    tipLeave(app.querySelector('#tip-target')!);

    // toast: max-width (40ch か画面の 90%) は外形
    toast.show(LONG);
    await until(() => document.querySelector('.ric-toast__item') !== null, 'toast が出る');
    const item = await settled(() => document.querySelector('.ric-toast__item'));
    expect(px(item, 'padding-left') + px(item, 'border-left-width'), '前提: padding か枠線がある').toBeGreaterThan(0);
    expect(item.getBoundingClientRect().width).toBeLessThanOrEqual(px(item, 'max-width') + 0.5);

    // dialog: width: 300 は枠線を含む外形の幅
    dlg.open = true;
    const card = await dialogOpened();
    expect(px(card, 'border-left-width'), '前提: 枠線がある').toBeGreaterThan(0);
    expect(card.getBoundingClientRect().width).toBeCloseTo(300, 0);
  });
});
