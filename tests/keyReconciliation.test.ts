// key ベースの子要素 reconciliation (v1 tests/key_reconciliation.test.js 相当)。
// 並べ替え・中央挿入・削除で DOM ノードが再利用される (= 同一参照が保たれる) ことを確認する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { captureConsole, type CapturedConsole } from './_helpers/console.js';
import { flush, setupApp } from './_helpers/dom.js';

interface Item {
  id: string;
  label: string;
}

describe('key-based reconciliation', () => {
  it('並べ替えで DOM ノードが再利用される (同一参照のまま順序だけ変わる)', async () => {
    const app = setupApp();
    const handle = createApp(
      '#app',
      {
        items: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
          { id: 'c', label: 'C' },
        ] as Item[],
      },
      (s) => ({
        tag: 'ul',
        children: s.items.map((i: Item) => ({ tag: 'li', key: i.id, children: [i.label] })),
      }),
    );
    await flush();

    const liA = app.querySelectorAll('li')[0]!;
    const liB = app.querySelectorAll('li')[1]!;
    const liC = app.querySelectorAll('li')[2]!;

    handle.items = [
      { id: 'c', label: 'C' },
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ];
    await flush();

    const after = app.querySelectorAll('li');
    expect(after[0]).toBe(liC);
    expect(after[1]).toBe(liA);
    expect(after[2]).toBe(liB);
  });

  it('中央への挿入で前後のノードが再利用される', async () => {
    const app = setupApp();
    const handle = createApp(
      '#app',
      {
        items: [
          { id: 'a', label: 'A' },
          { id: 'c', label: 'C' },
        ] as Item[],
      },
      (s) => ({
        tag: 'ul',
        children: s.items.map((i: Item) => ({ tag: 'li', key: i.id, children: [i.label] })),
      }),
    );
    await flush();
    const liA = app.querySelectorAll('li')[0]!;
    const liC = app.querySelectorAll('li')[1]!;

    handle.items = [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ];
    await flush();

    const after = app.querySelectorAll('li');
    expect(after).toHaveLength(3);
    expect(after[0]).toBe(liA);
    expect(after[2]).toBe(liC);
    expect(after[1]!.textContent).toBe('B');
  });

  it('削除されたノードは DOM から除去される', async () => {
    const app = setupApp();
    const handle = createApp(
      '#app',
      {
        items: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ] as Item[],
      },
      (s) => ({
        tag: 'ul',
        children: s.items.map((i: Item) => ({ tag: 'li', key: i.id, children: [i.label] })),
      }),
    );
    await flush();

    handle.items = [{ id: 'b', label: 'B' }];
    await flush();

    const after = app.querySelectorAll('li');
    expect(after).toHaveLength(1);
    expect(after[0]!.textContent).toBe('B');
  });

  it('key の無い兄弟は position-based と同様に扱われる (混在時の後方互換)', async () => {
    const app = setupApp();
    const handle = createApp('#app', { show: false }, (s) => ({
      tag: 'div',
      children: [
        { tag: 'span', key: 'fixed', children: ['fixed'] },
        s.show ? { tag: 'span', children: ['extra'] } : null,
      ],
    }));
    await flush();
    expect(app.querySelectorAll('span')).toHaveLength(1);

    handle.show = true;
    await flush();
    expect(app.querySelectorAll('span')).toHaveLength(2);
    expect(app.querySelectorAll('span')[1]!.textContent).toBe('extra');
  });
});

