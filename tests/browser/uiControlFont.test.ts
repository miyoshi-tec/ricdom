// 実ブラウザ契約テスト: すべてのフォームコントロールがページの書体 (font-family) を継承する
// (SPEC §10.1 FACT、2.0.0-alpha.24、オーナー決定)。
//
// 背景: ブラウザの UA スタイルシートは <button> / <input> / <select> / <textarea> に独自の
// font を与える (Windows の Chromium では Arial 13.33px)。これは 1990 年代の OS ネイティブ
// 部品の名残で、normalize.css 系は一律 `font-family: inherit` で潰している。ricdom-ui は
// alpha.23 まで textarea / select だけ `inherit` で、button / input が UA 既定のまま残って
// いた (v1 RicUI も同じ構成) — 同じフォームの中でボタンと入力欄の英数字だけ Arial になる。
// font-size は 4 部品とも `1em` で周囲に従っていたので、書体だけ 2 部品が漏れていた形。
//
// jsdom は UA スタイルシートを持たず getComputedStyle(...).fontFamily が常に '' になるため、
// 「UA 既定に負けていない」ことは実ブラウザでしか検証できない。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { uiButton } from '../../src/ui/button.js';
import { uiCheckbox } from '../../src/ui/checkbox.js';
import { uiInput } from '../../src/ui/input.js';
import { uiRange } from '../../src/ui/range.js';
import { uiSelect } from '../../src/ui/select.js';
import { uiTextarea } from '../../src/ui/textarea.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createMenu } from '../../src/ui/menu.js';
import { createPopover } from '../../src/ui/popover.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

injectStyles(document);

// UA 既定 (Arial / system-ui 等) と絶対に一致しない書体名をページ側に立てる
const PAGE_FONT = '"Courier New"';

