# RicDOM v1 と ricdom v2 の違い (2.0.0-alpha.61 時点)

> v1 = [miyoshi-tec/RicDOM-v1](https://github.com/miyoshi-tec/RicDOM-v1) (v0.4.6、保守モード)、v2 = このリポジトリ (2.0.0-alpha)。v1 から移る人のための移行ガイドです。v2 の詳しい仕様は [SPEC.md](SPEC.md) (英語) にあります。

## いちばん大きな違い: 覚える規則が少ない

v2 は、書き方を少ない規則にそろえてきました。人も AI も、覚える規則は次の 4 つです。

1. **呼び方は 1 つ。** HTML のタグ、`ricdom/ui` の部品、自分で作った部品、状態を持つ部品は、どれも `f(props?, ...children)` と呼びます。props は省略できます。中身は引数で渡します (`uiIcon` と `bind…` は、props の前に 1 つ渡します。アイコンのデータか、state とそのキーです)。
2. **state に代入すると、描き直す。** `s.count += 1`、`s.user.name = 'x'`、`s.items.push(x)`。追いかけるのは `s.x = …` と `s.x.y = …` までで、配列もオブジェクトと同じです (2.0.0-alpha.47 から。前は配列の中を追いかけませんでした)。もっと深い所 (`s.items[0].done`) は、新しいオブジェクトを代入します (`s.items[0] = { ...s.items[0], done: true }`)。
3. **部品の使い方は、名前でわかる。** `ui…` は render で呼ぶ関数。`create…` (ダイアログ・メニュー・ポップオーバー・トースト・テーマ) は state の 1 段目に置き、画面に場所が無いので render では呼ばない。`createUi…` (タブ・スプリッターなど) は state の 1 段目に置き、render の出したい場所で呼ぶ (`s.tabs()`) (2.0.0-alpha.48 から)。ダイアログ・メニュー・ポップオーバーは、自分のボタンから開く (`s.dlg.open = true`、`s.menu.openAt(ボタン)`)。指定は、ふつうのオブジェクトのプロパティと同じように読み書きします (`s.dlg.open = true` で開き、`s.dlg.open` で読む)。部品が自分で変える値 (`open`・`value`・`size`・`openFolders`) は、変わると `onXChange(next, detail)` で知らせます。
4. **テーマも、状態を持つ部品。** state に `createTheme({ palette: 'light' })` を置き、`s.theme.palette = 'dark'` で変えます。そのアプリのマウント先と、ダイアログやメニューに当たります。

```js
const { createApp } = ricdom;
const { bindSelect, createDialog, createTheme, uiButton, uiRow } = ricdomUI;

createApp('#app', {
  theme: createTheme({ palette: 'light' }),
  dlg: createDialog({ title: '設定' }, '本文'),
}, (s) => uiRow(
  bindSelect(s.theme, 'palette', { options: ['light', 'dark'] }), // bind… は部品の指定にも使える
  uiButton({ onclick: () => { s.dlg.open = true; } }, '開く'),
)); // dlg は create… の部品なので、画面に場所が無い。render では呼ばない
```

v1 で覚える必要があったことと、v2 でそれに当たるもの:

| v1 で覚えていたこと | v2 |
|---|---|
| 部品ごとに違う操作 (`open()`・`close()`・`is_open()`、`default_open`、`bind_tabs` など) | 指定の読み書きだけ。`bind…` も部品の指定にそのまま使える |
| state に置くと `__notify` が暗黙に注入される。置く場所を間違えると黙って動かない | 置く場所は同じ (state の 1 段目)。置き忘れ・置き間違い・指定の名前の書き間違いは、エラーや警告で知らせる |
| テーマは `create_ui_page` の役目。page を通らない場所 (`css_for` の島) では portal 系が使えない | テーマも部品。page 部品は無く、portal はアプリごとにある |
| テーマの変数を作る・書き出す関数 (`create_theme`・`export_theme` など) | 選んだテーマは state にある。保存するなら `{ ...s.theme }` を書き出す |
| 使う部品の CSS を選んで入れる (`css_for`) | CSS は 1 枚 (`ricdom-ui.css`) |
| `ctx`・`render` を state に書く・snake_case など、v1 独自の書き方 | 普通の関数呼び出しと camelCase。TypeScript の型が付く |

v2 の途中の版で一度増えて、また減ったものもあります (alpha.44 以前を使っていた人向け)。`app.use()` と `setup` (alpha.45 で削除。state の 1 段目に置く)、`s.x.props` (alpha.46 で削除。`s.x.open` のように読む)、`render` の中で `applyTheme` を呼ぶ書き方 (alpha.46。state に `createTheme` を置く) です。

AI 向けの文書 ([llms-full.txt](https://miyoshi-tec.github.io/ricdom/llms-full.txt)) も、この規則で書いています。

## 基盤・配布

| 観点 | v1 | v2 |
|---|---|---|
| 実装言語 | JavaScript (CommonJS) | **TypeScript** (利用者はビルド不要のまま) |
| 型定義 | なし | **同梱** (タグから属性の型を導出、render 内の `s` も型付き) |
| 命名 | snake_case、`create_RicDOM`、子要素は `ctx` | **camelCase**、`createApp`、子要素は**引数** (`uiButton({ variant: 'primary' }, '保存')`)。素のオブジェクトで書くノードでは `children` |
| モジュール形式 | CommonJS + グローバル min.js | **ESM / CJS / IIFE** (`exports` マップ) |
| 配布 | docs/ の min.js を手でコピー、npm 未公開 | **npm + jsDelivr** (`<script>` 1 行 / `import` 1 行)、サブパス `ricdom` / `ricdom/ui` / `ricdom/ui.css` / `ricdom/icons` / `ricdom/md-editor` |
| LZ 自己展開版 | あり (CSP で unsafe-eval 必要) | 本体には含めない (独立したツール `ricdom-lz` として継続) |
| ライセンス | PolyForm Noncommercial + Internal Use (v0.4.0〜) | **MIT** |
| コアの大きさ | 10.4KB min | 12.6KB min / **5.3KB gzip** |
| docs | 日本語のみ | **英語が主** (SPEC と GUIDE は英語のみ、README と TUTORIAL は英・日) + AI 向けの `llms.txt` / `llms-full.txt` (型から生成) |
| テスト | node:test + jsdom (1,023 件) | **Vitest 約 1,800 件 + Playwright の実ブラウザ約 840 件** (Chromium・Firefox・WebKit)、GitHub Actions CI |

## コア API

| 観点 | v1 | v2 |
|---|---|---|
| 生成 | `create_RicDOM(target, { …state, render })` | **`createApp(target, state, render, { portalTo? })`** (render を分けたので、`s` の型が state から決まる) |
| target が見つからないとき | 20 秒ポーリング | **`DOMContentLoaded` を 1 回待つ**。それでも無ければ console.error と NOOP |
| 複数インスタンスの state 共有 | あり (同じ state を渡すと共有) | **データだけ** (同じオブジェクトを渡すと値は共有されるが、再描画されるのは代入したアプリだけ) |
| リアクティビティ | 浅い Proxy (1 段目と 2 段目)、深い代入は無警告 | 浅い Proxy (同じ)。深い代入も無警告 (alpha.11〜48 は開発用のビルドで警告していたが、alpha.49 で廃止)。代入した物がそのまま入る |
| 元の state の直接変更 | 反応しない | 反応しない (SPEC に FACT として明記) |
| diff 対象外の島 | `ctx` を省略した要素 | **`island: true`** の明示フラグ (子の省略は空要素) |
| `{}` ノード | 不可視 | **`tag` は型の上で必須** (実行時に無ければ console.error + 不可視) |
| `style` | string / object / array | **object** (string も受け付けて object に直す。開発用のビルドは object を勧める知らせを 1 回出す)。array は無い |
| `class` | string / array | **string / array / `Record<string, boolean>`** (v1 の 2 形はそのまま動く) |
| 編集中ガード | ui_tweak の number 行だけ部品側で実装 | **コアの規則**: フォーカス中の input/textarea/select に `value` を入れ直さない |
| select の value と option の順 | v0.3.38 でコア修正 | 同じ (継承) |
| スケジューラ | rAF + 200ms バックストップ (v0.3.36〜) | 同じ (継承) |
| `render_now` / `next_render` | あり | **`renderNow()` / `nextRender()`** (契約は同じ) |
| エラー時 | `NOOP_PROXY` (型は `any` 相当) | **型付きの NOOP App** |
| 安定セレクタ | `data-ric-role` | **クラス名** (`.ric-button`、`.ric-dialog__title` など。一覧は SPEC §11) |
| 実行時の文 | 日本語 | **英語**、先頭は `ricdom: ` (alpha.46) |

## 部品・スタイル

| 観点 | v1 | v2 |
|---|---|---|
| 状態を持つ部品 | `s.x = create_ui_x()` で `__notify` を**暗黙注入** (置く場所を誤ると黙って動かない) | **state の 1 段目に置く** (`{ dlg: createDialog({ title: '設定' }, '本文') }`)。置き場所は v1 と同じ。置いていない部品、1 段目より深い部品、render の中で作った部品は console.error で知らせ、何も描かない。キーに別の値を代入する・`delete`・`app.unmount()` で片付く |
| 部品の操作 | 部品ごとのメソッドと props (`open()`・`close()`・`default_open` など) | **指定の読み書き**: `s.dlg.open = true`、`s.tabs.value = 'b'`、`s.dlg.open` で読む。1 回きりの操作だけがメソッド (`s.toast.show(…)`・`s.menu.openAt(…)`)。指定の名前の書き間違いは開発用のビルドで警告 |
| 部品の今の値 | 部品ごとに違う | 部品が自分で変える値 (`open`・`value`・`size`・`openFolders`) は作った時から既定の値で入っていて、変わると `onXChange(next, { reason })` で知らせる。`value: (s) => s.tab` と関数で渡すと、アプリの state が決める |
| 状態を持たない部品 | `ui_button(...)` など | `uiButton(...)` など (純粋関数) |
| portal (popup・menu/dialog/toast/tooltip) | `create_ui_page` の render が出す (**page 必須**、`css_for` の島では不可) | **アプリごとの portal** (page 部品なし)。`portalTo` で好きな要素へ |
| CSS 配布 | 使うクラスだけを集めて入れる (通らないマウントは**無装飾**)、`css_for` の 3 点セット | **1 枚の `ricdom-ui.css`** (`<link>` か `injectStyles()`)。無装飾になる場所が無い |
| テーマ | `create_ui_page({theme})` / `make_css_vars` / `create_theme` / `export_theme` | **state に置く部品 `createTheme({ palette, style })`** (alpha.46。alpha.55 で `density`・`fontSize`・`vars` を無くした)。アプリのマウント先と、そのダイアログ・メニュー・トースト・ツールチップに当たる (`portalTo` の中も)。`document.body` には触らないので、1 ページに別のテーマのアプリが並べられる。外すと、マウント先は当てる前の状態に戻る。アプリの外の要素には `applyTheme(el, { palette, … })`。`export_theme` に当たる物は無い (選択は state にあり、`{ ...s.theme }` で取れる)。変数は alpha.55 で 15 個に減らした (基本の色 `--ric-color-fg` などの名前は v1 と同じ。v1 の `--ric-gap-md` などは無い。SPEC.md §8)。密度 (v1 の `comfortable` / `compact` / `tight`) と文字の大きさの組は無い。部品の大きさは文字の大きさと余白 `--ric-space` で決まり、`style: { fontSize: '.85em', '--ric-space': '.25em' }` のように CSS で変える。`glass` / `glass-dark` (フロストガラス) と、OS の明暗に従う `auto` は v2 だけ |
| page 部品 | `create_ui_page` (テーマ + CSS 注入 + portal の要 + `.ric-page` への bg/fg/font-size の塗り + `padding` / `overflow: hidden` / `box-sizing: border-box`) | **廃止** (役目は `createTheme` / CSS 1 枚 / アプリごとの portal に分けた)。テーマを当てた要素に **bg/fg だけ**を塗る (alpha.54 までは font-size も)。`padding` / `overflow` / `box-sizing` は塗らない (下記「page の補足」) |
| panel (状態を持つ) | `create_ui_panel` (自分に theme/density/font_size を当てる) | **廃止**。状態を持たない **`uiPanel`** (背景・枠・余白だけ)。別のテーマの島がほしいときは、別のアプリとしてマウントし、その state に `createTheme` を置く |
| a11y | 意図的に最小 (inline_menu に ARIA なし、dialog に focus trap なし) | **APG 準拠**: dialog = focus trap + `inert` + Esc で戻る、menu = 矢印キー、tabs = roving tabindex、splitter = 矢印キーで大きさを変える、toast = `aria-live` |
| popup | `create_ui_popup` (label / icon / menu の形が混在、`open_at`) | **`createMenu` = メニュー専用** (`openAt` を継承) + **`createPopover`** (中身を自由に入れるパネル)。 どちらも画面に場所が無く、自分のボタンから `openAt(ボタン)` で開く (開くボタン `trigger` は alpha.48 で廃止。メニューのボタンには `aria-haspopup="menu"` と `aria-expanded` を自分で付ける) |
| 外側クリック検知 | `watch_outside_click(el, handler)` | **廃止**。`document.addEventListener('pointerdown', (ev) => { if (!el.contains(ev.target)) handler(ev); })` と直接書く (`createMenu` / `createPopover` は自分で閉じる)。再検討の条件: 2 つ以上のアプリから専用の関数の要望があったとき |
| tabs | `ui_tabs` は**純関数** (`bind_tabs` で外から制御) | **`createUiTabs` は状態を持つ部品** (state の 1 段目に置く。v1 の `ui_tabs` をそのまま呼ぶコードは動かない)。`value` を渡さなければ部品が持つ。アプリの state に合わせるなら `value: (s) => s.tab` と `onValueChange`。全部の item に `children` が無ければパネルを描かない (セグメントコントロールとして使える)。`bind_tabs` に当たる物は要らない |
| layout の `gap` | `ui_row({gap})` | `uiRow` / `uiCol` / `uiGrid` の `gap` (数値は px) |
| `focus_when` | 条件が立ち上がったら ref 先へフォーカス | **専用の部品は無い** (alpha.2〜47 の `createFocusWhen` は alpha.48 で廃止)。状態を変えるアクションの中で `app.renderNow(); app.refs.get('name')?.focus()`。ダイアログの中の欄は `autofocus: true` |
| tweak パネル | `create_ui_tweak_panel` + `ui_tweak_row` + folder | **`createUiTweakPanel` 1 つ** (`data` / `keys` / `rows` の 3 段)。開いているフォルダは `openFolders` |
| 排他制御 | モジュール単位の登録 (削除なし) | **アプリ単位**、片付けると解除 |
| アニメの終わり待ち | `animationend` のみ | **待たない** (alpha.53〜)。閉じた dialog・menu・popover・tooltip・collapseBox と、たたんだ splitter の側は文書に残り (tooltip のほかは `inert`)、隠すのはブラウザ (CSS の transition)。toast だけ、その要素自身の動き (`getAnimations()`) が終わってから外す。保険のタイマーは無い (alpha.52 までは `animationend` / `transitionend` + 700ms の保険)。OS の「動きを減らす」は部品の CSS に入っていて、アプリは何も書かない。閉じた部品の中身は、初めて開いたときに作り、閉じている間は中身の関数を呼ばず、閉じたときのまま残る (alpha.53〜) |
| アイコン | docs/icons/icons.json + ピッカー + `ricdom-icon` CLI | **`ricdom/icons`** の named export (使う物だけが入る) + `svgToDescriptor` + CLI。descriptor の形 `{ v?, s?, p }` は同じ |
| スクロールバーの既定 | `.ric-page` / `.ric-page *` の中 (v0.4.2〜) | `[data-ricdom-theme]` / `[data-ricdom-theme] *` の中。**既定の値は v0.4.2 以降の v1 と同じ**で、変わったのは範囲だけ。v0.4.1 以前の v1 から移るアプリは、既定の値も変わって見える (v0.4.1 までは常に透明で、hover だけアクセント色) |

## 移行の目安

| 領域 | 作業 |
|---|---|
| 素のノード (`ctx` → `children`、snake_case → camelCase、style を object に) | **機械変換できる** (ただし取りこぼす形がある。下記「機械変換」) |
| `ui_xxx(...)` の呼び出し | `uiXxx(props, ...children)` に。中身は引数で渡す |
| `s.x = create_ui_x()` → `s.x = createX(props, ...children)` | 置き場所は同じ。部品のメソッド (`open()` など) は、指定の代入 (`s.x.open = true`) に書き換える (手作業) |
| `create_ui_page` の除去 → state に `createTheme(…)` + CSS `<link>` | 手作業 (単純)。`.ric-page` の padding / overflow / box-sizing は自分の CSS で補う (下記) |
| portal 系 (popup・menu/dialog/toast/tooltip) の props | 手作業 (API が変わった) |
| アイコンの descriptor | そのまま |

## 移行の落とし穴 (パイロット移行のフィードバックより)

対応表は「何が変わったか」を短く伝えるものですが、手を動かすと表の 1 行では気づけない落とし穴があります。パイロット移行 (Electron 3 アプリの同時移行を含む) で実際に踏んだものを、再現の手順ごと残します。

### `createApp` を呼ぶ位置: render が参照する `const` より後に書くと TDZ で落ちる

`createApp` は**呼び出しの最中に**、同期で最初の描画をします ([SPEC.md §5](SPEC.md))。render 関数が参照する普通の `const` が、`createApp(...)` の行より**後ろ**で宣言されていると、最初の描画の時点ではまだ初期化されていません。TDZ (temporal dead zone) の `ReferenceError` で止まります。

```js
// ❌ ReferenceError: Cannot access 'CONFIG' before initialization.
const app = createApp('#app', {}, () => uiText(CONFIG.title));
const CONFIG = { title: '設定' };
```

`CONFIG` の宣言を `createApp(...)` より前に移します。v1 で `handle.render = render` を「依存物を全部そろえてから最後に」代入していたコードがこの罠を踏まなかったのは、render が代入されるまで呼ばれなかったからです。同じ理由で、部品の `on…Change` のように**あとで**呼ばれる関数は `createApp` が返した `app` を使えますが、描画の最中に呼ばれる関数 (関数で渡した指定や中身、`render`) は、引数の `s` を使います。

### E2E テストの落とし穴: dialog の最初のフォーカス + 編集中ガード

dialog は開くと、本文の最初の操作できる要素にフォーカスを移します (SPEC.md §10.3.1c)。本文の先頭が `textarea` / `input` / `select` の dialog では、開いた直後からその要素にフォーカスがあり、コアの編集中ガードが効いています。ここで「本文を state から書き戻すボタン」を E2E で確かめようとすると、JS の `el.click()` は (実際のマウス操作と違って) フォーカスを動かさないので、本文の要素はフォーカスされたままで、書き戻しが反映されないように見えます。実際のマウス操作ならボタンにフォーカスが移るので、この問題は起きません。テストを `btn.focus()` してから `btn.click()` に直します。

### page の補足: テーマが塗るのは bg/fg だけ

テーマを当てた要素 (`createTheme` ならアプリのマウント先) に塗られるのは `background` / `color` の 2 つだけです (alpha.54 までは `font-size` も 14px に塗っていました。alpha.55 からはページの文字の大きさを受け継ぎます)。v1 の `.ric-page` が持っていた `padding: var(--ric-gap-md)` / `overflow: hidden` / `box-sizing: border-box` は塗りません。マウント先は、ページ全体とは限らないからです。マウント先の外 (body の余白など) も塗りません。ページ全体を塗りたいときは、マウント先を画面いっぱいにします。旧 `.ric-page` と同じ見た目が必要なら、自分の CSS で補います。

```css
#app {
  min-height: 100vh;
  box-sizing: border-box;
  padding: calc(var(--ric-space) * 2);
  overflow: hidden;
}
```

### LZ 自己展開ツールなど「関数スコープで eval する」ローダとの組み合わせ (alpha.10 で解決)

自己展開ツールは、復元したコードを `(()=>{ eval(s) })()` のように**関数スコープの中で eval する**ことが多いです。トップレベルの `var` でグローバルを作るファイルは、関数スコープの中で eval すると `window` に出ません。`<script>` で読む ricdom のファイル (`dist/*.iife.js` と `*.iife.min.js`) は `var` を使わず、`globalThis` に `ricdom`・`ricdomUI`・`ricdomMdEditor` を代入するので、eval のされ方に関わらずグローバルに出ます。

### 単一ファイル配布 (CSS をインラインで埋め込む) の CSS 読み込み検知 (alpha.10 で解決)

`ricdomUI` は CSS が読み込まれていないと `console.warn` で知らせます。alpha.9 までは `<link href="...ricdom-ui.css">` と `injectStyles()` しか見ていなかったので、CSS を `<style>` に直接埋め込む単一ファイル配布で、誤って警告していました。alpha.10 から `document.styleSheets` に `.ric-button` の規則があるかを見るので、この形でも警告は出ません。

### 機械変換: `s/\bctx:/children:/` が取りこぼす形

素のオブジェクトで書いたノードの `ctx` → `children` の一括置換は、素朴な正規表現 `s/\bctx:/children:/` だと次の 2 形を取りこぼします。**壊れ方が静か**です: 例外は出ず、その節の子要素が黙って消えます。

1. **短縮記法**: `{ style, ctx }` は `{ style: style, ctx: ctx }` の意味で、`ctx:` という文字列が無い。
2. **後からの代入**: `node.ctx = [...]`。

`ui_xxx({ ctx: [...] })` のように部品に `ctx` で中身を渡していた所は、`children` ではなく**引数**に書き換えます (`uiCol({ gap: 8 }, a, b)`)。v2 の部品は、中身を `children` という指定では受けません。

変換をかける前に、`ctx` というキーを使うが ricdom の木ではない層 (canvas の `CanvasRenderingContext2D` を `ctx` と呼ぶ描画コードなど) が同じアプリに無いかを確かめます。あれば、**リポジトリ全体に変換をかけず**、v1 の API を呼んでいるファイルだけを列挙して変換します。別のプロジェクトから取り込んだ (vendoring した) v1 形のノード生成器も対象外にし、その出力が自分の木に入る境界 1 か所 (アダプタ) で `ctx` → `children` を変換します。取り込み元が v2 に移ったら、その変換は外します。

置換スクリプトは「何件置換したか」を必ず出力して確かめます。heredoc 経由で渡した正規表現から `\b` のエスケープが剥がれ、置換が 0 件のまま素通りした実例があります。

### `tag` 必須

v1 は `tag` を省略すると `div` として扱っていましたが、v2 では **`tag` が型の上で必須**です (実行時に無ければ `console.error` + 不可視)。TypeScript なら型エラーで気づけますが、JS のまま移行している場合は実行時まで気づけません。変換したファイルで `tag` を持たないオブジェクトリテラルを別に探し、`tag: 'div'` を補います。タグの関数 (`tags.div(...)`) で書けば、この問題は起きません。

### 部品に渡す props の名前も snake_case → camelCase

識別子 (`ui_md_pre` → `uiMdPre`) を変換しても、**部品に渡す props の名前**が snake_case のまま残りやすいです: `transform_text` / `transform_image_src` (`uiMdPre`)、`default_open`、`stroke_width` (`uiIcon`) など。

- `create…` の部品は、開発用のビルドで、知らない名前を正しい名前の一覧付きで警告します (alpha.43〜)。
- `ui…` の部品は、知らない props を要素の属性としてそのまま渡します。綴りが違っても型エラー (JS のまま移行した場合) も警告も出ず、**機能が黙って効かなくなります**。開発用のビルドが知らせるのは、関数の値が属性になったとき、`className`・`htmlFor`・`onClick` のような React の名前、単位の要る所に数を書いた `style` だけです。

変換スクリプトの識別子の一覧に、各部品の props の名前 (`dist/ui.d.ts` の `*Props`) を含めます。

### CSS 1 枚は、アプリの CSS より前に読む

v1 の `css_for(...)` は入れる部品の系統を選べたので、input / textarea / button / select の CSS を要求していないアプリでは、アプリの CSS と衝突する相手がありませんでした。v2 の `ricdom-ui.css` は**いつも**それらの基底 (`.ric-textarea { font: inherit }`、`.ric-select { inline-size: 100% }`、各コントロールの `font-size` と色) を含み、詳細度はクラス 1 つで `@layer` もありません。`<link>` をアプリの CSS の**後**に置くと、同じ詳細度のアプリの規則が後勝ちで潰されます (あるパイロットでは 15 か所の見た目が v1 と違っていました)。**`ricdom-ui.css` の `<link>` はアプリの CSS より前に**置きます。`injectStyles()` は呼んだ時点で `<head>` の末尾に `<style>` を足すので、アプリの CSS より前に呼びます。

### 進め方: まず v1 への依存を 1 ファイル (アダプタ) に寄せる

パイロット移行はどれも、最初にアプリ全体を書き換えず、**v1 の API 呼び出しを 1 つのアダプタのファイルに集めてから**移行に入りました。アプリ本体はアダプタが export する薄い関数だけを呼ぶ形にしておき、機械変換をアダプタ 1 ファイルに絞ることで、上の「`ctx` だが ricdom ではない層」のような誤爆を防げます。
