// ricdom/ui — CSS (設計書 §4、§87)
//
// 2.0.0-alpha.55 で、部品ごとに高さ・余白・色の変数を持つ作り (v1 から移植したもの、変数 41 個) をやめ、
// CSS の B 案に入れ替えた (オーナー決定、2026-12-18〜20。試作と比較は _drafts/css-2026-12/ab/)。考え方は 4 つ:
//   1. 高さと幅は書かない。大きさは「文字 (受け継ぐ) + 行の高さ 1.5 + 余白」の結果。どの部品も同じ式なので、
//      1 行の部品はどれも同じ高さになる (ボタン・入力欄・select・タブ・チェックボックス…)。
//   2. 余白は CSS の長さ 1 つ (--ric-space)。どの要素に書いても、その中だけ変わる (行ごと小さく: style: { fontSize: '.85em', '--ric-space': '.25em' })。
//   3. 色は 3 つ (文字・地・強調) と知らせの 3 色。線・薄い文字・入力欄の地・押せる物の手ごたえ・強調の地の上の文字は、
//      使う場所で作る (currentColor と color-mix()、相対色)。明暗は CSS の color-scheme と light-dark()。
//   4. パレットは「変数の値の組」。部品の規則はパレットの名前を見ない。パレットの値も、この CSS に入っている
//      (JavaScript の表は無い。テーマは要素に data-ricdom-theme を書き、アプリの style を当てるだけ。theme.ts)。
// @layer には入れない (ページのリセットに負けるため。設計書 §58)。基本の色 7 個の変数の名前は alpha.54 と同じ。
// 必要なブラウザの版は Chrome 123・Firefox 120・Safari 17.5 (light-dark() が決める)。
//
// 配布する CSS にはコメントを入れない (2.0.0-alpha.40、設計書 §62)。テンプレートの中に CSS コメントを書くと、
// ricdom-ui.css と CSS を含む配布用の .js のすべてに入る。説明は、ここ (テンプレートの外) に TypeScript のコメントで書く。
// `tests/cssNoComments.test.ts` と `check:package` が見張る。
// 下の *_CSS は、文字列ではなく関数にする。テンプレート文字列を直接置くと、束ねる道具が「消してよい」と判断できず、
// uiButton だけを import したアプリにも全部品の CSS が入っていた (2.0.0-alpha.42、tests/ui/treeShaking.test.ts)。
//
// ── 変数 (VARS_CSS) ──
// 指定する値 10 個 (--ric-space・--ric-radius・--ric-duration・--ric-easing・基本の色 7 個のうち 6 個…)、任意の値 2 個
// (--ric-shadow・--ric-blur)、CSS が作る 3 個 (--ric-color-border・--ric-color-fg-muted・--ric-color-control)。
// 既定値は :where(:root) に 1 か所だけ (詳細度 0。アプリのどの規則にも負ける)。テーマを当てない部品にも効く。
// 作る 3 個は currentColor から作る: カスタムプロパティは var() を書いた要素で値が決まって受け継がれるが、currentColor は
// 「使う要素の文字色」のまま残るので、どこで文字色を変えても計算し直さなくてよい。light-dark() も同じく使う要素で決まる。
// `--ric-color-accent-fg` はここに置かない (任意の指定。書けば強調の地の上の文字がその色になる。ACCENT_CSS)。
//
// ── テーマ (THEME_CSS) ──
// data-ricdom-theme を付けた要素 (createTheme・applyTheme が付ける) が地と文字の色を塗る。どの規則も :where() で
// 詳細度 0 にする: 「既定の塗り」なので、アプリの `body { background: … }` (要素セレクタ 1 つ) にも負けるべき
// (パイロット第 5〜7 号 App-I の報告 #1、2.0.0-alpha.8。SPEC §8)。パレットの値も同じ理由で :where()。
// 'auto' は color-scheme: light dark だけ (OS の明暗に従う。light-dark() の既定値がそのまま効く)。
// スクロールバー: 属性を持つ要素とその子孫に、標準の scrollbar-width / scrollbar-color (::-webkit-scrollbar は
// 使わない。Chromium 121+ は標準のプロパティがあると無視するため。2.0.0-alpha.21)。scrollbar-width は受け継がれないので子孫にも書く。
// すりガラス (glass・glass-dark) は、OS の「透明度を下げる」(prefers-reduced-transparency) で不透明にする。
// alpha.54 までは applyTheme が呼ばれた時点の設定を 1 回だけ読んでいた。CSS なので、設定を変えるとその場で変わる。
// --ric-color-bg も不透明にする (2.0.0-alpha.56、App-K・L の報告): dialog・menu・toast の地もこの色で、alpha.55 は変えて
// いなかったので、ぼかしだけが消えて後ろの文字がそのまま透けた。値は alpha.54 と同じ。透明なウィンドウでこの変数や
// background を自分で書いたアプリの選択は残る (この規則は :where() で詳細度 0 なので、アプリの指定が勝つ)。
// glass-dark の面の地 (--ric-color-control) の濃さ .72 は、白い壁紙の上でも文字とのコントラスト比 4.5:1 以上にするため
// (2.0.0-alpha.22、App-D 追報 2。試作 3 の .6 では 4.28:1 だった。tests/browser/uiGlassTheme.test.ts)。
// 時間の書き方は ms でそろえる (aqua 600ms、cyber 80ms。資料と同じ書き方)。
const VARS_CSS = (): string => `
:where(:root) {
  --ric-space: .5em;
  --ric-radius: .5em;
  --ric-duration: .2s;
  --ric-easing: ease;
  --ric-color-fg: light-dark(#111827, #e5e7eb);
  --ric-color-bg: light-dark(#f9fafb, #111318);
  --ric-color-accent: light-dark(#2563eb, #60a5fa);
  --ric-color-success: #22c55e;
  --ric-color-warning: #f59e0b;
  --ric-color-danger: #ef4444;
  --ric-shadow: 0 .3em 1.2em rgb(0 0 0 / .18);
  --ric-blur: none;
  --ric-color-border: color-mix(in srgb, currentColor 16%, transparent);
  --ric-color-fg-muted: color-mix(in srgb, currentColor 64%, transparent);
  --ric-color-control: light-dark(#fff, color-mix(in srgb, currentColor 7%, transparent));
}`;

const THEME_CSS = (): string => `
:where([data-ricdom-theme]) { color-scheme: light dark; background-color: var(--ric-color-bg); color: var(--ric-color-fg); }
:where([data-ricdom-theme]), :where([data-ricdom-theme]) * { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, currentColor 30%, transparent) transparent; }
:where([data-ricdom-theme="light"], [data-ricdom-theme="teal"], [data-ricdom-theme="aqua"], [data-ricdom-theme="glass"]) { color-scheme: light; }
:where([data-ricdom-theme="dark"], [data-ricdom-theme="cyber"], [data-ricdom-theme="glass-dark"]) { color-scheme: dark; }
:where([data-ricdom-theme="teal"]) {
  --ric-color-fg: #0d2b24; --ric-color-bg: #f2f9f7; --ric-color-accent: #007f6d;
  background-image: linear-gradient(135deg, #e6f9f0, #f2f9f7 40%, #fef3c7 70%, #fce7f3);
}
:where([data-ricdom-theme="cyber"]) {
  --ric-color-fg: #e2e8f0; --ric-color-bg: rgb(8 14 32 / .82); --ric-color-accent: #38bdf8;
  --ric-color-fg-muted: #7aa8c8; --ric-color-border: rgb(80 200 255 / .6); --ric-color-control: rgb(10 18 40 / .5);
  --ric-radius: 0; --ric-duration: 80ms; --ric-easing: linear;
  --ric-shadow: 0 0 1.4em rgb(0 200 255 / .3); --ric-blur: blur(10px);
  background-image: radial-gradient(ellipse at top left, #50a 0%, transparent 50%), radial-gradient(ellipse at top right, #079 0%, transparent 50%), radial-gradient(ellipse at bottom left, #603 0%, transparent 50%), radial-gradient(ellipse at bottom right, #038 0%, transparent 50%), linear-gradient(#04070f 0 0);
}
:where([data-ricdom-theme="aqua"]) {
  --ric-color-fg: #1a2c3c; --ric-color-bg: rgb(236 247 253 / .78); --ric-color-accent: #0284c7;
  --ric-color-control: rgb(255 255 255 / .5);
  --ric-radius: 1.4em; --ric-duration: 600ms;
  --ric-easing: linear(0, .009, .035 2.1%, .141 4.4%, .723 12.9%, .938 16.7%, 1.017, 1.069, 1.099 24.3%, 1.105 26%, 1.096 27.9%, 1.053 32.8%, 1.019 38.1%, .999 44.2%, .995 51.9%, 1 62.6%, 1.001 99.9%);
  --ric-shadow: 0 .3em 1.4em rgb(20 80 140 / .16), inset 0 1px rgb(255 255 255 / .7); --ric-blur: blur(10px);
  background-image: radial-gradient(ellipse at top left, #c0e8f8 0%, transparent 55%), radial-gradient(ellipse at top right, #a0d4f0 0%, transparent 55%), radial-gradient(ellipse at bottom left, #7ab8e8 0%, transparent 55%), radial-gradient(ellipse at bottom right, #90c8e0 0%, transparent 55%), linear-gradient(#a0d8f0 0 0);
}
:where([data-ricdom-theme="glass"]) {
  --ric-color-bg: rgb(255 255 255 / .6); --ric-color-control: rgb(255 255 255 / .55); --ric-color-border: rgb(255 255 255 / .7);
  --ric-radius: .85em;
  --ric-shadow: 0 .6em 2.2em rgb(31 41 55 / .18), inset 0 1px rgb(255 255 255 / .6); --ric-blur: blur(24px) saturate(160%);
  background-image: linear-gradient(135deg, #dbeafe, #fce7f3 45%, #d1fae5);
}
:where([data-ricdom-theme="glass-dark"]) {
  --ric-color-fg: #f1f5f9; --ric-color-bg: rgb(15 23 42 / .78); --ric-color-control: rgb(15 23 42 / .72); --ric-color-border: rgb(255 255 255 / .18);
  --ric-radius: .85em;
  --ric-shadow: 0 .6em 2.2em rgb(0 0 0 / .5), inset 0 1px rgb(255 255 255 / .08); --ric-blur: blur(24px) saturate(140%);
  background-image: linear-gradient(135deg, #0f172a, #312e81 50%, #134e4a);
}
@media (prefers-reduced-transparency: reduce) {
  :where([data-ricdom-theme="glass"]) { --ric-blur: none; --ric-color-bg: #fff; --ric-color-control: #f1f5f9; --ric-color-border: #cbd5e1; }
  :where([data-ricdom-theme="glass-dark"]) { --ric-blur: none; --ric-color-bg: #0f172a; --ric-color-control: #1e293b; --ric-color-border: #334155; }
}`;