// 兄弟内での key 重複 (#13、v1 から継承していたバグ)。修正前は重複 key を持つ子要素が
// render のたびに増殖した (map.set の上書きで prev 側の DOM がリークする)。
describe('兄弟内での key 重複 (#13)', () => {
  // 重複 key を含む描き直しは、開発時に 1 回ずつ警告を出す (下の「dev 警告」の describe が本題)。
  // ここは DOM の動きを見るテストだが、警告が出る回数も合わせて確かめる (受け取らないと、出力が流れるだけになる)
  const DUPLICATE = 'ricdom: two siblings have the same key.';
  let warn: CapturedConsole;
  beforeEach(() => {
    warn = captureConsole('warn');
  });
  afterEach(() => warn.restore());

  it('重複 key があっても子要素数は増殖しない (4 回 render しても一定)', async () => {
    const app = setupApp();
    const keys = ['a', 'b', 'b', 'b', 'c'];
    const handle = createApp('#app', { n: 0 }, (s) => ({
      tag: 'ul',
      children: keys.map((k, i) => ({ tag: 'li', key: k, children: [`${k}#${i} r${s.n}`] })),
    }));
    await flush();
    expect(app.querySelectorAll('li')).toHaveLength(5);

    for (let r = 1; r <= 4; r++) {
      handle.n = r;
      await flush();
      expect(app.querySelectorAll('li')).toHaveLength(5);
    }

    // 最新 render のテキストが反映されている
    const texts = [...app.querySelectorAll('li')].map((li) => li.textContent);
    expect(texts).toEqual(['a#0 r4', 'b#1 r4', 'b#2 r4', 'b#3 r4', 'c#4 r4']);
    // DOM 順が children の順と一致している (key='b' の 3 要素も含めて並び順が崩れない)
    expect(texts.map((t) => t!.split('#')[0])).toEqual(['a', 'b', 'b', 'b', 'c']);
    expect(warn.messages()).toEqual([DUPLICATE, DUPLICATE, DUPLICATE, DUPLICATE]); // 描き直し 4 回ぶん
  });

  it('重複した key の DOM ノードは render 間で再利用される (同一参照)', async () => {
    const app = setupApp();
    const keys = ['a', 'b', 'b', 'c'];
    const handle = createApp('#app', { n: 0 }, (s) => ({
      tag: 'ul',
      children: keys.map((k) => ({ tag: 'li', key: k, children: [`${k}-${s.n}`] })),
    }));
    await flush();
    const before = [...app.querySelectorAll('li')];

    handle.n = 1;
    await flush();
    const after = [...app.querySelectorAll('li')];

    expect(after).toHaveLength(before.length);
    after.forEach((el, i) => expect(el).toBe(before[i]));
    expect(warn.messages()).toEqual([DUPLICATE]);
  });

  it('重複が解消された次の render で余分な要素が消える', async () => {
    const app = setupApp();
    const handle = createApp('#app', { dup: true }, (s) => ({
      tag: 'ul',
      children: s.dup
        ? [
            { tag: 'li', key: 'x', children: ['x1'] },
            { tag: 'li', key: 'x', children: ['x2'] },
          ]
        : [{ tag: 'li', key: 'x', children: ['x1'] }],
    }));
    await flush();
    expect(app.querySelectorAll('li')).toHaveLength(2);

    handle.dup = false;
    await flush();
    expect(app.querySelectorAll('li')).toHaveLength(1);
    expect(app.querySelectorAll('li')[0]!.textContent).toBe('x1');
    expect(warn.messages()).toEqual([]); // 描き直しのときには、もう重複していない
  });

  it('重複 key が number でも同じ挙動になる', async () => {
    const app = setupApp();
    const keys = [1, 2, 2, 3];
    const handle = createApp('#app', { n: 0 }, (s) => ({
      tag: 'ul',
      children: keys.map((k, i) => ({ tag: 'li', key: k, children: [`${k}-${i}-${s.n}`] })),
    }));
    await flush();
    expect(app.querySelectorAll('li')).toHaveLength(4);

    handle.n = 1;
    await flush();
    expect(app.querySelectorAll('li')).toHaveLength(4);
    handle.n = 2;
    await flush();
    expect(app.querySelectorAll('li')).toHaveLength(4);
    expect(warn.messages()).toEqual([DUPLICATE, DUPLICATE]);
  });

  // 統括からの指摘 (v1 対照検証): 重複 key の救済 (unkeyed 経路へのフォールスルー) は
  // 「同じ pass で既に見た key」だけに限定する必要がある。広く倒すと、keyed/unkeyed
  // 混在リストで新規の keyed 要素が同 tag の unkeyed prev ノード (例: 編集中の input) を
  // 横取りしてしまい、無関係な要素同士で DOM/状態が入れ替わる regression になる。
  it('新規の keyed 要素は既存の unkeyed 兄弟の DOM を横取りしない (混在リストの regression 防止)', async () => {
    const app = setupApp();
    const handle = createApp('#app', { phase: 0 }, (s) => ({
      tag: 'ul',
      children:
        s.phase === 0
          ? [
              { tag: 'li', key: 'A', children: ['A'] },
              { tag: 'li', children: ['X'] },
            ]
          : [
              { tag: 'li', key: 'B', children: ['B'] },
              { tag: 'li', children: ['X'] },
            ],
    }));
    await flush();
    const liX = app.querySelectorAll('li')[1]!;
    liX.dataset.marker = 'kept-me'; // X が「編集中」であることを模した DOM 側の独自状態

    handle.phase = 1;
    await flush();

    const after = app.querySelectorAll('li');
    expect(after).toHaveLength(2);
    expect(after[1]).toBe(liX); // X の DOM は再利用される (同一参照)
    expect(after[1]!.dataset.marker).toBe('kept-me');
    expect(after[0]!.textContent).toBe('B'); // B は新規ノード (X の DOM を奪っていない)
    expect(warn.messages()).toEqual([]);
  });
});

