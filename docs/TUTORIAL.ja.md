# ricdom とは — 「UI を普通の関数で書き、state に代入すると画面が追従する」JavaScript の UI ライブラリ

ricdom は、**データバインディング**を特徴とする JavaScript 製の UI ライブラリです。Web ブラウザ (Chrome など) や Electron の上で動く
Web ページ・Web アプリの「快適で価値ある UI を構築する」ために作られています。

「快適で価値ある UI」とは、できあがった UI を使う人 (利用者) の快適さはもちろん、UI をデザインし、実装し、メンテナンスする人
(デザイナーとプログラマ) の快適さも同時に満たす UI のことを指しています。

> この文書は、ricdom の前身 **JAVIS.js** の紹介記事 (2020 年) を、ricdom に置き換えて書き直したものです。
> JAVIS → RicDOM v1 → ricdom (v2) と 3 代かけて同じ思想を磨いてきたので、記事の骨格はそのまま、
> コードと「できるようになったこと」を現在の形に差し替えています。英語版は [TUTORIAL.md](TUTORIAL.md) です。

## 0. 背景

Web ブラウザで動く快適な UI を実装するには、HTML のタグを駆使し、CSS でデザインを整え、JavaScript でイベントを書き、
画面サイズ (レスポンシブ) などいろいろな状況を想定してコードを書いていく必要があります。
「がんばって多くのコードを書かないと、快適で価値ある UI は作れない」というのが、今も変わらない現状だと感じています。

多くの人がこの状況を打破したいと考えていて、React や Vue.js、Svelte、Solid のように、いくつもの UI ライブラリ
(フレームワーク) がリリースされています。おかげで UI の実装はずいぶん楽になりました。それでも「まだまだ快適ではない」
と感じた人がいまして (わたしですが)、そこから生まれたのが JAVIS.js であり、その 3 代目が ricdom です。

ricdom は高機能が売りではありません。むしろ逆で、**シンプルで軽量**であることが売りです。コアは gzip で約 5.3KB、
利用者側にビルド工程を要求しません。`<script>` 1 本で動きます。

- **ricdom**: 「りっくどむ」と読みます。**リアルタイムコントロール DOM** (Real-time Control DOM) の略です。
  JAVIS が「JavaScript のデータと UI (Visualization) をバインドする」気持ちから名付けられたのに対し、
  ricdom は「結果として手に入る、リアルタイムに制御できる DOM」の側から名付けました
- **Web ブラウザ**: ここでは主に PC 向けの Chrome (Chromium) を指します。ricdom を使う社内アプリの多くが Electron
  (中身は Chromium) なので、動作確認の主軸がそこにあるためです。Firefox / Safari でも動きます