// ── 押す物・書く物 (CONTROL_CSS) ──
// 高さは書かない。左右の余白 = 上下の余白 + 行の高さの余り ((1lh - 1em) / 2) にして、四方の見た目の余白をそろえる
// (アイコンだけのボタンは正方形になる)。行の高さを round(1.5em, 1px) で整数の px にする: WebKit は小数の行の高さを
// 切り捨てて、文字の大きさが小数のとき部品の高さがブラウザで 0.8px ずれた (round() の無いブラウザは前の 1.5 のまま)。
// チェックボックスとラジオも同じ箱 (枠は透明) にして、マウスを乗せたときにボタンと同じ形で地が出るようにする。
// 新しい部品が <button> などを自前のクラスで描くときは、最初のセレクタに足すこと (書体の受け継ぎの漏れは
// tests/browser/uiControlFont.test.ts の全数走査が落ちて分かる。2.0.0-alpha.24・29)。
// メニューの項目 (.ric-menu__item) はふつうアプリが書いた uiButton。メニューの中では地と枠を持たない (alpha.54 と同じ見え方)。
// アプリが div などを項目にしたときもボタンと同じ箱になるよう、項目のクラスもボタンの規則に並べる (alpha.54 と同じ。
// tests/browser/uiControlBoxSizing.test.ts)。
// キーボードのフォーカスの線 ([class^="ric-"]): 部品の要素は、部品のクラスがいつも class の先頭にある (mergeClass)。フォーカスを
// 受ける要素だけを並べないのは、uiRow や uiPanel に tabindex を渡したときも同じ線にするため (alpha.56 までの
// [data-ricdom-role] と同じ範囲。2.0.0-alpha.57 で role をやめた。設計書 §89)。
// 使えない物の薄さ (:disabled の規則): スライダーは <input> だけを薄くし、横の値の文字は薄くしない (値は読む物)。uiRange の
// <input> はクラスを持たないので .ric-range > :disabled と書く。:is(…) の中に .ric-range > input と書くと、並べた部品すべての
// 規則が要素名の分だけ強くなり、アプリの .ric-button:disabled { … } が負ける (tests/browser/uiDisabledLook.test.ts)。
// チェックボックスとラジオはラベルごと薄くするので、中の <input> を見る。--disabled のクラスは disabled を渡したときだけで、
// <fieldset disabled> の中では付かないので :has(> :disabled) を使う (2.0.0-alpha.60)。:has を :where の中に書くのは、強さを
// 変えないためと、:has の無いブラウザ (Firefox 120 まで) で規則の全体が捨てられないようにするため。
// 変化の時間は --ric-duration の半分。余白は transition しない (押したときの 1px は PRESS_CSS。上下の余白に --ric-press が入る)。
// splitter のたたむボタンのふだんの色をここに書くのは、乗せたときの色 (ACCENT_CSS) が同じ強さで、並ぶ順で決まるため (ほかの見た目は PANE_CSS)。
// 日付と時刻の入力欄は、中の部品がブラウザの既定の余白を持つので消す (消さないと 2px 高くなる)。
// Linux の WebKit (2026-12-20 の CI、alpha.55) では、日付と時刻の入力欄がほかの部品より 2px 高かった (44px)。値を包む箱
// (::-webkit-date-and-time-value) が上下に 1px ずつの margin を持つため (WebKit の html.css の iOS 以外の規則。Windows の WebKit には日付の欄が無いので、ここでは見えない)。
// tests/browser/uiControlHeights.test.ts の候補 14 個のうち、この margin を 0 にしたときだけ 42px になった (ほかに 42px に
// なったのは、入力欄の高さを式で書く候補だけ)。この PC の WebKit 26 (Windows) は日付と時刻の入力欄を持たない (type が text)。
// 入力欄と select は置かれた所の幅いっぱい。行 (uiRow) の中では、入力欄は残りを分け合い、select は中身の幅。
// textarea の margin: 0 (2.0.0-alpha.54): Firefox は textarea に上下 1px の margin を付け、md-editor の色付きの文字が
// カーソルより 1px 上に描かれていた。ここでは全部品の共通の規則で 0 にしている。
// 行の数で伸び縮みする textarea (.ric-textarea--auto、2.0.0-alpha.36、設計書 §55): field-sizing: content。下限と上限の行数は
// 部品が inline の変数 (--ric-textarea-min-rows / -max-rows) で渡す。上限を渡さなければ var() が無効になり上限なし。
// field-sizing の無いブラウザは textarea.ts の input での計算が働く。
const CONTROL_CSS = (): string => `
.ric-button, .ric-menu__item, .ric-input, .ric-select, .ric-textarea, .ric-tabs__tab, .ric-dialog__close, .ric-toast__close, .ric-accordion__header, .ric-tweak-folder__header, .ric-splitter__toggle, .ric-color__picker, .ric-checkbox, .ric-radio {
  box-sizing: border-box;
  margin: 0;
  font: inherit;
  line-height: 1.5; line-height: round(1.5em, 1px);
  letter-spacing: inherit;
  color: inherit;
  --ric-press: 0px;
  padding: calc(var(--ric-space) + min(var(--ric-press), var(--ric-space))) calc(var(--ric-space) + (1lh - 1em) / 2) calc(var(--ric-space) - min(var(--ric-press), var(--ric-space)));
  border: 1px solid var(--ric-color-border);
  border-radius: var(--ric-radius);
  background: var(--ric-color-control);
  transition: background-color calc(var(--ric-duration) / 2) var(--ric-easing), border-color calc(var(--ric-duration) / 2) var(--ric-easing), color calc(var(--ric-duration) / 2) var(--ric-easing);
}
.ric-button, .ric-menu__item, .ric-tabs__tab, .ric-dialog__close, .ric-toast__close, .ric-select, .ric-accordion__header, .ric-tweak-folder__header, .ric-splitter__toggle {
  display: inline-flex; align-items: center; justify-content: center; gap: .4em;
  cursor: pointer; user-select: none;
}
.ric-button { font-weight: 500; white-space: nowrap; }
.ric-button--ghost, .ric-button--link, .ric-menu__item, .ric-tabs__tab, .ric-dialog__close, .ric-toast__close, .ric-accordion__header, .ric-tweak-folder__header, .ric-checkbox, .ric-radio { background: none; border-color: transparent; }
.ric-button--link { padding-block: 0; border-block-width: calc(1px + var(--ric-press)) calc(1px - var(--ric-press)); font-weight: inherit; }
.ric-dialog__close, .ric-toast__close { padding: calc(var(--ric-space) / 2 + min(var(--ric-press), var(--ric-space) / 2)) calc(var(--ric-space) / 2) calc(var(--ric-space) / 2 - min(var(--ric-press), var(--ric-space) / 2)); min-inline-size: calc(1lh + var(--ric-space) + 2px); color: var(--ric-color-fg-muted); }
.ric-splitter__toggle { background-color: var(--ric-color-bg); color: var(--ric-color-fg-muted); }
:is(.ric-button, .ric-input, .ric-select, .ric-textarea, .ric-color__picker, .ric-color__alpha):disabled, .ric-range > :disabled, .ric-checkbox--disabled, .ric-radio--disabled, :is(.ric-checkbox, .ric-radio):where(:has(> :disabled)), .ric-panel[inert] { opacity: .45; cursor: not-allowed; }
:where([class^="ric-"]):focus-visible, :where(.ric-checkbox, .ric-radio, .ric-range, .ric-color) input:focus-visible { outline: 2px solid var(--ric-color-accent); outline-offset: 1px; }
:is(.ric-accordion__header, .ric-tweak-folder__header, .ric-splitter__divider, .ric-dialog__body):focus-visible { outline-offset: -2px; }
:is(.ric-input, .ric-textarea)::placeholder { color: var(--ric-color-fg-muted); opacity: 1; }
.ric-input::-webkit-datetime-edit, .ric-input::-webkit-datetime-edit-fields-wrapper { padding-block: 0; }
.ric-input::-webkit-calendar-picker-indicator { block-size: 1em; padding-block: 0; }
.ric-input::-webkit-date-and-time-value { margin-block: 0; }
.ric-input, .ric-select, .ric-textarea { inline-size: 100%; }
.ric-textarea { display: block; resize: vertical; }
.ric-textarea--auto { field-sizing: content; resize: none; overflow-y: auto; min-block-size: calc(var(--ric-textarea-min-rows, 1) * 1lh + 2 * var(--ric-space) + 2px); max-block-size: calc(var(--ric-textarea-max-rows) * 1lh + 2 * var(--ric-space) + 2px); }
.ric-menu__item { justify-content: start; inline-size: 100%; }`;

