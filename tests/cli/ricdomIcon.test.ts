// ricdom-icon CLI (src/cli/ricdomIconLib.ts) のテスト (v1 tests/icon_cli.test.js の移植)
//
// ネット必須の Lucide fetch は CI 非依存にするためテストしない (v1 継承)。
// 同梱解決・出力整形・resolveAll のオフライン経路のみを検証する。

import { describe, expect, it } from 'vitest';
import { buildBlock, buildJson, ICON_NOTICE, loadBundled, resolveAll } from '../../src/cli/ricdomIconLib.js';

describe('ricdom-icon: loadBundled', () => {
  it('同梱 (ricdom/icons の ICONS_BY_NAME) を読めて 36 個ある', () => {
    const b = loadBundled();
    expect(typeof b).toBe('object');
    expect(b.x?.p).toBeTruthy();
    expect(Object.keys(b).length).toBeGreaterThanOrEqual(35);
  });
});

describe('ricdom-icon: --names 相当 (src/cli/ricdomIcon.ts の main() が Object.keys(bundled).sort() で出力する一覧)', () => {
  it('同梱名をソートした一覧に既知の名前が含まれ、五十音/アルファベット順にソートされている', () => {
    const names = Object.keys(loadBundled()).sort();
    expect(names.length).toBe(36);
    expect(names).toContain('chevron-down');
    expect(names).toContain('trash-2');
    expect(names).toEqual([...names].sort());
  });
});

describe('ricdom-icon: buildBlock', () => {
  it('貼れる const ICONS ブロックを出す (inline コメント無し)', () => {
    const out = buildBlock(
      [
        ['x', { p: 'M..' }],
        ['check', { p: 'M..' }],
      ],
      [],
    );
    expect(out).toMatch(/^const ICONS = \{/);
    expect(out).toMatch(/\};$/);
    const body = out.slice(out.indexOf('{'), out.lastIndexOf('}'));
    expect(body.includes('//')).toBe(false);
  });

  it('Feather か Lucide に由来するアイコンがあれば、冒頭に帰属ブロック + 由来一覧', () => {
    const out = buildBlock([['settings', { p: ['a', 'b'] }]], ['settings']);
    expect(out.includes(ICON_NOTICE)).toBe(true);
    expect(ICON_NOTICE).toContain('Feather (MIT License)');
    expect(ICON_NOTICE).toContain('Lucide (ISC License)');
    expect(out).toMatch(/\/\/ From Feather or Lucide: settings/);
  });

  it('由来のあるアイコンが無ければ帰属ブロックを出さない', () => {
    const out = buildBlock([['search', { p: 'M..' }]], []);
    expect(out.includes('Lucide')).toBe(false);
    expect(out.includes('Feather')).toBe(false);
  });

  it('ハイフン入りの名前はキーをクォートする', () => {
    const out = buildBlock([['refresh-cw', { p: 'M..' }]], []);
    expect(out).toMatch(/"refresh-cw":/);
  });

  it('生成物が JS としてパースできる (ESM 安全)', () => {
    const out = buildBlock(
      [
        ['x', { p: 'M..' }],
        ['refresh-cw', { p: ['a'] }],
      ],
      ['refresh-cw'],
    );
    const body = out.slice(out.indexOf('const ICONS'));
    expect(() => new Function(body + '; return ICONS;')).not.toThrow();
  });
});

describe('ricdom-icon: buildJson', () => {
  it('const ラッパー無しの素の descriptor を出す', () => {
    const out = buildJson([['x', { p: 'M..' }]]);
    expect(JSON.parse(out)).toEqual({ x: { p: 'M..' } });
  });
});

describe('ricdom-icon: resolveAll (同梱・オフライン)', () => {
  it('constructor や toString は、同梱のアイコンではない', async () => {
    const { entries, errors } = await resolveAll(['constructor', 'toString'], loadBundled(), () => Promise.reject(new Error('not found')));
    expect([entries, errors.map((e) => e.name)]).toEqual([[], ['constructor', 'toString']]);
  });

  it('同梱名は fetch せずに解決する。オリジナルのアイコンだけなら attributed は空', async () => {
    const b = loadBundled();
    const { entries, attributed, errors } = await resolveAll(['search', 'play'], b);
    expect(entries.length).toBe(2);
    expect(attributed.length).toBe(0);
    expect(errors.length).toBe(0);
    expect(entries[0]![0]).toBe('search');
    expect(entries[0]![1].p).toBeTruthy();
  });

  it('Feather・Lucide に由来する同梱アイコンは attributed に入る (帰属ブロックが付く)', async () => {
    const b = loadBundled();
    const { entries, attributed } = await resolveAll(['pencil', 'search', 'contrast'], b);
    expect(entries.length).toBe(3);
    expect(attributed).toEqual(['pencil', 'contrast']);
  });

  it('不明な名前 (同梱に無い) は Lucide 取得を試み、失敗すれば errors に集約される', async () => {
    // ネットワーク接続をテストで使わないよう、lucideFetcher (テスト用差し替えフック) に
    // 必ず失敗する dummy を注入する — 「同梱に無い名前は fetchLucide に回り、失敗すると
    // errors[] に { name, msg } として積まれる」という resolveAll の分岐そのものを検証する。
    const b = loadBundled();
    const alwaysFail = async (name: string): Promise<never> => {
      throw new Error(`cannot fetch Lucide '${name}' (HTTP 404)`);
    };
    const { entries, attributed, errors } = await resolveAll(['x', 'totally-unknown-icon-name'], b, alwaysFail);
    expect(entries.length).toBe(1); // 'x' は同梱解決 (fetch 不要)
    expect(entries[0]![0]).toBe('x');
    expect(attributed).toEqual(['x']); // x は Feather 由来。fetch に失敗した名前は数えない
    expect(errors.length).toBe(1);
    expect(errors[0]).toEqual({ name: 'totally-unknown-icon-name', msg: "cannot fetch Lucide 'totally-unknown-icon-name' (HTTP 404)" });
  });

  it('同梱に無い名前が Lucide 取得に成功すれば entries + attributed の両方に入る', async () => {
    const b = loadBundled();
    const dummyDescriptor = { p: 'M0 0' };
    const alwaysSucceed = async (): Promise<{ p: string }> => dummyDescriptor;
    const { entries, attributed, errors } = await resolveAll(['refresh-cw'], b, alwaysSucceed);
    expect(entries).toEqual([['refresh-cw', dummyDescriptor]]);
    expect(attributed).toEqual(['refresh-cw']);
    expect(errors.length).toBe(0);
  });
});