describe('実ブラウザ: フォームコントロールはページの書体を継承する (2.0.0-alpha.24)', () => {
  it('文字を描く 4 部品 button / input / textarea / select の computed font-family が親と同じになる', async () => {
    const app = setupApp();
    app.style.fontFamily = PAGE_FONT;
    createApp('#app', {}, () => ({
      tag: 'div',
      children: [
        uiButton('保存する Save'),
        uiInput({ value: '入力 Input' }),
        uiTextarea({ value: 'メモ Textarea' }),
        uiSelect({ value: 'a', options: ['a', 'b'] }),
        // range / checkbox の <input> 自体は字形を描かない (値表示やラベルは span/label 側) ので
        // 対象外。ラベル側が親の書体を継承していることだけ見る
        uiRange({ value: 40 }),
        uiCheckbox({ checked: true }, '同意 Agree'),
      ],
    }));
    await flush();

    const expected = getComputedStyle(app).fontFamily;
    expect(expected).toBe(PAGE_FONT); // 前提確認: 親には指定どおりの書体が立っている

    const controls: Array<[string, Element | null]> = [
      ['button', app.querySelector('button.ric-button')],
      ['input', app.querySelector('input.ric-input')],
      ['textarea', app.querySelector('textarea.ric-textarea')],
      ['select', app.querySelector('select.ric-select')],
      ['checkbox label', app.querySelector('label.ric-checkbox')],
      ['range value', app.querySelector('.ric-range__value')?.parentElement ?? null],
    ];
    for (const [name, el] of controls) {
      expect(el, `${name} が描画されている`).not.toBeNull();
      expect(getComputedStyle(el!).fontFamily, `${name} の font-family`).toBe(expected);
    }
  });

  it('font-size も 1em で周囲に従う (書体と同じ扱いであることの対照)', async () => {
    const app = setupApp();
    app.style.fontSize = '19px'; // UA 既定 (13.33px) とも density 既定とも一致しない値
    createApp('#app', {}, () => ({
      tag: 'div',
      children: [uiButton('OK'), uiInput({ value: 'x' }), uiTextarea({ value: 'y' }), uiSelect({ value: 'a', options: ['a'] })],
    }));
    await flush();

    for (const sel of ['button.ric-button', 'input.ric-input', 'textarea.ric-textarea', 'select.ric-select']) {
      expect(getComputedStyle(app.querySelector(sel)!).fontSize, sel).toBe('19px');
    }
  });

  // App-M の報告 (2.0.0-alpha.29): alpha.24 は「4 部品」だけを見ていたため、<button> で
  // 描く見出し・トリガー・閉じるボタン (tweak フォルダ / accordion / tabs / dropdown / splitter /
  // dialog・toast の ✕) が UA 既定の Arial のまま残っていた。部品の一覧を手で持つと次の部品で
  // また漏れるので、「ricdom-ui が描いたフォーム要素はすべて」をページ全体の走査で確かめる。
  // 2.0.0-alpha.48 で menu / popover (当時の popup / dropdown) の開くボタン (trigger) を廃止したので、
  // 前提の一覧から `[data-ricdom-role="dropdown-trigger"]` を外した。開くボタンはアプリが書くもので
  // (ここでは uiButton)、部品が描くボタンではない。実際のページと同じく、アプリの開くボタンとして置いておく。
  it('ricdom-ui が描く文字入りのフォーム要素は、部品を問わずすべてページの書体になる (portal 内も含む)', async () => {
    const app = setupApp();
    const prevBodyFont = document.body.style.fontFamily;
    // 書体は body に立てる (App-M の再現手順と同じ)。portal はマウント要素の中に入るので、
    // dialog / toast の ✕ もここから継承する
    document.body.style.fontFamily = PAGE_FONT;
    try {
      let acc: ReturnType<typeof createUiAccordion>;
      let tabs: ReturnType<typeof createUiTabs>;
      let split: ReturnType<typeof createUiSplitter>;
      let toast: ReturnType<typeof createToast>;
      let tweak: ReturnType<typeof createUiTweakPanel>;
      // menu / popover は画面に場所が無いので render では呼ばない。開くボタンはアプリが書く
      const state = { menu: createMenu(uiButton('項目 Item')), pop: createPopover({ tag: 'div', children: ['x'] }) };
      const handle = createApp('#app', state, (s) => {
        if (!acc) return null;
        toast();
        return {
          tag: 'div',
          children: [
            acc(),
            tabs(),
            uiButton({ 'aria-haspopup': 'menu', 'aria-expanded': String(s.menu.open), onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget) }, 'メニュー Menu'),
            uiButton({ 'aria-expanded': String(s.pop.open), onclick: (ev: MouseEvent) => s.pop.openAt(ev.currentTarget) }, '選択 Choose'),
            split({ side: 'side' }, 'main'),
            // folder の行は開いているときだけ文書にある (2.0.0-alpha.54) ので、gear は開いて描く。
            // summary は閉じている folder にだけ出るので、閉じた folder (shaft) を 1 つ置く
            tweak({ data: { gear: { teeth: 20 }, shaft: { len: 5 } }, keys: { shaft: { summary: '要約 Summary' } }, openFolders: ['gear'] }),
          ],
        };
      });
      acc = place(handle, createUiAccordion({ items: [{ key: 'a', label: '見出し Header', children: ['a'] }] }));
      tabs = place(handle, createUiTabs({ items: [{ key: 'a', label: 'タブ Tab', children: ['a'] }] }));
      split = place(handle, createUiSplitter());
      // dialog は画面に場所が無いので render では呼ばない。指定と本文は作るときに渡す
      const dlg = place(handle, createDialog({ title: 't' }, '本文 Body'));
      toast = place(handle, createToast());
      tweak = place(handle, createUiTweakPanel());
      handle.renderNow();
      dlg.open = true;
      toast.show('保存しました Saved');
      await flush();

      // 前提: 見落としやすい部品が実際に描かれている (描かれていなければ走査が空振りする)
      for (const sel of [
        '.ric-accordion__header', '.ric-tabs__tab',
        '.ric-splitter__collapse-btn', '.ric-dialog__close', '.ric-toast__close',
        '.ric-tweak-folder__header', '.ric-tweak-folder__label', '.ric-tweak-folder__summary',
      ]) {
        expect(document.querySelector(sel), `${sel} が描画されている`).not.toBeNull();
      }

      // 字形を描かない input (range / checkbox / radio / color) は対象外
      const formEls = Array.from(
        document.querySelectorAll<HTMLElement>(
          'button, select, textarea, input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="color"])',
        ),
      ).filter((el) => !el.closest('[data-vitest], #vitest-tester') && (app.contains(el) || el.closest('[data-ricdom-role="portal"]')));
      expect(formEls.length).toBeGreaterThan(8);
      const wrong = [
        ...formEls,
        ...document.querySelectorAll<HTMLElement>('.ric-tweak-folder__label, .ric-tweak-folder__summary'),
      ]
        .filter((el) => getComputedStyle(el).fontFamily !== PAGE_FONT)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/)[0]} = ${getComputedStyle(el).fontFamily}`);
      expect(wrong).toEqual([]);
    } finally {
      document.body.style.fontFamily = prevBodyFont;
    }
  });

  // 2.0.0-alpha.32 (UA 既定依存の一括監査): UA は <button> / <input> / <textarea> に、書体だけでなく
  // font-weight: 400 / font-style: normal / letter-spacing: normal も当てる。ページが字間や太さを
  // 決めていても部品に届かず、base-select の <select> だけは字間を継承するので、同じ行の
  // 入力欄とセレクトで字間が違っていた。書体と同じく「ページの指定に従う」に揃える。
  it('字間・斜体・太さも、部品を問わずページの指定に従う (部品が自分で太さを決めている見出し類を除く)', async () => {
    const app = setupApp();
    const prev = document.body.getAttribute('style');
    Object.assign(document.body.style, { letterSpacing: '1.5px', fontStyle: 'italic', fontWeight: '300' });
    try {
      let acc: ReturnType<typeof createUiAccordion>;
      let tabs: ReturnType<typeof createUiTabs>;
      let split: ReturnType<typeof createUiSplitter>;
      let toast: ReturnType<typeof createToast>;
      let tweak: ReturnType<typeof createUiTweakPanel>;
      const handle = createApp('#app', {}, () => {
        if (!acc) return null;
        toast();
        return {
          tag: 'div',
          children: [
            uiButton('Button'),
            uiInput({ value: 'Input' }),
            uiTextarea({ value: 'Textarea' }),
            uiSelect({ value: 'a', options: ['a', 'b'] }),
            acc(),
            tabs(),
            split({ side: 'side' }, 'main'),
            // folder の行は開いているときだけ文書にある (2.0.0-alpha.54) ので、開いて描く
            tweak({ data: { gear: { teeth: 20 } }, openFolders: ['gear'] }),
          ],
        };
      });
      acc = place(handle, createUiAccordion({ items: [{ key: 'a', label: 'Header', children: ['a'] }] }));
      tabs = place(handle, createUiTabs({ items: [{ key: 'a', label: 'Tab A', children: ['a'] }, { key: 'b', label: 'Tab B', children: ['b'] }] }));
      split = place(handle, createUiSplitter());
      // dialog は画面に場所が無いので render では呼ばない (popover の開くボタンは alpha.48 で廃止したので外した)
      const dlg = place(handle, createDialog({ title: 't' }, 'Body'));
      toast = place(handle, createToast());
      tweak = place(handle, createUiTweakPanel());
      handle.renderNow();
      dlg.open = true;
      toast.show('Saved');
      await flush();

      const name = (el: Element): string => `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]}`;
      const textControls = Array.from(
        app.querySelectorAll<HTMLElement>('button, select, textarea, input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="color"])'),
      ).filter((el) => !el.closest('select') || el.tagName === 'SELECT'); // select の中の表示用 <button> は select と同じ
      expect(textControls.length).toBeGreaterThan(11);

      const wrongSpacing = textControls.filter((el) => getComputedStyle(el).letterSpacing !== '1.5px').map((el) => `${name(el)} = ${getComputedStyle(el).letterSpacing}`);
      expect(wrongSpacing, 'letter-spacing').toEqual([]);
      const wrongStyle = textControls.filter((el) => getComputedStyle(el).fontStyle !== 'italic').map((el) => `${name(el)} = ${getComputedStyle(el).fontStyle}`);
      expect(wrongStyle, 'font-style').toEqual([]);

      // 太さは、部品が意図して決めているもの (ボタン・見出し・選択中のタブ) を除いて従う
      const OWN_WEIGHT = '.ric-button, .ric-accordion__header, .ric-tweak-folder__header, .ric-tabs__tab--active';
      const followWeight = textControls.filter((el) => !el.matches(OWN_WEIGHT));
      for (const sel of ['.ric-input', '.ric-textarea', '.ric-select', '.ric-tabs__tab', '.ric-dialog__close', '.ric-toast__close']) {
        expect(followWeight.some((el) => el.matches(sel)), `前提: ${sel} が対象に入っている`).toBe(true);
      }
      const wrongWeight = followWeight.filter((el) => getComputedStyle(el).fontWeight !== '300').map((el) => `${name(el)} = ${getComputedStyle(el).fontWeight}`);
      expect(wrongWeight, 'font-weight').toEqual([]);
    } finally {
      if (prev === null) document.body.removeAttribute('style');
      else document.body.setAttribute('style', prev);
    }
  });

  it('アプリ側の 1 行で部品だけ別書体にできる (inherit は既定であって強制ではない)', async () => {
    const app = setupApp();
    app.style.fontFamily = PAGE_FONT;
    const override = document.createElement('style');
    override.textContent = '.ric-button { font-family: Georgia; }';
    document.head.appendChild(override);
    try {
      createApp('#app', {}, () => uiButton('OK'));
      await flush();
      expect(getComputedStyle(app.querySelector('button')!).fontFamily).toBe('Georgia');
    } finally {
      override.remove();
    }
  });
});
