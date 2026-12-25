// 実ブラウザ回帰テスト: createUiMdEditor (src/mdEditor/mdEditor.ts)。
//
// jsdom はレイアウトを持たない (scrollHeight/clientWidth/getComputedStyle の font metrics が
// 常に 0 or 既定値) ため、「ミラー <pre> の折返し・高さが本物の textarea と一致する」という
// この部品の核心の契約は実ブラウザでしか検証できない。

import { describe, expect, it, vi } from 'vitest';
import { cdp, server, userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { applyTheme } from '../../src/ui/theme.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { uiTextarea } from '../../src/ui/textarea.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import { flush, place, setupApp, until } from '../_helpers/dom.js';
import { parkPointer } from '../_helpers/pointer.js';
import { withWindowFocus } from '../_helpers/windowFocus.js';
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

// ミラーが textarea に合うまで待つ。合わせるのは描画の次のフレームで、大きさを合わせてから文字を入れ、compositionend を
// 聞き始める (空の本文でも、ゼロ幅の空白が 1 つ入る)。だから、どのミラーにも文字が入ったところまで待つ。終わりの flush() は、
// 合わせたことで欄の大きさが変わったとき (スクロールバーが出た、など) の、2 回目の合わせ (ResizeObserver) の分。
const mirrorSynced = async (app: HTMLElement): Promise<void> => {
  await until(() => {
    const mirrors = [...app.querySelectorAll('pre.ric-md-editor__mirror')];
    return mirrors.length > 0 && mirrors.every((m) => m.hasChildNodes());
  }, 'ミラーに文字が入る');
  await flush();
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
      [{ tag: 'style', children: [`.sized textarea { box-sizing: ${boxSizing}; }`] }, md ? md({ value: MIXED_DOC, rows: 3, class: 'sized' }) : null],
    );
    md = place(handle, createUiMdEditor());
    await mirrorSynced(app);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;
    expect(getComputedStyle(textarea).boxSizing).toBe(boxSizing);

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
    await mirrorSynced(app);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    await userEvent.fill(textarea, '# heading\n\n**bold text** and more content that should wrap across multiple lines in a 320px wide box.');
    const zeroWidth = String.fromCharCode(0x200b);
    expect((mirror.textContent ?? '').replace(new RegExp(zeroWidth, 'g'), '')).toBe(textarea.value);

    await flush(); // 縦のスクロールバーが出て欄の内寸が変わったときの、合わせ直し (ResizeObserver の次のフレーム) まで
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
    await mirrorSynced(app);
    expect(mirrorText()).toBe(body);
    const first = app.querySelector('pre.ric-md-editor__mirror');

    handle.mode = 'edit'; // 別の場所に描く
    await until(() => app.querySelector('pre.ric-md-editor__mirror') !== first, '別の場所に描かれる');
    await mirrorSynced(app);
    expect(app.querySelector('pre.ric-md-editor__mirror')).not.toBe(first); // 作り直されていること (この検査の前提)
    expect(mirrorText()).toBe(body);

    handle.mode = 'preview'; // 一度描かない
    await until(() => app.querySelector('pre.ric-md-editor__mirror') === null, '欄が描かれなくなる');
    expect(mirrorText()).toBeNull();
    handle.mode = 'split';
    await mirrorSynced(app);
    expect(mirrorText()).toBe(body);
  });

  it('ラッパー幅を変えると (ResizeObserver 経由で) 折返し高さが再同期される', async () => {
    const app = setupApp();
    app.style.width = '320px';
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: MIXED_DOC }) : null));
    md = place(handle, createUiMdEditor());
    await mirrorSynced(app);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    const before = mirror.style.width;
    app.style.width = '520px';
    await until(() => mirror.style.width !== before, '欄の大きさの変化 (ResizeObserver) を受けて、ミラーの幅が変わる');
    await flush(); // 幅が変わって折返しが変わり、スクロールバーが消えたときの、もう 1 回の合わせの分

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
    await mirrorSynced(app);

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
    await mirrorSynced(app);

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

  // 色分けしないときの違いは、写しが無いことと、文字が透明でないことだけ (2.0.0-alpha.57)
  it("highlight: 'none' では写しが無く、文字がふつうに見え、欄の地は uiTextarea と同じ", async () => {
    // 前のファイルが残したマウスが片方の欄に乗っていると、その欄だけ乗せたときの地になる (描く前に退ける)
    await parkPointer();
    const app = setupApp();
    applyTheme(app, { palette: 'light' });
    createApp('#app', { md: createUiMdEditor({ value: 'plain text' }) }, (s) => [s.md({ highlight: 'none' }), uiTextarea({ value: 'x' }), s.md()]);
    await mirrorSynced(app);
    const look = [...app.querySelectorAll('textarea')].map((t) => {
      const { webkitTextFillColor, backgroundColor } = getComputedStyle(t);
      return [webkitTextFillColor, backgroundColor];
    });
    expect(app.querySelectorAll('pre').length).toBe(1);
    expect(look[0]).toEqual(look[1]);
    expect(look[2]).toEqual(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)']);
  });

  it('disabled の濃さは、写しも同じ', async () => {
    const app = setupApp();
    createApp('#app', { md: createUiMdEditor({ value: 'x', disabled: true }) }, (s) => s.md());
    await mirrorSynced(app);
    expect(['textarea', 'pre'].map((el) => getComputedStyle(app.querySelector(el)!).opacity)).toEqual(['0.45', '0.45']);
  });

  // 欄の地が塗られていると、下の写しが隠れ、文字は透明なので何も見えない。alpha.56 までは、マウスを乗せると塗られていた
  it('写しが入ってからマウスを乗せて待つまで、欄の地は一度も塗られない', async () => {
    const app = setupApp();
    applyTheme(app, { palette: 'light' });
    createApp('#app', { md: createUiMdEditor({ value: '# title' }) }, (s) => s.md());
    const textarea = app.querySelector('textarea')!;
    // 透明の値は、ブラウザによって rgba(0, 0, 0, 0) と oklab(0 0 0 / 0) がある
    const painted = (): boolean => app.querySelector('pre')!.hasChildNodes() && !/[,/] ?0\)$/.test(getComputedStyle(textarea).backgroundColor);
    const seen: boolean[] = [];
    for (let i = 0; i < 20; i += 1) { await flush(20); seen.push(painted()); }
    await userEvent.hover(textarea);
    expect(textarea.matches(':hover')).toBe(true); // 前提
    for (let i = 0; i < 20; i += 1) { await flush(20); seen.push(painted()); }
    await userEvent.unhover(textarea);
    expect(seen).not.toContain(true);
  });

  it.each([
    ['rows', { rows: 4 }],
    ['autoResize', { autoResize: { minRows: 2 } }],
    ['autoResize (上限あり)', { autoResize: { minRows: 2, maxRows: 5 } }],
    ['箱の高さ', { style: { height: '240px', padding: '10px', border: '3px solid red' } }],
    ['箱の高さと autoResize', { style: { height: '90px' }, autoResize: { minRows: 1 } }],
  ])("箱と欄の大きさは、highlight: 'none' でも色分けありでも同じ (%s)", async (_n, props) => {
    const app = setupApp();
    app.style.width = '320px';
    applyTheme(app, { palette: 'light' });
    createApp('#app', { md: createUiMdEditor({ value: MIXED_DOC }) }, (s) => [s.md(props), s.md({ ...props, highlight: 'none' })]);
    await mirrorSynced(app);
    const sizes = [...app.querySelectorAll<HTMLElement>('.ric-md-editor')].map((box) =>
      [box, box.querySelector('textarea')!].map((el) => [el.getBoundingClientRect().width, el.getBoundingClientRect().height, el.scrollHeight]),
    );
    expect(sizes.length).toBe(2);
    expect(sizes[1]).toEqual(sizes[0]);
  });

  it('打って上限をまたいでも、フォーカス・カーソル・スクロールの位置が残る', async () => {
    const app = setupApp();
    app.style.width = '320px';
    const text = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');
    createApp('#app', { md: createUiMdEditor({ value: text, rows: 4, maxHighlightLength: text.length }) }, (s) => s.md());
    await mirrorSynced(app);
    const textarea = app.querySelector('textarea')!;
    textarea.focus();
    textarea.setSelectionRange(100, 100);
    // カーソルの行 (line 13) を、見える範囲の 2 行目に置く。範囲の外だと、Firefox は打ったときにカーソルの所まで動かす
    textarea.scrollTop = 12 * parseFloat(getComputedStyle(textarea).lineHeight);
    const top = textarea.scrollTop;
    expect(top).toBeGreaterThan(100);
    const typeAt = async (insert: string, from: number, to: number, mirrors: 0 | 1): Promise<void> => {
      textarea.setRangeText(insert, from, to, 'end');
      textarea.dispatchEvent(new InputEvent('input', { bubbles: true }));
      await until(() => app.querySelectorAll('pre').length === mirrors, mirrors ? '写しが作り直される' : '写しが無くなる');
      if (mirrors) await mirrorSynced(app);
    };
    const transparent = (): boolean => getComputedStyle(textarea).webkitTextFillColor === 'rgba(0, 0, 0, 0)';
    const state = () => [document.activeElement === textarea, textarea.selectionStart, app.querySelectorAll('pre').length, transparent()];
    await typeAt('x', 100, 100, 0); // 超える
    expect(state()).toEqual([true, 101, 0, false]);
    await typeAt('', 100, 101, 1); // 戻る
    expect(state()).toEqual([true, 100, 1, true]);
    expectScrollTop(textarea, top, '欄の位置');
    expectScrollTop(app.querySelector('pre')!, textarea.scrollTop, '作り直した写しも同じ位置');
  });

  // 本物の変換は、Chromium の CDP でだけ起こせる。変換を打ち切ると compositionend が途中で起き、文字が重なる
  it.skipIf(server.browser !== 'chromium')('日本語入力の変換中に上限をまたいでも、変換が切れない', async () => {
    const app = setupApp();
    const handle = createApp('#app', { md: createUiMdEditor({ value: '前', maxHighlightLength: 2 }) }, (s) => s.md());
    await mirrorSynced(app);
    const send = (method: string, params: object): Promise<unknown> => (cdp() as unknown as { send: (m: string, p: object) => Promise<unknown> }).send(method, params);
    await withWindowFocus(async () => {
      const textarea = app.querySelector('textarea')!;
      textarea.focus();
      textarea.setSelectionRange(1, 1);
      const seen: string[] = [];
      for (const type of ['compositionstart', 'compositionend']) textarea.addEventListener(type, () => seen.push(type));
      const mirrors: number[] = [];
      for (const text of ['か', 'かn', 'かん', 'かんじ', '漢字', '漢']) {
        await send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await flush(50);
        expect(textarea.value).toBe(`前${text}`);
        mirrors.push(app.querySelectorAll('pre').length);
      }
      expect(mirrors).toEqual([1, 0, 0, 0, 0, 1]);
      await send('Input.insertText', { text: '漢字' });
      await until(() => app.querySelector('pre') === null, '確定した本文 (上限を超える) で描き直される');
      await flush(); // 描き直しのあとに、変換を打ち切る compositionend が起きないことも見る
      expect(seen).toEqual(['compositionstart', 'compositionend']);
      expect([textarea.value, handle.md.value, app.querySelector('textarea') === textarea, document.activeElement === textarea]).toEqual(['前漢字', '前漢字', true, true]);
    });
  });

  it('IME 変換中 (compositionstart→input→compositionend) でもミラーが正しく追従し、console error を出さない', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md() : null));
    md = place(handle, createUiMdEditor());
    await mirrorSynced(app);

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
    await mirrorSynced(app);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    // input は発火しない — compositionend の addEventListener だけが同期経路になる
    textarea.value = '確定テキスト';
    textarea.dispatchEvent(new CompositionEvent('compositionend', { data: '確定テキスト' }));

    await flush(20);
    const zeroWidth2 = String.fromCharCode(0x200b);
    expect((mirror.textContent ?? '').replace(new RegExp(zeroWidth2, 'g'), '')).toBe('確定テキスト');
  });

  // class と style は外の箱に付く (2.0.0-alpha.57) ので、箱の高さを決めれば textarea がそれに従う。箱に枠や余白を付けても、
  // ミラーは textarea に重なったまま。中身が箱より長いとき (縮む) と短いとき (伸びる) の両方。
  // alpha.56 までは wrapperStyle で箱を固定し、textarea に style: { height: '100%' } を渡していた。
  it.each([
    ['長い本文', { value: MIXED_DOC, rows: 30 }],
    ['短い本文', { value: 'x' }],
    ['autoResize', { value: MIXED_DOC, autoResize: { minRows: 1 } }],
  ])('箱の高さを決めると、textarea が箱いっぱいになる (%s)', async (_n, props) => {
    const app = setupApp();
    app.style.width = '320px';
    applyTheme(app, { palette: 'light' });
    createApp('#app', { md: createUiMdEditor() }, (s) => s.md({ ...props, style: { height: '240px', boxSizing: 'content-box', padding: '10px 20px', border: '3px solid red' } }));
    await mirrorSynced(app);

    const wrapper = app.querySelector('.ric-md-editor') as HTMLElement;
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    const textareaRect = textarea.getBoundingClientRect();

    // textarea の実測高さが箱の中身の高さと一致する (±1px)
    expect(Math.abs(textareaRect.height - 240), layoutClues(textarea, mirror)).toBeLessThanOrEqual(1);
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

  it('箱に当てた font-family を textarea が受け継ぎ、ミラーにもコピーされる', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: 'x', style: { fontFamily: 'monospace' } }) : null));
    md = place(handle, createUiMdEditor());
    await mirrorSynced(app);

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    expect(getComputedStyle(textarea).fontFamily).toBe('monospace');
    expect(getComputedStyle(mirror).fontFamily).toBe('monospace');
  });

  // 2.0.0-alpha.57: それまでは最初の場所のミラーだけを描いていて、2 か所目は (文字が透明なので) 真っ白だった
  it('2 か所に描くと、どちらもミラーが出て、片方で打つともう片方も同じ本文になる', async () => {
    const app = setupApp();
    const handle = createApp('#app', { md: createUiMdEditor({ value: MIXED_DOC }) }, (s) => [s.md({ rows: 3 }), s.md({ rows: 5 })]);
    await mirrorSynced(app);
    const areas = [...app.querySelectorAll('textarea')];
    const mirrors = [...app.querySelectorAll<HTMLElement>('pre.ric-md-editor__mirror')];
    const text = (el: HTMLElement): string => el.textContent!.replace(/\u200b/g, '');
    expect(mirrors.map(text)).toEqual([MIXED_DOC, MIXED_DOC]);
    expect(mirrors.map((m) => m.scrollHeight)).toEqual(areas.map((t) => t.scrollHeight));
    areas[1]!.value = '# typed';
    areas[1]!.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await until(() => text(mirrors[0]!) === '# typed', '打っていないほうのミラーも同じ本文になる');
    expect(handle.md.value).toBe('# typed');
    expect(areas.map((t) => t.value)).toEqual(['# typed', '# typed']);
    expect(mirrors.map(text)).toEqual(['# typed', '# typed']);
  });

  // 日本語入力の変換中は、打つたびに部品の値が変わって描き直しが走る。欄の value を書くと、ブラウザは変換を打ち切って
  // 文字が壊れるので、変換中 (フォーカスのある欄) には一度も書かないことを見る。値を渡していて、アプリが別の文字に
  // 直して返すときも同じ。
  it.each(['部品が値を持つ', 'アプリが値を持ち、大文字に直して返す'])('変換中の描き直しで、欄の value を書かない (%s)', async (kind) => {
    const app = setupApp();
    const handle = createApp('#app', { body: '', n: 0, md: createUiMdEditor() }, (s) => [
      String(s.n),
      s.md(kind === '部品が値を持つ' ? {} : { value: s.body, onValueChange: (next) => { s.body = next.toUpperCase(); } }),
    ]);
    await mirrorSynced(app);
    await withWindowFocus(async () => {
      const textarea = app.querySelector('textarea')!;
      textarea.focus();
      const { get, set } = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!;
      textarea.dispatchEvent(new CompositionEvent('compositionstart'));
      let written = 0;
      Object.defineProperty(textarea, 'value', { configurable: true, get() { return get!.call(this); }, set(v) { written += 1; set!.call(this, v); } });
      for (const text of ['k', 'か', 'かn', 'かん']) {
        set!.call(textarea, text);
        textarea.dispatchEvent(new InputEvent('input', { isComposing: true, bubbles: true }));
        handle.n += 1;
        await flush();
        expect([textarea.value, app.querySelector('pre')!.textContent]).toEqual([text, text]);
      }
      expect(written).toBe(0);
      expect(kind === '部品が値を持つ' ? handle.md.value : handle.body).toBe('かん');
      textarea.dispatchEvent(new CompositionEvent('compositionend', { data: 'かん' }));
      delete (textarea as { value?: string }).value;
    });
  });
});
