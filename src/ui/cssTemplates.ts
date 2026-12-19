// ricdom/ui — CSS テンプレート (設計書 §4)
//
// v1 (ric_ui/css_templates.js) から各部品の規則を移植する。ボタン/入力/dialog/
// menu/popover/toast/tooltip、状態を持たない部品 (control/layout/text) 一式 + ページ全体
// スクロールバー既定スタイルを含む。v1 との相違点:
//   - `.ric-page ` プレフィックスを廃止。v2 には `create_ui_page` に相当する「テーマ適用
//     スコープ用コンポーネント」が無く、`applyTheme(el, ...)` は任意の要素に直接 CSS 変数を
//     当てるだけなので (§4)、CSS 側は単純なクラスセレクタで書ける (変数は通常の CSS
//     継承で子孫に届く)。
//   - v1 の「ページ全体スクロールバー既定スタイル」(`.ric-page, .ric-page *` への一括適用) は、
//     v2 に page 部品が無いため `[data-ricdom-theme]` (applyTheme が付与するマーカー属性) を
//     スコープに使う方式に置き換えた (設計書 §13 で確定。SCROLLBAR_CSS 参照)。
//   - v1 の create_ui_popup は label/icon/chevron の 3 モードを持つ汎用ドロップダウンだったが、
//     v2 の createMenu は「role=menu の本体」に絞ったメニュー部品として設計
//     し直した (開くボタンはアプリが書く。設計書 E の記述 — aria-haspopup="menu" / role="menu" / menuitem 自動付与)。
//     CSS もそれに合わせて簡略化する。
//   - v1 の ui_panel はテーマ上書き props (`{theme, density, font_size}`) を持ったが、v2 の
//     uiPanel は持たない (設計書 §13)。disabled の見た目 (opacity) も JS 側の inline style
//     計算をやめ、`.ric-panel[inert]` の CSS セレクタで表現する (PANEL_CSS 参照)。

const fg = 'var(--ric-color-fg)';
const fm = 'var(--ric-color-fg-muted)';
const bg = 'var(--ric-color-bg)';
const bd = 'var(--ric-color-border)';
const ct = 'var(--ric-color-control)';
const ac = 'var(--ric-color-accent)';
const af = 'var(--ric-color-accent-fg, #fff)';
const r = 'var(--ric-radius)';
const g = 'var(--ric-gap)';
const px = 'var(--ric-pad-x)';
const py = 'var(--ric-pad-y)';
const ch = 'var(--ric-control-h)';
// フォールバック値付き: applyTheme が呼ばれる前 (または呼ばれない) でも `transition` の宣言が
// 有効な値を持つようにする (フォールバックが無いと宣言ごと無効になり、動きが無くなる)。
// 開閉の状態は動きの終わりを待たずに決まる (設計書 §85) ので、動きが無くても開閉は正しく動く。
const dur = 'var(--ric-duration, 200ms)';
const eas = 'var(--ric-easing, ease)';
const sh = 'var(--ric-shadow)';
const tb = 'var(--ric-tooltip-bg)';
const tf = 'var(--ric-tooltip-fg)';
const cb = 'var(--ric-code-bg)'; // コードブロック背景 (v1 v0.4.1〜、tooltip とは独立)
const cf = 'var(--ric-code-fg)'; // コードブロック文字色
const gm = 'var(--ric-gap-md)';
const sbt = 'var(--ric-scrollbar-thumb)'; // スクロールバーつまみ色 (v1 v0.4.2〜)
// --ric-scrollbar-thumb-hover はここでは使わない (2.0.0-alpha.21 で ::-webkit-scrollbar-thumb:hover
// ルールを削除したため — SCROLLBAR_CSS 直前のコメント参照)。トークン自体は残す (theme.ts の
// computeThemeVars がどのパレットにも入れる。consumer が自前の ::-webkit-scrollbar-thumb:hover
// ルールで使う余地を残すため。当初は exportTheme/exportSettings の往復対象でもあった —
// その 2 つは 2.0.0-alpha.46 で削除)。
// --ric-popup-blur / --ric-panel-shadow は 7 テーマすべてが明示する値 (theme.ts、
// 2.0.0-alpha.21 まではライト/ダーク/ティールに欠けており cyber/aqua/glass/glass-dark
// だけが明示していた — App-B 報告 #6、テーマ切替で古いテーマの値が inline style に
// 残留するバグの一因)。フォールバックはそれでも残す — applyTheme / createTheme を通さず、
// consumer が自分の CSS で `--ric-*` 変数を一部だけ定義した場合に、
// var() がフォールバック無しで空になり宣言ごと無効になるのを防ぐため。
// `--ric-popup-blur` (公開トークン) → 未指定なら `--ric-surface-blur` (2.0.0-alpha.18 新設、
// glass/glass-dark 用) → それも未指定なら 'none' の 3 段フォールバック。既存 5 テーマは
// どちらも変えていないので popup/panel の見た目は不変 (cyber/aqua は --ric-popup-blur を
// 引き続き明示、他は両方とも 'none')。
const bl = 'var(--ric-popup-blur, var(--ric-surface-blur, none))';
const ps = 'var(--ric-panel-shadow, var(--ric-shadow))';
// フローティング面 (dialog/toast/tooltip/popover/tweak) の backdrop-filter
// (2.0.0-alpha.18)。menu/panel だけは上の `bl` (--ric-popup-blur 優先) を使う — 理由は
// bl 自身のコメント参照。入力・ボタン・textarea・table・select には掛けない
// (backdrop-filter はコストが要素数に比例するため、常に大量に存在しうるコントロール類には
// 掛けない方針。SPEC §8 に FACT として明記)。
const sbf = 'var(--ric-surface-blur, none)';
const fs = 'var(--ric-font-size, 14px)';
// ricdom/md-editor (opt-in サブパス) のトークン。このファイル (ricdom/ui) には
// createUiMdEditor の実装コードは一切無い — CSS だけをここに置く理由は「CSS は 1 枚」の
// canon (consumer が既に読み込んでいる ricdom-ui.css の外に 2 枚目のスタイルシートを
// 増やさない) を優先するため。
const mdh = 'var(--ric-md-heading)';
const mde = 'var(--ric-md-emphasis)';
const mdl = 'var(--ric-md-link)';
const mdu = 'var(--ric-md-url)';
const mdcb = 'var(--ric-md-code-bg)';
const mdq = 'var(--ric-md-quote)';
const mdm = 'var(--ric-md-marker)';
const mdmeta = 'var(--ric-md-meta)';

const b1 = '1px solid var(--ric-color-border)';
const da = 'var(--ric-duration, 200ms) var(--ric-easing, ease)'; // dur と eas

// 下の *_CSS は、文字列ではなく関数にする。変数を埋め込んだテンプレート文字列は、束ねる道具が「消してよい」と
// 判断できず、uiButton だけを import したアプリにも全部品の CSS が入っていた (2.0.0-alpha.42、tests/ui/treeShaking.test.ts)。

// フォーム部品の共通の土台 (2.0.0-alpha.32、設計書 §51)。ブラウザは <button> / <input> / <select> /
// <textarea> に独自の既定 (UA スタイルシート) を当てる: 書体・太さ・斜体・字間は親から継承せず
// (Windows の Chromium では Arial 13.33px / 400 / normal)、box-sizing は要素ごとに違う
// (input / textarea は content-box、button / select は border-box)。ricdom-ui が描く「文字を持つ
// フォーム要素」は、ここで一度だけ「ページの指定に従う・大きさは外形で数える」に揃える。
//   - alpha.24 / 25 / 29 では同じ宣言を規則ごとに書いていて、書き忘れた部品が報告で見つかった。
//     **新しい部品が <button> などを自前のクラスで描くときは、このセレクタに足すこと**
//     (足し忘れは tests/browser/uiControlFont.test.ts の全数走査が落ちて分かる)
//   - 各部品の規則より前に置く (buildStylesheet の先頭)。詳細度は同じなので、部品が
//     font-weight などを自分で決めていれば後勝ちでそちらが効く
//   - line-height は揃えない: 見出しやタブは line-height: normal のままのほうがページの書体に
//     合い、継承させるとページの行間で部品の高さが変わってしまう (設計書 §48)
//   - text-transform / text-indent / text-align / text-shadow / word-spacing も揃えない: 段落向けの
//     指定が入力欄やボタンに及ぶのを UA の既定が防いでいて、そのほうが望ましい
const CONTROL_BASE_CSS = (): string => `
.ric-button,
.ric-input,
.ric-textarea,
.ric-select,
.ric-accordion__header,
.ric-tabs__tab,
.ric-splitter__collapse-btn,
.ric-dialog__close,
.ric-toast__close,
.ric-tweak-folder__header {
  box-sizing: border-box;
  font-family: inherit;
  font-weight: inherit;
  font-style: inherit;
  letter-spacing: inherit;
}`;