// App-C の報告 (2.0.0-alpha.43 の取り込み): 兄弟が消えると、後ろの key 付きの要素が一度 DOM から
// 外されて入れ直されていた (消える要素の前へ、残る要素を 1 つずつ移していた)。要素は同じでも、
// 外れた瞬間にスクロール位置・フォーカス・IME の変換中の文字が失われる。
// ここでは「残る要素に removed / added の記録が 1 件も無い」ことを見る (実害は tests/browser 側)。
describe('残る key 付きの要素は、DOM から外さない (2.0.0-alpha.44)', () => {
  // 親の子リストの変化を記録して、「外された要素」「入れられた要素」を tag か key の名前で返す
  const watch = (parent: Element): (() => { removed: string[]; added: string[] }) => {
    const observer = new MutationObserver(() => {});
    observer.observe(parent, { childList: true });
    const name = (n: Node): string => (n as HTMLElement).id || n.nodeName.toLowerCase();
    return () => {
      const records = observer.takeRecords();
      return {
        removed: records.flatMap((r) => [...r.removedNodes].map(name)),
        added: records.flatMap((r) => [...r.addedNodes].map(name)),
      };
    };
  };

  it('前の兄弟 (key なし) が消えても、後ろの要素は外されない', () => {
    const app = setupApp();
    const handle = createApp('#app', { note: true }, (s) => ({
      tag: 'div',
      children: [s.note ? { tag: 'p', children: ['消える兄弟'] } : null, { tag: 'textarea', key: 'ta', id: 'ta' }, { tag: 'input', key: 'in', id: 'in' }],
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const textarea = root.querySelector('textarea')!;
    const records = watch(root);

    handle.note = false;
    handle.renderNow();

    expect([...root.children].map((c) => c.tagName)).toEqual(['TEXTAREA', 'INPUT']);
    expect(root.querySelector('textarea')).toBe(textarea);
    expect(records()).toEqual({ removed: ['p'], added: [] });
  });

  it('前の兄弟 (key あり) が消えても、後ろの要素は外されない', () => {
    const app = setupApp();
    const handle = createApp('#app', { note: true }, (s) => ({
      tag: 'div',
      children: [s.note ? { tag: 'p', key: 'note', children: ['消える兄弟'] } : null, { tag: 'textarea', key: 'ta', id: 'ta' }, { tag: 'input', key: 'in', id: 'in' }],
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const records = watch(root);

    handle.note = false;
    handle.renderNow();

    expect(records()).toEqual({ removed: ['p'], added: [] });
  });

  it('リストの途中の行が消えても、残る行は外されない', () => {
    const app = setupApp();
    const handle = createApp('#app', { rows: ['a', 'b', 'c', 'd'] }, (s) => ({
      tag: 'ul',
      children: s.rows.map((k) => ({ tag: 'li', key: k, id: k, children: [k] })),
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const records = watch(root);

    handle.rows = ['a', 'c', 'd'];
    handle.renderNow();

    expect([...root.children].map((c) => c.id)).toEqual(['a', 'c', 'd']);
    expect(records()).toEqual({ removed: ['b'], added: [] });
  });

  it('消える行と新しい行が同時にあっても、残る行は外されない', () => {
    const app = setupApp();
    const handle = createApp('#app', { rows: ['a', 'b', 'c'] }, (s) => ({
      tag: 'ul',
      children: s.rows.map((k) => ({ tag: 'li', key: k, id: k, children: [k] })),
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const records = watch(root);

    handle.rows = ['x', 'b', 'c', 'y'];
    handle.renderNow();

    expect([...root.children].map((c) => c.id)).toEqual(['x', 'b', 'c', 'y']);
    const { removed, added } = records();
    expect(removed).toEqual(['a']);
    expect(added.sort()).toEqual(['x', 'y']);
  });

  // 行が 1 つ後ろへ移るだけなら、移るのはその行だけ (ほかの行を 1 つずつ前へ移さない)。
  it('先頭の行が末尾へ移っても、ほかの行は外されない', () => {
    const app = setupApp();
    const handle = createApp('#app', { rows: ['a', 'b', 'c', 'd'] }, (s) => ({
      tag: 'ul',
      children: s.rows.map((k) => ({ tag: 'li', key: k, id: k, children: [k] })),
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const records = watch(root);

    handle.rows = ['b', 'c', 'd', 'a'];
    handle.renderNow();

    expect([...root.children].map((c) => c.id)).toEqual(['b', 'c', 'd', 'a']);
    expect(records()).toEqual({ removed: ['a'], added: ['a'] });
  });

  it('末尾の行が先頭へ移っても、ほかの行は外されない', () => {
    const app = setupApp();
    const handle = createApp('#app', { rows: ['a', 'b', 'c', 'd'] }, (s) => ({
      tag: 'ul',
      children: s.rows.map((k) => ({ tag: 'li', key: k, id: k, children: [k] })),
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const records = watch(root);

    handle.rows = ['d', 'a', 'b', 'c'];
    handle.renderNow();

    expect([...root.children].map((c) => c.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(records()).toEqual({ removed: ['d'], added: ['d'] });
  });

  // SPEC §2.2 の表「1 つの兄弟が別の場所へ移る → 移るのは 1 つ」を、5 行の全部の移動で確かめる
  it('1 行がどこからどこへ移っても、外される要素は 1 つだけ', () => {
    const app = setupApp();
    const base = ['a', 'b', 'c', 'd', 'e'];
    const handle = createApp('#app', { rows: base }, (s) => ({
      tag: 'ul',
      children: s.rows.map((k) => ({ tag: 'li', key: k, id: k, children: [k] })),
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const records = watch(root);
    for (let from = 0; from < base.length; from++) {
      for (let to = 0; to < base.length; to++) {
        if (from === to) continue;
        handle.rows = base;
        handle.renderNow();
        records(); // 元へ戻した分の記録を捨てる
        const next = base.filter((_, i) => i !== from);
        next.splice(to, 0, base[from]!);
        handle.rows = next;
        handle.renderNow();
        expect([...root.children].map((c) => c.id)).toEqual(next);
        const { removed, added } = records();
        expect(removed, `${base.join('')} → ${next.join('')}`).toHaveLength(1);
        expect(added).toEqual(removed);
      }
    }
  });

  // どの並べ替えでも、結果の順は正しい (4 行の全 24 通り × 行の出入り)
  it('並べ替え・追加・削除を混ぜても、結果の順は next のとおりになる', () => {
    const app = setupApp();
    const handle = createApp('#app', { rows: [] as string[] }, (s) => ({
      tag: 'ul',
      children: s.rows.map((k) => ({ tag: 'li', key: k, id: k, children: [k] })),
    }));
    handle.renderNow();
    const root = app.firstElementChild!;
    const permutations = (list: string[]): string[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));
    const orders = [...permutations(['a', 'b', 'c', 'd']), ['a', 'x', 'c'], ['d', 'y', 'a', 'z', 'b'], [], ['c', 'b', 'a']];
    for (const from of orders) {
      for (const to of orders) {
        handle.rows = from;
        handle.renderNow();
        const elements = new Map([...root.children].map((c) => [c.id, c]));
        handle.rows = to;
        handle.renderNow();
        expect([...root.children].map((c) => c.id)).toEqual(to);
        // 前からある行は、同じ要素のまま
        for (const c of root.children) if (elements.has(c.id)) expect(c).toBe(elements.get(c.id));
      }
    }
  });
});

// App-C の報告: 文書は「key かタグを変えると新しい要素になる」と書いているのに、key 付きでは
// タグを変えても前の要素が使い回されていた (<div> のまま class と中身だけ変わる)。
describe('同じ key でもタグが違えば、新しい要素を作る (2.0.0-alpha.44)', () => {
  const cases: [string, string][] = [
    ['div', 'span'],
    ['div', 'textarea'],
    ['textarea', 'div'],
  ];
  for (const [from, to] of cases) {
    it(`${from} → ${to}`, () => {
      const app = setupApp();
      const handle = createApp('#app', { tag: from }, (s) => ({
        tag: 'div',
        children: [{ tag: 'p', children: ['前の兄弟'] }, { tag: s.tag, key: 'x', class: 'is-' + s.tag }, { tag: 'p', key: 'after', children: ['後ろの兄弟'] }],
      }));
      handle.renderNow();
      const root = app.firstElementChild!;
      const before = root.children[1]!;
      const after = root.children[2]!;
      expect(before.tagName).toBe(from.toUpperCase());

      handle.tag = to;
      handle.renderNow();

      expect([...root.children].map((c) => c.tagName)).toEqual(['P', to.toUpperCase(), 'P']);
      expect(root.children[1]).not.toBe(before);
      expect(root.children[1]!.className).toBe('is-' + to);
      expect(before.isConnected).toBe(false); // 前の要素は残さない
      expect(root.children[2]).toBe(after); // 後ろの兄弟はそのまま
    });
  }
});

describe('兄弟内での key 重複の dev 警告 (#13)', () => {
  // NODE_ENV は vi.stubEnv で変える (テストのあとに tests/_helpers/setupUnit.ts が元に戻す)
  let warn: CapturedConsole;

  beforeEach(() => {
    warn = captureConsole('warn');
  });

  afterEach(() => warn.restore());

  it('dev では重複 key を含む render のたびに console.warn が 1 回だけ出る (初回 mount は対象外)', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    setupApp();
    const handle = createApp('#app', { n: 0 }, (s) => ({
      tag: 'ul',
      children: [
        { tag: 'li', key: 'x', children: [`x1-${s.n}`] },
        { tag: 'li', key: 'x', children: [`x2-${s.n}`] },
      ],
    }));
    await flush();
    // 初回 mount は buildDomNode による新規構築のみで patchChildrenByKey を経由しない
    // (比較対象の prev が無いため)。よってこの時点では警告は出ない。
    expect(warn.messages()).toEqual([]);

    handle.n = 1;
    await flush();
    expect(warn.messages()).toEqual(['ricdom: two siblings have the same key.']);

    handle.n = 2;
    await flush();
    expect(warn.messages().length).toBe(2);
  });

  it('production (NODE_ENV=production) では警告が出ない', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    setupApp();
    const handle = createApp('#app', { n: 0 }, (s) => ({
      tag: 'ul',
      children: [
        { tag: 'li', key: 'x', children: [`x1-${s.n}`] },
        { tag: 'li', key: 'x', children: [`x2-${s.n}`] },
      ],
    }));
    await flush();

    handle.n = 1;
    await flush();
    expect(warn.messages()).toEqual([]);
  });

  it('重複の無い通常の key-based reconciliation では警告が出ない', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    setupApp();
    const handle = createApp('#app', { n: 0 }, (s) => ({
      tag: 'ul',
      children: [
        { tag: 'li', key: 'a', children: [`a-${s.n}`] },
        { tag: 'li', key: 'b', children: [`b-${s.n}`] },
      ],
    }));
    await flush();

    handle.n = 1;
    await flush();
    expect(warn.messages()).toEqual([]);
  });
});
