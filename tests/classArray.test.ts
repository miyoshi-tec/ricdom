// class の配列に条件の値 (false / null / undefined) を入れられる (2.0.0-alpha.52)。
//
// children は `cond && node` を受けるので、class でも `['card', s.open && 'open']` と書きたくなる。
// コアは前から配列の中の偽の値を取り除いていた (normalizeClass の filter(Boolean)) のに、型は
// `string[]` で通らず、資料にも書いていなかった。そのうえ ui の部品 (uiButton など) は class を
// mergeClass で連結するとき偽の値を取り除かず、`<button class="ric-button card false">` になっていた。
// 実行時の動き・型・資料をそろえる。

import { describe, expect, expectTypeOf, it } from 'vitest';
import { createApp, tags } from '../src/index.js';
import type { ClassValue } from '../src/index.js';
import { uiButton } from '../src/ui/button.js';
import { uiRow } from '../src/ui/row.js';
import { createUiMdEditor } from '../src/mdEditor/mdEditor.js';
import { setupApp } from './_helpers/dom.js';

const { div } = tags;

describe('class の配列の中の false / null / undefined は取り除かれる', () => {
  it('型: ClassValue の配列は string | false | null | undefined を受ける', () => {
    expectTypeOf<['a', false, null, undefined]>().toMatchTypeOf<ClassValue>();
    const open = false as boolean;
    const node = div({ class: ['card', open && 'open', null, undefined] });
    expect(node.class).toEqual(['card', false, null, undefined]); // 関数記法は渡した物をそのまま持つ
  });

  it('コアの要素: 偽の値は class にならない。変わると付け外しされる', () => {
    const app = setupApp();
    const handle = createApp('#app', { open: false }, (s) => ({ tag: 'div', id: 'box', class: ['card', s.open && 'open', null, undefined] }));
    handle.renderNow();
    const box = app.querySelector('#box')!;
    expect(box.className).toBe('card');
    handle.open = true;
    handle.renderNow();
    expect(box.className).toBe('card open');
    handle.open = false;
    handle.renderNow();
    expect(box.className).toBe('card');
  });

  it('ui の部品 (uiButton・uiRow): 偽の値は class にならない', () => {
    const open = false as boolean;
    expect((uiButton({ class: ['wide', open && 'open', null, undefined] }, 'OK') as { class: string }).class).toBe('ric-button wide');
    expect((uiRow({ class: ['bar', open && 'open'] }) as { class: string }).class).toBe('ric-row bar');
    expect((uiButton({ class: ['wide', !open && 'open'] }, 'OK') as { class: string }).class).toBe('ric-button wide open');
  });

  it('ui の部品を描いた DOM にも "false" という class は付かない', () => {
    const app = setupApp();
    const handle = createApp('#app', { open: false }, (s) => uiButton({ id: 'b', class: ['wide', s.open && 'open'] }, 'OK'));
    handle.renderNow();
    expect(app.querySelector('#b')!.className).toBe('ric-button wide');
  });

  it('md-editor の wrapperClass も同じ', () => {
    const app = setupApp();
    const open = false as boolean;
    const handle = createApp('#app', { ed: createUiMdEditor({ wrapperClass: ['note', open && 'open'] }) }, (s) => s.ed());
    handle.renderNow();
    expect(app.querySelector('.ric-md-editor')!.className).toBe('ric-md-editor note');
  });
});
