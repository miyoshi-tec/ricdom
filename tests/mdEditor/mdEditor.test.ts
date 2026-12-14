// createUiMdEditor (src/mdEditor/mdEditor.ts、設計書 §3.4 部品契約)
//
// jsdom (レイアウト無し) での確認範囲: 登録忘れの検知、DOM 構造/role、highlight:'none' の
// identity フォールバック、ref/rest スプレッドの透過、input イベントでミラーが同期的に
// (await 無しで) 更新されること、閾値超えフォールバック、dispose() が例外を投げないこと。
// 実レイアウト (折返し幅が textarea と一致すること等) は tests/browser/uiMdEditor.test.ts
// (実ブラウザ) で検証する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import { uiTextarea } from '../../src/ui/textarea.js';
import { flush, place, setupApp } from '../_helpers/dom.js';

describe('createUiMdEditor: 登録忘れの検知 (設計書 A)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  it('state に置いていない部品を直接呼ぶと console.error を出し null を返す', () => {
    const md = createUiMdEditor();
    expect(md({})).toBeNull();
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('createUiMdEditor: highlight:"none" は uiTextarea と見分けが付かない', () => {
  it('uiTextarea(rest) と deep-equal なノードを返す (ラッパーもミラーも無い)', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const props = { value: 'hello', placeholder: 'memo', class: 'extra', highlight: 'none' as const };
    let node: unknown; // 部品がノードを返すのは render の中だけ (外で呼ぶと、変えるだけで null)
    const handle = createApp('#app', {}, () => (md ? (node = md(props)) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const { highlight: _highlight, ...rest } = props;
    expect(node).toEqual(uiTextarea(rest));
  });

  it('.ric-md-editor ラッパーが描画されない', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: 'x', highlight: 'none' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    expect(app.querySelector('.ric-md-editor')).toBeNull();
    expect(app.querySelector('textarea')).not.toBeNull();
  });
});

describe('createUiMdEditor: DOM 構造・role', () => {
  it('div.ric-md-editor > (pre.ric-md-editor__mirror, textarea.ric-md-editor__input) を描画する', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '# hi' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const wrapper = app.querySelector('.ric-md-editor') as HTMLElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper.getAttribute('data-ricdom-role')).toBe('md-editor');
    expect(wrapper.hasAttribute('data-ricdom-md-editor-id')).toBe(true);

    const mirror = wrapper.querySelector('pre') as HTMLElement;
    expect(mirror).not.toBeNull();
    expect(mirror.className).toBe('ric-md-editor__mirror');
    expect(mirror.getAttribute('data-ricdom-role')).toBe('md-editor-mirror');
    expect(mirror.getAttribute('aria-hidden')).toBe('true');

    const textarea = wrapper.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.getAttribute('data-ricdom-role')).toBe('textarea');
    expect(textarea.className).toBe('ric-textarea ric-md-editor__input');
  });

  it('複数インスタンスはそれぞれ異なる data-ricdom-md-editor-id を持つ', async () => {
    const app = setupApp();
    let mdA: ReturnType<typeof createUiMdEditor>;
    let mdB: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () =>
      mdA !== undefined && mdB !== undefined ? [{ tag: 'div', id: 'a', children: [mdA({})] }, { tag: 'div', id: 'b', children: [mdB({})] }] : null,
    );
    mdA = place(handle, createUiMdEditor());
    mdB = place(handle, createUiMdEditor());
    await flush();

    const idA = app.querySelector('#a .ric-md-editor')!.getAttribute('data-ricdom-md-editor-id');
    const idB = app.querySelector('#b .ric-md-editor')!.getAttribute('data-ricdom-md-editor-id');
    expect(idA).not.toBe(idB);
  });
});

describe('createUiMdEditor: ref / rest スプレッド', () => {
  it('ref は textarea に付き、app.refs.get(ref) は HTMLTextAreaElement を返す', async () => {
    setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '', ref: 'body' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const el = handle.refs.get('body');
    expect(el).not.toBeUndefined();
    expect((el as Element).tagName).toBe('TEXTAREA');
  });

  it('placeholder/data-* 等の rest props は textarea に透過される', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '', placeholder: 'write here', 'data-testid': 'body-editor' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.placeholder).toBe('write here');
    expect(textarea.getAttribute('data-testid')).toBe('body-editor');
  });
});

