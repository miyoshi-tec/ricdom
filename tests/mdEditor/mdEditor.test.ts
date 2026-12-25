// createUiMdEditor (src/mdEditor/mdEditor.ts、設計書 §3.4 部品契約)
//
// jsdom (レイアウト無し) での確認範囲: 登録忘れの検知、DOM 構造/role、色分けしないとき
// (highlight:'none' と上限超え) の形、ref/rest スプレッドの透過、input イベントでミラーが同期的に
// (await 無しで) 更新されること、dispose() が例外を投げないこと。
// 実レイアウト (折返し幅が textarea と一致すること等) は tests/browser/uiMdEditor.test.ts
// (実ブラウザ) で検証する。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/mdEditor.js';
import { captureConsole } from '../_helpers/console.js';
import { flush, place, setupApp, until } from '../_helpers/dom.js';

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

// 2.0.0-alpha.57: 色分けしないときも、外の箱・class・属性の付き先は同じ。違いは、写し (ミラー) が無いことだけ
// (文字が透明にならないことは tests/browser/uiMdEditor.test.ts)。alpha.56 までは、箱の無い textarea だけになっていた。
describe.each([
  ["highlight: 'none'", { highlight: 'none' as const }],
  ['上限を超えた本文', { maxHighlightLength: 2 }],
])('createUiMdEditor: 色分けしないとき (%s)', (_n, plain) => {
  it('写しが無いことのほかは、色分けするときと同じ物を描く', () => {
    const props = { value: 'hello', placeholder: 'memo', class: 'extra', style: { height: '240px' }, id: 'x', autoResize: { minRows: 2 } };
    const html = (more: object): string => {
      const root = setupApp();
      createApp('#app', { md: createUiMdEditor() }, (s) => s.md({ ...props, ...more }));
      root.querySelector('[data-ricdom-md-editor-id]')!.setAttribute('data-ricdom-md-editor-id', '');
      return root.innerHTML;
    };
    const colored = html({});
    expect(colored).toContain('<pre');
    expect(html(plain)).toBe(colored.replace(/<pre.*<\/pre>/, ''));
  });

  it('打つ・スクロール・変換の確定・dispose でエラーにならない', async () => {
    const error = vi.spyOn(console, 'error');
    const root = setupApp();
    const app = createApp('#app', { md: createUiMdEditor({ value: 'abc', ...plain }) }, (s) => s.md());
    const textarea = root.querySelector('textarea')!;
    const onerror = vi.fn();
    window.addEventListener('error', onerror);
    await flush(250); // 写しが無いので、合わせ (描画の次のフレーム、遅くとも 200ms 後) が済んだかを画面から知る方法が無い。時間で待つ
    textarea.value = 'abcd';
    for (const type of ['input', 'scroll', 'compositionend']) textarea.dispatchEvent(new Event(type));
    await flush(250); // エラーが出ないことを確かめるので、決まった時間だけ待つ
    app.unmount();
    window.removeEventListener('error', onerror);
    expect(onerror).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(app.md.value).toBe('abcd');
  });
});

describe('createUiMdEditor: 色分けの有無が切り替わっても、textarea は同じ要素のまま', () => {
  it('打って上限を超える → 戻る → highlight を切り替える。写しは、戻ったときに中身ごと出る', async () => {
    const root = setupApp();
    const app = createApp('#app', { highlight: 'markdown' as 'markdown' | 'none', md: createUiMdEditor({ value: 'ab' }) }, (s) => s.md({ highlight: s.highlight, maxHighlightLength: 3 }));
    const textarea = root.querySelector('textarea')!;
    const box = root.firstElementChild;
    const mirror = (): string | undefined => root.querySelector('pre')?.textContent ?? undefined;
    const drawn = (want: string | undefined): Promise<void> => until(() => mirror() === want, `写しが ${want === undefined ? '無くなる' : `「${want}」になる`}`);
    await drawn('ab');
    const steps: unknown[] = [mirror()];
    for (const [text, want] of [['abcd', undefined], ['abc', 'abc']] as const) {
      textarea.value = text;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await drawn(want);
      steps.push(mirror());
    }
    for (const [highlight, want] of [['none', undefined], ['markdown', 'abc']] as const) {
      app.highlight = highlight;
      await drawn(want);
      steps.push(mirror());
    }
    expect(steps).toEqual(['ab', undefined, 'abc', undefined, 'abc']);
    expect(root.querySelector('textarea')).toBe(textarea);
    expect(root.firstElementChild).toBe(box);
  });
});

