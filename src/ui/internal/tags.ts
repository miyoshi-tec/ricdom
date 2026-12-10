// ricdom/ui — 部品の中で使うタグの関数 (2.0.0-alpha.42、設計書 §65)
//
// 公開の `tags` (Proxy) は使わず、使うタグだけを createTag で作る。ui の配布物に Proxy を入れないためと、
// ここに無いタグを書いたときに import の時点でエラーになるため。tags.ts は状態を持たないので、
// コアと ui の配布物にそれぞれ入っていても問題ない (ui はコアに実行時の依存を持たない)。

import { createTag } from '../../tags.js';

export const a = /* @__PURE__ */ createTag('a');
export const blockquote = /* @__PURE__ */ createTag('blockquote');
export const button = /* @__PURE__ */ createTag('button');
export const code = /* @__PURE__ */ createTag('code');
export const div = /* @__PURE__ */ createTag('div');
export const em = /* @__PURE__ */ createTag('em');
export const fieldset = /* @__PURE__ */ createTag('fieldset');
export const h2 = /* @__PURE__ */ createTag('h2');
export const hr = /* @__PURE__ */ createTag('hr');
export const img = /* @__PURE__ */ createTag('img');
export const input = /* @__PURE__ */ createTag('input');
export const label = /* @__PURE__ */ createTag('label');
export const legend = /* @__PURE__ */ createTag('legend');
export const li = /* @__PURE__ */ createTag('li');
export const ol = /* @__PURE__ */ createTag('ol');
export const option = /* @__PURE__ */ createTag('option');
export const p = /* @__PURE__ */ createTag('p');
export const path = /* @__PURE__ */ createTag('path');
export const pre = /* @__PURE__ */ createTag('pre');
export const section = /* @__PURE__ */ createTag('section');
export const select = /* @__PURE__ */ createTag('select');
export const span = /* @__PURE__ */ createTag('span');
export const strong = /* @__PURE__ */ createTag('strong');
export const svg = /* @__PURE__ */ createTag('svg');
export const table = /* @__PURE__ */ createTag('table');
export const tbody = /* @__PURE__ */ createTag('tbody');
export const td = /* @__PURE__ */ createTag('td');
export const textarea = /* @__PURE__ */ createTag('textarea');
export const th = /* @__PURE__ */ createTag('th');
export const thead = /* @__PURE__ */ createTag('thead');
export const tr = /* @__PURE__ */ createTag('tr');
export const ul = /* @__PURE__ */ createTag('ul');
