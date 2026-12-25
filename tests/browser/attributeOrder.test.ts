// 実ブラウザ: 書く順で結果が変わる属性と style (2.0.0-alpha.60、正式版の前のソース監査)。

import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { setupApp } from '../_helpers/dom.js';

describe('実ブラウザ: 書く順で結果が変わる属性と style', () => {
  it('個別の指定から一括の指定に替えても、一括の指定が残る', () => {
    const el = setupApp();
    const app = createApp(el, { all: false }, (s) => tags.div({ style: s.all ? { background: 'red', padding: '10px', margin: '1px' } : { backgroundColor: 'blue', paddingLeft: '5px', margin: '1px', marginTop: '7px' } }));
    app.all = true;
    app.renderNow();
    const { backgroundColor, paddingLeft, marginTop } = getComputedStyle(el.firstElementChild!);
    expect([backgroundColor, paddingLeft, marginTop]).toEqual(['rgb(255, 0, 0)', '10px', '1px']);
  });

  it('range の value を max や type より前に書いても、最初の描画から正しい', () => {
    const el = setupApp();
    const app = createApp(el, { v: 500 }, (s) => [tags.input({ value: s.v, type: 'range', min: 0, max: 1000 } as never), tags.input({ type: 'range', value: 0.25, step: 0.05, max: 1 })]);
    const read = (): string[] => [...el.querySelectorAll('input')].map((i) => i.value);
    expect(read()).toEqual(['500', '0.25']);
    app.v = 700;
    app.renderNow();
    expect(read()).toEqual(['700', '0.25']);
  });
});