// 下のテンプレートの「.ric-button--link」についてのメモ (配布する CSS に入れないよう、外に置く):
//   v1 ric_ui/control/ui_button.js の 'link' variant を復活 (App-B からの報告、
//   2.0.0-alpha.8、設計書 §20「v1 で正式 prop だったものは復活が原則」)。背景・枠・
//   高さ制限を全部外したテキスト風ボタン (breadcrumb / inline link 用途)。size (sm/md/lg)
//   の高さ指定より後ろに置かず、hover/active で height:auto を再上書きされないよう
//   sm/md/lg より先に定義する (CSS 内の記述順は詳細度が同じ場合の後勝ちに影響するため、
//   v1 (css_templates.js) と同じ並び順を踏襲)。
// 下のテンプレートの「translate: 0」についてのメモ (配布する CSS に入れないよう、外に置く):
//   link variant: テキスト風なので press-jump (translate/filter) はさせない
const BUTTON_CSS = (): string => `
.ric-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4em;
  height: ${ch};
  padding: 0 ${px};
  border: ${b1};
  border-radius: ${r};
  background: ${ct};
  color: ${fg};
  font-size: 1em;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  appearance: none;
  white-space: nowrap;
  transition: background 0.1s, border-color 0.1s, filter 0.1s, translate 0.07s;
}
.ric-button:hover:not(:disabled) {
  background: ${bd};
  border-color: ${fm};
}
.ric-button:active:not(:disabled) {
  translate: 0 1px;
  filter: brightness(0.85);
}
.ric-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ric-button--primary {
  background: ${ac};
  border-color: ${ac};
  color: ${af};
}
.ric-button--primary:hover:not(:disabled) {
  background: ${ac};
  border-color: ${ac};
  filter: brightness(1.15);
}
.ric-button--primary:active:not(:disabled) {
  translate: 0 1px;
  filter: brightness(0.9);
}
.ric-button--ghost {
  border-color: transparent;
  background: transparent;
}
.ric-button--ghost:hover:not(:disabled) {
  border-color: ${fm};
  background: ${bd};
}
.ric-button--link {
  border-color: transparent;
  background: transparent;
  color: inherit;
  font: inherit;
  height: auto;
  padding: 1px 5px;
  line-height: 1.4;
  white-space: nowrap;
}
.ric-button--link:hover:not(:disabled) {
  background: ${bd};
  border-color: transparent;
}
.ric-button--link:active:not(:disabled) {
  translate: 0;
  filter: none;
  background: color-mix(in srgb, ${fg} 14%, transparent);
}
.ric-button--sm {
  height: 22px;
  font-size: 12px;
  padding: 0 8px;
}
.ric-button--lg {
  height: 36px;
  font-size: 16px;
  padding: 0 14px;
}`;

const INPUT_CSS = (): string => `
.ric-input {
  display: block;
  width: 100%;
  height: ${ch};
  padding: 0 ${px};
  border: ${b1};
  border-radius: ${r};
  background: ${ct};
  color: ${fg};
  font-size: 1em;
  outline: none;
  appearance: none;
  transition: background 0.1s, border-color 0.15s, box-shadow 0.15s, translate 0.07s, filter 0.1s;
}
.ric-input:hover:not(:disabled) {
  background: ${bd};
  border-color: ${fm};
}
.ric-input:focus {
  background: ${ct};
  border-color: ${ac};
  box-shadow: 0 0 0 3px color-mix(in srgb, ${ac} 20%, transparent);
  translate: 0;
  filter: none;
}
.ric-input:active:not(:disabled) {
  filter: brightness(0.88);
}
.ric-input::placeholder {
  color: ${fm};
}`;

// z-index (App-E #1、2.0.0-alpha.9): CSS クラス化 (Phase 1) の際に、v1 (ric_ui/popup/
// create_ui_dialog.js) が inline style で持っていた zIndex: 500/501 が引き継がれず
// 落ちていた。結果、他の CSS クラス (.ric-splitter__divider の z-index:1 等) がモーダル
// ダイアログを貫通して描画される実機バグになった (App-E 報告 #1、実機で全ダイアログに影響)。
// v1 パリティで復活: overlay=500 / 本体=501。toast=600 > dialog=501 > menu/popover/
// tooltip=401 の序列は v1 のまま維持する (下の POPUP_CSS も参照)。
// 「portal 要素自体に stacking context を持たせる (position:relative + z-index を portal
// div に付ける)」案は不採用 — portalTo で app 専用 portal ではなく consumer 側の
// 任意の外部要素を portal 先に指定するケース (設計書 §3.5) では、その外部要素は
// ricdom-ui.css の管理外なので stacking context を保証できない。個々の部品の
// overlay/本体クラスに z-index を持たせる方式なら portal 先がどこであっても効く。
const DIALOG_CSS = (): string => `
.ric-dialog__overlay {
  position: fixed; inset: 0; z-index: 500;
  background: color-mix(in srgb, ${tb} 10%, transparent);
  display: none; opacity: 0;
  transition: opacity ${da}, display ${da} allow-discrete;
}
.ric-dialog__overlay--open { display: block; opacity: 1; }
.ric-dialog {
  box-sizing: border-box;
  position: fixed;
  z-index: 501;
  top: 50%; left: 50%;
  transform: translate(-50%,-50%);
  background: var(--ric-popup-bg, var(--ric-color-bg));
  border: ${b1};
  border-radius: ${r};
  box-shadow: ${sh};
  width: min(360px, 90vw);
  overflow: hidden;
  backdrop-filter: ${sbf};
  -webkit-backdrop-filter: ${sbf};
  display: none; opacity: 0;
  transform: translate(-50%,-50%) scale(.8);
  transition: opacity ${da}, transform ${da}, display ${da} allow-discrete;
}
.ric-dialog--open { display: block; opacity: 1; transform: translate(-50%,-50%); }
@starting-style {
  .ric-dialog__overlay--open { opacity: 0; }
  .ric-dialog--open { opacity: 0; transform: translate(-50%,-50%) scale(.8); }
}
.ric-dialog__header {
  display: flex; align-items: center; justify-content: space-between;
  padding: ${py} ${px};
  border-bottom: ${b1};
}
.ric-dialog__title { font-weight: 700; font-size: 1em; color: ${fg}; }
.ric-dialog__close {
  padding: 0;
  display: flex; align-items: center; justify-content: center;
  width: 24px; height: 24px;
  border: none; background: transparent; cursor: pointer;
  color: ${fm}; font-size: 14px;
  border-radius: ${r};
  transition: background 0.1s, color 0.1s;
}
.ric-dialog__close:hover { background: ${bd}; color: ${fg}; }
.ric-dialog__body { padding: ${px}; font-size: 1em; color: ${fg}; }
.ric-dialog__footer {
  display: flex; justify-content: flex-end; gap: ${g};
  padding: ${g} ${px} ${py};
  border-top: ${b1};
}`;

// z-index (App-E #1、2.0.0-alpha.9): dialog (上の DIALOG_CSS) と同じ理由で落ちていた分の
// menu/popover 側。v1 (ric_ui/popup/_popup_utils.js の _pos_style) は overlay/本体とも
// 401 固定 (「オーバーレイも本体も z:401 だが、DOM 順で本体が後方に置かれるため自然に
// 前面になる」という v1 のコメントをそのまま踏襲)。popover の本体 (.ric-dropdown__body、
// DROPDOWN_CSS 側) も createMenu/createPopover が同じ overlay クラスを共有するため、
// そちらも 401 に揃える。
// 下のテンプレートの「.ric-popup__overlay { position: fixed; inset: 0; z-index: 401; pointer-events: none; }」についてのメモ (配布する CSS に入れないよう、外に置く):
//   light dismiss (#A、2.0.0-alpha.12、パイロット第 10 号・App-F からの報告): alpha.11 以前は
//   pointer-events:auto (既定値) + onclick で閉じており、viewport 全面を覆うこの要素が
//   外側クリックを吸ってしまっていた (「1 回目のクリックは閉じるだけ」)。HTML の
//   popover="auto" と同じ「外側の pointerdown で閉じつつ、そのクリックは下の要素に
//   届く」挙動にするため pointer-events:none にする — role (popup-overlay) と見た目用の
//   要素として残すのみで、閉じる判定は internal/floatingMenu.ts の document pointerdown
//   監視 (handleOutsidePointerDown) が担う。
const POPUP_CSS = (): string => `
.ric-popup__overlay { position: fixed; inset: 0; z-index: 401; pointer-events: none; display: none; }
.ric-popup__overlay--open { display: block; }

.ric-popup__body {
  box-sizing: border-box;
  position: fixed;
  z-index: 401;
  min-width: 160px;
  background: ${ct};
  border: ${b1};
  border-radius: ${r};
  box-shadow: ${sh};
  overflow: hidden;
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  backdrop-filter: ${bl};
  -webkit-backdrop-filter: ${bl};
}
.ric-popup__body, .ric-dropdown__body {
  display: none; opacity: 0; transform: scaleY(.6);
  transition: opacity ${da}, transform ${da}, display ${da} allow-discrete;
}
.ric-popup__body--open { display: flex; opacity: 1; transform: none; }
.ric-dropdown__body.ric-popup__body--open { display: block; }
@starting-style {
  .ric-popup__body--open { opacity: 0; transform: scaleY(.6); }
}
.ric-popup__body--below { transform-origin: top; }
.ric-popup__body--above { transform-origin: bottom; }

.ric-popup__item {
  box-sizing: border-box;
  display: flex !important;
  align-items: center;
  gap: ${g};
  width: 100%;
  justify-content: flex-start;
  text-align: left;
  border-radius: calc(${r} - 2px);
  border: 1px solid transparent;
}
.ric-popup__item:hover,
.ric-popup__item:focus-visible { border-color: ${bd}; background: ${bd}; outline: none; }
.ric-popup__sep { height: 1px; background: ${bd}; margin: 4px 0; }`;

