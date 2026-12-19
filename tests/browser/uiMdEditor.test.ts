// 実ブラウザ回帰テスト: createUiMdEditor (src/mdEditor/mdEditor.ts)。
//
// jsdom はレイアウトを持たない (scrollHeight/clientWidth/getComputedStyle の font metrics が
// 常に 0 or 既定値) ため、「ミラー <pre> の折返し・高さが本物の textarea と一致する」という
// この部品の核心の契約は実ブラウザでしか検証できない。

import { describe, expect, it, vi } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { applyTheme } from '../../src/ui/theme.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import { flush, place, setupApp } from '../_helpers/dom.js';
import { expectScrollTop } from '../_helpers/scroll.js';

injectStyles(document);

// 日本語 + ASCII + 絵文字 + 見出し/強調/フェンス/長い URL/末尾スペース/複数の末尾改行を
// 混ぜた、折返し・末尾空行の両方をまとめて確認できるドキュメント。
const MIXED_DOC = [
  '# 見出し タイトル',
  '',
  '**強調** テキストと日本語がまざった長い一文です。絵文字も 🎉🚀 混ぜます。',
  '',
  '```js',
  'const veryLongUnbreakableToken = "https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";',
  '```',
  '',
  'trailing spaces line   ',
  '',
  '',
  '',
].join('\n');

// 「content 幅」= clientWidth から padding を引いたもの。clientWidth (IDL) は
// box-sizing の値に関わらず常に「content + padding」(border/scrollbar を含まない) を
// 返すので、この式は textarea 側 (content-box/border-box どちらでも) にも
// ミラー側 (常に border-box、後述の修正参照) にも同じ式で使える —
// box-sizing が違っても「実際に文字が収まる幅」を揃えて比較できる。
// 矩形が食い違ったときの手がかり (失敗の文に入れる)。textarea とミラーの縦の位置を決める値を並べる。
// CI の Firefox 141 で、textarea とミラーの上端が 1px、flex のラッパーとの高さが 2px ずれた (2026-12-19)。
// 原因 (ブラウザ既定の余白か、丸めか) をここに出して確かめる
const layoutClues = (textarea: HTMLElement, mirror: HTMLElement): string => {
  const t = getComputedStyle(textarea);
  const m = getComputedStyle(mirror);
  const w = getComputedStyle(textarea.parentElement!);
  return [
    `textarea: margin ${t.marginTop} / ${t.marginBottom}, border ${t.borderTopWidth}, offsetTop ${textarea.offsetTop}, rect.top ${textarea.getBoundingClientRect().top}, height ${textarea.getBoundingClientRect().height}`,
    `mirror: top ${m.top}, margin ${m.marginTop}, border ${m.borderTopWidth}, offsetTop ${mirror.offsetTop}, rect.top ${mirror.getBoundingClientRect().top}, height ${mirror.getBoundingClientRect().height}`,
    `wrapper: display ${w.display}, padding ${w.paddingTop}, border ${w.borderTopWidth}, height ${textarea.parentElement!.getBoundingClientRect().height}`,
  ].join(' | ');
};

const contentWidth = (el: HTMLElement): number => {
  const cs = getComputedStyle(el);
  return el.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
};

