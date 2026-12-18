// 状態を持つ部品の子: 子の引数を書いたら、それが新しい子 (空の配列・null でも)。書かなければ、前の子のまま
// (2.0.0-alpha.47、設計書 §76、App-B の報告)。
//
// 前は、部品が受け取る前に子を平らにして見えない値を除いていたので、「子を渡さなかった」と「空の子を
// 渡した」を区別できなかった。`s.box([])`、`s.box(null)`、`s.box.children = []` は、どれも黙って前の子を
// 残していた (文書の「children, if you give any, replace the old ones」と合わない)。
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiCollapseBox, createMenu } from '../../src/ui/index.js';
import { allowCallToChange } from '../_helpers/console.js';
import { flush, setupApp } from '../_helpers/dom.js';
import type { RicNode } from '../../src/types.js';

const span = (t: string): RicNode => ({ tag: 'span', key: t, children: [t] });

afterEach(() => {
  document.body.innerHTML = '';
});

describe('描くときに渡す子', () => {
  it('配列で渡すと、空になったときに中身も空になる: s.box(items)', async () => {
    const el = setupApp();
    const app = createApp(el, { items: ['a', 'b'], box: createUiCollapseBox({ open: true }) }, (s) => s.box(s.items.map(span)));
    await flush();
    expect(el.textContent).toBe('ab');
    app.items = [];
    await flush();
    expect(el.textContent).toBe('');
    app.items = ['c'];
    await flush();
    expect(el.textContent).toBe('c');
  });

  it('null を渡すと中身が空になる: s.box(cond ? x : null)', async () => {
    const el = setupApp();
    const app = createApp(el, { show: true, box: createUiCollapseBox({ open: true }) }, (s) => s.box(s.show ? span('x') : null));
    await flush();
    expect(el.textContent).toBe('x');
    app.show = false;
    await flush();
    expect(el.textContent).toBe('');
  });

  it('子を書かなければ、前の子のまま: s.box()、s.box(props)、s.box(undefined)', async () => {
    const el = setupApp();
    const app = createApp(el, { n: 0, box: createUiCollapseBox({ open: true }, span('made')) }, (s) =>
      s.n === 0 ? s.box() : s.n === 1 ? s.box({ open: true }) : s.box(undefined),
    );
    await flush();
    expect(el.textContent).toBe('made');
    app.n = 1;
    await flush();
    expect(el.textContent).toBe('made');
    app.n = 2;
    await flush();
    expect(el.textContent).toBe('made');
  });

  it('展開 (...items) で 0 個になると、子を書かなかったのと同じ (前の子のまま)。JavaScript では区別できない', async () => {
    const el = setupApp();
    const app = createApp(el, { items: ['a'], box: createUiCollapseBox({ open: true }) }, (s) => s.box(...s.items.map(span)));
    await flush();
    expect(el.textContent).toBe('a');
    app.items = [];
    await flush();
    expect(el.textContent).toBe('a');
  });

  it('props の中の children も、渡した子: s.box({ children: [] })', async () => {
    const el = setupApp();
    const app = createApp(el, { items: ['a'], box: createUiCollapseBox({ open: true }) }, (s) =>
      s.box({ children: s.items.map(span) } as never),
    );
    await flush();
    expect(el.textContent).toBe('a');
    app.items = [];
    await flush();
    expect(el.textContent).toBe('');
  });
});

describe('render の外で渡す子', () => {
  it('s.box.children = [] で中身が空になる', async () => {
    const el = setupApp();
    const app = createApp(el, { box: createUiCollapseBox({ open: true }) }, (s) => s.box());
    app.box.children = [span('x')];
    await flush();
    expect(el.textContent).toBe('x');
    app.box.children = [];
    await flush();
    expect(el.textContent).toBe('');
  });

  it('s.box([]) と s.box({}, []) で中身が空になる。s.box({ open: true }) では子は変わらない', async () => {
    const el = setupApp();
    const app = createApp(el, { box: createUiCollapseBox({ open: true }, span('x')) }, (s) => s.box());
    await flush();
    allowCallToChange(); // 部品を呼んで変える書き方は廃止予定 (2.0.0 で削除)。それまでは、子の受け取り方は代入と同じ
    app.box({ open: true });
    await flush();
    expect(el.textContent).toBe('x');
    app.box([]);
    await flush();
    expect(el.textContent).toBe('');
    app.box(span('y'));
    await flush();
    expect(el.textContent).toBe('y');
    app.box({}, []);
    await flush();
    expect(el.textContent).toBe('');
  });

  it('作るときに空の配列を渡しても、ふつうに作れる', async () => {
    const el = setupApp();
    createApp(el, { box: createUiCollapseBox({ open: true }, []) }, (s) => s.box());
    await flush();
    expect(el.textContent).toBe('');
  });
});

describe('ほかの部品でも同じ (menu)', () => {
  it('開いた menu の中身を空の配列にすると、項目が 0 個になる', async () => {
    const el = setupApp();
    // menu は画面に場所が無いので render では呼ばない (2.0.0-alpha.48、設計書 §77)。中身は render の外で変える
    const item = (t: string) => ({ tag: 'button', role: 'menuitem', key: t, children: [t] });
    const app = createApp(el, { menu: createMenu(item('a'), item('b')) }, () => ({ tag: 'button', ref: 'anchor', children: ['…'] }));
    await flush();
    app.menu.openAt(app.refs.get('anchor') as Element);
    await flush();
    expect(document.querySelectorAll('[role="menuitem"]').length).toBe(2);
    app.menu.children = [];
    await flush();
    expect(document.querySelectorAll('[role="menuitem"]').length).toBe(0);
  });
});