const TOAST_CSS = (): string => `
.ric-toast__container {
  position: fixed;
  bottom: 20px; right: 20px;
  z-index: 600;
  display: flex; flex-direction: column;
  gap: 8px; align-items: flex-end;
  pointer-events: none;
}
.ric-toast__item {
  box-sizing: border-box;
  display: flex; align-items: center; gap: ${g};
  min-width: 220px; max-width: 360px;
  padding: ${py} ${px};
  background: var(--ric-popup-bg, var(--ric-color-bg));
  border: ${b1};
  border-radius: ${r};
  box-shadow: ${sh};
  backdrop-filter: ${sbf};
  -webkit-backdrop-filter: ${sbf};
  pointer-events: auto;
  transition: opacity ${da}, transform ${da};
}
@starting-style {
  .ric-toast__item { opacity: 0; transform: translateX(calc(100% + 20px)); }
}
.ric-toast__item--success { border-left: 3px solid #22c55e; }
.ric-toast__item--error   { border-left: 3px solid #ef4444; }
.ric-toast__item--warning { border-left: 3px solid #f59e0b; }
.ric-toast__item--info    { border-left: 3px solid ${ac}; }
.ric-toast__item--out { opacity: 0; transform: translateX(calc(100% + 20px)); }
.ric-toast__msg { flex: 1; font-size: 1em; color: ${fg}; line-height: 1.4; }
.ric-toast__close {
  padding: 0;
  flex-shrink: 0; width: 20px; height: 20px;
  border: none; background: transparent; cursor: pointer;
  color: ${fm}; font-size: 11px;
  border-radius: ${r};
  display: flex; align-items: center; justify-content: center;
  transition: background 0.1s, color 0.1s;
}
.ric-toast__close:hover { background: ${bd}; color: ${fg}; }`;

// `.ric-tooltip { display: inline-flex }` は v1 にあって v2 への移植で落ちていた (2.0.0-alpha.32 で
// 復活)。包む側の <span> が inline のままだと、その矩形は「行の箱」になり、中のボタンより
// 上端が低い。ツールチップは包む側の矩形を基準に置くので、ボタンに重なっていた (8px 空ける
// はずが 2px 重なる)。inline-flex なら包む側の箱が中身の箱と一致する。
// `.ric-tooltip__popup` は `width: max-content` + `max-width` で、短い文は 1 行、長い文は最大幅で
// 折り返す (alpha.31 までは nowrap で、最大幅を超えた文字が枠の外にはみ出していた。v1 も同じ)。
const TOOLTIP_CSS = (): string => `
.ric-tooltip { display: inline-flex; }

.ric-tooltip__popup {
  box-sizing: border-box;
  position: fixed;
  background: ${tb};
  color: ${tf};
  font-size: 0.85em;
  padding: 4px 10px;
  border-radius: ${r};
  pointer-events: none;
  width: max-content;
  max-width: 200px;
  overflow-wrap: anywhere;
  z-index: 401;
  backdrop-filter: ${sbf};
  -webkit-backdrop-filter: ${sbf};
  display: none; opacity: 0; scale: .85;
  transition: opacity ${da}, scale ${da}, display ${da} allow-discrete;
}
.ric-tooltip__popup--open { display: block; opacity: 1; scale: 1; }
@starting-style {
  .ric-tooltip__popup--open { opacity: 0; scale: .85; }
}
.ric-tooltip__popup--top    { transform: translateX(-50%); transform-origin: center bottom; }
.ric-tooltip__popup--bottom { transform: translateX(-50%); transform-origin: center top; }
.ric-tooltip__popup--right  { transform: translateY(-50%); transform-origin: left center; }
.ric-tooltip__popup--left   { transform: translateY(-50%); transform-origin: right center; }`;

// portal センチネル (`<div data-ricdom-role="portal">`) は createApp が target 直下に
// 常に自動生成する (src/app.ts、コアの設計 §3.5、UI 層からは変更しない)。menu/popover/
// tooltip/toast/dialog のような portal 系部品を一切使わない consumer では、この div は
// 常に空 (幅 0・高さ 0) のまま残る。target 自体が無関係の理由で `display:flex; gap:...`
// を持っていると、この空 div も flex item として数えられ、gap 1 個分の余白がレイアウトに
// 混入する実機バグ (パイロット第 3 号 = App-H からの報告 #1、2.0.0-alpha.6)。
// `:empty` (子ノードが 1 つも無い) で display:none にすることで、portal が実際に何かを
// 描画するまでは flex/grid の計算から完全に除外される。中に子要素が入る (dialog/menu/
// toast が開く) と `:empty` が外れて通常どおり表示される。
// `display: contents` は採用しない — App-H (Electron) の SPEC §7 脚注どおり
// portal の box 自体に `-webkit-app-region: no-drag` を当てる consumer がおり、
// contents 化すると要素の box が消えて region 指定ごと無効になる。また contents は
// 一部ブラウザで子孫の a11y ツリー計算に既知の癖がある (フォーカス順序等) — 空の間しか
// 効かない :empty の方がシンプルで副作用が無い。
//
// top layer (2.0.0-alpha.26、internal/topLayer.ts): 浮遊部品を使うアプリでは、自前 portal に
// `popover="manual"` が付き top layer に上がる。popover の UA スタイル (fixed + inset:0 +
// width/height:fit-content + margin:auto で中央寄せ、枠線、padding、overflow:auto、
// color:CanvasText、background:Canvas) をここで打ち消し、portal を「左上に置いた幅 0・
// 高さ 0 の fixed 箱」にする。中身はどれも自分で `position: fixed` を持つので箱の大きさに
// 依存しない (overflow:visible なので切れない)。箱が 0×0 なので画面のクリックを奪わず、
// pointer-events の細工も要らない。color:inherit が無いと、portal 内の文字色がアプリの
// テーマではなく UA の CanvasText になる (CSS 変数は継承されるが color 自体は UA が上書き
// する)。`:where()` で詳細度 0 にしてあるので consumer の規則が常に勝つ (UA 規則には
// オリジンの差で必ず勝つ)。上の `:empty { display: none }` は popover が開いたままでも効く
// (空の間は描画しない)。
//
// Electron のドラッグ領域 (2.0.0-alpha.28、App-B の実機報告): 枠なしウィンドウのタイトルバー
// (`-webkit-app-region: drag`) に重なった浮遊面は、OS がクリックをドラッグとして吸うため押せない。
// `-webkit-app-region` は継承されず (Electron 32 で computed 値を確認)、portal は 0×0 の箱なので、
// 旧 SPEC §7 が勧めていた「portal 自身に no-drag」は 1px も効かなかった。浮遊面はどこに出ても押せる
// のがあるべき姿なので、ricdom-ui.css が portal の子孫すべてに no-drag を付ける。Electron 以外の
// ブラウザでは効果を持たない (Chromium は PWA の window-controls-overlay でのみ解釈)。`:where()` で
// 詳細度 0 なので、アプリ側で上書きできる。
const PORTAL_CSS = (): string => `
[data-ricdom-role="portal"]:empty {
  display: none;
}
:where([data-ricdom-role="portal"][popover]) {
  position: fixed;
  inset: 0 auto auto 0;
  width: 0;
  height: 0;
  margin: 0;
  padding: 0;
  border: 0;
  overflow: visible;
  background: transparent;
  color: inherit;
}
:where([data-ricdom-role="portal"]) * {
  -webkit-app-region: no-drag;
}`;

// ── 状態を持たない部品とレイアウト (設計書 §4/§13) ─────────────

// applyTheme した要素そのものに背景色・文字色を塗る (#11、v1 の create_ui_page が
// `.ric-page` に bg/fg を塗っていたパリティ)。v2 には page 部品が無く、applyTheme は
// 単に el.style へ CSS 変数を当てるだけ (theme.ts) だったため、要素自体は透明・無色の
// ままだった — CSS 変数は子孫には継承で届くが、要素自身の background/color を決めるのは
// このルール。子孫セレクタを付けない (`[data-ricdom-theme] *` にしない) のは、ネストした
// 島 (子孫で再度 applyTheme された要素) が自分の bg で上書きするのは意図どおりだが、
// それ以外の子孫まで一律に塗ると consumer 自身の要素の背景を勝手に上書きしてしまうため
// (v1 も `.ric-page` 自身だけを塗っていた)。
// `[data-ricdom-theme]` は属性の「有無」で一致する — 値 (applyTheme が書くテーマ名) が
// 何であってもマッチする。
//
// **詳細度 (パイロット第 5〜7 号、App-I からの報告 #1、2.0.0-alpha.8 で修正)**:
// alpha.3 時点では「属性セレクタ 1 つなので詳細度は低く、consumer は自分の CSS で
// 上書きできる」と書いていたが事実誤認だった。属性セレクタの詳細度は (0,1,0) で、
// consumer が「これは既定塗りだから」と要素セレクタ (`body { background: ... }`、
// (0,0,1)) で上書きしようとしても、(0,1,0) > (0,0,1) のため実際には勝てず、consumer の
// 意図に反してテーマの色が残ってしまう実機バグだった。ここは「既定」= consumer の
// どんな規則にも問答無用で負けるべき塗りなので、セレクタを `:where(...)` で包み詳細度を
// 0 にする (`:where()` の中身は詳細度計算に使われない)。これで consumer 側は要素セレクタ
// 1 つで確実に上書きできる (SPEC §8 に FACT として明記)。
//
// font-size (パイロット第 3 号からの報告 #2、2.0.0-alpha.6): applyTheme は
// `--ric-font-size` 変数をセットするだけで、要素自身の font-size は塗っていなかった
// (この変数を実際に消費するのは .ric-panel/.ric-md-pre 程度で、それ以外の直下テキストは
// ブラウザ既定の 16px のまま)。v1 の `.ric-page` は font-size も塗っていた
// (md=14px) ため、bg/fg パリティ (#11) と同じ理由でここに揃える。
// **既存 consumer への影響**: この要素直下のテキストの見た目が変わりうる (既定 16px →
// テーマの fontSize、既定 md=14px)。上書きしたい場合は `[data-ricdom-theme] { font-size:
// ... }` のような要素/属性セレクタを自分の CSS に書けば必ず勝てる (SPEC §8 に FACT 追記)。
const THEME_PAINT_CSS = (): string => `
:where([data-ricdom-theme]) {
  background: ${bg};
  color: ${fg};
  font-size: ${fs};
}`;

