# ricdom 2 — 同梱アイコンの出典とライセンス

`src/icons/index.ts` (`ricdom/icons` サブパス) の同梱アイコン 36 個のうち、**23 個は
[Feather](https://feathericons.com/) (MIT)、5 個は [Lucide](https://lucide.dev/) (ISC) に由来
します。ricdom のオリジナルは 8 個です。** Feather と Lucide の著作権表示と許諾文の全文は、
このファイルの末尾にあります。

`ricdom/ui` のアコーディオンと調整パネルの開閉の矢印も、Feather の `chevron-down` と同じ形です
(同梱アイコンの `chevron-down` と同じ出典)。

2.0.0-alpha.46 までのこのファイルは、「大半は ricdom のオリジナル」「Lucide 由来は `contrast`
だけ」と書いていました。これは誤りでした (2026-12-12 に確かめて直しました)。v1
(RicDOM/RicUI、`miyoshi-tec/RicDOM-v1`) から引き継いだ説明を、確かめずに使っていました。

## 由来の確かめ方 (2026-12-12)

同梱の 36 個を、Feather 4.29.2 の全アイコン (287 個) と Lucide 0.300.0・0.460.0 の全アイコンと
比べました。どれも 24×24 の線画 (線の太さ 2) として 48px で描き、塗られた画素の重なり
(共通部分 ÷ 和集合、1.00 = 同じ形) が最も大きいものを探しました。

- 0.99 以上は、数字の丸めだけが違う同じ形です。
- 0.99 未満でも、形を元に座標を変えたと読めるもの (`loader`、`eye`) は、元のアイコンの由来にしました。
- Lucide は Feather から分かれたセットなので、両方に同じ形があるときは Feather にしました。
- 矢印や `x` のような単純な形も、座標が同じなので由来に数えています。

アイコンごとの由来は `src/icons/sources.ts` にもあり、テスト (`tests/icons/sources.test.ts`) が
この表と食い違わないことを検査します。オリジナルの行の「一番近いもの」は、参考のための
いちばん重なりの大きいアイコンです。

| アイコン | 由来 | 元のアイコン (オリジナルは一番近いもの) | 重なり | 備考 |
| --- | --- | --- | --- | --- |
| `arrow-down` | Feather | Feather `arrow-down` | 0.99 |  |
| `arrow-left` | Feather | Feather `arrow-left` | 0.99 |  |
| `arrow-right` | Feather | Feather `arrow-right` | 0.99 |  |
| `arrow-up` | Feather | Feather `arrow-up` | 0.99 |  |
| `arrow-up-down` | Lucide | Lucide `arrow-up-down` | 0.99 | Feather には無い |
| `check` | Feather | Feather `check` | 1.00 |  |
| `chevron-down` | Feather | Feather `chevron-down` | 1.00 |  |
| `chevron-left` | Feather | Feather `chevron-left` | 1.00 |  |
| `chevron-right` | Feather | Feather `chevron-right` | 1.00 |  |
| `chevron-up` | Feather | Feather `chevron-up` | 1.00 |  |
| `circle-check` | Lucide | Lucide `circle-check` | 1.00 | Feather の `check-circle` とは形が違う |
| `circle-dot` | オリジナル | (Lucide `asterisk`) | 0.51 | 塗りつぶしの円 |
| `circle-x` | Feather | Feather `x-circle` | 1.00 |  |
| `contrast` | Lucide | Lucide `contrast` | 1.00 | v1 v0.4.1 で `ricdom-icon` CLI から取得 |
| `download` | Feather | Feather `download` | 1.00 |  |
| `external-link` | Feather | Feather `external-link` | 1.00 |  |
| `eye` | Lucide | Lucide `eye` (0.300.0) | 0.94 | 曲がり具合を少し変えたもの |
| `info` | Feather | Feather `info` | 1.00 |  |
| `loader` | Feather | Feather `loader` | 0.81 | 8 本の線の並びが同じで、線の長さを変えたもの |
| `menu` | Lucide | Lucide `menu` | 1.00 | Feather の `menu` は線が長い (0.90) |
| `minus` | Feather | Feather `minus` | 1.00 |  |
| `more-horizontal` | オリジナル | (Feather `minus`) | 0.29 | 点を短い線で描く |
| `more-vertical` | オリジナル | (Feather `more-vertical`) | 0.23 | 点を短い線で描く |
| `pencil` | Feather | Feather `edit-3` | 1.00 | Lucide 0.300.0 の `pen-line` も同じ形 |
| `play` | オリジナル | (Lucide `play`) | 0.53 | 角の丸い三角 |
| `plus` | Feather | Feather `plus` | 1.00 |  |
| `search` | オリジナル | (Feather `search`) | 0.40 | 円の大きさと柄の長さが違う |
| `send` | Feather | Feather `send` | 1.00 |  |
| `square` | オリジナル | (Lucide `rotate-ccw-square`) | 0.64 | 角の丸くない正方形 |
| `trash-2` | Feather | Feather `trash-2` | 1.00 |  |
| `triangle-alert` | Feather | Feather `alert-triangle` | 0.99 | 今の Lucide の形とは違う (0.87) |
| `upload` | Feather | Feather `upload` | 1.00 |  |
| `window-maximize` | オリジナル | (Lucide `rotate-ccw-square`) | 0.68 |  |
| `window-minimize` | Feather | Feather `minus` | 1.00 | `minus` と同じ形 |
| `window-restore` | オリジナル | (Lucide `bot`) | 0.52 |  |
| `x` | Feather | Feather `x` | 1.00 |  |

## 使い方

`ricdom/icons` から named import して `uiIcon` (`ricdom/ui`) に渡します:

```javascript
import { check, x } from 'ricdom/icons';
import { uiIcon } from 'ricdom/ui';

uiIcon(check, { size: 20, label: '完了' });
```

同梱に無いアイコンは `npx ricdom-icon <name>` で取得します (同梱優先、無ければ
[Lucide](https://lucide.dev/) から fetch して `svgToDescriptor` で path 化します)。
CLI の出力に Feather か Lucide に由来するアイコンが 1 つでもあると、`const ICONS = {...}`
ブロックの冒頭に帰属のコメントが付きます (同梱のアイコンも、上の表で由来のあるものは対象です)。

descriptor 形式: `{ v?, s?, p }`
- `v` = viewBox (省略時 `0 0 24 24`)
- `s` = stroke-width (省略時 2、`null` で塗りつぶしモード)
- `p` = path の `d` 文字列、または複数 path の配列

## 別のアイコンセットを追加する場合

[Tabler](https://tabler.io/icons) (MIT) などの permissive ライセンスのアイコンを取り込むことも
できます。その場合:

1. 各セットの**ライセンス表記をこのファイルに残す**こと (ISC / MIT とも著作権表示と許諾文の
   保持が条件)。
2. descriptor 形式 (`{ v, s, p }`) に変換して `src/icons/index.ts` に追記し、由来を
   `src/icons/sources.ts` と上の表に書く (`svgToDescriptor` (`ricdom/icons` から export) が
   `<rect>` / `<circle>` / `<line>` / `<polyline>` / `<polygon>` / `<ellipse>` を含む SVG も
   path に変換できる)。

## Feather

https://github.com/feathericons/feather

```
The MIT License (MIT)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Lucide

https://github.com/lucide-icons/lucide

```
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```