// ── 強調の色 (ACCENT_CSS) ──
// 1. 強調の色の地 (主ボタン・ピルのいまのタブ・select の選んだ項目・splitter のたたむボタンに乗せたとき) の上の文字は、
//    強調の色の明るさ (WCAG の相対輝度 y) から、その場で白か黒を選ぶ。y が 0.179 (白とのコントラスト比と黒とのコントラスト比が
//    等しくなる値) より小さければ白、大きければ黒。白は D65 の白 (x .9505、y 1、z 1.089)。clamp で白と黒の範囲に収める
//    (収めないと、この色を混ぜる手ごたえの色が真っ白に飛ぶ)。122 色 × 明暗 × Chromium・WebKit で、白と黒のうち
//    大きいほうを全部で選び、最小 4.62:1 (#767676、段階 2 の計測。7 パレットとも同じ)。WebKit 26 の contrast-color() と 122 色すべて同じ結果。
//    変数にせず使う規則で計算するので、アプリが内側の要素に CSS の規則で強調の色を書いても、その中で計算し直される
//    (変数にすると、var() を書いた要素で値が決まって受け継がれ、計算し直されない。@property で登録しても同じ)。
//    --ric-color-accent-fg は任意の指定 (オーナー決定 2026-12-20「--ric-color-accent-fg は任意指定として残してください」):
//    どこかで書けば (テーマの style、内側の要素への CSS の規則) 受け継がれてそれが勝ち、書かなければ自動。
//    ツールチップは文字の色を地にするので、その上の文字も同じ式で白か黒 (こちらは任意の指定を持たない)。
// 2. 強調の色で書く文字 (link のボタン・下線のタブのいまのタブ・Markdown のリンク・md-editor の見出しとリンク) は、
//    強調の色をそのまま使わず、明るい配色 (color-scheme: light) では黒の方へ、暗い配色では白の方へ、
//    線形の光の量 (xyz) で寄せる。寄せるのは「足りない分だけ」: 明るい配色では y を 0.15 以下に (#fff の地と 5.25:1、
//    #f9fafb と 5.0:1)、暗い配色では 0.25 以上に (#111318 の地と 5.3:1)。足りている色は動かない (既定の #2563eb は
//    y 0.153 で 2% だけ暗く、#60a5fa は y 0.36 でそのまま)。xyz で同じ割合を掛ける・白と混ぜるので、色の向き
//    (色度) は変わらない (黄色は暗い黄色、紺は明るい紺)。配色の明暗は light-dark() で見る (入力欄の地と同じ決め方)。
//    aqua の中だけ、y を 0.115 以下にする (alpha.55 phase 2): aqua の地は半透明で、下のグラデーションのいちばん暗い所
//    (#7ab8e8) では地の相対輝度が 0.79 まで下がり、0.15 では 4.2:1 だった (0.115 で 5.0:1)。地の暗さはパレットが決める物で、
//    CSS からは下のグラデーションが見えないので、パレットの名前で分ける (変数は足さない)。aqua の配色はいつも明るい。
// 相対色を知らないブラウザ (Firefox 120〜127、Safari 17.5〜17.x): 強調の地の上は白 (または任意の指定)、ツールチップは地の色、
// 強調の色で書く文字は強調の色のまま (alpha.54 までと同じ)。無いと値が無効になり文字色を受け継いで読めなくなる。
// この代わりの値は、古いブラウザで動かして確かめていない (この PC に無い)。
const ACCENT_CSS = (): string => `
.ric-button--primary, .ric-tabs--pill .ric-tabs__tab--active, .ric-select option:checked, .ric-splitter__toggle:where(:hover) {
  background-color: var(--ric-color-accent); border-color: transparent;
  color: var(--ric-color-accent-fg, color(from var(--ric-color-accent) xyz-d65 clamp(0, (.179 - y) * 999, .9505) clamp(0, (.179 - y) * 999, 1) clamp(0, (.179 - y) * 999, 1.089)));
}
.ric-button--link, .ric-tabs__tab--active, .ric-md-pre__link, .ric-md-link, .ric-md-heading {
  color: light-dark(color(from var(--ric-color-accent) xyz-d65 calc(x * min(1, .15 / y)) calc(y * min(1, .15 / y)) calc(z * min(1, .15 / y))), color(from var(--ric-color-accent) xyz-d65 calc(x + clamp(0, (.25 - y) / (1 - y), 1) * (.9505 - x)) calc(y + clamp(0, (.25 - y) / (1 - y), 1) * (1 - y)) calc(z + clamp(0, (.25 - y) / (1 - y), 1) * (1.089 - z))));
}
:where([data-ricdom-theme="aqua"]) :is(.ric-button--link, .ric-tabs__tab--active, .ric-md-pre__link, .ric-md-link, .ric-md-heading) {
  color: color(from var(--ric-color-accent) xyz-d65 calc(x * min(1, .115 / y)) calc(y * min(1, .115 / y)) calc(z * min(1, .115 / y)));
}
@supports not (color: color(from red xyz-d65 clamp(0, (.179 - y) * 999, .9505) y z)) {
  .ric-button--primary, .ric-tabs--pill .ric-tabs__tab--active, .ric-select option:checked, .ric-splitter__toggle:where(:hover) { color: var(--ric-color-accent-fg, #fff); }
  .ric-button--link, .ric-tabs__tab--active, .ric-md-pre__link, .ric-md-link, .ric-md-heading { color: var(--ric-color-accent); }
  .ric-tooltip__popup { color: var(--ric-color-bg); }
}`;