// ページ全体のスクロールバー既定スタイル (v1 の `.ric-page, .ric-page *` 相当)。
// v2 に page 部品が無いため、applyTheme(el) が付与する `data-ricdom-theme` 属性を
// スコープ用マーカーとして使う (設計書 §13 で確定した方式)。属性を持つ要素自身と、
// その子孫すべてに適用する (子孫の中でネストして再度 applyTheme された要素があっても、
// セレクタが重複適用されるだけで害はない)。
// THEME_PAINT_CSS と同じ理由 (#1、2.0.0-alpha.8) でこれも「既定」なので `:where(...)`
// で詳細度 0 にする。
//
// **標準プロパティのみ (2.0.0-alpha.21、オーナー決定、App-B 報告)**: 2.0.0-alpha.20 まで
// `::-webkit-scrollbar`/`-track`/`-corner`/`-thumb`/`-thumb:hover` の疑似要素ルールを
// 併記していたが、Chromium 121+ では `scrollbar-width`/`scrollbar-color` のどちらかが
// `auto` 以外の値を持つ要素に対して `::-webkit-scrollbar*` 系ルールを一切無視する
// (標準プロパティが指定されている時点で webkit 系は完全に無効化される、実装上の仕様)。
// このファイルは同じ要素に両方を指定していたため、`::-webkit-scrollbar*` ブロックは
// v0.4.2 (v1) 以来ずっと dead code だった — App-B が実機のデバイスピクセル計測で発見
// (つまみ幅が指定した 8px ではなく 13 device px・角丸なしで、標準の thin バーそのものの
// 数値だった)。今回、死んでいたブロックを削除して標準プロパティだけを残す。
// **見た目の変化はない** (Chromium 121+/Firefox は元々標準側しか見ていなかった、上記の
// とおり) — Chromium 121 未満・Electron 28 未満・Safari 18.2 未満だけがネイティブの
// (テーマ非追従の) スクロールバーにフォールバックする、という違いが新たに生じる
// (それらの環境では `::-webkit-scrollbar*` が唯一効く経路だったため)。
// `--ric-scrollbar-thumb-hover` トークンはこの CSS では使われなくなったが、テーマ側
// (theme.ts の computeThemeVars) からは削除しない (標準の
// `scrollbar-color` には hover 用の第 3 の色を指定する仕組みが無いため、ricdom-ui.css
// 側で使う先が無くなっただけ。当初は exportTheme/exportSettings の往復対象としても残した)。consumer が独自に `::-webkit-scrollbar-thumb:hover` を
// 書きたい場合は、同じ要素で `scrollbar-width: auto; scrollbar-color: auto;` を明示して
// 標準側を解除しない限り上記の Chromium 121+ の無視ルールにより効かない、という制約は
// ricdom 固有の仕様ではなくプラットフォームの仕様 (docs/SPEC.md §8 に FACT として明記)。
const SCROLLBAR_CSS = (): string => `
:where([data-ricdom-theme]), :where([data-ricdom-theme]) * {
  scrollbar-width: thin;
  scrollbar-color: ${sbt} transparent;
}`;

// `.ric-textarea--auto` (autoResize を指定した textarea、2.0.0-alpha.36、設計書 §55):
//   - `field-sizing: content` で「中身の大きさ = 欄の大きさ」にする。値がどこから変わっても
//     (入力・状態からの代入・初期値) ブラウザが高さを決め直す。対応は Chromium 123 以降。
//     対応していないブラウザはこの宣言を無視し、textarea.ts の input イベントでの計算が働く
//   - 下限と上限は行数で指定する。`1lh` はその要素の行の高さ。`+ 2 * 余白 + 2px` は、外形
//     (border-box) の高さにそろえるための上下の余白と枠 (枠は .ric-textarea の 1px × 2)
//   - 余白の変数には 0px の代替値を付ける: テーマを当てていない (--ric-pad-y が無い) と calc 全体が
//     無効になり、max-height が効かず上限なしに伸びてしまうため (テストで実際に起きた)
//   - 上限の行数は inline の `--ric-textarea-max-rows`。渡されなければ `var()` が無効になり、
//     max-height は初期値 (none = 上限なし) になる
//   - 手動リサイズのつまみは出さない: 高さは中身で決まるので、つまみで変えても次の入力で戻る
// `.ric-textarea` の `margin: 0` (2.0.0-alpha.54): Firefox 141 は textarea に上下 1px の margin を付ける
// (Chromium と WebKit は 0)。md-editor は色付きの文字 (ミラー) を textarea に重ねて top: 0 に置くので、Firefox では
// 文字がカーソルと選択より 1px 上に描かれていた。外の余白もブラウザ既定に任せない (alpha.32 の方針。
// tests/browser/uiBrowserDefaults.test.ts の margin の走査)。
const TEXTAREA_CSS = (): string => `
.ric-textarea {
  display: block;
  width: 100%;
  margin: 0;
  padding: ${py} ${px};
  border: ${b1};
  border-radius: ${r};
  background: ${ct};
  color: ${fg};
  font-size: 1em;
  line-height: 1.5;
  outline: none;
  resize: vertical;
  transition: background 0.1s, border-color 0.15s, box-shadow 0.15s;
}
.ric-textarea:hover:not(:disabled) {
  background: ${bd};
  border-color: ${fm};
}
.ric-textarea:focus {
  background: ${ct};
  border-color: ${ac};
  box-shadow: 0 0 0 3px color-mix(in srgb, ${ac} 20%, transparent);
}
.ric-textarea::placeholder {
  color: ${fm};
}
.ric-textarea--auto {
  field-sizing: content;
  min-height: calc(var(--ric-textarea-min-rows, 1) * 1lh + 2 * var(--ric-pad-y, 0px) + 2px);
  max-height: calc(var(--ric-textarea-max-rows) * 1lh + 2 * var(--ric-pad-y, 0px) + 2px);
  overflow-y: auto;
  resize: none;
}`;

const CHECKBOX_CSS = (): string => `
.ric-checkbox {
  display: inline-flex;
  align-items: center;
  gap: ${g};
  padding: ${py} ${px};
  border: 1px solid transparent;
  border-radius: ${r};
  cursor: pointer;
  user-select: none;
  font-size: 1em;
  color: ${fg};
  transition: background 0.1s, border-color 0.1s, translate 0.07s;
}
.ric-checkbox:hover {
  background: ${bd};
  border-color: ${fm};
}
.ric-checkbox:active {
  translate: 0 1px;
  filter: brightness(0.88);
}
.ric-checkbox input[type="checkbox"] {
  width: 15px;
  height: 15px;
  margin: 0;
  flex-shrink: 0;
  cursor: pointer;
  accent-color: ${ac};
}
.ric-checkbox--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ric-checkbox--disabled:hover {
  background: transparent;
  border-color: transparent;
}
.ric-checkbox--disabled:active {
  translate: 0;
  filter: none;
}
.ric-checkbox--disabled input[type="checkbox"] {
  cursor: not-allowed;
}`;