describe('実ブラウザ: createUiMdEditor', () => {
  // 縦スクロールバーが出る (= 折返し高さがビューポートより大きい) 状態で、ミラーの
  // scrollHeight/幅/content 幅が textarea と一致することを確認する。box-sizing が
  // content-box (既定、.ric-textarea の CSS は border-box を指定しない) と border-box
  // (consumer が自分の CSS で明示するケース) の両方で同じ結果になることを見る —
  // ミラー側が textarea の box-sizing をそのままコピーしていると、content-box のときだけ
  // ミラーの「見た目の幅」の解釈がずれて折返しが食い違う (実際に踏んだ回帰)。
  const runWrapParityCheck = async (boxSizing: 'content-box' | 'border-box'): Promise<void> => {
    const app = setupApp();
    app.style.width = '320px';
    // applyTheme を呼ばないと --ric-pad-x/--ric-color-border 等の CSS 変数が未定義のまま
    // (フォールバック値を持たない `var()` 参照) になり、padding/border が実質 0 として
    // computed される (invalid-at-computed-value-time → 初期値) — その状態では
    // box-sizing content-box/border-box の差がほぼ消えてしまい、この回帰を検知できない
    // (実際に検知漏れを踏んだ)。実運用と同じく必ずテーマを適用してから測る。
    applyTheme(app, { palette: 'light' });
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () =>
      md ? md({ value: MIXED_DOC, rows: 3, style: { boxSizing } }) : null,
    );
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250); // rAF + 200ms バックストップの同期を待つ

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    // rows:3 の小さい高さ + MIXED_DOC の長さで、必ず縦スクロールが発生する状態にする
    // (scrollHeight > clientHeight でなければ、この比較は「たまたま一致した」可能性を
    // 排除できない)。
    expect(textarea.scrollHeight).toBeGreaterThan(textarea.clientHeight);

    expect(mirror.scrollHeight).toBe(textarea.scrollHeight);

    const bw = parseFloat(getComputedStyle(textarea).borderLeftWidth || '0') + parseFloat(getComputedStyle(textarea).borderRightWidth || '0');
    expect(Math.abs(mirror.getBoundingClientRect().width - (textarea.clientWidth + bw))).toBeLessThan(0.5);

    // ミラーの「文字が実際に収まる幅」が textarea のそれと一致することを box-sizing に
    // 依存しない式 (contentWidth) で直接確認する。
    expect(Math.abs(contentWidth(textarea) - contentWidth(mirror))).toBeLessThan(0.5);

    const tRect = textarea.getBoundingClientRect();
    const mRect = mirror.getBoundingClientRect();
    const clues = layoutClues(textarea, mirror);
    expect(Math.abs(tRect.left - mRect.left), clues).toBeLessThanOrEqual(0.5);
    expect(Math.abs(tRect.top - mRect.top), clues).toBeLessThanOrEqual(0.5);
    expect(Math.abs(tRect.width - mRect.width), clues).toBeLessThanOrEqual(0.5);
    expect(Math.abs(tRect.height - mRect.height), clues).toBeLessThanOrEqual(0.5);
  };

  it('折返し幅・高さ (scrollHeight / rect / content 幅) が本物の textarea と一致する (box-sizing: content-box、既定)', async () => {
    await runWrapParityCheck('content-box');
  });

  it('折返し幅・高さ (scrollHeight / rect / content 幅) が本物の textarea と一致する (box-sizing: border-box、consumer 指定)', async () => {
    await runWrapParityCheck('border-box');
  });

  it('入力するとミラーが同期的に追従し、折返し高さも一致し続ける', async () => {
    const app = setupApp();
    app.style.width = '320px';
    let value = '';
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () =>
      md
        ? md({
            value,
            oninput: (ev) => {
              value = (ev.target as HTMLTextAreaElement).value;
            },
          })
        : null,
    );
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    await userEvent.fill(textarea, '# heading\n\n**bold text** and more content that should wrap across multiple lines in a 320px wide box.');
    const zeroWidth = String.fromCharCode(0x200b);
    expect((mirror.textContent ?? '').replace(new RegExp(zeroWidth, 'g'), '')).toBe(textarea.value);

    await flush(250);
    expect(mirror.scrollHeight).toBe(textarea.scrollHeight);
  });

  // 2.0.0-alpha.43、App-C の報告: 表示の切り替えで欄が作り直されると、本文が同じなのでミラーを描き直さず、
  // 新しいミラーが空のまま残った。textarea の文字は透明なので、欄が真っ白に見えた。
  it('欄が作り直されても (別の場所に描く・一度描かずにまた描く)、本文が同じままミラーに出る', async () => {
    const app = setupApp();
    const zeroWidth = new RegExp(String.fromCharCode(0x200b), 'g');
    const mirrorText = (): string | null => {
      const mirror = app.querySelector('pre.ric-md-editor__mirror');
      return mirror ? (mirror.textContent ?? '').replace(zeroWidth, '') : null;
    };
    const body = '# title\n\n**bold** text';
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', { mode: 'split' }, (s) => {
      if (!md || s.mode === 'preview') return { tag: 'p', children: ['preview'] };
      const editor = md({ value: body });
      return s.mode === 'split' ? { tag: 'section', key: 'split', children: [editor] } : { tag: 'article', key: 'edit', children: [editor] };
    });
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250);
    expect(mirrorText()).toBe(body);
    const first = app.querySelector('pre.ric-md-editor__mirror');

    handle.mode = 'edit'; // 別の場所に描く
    await flush();
    await flush(250);
    expect(app.querySelector('pre.ric-md-editor__mirror')).not.toBe(first); // 作り直されていること (この検査の前提)
    expect(mirrorText()).toBe(body);

    handle.mode = 'preview'; // 一度描かない
    await flush();
    await flush(250);
    expect(mirrorText()).toBeNull();
    handle.mode = 'split';
    await flush();
    await flush(250);
    expect(mirrorText()).toBe(body);
  });

  it('ラッパー幅を変えると (ResizeObserver 経由で) 折返し高さが再同期される', async () => {
    const app = setupApp();
    app.style.width = '320px';
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: MIXED_DOC }) : null));
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    app.style.width = '520px';
    await flush(300); // ResizeObserver コールバック + rAF/バックストップ

    expect(mirror.scrollHeight).toBe(textarea.scrollHeight);
    expect(Math.abs(textarea.getBoundingClientRect().width - mirror.getBoundingClientRect().width)).toBeLessThanOrEqual(0.5);
  });

  it('textarea.scrollTop を変えて scroll を発火すると、ミラーの scrollTop も同じ値になる', async () => {
    const app = setupApp();
    app.style.width = '320px';
    let md: ReturnType<typeof createUiMdEditor>;
    const bigValue = Array.from({ length: 60 }, (_, i) => `line ${i}`).join('\n');
    const handle = createApp('#app', {}, () => (md ? md({ value: bigValue, rows: 4 }) : null));
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    textarea.scrollTop = 40;
    textarea.dispatchEvent(new Event('scroll'));

    expectScrollTop(textarea, 40, '前提: textarea がスクロールした');
    expectScrollTop(mirror, textarea.scrollTop, 'ミラーは textarea と同じ位置');
  });

  it('テーマ切替で .ric-md-heading の computed color が変わる', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '# heading' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250);

    applyTheme(app, { palette: 'light' });
    const headingSpan = () => app.querySelector('.ric-md-heading, span.ric-md-heading') as HTMLElement | null;
    // 見出しのテキストは 2 トークン (marker '###' 相当の '#' + heading 本文) に分かれる —
    // ここでは heading クラスを持つ span を探す (marker と別クラス)。
    await flush(50);
    const spanLight = app.querySelector('pre.ric-md-editor__mirror .ric-md-heading') as HTMLElement;
    expect(spanLight).not.toBeNull();
    const colorLight = getComputedStyle(spanLight).color;

    applyTheme(app, { palette: 'dark' });
    await flush(50);
    const spanDark = app.querySelector('pre.ric-md-editor__mirror .ric-md-heading') as HTMLElement;
    const colorDark = getComputedStyle(spanDark).color;

    expect(colorLight).not.toBe(colorDark);
    void headingSpan;
  });

  it('highlight:"none" では .ric-md-editor が存在せず、textarea の文字色は透明ではない', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: 'plain text', highlight: 'none' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    expect(app.querySelector('.ric-md-editor')).toBeNull();
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const color = getComputedStyle(textarea).color;
    expect(color).not.toBe('rgba(0, 0, 0, 0)');
    expect(color).not.toBe('transparent');
  });

  it('IME 変換中 (compositionstart→input→compositionend) でもミラーが正しく追従し、console error を出さない', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(100);

    const errorSpy = vi.spyOn(console, 'error');
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    textarea.dispatchEvent(new CompositionEvent('compositionstart'));
    textarea.value = '漢字';
    textarea.dispatchEvent(new InputEvent('input', { isComposing: true }));
    textarea.dispatchEvent(new CompositionEvent('compositionend', { data: '漢字' }));

    await flush(50);
    const zeroWidth = String.fromCharCode(0x200b);
    expect((mirror.textContent ?? '').replace(new RegExp(zeroWidth, 'g'), '')).toBe('漢字');
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  // ブラウザは `oncompositionend` を IDL イベントハンドラ属性として持たない
  // (`'oncompositionend' in document.createElement('textarea')` は false) — ricdom の on*
  // props 機構 (`el.oncompositionend = fn`、コアの src/dom.ts) はこのイベントには効かない。
  // 上のテストは `input` イベント経由の同期だけで通ってしまうため、compositionend の
  // 配線 (addEventListener) 自体が抜けていても検知できない — ここでは `input` を一切
  // 発火せず compositionend だけで同期されることを見て、その配線だけを直接確認する。
  it('compositionend 単体 (input イベントを発火しない) でもミラーが同期する — addEventListener 配線の直接確認', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250); // addEventListener が張られる (初回 sync) のを待つ

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    // input は発火しない — compositionend の addEventListener だけが同期経路になる
    textarea.value = '確定テキスト';
    textarea.dispatchEvent(new CompositionEvent('compositionend', { data: '確定テキスト' }));

    await flush(20);
    const zeroWidth2 = String.fromCharCode(0x200b);
    expect((mirror.textContent ?? '').replace(new RegExp(zeroWidth2, 'g'), '')).toBe('確定テキスト');
  });

  // alpha.17 (App-C 追報 4): ラッパーの既定 display を block → flex;
  // flex-direction: column に変更した回帰ガード。wrapperStyle でラッパーの高さを固定し、
  // textarea 側に (uiTextarea の rest 経由で透過される) style: { height: '100%' } を渡す
  // consumer パターンが、インライン-block のベースライン隙間で溢れずに効くことを確認する。
  it('wrapperStyle で高さ固定 + textarea style:{height:"100%"} で textarea がラッパーいっぱいに広がる (display:flex column、alpha.17)', async () => {
    const app = setupApp();
    app.style.width = '320px';
    applyTheme(app, { palette: 'light' });
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () =>
      md ? md({ value: MIXED_DOC, wrapperStyle: { height: '240px' }, style: { height: '100%' } }) : null,
    );
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250); // rAF + 200ms バックストップの同期を待つ

    const wrapper = app.querySelector('.ric-md-editor') as HTMLElement;
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    const wrapperRect = wrapper.getBoundingClientRect();
    const textareaRect = textarea.getBoundingClientRect();

    // textarea の実測高さがラッパーの高さと一致する (±1px)
    expect(Math.abs(textareaRect.height - wrapperRect.height), layoutClues(textarea, mirror)).toBeLessThanOrEqual(1);
    // ラッパー自身は何もはみ出していない (インライン-block のベースライン隙間で
    // scrollHeight が clientHeight を超えていないこと)
    expect(wrapper.scrollHeight).toBeLessThanOrEqual(wrapper.clientHeight + 1);

    // 既存の parity ヘルパーと同じ式でミラーの矩形が textarea と一致し続けることも確認する
    // (幅はスクロールバーの gutter 分を除く)
    const bw = parseFloat(getComputedStyle(textarea).borderLeftWidth || '0') + parseFloat(getComputedStyle(textarea).borderRightWidth || '0');
    expect(Math.abs(mirror.getBoundingClientRect().width - (textarea.clientWidth + bw))).toBeLessThan(0.5);
    const mRect = mirror.getBoundingClientRect();
    const clues = layoutClues(textarea, mirror);
    expect(Math.abs(textareaRect.left - mRect.left), clues).toBeLessThanOrEqual(0.5);
    expect(Math.abs(textareaRect.top - mRect.top), clues).toBeLessThanOrEqual(0.5);
    expect(Math.abs(textareaRect.width - mRect.width), clues).toBeLessThanOrEqual(0.5);
    expect(Math.abs(textareaRect.height - mRect.height), clues).toBeLessThanOrEqual(0.5);
  });

  it('consumer が textarea に当てた font-family がミラーにもコピーされる', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: 'x', style: { fontFamily: 'monospace' } }) : null));
    md = place(handle, createUiMdEditor());
    await flush();
    await flush(250);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    expect(getComputedStyle(mirror).fontFamily).toBe(getComputedStyle(textarea).fontFamily);
  });
});