describe('createUiMdEditor: consumer ハンドラが呼ばれる', () => {
  it('oninput/onkeydown/onpaste は、描いただけでは呼ばれず、イベントが来たときにそのイベントで呼ばれる', async () => {
    const app = setupApp();
    const oninput = vi.fn();
    const onkeydown = vi.fn();
    const onpaste = vi.fn();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '', oninput, onkeydown, onpaste }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    // on… は関数そのものが値。描くときに呼ばれる値 (関数で渡した指定) としては扱わない
    expect(oninput).not.toHaveBeenCalled();
    expect(onkeydown).not.toHaveBeenCalled();
    expect(onpaste).not.toHaveBeenCalled();

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'typed';
    textarea.dispatchEvent(new Event('input'));
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    textarea.dispatchEvent(new Event('paste'));

    expect(oninput).toHaveBeenCalledTimes(1);
    expect(onkeydown).toHaveBeenCalledTimes(1);
    expect(onpaste).toHaveBeenCalledTimes(1);
    expect(oninput.mock.calls[0]![0]).toBeInstanceOf(Event);
    expect((onkeydown.mock.calls[0]![0] as KeyboardEvent).key).toBe('a');
  });

  it('input イベント後、await 無しで同期的にミラーの textContent が value と一致する (末尾ゼロ幅を除く)', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    const mirror = app.querySelector('pre.ric-md-editor__mirror') as HTMLElement;

    textarea.value = '# heading **bold**';
    textarea.dispatchEvent(new Event('input'));

    // await していない — 同期的にミラーが更新されているはず
    const zeroWidth = String.fromCharCode(0x200b);
    expect((mirror.textContent ?? '').replace(new RegExp(zeroWidth, 'g'), '')).toBe('# heading **bold**');
  });

  // compositionend 経由の再同期は jsdom では検証できない: jsdom は `oncompositionend` を
  // IDL イベントハンドラ属性として実装しておらず (`'oncompositionend' in el` が false)、
  // ricdom のコア (src/dom.ts) は on* ハンドラを `el.oncompositionend = fn` という直接代入
  // (addEventListener ではなく) で結線するため、jsdom 上では dispatchEvent しても
  // ハンドラが一切呼ばれない — dom.ts 自体の既存挙動に起因する jsdom の制約であり、
  // このテストファイル固有の問題ではない。実際の Chromium での確認は
  // tests/browser/uiMdEditor.test.ts (compositionstart→input→compositionend) で行う。
});

// 2.0.0-alpha.37: App-C の alpha.36 取り込み報告。alpha.36 で uiMdPre / uiCodePre は
// 「highlight.js が知らない言語名なら highlight() を呼ばない」ように直したが (tests/ui/hljs.test.ts)、
// md-editor の色付け (ミラー) は自分で highlight() を呼んでいて、同じ確認をしていなかった。
// 本物の highlight.js は、知らない言語名で呼ばれると、例外を投げる前に console.error を出す
// (例外は受けてプレーン表示に落としていたが、出力は止められない)。打鍵のたびにミラーを作り直すので、
// ```unknownlang のフェンスがある本文では、入力のたびにエラーが出る。
describe('createUiMdEditor: highlight.js が知らない言語名では highlight() を呼ばない (2.0.0-alpha.37)', () => {
  // 本物と同じ振る舞いをする最小の代役: 知らない言語なら console.error を出してから投げる
  const fakeHljs = (known: string[], withGetLanguage: boolean) => {
    const highlight = vi.fn((raw: string, opts: { language: string }) => {
      if (!known.includes(opts.language)) {
        console.error(`Could not find the language '${opts.language}', did you forget to load/include a language module?`);
        throw new Error('Unknown language: "' + opts.language + '"');
      }
      return { value: `<b class="hl">${raw}</b>` };
    });
    (window as unknown as { hljs: unknown }).hljs = {
      highlight,
      highlightAuto: (raw: string) => ({ value: raw }),
      ...(withGetLanguage ? { getLanguage: (name: string) => (known.includes(name) ? {} : undefined) } : {}),
    };
    return highlight;
  };
  const mount = async (value: string) => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value }) : null));
    md = place(handle, createUiMdEditor());
    handle.renderNow();
    await flush();
    return { app, textarea: app.querySelector('textarea') as HTMLTextAreaElement, mirror: app.querySelector('pre.ric-md-editor__mirror') as HTMLElement };
  };

  afterEach(() => {
    delete (window as unknown as { hljs?: unknown }).hljs;
  });

  it('知らない言語のフェンスは、描画しても入力しても highlight() を呼ばず、エラーも出さず、文字はそのまま残る', async () => {
    const highlight = fakeHljs(['js'], true);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { textarea, mirror } = await mount('```unknownlang\nx = 1\n```');
    textarea.value = '```unknownlang\nx = 12\n```';
    textarea.dispatchEvent(new Event('input'));
    expect(highlight).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(mirror.textContent).toContain('x = 12');
    errorSpy.mockRestore();
  });

  it('知っている言語は従来どおり色が付く', async () => {
    const highlight = fakeHljs(['js'], true);
    const { mirror } = await mount('```js\nconst a = 1\n```');
    expect(highlight).toHaveBeenCalled();
    expect(mirror.querySelector('b.hl')).not.toBeNull();
  });

  it('getLanguage を持たない実装 (window.hljs を自前で差し替えた場合) では、従来どおり highlight() を試す', async () => {
    const highlight = fakeHljs(['js'], false);
    const { mirror } = await mount('```js\nconst a = 1\n```');
    expect(highlight).toHaveBeenCalled();
    expect(mirror.querySelector('b.hl')).not.toBeNull();
  });
});

