# ricdom

[![CI](https://github.com/miyoshi-tec/ricdom/actions/workflows/ci.yml/badge.svg)](https://github.com/miyoshi-tec/ricdom/actions/workflows/ci.yml)
[![npm (alpha)](https://img.shields.io/npm/v/ricdom/alpha?label=npm)](https://www.npmjs.com/package/ricdom)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**UI をオブジェクトで書く。state に代入する。実 DOM が更新される。**

- **オブジェクトで書く UI ツリー。** JSX もテンプレートコンパイラも専用構文も不要 —
  コンポーネントはただのオブジェクトリテラル (`{ tag: 'div', children: [...] }`) で、
  最初から最後まで型が付く。
- **儀式のいらない Proxy state。** `app.count += 1` で再描画される。ストアもリデューサも
  手書きの購読も不要。
- **あなたのアプリにビルドは不要。** `<script>` 1 本、または `import` 1 本で動く — TypeScript は
  *ricdom 自身* を作るための道具であり、利用者に強制するものではない。

English version: [README.md](README.md)

## Quick start

下の内容を `.html` ファイルとして保存し、ブラウザで開いてください。カウンターが表示され、
**+** を押すと `0` が `1` になります。インストールもビルドも要りません。

```html
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.40/dist/ricdom.iife.min.js"></script>
<script>
  ricdom.createApp('#app', { count: 0 }, (s) => ({
    tag: 'div',
    children: [
      { tag: 'button', onclick: () => { s.count -= 1; }, children: ['-'] },
      { tag: 'output', children: [String(s.count)] },
      { tag: 'button', onclick: () => { s.count += 1; }, children: ['+'] },
    ],
  }));
</script>
```

開発中は、同じフォルダの `ricdom.iife.js` (非 minify、dev 警告あり) を読み込み、配布には
`.iife.min.js` を使います。

bundler を使う場合は、パッケージをインストールして import します。

```sh
npm install ricdom@alpha
```

```js
import { createApp } from 'ricdom';
```

bundler なしで、ブラウザの ES モジュールとして読み込むこともできます。

```js
import { createApp } from 'https://esm.sh/ricdom@2.0.0-alpha.40';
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
1 回だけビルドします ([Node.js](https://nodejs.org/) 18 以上が必要です)。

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
| Lit | タグ付きテンプレート + Web Components | `@property` 宣言 | 5〜6KB | 概ね可 | 一級 | npm/CDN |
| Preact + htm | タグ付きテンプレート | VDOM 差分 (+Signals) | ~4KB | 可 | あり | npm/CDN |
| Solid.js | JSX | signal (VDOM なし) | ~7.6KB | **不可** | 一級 | npm |
| Mithril | `m(sel, attrs, children)` → vnode | VDOM 差分、手動 redraw | ~8.8KB | 可 | 同梱 | npm/CDN |
| **ricdom** | **手書き plain object** | **Proxy (浅い + dev 警告)** | **≤ 5.1KB (コア)** | 可 | 一級 | npm/jsDelivr (alpha) |

「手書きの plain object ツリー × Proxy 再描画 × 利用側ビルド不要」を同時に満たす
組み合わせは、この領域では他に見当たらない。(ricdom は alpha 版です。npm では `alpha` タグで
公開しています → [Quick start](#quick-start))

## 中身

- **`ricdom`** — コア: plain object のツリー → 実 DOM、浅い Proxy によるリアクティビティ、
  rAF + タイムアウトのバックストップを持つ描画スケジューラ、外部管理サブツリー用の島。
  コアバンドルは gzip ≤ 5,200B。
- **`ricdom/ui`** — 29 部品 (ボタン・入力・レイアウト・Markdown/コード表示・dialog・
  popup・toast・tooltip・dropdown・splitter・tabs・accordion・dat.GUI 風パラメータ調整
  パネル 他)。それぞれが後付けではない本物の WAI-ARIA APG アクセシビリティ契約
  (focus trap・roving tabindex・キーボード操作) を持ち、CSS は 1 ファイル
  (`ricdom-ui.css`) として配布される。テーマは 7 種 (Electron の透明ウィンドウ向けの
  フロストガラス風テーマを含む)。
- **`ricdom/icons`** + `ricdom-icon` CLI — 少数の同梱アイコンセットを tree-shakable な
  named export として提供し、CLI で任意の [Lucide](https://lucide.dev/) アイコンを
  その場で取得・変換できる。アイコンの path データを手書きすることは想定していない。
- **`ricdom/md-editor`** — opt-in の別サブパス (独自 IIFE、`ricdom/ui` のバンドルには
  含まれない)。`createMdEditor()` は入力しながら Markdown 構文を色分け表示する
  `uiTextarea`。
- 意図的に同梱しないもの: LZ 自己展開版。gzip の無い環境で単一ファイル配布したい場合は
  MIT の別ツール [ricdom-lz](https://github.com/miyoshi-tec/ricdom-lz) を使う (CSP に
  `'unsafe-eval'` が必要。IIFE は `globalThis.ricdom` / `ricdomUI` を明示代入するので
  関数スコープの `eval` でも global が立つ)。

## 現在の状態

`2.0.0-alpha` — API は確定し、活発にテスト中です。`2.0.0-alpha.40` からは、alpha ごとに npm の
`alpha` タグで公開し、annotated tag (`v2.0.0-alpha.N`) も打っています。`2.0.0` までは、alpha で
API の名前を変えたり削ったりすることがあるので、版を固定して使ってください。変更点は
[CHANGELOG.md](CHANGELOG.md) にあります。

本パッケージは [RicDOM v1](https://github.com/miyoshi-tec/RicDOM-v1) (現在は保守モード)
の後継として、TypeScript・camelCase API・本物のアクセシビリティ・ブラウザテスト付き
CI パイプラインで一から作り直したもの。v1 とのソース互換性は無い — 既存 v1 アプリを
移行する場合の破壊的変更は [CHANGELOG.md](CHANGELOG.md) を参照。

ライセンス: [MIT](LICENSE)。`dist/` の `.js` と `.css` は、どれも 1 行の表記 (名前・版・ライセンス・著作権者) で
始まります。同梱アイコンの一部は Lucide (ISC) 由来 →
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 作者と連絡先

ricdom は、**三好製作所** (Miyoshi Seisakusyo) が開発・運営しています。
問い合わせ先: <support@miyoshi-seisakusyo.jp>

不具合の報告と質問は [GitHub の issue](https://github.com/miyoshi-tec/ricdom/issues) へお願いします。
脆弱性の疑いがあるときは、公開の issue ではなく [SECURITY.md](SECURITY.md) の手順で連絡してください。

## 詳しく知る

- [docs/TUTORIAL.ja.md](docs/TUTORIAL.ja.md) — 入門: 最初のボタンからデータバインディングまで (英語版は [TUTORIAL.md](docs/TUTORIAL.md))
- [docs/GUIDE.md](docs/GUIDE.md) — 実践ガイド: 部品・テーマと CSS・Electron・v1 からの移行 (英語)
- [docs/SPEC.md](docs/SPEC.md) — 契約全体: 差分パッチの規則・リアクティビティ・各部品の
  props と ARIA 契約 (英語)
- [examples/](examples/) — 番号つきのサンプル 16 本。ricdom を 1 回ビルドすれば ([ソースから](#ソースから))、各サンプルは
  追加のビルドなしで、取得したフォルダからそのまま開けます。GitHub 上のリンクで見えるのはページの
  ソースで、動く画面ではありません。取得したフォルダの `examples/index.html` を開いてください。
- [CHANGELOG.md](CHANGELOG.md) — リリース履歴
- [CONTRIBUTING.md](CONTRIBUTING.md) — ricdom 自体の開発 (英語)