// `.ric-select > button` の `!important` について (2.0.0-alpha.35):
// 中の <button> は <selectedcontent> を置くために HTML が要求する入れ物で、見た目を持たない
// (display: contents)。ただし継承されるプロパティ (font-size / font-family / color …) は
// ボタンを経由して枠の中の文字に届くので、ページの `button { font-size: 1.2rem; }` や
// `.toolbar button { … }` が当たると、枠の中の文字だけがその見た目になる。
// ブラウザの既定スタイルも同じ `all: unset; display: contents` を持つが、ページの規則のほうが
// 強いので負ける。ここは装飾する場所ではない (枠の中の文字は `.ric-select` に従い、個別に
// 変えるなら `.ric-select selectedcontent` を指す) ので、詳細度の競争にせず !important で固定する。
const SELECT_CSS = (): string => `
.ric-select,
.ric-select::picker(select) {
  appearance: base-select;
}
.ric-select {
  display: flex;
  align-items: center;
  width: 100%;
  height: ${ch};
  padding: 0 ${px};
  border: ${b1};
  border-radius: ${r};
  background: ${ct};
  color: ${fg};
  font-size: 1em;
  cursor: pointer;
  outline: none;
  transition: background 0.1s, border-color 0.15s, box-shadow 0.15s, filter 0.1s;
}
.ric-select:hover:not(:disabled) {
  background: ${bd};
  border-color: ${fm};
}
.ric-select:focus {
  background: ${ct};
  border-color: ${ac};
  box-shadow: 0 0 0 3px color-mix(in srgb, ${ac} 20%, transparent);
}
.ric-select:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ric-select > button {
  all: unset !important;
  display: contents !important;
}
.ric-select selectedcontent {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ric-select::picker-icon {
  flex: none;
  content: '❯';
  color: ${fm};
  font-size: 0.6em;
  rotate: 90deg;
  overflow: visible;
  margin-right: 2px;
  transition: rotate calc(${dur} * 2) ${eas};
}
.ric-select:open::picker-icon {
  rotate: 270deg;
}
.ric-select::picker(select) {
  background: ${ct};
  border: ${b1};
  border-radius: ${r};
  box-shadow: ${sh};
  padding: ${g};
  opacity: 0;
  transition: opacity calc(${dur} * 2) ${eas}, overlay calc(${dur} * 2) allow-discrete, display calc(${dur} * 2) allow-discrete;
}
.ric-select:open::picker(select) {
  opacity: 1;
  @starting-style {
    opacity: 0;
  }
}
.ric-select option {
  padding: ${py} ${px};
  border-radius: calc(${r} - 2px);
  color: ${fg};
  transition: background 0.1s;
}
.ric-select option:hover {
  background: ${bd};
}
.ric-select option:checked {
  background: ${ac};
  color: ${af};
}`;

const RADIOGROUP_CSS = (): string => `
.ric-radiogroup {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  gap: ${g};
}
.ric-radio {
  display: inline-flex;
  align-items: center;
  gap: ${g};
  padding: ${py} ${px};
  border: 1px solid transparent;
  border-radius: ${r};
  cursor: pointer;
  user-select: none;
  font-size: 1em;
  color: ${fg};
  transition: background 0.1s, border-color 0.1s, filter 0.1s;
}
.ric-radio:hover {
  background: ${bd};
  border-color: ${fm};
}
.ric-radio:active {
  filter: brightness(0.88);
}
.ric-radio input[type="radio"] {
  width: 15px;
  height: 15px;
  margin: 0;
  flex-shrink: 0;
  cursor: pointer;
  accent-color: ${ac};
}
.ric-radio__label {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
}
.ric-radio--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ric-radio--disabled:hover {
  background: transparent;
  border-color: transparent;
}
.ric-radio--disabled:active {
  filter: none;
}
.ric-radio--disabled input[type="radio"] {
  cursor: not-allowed;
}`;

const RANGE_CSS = (): string => `
.ric-range {
  display: flex;
  align-items: center;
  gap: ${g};
  width: 100%;
  min-width: 0;
}
.ric-range input[type="range"] {
  margin: 0;
  flex: 1;
  min-width: 0;
  cursor: pointer;
  accent-color: ${ac};
  height: ${ch};
}
.ric-range__value {
  font-size: 0.85em;
  color: ${fm};
  min-width: 32px;
  text-align: right;
  font-family: monospace;
  flex-shrink: 0;
}`;

const COLOR_CSS = (): string => `
.ric-color {
  display: flex;
  align-items: center;
  gap: ${g};
  width: 100%;
  min-width: 0;
}
.ric-color--rgba {
  flex-direction: column;
  align-items: stretch;
}
.ric-color__picker {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 2px;
  border: ${b1};
  border-radius: ${r};
  cursor: pointer;
  background: none;
  box-sizing: border-box;
}
.ric-color--rgba .ric-color__picker {
  width: 100%;
  flex: 0 0 auto;
}
.ric-color__alpha-row {
  display: flex;
  align-items: center;
  gap: ${g};
  min-width: 0;
}
.ric-color__alpha {
  margin: 0;
  flex: 1;
  min-width: 0;
  height: 20px;
  cursor: pointer;
  accent-color: ${ac};
}
.ric-color__value {
  font-size: 0.85em;
  color: ${fm};
  font-family: monospace;
  min-width: 54px;
  text-align: right;
  flex-shrink: 0;
}`;

const SEPARATOR_CSS = (): string => `
.ric-separator {
  border: none;
  border-top: ${b1};
  margin: ${g} 0;
}`;

// uiProgress (2.0.0-alpha.33)。棒は div + role="progressbar" で、見た目は全部ここで決める
// (progress.ts の冒頭コメント参照)。色は既存のトークンを既定にして、専用の変数で上書きできる:
//   --ric-progress-bar   塗りの色 (既定 --ric-color-accent)
//   --ric-progress-track 棒の地の色 (既定 --ric-color-border)
// 専用の変数はパレットには入れない (全パレットが同じキー集合を持つ契約を増やさないため。
// 未定義なら var() の第 2 引数が効く)。
// 見出しの行と下の行は「伸びる箱 (文) + 縮まない箱 (% / ボタン)」の flex。文の箱は min-width: 0 で
// 折り返すので、狭い場所でも % とボタンが枠の外に押し出されない。
// 不定のときは塗りが左から右へ流れ続ける。prefers-reduced-motion では流さず、棒全体を薄く塗る
// (止まっていても「値が無い」ことが分かるように)。
const PROGRESS_CSS = (): string => `
.ric-progress {
  display: flex;
  flex-direction: column;
  gap: ${g};
  min-width: 0;
}
.ric-progress__head,
.ric-progress__foot {
  display: flex;
  align-items: center;
  gap: ${gm};
  min-width: 0;
}
.ric-progress__label,
.ric-progress__detail {
  flex: 1 1 0;
  min-width: 0;
  overflow-wrap: anywhere;
}
.ric-progress__detail {
  color: ${fm};
  font-size: 0.85em;
}
.ric-progress__percent {
  flex: none;
  color: ${fm};
  font-size: 0.85em;
  font-variant-numeric: tabular-nums;
}
.ric-progress__action {
  flex: none;
}
.ric-progress__track {
  height: 8px;
  border-radius: 4px;
  background: var(--ric-progress-track, ${bd});
  overflow: hidden;
}
.ric-progress__fill {
  height: 100%;
  border-radius: inherit;
  background: var(--ric-progress-bar, ${ac});
  transition: width ${da};
}
@keyframes ric-progress-slide { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
.ric-progress__track--indeterminate > .ric-progress__fill {
  width: 40%;
  animation: ric-progress-slide 1.4s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .ric-progress__fill { transition: none; }
  .ric-progress__track--indeterminate > .ric-progress__fill { width: 100%; opacity: 0.5; animation: none; }
}`;

const TEXT_CSS = (): string => `
.ric-text {
  font-size: 1em;
  line-height: 1.5;
}
.ric-text--muted {
  color: ${fm};
  font-size: 0.85em;
}
.ric-text--title {
  font-size: 1.25em;
  font-weight: 700;
  line-height: 1.3;
  margin: 0;
}
.ric-text--label {
  font-size: 0.85em;
  font-weight: 600;
  color: ${fm};
}`;

// アイコン: サイズ・色は uiIcon が inline (style width/height + currentColor) で持つので、
// ここでは整列と回転だけを担う。
//   vertical-align: -0.125em … テキスト隣接時のベースライン微調整
//   flex-shrink: 0           … ボタン/flex 内でアイコンが潰れないように
//   @keyframes ric-spin      … spin:true (spinner) 用
const ICON_CSS = (): string => `
.ric-icon {
  display: inline-block;
  vertical-align: -0.125em;
  flex-shrink: 0;
}
@keyframes ric-spin { to { transform: rotate(360deg); } }
.ric-icon--spin {
  animation: ric-spin 1.4s linear infinite;
}`;

const COL_CSS = (): string => `
.ric-col {
  display: flex;
  flex-direction: column;
  gap: ${gm};
}`;

const ROW_CSS = (): string => `
.ric-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: ${gm};
}`;

const GRID_CSS = (): string => `
.ric-grid {
  display: grid;
  gap: ${gm};
}`;

