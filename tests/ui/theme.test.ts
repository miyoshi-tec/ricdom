// applyTheme (設計書 §4、§72、§87)。createTheme (部品) は tests/browser/themePart.test.ts と tests/ui/themePart.test.ts
//
// 2.0.0-alpha.55 (CSS の B 案): applyTheme が要素に書くのは、属性 data-ricdom-theme (パレットの名前) と、
// style の指定に書いた物だけになった。パレットの値 (色・角・動き・すりガラス) は CSS にあり、属性で選ばれる。
// 色が実際にどうなるか (明暗・すりガラスの読みやすさ・OS の設定) は実ブラウザで確かめる:
//   tests/browser/uiTheme.test.ts・themeAuto.test.ts・uiGlassTheme.test.ts・uiAccentText.test.ts

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, palettes } from '../../src/ui/theme.js';
import { captureConsole } from '../_helpers/console.js';

describe('applyTheme: 属性と style', () => {
  it.each(palettes)('palette %s は data-ricdom-theme にその名前を書く (style には何も書かない)', (palette) => {
    const el = document.createElement('div');
    applyTheme(el, { palette });
    expect(el.getAttribute('data-ricdom-theme')).toBe(palette);
    expect(el.getAttribute('style')).toBeNull();
  });

  it('palette を省くと light', () => {
    const el = document.createElement('div');
    applyTheme(el);
    expect(el.getAttribute('data-ricdom-theme')).toBe('light');
  });

  it('style は、CSS の変数も、ふつうのプロパティ (camelCase) も書ける', () => {
    const el = document.createElement('div');
    applyTheme(el, { style: { '--ric-color-accent': '#be185d', '--ric-space': '.25em', fontSize: '14px', backgroundColor: 'transparent' } });
    expect(el.style.getPropertyValue('--ric-color-accent')).toBe('#be185d');
    expect(el.style.getPropertyValue('--ric-space')).toBe('.25em');
    expect(el.style.getPropertyValue('font-size')).toBe('14px');
    expect(el.style.getPropertyValue('background-color')).toBe('transparent');
  });

  it('前回書いた style のうち、今回の指定に無い物は消す。アプリが自分で書いた inline style には触らない', () => {
    const el = document.createElement('div');
    el.style.setProperty('--app-x', '1');
    el.style.width = '10px';
    applyTheme(el, { palette: 'cyber', style: { '--ric-space': '1em', fontSize: '20px' } });
    applyTheme(el, { palette: 'dark', style: { fontSize: '18px' } });
    expect(el.style.getPropertyValue('--ric-space')).toBe('');
    expect(el.style.getPropertyValue('font-size')).toBe('18px');
    expect(el.style.getPropertyValue('--app-x')).toBe('1');
    expect(el.style.width).toBe('10px');
    expect(el.getAttribute('data-ricdom-theme')).toBe('dark');
  });

  it('同じ指定で呼び直しても、要素に何も書かない (属性も style も変わらなければ書き換えない)', () => {
    const el = document.createElement('div');
    applyTheme(el, { palette: 'teal', style: { '--ric-space': '1em' } });
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(el, { attributes: true });
    applyTheme(el, { palette: 'teal', style: { '--ric-space': '1em' } });
    expect(observer.takeRecords()).toEqual([]);
    observer.disconnect();
    expect(changes).toEqual([]);
  });

  it('無効な要素を渡すと console.error して何もしない (throw しない)', () => {
    const error = captureConsole('error');
    expect(() => applyTheme(null as unknown as Element)).not.toThrow();
    expect(() => applyTheme({} as Element)).not.toThrow();
    const TOLD = 'ricdom: the first argument of applyTheme must be a DOM element.';
    expect(error.messages()).toEqual([TOLD, TOLD]);
    error.restore();
  });
});

describe('applyTheme: 間違いを知らせる (開発用のビルド)', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => warnSpy.mockRestore());

  it('無効なパレットの名前は、使える名前を添えて知らせ、light にする', () => {
    const el = document.createElement('div');
    applyTheme(el, { palette: 'nope' as unknown as 'light' });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]![0])).toContain(`palette "nope" is not valid (valid: ${palettes.join(' / ')})`);
    expect(el.getAttribute('data-ricdom-theme')).toBe('light');
  });

  it('applyTheme を呼ぶたびに知らせる (「1 回だけ」ではない)', () => {
    const el = document.createElement('div');
    applyTheme(el, { palette: 'nope' as unknown as 'light' });
    applyTheme(el, { palette: 'nope' as unknown as 'light' });
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });

  it('正しい指定と、省いたときは知らせない', () => {
    applyTheme(document.createElement('div'), { palette: 'auto', style: { '--ric-space': '1em' } });
    applyTheme(document.createElement('div'), {});
    expect(warnSpy).not.toHaveBeenCalled();
  });

  // 2.0.0-alpha.45 までの theme、alpha.54 までの density・fontSize・vars は、知らない指定として知らせる
  // (互換の処理は持たない。オーナー決定、alpha.55)。書いた値は使わない。
  it.each(['theme', 'density', 'fontSize', 'vars'])('無くした指定 %s は、使える名前を添えて知らせる', (key) => {
    const el = document.createElement('div');
    applyTheme(el, { [key]: 'x' } as unknown as Parameters<typeof applyTheme>[1]);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]![0])).toBe(`ricdom: applyTheme has no option "${key}". Available: palette, style`);
    expect(el.getAttribute('style')).toBeNull();
  });

  it('style の undefined・null・false は、書いていないのと同じ (前の値は消える)', () => {
    const el = document.createElement('div');
    for (const none of [undefined, null, false] as const) {
      applyTheme(el, { style: { '--ric-space': '1em', color: 'red' } });
      applyTheme(el, { style: { '--ric-space': none, color: none } });
      expect([el.style.getPropertyValue('--ric-space'), el.style.color]).toEqual(['', '']);
    }
  });
});
