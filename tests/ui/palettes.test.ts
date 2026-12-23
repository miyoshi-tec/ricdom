// `palettes`: テーマの色 (`palette`) に渡せる名前の一覧 (設計書 §80、2.0.0-alpha.50)。
//
// きっかけ: AI 4 件にアプリを書かせた評価で、テーマを使った 3 件とも、7 個の名前を資料から手で
// 写していた。取り込み側のアプリにも、自前の配列を持つものが 4 つあった。名前を知っているのは
// ライブラリなので、ライブラリが一覧を出す。
//
// 名前を書く場所は、型 (ThemeName) と、名前の一覧 (theme.ts の PALETTE_NAMES) の 2 か所だけ (過不足は型のエラーになる)。
// 一覧・警告の文・値の選択は、一覧から作る。ここでは、その 3 つが同じ一覧から出ていることを確かめる。
// 2.0.0-alpha.55 (CSS の B 案): 名前ごとの値は CSS にある。'auto' (OS の明暗に従う) を足した。
// 密度と文字の大きさの指定は無くした (`densities` と `fontSizes` も無い)。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/index.js';
import * as ui from '../../src/ui/index.js';
import { buildStylesheet } from '../../src/ui/cssTemplates.js';
import { applyTheme, bindSelect, createTheme, palettes } from '../../src/ui/index.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('palettes', () => {
  it('palette に渡せる名前が、決まった順に入っている', () => {
    expect([...palettes]).toEqual(['light', 'dark', 'teal', 'cyber', 'aqua', 'glass', 'glass-dark', 'auto']);
  });

  it('一覧のどの名前も、警告なしでテーマになり、CSS にその名前の規則がある', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const css = buildStylesheet();
    for (const name of palettes) {
      const el = document.createElement('div');
      document.body.appendChild(el);
      applyTheme(el, { palette: name });
      expect(el.getAttribute('data-ricdom-theme')).toBe(name);
      // light と auto は既定の値 (:where(:root)) そのもの。light は color-scheme だけ、auto は規則を持たない (light dark のまま)
      if (name !== 'auto') expect(css).toContain(`[data-ricdom-theme="${name}"]`);
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it('知らない名前の警告は、同じ一覧を並べる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const el = document.createElement('div');
    // @ts-expect-error 型に無い名前
    applyTheme(el, { palette: 'neon' });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain(`(valid: ${palettes.join(' / ')})`);
  });

  it('選択欄の候補に、そのまま渡せる', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app = createApp('#app', { theme: createTheme({ palette: 'light' }) }, (s) => bindSelect(s.theme, 'palette', { options: palettes }));
    const select = document.querySelector('select')!;
    expect([...select.options].map((o) => o.value)).toEqual([...palettes]);
    select.value = 'teal';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(app.theme.palette).toBe('teal');
    app.unmount();
  });

  // 2.0.0-alpha.57: 配っている一覧は、テーマの検査が使う配列そのもの。書き換えられると、ページのほかのアプリの検査まで変わる
  it('書き換えられない (凍結してある)', () => {
    expect(Object.isFrozen(palettes)).toBe(true);
    expect(() => (palettes as string[]).push('neon')).toThrow(TypeError);
    expect(() => (palettes as string[]).sort()).toThrow(TypeError);
    expect(palettes.length).toBe(8);
  });

  it('state の 1 段目に置いても、読む・選択欄に渡す・写して入れ替える、ができる (1 段目の配列は追跡の Proxy になる)', () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app = createApp('#app', { list: palettes, theme: createTheme({ palette: 'light' }) }, (s) => [
      bindSelect(s.theme, 'palette', { options: s.list }),
      { tag: 'ul', children: s.list.map((name) => ({ tag: 'li', children: [name] })) },
    ]);
    const shown = (): string[][] => ['option', 'li'].map((tag) => [...document.querySelectorAll(tag)].map((el) => el.textContent!));
    expect(shown()).toEqual([[...palettes], [...palettes]]);
    expect([app.list.length, app.list.indexOf('teal'), app.list.includes('auto'), [...app.list].length]).toEqual([8, 2, true, 8]);
    expect(JSON.stringify(app.list)).toBe(JSON.stringify(palettes));
    app.list = app.list.filter((name) => name !== 'auto');
    app.renderNow();
    expect(shown()).toEqual([palettes.slice(0, 7), palettes.slice(0, 7)]);
    expect(palettes.length).toBe(8);
    app.unmount();
  });

  it('densities と fontSizes は無い', () => {
    expect(Object.keys(ui).filter((name) => /^(densities|fontSizes)$/.test(name))).toEqual([]);
  });
});
