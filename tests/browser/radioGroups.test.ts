// 実ブラウザ: name を渡さないラジオボタンのグループが、互いの選択を消さないこと (2.0.0-alpha.56)。
//
// ブラウザは同じ name の radio を 1 グループとして扱い、1 つしか選ばせない。alpha.55 までは、bindRadiobutton の name が key だけ、
// tweakPanel の行の name がラベルだけから作られていたので、先に描いたグループの選択が画面から消えた (state はそのまま)。
// name を付けないと選択は消えないが、矢印キーで動けず、Tab が選択肢 1 つずつに止まるので、グループとしての動きも見る。

import { describe, expect, it, vi } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { tags } from '../../src/tags.js';
import { bindRadiobutton } from '../../src/ui/bind.js';
import { uiRadiobutton } from '../../src/ui/radiobutton.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { flush, setupApp } from '../_helpers/dom.js';

const options = ['a', 'b', 'c'];
const chosen = (el: Element = document.body): string[] => [...el.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked')].map((r) => r.value);
const names = (el: Element = document.body): string[] => [...new Set([...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')].map((r) => r.name))];

describe('実ブラウザ: bindRadiobutton の既定の name', () => {
  it('別のオブジェクトの同じ key: 両方の選択が出て、描き直しても name は変わらない', () => {
    const el = setupApp();
    const app = createApp(el, { a: { kind: 'a' }, b: { kind: 'b' }, n: 0 }, (s) => [bindRadiobutton(s.a, 'kind', { options }), bindRadiobutton(s.b, 'kind', { options }), String(s.n)]);
    expect(chosen()).toEqual(['a', 'b']);
    const before = names();
    expect(before.length).toBe(2);
    app.n++;
    app.renderNow();
    expect(names()).toEqual(before);
    (el.querySelectorAll('input')[2] as HTMLInputElement).click(); // 1 つ目のグループの c
    app.renderNow();
    expect([app.a.kind, app.b.kind]).toEqual(['c', 'b']);
    expect(chosen()).toEqual(['c', 'b']);
  });

  it('配列の行ごとの item', () => {
    createApp(setupApp(), { list: [{ kind: 'a' }, { kind: 'b' }, { kind: 'a' }] }, (s) => s.list.map((item) => bindRadiobutton(item, 'kind', { options })));
    expect(chosen()).toEqual(['a', 'b', 'a']);
  });

  it('2 つのアプリの同じ key', () => {
    const el = setupApp();
    for (const kind of ['a', 'b']) {
      const box = document.createElement('div');
      el.append(box);
      createApp(box, { kind }, (s) => bindRadiobutton(s, 'kind', { options }));
    }
    expect(chosen()).toEqual(['a', 'b']);
  });

  it('オブジェクトを差し替えても、どの選択も画面に残る (前へも後ろへも)', () => {
    const app = createApp(setupApp(), { form: { kind: 'a' } }, (s) => bindRadiobutton(s.form, 'kind', { options }));
    for (const kind of ['c', 'a', 'b', 'a', 'c', 'b']) {
      app.form = { kind };
      app.renderNow();
      expect(chosen()).toEqual([kind]);
    }
  });

  it('矢印キーで選択が動き、Tab は 1 グループに 1 回止まる (選ぶたびにオブジェクトを差し替えても)', async () => {
    const el = setupApp();
    const app = createApp(el, { a: { kind: 'a' }, b: { kind: 'b' } }, (s) => [
      tags.button({ id: 'first' }, 'first'),
      uiRadioReplacing(s, 'a'),
      uiRadioReplacing(s, 'b'),
      tags.button({ id: 'last' }, 'last'),
    ]);
    // 値を入れたあと、同じ中身の新しいオブジェクトに差し替える
    function uiRadioReplacing(s: { a: { kind: string }; b: { kind: string } }, key: 'a' | 'b') {
      return bindRadiobutton(s[key], 'kind', { options, onchange: () => { s[key] = { ...s[key] }; } });
    }
    const focused = (): string => (document.activeElement as HTMLInputElement).value;
    (el.querySelector('input:checked') as HTMLInputElement).focus();
    await userEvent.keyboard('{ArrowDown}');
    await flush();
    await userEvent.keyboard('{ArrowDown}');
    await flush();
    expect([app.a.kind, app.b.kind, focused()]).toEqual(['c', 'b', 'c']);
    expect(chosen()).toEqual(['c', 'b']);
    // WebKit の Tab は、設定によって radio を飛ばす。止まるときは、次のグループの選ばれている所
    await userEvent.tab();
    const at = document.activeElement as HTMLElement;
    if (at.id !== 'last') {
      expect(focused()).toBe('b');
      await userEvent.tab();
      expect(document.activeElement!.id).toBe('last');
    }
  });

  it('name を渡せば、それを使う', () => {
    createApp(setupApp(), { kind: 'a' }, (s) => bindRadiobutton(s, 'kind', { name: 'plan', options }));
    expect(names()).toEqual(['plan']);
  });
});

describe('実ブラウザ: tweakPanel の radiobutton 行', () => {
  it('別の folder と別のパネルの同じラベルの行が、互いの選択を消さない', async () => {
    const el = setupApp();
    const row = { label: '種類', type: 'radiobutton' as const, options };
    const props = () => ({ data: { x: { kind: 'a' }, y: { kind: 'b' } }, keys: { x: { keys: { kind: row } }, y: { keys: { kind: row } } }, openFolders: ['x', 'y'] });
    const app = createApp(el, { left: createUiTweakPanel(props()), right: createUiTweakPanel(props()) }, (s) => [s.left(), s.right()]);
    expect(chosen()).toEqual(['a', 'b', 'a', 'b']);
    (el.querySelector('input:checked') as HTMLInputElement).focus();
    await userEvent.keyboard('{ArrowDown}');
    app.renderNow();
    expect(chosen()).toEqual(['b', 'b', 'a', 'b']);
  });
});

describe('実ブラウザ: 名前が重なったときの知らせ (開発用)', () => {
  const draw = async (render: Parameters<typeof createApp>[2]): Promise<string[]> => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    createApp(setupApp(), { kind: 'a', other: 'b' }, render as never);
    await flush();
    const said = warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('two radio groups'));
    warn.mockRestore();
    return said;
  };

  it('同じオブジェクトの同じ key を 2 か所に描くと、name を渡すように知らせる', async () => {
    const said = await draw((s) => [bindRadiobutton(s as { kind: string }, 'kind', { options }), bindRadiobutton(s as { kind: string }, 'kind', { options })]);
    expect(said.length).toBe(1);
    expect(said[0]).toContain('Give each its own name');
  });

  it('別の form の中の同じ name、1 つのグループを 2 か所に分けた物 (値は重ならない) には、何も言わない', async () => {
    expect(await draw(() => ['x', 'y'].map((id) => tags.form({ id }, uiRadiobutton({ name: 'same', value: 'a', options }))))).toEqual([]);
    expect(await draw(() => [uiRadiobutton({ name: 'split', value: 'a', options: ['a', 'b'] }), uiRadiobutton({ name: 'split', value: 'a', options: ['c'] })])).toEqual([]);
  });
});