// ── 押せる物の手ごたえ (HOVER_CSS) ──
// マウスを乗せると地が少し濃く (暗い配色では明るく) なり、押すとさらに濃くなる。色はその場の文字色 (currentColor) と、
// その部品のふだんの地から作る (新しい変数は無い)。選んである物 (いまのタブ・選んだ項目) は、乗せても押しても変えない。
// 強さの決まり (2.0.0-alpha.58): 乗せたとき・押したときの色の規則は、ここに無い物 (splitter = ACCENT_CSS と PANE_CSS、タブの
// 文字 = TABS_CSS) も含めて、すべてクラス 1 つの強さにする (条件は :where() に入れる)。後に読むアプリの `.my { background: … }` が、
// 乗せても押しても残る。きっかけは、アプリが赤い地に白い文字を書いたボタンに乗せると、地だけが薄い色に変わって白い文字が
// 消えたこと (tests/browser/uiHoverStrength.test.ts)。
// ふだんの色の規則とも同じ強さなので、並ぶ順で決まる: ふだん → 乗せた → 押した の順に書く。
//   1. ふだんの地が無い物: 乗せて 10%、押して 18%。
//   2. 入力欄の地と枠を持つ物 (ふつうのボタン・入力欄・select・textarea・色): 地を 8% 濃く、枠を薄い文字の色に。
//      ふつうのボタンは押して 16%。枠の無い物 (1) は地だけ (メニューの中で項目に枠が出ると重く見えるため)。
//   3. 主ボタン: 文字と反対の色 (文字が白なら黒、黒なら白) を混ぜる。乗せて 18%、押して 32% (2.0.0-alpha.57)。押すほど
//      文字が読みやすくなる。alpha.56 までは文字の色を 14%・24% 混ぜていて、light の文字とのコントラストが 5.17 → 4.03 → 3.38 に下がった。
//      地がほとんど黒・ほとんど白で、文字との差が 12:1 より大きいときだけ、文字の色の側へ動かす (反対へは動かす余地が無く、
//      黒い主ボタンは押しても色が変わらない)。差が 12:1 あれば、32% 混ぜても 4.5:1 を下回らない (強調の色 4913 色の計算で最小 4.59)。
//      作り方: 文字の明るさ (WCAG の相対輝度) を x に、強調の色の明るさを y に入れた 1 色を作り (0.5 倍ずつになる)、
//      (x - y) と「(max + .05) / (min + .05) が 12 より大きいか」の掛け算が、正なら白、負なら黒。文字の色は currentColor から
//      読むので、--ric-color-accent-fg を白黒以外にしても、style で color を書いても、その色との差で決まる。
//      相対色の中の currentColor を知らないブラウザは、alpha.56 までの色のまま。
const AWAY = (percent: number): string => {
  const pick = '(x - y) * (max(x, y) - 12 * min(x, y) - .275) * 1e6';
  return `color-mix(in srgb, color(from color-mix(in xyz-d65, color(from currentColor xyz-d65 y 0 0), color(from var(--ric-color-accent) xyz-d65 0 y 0)) xyz-d65 clamp(0, ${pick}, .9505) clamp(0, ${pick}, 1) clamp(0, ${pick}, 1.089)) ${percent}%, var(--ric-color-accent))`;
};
const HOVER_CSS = (): string => `
:is(.ric-button--ghost, .ric-button--link, .ric-menu__item, .ric-tabs__tab, .ric-dialog__close, .ric-toast__close, .ric-accordion__header, .ric-tweak-folder__header, .ric-tweak-row, .ric-checkbox, .ric-radio, .ric-select :where(option)):where(:hover:not(:disabled, :where(:where(.ric-checkbox, .ric-radio):has(> :disabled)), .ric-tabs__tab--active, .ric-button--primary, :checked)) { background-color: color-mix(in srgb, currentColor 10%, transparent); }
:is(.ric-button--ghost, .ric-button--link, .ric-menu__item, .ric-tabs__tab, .ric-dialog__close, .ric-toast__close, .ric-accordion__header, .ric-tweak-folder__header, .ric-checkbox, .ric-radio, .ric-select :where(option)):where(:active:not(:disabled, :where(:where(.ric-checkbox, .ric-radio):has(> :disabled)), .ric-tabs__tab--active, .ric-button--primary, :checked)) { background-color: color-mix(in srgb, currentColor 18%, transparent); }
:is(.ric-button:where(:not(.ric-button--ghost, .ric-button--link, .ric-button--primary, .ric-menu__item)), .ric-input, .ric-select, .ric-textarea, .ric-color__picker):where(:hover:not(:disabled)) { background-color: color-mix(in srgb, currentColor 8%, var(--ric-color-control)); border-color: var(--ric-color-fg-muted); }
.ric-button:where(:not(.ric-button--ghost, .ric-button--link, .ric-button--primary, .ric-menu__item)):where(:active:not(:disabled)) { background-color: color-mix(in srgb, currentColor 16%, var(--ric-color-control)); }
.ric-button--primary:where(:hover:not(:disabled)) { background-color: color-mix(in srgb, currentColor 14%, var(--ric-color-accent)); }
.ric-button--primary:where(:active:not(:disabled)) { background-color: color-mix(in srgb, currentColor 24%, var(--ric-color-accent)); }
@supports (color: color(from currentColor xyz-d65 x y z)) {
  .ric-button--primary:where(:hover:not(:disabled)) { background-color: ${AWAY(18)}; }
  .ric-button--primary:where(:active:not(:disabled)) { background-color: ${AWAY(32)}; }
}`;

// ── 押している間だけ 1px 沈む (PRESS_CSS) ──
// オーナー決定 (2026-12-20)「ラジオボタン、チェックボックス、セレクト、タブ、メニューなど、押す操作をする部品は、
// 押している間だけ1px沈むという共通の操作ルールに統一してください。周囲のレイアウトや既存のアニメーションに影響を
// 与えないこと、マウス・タッチ・キーボード操作への配慮もお願いします。」
// 同日の追加の決定「押したときに1px沈む表現については、見た目が移動してもクリック判定領域は変わらないことを原則としてください。」
//   - 対象: 押すと何かが起きる部品すべて。ボタン (どの variant も。アイコンだけのボタン、メニューの項目、開くボタン)、
//     タブ、アコーディオンと調整パネルのフォルダの見出し、dialog と toast の ✕、splitter のたたむボタン、select と
//     その項目、色の入力、チェックボックスとラジオ (ラベルごと)。
//     対象にしない物: 引っ張る部品 (range のつまみ、splitter の仕切り。押したまま動かすので、沈むと位置がずれる)、
//     文字を書く欄 (input・textarea。押すとカーソルを置くだけ)。
//   - 沈むのは中身 (文字・アイコン・チェックの印・select の矢印・色の見本) だけ。部品の箱 (枠・地・大きさ・位置) は動かない
//     ので、押せる範囲 (クリックの当たり) も、となりの部品も変わらない。やり方: 押している間、部品に --ric-press: 1px を書き、
//     部品の上の余白をその分だけ増やして下の余白を同じだけ減らす (上下の合計は同じなので大きさは変わらない)。
//     余白が 1px より小さいときは、減らせる分だけ沈む (下の余白を負にしない。負の余白は 0 になり、部品が高くなるため)。
//     上下の余白が 0 の link のボタンは、透明な枠の上下の太さで同じことをする (1px の枠を 2px と 0 に)。
//     splitter のたたむボタンは、縦の splitter で上下の余白が 0 なので、中の矢印 (span) を translate で動かす (ボタンの箱は動かない)。
//     select の矢印は地の絵なので、絵の位置も同じだけ下げる。
//     --ric-press は部品の中だけで使う変数で、アプリは書かない。部品の規則 (CONTROL_CSS など) が各部品に 0px を書くので、
//     押した部品の中にある別の部品には受け継がれない。アプリが部品の padding を自分で書くと、その部品は沈まない
//     (大きさは変わらない)。
//   - 2.0.0-alpha.55 の最初の形 (e88d2ca) は部品の箱ごと translate で動かしていたので、押せる範囲も 1px 動き、上の端を
//     押すと離すときにポインタが外に出て、WebKit と Firefox で click が部品に届かないことがあった (::after で当たりを足していた)。
//   - 時間を持たない (padding と枠の太さは transition しない)。押した瞬間に沈み、離した瞬間に戻る。動きを減らす設定でも同じ。
//     浮かぶ面の開閉の動き (scale・opacity) や矢印の rotate とは別のプロパティなので、重なっても消し合わない。
//   - 沈まない物: :disabled・aria-disabled="true" (メニューの項目の「押しても何も起きない」印)・無効のチェックボックスと
//     ラジオ (ラベルは無効にならないので、中の <input> を見る)。inert の中は、ブラウザが押せなくするので :active にならない。
//     disabled のボタンは、押すと :active になる (Chromium 140・WebKit 26 で確かめた) ので、:not(:disabled) が要る。
//   - キーボード (Chromium 140・WebKit 26 で確かめた): Space を押している間、ボタンとタブは :active になる。チェックボックスと
//     ラジオは中の <input> だけが :active になり、ラベルはならないので :has(> input:active) で沈める (:has の無い
//     Firefox 120 で、ほかの部品の規則まで捨てられないように、:has は別の規則に書く)。Enter は押した瞬間に
//     押したことになり :active の間が無い (沈まない)。select は Space・Enter で一覧が開き、:active にならない。
//     Firefox はボタン (タブも <button>) を Space で :active にしない (Mozilla bug 68851、2026-12 時点で未解決。2026-12-20 の
//     CI の Firefox 141 で沈まなかった)。チェックボックスとラジオは Firefox 108 から :active になる (bug 1795620。公開されて
//     いる資料による)。Firefox のボタンは Space では沈まないが、離すと押したことになるのは同じ。:active の代わりを
//     JavaScript で作ることはしない (tests/browser/uiPressSink.test.ts が、:active になるかを調べて両方の側を確かめる)。
//   - タッチ: iOS の Safari は、触れた要素か祖先に touchstart の受け手が無いと :active を付けない (WebKit の bug 138816 など。
//     公開されている資料による。確かめていない)。createApp がアプリの描く場所に、何もしない受け手を passive で 1 つ置く
//     (src/app.ts、2.0.0-alpha.55、オーナー決定「iPhone・iPadへの対応は案aで進めてください」)。Android の Chrome などは、
//     触れている間 :active を付ける。
const PRESS_CSS = (): string => `
:is(.ric-button, .ric-menu__item, .ric-tabs__tab, .ric-dialog__close, .ric-toast__close, .ric-accordion__header, .ric-tweak-folder__header, .ric-splitter__toggle, .ric-select, .ric-select option, .ric-color__picker, .ric-checkbox, .ric-radio):active:not(:disabled, [aria-disabled="true"], :where(:where(.ric-checkbox, .ric-radio):has(> :disabled))) { --ric-press: 1px; }
:is(.ric-checkbox, .ric-radio):has(> input:active:not(:disabled)) { --ric-press: 1px; }
.ric-splitter__toggle > * { translate: 0 var(--ric-press); }`;