// v1 は make_css_vars 由来のテーマ上書き props を持ったが、v2 の uiPanel はそれを持たない
// (設計書 §13)。disabled の見た目 (opacity) は JS 側で inline style を計算せず、
// `inert` 属性が付いた panel に対する CSS セレクタで表現する。
//
// **背景トークンの原則 (2.0.0-alpha.20、App-D #16、SPEC §8 に FACT として明記)**:
// フローティング/コンテナ面は「表面 (surface)」トークン (`--ric-color-control` /
// `--ric-popup-bg` / `--ric-panel-bg` 等) を読む、`--ric-color-bg` (ページ背景トークン) は
// 絶対に読まない。理由: TUTORIAL.md §6 の Electron 透明ウィンドウ recipe は
// `createTheme({ palette: 'glass', vars: { '--ric-color-bg': 'transparent' } })` で **ページ背景だけ** を
// 透明にする設計 (SPEC §8「--ric-color-bg: transparent works」FACT) — .ric-panel がこの
// 原則を破って `${bg}` (= `--ric-color-bg`) を直接読んでいたため、その recipe を適用した
// 瞬間にすべての panel の表面まで消えてしまっていた (glass-dark では ほぼ白に近い
// `--ric-color-fg` の文字が背景ごと透けて読めなくなる実害)。`--ric-panel-bg` は 5 テーマで
// `--ric-color-bg` と全く同じ値 (見た目は不変)、glass/glass-dark だけ独立した半透明値を持つ
// (theme.ts の COLOR_VARS_GLASS/COLOR_VARS_GLASS_DARK 参照)。フォールバックの
// `var(--ric-panel-bg, ${bg})` は、applyTheme / createTheme を通さずに consumer が自分の CSS で
// 変数を定義し、`--ric-panel-bg` を持たない場合の保険。
const PANEL_CSS = (): string => `
.ric-panel {
  display: flex;
  flex-direction: column;
  gap: ${gm};
  color: ${fg};
  font-size: var(--ric-font-size, inherit);
  background: var(--ric-panel-bg, ${bg});
  border: ${b1};
  border-radius: ${r};
  padding: ${gm};
  backdrop-filter: ${bl};
  -webkit-backdrop-filter: ${bl};
  box-shadow: ${ps};
}
.ric-panel--row {
  flex-direction: row;
  align-items: center;
}
.ric-panel[inert] {
  opacity: 0.45;
}`;

const MD_PRE_CSS = (): string => `
.ric-md-pre {
  line-height: 1.7;
  color: ${fg};
  font-size: ${fs};
}
.ric-md-pre__h1 {
  font-size: 1.6em; font-weight: 700;
  margin: 0.8em 0 0.4em; padding-bottom: 0.2em;
  border-bottom: ${b1};
}
.ric-md-pre__h2 {
  font-size: 1.3em; font-weight: 700;
  margin: 0.7em 0 0.3em; padding-bottom: 0.15em;
  border-bottom: ${b1};
}
.ric-md-pre__h3 {
  font-size: 1.1em; font-weight: 700;
  margin: 0.6em 0 0.2em;
}
.ric-md-pre__p {
  margin: 0.5em 0;
}
.ric-md-pre__list {
  margin: 0.5em 0; padding-left: 1.5em;
}
.ric-md-pre__list li {
  margin: 0.2em 0;
}
.ric-md-pre__ol {
  margin: 0.5em 0; padding-left: 1.5em;
}
.ric-md-pre__ol li {
  margin: 0.2em 0;
}
.ric-md-pre__img {
  max-width: 100%;
  height: auto;
  border-radius: ${r};
}
.ric-md-pre__quote {
  margin: 0.5em 0; padding: 0.3em 0.8em;
  border-left: 3px solid ${ac};
  color: ${fm};
}
.ric-md-pre__fence {
  margin: 0.5em 0; padding: ${gm};
  background: ${cb}; color: ${cf};
  border: 1px solid color-mix(in srgb, ${fg} 6%, transparent);
  border-radius: ${r};
  overflow-x: auto;
  font-family: Consolas, "Cascadia Code", "Source Code Pro", Monaco, monospace;
  font-size: 0.85em; line-height: 1.6;
  white-space: pre;
}
.ric-md-pre__fence > code {
  display: block;
  font-family: inherit;
}
.ric-md-pre__fence > code.hljs {
  background: transparent; padding: 0; overflow: visible;
}
.ric-md-pre__code {
  padding: 0.15em 0.4em;
  background: color-mix(in srgb, ${fg} 8%, transparent);
  border-radius: 3px;
  font-family: Consolas, "Cascadia Code", "Source Code Pro", Monaco, monospace;
  font-size: 0.9em;
}
.ric-md-pre__link {
  color: ${ac}; text-decoration: none;
}
.ric-md-pre__link:hover {
  text-decoration: underline;
}
.ric-md-pre__hr {
  border: none; border-top: ${b1};
  margin: 1em 0;
}
.ric-md-pre__table {
  margin: 0.5em 0; border-collapse: collapse; width: auto;
  font-size: 0.95em;
}
.ric-md-pre__th {
  padding: 0.35em 0.8em; font-weight: 700;
  border-bottom: 2px solid ${bd};
  text-align: left; white-space: nowrap;
}
.ric-md-pre__td {
  padding: 0.3em 0.8em;
  border-bottom: ${b1};
}`;

const CODE_PRE_CSS = (): string => `
.ric-code-pre {
  box-sizing: border-box;
  margin: 0;
  padding: ${gm};
  background: ${cb};
  color: ${cf};
  border: 1px solid color-mix(in srgb, ${fg} 6%, transparent);
  border-radius: var(--ric-radius, 8px);
  overflow-x: auto;
  font-family: Consolas, "Cascadia Code", "Source Code Pro", Monaco, monospace;
  font-size: 0.85em;
  line-height: 1.6;
  white-space: pre;
}
.ric-code-pre:hover {
  scrollbar-color: color-mix(in srgb, ${cf} 40%, transparent) transparent;
}
.ric-code-pre > code {
  display: block;
  font-family: inherit;
}
.ric-code-pre > code.hljs {
  background: transparent;
  padding: 0;
  overflow: visible;
}`;

// ── 状態を持つ部品 (composite) ─────────────────────────

// scroll-pane はスクロールバー配色のみ提供する。挙動は inline style (overflow-y:auto)
// + JS の scrollTop 制御で担う (createUiScrollPane 参照)。
// `::-webkit-scrollbar*` ルールは 2.0.0-alpha.21 で削除 — SCROLLBAR_CSS と同じ理由 (同じ要素に
// 標準の scrollbar-width / scrollbar-color を当てている時点で Chromium 121+ では webkit 疑似
// 要素が無視される dead code だった。ここも [data-ricdom-theme] 配下では既定規則と二重だった)。
const SCROLL_PANE_CSS = (): string => `
.ric-scroll-pane {
  min-height: 0;
  scrollbar-color: ${sbt} transparent;
  scrollbar-width: thin;
}`;

// collapse-box は accordion と同じ grid の行 (列) の 0fr → 1fr で、中身の大きさを測らずに伸び縮みする
// (2.0.0-alpha.53、設計書 §85)。閉じている間は visibility: hidden (動きのあいだは見える。visibility の
// transition は、途中を「見える」として扱う)。中の要素は __inner の overflow: hidden で切る。
const COLLAPSE_BOX_CSS = (): string => `
.ric-collapse-box {
  display: grid;
  grid-template-rows: 0fr;
  grid-template-columns: 1fr;
  visibility: hidden;
  transition: grid-template-rows ${da}, grid-template-columns ${da}, visibility ${da};
}
.ric-collapse-box--horizontal { grid-template-rows: 1fr; grid-template-columns: 0fr; }
.ric-collapse-box--both { grid-template-columns: 0fr; }
.ric-collapse-box--open { grid-template-rows: 1fr; grid-template-columns: 1fr; visibility: visible; }
@starting-style {
  .ric-collapse-box--open { grid-template-rows: 0fr; }
  .ric-collapse-box--open.ric-collapse-box--horizontal { grid-template-rows: 1fr; grid-template-columns: 0fr; }
  .ric-collapse-box--open.ric-collapse-box--both { grid-template-columns: 0fr; }
}
.ric-collapse-box__inner { min-height: 0; min-width: 0; overflow: hidden; }`;

// 下のテンプレートの「.ric-splitter--horizontal > .ric-splitter__divider { cursor: col-resize; }」についてのメモ (配布する CSS に入れないよう、外に置く):
//   variant クラスは直接の divider にのみ効かせる (子孫セレクタだと、外側 vertical
//   splitter の中の内側 horizontal splitter の divider にも漏れるため > で 1 階層に限定)
const SPLITTER_CSS = (): string => `
.ric-splitter { overflow: hidden; }
.ric-splitter__side {
  flex-shrink: 0;
  overflow: hidden;
  transition: flex-basis ${da}, visibility ${da};
}
.ric-splitter__side--collapsed { visibility: hidden; }
.ric-splitter__main { flex: 1; overflow: auto; min-width: 0; min-height: 0; }
.ric-splitter__divider {
  flex: 0 0 5px;
  background: ${bd};
  display: flex; align-items: center; justify-content: center;
  position: relative;
  transition: background 0.15s;
  user-select: none;
  touch-action: none;
  z-index: 1;
}
.ric-splitter__divider:focus-visible { outline: 2px solid ${ac}; outline-offset: -2px; }
.ric-splitter--horizontal > .ric-splitter__divider { cursor: col-resize; }
.ric-splitter--vertical   > .ric-splitter__divider { cursor: row-resize; }
.ric-splitter--collapsed  > .ric-splitter__divider { cursor: pointer; }
.ric-splitter__divider:hover,
.ric-splitter__divider--dragging { background: ${ac}; }
.ric-splitter__collapse-btn {
  position: absolute;
  left: 50%; top: 50%;
  transform: translate(-50%, -50%);
  width: 20px; height: 40px; padding: 0;
  background: ${bg};
  border: ${b1};
  border-radius: 10px;
  cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  font-size: 9px; color: ${fm};
  z-index: 2;
  opacity: 0;
  transition: opacity 0.15s, background 0.1s, color 0.1s, border-color 0.1s;
}
.ric-splitter--vertical > .ric-splitter__divider > .ric-splitter__collapse-btn {
  width: 40px; height: 20px; border-radius: 10px;
}
.ric-splitter:hover > .ric-splitter__divider > .ric-splitter__collapse-btn,
.ric-splitter__divider--dragging > .ric-splitter__collapse-btn { opacity: 1; }
.ric-splitter__collapse-btn:hover {
  background: ${ac};
  color: ${af};
  border-color: ${ac};
}
.ric-splitter__divider:hover > .ric-splitter__collapse-btn,
.ric-splitter__divider--dragging > .ric-splitter__collapse-btn {
  border-color: ${af};
}`;