- **UI ライブラリ**: React / Vue.js / Svelte / Solid / Lit のような「UI とデータを関連付ける」ライブラリの総称として使います。
  [UI data binding](https://en.wikipedia.org/wiki/UI_data_binding) にまとめられているものだと考えてください

## 1. ricdom の特徴

ricdom は**データバインディング** (UI とデータを関連付けること) によって、MVC だの MVVM だのと悩まず、
直感的に書ける実装を目指しています。

### 特徴 1: API が 1 つ

JAVIS.js の API は `render()` と `bind()` の 2 つでした。ricdom はそれを **`createApp()` 1 つ**にまとめました。
「どこに」「どのデータを」「どう描くか」の 3 つを渡すと、以後はデータに代入するだけで画面が追従します。

シンプルさは、放っておくとカオスに向かう自然に対する、1 つの明確な価値だと確信しています。

### 特徴 2: UI を普通の関数で書く

2 つ目の特徴は、HTML を **JavaScript の普通の関数の呼び出し**で書くことです。

HTML をプログラム (JavaScript) から扱うとき、「HTML をどう記述するか」でとても苦労します。文字列をひたすら連結するのも
1 つの答えですが、その場合 HTML をまるごと差し替えることになり、一部分だけを更新するのに苦労します。React のように
言語を拡張する (JSX) のも 1 つの解決策ですが、コンパイラが要ります。

JAVIS.js は **JSAN** (JavaScript Array Notation、配列で HTML を書く記法) を発明しました。ricdom には、
**タグごとに 1 つの関数**があり、属性と子要素を渡します。属性と子要素の置き場所が明確で、
TypeScript の型がそのまま付くからです。

```html
<button>Hello ricdom</button>
```

```js
button('Hello ricdom')
```

- 関数は `ricdom.tags` に入っています。使うものを取り出します: `const { button, div } = ricdom.tags;`
- 引数が中身です。文字列ならそのまま表示され、別のタグの関数の戻り値なら子要素になります。いくつでも並べられます

### 階層構造

HTML は階層構造を書けます。同じように関数でも書けます。かっこの中で、また関数を呼ぶだけです。

```html
<div>
  <button>OK</button>
  <button>NG</button>
</div>
```

```js
div(
  button('OK'),
  button('NG'),
)
```

### 属性 (アトリビュート)

HTML タグの属性は、**中身の前に、オブジェクトで**書きます。属性が無ければ省略します。特にイベント系の属性 (`onclick` など) は
関数 (アロー関数) で書きます。

```html
<button onclick="alert('HELLO!!!')">Hello ricdom</button>
```

```js
button({ onclick: () => alert('HELLO!!!') }, 'Hello ricdom')
```

総じて、HTML で書けることは、ほぼそのままこの書き方で書けます。

### タグの関数が返すもの

この関数に、特別な仕掛けはありません。渡された引数を、**普通のオブジェクト**にまとめて返すだけです。

```js
button({ type: 'button' }, 'Hello ricdom')
// → { tag: 'button', type: 'button', children: ['Hello ricdom'] }
```

ricdom が扱うのは、このオブジェクトです。このオブジェクトを描き、比べ、DOM にします。ですから、オブジェクトを自分で
書いても構いません。UI そのものがデータのとき (state に持っている図形や、JSON から読み込んだ画面) は、その方が便利です。
それ以外は関数の方が短く書けるので、この文書では関数を使います。

### JavaScript で書くメリット

では、HTML をほぼそのまま JavaScript で書けて、何が嬉しいのでしょうか。「書き方を変えただけでは?」と思われるかもしれません。

いえいえ。これは **JavaScript** です。変数、関数、三項演算子、`map()`、if 文、for 文、JavaScript で使える機能が
そのまま使えます。いままで固定的な表示しかできなかった HTML に、変数と関数と制御文が加わります。
**リアルタイムで動的な表現が可能になる**ことが、大きな価値です。

それでは、実際のコードを見てみましょう。

## 2. シンプルな例

### (1) 読み込み

まず、ricdom を読み込みます。`<script>` 1 本です。あなたのページにビルドは要りません。

```html
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom.iife.js"></script>
```

(jsDelivr という CDN から読み込んでいます。npm のパッケージの中のファイルを、そのまま配っているサービスです。
インストールは要りません。`ricdom.iife.js` は開発用のファイルで、よくある間違いをブラウザのコンソールに知らせます。
ページを公開するときは、名前を `ricdom.iife.min.js` に変えます。動きは同じで、警告の無い、小さいファイルです。ricdom は alpha 版なので、URL には版を全部書いてください。`ricdom@2` のような書き方は、
正式版より前の版には当たりません。これは、試すのにいちばん早い方法です。ネットワークなしで動かすアプリでは、
npm からパッケージをインストールして、`node_modules/ricdom/dist/` のファイルをアプリの中にコピーし、
`src` をそのコピーに向けます。選び方は、ガイドの [Which way to load ricdom](GUIDE.md#which-way-to-load-ricdom) (英語) にあります。)

### (2) 表示位置

次に、表示位置を決めます。「ここに表示します」という目印のタグを用意します。`div` がおすすめです。

```html
<div id="app"></div>
```

### (3) 表示 — `createApp()`

`ricdom.createApp()` で表示します。引数は 3 つ、**どこに** (セレクタ文字列か要素)、**どのデータを** (state)、
**どう描くか** (render 関数) です。

```js
const { button } = ricdom.tags;

ricdom.createApp('#app', {}, () => button('Hello ricdom'));
```

この例では、セレクタに `'#app'`、state に空のオブジェクト、render 関数に「button を返す関数」を渡しています。
「`#app` の中に button を表示する」という意味になります。

- セレクタ文字列には `document.querySelector()` に渡せる文字列を指定します。要素そのものを渡しても構いません
- state は後で説明します。今は空で結構です
- render 関数は「表示したいものを返す関数」です。`createApp()` はこの関数を呼んで、返ってきたものを DOM にします

### (4) 実行例

まとめると次のコードになります。実行すると button が表示されます (押しても何も起きませんが)。

```html live
<div id="app"></div>
<script>
const { button } = ricdom.tags;

ricdom.createApp('#app', {}, () => button('Hello ricdom'));
</script>
```

> **ここから先のコードの読み方。** `<div id="app"></div>` で始まる枠は、それだけで 1 つの例です
> (サイトでは、コードのすぐ下で動いています)。自分で動かすときは、(1) の読み込みの 1 行をその上に足して、
> `.html` ファイルとして保存してください。それより短い枠は、前後の例の一部を取り出したもので、単独では動きません。

このシンプルさで HTML のボタンが表示できるのは、結構すごいと思うのですが、誰も褒めてくれないので自分で褒めておきます。

## 3. 属性 (アトリビュート) の指定

HTML タグの属性は、最初に渡すオブジェクトで指定します。たとえば button に `style` と `onclick` を指定するなら、こうなります。

```html
<button style="height: 70px; background: #e77;" onclick="alert('HELLO!!')">Hello ricdom</button>
```

```js
button({ style: { height: '70px', background: '#e77' }, onclick: () => alert('HELLO!!') }, 'Hello ricdom')
```

HTML の内容がほぼそのまま表現できていることが分かると思います。

- `style` は**オブジェクトで**書きます。JAVIS と同じように文字列でも動きますが、ricdom ではオブジェクトをおすすめします
  (理由は 7 章で)。キーは `background` のようにそのまま書くか、`backgroundColor` のように camelCase で書きます
- `onclick` にはクリックされたときに呼ばれる関数を指定します

```html live
<div id="app"></div>
<script>
const { button } = ricdom.tags;

ricdom.createApp('#app', {}, () => button({ style: { height: '70px', background: '#e77' }, onclick: () => alert('HELLO!!') }, 'Hello ricdom'));
</script>
```

少し大きめの赤い button が表示されましたか。クリックすると alert に「HELLO!!」が出るはずです。

## 4. データバインディング (UI とデータを関連付ける)

いよいよ ricdom の核心、データバインディングです。

準備運動として、state に `hu`, `ji`, `ko` の 3 つの値を持たせ、render 関数で div を 3 つ返してみます。
render 関数の引数 `s` に、その state が渡ってきます。

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;

ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  div(s.hu),
  div(s.ji),
  div(s.ko),
));
</script>
```

`div(s.hu)` と書くと `s.hu` が展開され、`div(111)` と書いたのと同じになります。
div に 111, 222, 333 が表示されることを確認してください。

期待どおりに表示されましたね。表示はされましたが、これがゴールでしょうか。いえいえ、ここが入り口です。

### データを更新してみる

`createApp()` の戻り値 `app` を受け取り、`setInterval()` でそれぞれ違う間隔で値を増やしてみます。

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;

const app = ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  div(s.hu),
  div(s.ji),
  div(s.ko),
));

setInterval(() => app.hu++,  500);  // 0.5 秒間隔
setInterval(() => app.ji++, 1500);  // 1.5 秒間隔
setInterval(() => app.ko++, 3000);  // 3.0 秒間隔
</script>
```

さてどうなるでしょう。少し考えてみてください。

……数字が動いていますね。**これが ricdom の核心です。**

JAVIS.js では、ここで一度「数字が動かない」例を見せてから `bind()` を呼ぶ必要がありました。ricdom は `createApp()` が
最初から state を監視 (バインド) しているので、`app.hu++` と**代入した瞬間に再描画が予約**されます。
`render()` と `bind()` が 1 つになった、というのはこういうことです。

ポイントは、HTML の表示とは無関係に (まったく意識せずに) データが更新され、しかも HTML の表示が**リアルタイムに追従**
しているところです。データと表示を完全に分離して書けるのが、データバインディングの特徴です。

### 1 つだけ、罠

`createApp()` に渡した**元のオブジェクト**を直接いじっても、画面は動きません。

```js
const { div } = ricdom.tags;

const state = { hu: 111 };
const app = ricdom.createApp('#app', state, (s) => div(s.hu));

state.hu = 999;  // ✗ 何も起きない (監視されているのは app の方)
app.hu = 999;    // ✓ 再描画される
```

`createApp()` はオブジェクトを**包んで**返すのであって、元の変数は、監視されない普通のオブジェクトのままです
(中の値は同じで、`app` を通した代入は元のオブジェクトにも入ります)。監視されているのは戻り値の `app`
(と render 関数の引数 `s`、この 2 つは同じもの) だけです。`app` か `s` を通して読み書きする習慣がつけば、二度と踏みません。

これは ricdom でいちばん多い「動かない」の原因なので、最初に書いておきます。

## 5. 標準的な書き方

この勢いで、コードを少しリファクタリングしましょう。

render 関数の引数 `s` は `app` と同じものなので、イベントハンドラの中では**外の変数 `app` を参照しなくても** `s` に代入すれば
画面が動きます。オブジェクト指向のように閉じた書き方ができます。

```html live
<div id="app"></div>
<script>
const { button, div } = ricdom.tags;

ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  div(s.hu),
  div(s.ji),
  div(s.ko),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

戻り値を受け取る必要があるのは、`setInterval()` のように render 関数の外から state を触るときだけです。

### render 関数は「表示したいものを返す」だけがルール

`createApp()` の render 関数は「要素 (か、その配列) を返す」のがルールで、それさえ守れば中身は自由です。
たとえば、state のキーを `map()` して要素を作って返す、なんてこともできます。配列は、そのまま子として渡せます。

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;

const app = ricdom.createApp('#app', { hu: 111, ji: 222, ko: 333 }, (s) => div(
  Object.keys(s).map((k) => div(`${k}: ${s[k]}`)),
));

setInterval(() => app.hu++,  500);
setInterval(() => app.ji++, 1500);
setInterval(() => app.ko++, 3000);
</script>
```

## 6. 複数タグの連携

今度は、div, input, button の 3 つのタグを連携させます。それぞれ別のタグが、1 つの `s.hu` を参照して更新します。

1. div は `s.hu` の内容を表示します
2. input は `oninput` イベントで、変化した値 `ev.target.value` を (`Math.trunc()` で数値にして) `s.hu` に入れます
3. button は `onclick` イベントで `s.hu` を 1 増やします

イベントの関数に渡ってくる引数 `ev` は、ブラウザのイベントオブジェクトそのものです。

```html live
<div id="app"></div>
<script>
const { button, div, input } = ricdom.tags;

ricdom.createApp('#app', { hu: 111 }, (s) => div(
  div(`hu: ${s.hu}`),
  input({ type: 'number', value: s.hu, oninput: (ev) => { s.hu = Math.trunc(ev.target.value); } }),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

複数のタグから 1 つのデータを非同期に更新・参照しても、問題なく表示が追従していることを確認できると思います。

### 見た目だけ変えてみる

input を `range` に変えてみます。最大値を 50、最小値を 0 にします。属性を変えているだけで、HTML の機能をそのまま使っています。

```html live
<div id="app"></div>
<script>
const { button, div, input } = ricdom.tags;

ricdom.createApp('#app', { hu: 11 }, (s) => div(
  div(`hu: ${s.hu}`),
  input({
    type: 'range',
    min: 0,
    max: 50, // ← ここ
    value: s.hu,
    oninput: (ev) => { s.hu = Math.trunc(ev.target.value); },
  }),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

ここにデータバインディングのメリットが垣間見えます。**`s.hu` がどう更新されるかをまったく気にせず、見た目 (UI) を変更できる**。
UI とデータを切り離して、それぞれ好きなように更新できます。

(あとで気がつきましたが、button の方は上限を見ていないので 50 を超えて増えますね。JAVIS の記事のときと同じ穴です。)

## 7. 応用: RGB で色を選択

これまでの知識で、少し大きめのものを作ってみましょう。RGB の色を表示して更新します。

ポイントは div の背景色を state から組み立てているところです。

```js
style: { background: `rgb(${s.r}, ${s.g}, ${s.b})` }
```

```html live
<div id="app"></div>
<script>
const { div, input } = ricdom.tags;

ricdom.createApp('#app', { r: 200, g: 200, b: 200 }, (s) => div(
  { style: { padding: '10px', background: `rgb(${s.r}, ${s.g}, ${s.b})` } },
  `rgb(${s.r}, ${s.g}, ${s.b})`,
  div('R: ', input({ type: 'range', min: 0, max: 255, value: s.r, oninput: (ev) => { s.r = Math.trunc(ev.target.value); } }), s.r),
  div('G: ', input({ type: 'range', min: 0, max: 255, value: s.g, oninput: (ev) => { s.g = Math.trunc(ev.target.value); } }), s.g),
  div('B: ', input({ type: 'range', min: 0, max: 255, value: s.b, oninput: (ev) => { s.b = Math.trunc(ev.target.value); } }), s.b),
));
</script>
```

### `style` をオブジェクトで書く理由

JAVIS では `style` を文字列でもオブジェクトでも書けました。ricdom も文字列を受け付けますが、先にオブジェクトに直してから使います。
理由は「一部だけ更新する」ためです。

ricdom は前回描いたオブジェクトと今回のオブジェクトを比べて、**変わったところだけ** DOM を更新します。`style` がオブジェクトなら
「`background` だけ変わった」と分かるので、`padding` には触りません。文字列のままだと全体を比べるしかなく、
どのプロパティが変わったか分かりません。初めからオブジェクトで書けば、直す手間がいらず、エディタが名前を確かめてくれます。

```js
// 前回
style: { padding: '10px', background: 'rgb(200, 200, 200)' }
// 今回 → background だけが DOM に書き込まれる。padding は触らない
style: { padding: '10px', background: 'rgb(201, 200, 200)' }
```

部品 (後述) のスタイルを一部だけ上書きするときも、同じ理由でオブジェクトの方が都合がよいのです。

## 8. 応用: HSLA で色を選択

今度は HSLA です。この文書のラスボスです。

いままでの応用なので深く解説することはありませんが、ここで初めて出てくる小技が 2 つあります。

1 つ目は、`control()` という**要素を返す関数**を作って、冗長で単調になりがちなタグの記述を共通化しています。
軽い「部品化」と言ってもよいでしょう。いわゆるコンポーネント化となると、クラスだ、隠蔽だ、継承だ、とゴージャスに考えがちですが、
ここでは「要素を組み立てて返す関数」にまとめるだけです。ricdom の UI 部品 (`ricdom/ui`) も、根っこはこれと同じ作りです。

(ついでに `onwheel` も追加して、マウスホイールでも操作できるようにしました。`ev.preventDefault()` で親へのスクロールを止めています。
ricdom に限らず HTML 全般で使える技です。)

もう 1 つは、

```js
color: s.l < 45 ? '#eee' : '#111',
```

として、背景が暗いときは文字を白、明るいときは黒にして、読めなくなるのを避けているところです。

```html live
<div id="app"></div>
<script>
const { div, input } = ricdom.tags;

ricdom.createApp('#app', { h: 200, s: 75, l: 75, a: 100 }, (s) => {
  const control = (label, k, max, min = 0) => div(
    {
      onwheel: (ev) => {
        s[k] = Math.min(max, Math.max(min, s[k] + (ev.deltaY <= 0 ? 5 : -5)));
        ev.preventDefault();
      },
    },
    label,
    input({
      type: 'number',
      min,
      max,
      value: s[k],
      style: { textAlign: 'right' },
      oninput: (ev) => { s[k] = Math.trunc(ev.target.value); },
    }),
    input({ type: 'range', min, max, value: s[k], oninput: (ev) => { s[k] = Math.trunc(ev.target.value); } }),
  );
  const hsla = `hsla(${s.h}, ${s.s}%, ${s.l}%, ${s.a}%)`;

  return div(
    { style: { padding: '10px', background: hsla, color: s.l < 45 ? '#eee' : '#111' } },
    hsla,
    control('H: ', 'h', 360),
    control('S: ', 's', 100),
    control('L: ', 'l', 100),
    control('A: ', 'a', 100),
  );
});
</script>
```

せっかくなので、マウスホイールでグリグリやって色を変えてみてください。

この行数でここまでの UI を書ける UI ライブラリは、なかなかない (レアな存在だ) と自負しております。

## 9. 応用: CSS transition でアコーディオン

ここでは CSS の transition を使って、アコーディオンを作ります。アコーディオンを JavaScript で頑張っている人はよく見かけますが、
CSS で実装するのはなかなか難しい。一度やってみると分かります。

最大のポイントは `style` の `transition: 'height 0.3s'` と、**開くときにも具体的な高さを入れる**ことです。`auto` では transition が
発動しないので、1 項目の高さを 28px として計算して入れています。開閉は三項演算子 1 つです。

```js
style: { overflow: 'hidden', transition: 'height 0.3s', height: `${s.open ? s.items.length * 28 : 0}px` }
```

```html live
<div id="app"></div>
<script>
const { button, div } = ricdom.tags;

ricdom.createApp('#app', { items: ['item-01', 'item-02', 'item-03', 'item-04'], open: false }, (s) => div(
  div(
    { style: { cursor: 'pointer', userSelect: 'none' }, onclick: () => { s.open = !s.open; } },
    `${s.open ? '▼' : '▶'} Accordion list`,
  ),
  div(
    {
      style: { paddingLeft: '15px', overflow: 'hidden', transition: 'height 0.3s', height: `${s.open ? s.items.length * 28 : 0}px` },
    },
    s.items.map((it, i) => div({ style: { height: '28px' } }, `${i + 1}: ${it}`)),
  ),
  button({ onclick: () => { s.items = [...s.items, `item-0${s.items.length + 1}`]; } }, 'Append'),
));
</script>
```

Append を押すと、開いている間は高さが伸びる方向にアニメーションします。ここでは `s.items` を `[...s.items, 追加]` で
**差し替えて**いますが、`s.items.push(追加)` でも同じに動きます (15 章の「浅い監視」)。

ちなみに、HTML には `<details>` / `<summary>` という「まさしくアコーディオン」なタグがあります。JAVIS の記事を書いた当時は
アニメーションできませんでしたが、今は `::details-content` に transition を掛けられるブラウザが増えてきました。ricdom では
アコーディオンを部品 (`createUiAccordion`、キーボード操作と a11y つき) として用意しているので、実アプリではそちらを使ってください。
ここで見せたかったのは「state → style の計算 → CSS が勝手にアニメーションする」という役割分担です。

## 10. 応用: SVG でアニメーション

お待ちかねの SVG です。SVG のタグ (`svg` / `rect` / `circle`) も、HTML のタグとまったく同じ書き方で置けます。

ここでは 200 個の点が枠の中を跳ね回ります。表示は次の数行に収まっています。`svg` の中に背景の `rect` があり、その後ろに
200 個の `circle` が `map()` で展開される、それだけです。

```js
svg(
  { width: W + 10, height: H + 10, stroke: '#111', fill: '#ddd' },
  rect({ x: 0, y: 0, width: W + 10, height: H + 10 }),
  ...s.points.map((p) => circle({ cx: p.x + 5, cy: p.y + 5, r: 5, fill: `hsl(${p.hue}, 75%, 75%)` })),
)
```

アニメーションは `setInterval()` で 20fps、点を動かしたあとに `app.points = [...app.points]` と**配列を差し替えて**います。
ricdom が監視しているのは 1 段目と 2 段目までの代入なので、配列の中の点を `p.x += ...` と直接動かしただけでは気づきません。
動かし終わったら差し替える。これが ricdom の作法です (15 章)。

```html live
<div id="app"></div>
<script>
const { circle, div, input, rect, svg } = ricdom.tags;

const W = 333, H = 111;
const makePoint = () => ({
  x: Math.random() * W, y: Math.random() * H,
  vx: Math.random() - 0.5, vy: Math.random() - 0.5,
  hue: Math.floor(Math.random() * 360),
});
const move = (p, speed) => {
  p.x += p.vx * speed; p.y += p.vy * speed;
  if (p.x < 0) { p.x = 0; p.vx *= -1; }  if (p.x > W) { p.x = W; p.vx *= -1; }
  if (p.y < 0) { p.y = 0; p.vy *= -1; }  if (p.y > H) { p.y = H; p.vy *= -1; }
};

const app = ricdom.createApp('#app', { points: Array.from({ length: 200 }, makePoint), speed: 10 }, (s) => div(
  { onwheel: (ev) => { s.speed += ev.deltaY <= 0 ? 1 : -1; ev.preventDefault(); } },
  svg(
    { width: W + 10, height: H + 10, stroke: '#111', fill: '#ddd' },
    rect({ x: 0, y: 0, width: W + 10, height: H + 10 }),
    ...s.points.map((p) => circle({ cx: p.x + 5, cy: p.y + 5, r: 5, fill: `hsl(${p.hue}, 75%, 75%)` })),
  ),
  div(
    'speed: ',
    input({ type: 'range', min: -10, max: 30, value: s.speed, oninput: (ev) => { s.speed = Number(ev.target.value); } }),
    s.speed,
  ),
));

setInterval(() => {
  for (const p of app.points) move(p, app.speed);
  app.points = [...app.points];   // 動かし終わったら差し替える → 次のフレームで描画
}, 1000 / 20);
</script>
```

ポイントは、**表示のタイミングを気にせず、好きなときにデータを更新している**ところです。20fps で代入していますが、
ricdom は `requestAnimationFrame` で次のフレームにまとめて描画するので、同じフレーム内に代入が何回あっても描画は 1 回です。
200 個の `circle` も、変わった属性 (`cx` / `cy`) だけが DOM に書き込まれます。

## 11. 応用: canvas と「島」

JAVIS の記事では「canvas は普通に書けるだけで、特に相性がよいわけではない」と謝っていました。ricdom には 1 つだけ、
canvas のための道具があります。**島 (island)** です。

ricdom は render 関数が返したオブジェクトと DOM を比べて差分を書き込むので、ricdom の管理する要素の中に、ほかのコードが何かを
入れると、混ざったり、要素を作り直したときに消えたりします。`island: true` を付けた要素の**中**は、ricdom が一切触りません。

```html live
<div id="app"></div>
<script>
const { canvas, div, input } = ricdom.tags;

// 描画は ricdom の外で。state を変えたら、その render が終わるのを待って (nextRender) 自分で描く。
const paint = () => {
  const cv = app.refs.get('cv');
  const ctx = cv.getContext('2d');
  ctx.fillStyle = `rgb(${app.r}, ${app.g}, ${app.b})`;
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#111';
  ctx.font = '16px sans-serif';
  ctx.fillText(`rgb(${app.r}, ${app.g}, ${app.b})`, 10, 48);
};
const onRange = (k) => (ev) => { app[k] = Number(ev.target.value); app.nextRender().then(paint); };

const app = ricdom.createApp('#app', { r: 120, g: 180, b: 220 }, (s) => div(
  canvas({ island: true, width: 320, height: 80, ref: 'cv', style: { display: 'block', border: '1px solid #999' } }),
  div('R: ', input({ type: 'range', min: 0, max: 255, value: s.r, oninput: onRange('r') })),
  div('G: ', input({ type: 'range', min: 0, max: 255, value: s.g, oninput: onRange('g') })),
  div('B: ', input({ type: 'range', min: 0, max: 255, value: s.b, oninput: onRange('b') })),
));
paint();
</script>
```

`ref: 'cv'` を付けた要素は `app.refs.get('cv')` で取り出せます。`app.nextRender()` は「予約された描画が終わったら」解決する
Promise で、代入の直後に呼ぶと、その代入による描画の完了を待てます。canvas の属性 (`width` / `height` / `style`) は ricdom が管理し、
中の絵は自分で描く。この境界線を `island: true` の 1 語で引けるのが、v1 からの改善点です (v1 は「`ctx` を省略すると島」という
暗黙の規則で、書き忘れと区別がつきませんでした)。

## 12. Vue と比べてみる

JAVIS の記事では Vue.js と React のサンプルを並べていました。ricdom でも 1 つだけ。Vue のチュートリアルにある ToDo リストです。

```js
// Vue (template / data / methods の 3 か所に分かれる)
template: `<ol><li v-for="(it, idx) in items">{{ it }} <button v-on:click="del(idx)">x</button></li></ol>
           <input v-model="item" /> <button v-on:click="add()">Add</button>`,
data: { items: ['aaa', 'bbb', 'ccc'], item: 'Hello' },
methods: { add() { this.items.push(this.item) }, del(idx) { this.items.splice(idx, 1) } }
```

```html live
<div id="app"></div>
<script>
const { button, div, input, li, ol } = ricdom.tags;

ricdom.createApp('#app', { items: ['aaa', 'bbb', 'ccc'], item: 'Hello ricdom' }, (s) => div(
  ol(
    s.items.map((it, i) => li(
      it,
      ' ',
      button({ onclick: () => { s.items.splice(i, 1); } }, 'x'),
    )),
  ),
  input({ value: s.item, oninput: (ev) => { s.item = ev.target.value; } }),
  button({ onclick: () => { s.items.push(s.item); } }, 'Add'),
));
</script>
```

Vue の `template` / `data` / `methods` が、ricdom では render 関数 1 つに収まっています。`v-model` や `v-on:click` のような
拡張属性は無く、`<input>` の `value` と `oninput`、`<button>` の `onclick` という**標準の属性をそのまま**使っています。
覚えることが「HTML と JavaScript」以外に増えないのが、ricdom が小さくいられる理由です。

(React のサンプルは、class コンポーネントの時代の比較だったので今回は省きました。)

## 13. UI 部品はこうして生まれた

JAVIS の記事の末尾には「ライブラリ化テスト中」として、`ui_range(_d, 'r')` や `ui_hover(...)`、そして
「data から view を自動生成する `create_ui(_d)`」が載っていました。あれが RicUI の、そして `ricdom/ui` の始まりです。

8 章の HSLA で作った `control()` を思い出してください。**要素を返す関数**にまとめただけで、部品になりました。
`ricdom/ui` の 30 部品も、根っこは同じです。呼び方もタグと同じで、`uiButton({ variant: 'primary' }, 'OK')` のように書きます。

```js
// ricdom/ui の uiRange も、根っこはこういう関数です (実物は、値の表示・ホイール操作・a11y 属性が付く)
const uiRange = ({ value, min = 0, max = 100, oninput }) =>
  input({ type: 'range', value, min, max, oninput, class: 'ric-range' });
```

自作の部品も、props を先に、子をその後ろにいくつでも、という同じ呼び方にするには、関数を `component()` で包みます。
関数には、props と子が分けて渡ります。

```html live
<div id="app"></div>
<script>
const { button, div, strong } = ricdom.tags;

const card = ricdom.component(({ title, ...rest }, children) => div(
  { ...rest, style: { padding: '10px', border: '1px solid #999' } },
  strong(title),
  div(children),
));

ricdom.createApp('#app', { hu: 111 }, (s) => card(
  { title: 'カード' },
  `hu: ${s.hu} `,
  button({ onclick: () => { s.hu++; } }, 'hu++'),
));
</script>
```

HTML のタグも、`ricdom/ui` の部品も、自作の部品も、どれも `f(props, ...children)` で呼び、props は省略できます。
覚える呼び方は 1 つだけです (`uiIcon` と `bind…` は、props の前に 1 つ渡します。アイコンのデータか、state とそのキーです)。

### 状態を持つ部品

ボタンや入力欄のような部品は、呼ぶたびに要素を返すだけの関数です。これに対して、タブ・ダイアログ・メニューのような部品は、
「いまどのタブが選ばれているか」「開いているか」を自分で覚えています。こういう部品は、名前が `create` で始まります
(`createUiTabs` / `createDialog` / `createMenu` / `createToast` など)。

書き方は、次の例に全部入っています。部品を **state に置き**、render の中で**描き**、イベントの中で**変えて**います。

```html live
<div id="app"></div>
<script>
const { button, div } = ricdom.tags;
const { createUiTabs, createTheme } = ricdomUI;

ricdom.createApp('#app', {
  theme: createTheme({ palette: 'light' }),
  hu: 111,
  tabs: createUiTabs({
    items: [
      { key: 'a', label: 'A', children: '最初のページ' },
      { key: 'b', label: 'B', children: (s) => `hu: ${s.hu}` },
    ],
  }),
}, (s) => div(
  s.tabs(),
  button({ onclick: () => { s.tabs.value = 'b'; } }, 'B を開く'),
  button({ onclick: () => { s.hu++; } }, 'hu++'),
  div(`選ばれているタブ: ${s.tabs.value}`),
));
</script>
```

この例は `ricdom/ui` を使うので、自分で動かすときは、読み込みが次の 3 行になります。`createTheme()` は、部品の色・余白・角・動きを決める
テーマです (部品の大きさは文字の大きさで決まります)。これも部品で、state に置くと、そのアプリにテーマが当たります。

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom-ui.css">
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom.iife.js"></script>
<script src="https://cdn.jsdelivr.net/npm/ricdom@2.0.0-alpha.60/dist/ricdom-ui.iife.js"></script>
```

規則は 4 つです。

1. **state に置く。** `tabs: createUiTabs({ … })` のように、設定と中身を渡して作り、state の 1 段目に置きます。置くことが登録です。
   置いていない部品 (render の中で作った部品や、1 段目より深くに置いた部品) は、エラーを 1 回出して、何も描きません
2. **指定は、オブジェクトのプロパティと同じように読み書きする。** 作るときは `createUiTabs(props)`、描くときは render の中で
   `s.tabs()` です (こう描くのは `createUi…` の部品だけです)。render の外 (イベントの関数の中など) で `s.tabs.value = 'b'` と代入すると変わり、画面は部品が描き直します。
   いまの指定は `s.tabs.value` で読めます。ふつうのプロパティなので、
   `bindSelect(s.tabs, 'value', …)` も使えます
3. **値は渡したときのまま、関数は描くたび。** `children: '最初のページ'` のように値で渡したものは、渡したときの内容のままです。
   `children: (s) => …` のように関数で渡すと、描くたびに、アプリの state を引数にして呼ばれます。ですから、**state を読む中身は
   関数で渡します** (値で渡すと、最初の内容のまま変わりません)。`on…` 以外の指定は、どれも関数で渡せます
   (例外は 1 つ。メニューとポップオーバーの `open` は `true` か `false` で書きます)
4. **利用者が変えたら、部品が自分の指定を書き換える。** タブを押すと、部品の `value` が変わります。そのときに何かしたければ、
   `onValueChange: (next) => { … }` を渡します。2 番目の引数 `detail` で、何が変えたかがわかります
   (`detail.reason` は `'user'`、アプリのコードが変えたときは `'api'`。ダイアログでは、閉じ方の
   `'close-button'`・`'escape'`・`'overlay'` になります)

ほかの部品も、同じ名前を使います。開いているかは `open`、選んでいるものは `value`、大きさは `size` で、変わったときに呼ばれるのは
`onOpenChange` / `onValueChange` / `onSizeChange` です。たとえばダイアログは、こう書きます。

```js
// state に置く。本文は state を読むので、関数で渡す
dlg: createDialog({ title: '確認' }, (s) => `hu は ${s.hu} です`),

// イベントの中:    s.dlg.open = true        … 開く (ダイアログは画面の中央に出る)
//                  s.dlg.open = false       … 閉じる
// どこからでも:    s.dlg.open               … 開いていれば true
// render では s.dlg() を呼ばない。ダイアログには画面の場所が無い。自分のボタンから開く:
//                  uiButton({ onclick: () => { s.dlg.open = true; } }, '開く')
```

render で呼ぶ部品は、名前でわかります。名前が `createUi` で始まる部品 (`createUiTabs`) は画面の場所に出るので、`uiButton` と
同じく render のその場所で呼びます。`create` だけで始まる部品 (`createDialog`・`createMenu`・`createToast`) は画面に場所が
無いので、render では呼びません。

### データから UI を作る部品

そして「data から UI を自動生成する」は、**`createUiTweakPanel`** になりました。オブジェクトを渡すと、数値と文字列には入力欄、真偽値には
checkbox、色の文字列には色の選択、入れ子のオブジェクトには折りたたみフォルダが自動で生えます。dat.GUI や Tweakpane と同じ発想ですが、
**ricdom の state をそのまま渡せる**ので、調整した値がそのままアプリに効きます。これも `create` で始まる部品なので、state に置きます。

```html live
<div id="app"></div>
<script>
const { div } = ricdom.tags;
const { createTheme, createUiTweakPanel } = ricdomUI;

ricdom.createApp('#app', {
  theme: createTheme({ palette: 'light' }),
  box: { size: 60, round: 8, color: '#ee7777', shadow: true },
  tweak: createUiTweakPanel({
    title: 'box',
    data: (s) => s.box,
    keys: { size: { type: 'range', min: 20, max: 120 }, round: { type: 'range', min: 0, max: 60 } },
  }),
}, (s) => div(
  { style: { display: 'flex', gap: '24px', alignItems: 'center' } },
  s.tweak(),
  div({
    style: {
      width: `${s.box.size}px`,
      height: `${s.box.size}px`,
      borderRadius: `${s.box.round}px`,
      background: s.box.color,
      boxShadow: s.box.shadow ? '0 6px 16px rgba(0, 0, 0, 0.35)' : 'none',
    },
  }),
));
</script>
```

`data: (s) => s.box` が「state のこの部分をパネルにする」という指定です。行の種類は値の型から決まり、`keys` で一部だけ上書きできます
(ここでは 2 つの数値を slider にしています)。

バリデーションも同じ発想で書けます。「入力が正しくないときはボタンを押せない」は、`disabled: !isValid(s)` を render の中で
計算するだけです。チェックして、ダメなら alert で叱る UI より、押せる・押せないがリアルタイムに変わる UI の方が、利用者に優しい。
JAVIS の記事ではこのために SimpleValidator.js という別ライブラリを用意していましたが、ricdom では render 関数の中の式で足ります。

部品の作り方と使い方の詳細は、[GUIDE.md](GUIDE.md) (実践ガイド、英語) の §4〜§8 と、[サンプル](../examples/index.html) の 02 以降へ。

## 14. API

ここで ricdom コアの API を解説します。「1 つ」と言いましたが、正確には **`createApp()` と、その戻り値が持つ 3 つのメソッドと 3 つのプロパティ**、
それに、すでに使ってきた要素を書くための 2 つの道具 **`tags`** (1 章) と **`component()`** (13 章) です
(ほかに、ricdom の版の文字列 `version` があります)。

### `createApp(target, state, render, options?)`

| 引数 | 型 | 説明 |
|---|---|---|
| `target` | 文字列 or 要素 | 描画先。文字列なら `document.querySelector()` に渡される。見つからなければ `DOMContentLoaded` を 1 回待ち、それでも無ければ `console.error` して何もしない app を返す (例外は投げない) |
| `state` | オブジェクト | 監視するデータ。**浅く**監視する (1 段目と 2 段目まで。3 段目以降は 15 章)。状態を持つ部品 (`createUiTabs` など) も、ここの 1 段目に置く (13 章) |
| `render` | 関数 `(s) => node` | 描画関数。`s` に state (の監視版) が渡る。要素 (タグの関数の戻り値) / 配列 / 文字列 / 数値 / `null` を返す |
| `options.portalTo` | 要素 | ダイアログやメニューのように、画面の手前に出す部品を描く先。省略すると、`target` の中に自動で用意される ([SPEC.md](SPEC.md) §7、英語) |

**戻り値**: `state` を監視する Proxy (`app`)。`app.hu = 1` のように代入すると再描画が予約されます。`createApp()` は
**同期で初回描画**するので、戻った時点で DOM はできています。

戻り値 `app` のメソッドとプロパティ:

| 名前 | 説明 |
|---|---|
| `app.renderNow()` | 予約を待たず、今すぐ同期で描画する |
| `app.nextRender()` | 予約されている描画が終わったら解決する Promise。予約が無いと解決しない (「反映済みを保証したいだけ」なら `renderNow()`) |
| `app.unmount()` | 監視を止め、部品を破棄し、アプリが描いたものを画面から消す。JAVIS の「`bind()` が外せない」はこれで解消 |
| `app.refs` | `ref: '名前'` を付けた要素を、名前で取り出す `Map` (11 章) |
| `app.render` | 描画関数。関数を代入すると差し替わり、その場で同期で描き直す |
| `app.ignore` | この下に置いたデータは監視しない (キャッシュなど、画面に関係ないものの置き場) |

### 描画のタイミング

JAVIS.js は `_Hz` (既定 144) で state を**ポーリング**していました。ricdom は Proxy なので代入の瞬間に分かり、
`requestAnimationFrame` で次のフレームにまとめて描画します (同じフレーム内で 100 回代入しても描画は 1 回)。
ウィンドウが隠れていて rAF が止まる環境 (Electron の最小化など) のために、200ms の setTimeout も併設しています。

## 15. ここまでで触れなかったこと

この文書は JAVIS の記事と同じ範囲 (コア) だけを扱いました。ricdom にはこの先があります。

- **浅い監視と、深い代入の作法**: `s.user.name = 'x'` までは監視されますが、`s.user.address.city = 'y'` は監視されません。
  変えた階層をコピーして差し替えます (`s.user = { ...s.user, address: { ...s.user.address, city: 'y' } }`)。
  配列も同じ規則で、`s.items.push(x)` や `s.items[i] = x` は監視されます (12 章) が、`s.items[i].done = true` は監視されません。
  10 章で、配列の中の点を動かした (`p.x += …`) あとに配列を差し替えていたのはこのためです。
  そこまで深い代入は ricdom を通らない、ただの JavaScript の代入なので、知らせは出ません
- **`key`**: リストの並べ替えで DOM を使い回すためのキー。兄弟内で一意にします
- **島 (island)**: `div({ island: true })` と書くと、その中は ricdom が触りません。`<canvas>` や外部ライブラリの置き場です
- **UI 部品 `ricdom/ui`**: ボタン・入力・dialog・menu・popover・toast・tooltip・splitter・tabs・accordion・tweak パネル・
  Markdown 表示など 30 部品。JAVIS の振り返りで「ありがたい」と書いたアコーディオン・タブ・プルダウン・スプリッターは全部あります。
  CSS は 1 枚 (`ricdom-ui.css`。**自分の CSS より前に読み込みます**。後に読むと、同じ強さの自分の指定が黙って負けます)、
  テーマは 7 種 (曇りガラスの glass を含む) と、OS の明暗に従う `auto`。部品の大きさは、ページの文字の大きさで決まります
- **アクセシビリティ**: dialog の focus trap、menu の矢印キー、tabs の roving tabindex などは部品が面倒を見ます

続きは [GUIDE.md](GUIDE.md) (部品・テーマ・Electron・v1 からの移行を扱う実践ガイド、英語) の §3 以降と、[examples/](../examples/index.html) のサンプルへ。

---

## 振り返り: JAVIS のデメリットは ricdom でどうなったか

JAVIS の記事の末尾に、2024 年の振り返りメモがありました。ricdom (v2) でどうなったかを並べておきます。

| JAVIS のデメリット (2024) | ricdom (2026) |
|---|---|
| 知られていない | 変わらず。これはライブラリの出来ではなく発信の問題なので、この文書とサンプルを公開するところから |
| JSAN 記法が独自で普及しにくい | 普通のオブジェクトを返す、普通の関数の呼び出しに。覚える独自の記法が無い。TypeScript の型も付く |
| UI 部品が少ない、自作するしかない | `ricdom/ui` に 30 部品。社内 14 アプリで使われて穴を塞いだもの |
| resize イベントが 1 テンポ遅れる | splitter / scrollPane は rAF で実測して追従。ポーリング (`_Hz`) そのものが無くなった |
| `bind()` が外せない | `app.unmount()` |
| ローカル CSS がほしい | CSS は 1 枚配布 + `--ric-*` の CSS 変数。テーマはアプリごとに state の `createTheme()` で当てる (同一ページに別テーマが共存できる) |

メリットの方 (軽い、使いやすい、直接 DOM を更新するので速い) は、そのまま引き継いでいます。コアは gzip 約 5.3KB です。
