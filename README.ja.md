# ricdom

[![CI](https://github.com/miyoshi-tec/ricdom/actions/workflows/ci.yml/badge.svg)](https://github.com/miyoshi-tec/ricdom/actions/workflows/ci.yml)
[![npm (alpha)](https://img.shields.io/npm/v/ricdom/alpha?label=npm)](https://www.npmjs.com/package/ricdom)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**普通の関数とオブジェクトで UI を組み立てる。state に代入する。実 DOM が更新される。**

- **呼び方は 1 つだけ。** JSX もテンプレートコンパイラも専用構文も不要。HTML のタグも、`ricdom/ui` の
  部品も、自作の部品も、どれも `f(props, ...children)` の形で呼び、普通のオブジェクト
  (`{ tag: 'div', children: [...] }`) を返します。TypeScript で書けば型チェックと補完が効き、
  素の JavaScript でもそのまま動きます。
- **代入するだけで画面が更新される。** `app.count += 1` で再描画されます。ストアもリデューサも
  手書きの購読も不要です。
- **あなたのアプリにビルドは不要。** `<script>` 1 本、または `import` 1 本で動きます。ricdom 自身は
  TypeScript で書いていますが、使う側は JavaScript のままで構いません。

**[動いているところを見る](https://miyoshi-tec.github.io/ricdom/?lang=ja)**: [部品ごとのサンプル 18 本](https://miyoshi-tec.github.io/ricdom/examples/index.html?lang=ja) と
[テーマ 7 種](https://miyoshi-tec.github.io/ricdom/examples/08-themes.html?lang=ja)。

English version: [README.md](README.md)

**どこから始めるか**

- **自分の HTML で試す** → すぐ下の [Quick start](#quick-start)。
- **既存のアプリに組み込む** → ガイドの [Which way to load ricdom](docs/GUIDE.md#which-way-to-load-ricdom) (英語)。
  そのあとで [最初に知っておく 2 つの規則](#最初に知っておく-2-つの規則)。
- **AI にアプリを作らせる** → [サイト](https://miyoshi-tec.github.io/ricdom/#ai)で指示文をコピーするか、
  <https://miyoshi-tec.github.io/ricdom/llms.txt> と、作りたいアプリの説明を渡してください。規則、全部の部品、
  完成したアプリ 2 つが入っていて、AI が 1 回で読み切れる長さです (英語)。
  [llms-full.txt](https://miyoshi-tec.github.io/ricdom/llms-full.txt) には全部の指定もありますが、途中までしか
  読まない AI が多くあります。どちらの URL も、いつも最新の版です。版を固定した文書は
  <https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/llms.txt> にあります。
- **RicDOM v1 のアプリを移行する** → v2 は v1 とソース互換ではありません。v1 と違う点は
  [ガイド](docs/GUIDE.md) (英語) の該当する章に書いてあり、変更の全部は [CHANGELOG.md](CHANGELOG.md) にあります。
  v1 と v2 を並べた比較は [docs/V1_VS_V2.ja.md](docs/V1_VS_V2.ja.md) にあります。

## Quick start

下の内容を `.html` ファイルとして保存し、ブラウザで開いてください。カウンターが表示され、
**+** を押すと `0` が `1` になります。インストールもビルドも要りません。

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Counter</title>
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom.iife.js"></script>
<script>
  const { button, div, output } = ricdom.tags;

  ricdom.createApp('#app', { count: 0 }, (s) => div(
    button({ onclick: () => { s.count -= 1; } }, '-'),
    output(s.count),
    button({ onclick: () => { s.count += 1; } }, '+'),
  ));
</script>
```

`ricdom/ui` (部品とテーマ) は、スクリプトとスタイルシートを 1 本ずつ足して使います。

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hello</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom-ui.css">
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom.iife.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom-ui.iife.js"></script>
<script>
  const { bindInput, createDialog, createTheme, uiButton, uiRow } = ricdomUI;

  ricdom.createApp('#app', {
    theme: createTheme({ palette: 'light' }), // ほかに dark, teal, cyber, aqua, glass, glass-dark, auto
    name: '',
    dialog: createDialog({ title: 'こんにちは' }, (s) => `はじめまして、${s.name} さん。`),
  }, (s) => uiRow(
    bindInput(s, 'name', { placeholder: 'お名前' }),
    uiButton({ variant: 'primary', onclick: () => { s.dialog.open = true; } }, 'あいさつ'),
  ));
</script>
```

2 つの例は、**開発用のファイル** (`ricdom.iife.js`・`ricdom-ui.iife.js`) を読み込んでいます。動きは本番用と同じで、
よくある間違いをコンソールに知らせます (どの文も `ricdom: ` で始まります)。ページを公開するときは、2 つの
ファイル名に `.min` を足します (`ricdom.iife.min.js`・`ricdom-ui.iife.min.js`)。警告のコードを除いた、小さいファイルです。

bundler を使う場合は、パッケージをインストールして import します。

```sh
npm install ricdom@alpha
```

```js
import { createApp, tags } from 'ricdom';

const { button, div, output } = tags;
```

bundler なしで、ブラウザの ES モジュールとして読み込むこともできます。

```js
import { createApp, tags } from 'https://esm.sh/ricdom@2.0.0-alpha.60';
```

**ricdom は alpha 版です。CDN の URL には、上のように版を全部書いてください。** `ricdom@2` のような
範囲の指定は alpha 版に一致しません (`2.0.0` を出してから使えるようになります)。npm では、
alpha 版を `alpha` タグで公開しています (`ricdom@alpha`)。

**どれを選ぶか。** CDN の 1 行は、試すのにいちばん早い方法です。ネットワークなしで動かすアプリや、
CDN に頼りたくないアプリ (Electron のアプリ、展示用の端末、社内ツール) では、パッケージを
インストールして、`node_modules/ricdom/dist/` のファイルをアプリの中にコピーして読み込みます。
選び方は、ガイドの [Which way to load ricdom](docs/GUIDE.md#which-way-to-load-ricdom) (英語) に
まとめています。

### ソースから

[examples/](examples/) のデモを動かすとき、または ricdom 自体を開発するときは、ソースを取得して
1 回だけビルドします。ビルドには [Node.js](https://nodejs.org/) 22.12 以上が必要です (ビルドの道具が求める版です。
CI は Node.js 22 で動かしています)。これはソースからビルドするときだけの話です。公開しているパッケージを
使うだけなら、ブラウザの側に Node.js は要りません。同梱の `ricdom-icon` コマンドは Node.js 18 以上で動きます。

```sh
git clone --depth 1 https://github.com/miyoshi-tec/ricdom.git
cd ricdom
npm ci
npm run build
```

これで、デモが読み込む `dist/` フォルダができます。**`examples/01-hello.html`** をブラウザで
開くと (ファイルをダブルクリックするだけです)、同じカウンターが表示されます。既定のブランチは、
いつも最新のリリース版 (alpha) です。特定の版に固定したいときは、
[タグの一覧](https://github.com/miyoshi-tec/ricdom/tags) にあるタグを `--branch v2.0.0-alpha.N` の形で
足してください。

## 競合との位置づけ

| | UI ツリー記法 | リアクティビティ | gzip | ビルド不要 | TS 型 | 導線 |
|---|---|---|---|---|---|---|
| VanJS | 関数呼び出し (`tags.div(...)`) | 独自 state (`.val`) | ~1KB | 可 | あり | npm/CDN |
| Alpine.js | HTML 属性 (`x-data`) | Proxy | 7〜15KB | 可 | 限定的 | CDN 中心 |
| petite-vue | HTML 属性 (`v-`/`@`/`:`) | Vue3 型 Proxy | ~6KB | 可 | あり | CDN |
| htmx | HTML 属性 (`hx-*`) | なし (サーバー主導) | ~14KB | 可 | 補助的 | CDN/npm |
| Lit | タグ付きテンプレート + Web Components | `@property` 宣言 | 5〜6KB | 概ね可 | 型定義を同梱 (TS 製) | npm/CDN |
| Preact + htm | タグ付きテンプレート | VDOM 差分 (+Signals) | ~4KB | 可 | あり | npm/CDN |
| Solid.js | JSX | signal (VDOM なし) | ~7.6KB | **不可** | 型定義を同梱 (TS 製) | npm |
| Mithril | `m(sel, attrs, children)` → vnode | VDOM 差分、手動 redraw | ~8.8KB | 可 | 同梱 | npm/CDN |
| **ricdom** | **普通のオブジェクトを返す関数呼び出し (`tags.div(...)`)** | **Proxy (浅い)** | **~5.3KB (コア)** | 可 | 型定義を同梱 (TS 製) | npm/jsDelivr (alpha) |

ricdom は、普通のオブジェクトでできた UI ツリー (オブジェクトそのものを書く・保存する・読み込むこともできる)、
代入するだけで変わる state、利用側のビルド不要、の 3 つを合わせたものです。(ricdom は alpha 版です。npm では `alpha` タグで
公開しています → [Quick start](#quick-start))

## 中身

- **`ricdom`** — コア: plain object のツリー → 実 DOM、タグの関数 (`tags`) と `component()`、浅い Proxy によるリアクティビティ、
  rAF + タイムアウトのバックストップを持つ描画スケジューラ、外部管理サブツリー用の島。
  コアバンドルは gzip で約 5.3KB。
- **`ricdom/ui`** — 30 部品 (ボタン・入力・レイアウト・Markdown/コード表示・dialog・
  menu・popover・toast・tooltip・splitter・tabs・accordion・dat.GUI 風パラメータ調整
  パネル 他)。操作する部品は WAI-ARIA APG のパターン (focus trap・roving tabindex・
  キーボード操作) に沿って作り、その動きを実ブラウザのテストで確かめている。CSS は 1 ファイル
  (`ricdom-ui.css`) として配布される。テーマは 7 種 (Electron の透明ウィンドウ向けの
  フロストガラス風テーマを含む)。OS の明暗に従う `auto` もある。部品の大きさは文字の大きさで決まる。
  スタイルシートには Chrome・Edge 123、Firefox 120、Safari 17.5 以降が要る。
- **`ricdom/icons`** + `ricdom-icon` CLI — 少数の同梱アイコンセットを tree-shakable な
  named export として提供し、CLI で任意の [Lucide](https://lucide.dev/) アイコンを
  その場で取得・変換できる。アイコンの path データを手書きすることは想定していない。
- **`ricdom/md-editor`** — opt-in の別サブパス (独自 IIFE、`ricdom/ui` のバンドルには
  含まれない)。`createUiMdEditor` は、入力しながら Markdown 構文を色分け表示する
  `uiTextarea`。
- 意図的に同梱しないもの: LZ 自己展開版。gzip の無い環境で単一ファイル配布したい場合は
  MIT の別ツール [ricdom-lz](https://github.com/miyoshi-tec/ricdom-lz) を使う (CSP に
  `'unsafe-eval'` が必要。IIFE は `globalThis.ricdom` / `ricdomUI` を明示代入するので
  関数スコープの `eval` でも global が立つ)。

## 現在の状態

`2.0.0-alpha` — 主な機能は揃っていて、活発にテスト中です。ただし `2.0.0` までは API が変わることが
あります (alpha で名前を変えたり削ったりすることがあります)。版を固定して使ってください。変更点は
[CHANGELOG.md](CHANGELOG.md) にあります。`2.0.0-alpha.41` からは、alpha ごとに npm の `alpha` タグで
公開し、annotated tag (`v2.0.0-alpha.N`) も打っています。

本パッケージは [RicDOM v1](https://github.com/miyoshi-tec/RicDOM-v1) (現在は保守モード)
の後継として、TypeScript・camelCase API・実ブラウザで確かめたキーボード操作とフォーカスの動き・
そのテストを毎回走らせる CI で、一から作り直したもの。v1 とのソース互換性は無い — 既存 v1 アプリを
移行する場合の破壊的変更は [CHANGELOG.md](CHANGELOG.md) を参照。

ライセンス: [MIT](LICENSE)。`dist/` の `.js` と `.css` は、どれも 1 行の表記 (名前・版・ライセンス・著作権者) で
始まります。同梱アイコン 36 個のうち 23 個は Feather (MIT)、5 個は Lucide (ISC) に由来し、
アコーディオンと調整パネルの開閉の矢印も Feather の形です。それぞれの表記は
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) にあります。

## 作者と連絡先

ricdom は、**三好製作所** (Miyoshi Seisakusyo) が開発・運営しています。
問い合わせ先: <support@miyoshi-seisakusyo.jp>

不具合の報告と質問は [GitHub の issue](https://github.com/miyoshi-tec/ricdom/issues) へお願いします。
脆弱性の疑いがあるときは、公開の issue ではなく [SECURITY.md](SECURITY.md) の手順で連絡してください。

## 最初に知っておく 2 つの規則

「なぜ動かないのか」という疑問の多くは、この 2 つのどちらかです。詳しくは [ガイド](docs/GUIDE.md) の
3 章と 5 章、[SPEC.md](docs/SPEC.md) の §3 と §6 (どちらも英語) にあります。

**1. state を追いかけるのは 2 段目まで。それより深いところは、親を差し替える。**

```js
app.count = 1;              // 追いかける: 再描画される
app.user.name = 'Rin';      // 追いかける: オブジェクトの 1 段下まで
app.todos.push({ title: 'Tea', done: false });  // 追いかける: 配列の 1 段下まで
app.user.address.city = 'Kyoto';   // 追いかけない: 再描画されない
app.todos[0].done = true;          // 追いかけない: 3 段目

// もっと深いところを変えるときは、親のコピーを代入する:
app.user = { ...app.user, address: { ...app.user.address, city: 'Kyoto' } };
```

**2. 部品の使い方は、名前でわかる。**

| 名前 | 置く場所 | `render` で呼ぶか |
|---|---|---|
| `ui…` (`uiButton`・`uiInput` など) | 置かない (ただの関数) | 呼ぶ (出したい場所で) |
| `create…` (`createDialog`・`createMenu`・`createPopover`・`createToast`・`createTheme`) | アプリの state の 1 段目 | 呼ばない (画面に場所が無い) |
| `createUi…` (`createUiTabs`・`createUiSplitter`・`createUiTooltip` など) | アプリの state の 1 段目 | 呼ぶ (出したい場所で) |

名前が `create` で始まる部品は、開いているか閉じているかといった状態を自分で持ちます。設定と中身を渡して作り、
`createApp` に渡す state に、そのまま置いてください。ほかの場所 (`render` の中で作る、state の深いところに置く) では
何も描かれず、エラーが 1 回だけ出ます。

```js
ricdom.createApp(
  '#app',
  { toast: ricdomUI.createToast() },
  (s) => ricdomUI.uiButton({ onclick: () => s.toast.show('Saved!') }, 'Save'),
);
```

こういう部品は、作るときと描くときを、同じ `f(props?, ...children)` の形で書きます。`createUiTabs({ items })` で作り、
`render` の中の `s.tabs()` で描きます。変えるときは代入です。イベントの関数の中で `s.dialog.open = true` と書きます。
いま持っている指定は `s.dialog.open` で読めます。指定はふつうのオブジェクトと同じように読み書きできるので、
`bindSelect(s.theme, 'palette', …)` のように `bind…` も部品に使えます。値で渡したものは渡したときのまま、関数 `(s) => …` で渡したものは描くたびに呼ばれるので、
state を読む中身は関数で渡します。ダイアログ・メニュー・ポップオーバーは、自分のボタンから開きます。ダイアログは
`s.dialog.open = true`、メニューとポップオーバーは `s.menu.openAt(ボタン)` で、そのボタンの下に開きます。

## 詳しく知る

- [docs/TUTORIAL.ja.md](docs/TUTORIAL.ja.md) — 入門: 最初のボタンからデータバインディングまで (英語版は [TUTORIAL.md](docs/TUTORIAL.md))
- [docs/GUIDE.md](docs/GUIDE.md) — 実践ガイド: 部品・テーマと CSS・Electron・v1 からの移行 (英語)
- [docs/SPEC.md](docs/SPEC.md) — 契約全体: 差分パッチの規則・リアクティビティ・各部品の
  props と ARIA 契約 (英語)
- [examples/](examples/) — 番号つきのサンプル 18 本。ricdom を 1 回ビルドすれば ([ソースから](#ソースから))、各サンプルは
  追加のビルドなしで、取得したフォルダからそのまま開けます。GitHub 上のリンクで見えるのはページの
  ソースで、動く画面ではありません。取得したフォルダの `examples/index.html` を開いてください。
- [llms.txt](llms.txt) — AI がふつうのアプリを書くのに必要なことをまとめた文書 (英語)。[llms-full.txt](llms-full.txt) は全部の指定と、もっと多くの例
- [CHANGELOG.md](CHANGELOG.md) — リリース履歴
- [CONTRIBUTING.md](CONTRIBUTING.md) — ricdom 自体の開発 (英語)