// ── select (SELECT_CSS) ──
// 矢印は地の絵で描く (ブラウザごとに形と高さが違う ::picker-icon の代わり。どのブラウザでも同じ高さになる)。
// 中身を CSS で描ける新しい形 (appearance: base-select、Chromium 135+) があれば、開いた一覧の色・余白・開閉の動きも描く。
// `.ric-select > button` の !important (2.0.0-alpha.35): 中の <button> は <selectedcontent> を置くための入れ物で、
// 見た目を持たない。ページの `button { … }` の規則が届くと枠の中の文字だけがその見た目になるので、固定する。
// この規則は base-select の有無によらず置く: 無いブラウザ (WebKit、Firefox) でも、display: contents で中のボタンを
// Tab が止まる箱にしない (tests/browser/uiSelectOverflow.test.ts「中のボタンは Tab で止まらない」。試作では @supports の
// 中に入れてしまい、WebKit で Tab がそこに止まった)。
// `selectedcontent` の省略 (2.0.0-alpha.30、設計書 §49): 選んだ文字が長いとき、枠からはみ出さずに「…」で切る。
// `selectedcontent` の min-block-size: 1lh (2.0.0-alpha.55 の公開前): base-select の select は flex の箱で、中身は
// <selectedcontent> だけ (中の <button> は display: contents)。flex の箱は行の箱を作らないので、文字が無いと中身の高さが 0 になる。
// 何も選んでいないとき (value がどの option とも合わない。uiSelect の value の既定 '' もそう) は <selectedcontent> が空で、
// select が余白と枠だけの 18px になっていた (Chromium 140。alpha.54 までは select の高さを書いていたので出なかった)。
// 横の flex で伸ばされる所では 42px に見えるので、置く所によって高さが変わるように見えた。中身に 1 行分の高さを
// 持たせて、文字があってもなくても「行 1 つ + 余白 + 枠」にする (tests/browser/uiControlHeights.test.ts の置く所 7 つ)。
// base-select の無いブラウザ (WebKit・Firefox) は <selectedcontent> を描かず、select がふつうに 1 行の高さを持つ。
const SELECT_CSS = (): string => `
.ric-select {
  appearance: none; justify-content: space-between; min-block-size: 0;
  padding-inline-end: calc(var(--ric-space) + 1lh);
  background-image: linear-gradient(45deg, transparent 50%, var(--ric-color-fg-muted) 0), linear-gradient(-45deg, transparent 50%, var(--ric-color-fg-muted) 0);
  background-size: .32em .32em; background-repeat: no-repeat;
  background-position: right calc(var(--ric-space) + .62em) top calc(50% + min(var(--ric-press), var(--ric-space))), right calc(var(--ric-space) + .3em) top calc(50% + min(var(--ric-press), var(--ric-space)));
}
.ric-select > button { all: unset !important; display: contents !important; }
@supports (appearance: base-select) {
  .ric-select, .ric-select::picker(select) { appearance: base-select; }
  .ric-select selectedcontent { flex: 1 1 0; min-inline-size: 0; min-block-size: 1lh; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ric-select::picker-icon { display: none; }
  .ric-select::picker(select) {
    background: var(--ric-color-bg); color: var(--ric-color-fg);
    border: 1px solid var(--ric-color-border); border-radius: var(--ric-radius);
    box-shadow: var(--ric-shadow); backdrop-filter: var(--ric-blur);
    padding: calc(var(--ric-space) / 2);
    opacity: 0; transition: opacity var(--ric-duration) var(--ric-easing), display var(--ric-duration) allow-discrete, overlay var(--ric-duration) allow-discrete;
  }
  .ric-select:open::picker(select) { opacity: 1; }
  @starting-style { .ric-select:open::picker(select) { opacity: 0; } }
  .ric-select option { --ric-press: 0px; padding: calc(var(--ric-space) / 2 + min(var(--ric-press), var(--ric-space) / 2)) var(--ric-space) calc(var(--ric-space) / 2 - min(var(--ric-press), var(--ric-space) / 2)); border-radius: calc(var(--ric-radius) / 2); }
}`;

// ── チェックボックス・ラジオ・range・色 (CHOICE_CSS) ──
// 行の高さはボタンと同じ式 (余白 + 行 1 つ)。印は 1em。
// 色の入力: ブラウザの部品は中身から高さが決まらないので、ここだけ「行 1 つ + 余白 + 枠」と書く。
const CHOICE_CSS = (): string => `
.ric-checkbox, .ric-radio, .ric-range, .ric-color { align-items: center; gap: .4em; }
.ric-range, .ric-color { line-height: 1.5; line-height: round(1.5em, 1px); }
.ric-checkbox, .ric-radio { display: inline-flex; user-select: none; }
:where(.ric-checkbox, .ric-radio) { cursor: pointer; }
:is(.ric-checkbox, .ric-radio, .ric-range, .ric-color) input { font: inherit; margin: 0; accent-color: var(--ric-color-accent); }
:is(.ric-checkbox, .ric-radio) > input { inline-size: 1em; block-size: 1em; flex: none; }
.ric-radiogroup { display: flex; flex-wrap: wrap; gap: 0 var(--ric-space); }
.ric-radio__label { display: inline-flex; align-items: center; gap: .4em; }
.ric-range, .ric-color { display: flex; min-inline-size: 0; }
.ric-range { padding-block: calc(var(--ric-space) + 1px); }
.ric-range > input, .ric-color__alpha { flex: 1; min-inline-size: 0; block-size: 1lh; }
.ric-range__value, .ric-color__value { min-inline-size: 3ch; text-align: end; color: var(--ric-color-fg-muted); font-variant-numeric: tabular-nums; }
.ric-color { padding-block: 0; }
.ric-color--rgba { flex-direction: column; align-items: stretch; gap: 0; }
.ric-color__picker { flex: 1; min-inline-size: 3em; block-size: calc(1lh + 2 * var(--ric-space) + 2px); padding: calc(var(--ric-space) / 2 + min(var(--ric-press), var(--ric-space) / 2)) calc(var(--ric-space) / 2) calc(var(--ric-space) / 2 - min(var(--ric-press), var(--ric-space) / 2)); cursor: pointer; }
.ric-color--rgba .ric-color__picker { flex: none; inline-size: 100%; }
.ric-color__picker::-webkit-color-swatch-wrapper { padding: 0; }
.ric-color__picker::-webkit-color-swatch { border: 0; border-radius: calc(var(--ric-radius) / 2); }
.ric-color__picker::-moz-color-swatch { border: 0; border-radius: calc(var(--ric-radius) / 2); }
.ric-color__alpha-row { display: flex; align-items: center; gap: .4em; padding-block: calc(var(--ric-space) / 2); }`;

// ── 文字・アイコン・並べる・面 (LAYOUT_CSS) ──
// アイコンは幅 1em・高さ 1 行。アイコンだけのボタンも、文字のボタンと同じ高さになる (icon.ts は size を書かないとき
// inline の大きさを書かない)。回る動きは rotate (個別のプロパティ)。
// 行 (uiRow) は入りきらなければ折り返す (オーナー決定。幅 360px で横にはみ出さない)。すきまは余白の 2 倍。
// 面 (パネル・調整パネル・アコーディオン) は入力欄と同じ地。--ric-blur があれば、うしろをぼかす。パネルの影はあきらめた
// (オーナー決定)。面の地は --ric-color-bg (ページの地) を読まない: 透明なウィンドウでページの地だけを透明にしたとき、
// 面まで消えないように (2.0.0-alpha.20、App-D #16 と同じ原則。地は --ric-color-control)。
// 進み具合の棒: 色は強調の色と線の色 (専用の変数 --ric-progress-bar / -track は alpha.55 で無くした)。
const LAYOUT_CSS = (): string => `
.ric-text { line-height: 1.5; }
.ric-text--muted, .ric-text--label, .ric-progress__detail, .ric-progress__percent, .ric-tweak-row__label { font-size: .85em; color: var(--ric-color-fg-muted); }
.ric-text--label { font-weight: 600; }
.ric-text--title { margin: 0; font-size: 1.25em; font-weight: 700; line-height: 1.3; }
.ric-icon { flex: none; inline-size: 1em; block-size: 1lh; vertical-align: top; }
@keyframes ric-spin { to { rotate: 360deg; } }
.ric-icon--spin { animation: ric-spin 1.4s linear infinite; }
.ric-separator, .ric-menu__sep, .ric-md-pre__hr { align-self: stretch; margin: 0; border: 0; border-block-start: 1px solid var(--ric-color-border); }
.ric-row, .ric-col, .ric-grid, .ric-panel { display: flex; gap: calc(var(--ric-space) * 2); min-inline-size: 0; }
.ric-row, .ric-panel--row { flex-wrap: wrap; align-items: center; }
.ric-col, .ric-panel { flex-direction: column; }
.ric-panel--row { flex-direction: row; }
.ric-grid { display: grid; }
.ric-row > :is(.ric-input, .ric-range, .ric-color, .ric-progress) { flex: 1 1 8em; min-inline-size: 0; }
.ric-row > .ric-select { inline-size: auto; }
.ric-panel, .ric-tweak-panel, .ric-accordion { box-sizing: border-box; border: 1px solid var(--ric-color-border); border-radius: var(--ric-radius); background: var(--ric-color-control); -webkit-backdrop-filter: var(--ric-blur); backdrop-filter: var(--ric-blur); }
.ric-panel { padding: calc(var(--ric-space) * 2); }
.ric-progress { display: flex; flex-direction: column; gap: calc(var(--ric-space) / 2); min-inline-size: 0; line-height: 1.5; }
.ric-progress__head, .ric-progress__foot { display: flex; align-items: center; gap: var(--ric-space); }
.ric-progress__label, .ric-progress__detail { flex: 1; min-inline-size: 0; overflow-wrap: anywhere; }
.ric-progress__percent { font-variant-numeric: tabular-nums; }
.ric-progress__action { flex: none; }
.ric-progress__track { block-size: .5em; border-radius: 9em; background: var(--ric-color-border); overflow: hidden; }
.ric-progress__fill { block-size: 100%; border-radius: inherit; background: var(--ric-color-accent); transition: width var(--ric-duration) var(--ric-easing); }
@keyframes ric-slide { from { translate: -100% 0; } to { translate: 250% 0; } }
.ric-progress__track--indeterminate > .ric-progress__fill { inline-size: 40%; animation: ric-slide 1.4s ease-in-out infinite; }`;

