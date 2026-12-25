// `<script>` で読むファイル (`ricdom.iife.js`・`.min.js`) の入口。公開 API を、グローバルの `ricdom` に置く。
// ricdom-ui.ts・ricdom-md-editor.ts も同じ形。
//
// 形の決まり: 中の名前は、変えられない・消せない・足せない (`import * as ricdom from 'ricdom'` と同じ)。グローバルそのものは
// 差し替えられる。tests/browser/iifeGlobals.test.ts が、6 本とも確かめる。
//   - 名前の一覧は書かない: `import *` を写すので、公開する物を足したときに、ここを直し忘れることが無い。
//   - esbuild の globalName (`var ricdom = …`) は使わない: 関数の中で eval する読み方 (1 枚の HTML に縮めて入れるアプリがある)
//     では、var が外に出ない。それに、名前を getter で包む汎用の補助が付いて、1 本が 120〜160 バイト大きくなる (gzip)。
import * as api from '../index.js';

Object.assign(globalThis, { ricdom: Object.freeze({ ...api }) });
