// 配布する CSS にコメントを入れない (2.0.0-alpha.40、設計書 §62)。
//
// src/ui/cssTemplates.ts のテンプレートの中に CSS コメントを書くと、`ricdom-ui.css` と、CSS を含む
// 配布用の .js のすべてに入る (minify しても、文字列の中身は消えない)。alpha.39 までは 12 個が入っていて、
// ui の <script> 用ファイルで約 2,000 バイト (gzip)、CSS で約 2,100 バイト (gzip) を占めていた。
// メモは、テンプレートの外に TypeScript のコメントで書く。

import { describe, expect, it } from 'vitest';
import { buildStylesheet } from '../src/ui/cssTemplates.js';

describe('buildStylesheet(): 配布する CSS にコメントを入れない', () => {
  it('コメントが 1 つも無い', () => {
    const found = buildStylesheet().match(/\/\*[\s\S]*?\*\//g) ?? [];
    expect(found, 'テンプレートの中の CSS コメントは、テンプレートの外 (TypeScript のコメント) に書く').toEqual([]);
  });

  it('規則は入っている (空になっていない)', () => {
    const css = buildStylesheet();
    expect(css).toContain('.ric-button');
    // alpha.54 までは 3 万字を超えていた。alpha.55 (CSS の B 案) で約 2.6 万字に減った
    expect(css.length).toBeGreaterThan(20000);
  });
});