// ── タブ (TABS_CSS) ──
// タブの部品は置かれた所の幅いっぱい (alpha.54 と同じ。flex の行の中でも縮まず、帯の中のタブの寄せ方はアプリが帯に書く。
// tests/browser/uiTabs.test.ts)。
// 選んでいないタブの文字は、薄い文字 (--ric-color-fg-muted) と文字色の中間 (既定の配色では文字色の 75%。.64 × .7 + .3)。薄い文字の
// ままでは、ピルの帯の地 (文字色を 10% 混ぜる) と aqua の暗い所の上で 4.5:1 に届かなかった (teal 4.23・aqua 3.76、
// alpha.55 phase 2、オーナー「4.5:1 以上に」)。いまのタブには書かない (下線のタブは強調の色の文字、ACCENT_CSS)。
// e88d2ca では、ここで全部のタブに薄い文字を書いていて、ACCENT_CSS (先に並ぶ、同じ詳細度) の、いまのタブの強調の色に勝っていた。
// ピルの帯の地は、文字色を薄く混ぜた色 (alpha.55 の試作 3 までは線の色。cyber は線の色が明るい水色で、選んでいない
// タブの薄い文字が読めなかった。オーナー「cyberのタブは可読性を改善してください」)。いまのタブの文字は ACCENT_CSS。
const TABS_CSS = (): string => `
.ric-tabs { display: flex; flex-direction: column; gap: var(--ric-space); inline-size: 100%; }
.ric-tabs__bar { display: flex; flex-wrap: wrap; box-shadow: inset 0 -1px var(--ric-color-border); }
.ric-tabs__tab { white-space: nowrap; }
.ric-tabs__tab:where(:not(.ric-tabs__tab--active)) { color: color-mix(in srgb, var(--ric-color-fg-muted) 70%, currentColor); }
.ric-tabs__tab:where(:hover:not(.ric-tabs__tab--active)) { color: var(--ric-color-fg); }
.ric-tabs__tab--active { font-weight: 600; box-shadow: inset 0 -2px; border-end-start-radius: 0; border-end-end-radius: 0; }
.ric-tabs__panel { flex: 1; min-block-size: 0; overflow: auto; }
.ric-tabs--pill .ric-tabs__bar { align-self: start; gap: 2px; padding: 2px; border-radius: calc(var(--ric-radius) + 2px); background: color-mix(in srgb, currentColor 10%, transparent); box-shadow: none; }
.ric-tabs--pill .ric-tabs__tab--active { box-shadow: none; border-radius: var(--ric-radius); }`;

// ── 浮かぶ面 (ダイアログ・メニュー・ポップオーバー・トースト・ツールチップ。FLOAT_CSS) ──
// 見た目は 1 つの規則。動きも 1 種 (薄く + 0.96 倍)。toast の横から入る動きと menu の縦に伸びる動きは無くした (オーナー決定)。
// 閉じた物は文書に残り、display: none で隠れる。開くと @starting-style から、閉じると display の transition (allow-discrete)
// で、動きの終わりまで見えてから隠れる (設計書 §85)。display を transition しないブラウザ (Firefox) では、閉じるとその場で
// 隠れる (§85.6)。toast は閉じた項目が自分の動きの終わりを待って外れる (toast.ts) ので、display を使わない。
// z-index (2.0.0-alpha.56): dialog (幕も)・menu・popover・tooltip は、開いた順に増える番号 (401 から) を、部品が inline に
// 書く (internal/layerStack.ts)。ここに書くのは、いつもそれより前に出る toast の 600 と、見た目を持たない menu・popover の
// 幕の 401 だけ。
// ダイアログ: 幅と高さは中身で決まる (上限と下限だけ。width を渡すと dialog.ts が inline で上書きする)。真ん中に置くのは、
// 左上を画面の真ん中にして自分の大きさの半分だけ戻す形 (inset: 0 + margin: auto + block-size: fit-content は、WebKit 26 で
// fit-content が効かず、画面の高さいっぱいに伸びた)。幅は max-content を上限で切る。
// 入りきらないときは、本文だけがスクロールし、見出しとボタンの行はいつも見える (2.0.0-alpha.60。前は全体がスクロールし、
// フッターへの初期フォーカスで下の端まで送られて、題名が見えなかった)。本文の箱を余白の上まで広げるのは、端にある入力欄の
// フォーカスの線がスクロールの箱で切れないようにするため。見える余白は変わらない。左右は、dialog の余白を子に持たせて広げる
// (負の margin で広げると、WebKit は、その分だけ dialog を横にスクロールできる物と数える)。
// とても低い窓 (320px まで。画面を 400% に拡大したときなど) は、見出しとボタンだけで埋まり、本文が 1 行も見えなくなるので、
// 全体がスクロールする。
// メニューとポップオーバーの幕は見た目を持たない要素 (pointer-events: none)。外側を押したら閉じる判定は floatingMenu.ts の pointerdown (2.0.0-alpha.12)。
// ツールチップは文字の色を地にする。その上の文字は、強調の地と同じ式で白か黒。位置は translate で、動きは scale (別のプロパティ)。
const FLOAT_CSS = (): string => `
.ric-dialog, .ric-menu, .ric-popover, .ric-toast__item, .ric-tooltip__popup {
  box-sizing: border-box;
  position: fixed;
  background: var(--ric-color-bg); color: var(--ric-color-fg);
  border: 1px solid var(--ric-color-border); border-radius: var(--ric-radius);
  box-shadow: var(--ric-shadow); -webkit-backdrop-filter: var(--ric-blur); backdrop-filter: var(--ric-blur);
  padding: var(--ric-space);
  transition: opacity var(--ric-duration) var(--ric-easing), scale var(--ric-duration) var(--ric-easing), display var(--ric-duration) allow-discrete;
}
.ric-dialog, .ric-dialog__overlay, .ric-menu__overlay, .ric-popover__overlay, .ric-menu, .ric-popover, .ric-tooltip__popup { display: none; opacity: 0; }
.ric-dialog, .ric-menu, .ric-popover, .ric-tooltip__popup, .ric-toast__item--out { scale: .96; }
.ric-dialog--open, .ric-menu--open, .ric-popover--open, .ric-tooltip__popup--open { display: grid; opacity: 1; scale: none; }
.ric-dialog__overlay--open, .ric-menu__overlay--open, .ric-popover__overlay--open { display: block; opacity: 1; }
.ric-toast__item--out { opacity: 0; }
@starting-style {
  .ric-dialog--open, .ric-menu--open, .ric-popover--open, .ric-tooltip__popup--open, .ric-toast__item { opacity: 0; scale: .96; }
  .ric-dialog__overlay--open { opacity: 0; }
}
.ric-dialog__overlay { position: fixed; inset: 0; background: rgb(0 0 0 / .3); transition: opacity var(--ric-duration) var(--ric-easing), display var(--ric-duration) allow-discrete; }
.ric-dialog {
  inset: 50% auto auto 50%; translate: -50% -50%; margin: 0;
  inline-size: max-content; min-inline-size: min(22em, 90vw); max-inline-size: min(60ch, 90vw);
  max-block-size: 90vh; overflow: auto; grid-template-rows: auto minmax(0, 1fr);
  gap: calc(var(--ric-space) * 2); padding: calc(var(--ric-space) * 2) 0;
}
.ric-dialog > * { padding-inline: calc(var(--ric-space) * 2); }
.ric-dialog__body { overflow: auto; margin-block: calc(var(--ric-space) * -1); padding-block: var(--ric-space); }
@media (max-height: 20em) { .ric-dialog { grid-template-rows: none; } .ric-dialog__body { overflow: visible; } }
.ric-dialog__header { display: flex; align-items: center; justify-content: space-between; gap: var(--ric-space); }
.ric-dialog__title { font-weight: 700; }
.ric-dialog__footer { display: flex; flex-wrap: wrap; justify-content: end; gap: var(--ric-space); }
.ric-menu__overlay, .ric-popover__overlay { position: fixed; inset: 0; z-index: 401; pointer-events: none; }
.ric-menu, .ric-popover { min-inline-size: 10em; padding: calc(var(--ric-space) / 2); overflow: auto; }
.ric-popover { padding: var(--ric-space) calc(var(--ric-space) * 2); }
.ric-toast { position: fixed; inset: auto 1.5em 1.5em auto; z-index: 600; display: grid; gap: var(--ric-space); justify-items: end; pointer-events: none; }
.ric-toast__item { position: static; display: flex; align-items: center; gap: var(--ric-space); max-inline-size: min(40ch, 90vw); padding-inline-start: calc(var(--ric-space) * 2); pointer-events: auto; }
.ric-toast__msg { flex: 1; line-height: 1.5; }
.ric-toast__item--success { border-inline-start: 3px solid var(--ric-color-success); }
.ric-toast__item--warning { border-inline-start: 3px solid var(--ric-color-warning); }
.ric-toast__item--error { border-inline-start: 3px solid var(--ric-color-danger); }
.ric-toast__item--info { border-inline-start: 3px solid var(--ric-color-accent); }
.ric-tooltip { display: inline-flex; }
.ric-tooltip__popup {
  inline-size: max-content; max-inline-size: 30ch; overflow-wrap: anywhere; pointer-events: none;
  font-size: .85em; padding: calc(var(--ric-space) / 2) var(--ric-space);
  background: var(--ric-color-fg); border-color: transparent; -webkit-backdrop-filter: none; backdrop-filter: none;
  color: color(from var(--ric-color-fg) xyz-d65 clamp(0, (.179 - y) * 999, .9505) clamp(0, (.179 - y) * 999, 1) clamp(0, (.179 - y) * 999, 1.089));
}
.ric-tooltip__popup--top, .ric-tooltip__popup--bottom { translate: -50% 0; }
.ric-tooltip__popup--left, .ric-tooltip__popup--right { translate: 0 -50%; }`;

