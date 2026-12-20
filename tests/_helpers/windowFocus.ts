// 実ブラウザのテスト専用: テストの文書にフォーカスがある (document.hasFocus() が true の) 状態を作る (2.0.0-alpha.55)。
//
// なぜ要るか: Firefox では、テストのファイルごとのページが別々のウィンドウで、Playwright はマウスを動かすたびに、
// そのページのウィンドウを前に出す (Juggler の Page.dispatchMouseEvent が activateAndRun で window.focus() を呼ぶ。
// 公開されているソースで確かめた。この PC では Firefox が起動しないので、動かしては確かめていない)。
// 同時に走るほかのファイルがマウスを使うと、こちらの文書はフォーカスを失う。フォーカスの無い文書では、
// element.focus()・blur() や Tab で activeElement は変わるが、focus・focusin・blur・focusout のイベントが起きない
// (Firefox の振る舞い。CI の記録からの推定)。
// 2026-12-20 の CI の Firefox で、フォーカスで出るツールチップのテストが「文書のフォーカス: false」で落ちた (3 回のうち 2 回)。
// 同じ日に、blur で値を確定する tweakPanel の number 行のテストも「expected 199 to be 10」で落ちた。
// Chromium と WebKit (この PC で確かめた) では、ふつうは 1 回目で文書にフォーカスがある。
//
// 使う範囲: 確かめることが、フォーカスのイベント (focus・blur・focusin・focusout) で走る処理に頼るテストだけ
// (tooltip、tweakPanel の number 行、テストが書いた onfocus・onblur)。本体を withWindowFocus で包む
// (始めに focusWindow を呼ぶだけでは、テストの途中でフォーカスを失ったときに防げない)。
// activeElement だけを見るテスト (編集中ガード、dialog・menu のフォーカスの移動) は、フォーカスが無くても
// activeElement が変わるので包まない。「blur が起きない」ことを確かめるテストも、focus() から確かめるまでの間に
// await が無ければ、ほかのウィンドウに割り込まれないので包まない。

import { commands } from '@vitest/browser/context';

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    focusPage: () => Promise<boolean>;
  }
}

/** テストのページのウィンドウを前に出し、テストの iframe にフォーカスを置く。置けなければ投げる */
export const focusWindow = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) {
    await commands.focusPage();
    if (document.hasFocus()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('focusWindow: テストの文書にフォーカスを置けなかった (document.hasFocus() が false のまま)');
};

/**
 * 文書にフォーカスがある状態で run を走らせる。run が落ちたとき、その間に文書がフォーカスを失っていた
 * (ほかのファイルのマウスでウィンドウが入れ替わった) ときだけ、cleanup を呼んでやり直す (最大 tries 回)。
 * フォーカスを失っていなければ、1 回目の失敗をそのまま投げる (部品の不具合を、やり直しで隠さない)。
 */
export const withWindowFocus = async (run: () => Promise<void>, cleanup: () => void = () => {}, tries = 3): Promise<void> => {
  for (let attempt = 1; ; attempt++) {
    await focusWindow();
    let lost = false;
    const onBlur = (): void => {
      lost = true;
    };
    window.addEventListener('blur', onBlur);
    try {
      await run();
      return;
    } catch (err) {
      lost = lost || !document.hasFocus();
      cleanup();
      if (!lost || attempt >= tries) throw err;
    } finally {
      window.removeEventListener('blur', onBlur);
    }
  }
};