// 下のテンプレートの「.ric-accordion__body」についてのメモ (配布する CSS に入れないよう、外に置く):
//   grid-template-rows のトリックで auto 高さに対してアニメーションする。
//   閉じ: 0fr → 開き: 1fr (子要素は min-height:0 + overflow:hidden が必須)
const ACCORDION_CSS = (): string => `
.ric-accordion {
  display: flex; flex-direction: column;
  border: ${b1};
  border-radius: ${r};
  overflow: hidden;
}
.ric-accordion__item + .ric-accordion__item {
  border-top: ${b1};
}
.ric-accordion__header {
  display: flex; align-items: center; justify-content: space-between;
  width: 100%; padding: ${py} ${px};
  background: ${bg};
  border: none; cursor: pointer;
  font-size: 1em; color: ${fg}; font-weight: 500;
  text-align: left; user-select: none;
  transition: background ${da};
}
.ric-accordion__header:hover, .ric-accordion__header--open { background: ${bd}; }
.ric-accordion__title { flex: 1; text-align: left; }
.ric-accordion__arrow { color: ${fm}; margin-left: ${g}; transition: transform ${da}; }
.ric-accordion__header--open .ric-accordion__arrow { transform: rotate(180deg); }
.ric-accordion__body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows ${da};
}
.ric-accordion__body--open {
  grid-template-rows: 1fr;
}
.ric-accordion__body-inner {
  min-height: 0;
  overflow: hidden;
}
.ric-accordion__body--open > .ric-accordion__body-inner {
  padding: ${gm} ${px};
  background: ${bg};
  border-top: ${b1};
}`;

const TABS_CSS = (): string => `
.ric-tabs { display: flex; flex-direction: column; gap: ${g}; width: 100%; }
.ric-tabs__bar {
  display: flex;
  flex-wrap: wrap;
  flex-shrink: 0;
  border-bottom: ${b1};
}
.ric-tabs__tab {
  padding: ${g} ${px};
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  cursor: pointer;
  font-size: 1em;
  color: ${fm};
  white-space: nowrap;
  transition: color 0.15s, border-bottom-color 0.15s, background 0.15s;
}
.ric-tabs__tab:hover { color: ${fg}; background: color-mix(in srgb, ${fg} 8%, transparent); }
.ric-tabs__tab:focus-visible { outline: 2px solid ${ac}; outline-offset: -2px; }
.ric-tabs__tab--active {
  color: ${ac};
  border-bottom-color: ${ac};
  background: color-mix(in srgb, ${fg} 10%, transparent);
  font-weight: 600;
}
.ric-tabs__panel { flex: 1; overflow: auto; min-height: 0; }
.ric-tabs__panel:focus-visible { outline: 2px solid ${ac}; outline-offset: -2px; }
.ric-tabs--pill .ric-tabs__bar {
  border-bottom: none;
  background: ${bg};
  border-radius: ${r};
  padding: 3px;
  gap: 2px;
  align-self: flex-start;
  max-width: 100%;
  box-sizing: border-box;
}
.ric-tabs--pill .ric-tabs__tab {
  border-bottom: none;
  border-radius: calc(${r} - 2px);
  margin-bottom: 0;
}
.ric-tabs--pill .ric-tabs__tab--active {
  background: ${ac};
  color: ${af};
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0,0,0,0.2);
}`;

// createPopover の本体。開くボタンはアプリが自分で書いて openAt で開くので (2.0.0-alpha.48)、開くボタンの規則は持たない。
// 本体の開閉アニメ (@keyframes ric-popup-in/out) とオーバーレイ (.ric-popup__overlay) は
// POPUP_CSS で既に定義済みのものをそのまま再利用する (buildStylesheet が両方を結合する
// ため、同じスタイルシート内で参照できる。重複定義しない)。
// 下のテンプレートの「box-sizing: border-box」についてのメモ (配布する CSS に入れないよう、外に置く):
//   createPopover 新設時 (Phase 3b) からの欠落。.ric-popup__body は position:fixed を
//   持つが、こちらは持たないまま inline の top/left/bottom (当時の dropdown.ts の computePos)
//   を当てていたため static のまま無視され、本体が portal 内の通常フローに並んでいた —
//   target が display:flex; flex-direction:column だとページ本体がその分押し込まれる
//   実機バグ (#9)。alpha.3 で .ric-popup__body と揃えて修正。
// 下のテンプレートの「z-index: 401」についてのメモ (配布する CSS に入れないよう、外に置く):
//   App-E #1、2.0.0-alpha.9: .ric-popup__body/overlay と同じ序列に揃える
const DROPDOWN_CSS = (): string => `
.ric-dropdown__body {
  box-sizing: border-box;
  position: fixed;
  z-index: 401;
  min-width: 160px;
  background: ${ct};
  border: ${b1};
  border-radius: ${r};
  box-shadow: ${sh};
  overflow: auto;
  padding: ${gm};
  backdrop-filter: ${sbf};
  -webkit-backdrop-filter: ${sbf};
}`;

// ── ric-tweak (パラメータ調整パネル) ──
// v1 (ric_ui/css_templates.js の ric-tweak/ric-tweak-row/ric-tweak-folder) の移植。
// folder は v1 のネイティブ <details> (::before の三角形 + rotate) を廃止し、
// createUiAccordion と同じ <button> + grid-template-rows トリックに置き換えた
// (tweakPanel.ts のヘッダコメント参照)。
// .ric-tweak 自身も SPEC §8 の「フローティング面」一覧に入っており (backdrop-filter:
// ${sbf} を持つ)、.ric-panel と同じ「コンテナ面」の役割なので同じ --ric-panel-bg を読む
// (2.0.0-alpha.20、PANEL_CSS 直前のコメント参照。専用トークンを新設せず既存の
// --ric-panel-bg を再利用する — tweak は見た目・役割とも panel と同種の「囲われた
// コンテンツ面」であり、別トークンにする理由が無い)。
// 下のテンプレートの「.ric-tweak-row--checkbox .ric-checkbox」についてのメモ (配布する CSS に入れないよう、外に置く):
//   checkbox 行は uiCheckbox 内蔵ラベルを使うため __label を持たない。
//   通常行とトーンを揃えるため、内部の .ric-checkbox にも同じ色・サイズを適用する。
// 下のテンプレートの「.ric-tweak-row--radiobutton」についてのメモ (配布する CSS に入れないよう、外に置く):
//   radiobutton 行は <fieldset> (a11y 上、複数選択肢のグループ化は <label> ではなく
//   fieldset/legend が正しい、tweakPanel.ts 参照)
// 下のテンプレートの「.ric-tweak-folder__label { flex: 0 1 auto; text-align: left; }」についてのメモ (配布する CSS に入れないよう、外に置く):
//   ラベルは自然幅 (収まらなければ従来どおり折り返しで縮む)、要約は flex-basis 0 で残り幅を
//   すべて引き受けて省略記号で切れる — 長い要約でもラベルと矢印は欠けない。要約が無いときは
//   header の space-between が矢印を右端に置く (ラベルの flex:1 を外した分の補い)。
// 下のテンプレートの「.ric-tweak-folder__body」についてのメモ (配布する CSS に入れないよう、外に置く):
//   grid-template-rows のトリックで auto 高さに対してアニメーションする (createUiAccordion と同じ)
const TWEAK_CSS = (): string => `
.ric-tweak {
  display: flex;
  flex-direction: column;
  color: ${fg};
  background: var(--ric-panel-bg, ${bg});
  border: ${b1};
  border-radius: ${r};
  padding: ${g} 0;
  user-select: none;
  overflow: hidden;
  box-sizing: border-box;
  backdrop-filter: ${sbf};
  -webkit-backdrop-filter: ${sbf};
}
.ric-tweak__title {
  font-size: 1em;
  font-weight: bold;
  color: ${fg};
  padding: ${g} ${gm};
  margin-bottom: ${g};
  border-bottom: ${b1};
}
.ric-tweak-row {
  display: flex;
  align-items: center;
  gap: ${g};
  padding: ${g} ${gm};
  min-width: 0;
  border: none;
  margin: 0;
}
.ric-tweak-row:hover {
  background: color-mix(in srgb, ${fg} 6%, transparent);
}
.ric-tweak-row__label {
  width: 80px;
  flex-shrink: 0;
  font-size: 0.85em;
  color: ${fm};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0;
}
.ric-tweak-row--checkbox .ric-checkbox {
  font-size: 0.85em;
  color: ${fm};
}
.ric-tweak-row--radiobutton {
  align-items: flex-start;
}
.ric-tweak-row > .ric-input,
.ric-tweak-row > .ric-range,
.ric-tweak-row > .ric-select,
.ric-tweak-row > .ric-color {
  flex: 1;
  min-width: 0;
}
.ric-tweak-row__json {
  flex: 1;
  margin: 0;
  padding: ${g} 5px;
  background: ${bg};
  border: ${b1};
  border-radius: ${r};
  font-size: 0.75em;
  font-family: monospace;
  color: ${fm};
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 80px;
  overflow-y: auto;
  box-sizing: border-box;
}
.ric-tweak-folder {
  border-top: ${b1};
}
.ric-tweak-folder__header {
  display: flex; align-items: center; justify-content: space-between;
  width: 100%; padding: ${g} ${gm};
  background: ${bg};
  border: none; cursor: pointer;
  font-size: 0.9em; font-weight: 600; color: ${fg};
  text-align: left; user-select: none;
  transition: background ${da};
}
.ric-tweak-folder__header:hover, .ric-tweak-folder__header--open { background: color-mix(in srgb, ${fg} 6%, transparent); }
.ric-tweak-folder__label { flex: 0 1 auto; text-align: left; }
.ric-tweak-folder__summary {
  flex: 1 1 0; min-width: 0; margin-left: ${g};
  color: ${fm}; font-weight: 400; font-size: 0.9em;
  text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.ric-tweak-folder__arrow { color: ${fm}; margin-left: ${g}; transition: transform ${da}; }
.ric-tweak-folder__header--open .ric-tweak-folder__arrow { transform: rotate(180deg); }
.ric-tweak-folder__body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows ${da};
}
.ric-tweak-folder__body--open {
  grid-template-rows: 1fr;
}
.ric-tweak-folder__body-inner {
  min-height: 0;
  overflow: hidden;
}
.ric-tweak-folder__body--open > .ric-tweak-folder__body-inner {
  display: flex;
  flex-direction: column;
}`;

