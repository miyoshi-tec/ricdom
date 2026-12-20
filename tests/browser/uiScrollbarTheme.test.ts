// 実ブラウザ回帰テスト: [data-ricdom-theme] 配下でページ全体のスクロールバー既定スタイル
// (設計書 §13) が有効なことを確認する (v1 の `.ric-page, .ric-page *` 相当の後継)。
//
// 2.0.0-alpha.21 (オーナー決定、App-B 報告) より前は `::-webkit-scrollbar*` 疑似要素の
// ルールも併記していたが、Chromium 121+ では同じ要素に `scrollbar-width`/`scrollbar-color`
// のどちらかが `auto` 以外だと `::-webkit-scrollbar*` 系ルールを一切無視する (実装仕様)。
// このファイルは元から両方を同じ要素に指定していたため、`::-webkit-scrollbar*` 側は
// Chromium ではずっと dead code だった (App-B が実機のデバイスピクセル計測で発見 —
// つまみ幅が指定していた 8px ではなく標準の thin バーの実測値だった)。2.0.0-alpha.21 で
// そのブロックを削除し標準プロパティだけにしたため、ここでは標準プロパティの computed
// 値だけを検証する (`::-webkit-scrollbar` は擬似要素なので computed style からの直接
// 検証はそもそもできない — 削除前から変わらない制約)。
//
// computed 値で確かめられるかは、ブラウザと環境で違うので、機能で分ける (ブラウザの名前では分けない):
//   - scrollbar-color の無いブラウザ (Safari / WebKit 26) は、その宣言を捨てる。computed に出ない
//   - テストを動かす環境が scrollbar-width を固定していると (CI の Playwright の Firefox 141 は、規則の
//     無い要素でも 'none' を返す。初期値は 'auto' なので、環境がスクロールバーを隠している)、computed に出ない
// どのブラウザでも、ricdom-ui の CSS が規則を配っていることは、CSS の文字列で確かめる (最後の describe)。

import { describe, expect, it } from 'vitest';
import { applyTheme } from '../../src/ui/theme.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { setupApp } from '../_helpers/dom.js';
import { ricdomRuleBody } from '../_helpers/cssText.js';

injectStyles(document);

// 機能の検出: scrollbar-color。公開資料では Chromium 121+・Firefox 64+ にあり、Safari (WebKit 26) には無い
const HAS_SCROLLBAR_COLOR = CSS.supports('scrollbar-color', 'red blue');

// 環境の検出: 要素に直接書いた scrollbar-width が computed に出るか。CI の Playwright の Firefox 141 では出ない
// (環境がスクロールバーを隠すため、どの要素も 'none')。Chromium と WebKit では出る
const SCROLLBAR_WIDTH_OBSERVABLE = (() => {
  const probe = document.createElement('div');
  probe.style.setProperty('scrollbar-width', 'thin');
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).getPropertyValue('scrollbar-width');
  probe.remove();
  return value === 'thin';
})();

const widthOf = (el: Element): string => getComputedStyle(el).getPropertyValue('scrollbar-width');
const colorOf = (el: Element): string => getComputedStyle(el).getPropertyValue('scrollbar-color');

describe('実ブラウザ: [data-ricdom-theme] 配下のスクロールバー規則 (2.0.0-alpha.21、標準プロパティのみ)', () => {
  describe.runIf(SCROLLBAR_WIDTH_OBSERVABLE)('scrollbar-width (computed に出る環境)', () => {
    it('applyTheme した要素自身に scrollbar-width: thin の computed 値が入る', () => {
      const app = setupApp();
      applyTheme(app, { palette: 'light' });
      expect(widthOf(app)).toBe('thin');
    });

    it('子孫要素にも scrollbar-width が継承経由ではなく規則自体で適用される ([data-ricdom-theme] *)', () => {
      const app = setupApp();
      app.innerHTML = '<div id="child" style="overflow:auto; height:10px;"></div>';
      applyTheme(app, { palette: 'dark' });
      expect(widthOf(document.getElementById('child')!)).toBe('thin');
    });

    it('applyTheme していない要素には規則が適用されない (scrollbar-width は既定 auto のまま)', () => {
      document.body.innerHTML = '<div id="plain"></div>';
      expect(widthOf(document.getElementById('plain')!)).toBe('auto');
    });
  });

  describe.runIf(HAS_SCROLLBAR_COLOR)('scrollbar-color (対応しているブラウザ)', () => {
    it('applyTheme した要素自身に scrollbar-color の computed 値が入る', () => {
      const app = setupApp();
      applyTheme(app, { palette: 'light' });
      const color = colorOf(app);
      // 既定 (未適用) は 'auto'。[data-ricdom-theme] の規則が効いていれば
      // scrollbar-thumb の色 + transparent の 2 値になる ('auto' ではなくなる)。
      expect(color).not.toBe('auto');
      // `つまみ色 transparent` の 2 値 (つまみ色 + トラック) が computed に反映されている
      // こと。thumb 側 (`color-mix()`) の解決後の関数表記は
      // ブラウザ/カラースペースの実装差で変わりうる (実測で `color(srgb ...)` 形式) ため
      // 文字列そのものは検証しない — track 側の `transparent` キーワードは Chromium の実測で
      // 常に `rgba(0, 0, 0, 0)` に解決される、という決定的な事実だけを見る。
      expect(color.endsWith('rgba(0, 0, 0, 0)')).toBe(true);
    });

    it('子孫要素にも scrollbar-color が規則自体で適用される ([data-ricdom-theme] *)', () => {
      const app = setupApp();
      app.innerHTML = '<div id="child" style="overflow:auto; height:10px;"></div>';
      applyTheme(app, { palette: 'dark' });
      expect(colorOf(document.getElementById('child')!)).not.toBe('auto');
    });

    it('applyTheme していない要素には規則が適用されない (scrollbar-color は既定 auto のまま)', () => {
      document.body.innerHTML = '<div id="plain"></div>';
      expect(colorOf(document.getElementById('plain')!)).toBe('auto');
    });
  });

  // 上の 2 つと対になる: computed で確かめられないブラウザ・環境でも、ricdom-ui の CSS は同じ規則を配る
  // (知らないブラウザは宣言を捨て、ネイティブのスクロールバーのまま。SPEC §8)
  it('ricdom-ui の CSS は、どのブラウザでも [data-ricdom-theme] とその子孫に scrollbar-width と scrollbar-color を配る', () => {
    const body = ricdomRuleBody(':where([data-ricdom-theme]), :where([data-ricdom-theme]) *');
    expect(body, '規則がある').not.toBeNull();
    expect(body).toMatch(/scrollbar-width:\s*thin;/);
    // つまみの色は、その場の文字色を 30% 混ぜた色 (2.0.0-alpha.55 から。alpha.54 までは変数 --ric-scrollbar-thumb)
    expect(body).toMatch(/scrollbar-color:\s*color-mix\(in srgb, currentColor 30%, transparent\)\s+transparent;/);
  });
});