describe('createUiMdEditor: DOM 構造・role', () => {
  it('div.ric-md-editor > (textarea.ric-md-editor__input, pre.ric-md-editor__mirror) を描画する', async () => {
    const app = setupApp();
    let md: ReturnType<typeof createUiMdEditor>;
    const handle = createApp('#app', {}, () => (md ? md({ value: '# hi' }) : null));
    md = place(handle, createUiMdEditor());
    await flush();

    const wrapper = app.querySelector('.ric-md-editor') as HTMLElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper.hasAttribute('data-ricdom-md-editor-id')).toBe(true);

    const mirror = wrapper.querySelector('pre') as HTMLElement;
    expect(mirror).not.toBeNull();
    expect(mirror.className).toBe('ric-md-editor__mirror');
    expect(mirror.getAttribute('aria-hidden')).toBe('true');

    const textarea = wrapper.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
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

// 属性とイベントは textarea に、class・style・key・title は外の箱に付く。表は tests/ui/attrTargets.test.ts。
// 前にあった wrapperClass / wrapperStyle は、要らなくなったので無くした。
describe('createUiMdEditor: class と style は外の箱に付く', () => {
  it('箱に付き、textarea には付かない', () => {
    const app = setupApp();
    createApp('#app', { md: createUiMdEditor({ class: 'mine', style: { height: '240px' } }) }, (s) => s.md());
    const box = app.querySelector('.ric-md-editor') as HTMLElement;
    expect([box.className, box.style.height]).toEqual(['ric-md-editor mine', '240px']);
    const textarea = app.querySelector('textarea') as HTMLTextAreaElement;
    expect([textarea.className, textarea.style.height]).toEqual(['ric-textarea ric-md-editor__input', '']);
  });

  it('無くした wrapperClass / wrapperStyle は、ほかの部品の知らない指定と同じ文で、1 回ずつ知らせる', async () => {
    const warn = captureConsole('warn');
    setupApp();
    const app = createApp('#app', { n: 0, md: createUiMdEditor({ wrapperClass: 'x' } as never) }, (s) => [String(s.n), s.md({ wrapperStyle: { height: '1px' } } as never)]);
    app.n = 1;
    await flush();
    const available = 'Available: value, onValueChange, highlight, maxHighlightLength, autoResize, class, style';
    expect(warn.messages()).toEqual([
      `ricdom: createUiMdEditor has no prop "wrapperClass". ${available}`,
      `ricdom: createUiMdEditor has no prop "wrapperStyle". ${available}`,
    ]);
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

// value は部品が持つ (2.0.0-alpha.57)。打つと s.md.value が変わり、onValueChange(next, detail) で知らせる。
// 渡した場所・代入・閉じた場所の表は tests/ui/partPlaces.test.ts (tabs などと同じ表)。
// alpha.56 までは値を持たず、oninput で state に入れて value で渡さないと、打った文字が次の描画で消えた。
describe('createUiMdEditor: value', () => {
  const type = (textarea: HTMLTextAreaElement, text: string): void => {
    textarea.value = text;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  };

  for (const highlight of ['markdown', 'none'] as const) {
    it(`highlight: '${highlight}': 何も書かなくても、打った文字が残る。欄の oninput も 1 回呼ばれ、その時点で value は新しい`, async () => {
      const root = setupApp();
      const seen: unknown[] = [];
      const app = createApp('#app', { n: 0, md: createUiMdEditor({
        highlight,
        onValueChange: (next, detail) => seen.push([next, detail]),
        oninput: (ev: Event) => seen.push([ev.type, app.md.value]),
      }) }, (s) => [String(s.n), s.md()]) as { n: number; md: { value?: string } };
      const textarea = root.querySelector('textarea')!;
      type(textarea, 'typed');
      app.n = 1;
      await flush();
      expect(textarea.value).toBe('typed');
      expect(app.md.value).toBe('typed');
      expect(seen).toEqual([['typed', { reason: 'user' }], ['input', 'typed']]);
    });
  }

  it('oninput で state に入れて value で渡す書き方も、そのまま動く', async () => {
    const root = setupApp();
    const app = createApp('#app', { n: 0, body: '', md: createUiMdEditor({ value: (s: { body: string }) => s.body, oninput: (ev: Event) => { app.body = (ev.target as HTMLTextAreaElement).value; } }) }, (s) => [String(s.n), s.md()]) as { n: number; body: string; md: { value?: string } };
    const textarea = root.querySelector('textarea')!;
    type(textarea, 'typed');
    app.n = 1;
    await flush();
    expect([textarea.value, app.body, app.md.value]).toEqual(['typed', 'typed', 'typed']);
  });

  it('アプリが代入すると、欄が変わる', async () => {
    const root = setupApp();
    const app = createApp('#app', { md: createUiMdEditor({ value: 'a' }) }, (s) => s.md());
    app.md.value = '# b';
    await flush();
    expect(root.querySelector('textarea')!.value).toBe('# b');
  });

  it('2 か所に描くと、どちらの色付けも、その場所の文字になる', async () => {
    const root = setupApp();
    createApp('#app', { md: createUiMdEditor({ value: '# held' }) }, (s) => [s.md(), s.md({ value: '# given' })]);
    const mirrors = (): string[] => [...root.querySelectorAll('pre')].map((m) => m.textContent!);
    await flush();
    expect(mirrors()).toEqual(['# held', '# given']);
    const second = root.querySelectorAll('textarea')[1]!;
    type(second, '# typed');
    expect(mirrors()).toEqual(['# held', '# typed']); // 打った場所だけ、その場で変わる
  });
});