// ── 浮かぶ面を描く入れ物 (PORTAL_CSS) ──
// portal (`<div data-ricdom-role="portal">`) は createApp がマウント先の直下に作る。空の間は display: none
// (マウント先が flex と gap を持つと、空の portal も 1 つの項目として gap を作った。パイロット第 3 号 App-H の報告 #1)。
// 浮かぶ部品を使うアプリでは portal に popover="manual" が付いて top layer に上がる (2.0.0-alpha.26、internal/topLayer.ts)。
// popover の UA スタイル (真ん中に置く・枠・余白・Canvas の色) を打ち消し、左上の幅 0・高さ 0 の箱にする。中身はどれも
// position: fixed。:where() で詳細度 0 (アプリが上書きできる)。color: inherit が無いと、中の文字が UA の CanvasText になる。
// Electron のドラッグ領域 (2.0.0-alpha.28、App-B): 枠なしウィンドウのタイトルバー (-webkit-app-region: drag) に重なった
// 浮かぶ面は押せないので、portal の子孫すべてに no-drag を付ける (継承されないプロパティなので子孫に書く)。
const PORTAL_CSS = (): string => `
[data-ricdom-role="portal"]:empty { display: none; }
:where([data-ricdom-role="portal"][popover]) { position: fixed; inset: 0 auto auto 0; inline-size: 0; block-size: 0; margin: 0; padding: 0; border: 0; overflow: visible; background: none; color: inherit; }
:where([data-ricdom-role="portal"]) * { -webkit-app-region: no-drag; }`;

// ── 開け閉めする物 (アコーディオン・調整パネルのフォルダ・折りたたみの箱。OPEN_CSS) ──
// 大きさは grid の 0fr ↔ 1fr で、JavaScript で測らない (2.0.0-alpha.53、設計書 §85)。3 つで 1 つの規則
// (設計書 §85.5 の問題点 4、CSS の共有)。閉じている間は visibility: hidden (動きのあいだは見える。visibility の transition は
// 途中を「見える」として扱う)。alpha.54 まで、アコーディオンとフォルダの閉じた本文は visibility を持たなかった (inert で
// 押せず読まれないのは同じ)。折りたたみの箱だけは、開いた状態で新しく作られたときも 0 から開く (@starting-style、alpha.53。§85.7)。
// 見出しの「開いている間の地」(alpha.54 に有った) は持たない (開閉は矢印の向きで分かる。オーナー決定)。
// フォルダの中の行は縦に並べる (アプリが足した行を order で並べ替えられるように flex にしておく)。
const OPEN_CSS = (): string => `
.ric-accordion { display: flex; flex-direction: column; overflow: hidden; }
.ric-accordion__item + .ric-accordion__item, .ric-tweak-folder { border-block-start: 1px solid var(--ric-color-border); }
.ric-accordion__header, .ric-tweak-folder__header { inline-size: 100%; justify-content: space-between; text-align: start; border-radius: 0; font-weight: 600; }
.ric-accordion__title { flex: 1; }
.ric-accordion__arrow, .ric-tweak-folder__arrow { margin-inline-start: auto; color: var(--ric-color-fg-muted); transition: rotate var(--ric-duration) var(--ric-easing); }
:is(.ric-accordion__header--open, .ric-tweak-folder__header--open) > .ric-icon { rotate: 180deg; }
.ric-accordion__body, .ric-tweak-folder__body, .ric-collapse-box { display: grid; grid-template: 0fr / 1fr; visibility: hidden; transition: grid-template-rows var(--ric-duration) var(--ric-easing), grid-template-columns var(--ric-duration) var(--ric-easing), visibility var(--ric-duration); }
.ric-collapse-box--horizontal { grid-template: 1fr / 0fr; }
.ric-collapse-box--both { grid-template-columns: 0fr; }
.ric-accordion__body--open, .ric-tweak-folder__body--open, .ric-collapse-box--open { grid-template: 1fr / 1fr; visibility: visible; }
@starting-style {
  .ric-collapse-box--open { grid-template-rows: 0fr; }
  .ric-collapse-box--open.ric-collapse-box--horizontal { grid-template: 1fr / 0fr; }
  .ric-collapse-box--open.ric-collapse-box--both { grid-template-columns: 0fr; }
}
.ric-accordion__body-inner, .ric-tweak-folder__body-inner, .ric-collapse-box__inner { min-block-size: 0; min-inline-size: 0; overflow: hidden; }
.ric-tweak-folder__body-inner { display: flex; flex-direction: column; }
.ric-accordion__body--open > .ric-accordion__body-inner { padding: var(--ric-space) calc(var(--ric-space) + (1lh - 1em) / 2); border-block-start: 1px solid var(--ric-color-border); }`;

// ── splitter とスクロール枠・調整パネル (PANE_CSS) ──
// splitter のたたむ・開くは、部品が style に書く幅 (flex-basis) の transition。たたんだ横は visibility: hidden (§85)。
// 仕切りの向きの規則は、直接の仕切りにだけ効かせる (外側の splitter の中の内側の splitter に漏れないよう >)。
// たたむボタンの大きさは、文字が 14px のとき 20 × 40px 以上 (指で押すため。alpha.55 は 15 × 27px だった)。
// たたむボタンは仕切りの真ん中 (仕切りが flex で中央に置く。absolute の静的な位置)。splitter に乗せたときだけ見える。
// スクロール枠はスクロールバーの色だけ (動きは inline の overflow と JS)。
// 調整パネル: 行は「名前 + 部品」。中の部品は小さく詰める: 中の --ric-space は、パネルに届いた --ric-space の半分 (2.0.0-alpha.57。
// alpha.56 までは .25em に固定で、テーマやまわりに書いた余白が中に届かなかった)。同じ要素の --ric-space からは半分を作れない
// (自分を参照する変数は無効になる) ので、パネルで半分の値を --ric-tweak-space に入れ、直接の子 (題・行・フォルダ) がそれを
// --ric-space にする。--ric-tweak-space は --ric-press と同じ、部品の中だけの変数 (アプリは書かない)。
// チェックボックスの行は、チェックボックスの文字が名前を兼ねるので、ほかの行の名前と同じ大きさと色にする (alpha.54 と同じ)。
const PANE_CSS = (): string => `
.ric-splitter__side { flex: none; transition: flex-basis var(--ric-duration) var(--ric-easing), visibility var(--ric-duration); }
.ric-splitter__side--collapsed { visibility: hidden; }
.ric-splitter__divider { flex: none; inline-size: .35em; block-size: .35em; align-self: stretch; position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; background: var(--ric-color-border); user-select: none; touch-action: none; transition: background var(--ric-duration); }
.ric-splitter--horizontal > .ric-splitter__divider { cursor: col-resize; block-size: auto; }
.ric-splitter--vertical > .ric-splitter__divider { cursor: row-resize; inline-size: auto; }
.ric-splitter--collapsed > .ric-splitter__divider { cursor: pointer; }
.ric-splitter__divider:where(:hover), .ric-splitter__divider--dragging { background: var(--ric-color-accent); }
.ric-splitter__toggle { position: absolute; padding: 1.25em 0; min-inline-size: 2.05em; border-radius: 9em; font-size: .7em; opacity: 0; transition: opacity var(--ric-duration), background-color calc(var(--ric-duration) / 2), color calc(var(--ric-duration) / 2); }
.ric-splitter--vertical > .ric-splitter__divider > .ric-splitter__toggle { padding: 0 1.25em; min-block-size: 2.05em; }
.ric-splitter:hover > .ric-splitter__divider > .ric-splitter__toggle, .ric-splitter__toggle:focus-visible { opacity: 1; }
.ric-scroll-pane { min-block-size: 0; scrollbar-width: thin; }
.ric-tweak-panel { display: flex; flex-direction: column; overflow: hidden; --ric-tweak-space: calc(var(--ric-space) / 2); line-height: 1.5; }
.ric-tweak-panel > * { --ric-space: var(--ric-tweak-space); }
.ric-tweak-panel__title { padding: calc(var(--ric-space) * 2) calc(var(--ric-space) * 3); font-weight: 700; border-block-end: 1px solid var(--ric-color-border); }
.ric-tweak-row { display: flex; align-items: center; gap: calc(var(--ric-space) * 2); margin: 0; border: 0; padding: var(--ric-space) calc(var(--ric-space) * 3); min-inline-size: 0; }
.ric-tweak-row__label { flex: none; inline-size: 6.5em; padding: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ric-tweak-row > :is(.ric-input, .ric-range, .ric-select, .ric-color, .ric-radiogroup, .ric-tweak-row__json) { flex: 1; min-inline-size: 0; }
.ric-tweak-row--radiobutton { align-items: start; }
.ric-tweak-row--checkbox .ric-checkbox { font-size: .85em; color: var(--ric-color-fg-muted); }
.ric-tweak-row__json { margin: 0; max-block-size: 6em; overflow: auto; white-space: pre-wrap; word-break: break-all; font: .8em ui-monospace, Consolas, monospace; color: var(--ric-color-fg-muted); }
.ric-tweak-folder__header { padding-inline: calc(var(--ric-space) * 3); }
.ric-tweak-folder__summary { flex: 1; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 400; color: var(--ric-color-fg-muted); }`;

