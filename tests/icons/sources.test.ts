// 同梱アイコンの由来 (src/icons/sources.ts) と、THIRD_PARTY_NOTICES.md の表が食い違わないことの検査。
//
// 由来は 2026-12-12 に、Feather 4.29.2 と Lucide (0.300.0 / 0.460.0) の全アイコンと、
// 48px で描いた画素の重なりで比べて決めた (結果の表は THIRD_PARTY_NOTICES.md)。
// アイコンを足すときは、sources.ts と表の両方に由来を書く。

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ICONS_BY_NAME } from '../../src/icons/index.js';
import { ICON_SOURCES } from '../../src/icons/sources.js';

const notices = readFileSync(join(process.cwd(), 'THIRD_PARTY_NOTICES.md'), 'utf-8');

describe('同梱アイコンの由来', () => {
  it('同梱のアイコン全部に、由来が 1 つずつ書いてある', () => {
    expect(Object.keys(ICON_SOURCES).sort()).toEqual(Object.keys(ICONS_BY_NAME).sort());
  });

  it('THIRD_PARTY_NOTICES.md の表が sources.ts と同じ', () => {
    const rows: Record<string, string> = {};
    for (const m of notices.matchAll(/^\| `([a-z0-9-]+)` \| (Feather|Lucide|オリジナル)/gm)) rows[m[1]!] = m[2]!;
    const expected = Object.fromEntries(
      Object.entries(ICON_SOURCES).map(([n, s]) => [n, s === 'feather' ? 'Feather' : s === 'lucide' ? 'Lucide' : 'オリジナル']),
    );
    expect(rows).toEqual(expected);
  });

  it('THIRD_PARTY_NOTICES.md に Feather (MIT) と Lucide (ISC) の許諾文の全文がある', () => {
    expect(notices).toContain('Copyright (c) 2013-2023 Cole Bemis');
    expect(notices).toContain('The above copyright notice and this permission notice shall be included in all');
    expect(notices).toContain('All other copyright (c) for Lucide are held by Lucide Contributors 2022.');
    expect(notices).toContain('copyright notice and this permission notice appear in all copies.');
  });
});