describe('createUiMdEditor: maxHighlightLength 超えのフォールバック', () => {
  it('value.length が閾値を超えると装飾なしの textarea になる', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const longValue = 'x'.repeat(50);
    const handle = createApp('#app', {}, () => (md ? md({ value: longValue, maxHighlightLength: 10 }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    expect(app.querySelector('.ric-md-editor')).toBeNull();
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.value).toBe(longValue);
  });
});

describe('createUiMdEditor: wrapperClass / wrapperStyle (alpha.17、App-C 追報 4)', () => {
  it('wrapperClass はラッパー div に付き、textarea の class には含まれない', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: 'x', wrapperClass: 'my-wrapper', class: 'my-textarea' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const wrapper = app.querySelector('.ric-md-editor') as HTMLElement;
    expect(wrapper.className).toBe('ric-md-editor my-wrapper');
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.className).toBe('ric-textarea ric-md-editor__input my-textarea');
    expect(textarea.classList.contains('my-wrapper')).toBe(false);
  });

  it('wrapperStyle はラッパー div の inline style に反映される', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: 'x', wrapperStyle: { height: '240px' } }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const wrapper = app.querySelector('.ric-md-editor') as HTMLElement;
    expect(wrapper.style.height).toBe('240px');
  });

  it("highlight:'none' では wrapperClass/wrapperStyle はどこにも現れず、node は uiTextarea(rest) と deep-equal (ラッパーが無いフォールバックでは無視される契約)", async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const props = {
      value: 'hello',
      class: 'extra',
      wrapperClass: 'my-wrapper',
      wrapperStyle: { height: '240px' },
      highlight: 'none' as const,
    };
    let node: unknown;
    const handle = createApp('#app', {}, () => (md ? (node = md(props)) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const { highlight: _highlight, wrapperClass: _wrapperClass, wrapperStyle: _wrapperStyle, ...rest } = props;
    expect(node).toEqual(uiTextarea(rest));
    // deep check: wrapperClass/wrapperStyle の痕跡がノードのどこにも無いことも直接確認する
    expect(JSON.stringify(node)).not.toContain('my-wrapper');
    expect(JSON.stringify(node)).not.toContain('240px');

    expect(app.querySelector('.ric-md-editor')).toBeNull();
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.classList.contains('my-wrapper')).toBe(false);
    expect(textarea.style.height).not.toBe('240px');
  });
});

describe('createUiMdEditor: dispose', () => {
  it('dispose() は例外を投げず、unmount 後は再度呼んでも描画されない', async () => {
    setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: 'x' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    expect(() => handle.unmount()).not.toThrow();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(md!({})).toBeNull();
    errorSpy.mockRestore();
  });
});

// value は uiTextarea と同じ「制御された欄」: 描くたびに value を書く。渡さなければ '' を書く
// (uiInput・uiTextarea・uiSelect と同じ既定)。打った文字を残すには、oninput で state に入れて value で渡す。
// 部品の写し ({ ...md }) には、渡したときだけ並ぶ (部品が自分で変える値ではないので、既定の値は入らない)
describe('createUiMdEditor: value は uiTextarea と同じ (渡さなければ "")', () => {
  for (const highlight of ['markdown', 'none'] as const) {
    it(`highlight: '${highlight}': value を渡さなければ、描き直しで '' になる。写しには並ばない`, async () => {
      setupApp();
      const app = createApp('#app', { n: 0, md: createUiMdEditor({ highlight }) }, (s) => [String(s.n), s.md()]);
      await flush();
      const ta = document.querySelector('#app textarea') as HTMLTextAreaElement;
      ta.value = 'typed';
      app.n += 1;
      await flush();
      expect(ta.value).toBe('');
      expect({ ...app.md }).toEqual({ highlight });
      app.unmount();
    });
  }

  it('oninput で state に入れて value で渡すと、打った文字が残る', async () => {
    setupApp();
    const app = createApp('#app', { n: 0, body: '', md: createUiMdEditor({ value: (s: { body: string }) => s.body, oninput: (ev: Event) => { app.body = (ev.target as HTMLTextAreaElement).value; } }) }, (s) => [String(s.n), s.md()]);
    await flush();
    const ta = document.querySelector('#app textarea') as HTMLTextAreaElement;
    ta.value = 'typed';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    app.n += 1;
    await flush();
    expect(ta.value).toBe('typed');
    app.unmount();
  });
});