// ── Markdown とコード (MD_CSS) ──
// 色は基本の色から作る (alpha.54 までのパレットごとの Markdown の色 8 個とコードの色 2 個はやめた)。リンクの色は ACCENT_CSS。
// Markdown エディタ (ricdom/md-editor の CSS もここ。CSS は 1 枚): 色を付けた写し (mirror) の上に、文字が透明な textarea を
// 重ねる。文字は -webkit-text-fill-color で透明にする (color を透明にすると、文字色から作る線とカーソルも消えるため)。
// 透明にするのは、写しがあるときだけ (:has。2.0.0-alpha.57)。写しを置かないとき (highlight: 'none' と、上限を超えた本文) は、
// ふつうの textarea に見える。このセレクタの強さは、アプリが `.ric-textarea { background: … }` を書いても写しを隠さないため
// (地が付くと、文字が透明なので何も見えなくなる)。地を transition しないのは、薄れていく間、下の写しが隠れるため。
// 写しと textarea の折り返しが 1px でもずれるとカーソルと表示が食い違うので、トークンの色分けは color・background・
// text-decoration・text-shadow・border-radius だけを使う (字の幅を変える font-weight などは使わない。太字は text-shadow の縁取り)。
// `.ric-md-editor` を flex の縦並びにするのは、textarea の下にできる行の隙間をなくすため (2.0.0-alpha.17、App-C 追報 4)。
// class と style は外の箱に付く (2.0.0-alpha.57) ので、箱の高さを決めたら textarea もそれに従う (flex: auto で伸び、min-block-size: 0 で
// 縮む。:where() にするのは、.ric-textarea--auto の下限の行数に負けるため)。写しの inset を書かないと、写しは箱の中身の
// 始まり = textarea と同じ所に置かれ、アプリが箱に付けた枠と余白でずれない。
// コードの中の余白 (> :is(code, .hljs)): highlight.js の配布テーマの `pre code.hljs { display: block; overflow-x: auto; padding: 1em }`
// に、読み込む順によらず勝つ強さが要る。.hljs の付いていない <code> にも同じ強さで効く (:is() の強さは、並べた中のいちばん強い物)。
const MD_CSS = (): string => `
.ric-md-pre { line-height: 1.7; overflow-wrap: anywhere; }
.ric-md-pre > * { margin-block: 0; }
.ric-md-pre > * + * { margin-block-start: .7em; }
.ric-md-pre :is(h1, h2, h3) { line-height: 1.3; }
.ric-md-pre__h1 { font-size: 1.6em; }
.ric-md-pre__h2 { font-size: 1.3em; }
.ric-md-pre__h3 { font-size: 1.1em; }
.ric-md-pre :is(ul, ol) { padding-inline-start: 1.5em; }
.ric-md-pre__quote { margin-inline: 0; padding-inline-start: 1em; border-inline-start: 3px solid var(--ric-color-border); color: var(--ric-color-fg-muted); }
.ric-md-pre__quote > * { margin: 0; }
.ric-md-pre__code, .ric-md-pre__fence, .ric-code-pre { font-family: ui-monospace, Consolas, monospace; font-size: .9em; background: color-mix(in srgb, currentColor 8%, transparent); border-radius: calc(var(--ric-radius) / 2); }
.ric-md-pre__code { padding: .1em .35em; }
.ric-md-pre__fence, .ric-code-pre { box-sizing: border-box; margin: 0; padding: var(--ric-space) calc(var(--ric-space) * 2); overflow-x: auto; white-space: pre; line-height: 1.6; }
:is(.ric-md-pre__fence, .ric-code-pre) > :is(code, .hljs) { display: block; font: inherit; background: none; padding: 0; overflow: visible; }
.ric-md-pre__img { max-inline-size: 100%; block-size: auto; }
.ric-md-pre__table { border-collapse: collapse; }
.ric-md-pre__th, .ric-md-pre__td { padding: calc(var(--ric-space) / 2) var(--ric-space); border-block-end: 1px solid var(--ric-color-border); text-align: start; }
.ric-md-editor { position: relative; display: flex; flex-direction: column; }
.ric-md-editor__mirror { position: absolute; margin: 0; overflow: hidden; pointer-events: none; border-radius: var(--ric-radius); background: var(--ric-color-control); }
:where(.ric-md-editor__input) { min-block-size: 0; }
.ric-md-editor__input { flex: auto; position: relative; z-index: 1; }
.ric-md-editor .ric-md-editor__input.ric-textarea:has(+ .ric-md-editor__mirror) { background: none; -webkit-text-fill-color: transparent; transition-property: border-color; }
.ric-md-editor__input:disabled + .ric-md-editor__mirror { opacity: .45; }
.ric-md-editor .ric-md-editor__input::placeholder { -webkit-text-fill-color: currentColor; }
.ric-md-code, .ric-md-fence { font: inherit; background: color-mix(in srgb, currentColor 8%, transparent); border-radius: 2px; }
.ric-md-marker, .ric-md-url, .ric-md-quote, .ric-md-meta, .ric-md-hr, .ric-md-fence-marker, .ric-md-strike { color: var(--ric-color-fg-muted); }
.ric-md-strong, .ric-md-em { color: color-mix(in oklab, var(--ric-color-warning), currentColor 30%); }
.ric-md-strong { text-shadow: 0 0 .6px currentColor; }
.ric-md-strike { text-decoration: line-through; }`;

// ── OS の設定 (MOTION_CSS) ──
// 動きを減らす (2.0.0-alpha.53、設計書 §85): 動きの時間 --ric-duration を 0 にする。部品の動きはすべてこの変数を使う。
// `*` に !important で書くのは、テーマが要素の style 属性に書いた値にも勝つため。押したときの 1px は時間を持たないので、
// この設定に関係しない。
// 終わりの無い動き (回るアイコン、終わりの分からない進み具合) は止め、止まっていても処理中と分かる形にする
// (2.0.0-alpha.55、オーナー「明滅への置き換えには慎重です。静止状態でも処理中であることが分かる表現を検討してください。」。
// e88d2ca では濃さを変え続けていた):
//   - 終わりの分からない進み具合: 棒全体に斜めの縞。割合を表す塗りではないことが、止まっていても分かる
//   - 回るアイコン: 回転を止め、輪の向きに濃さを変える (mask。回っている途中を写した形。どのアイコンでも同じに効く)
// 読み上げ (role・aria-busy・aria-label) は変えない。
// 強制カラー (ハイコントラスト) では色が OS の色に置き換わるので、選択中の物は枠の色で示す。
const MOTION_CSS = (): string => `
@media (prefers-reduced-motion: reduce) {
  * { --ric-duration: 0s !important; }
  .ric-icon--spin, .ric-progress__track--indeterminate > .ric-progress__fill { animation: none; }
  .ric-icon--spin { mask-image: conic-gradient(rgb(0 0 0 / .25), #000); }
  .ric-progress__track--indeterminate > .ric-progress__fill { inline-size: 100%; background: repeating-linear-gradient(-45deg, var(--ric-color-accent) 0 .35em, color-mix(in srgb, var(--ric-color-accent) 35%, transparent) 0 .7em); }
}
@media (forced-colors: active) { .ric-button--primary, .ric-tabs__tab--active { border-color: Highlight; } }`;

/**
 * ricdom/ui の CSS 1 枚分の文字列を組み立てる。
 * `injectStyles()` (実行時注入) と `dist/ricdom-ui.css` 生成スクリプト
 * (`scripts/build-css.mjs`) の両方から、同じ関数を単一ソースとして使う。
 */
export const buildStylesheet = (): string =>
  [VARS_CSS, THEME_CSS, CONTROL_CSS, ACCENT_CSS, HOVER_CSS, PRESS_CSS, SELECT_CSS, CHOICE_CSS, LAYOUT_CSS, TABS_CSS, FLOAT_CSS, PORTAL_CSS, OPEN_CSS, PANE_CSS, MD_CSS, MOTION_CSS]
    .map((css) => css())
    .join('\n');
