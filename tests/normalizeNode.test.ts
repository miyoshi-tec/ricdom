// normalizeNode / normalizeStyle / normalizeClass / isJsonEqual / normalizeChildren の単体テスト。
// v1 (tests/normalize_ric_node.test.js, tests/normalize_style.test.js, tests/is_json_equal.test.js) の
// コア相当を移植。

import { describe, expect, it } from 'vitest';
import { isJsonEqual, normalizeChildren, normalizeClass, normalizeNode, normalizeStyle } from '../src/normalize.js';
import type { RicNode } from '../src/types.js';
import { captureConsole } from './_helpers/console.js';

describe('normalizeNode', () => {
  it('文字列/数値はテキストノードになる', () => {
    expect(normalizeNode('hello')).toEqual({ kind: 'text', text: 'hello' });
    expect(normalizeNode(42)).toEqual({ kind: 'text', text: '42' });
  });

  it('class は string/array/Record<string,boolean> の 3 形態を正規化できる', () => {
    const a = normalizeNode({ tag: 'div', class: 'foo bar' });
    const b = normalizeNode({ tag: 'div', class: ['foo', 'bar', ''] });
    const c = normalizeNode({ tag: 'div', class: { foo: true, bar: true, baz: false } });
    expect(a.kind === 'element' && a.class).toEqual(['foo', 'bar']);
    expect(b.kind === 'element' && b.class).toEqual(['foo', 'bar']);
    expect(c.kind === 'element' && c.class).toEqual(['foo', 'bar']);
  });

  it('key は string/number をそのまま保持し、未指定は null になる', () => {
    const withKey = normalizeNode({ tag: 'li', key: 'a' });
    const noKey = normalizeNode({ tag: 'li' });
    expect(withKey.kind === 'element' && withKey.key).toBe('a');
    expect(noKey.kind === 'element' && noKey.key).toBe(null);
  });

  it('island: true を保持する (省略時は false)', () => {
    const island = normalizeNode({ tag: 'canvas', island: true });
    const normal = normalizeNode({ tag: 'div' });
    expect(island.kind === 'element' && island.island).toBe(true);
    expect(normal.kind === 'element' && normal.island).toBe(false);
  });

  it('tag/id/class/style/children/ref/key/island 以外は attrs に集約される', () => {
    const n = normalizeNode({ tag: 'input', type: 'text', placeholder: 'x', disabled: true } as never);
    expect(n.kind === 'element' && n.attrs).toEqual({ type: 'text', placeholder: 'x', disabled: true });
  });
});

describe('normalizeStyle', () => {
  it('未指定は空オブジェクト', () => {
    expect(normalizeStyle(undefined)).toEqual({});
  });

  it('ハイフンケースをキャメルケースに変換する', () => {
    expect(normalizeStyle({ 'padding-top': '4px' })).toEqual({ paddingTop: '4px' });
  });

  it('CSS Custom Property (--*) は変換しない', () => {
    expect(normalizeStyle({ '--ric-color-bg': '#000' })).toEqual({ '--ric-color-bg': '#000' });
  });

  it('複数キーを同時に正規化する', () => {
    expect(normalizeStyle({ color: 'red', fontSize: 14 })).toEqual({ color: 'red', fontSize: 14 });
  });

  it('undefined・null・false の値は、書いていないのと同じ。0 と空文字は残す', () => {
    expect(normalizeStyle({ color: undefined, top: null, left: false, margin: 0, width: '' } as never)).toEqual({ margin: 0, width: '' });
  });
});

describe('normalizeClass', () => {
  it('文字列は空白区切りで分割する', () => {
    expect(normalizeClass('a  b')).toEqual(['a', 'b']);
  });
  it('未指定/空文字は空配列', () => {
    expect(normalizeClass(undefined)).toEqual([]);
    expect(normalizeClass('')).toEqual([]);
  });
});

describe('isJsonEqual', () => {
  it('プリミティブの同値比較', () => {
    expect(isJsonEqual(1, 1)).toBe(true);
    expect(isJsonEqual(1, 2)).toBe(false);
    expect(isJsonEqual('a', 'a')).toBe(true);
  });

  it('配列の再帰比較 (長さ不一致は false)', () => {
    expect(isJsonEqual([1, 2], [1, 2])).toBe(true);
    expect(isJsonEqual([1, 2], [1, 2, 3])).toBe(false);
  });

  it('オブジェクトの再帰比較 (キー数不一致は false)', () => {
    expect(isJsonEqual({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true);
    expect(isJsonEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });

  it('関数は参照同一性で比較する', () => {
    const fn = () => {};
    expect(isJsonEqual(fn, fn)).toBe(true);
    expect(isJsonEqual(fn, () => {})).toBe(false);
  });

  it('値が undefined のキーと、無いキーは違う', () => {
    expect(isJsonEqual({ a: undefined }, { b: 1 })).toBe(false);
    expect(isJsonEqual({ a: undefined }, { b: undefined })).toBe(false);
  });

  it('null と object の混在をクラッシュせず false にする', () => {
    expect(isJsonEqual(null, { a: 1 })).toBe(false);
    expect(isJsonEqual({ a: 1 }, null)).toBe(false);
  });
});

describe('normalizeChildren', () => {
  it('ネストした配列を平坦化する', () => {
    expect(normalizeChildren([['a', 'b'], 'c'])).toEqual(['a', 'b', 'c']);
  });
  it('描かない値 (null・false・undefined・空の配列) を落とす', () => {
    expect(normalizeChildren(['a', null, false, undefined, [], 'b'])).toEqual(['a', 'b']);
    expect(normalizeChildren(null)).toEqual([]);
  });
  it('置けない物 (true・tag の無いオブジェクト・関数) は、知らせて落とす', () => {
    const errors = captureConsole('error');
    expect(normalizeChildren(['a', true, {}, () => 1, { tag: 'p', children: [true, 'b'] }] as unknown as RicNode)).toEqual(['a', { tag: 'p', children: ['b'] }]);
    expect(errors.messages().length).toBe(4);
    errors.restore();
  });
  it('children は、1 つでも配列でも、入れ子の中まで配列にそろえる', () => {
    expect(normalizeChildren({ tag: 'ul', children: { tag: 'li', children: 'x' } })).toEqual([{ tag: 'ul', children: [{ tag: 'li', children: ['x'] }] }]);
  });
  it('書いた物とは別の物になる (class・style・children をあとで変えても変わらない)。島の children には触らない', () => {
    const raw = { tag: 'p', class: { on: true, off: false }, style: { left: '1px' }, children: ['a'] };
    const drawn = normalizeChildren(raw);
    raw.class.off = true;
    raw.style.left = '2px';
    raw.children.push('b');
    expect(drawn).toEqual([{ tag: 'p', class: ['on'], style: { left: '1px' }, children: ['a'] }]);
    const kids = [['x']];
    expect((normalizeChildren({ tag: 'div', island: true, children: kids })[0] as { children: unknown }).children).toBe(kids);
  });
});
