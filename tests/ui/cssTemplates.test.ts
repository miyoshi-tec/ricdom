// buildStylesheet (設計書 §4/§13、状態を持たない部品 + スクロールバー既定スタイル)

import { describe, expect, it } from 'vitest';
import { buildStylesheet } from '../../src/ui/cssTemplates.js';

describe('buildStylesheet: 状態を持たない部品の規則を含む', () => {
  const css = buildStylesheet();

  it.each(['.ric-textarea', '.ric-checkbox', '.ric-select', '.ric-radiogroup', '.ric-range', '.ric-color', '.ric-separator', '.ric-text', '.ric-icon', '.ric-col', '.ric-row', '.ric-grid', '.ric-panel', '.ric-md-pre', '.ric-code-pre'])(
    '%s の規則を含む',
    (selector) => {
      expect(css).toContain(selector);
    },
  );

  // 2.0.0-alpha.21 (オーナー決定、App-B 報告): [data-ricdom-theme] スコープの既定
  // スクロールバースタイルから `::-webkit-scrollbar*` 疑似要素ルールを削除し、標準の
  // scrollbar-width/scrollbar-color だけにした。理由は Chromium 121+ で標準プロパティが
  // auto 以外の値を持つ要素には ::-webkit-scrollbar* 系ルールが一切適用されない
  // (dead code だった、実機のデバイスピクセル計測で発覚) — 詳細は cssTemplates.ts の
  // SCROLLBAR_CSS 直前のコメント、SPEC §8 の FACT 参照。
  it('[data-ricdom-theme] スコープのスクロールバー既定スタイルを含む (v1 の .ric-page 相当、設計書 §13、標準プロパティのみ)', () => {
    expect(css).toContain('[data-ricdom-theme]');
    expect(css).toContain('scrollbar-width: thin');
    expect(css).toContain('scrollbar-color');
  });

  it('[data-ricdom-theme] スコープには ::-webkit-scrollbar* ルールがもう無い (2.0.0-alpha.21、dead code 削除)', () => {
    expect(css).not.toContain('[data-ricdom-theme])::-webkit-scrollbar');
  });

  // .ric-scroll-pane も同じ要素に標準の scrollbar-width / scrollbar-color を当てているので、
  // 併記していた ::-webkit-scrollbar* は同じ理由で dead code だった → 同じ alpha で削除。
  // stylesheet 全体に webkit 疑似要素のスクロールバー規則が 1 つも残らないことを固定する
  // (標準プロパティ 1 本、canon は 1 つ)。
  it('stylesheet 全体に ::-webkit-scrollbar* ルールが残っていない (標準プロパティ 1 本)', () => {
    expect(css).not.toContain('::-webkit-scrollbar');
    expect(css).toContain('.ric-scroll-pane {');
    expect(css).toMatch(/\.ric-scroll-pane \{[^}]*scrollbar-width: thin/);
  });

  it('.ric-panel[inert] で disabled の見た目 (opacity) を表現する', () => {
    expect(css).toContain('.ric-panel[inert]');
  });

  it('既存の規則も引き続き含まれる', () => {
    expect(css).toContain('.ric-button');
    expect(css).toContain('.ric-dialog');
    expect(css).toContain('.ric-menu');
    expect(css).toContain('.ric-toast__item');
    expect(css).toContain('.ric-tooltip__popup');
  });

  // ボタンの size は 2.0.0-alpha.55 で無くした (CSS の B 案)。大きさは文字に付いてくる
  it('uiButton の size の規則 (.ric-button--sm/--lg) は無い (2.0.0-alpha.55)', () => {
    expect(css).not.toContain('.ric-button--sm');
    expect(css).not.toContain('.ric-button--lg');
  });

  // メニューの項目 (.ric-menu__item) はふつうアプリが書いた uiButton。div などの項目でも、アイコンと文字の中心をそろえる
  // align-items: center と gap をボタンと同じ規則で持つ (2.0.0-alpha.2 の実機のバグの修正を、alpha.55 でも続ける)
  it('.ric-menu__item は、ボタンと同じ規則で align-items:center と gap を持つ (2.0.0-alpha.2)', () => {
    const rule = css.match(/\n\.ric-button, \.ric-menu__item, \.ric-tabs__tab[^{]*\{[^}]*\}/);
    expect(rule).not.toBeNull();
    expect(rule![0]).toContain('align-items: center');
    expect(rule![0]).toContain('gap:');
    expect(css).toMatch(/\.ric-menu__item \{[^}]*justify-content: start/);
  });

  // 2.0.0-alpha.56 (App-K・L の報告): ぼかしを消すなら、面の地は全部不透明にする (alpha.55 は --ric-color-bg が抜けていた)
  it('透明効果を減らす設定では、glass・glass-dark の地の色がどれも不透明になる', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-transparency: reduce)'));
    for (const name of ['glass', 'glass-dark']) {
      const rule = block.match(new RegExp(`theme="${name}"\\]\\) \\{([^}]*)\\}`))![1]!;
      expect(rule).toContain('--ric-blur: none');
      for (const v of ['bg', 'control', 'border']) expect(rule).toMatch(new RegExp(`--ric-color-${v}: #[0-9a-f]{3,6};`));
    }
  });

  // ハイコントラスト (強制カラー) では、地の色がどれも同じになる。色だけで示している物は、枠や OS の色で見えるようにする
  it('強制カラーでは、進み具合の棒・splitter の仕切り・選ばれたタブが OS の色で見える', () => {
    const block = css.slice(css.indexOf('@media (forced-colors: active)'));
    for (const cls of ['.ric-progress__track', '.ric-progress__fill', '.ric-splitter__divider', '.ric-tabs--pill .ric-tabs__tab--active']) expect(block).toContain(cls);
  });

  // 2.0.0-alpha.55: 変数の既定値は 1 か所 (:where(:root))。テーマの塗りとパレットは :where() で詳細度 0 (App-I #1、alpha.8)
  it('変数の既定値は :where(:root) に、テーマの塗りとパレットは :where() に書く (詳細度 0)', () => {
    expect(css).toContain(':where(:root) {');
    expect(css).toContain(':where([data-ricdom-theme]) { color-scheme: light dark; background-color: var(--ric-color-bg); color: var(--ric-color-fg); }');
    expect(css).not.toMatch(/(^|[\s,}])\[data-ricdom-theme="[a-z-]+"\]\s*\{/);
  });
});