// ── ricdom/md-editor (opt-in サブパス) ──
// 本体の実装 (createUiMdEditor/tokenizeMarkdown) は `ricdom/md-editor` サブパス
// (src/mdEditor/) にあり、`ricdom/ui` の IIFE (dist/ricdom-ui.iife.min.js) には一切
// 含まれない。ここに CSS だけを置くのは「CSS は 1 枚」の canon のため — consumer は
// 既に読み込んでいる ricdom-ui.css をそのまま使い続けられる。
//
// **文字幅不変の原則 (SPEC 参照)**: 本物の `<textarea>` (透明文字) の後ろに
// `<pre aria-hidden>` のミラーを重ね、Markdown の色分けをミラー側の span に適用する
// 構成 (createUiMdEditor 参照)。ミラーの折返し位置が textarea と 1px でもずれるとキャレット
// 位置と表示が食い違うため、トークンの色分けクラス (.ric-md-*) は
// color/background-color/text-decoration/text-shadow/opacity/border-radius **だけ**を
// 使うこと — font-weight/font-style/font-family/font-size/letter-spacing/padding は
// 実際のグリフ幅を変えてしまうため禁止 (`**strong**` が text-shadow の縁取りで
// 「それっぽい太字」を表現しているのはこのため)。
//
// `.ric-md-editor__mirror` の `box-sizing: border-box` は mdEditor.ts の applyLayout() が
// 同じ値をインラインで強制するが、script 実行前の一瞬の保険として CSS 側にも静的に書く —
// textarea 自身の box-sizing (alpha.25 から既定 border-box、アプリが content-box に戻すこともある) に関わらず、ミラーは常に border-box 前提で
// width/height を計算する (統括の独立検証で発見した実装の穴、2026-09-17)。
// `.ric-md-editor` の `display: flex; flex-direction: column`（alpha.17、alpha.16 では
// `display: block` だった）: textarea は通常の flow では「行内要素のベースライン直下の
// 隙間」分だけラッパーの content box をはみ出す — consumer が `wrapperStyle: { height }`
// + textarea 側 `style: { height: '100%' }` でラッパーを flex item として伸縮させようと
// すると、textarea の実測高さがラッパーより約 18px 高くなる回帰が実際にあった
// (App-C 追報 4、2026-09-17。tests/browser/uiMdEditor.test.ts のこの回帰ガードを
// 一時的に `display: block` へ戻して確認 → 実際に RED [18px 差] になった)。textarea 自体に
// `flex: 1` は強制しない (rows/autoResize が決める高さを尊重するため) — ラッパーを flex
// コンテナにするだけで、`flex-direction: column` の既定 `align-items: stretch` により
// textarea はブロック要素と同じ幅いっぱいのまま、上記の隙間だけが消える。
// ※ テンプレートリテラルの中に CSS コメントを書くと配布 CSS と ui バンドルにそのまま
//    乗る (gzip +約 280B を実測) ので、説明はこの JS コメントに置く。
const MD_EDITOR_CSS = (): string => `
.ric-md-editor {
  position: relative;
  display: flex;
  flex-direction: column;
}
.ric-md-editor__mirror {
  position: absolute;
  top: 0; left: 0;
  margin: 0;
  overflow: hidden;
  pointer-events: none;
  color: ${fg};
  background: ${ct};
  border-color: transparent;
  border-style: solid;
  border-radius: ${r};
  box-sizing: border-box;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  z-index: 0;
}
.ric-md-editor .ric-md-editor__input {
  position: relative;
  z-index: 1;
  background: transparent;
  color: transparent;
  caret-color: ${fg};
}
.ric-md-editor .ric-md-editor__input:hover:not(:disabled),
.ric-md-editor .ric-md-editor__input:focus {
  background: transparent;
}
.ric-md-editor .ric-md-editor__input::placeholder {
  color: ${fm};
}
.ric-md-heading { color: ${mdh}; }
.ric-md-marker { color: ${mdm}; }
.ric-md-strong { color: ${mde}; text-shadow: 0 0 0.6px currentColor; }
.ric-md-em { color: ${mde}; }
.ric-md-strike { text-decoration: line-through; color: ${mdm}; }
.ric-md-link { color: ${mdl}; }
.ric-md-url { color: ${mdu}; }
.ric-md-code, .ric-md-fence { background: ${mdcb}; border-radius: 2px; }
.ric-md-fence-marker { color: ${mdm}; }
.ric-md-quote { color: ${mdq}; }
.ric-md-hr { color: ${mdm}; }
.ric-md-meta { color: ${mdmeta}; }`;

// OS の「動きを減らす」(2.0.0-alpha.53、設計書 §85): 動きの時間を 0 にする規則 1 つ。部品の動きはすべて
// --ric-duration を使うので、これだけで止まる。アプリが自分の動きに --ric-duration を使えば、その動きも止まる。
// `*` に `!important` で書くのは、テーマが要素の style 属性に書いた値 (createTheme・applyTheme) にも勝つため。
// 開閉の状態は動きの終わりを待たずに決まる (同 §85) ので、時間 0 でも state と DOM はそろう。
const MOTION_CSS = (): string => `
@media (prefers-reduced-motion: reduce) {
  * { --ric-duration: 0s !important; }
}`;

// 配布する CSS にはコメントを入れない (2.0.0-alpha.40、設計書 §62)。このファイルのテンプレートの中に
// CSS コメントを書くと、`ricdom-ui.css` と、CSS を含む配布用の .js のすべてに入る (minify しても
// 文字列の中身は消えない)。メモは、テンプレートの外に TypeScript のコメントで書く。
// 以前は出力の先頭に目印のコメント `/*! ricdom-ui */` を置いていた (2.0.0-alpha.10)。人が CSS を
// 眺めたときの目印で、読み込みの検知には使っていなかった (検知は injectStyles.ts が規則の実在を見る)。
// いまは `ricdom-ui.css` の 1 行目のライセンス表記と、注入した <style> の `data-ricdom-role="styles"`
// が同じ役をするので、外した。`tests/cssNoComments.test.ts` と `check:package` が見張る。

/**
 * ricdom/ui の CSS 1 枚分の文字列を組み立てる。
 * `injectStyles()` (実行時注入) と `dist/ricdom-ui.css` 生成スクリプト
 * (`scripts/build-css.mjs`) の両方から、同じ関数を単一ソースとして使う。
 */
export const buildStylesheet = (): string =>
  [
    CONTROL_BASE_CSS,
    BUTTON_CSS,
    INPUT_CSS,
    DIALOG_CSS,
    POPUP_CSS,
    TOAST_CSS,
    TOOLTIP_CSS,
    THEME_PAINT_CSS,
    SCROLLBAR_CSS,
    PORTAL_CSS,
    TEXTAREA_CSS,
    CHECKBOX_CSS,
    SELECT_CSS,
    RADIOGROUP_CSS,
    RANGE_CSS,
    COLOR_CSS,
    SEPARATOR_CSS,
    PROGRESS_CSS,
    TEXT_CSS,
    ICON_CSS,
    COL_CSS,
    ROW_CSS,
    GRID_CSS,
    PANEL_CSS,
    MD_PRE_CSS,
    CODE_PRE_CSS,
    SCROLL_PANE_CSS,
    COLLAPSE_BOX_CSS,
    SPLITTER_CSS,
    ACCORDION_CSS,
    TABS_CSS,
    DROPDOWN_CSS,
    TWEAK_CSS,
    MD_EDITOR_CSS,
    MOTION_CSS,
  ]
    .map((css) => css())
    .join('\n');
