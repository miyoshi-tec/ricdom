// 実ブラウザ: 画面に入りきらない dialog (2.0.0-alpha.60)。見出し (題名と ✕) とボタンの行はいつも見えていて、本文だけが
// スクロールする。前は dialog の全体がスクロールしたので、開いたときにフッターのボタンへフォーカスが移ると、下の端まで
// スクロールして、題名と本文の始まりが見えなかった (第 4 回の AI の実験の報告。360×640 の画面)。

import { page, userEvent } from '@vitest/browser/context';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { uiButton } from '../../src/ui/button.js';
import { uiCol } from '../../src/ui/col.js';
import { createDialog, type DialogProps } from '../../src/ui/dialog.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { uiInput } from '../../src/ui/input.js';
import { uiRow } from '../../src/ui/row.js';
import type { RicNode } from '../../src/types.js';
import { dialogOpened, flush, setupApp } from '../_helpers/dom.js';

injectStyles(document);
const { innerWidth, innerHeight } = window;
beforeAll(() => page.viewport(360, 640));
afterAll(() => page.viewport(innerWidth, innerHeight));
afterEach(() => document.documentElement.removeAttribute('dir'));

const lines = (n: number): RicNode[] => Array.from({ length: n }, (_, i) => ({ tag: 'p', children: [`line ${i}`] }));
const open = async (props: DialogProps, ...children: RicNode[]) => {
  const el = setupApp();
  const app = createApp(el, { dlg: createDialog({ title: 'Title', ...props }, ...children) }, () => null);
  app.dlg.open = true;
  await flush();
  await dialogOpened();
  const $ = (name: string): HTMLElement => el.querySelector<HTMLElement>(`.ric-dialog${name}`)!;
  return { app, root: $(''), header: $('__header'), body: $('__body'), footer: $('__footer') };
};
/** dialog の枠の中に、全部見えているか */
const shown = (el: Element, root: Element): boolean => {
  const [a, b] = [el.getBoundingClientRect(), root.getBoundingClientRect()];
  return a.top >= b.top && a.bottom <= b.bottom && a.height > 0;
};

describe('実ブラウザ: 画面に入りきらない dialog', () => {
  it('開いたとき、題名・ボタン・本文の始まりが見えている。スクロールするのは本文だけ', async () => {
    const { root, header, body, footer } = await open({ actions: [uiButton('OK')] }, ...lines(60));
    expect(root.getBoundingClientRect().height).toBeLessThanOrEqual(640 * 0.9 + 1);
    expect([shown(header, root), shown(footer, root), shown(body.firstElementChild!, body)]).toEqual([true, true, true]);
    expect([root.scrollTop, body.scrollTop]).toEqual([0, 0]);
    expect(root.scrollHeight).toBe(root.clientHeight);
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
    body.scrollTop = 1e6;
    expect([shown(header, root), shown(footer, root), shown(body.lastElementChild!, body)]).toEqual([true, true, true]);
  });

  it('本文にフォーカスを受ける物が無ければ、本文にフォーカスが移り、キーボードで読み進められる。Tab で回る輪にも入る', async () => {
    const { body, footer, header } = await open({ actions: [uiButton('OK')] }, ...lines(60));
    expect(document.activeElement).toBe(body);
    expect(getComputedStyle(body).outlineOffset).toBe('-2px'); // 線は箱の内側 (外側だと dialog の端で左右が切れる)
    await userEvent.keyboard('{PageDown}');
    await expect.poll(() => body.scrollTop).toBeGreaterThan(100);
    const seen: (Element | null)[] = [];
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard('{Tab}');
      seen.push(document.activeElement);
    }
    expect(seen).toEqual([footer.querySelector('button'), header.querySelector('button'), body]);
  });

  it('本文にフォーカスを受ける物があれば、これまでどおりそこへ移る', async () => {
    const { body } = await open({ actions: [uiButton('OK')] }, uiInput({ id: 'first' }), ...lines(60));
    expect(document.activeElement).toBe(body.querySelector('#first'));
    expect(body.hasAttribute('tabindex')).toBe(false);
  });

  it('入りきる dialog は、スクロールせず、本文は Tab で止まらない', async () => {
    const { root, body, footer } = await open({ actions: [uiButton('OK')] }, 'Short.');
    expect([root.scrollHeight, body.scrollHeight]).toEqual([root.clientHeight, body.clientHeight]);
    expect(body.hasAttribute('tabindex')).toBe(false);
    expect(document.activeElement).toBe(footer.querySelector('button'));
  });

  // WebKit は、負の余白で広げた箱を、外側のスクロールできる幅に数える (横に動いて、題名が枠に付いた)
  it('どの大きさの中身でも、dialog は横にスクロールしない', async () => {
    for (const content of [['Short.'], lines(60), [uiInput({}), ...lines(3)]]) {
      const { root } = await open({ actions: [uiButton('OK')] }, ...content);
      expect(root.scrollWidth).toBe(root.clientWidth);
    }
  });

  it('長い文で開いたあと、入りきる中身で開き直すと、本文は Tab で止まらない', async () => {
    const { app, body } = await open({ actions: [uiButton('OK')] }, ...lines(60));
    expect(body.tabIndex).toBe(0);
    app.dlg.open = false;
    await flush();
    app.dlg.children = [uiInput({})];
    app.dlg.open = true;
    await flush();
    await dialogOpened();
    expect(body.hasAttribute('tabindex')).toBe(false);
  });

  it('フォーカスがフッターのボタンにあっても、Tab で本文に入り、キーボードで読み進められる (autofocus を付けたとき)', async () => {
    const { body, footer } = await open({ actions: [uiButton({ autofocus: true }, 'OK')] }, ...lines(60));
    expect(document.activeElement).toBe(footer.querySelector('button'));
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(body);
    await userEvent.keyboard('{PageDown}');
    await expect.poll(() => body.scrollTop).toBeGreaterThan(100);
  });

  it('開いたあとで本文が長くなっても、Tab で本文に入れる', async () => {
    const { app, body, footer } = await open({ actions: [uiButton('OK')] }, 'Short.');
    expect(document.activeElement).toBe(footer.querySelector('button'));
    app.dlg.children = lines(60);
    await flush();
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(body);
  });

  it('下まで読んで閉じ、開き直すと、本文の始まりから見える', async () => {
    const { app, body } = await open({ actions: [uiButton('OK')] }, ...lines(60));
    body.scrollTop = 1e6;
    app.dlg.open = false;
    await flush();
    app.dlg.open = true;
    await flush();
    await dialogOpened();
    expect(body.scrollTop).toBe(0);
  });

  // 320×256 = 1280×1024 の画面を 400% に拡大した大きさ (WCAG 1.4.10)。見出しとボタンだけで埋まるので、全体がスクロールする
  it('とても低い窓では、dialog の全体がスクロールして、本文が読める', async () => {
    await page.viewport(320, 256);
    const { root, body } = await open({ title: 'A title that needs two lines here', actions: ['Discard all', 'Keep a copy', 'Save now'].map((t) => uiButton(t)) }, ...lines(12));
    expect(body.scrollHeight).toBe(body.clientHeight);
    expect(root.scrollHeight).toBeGreaterThan(root.clientHeight);
    await page.viewport(360, 640);
  });

  // 2.0.0-alpha.61 (App-K・App-L の報告): 低い窓だけ、フォーカスがフッターのボタンへ移り、下の端までスクロールして開いた。
  // スマートフォンの横向きがこの高さになる
  it('とても低い窓でも、題名から見える。フォーカスは dialog にあり、キーボードで読み進められる。開き直しても同じ', async () => {
    await page.viewport(640, 300);
    const { app, root, header, footer } = await open({ actions: [uiButton('OK')] }, ...lines(60));
    const fromStart = (): void => {
      expect([root.scrollTop, shown(header, root)]).toEqual([0, true]);
      expect(document.activeElement).toBe(root);
    };
    fromStart();
    await userEvent.keyboard('{PageDown}');
    await expect.poll(() => root.scrollTop).toBeGreaterThan(100);
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(header.querySelector('button'));
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(footer.querySelector('button'));
    root.scrollTop = 1e6;
    app.dlg.open = false;
    await flush();
    app.dlg.open = true;
    await flush();
    await dialogOpened();
    fromStart();
    await page.viewport(360, 640);
  });

  it('とても低い窓でも、全部見えている dialog では、フッターのボタンにフォーカスが移る', async () => {
    await page.viewport(640, 300);
    const { root, footer } = await open({ actions: [uiButton('OK')] }, 'Short.');
    expect(root.scrollHeight).toBe(root.clientHeight);
    expect(document.activeElement).toBe(footer.querySelector('button'));
    await page.viewport(360, 640);
  });

  // 2.0.0-alpha.61: 低い窓では、本文の一番長い行が題名とボタンの行まで広げた (App-P の報告)。
  // 題名の長いファイル名は、窓の高さに関係なく ✕ を外へ押し出した
  it.each([640, 300])('長い 1 行や、題名の長いファイル名があっても、✕ とボタンは dialog の中にある (高さ %i)', async (height) => {
    await page.viewport(360, height);
    const name = 'monthly_report_'.repeat(9) + '.pdf'; // 「-」や空白が無いので、ふつうは折り返せない
    const oneLine: RicNode = { tag: 'div', style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, children: ['long text '.repeat(30)] };
    for (const title of ['Title', name, `Open ${name}`]) {
      const { root, header, footer } = await open({ title, actions: [uiButton('OK')] }, oneLine, ...lines(20));
      const { left, right } = root.getBoundingClientRect();
      for (const button of [header.querySelector('button')!, footer.querySelector('button')!]) {
        const b = button.getBoundingClientRect();
        expect([b.width > 0, b.left >= left, b.right <= right]).toEqual([true, true, true]);
      }
      expect(root.scrollWidth).toBe(root.clientWidth);
    }
    await page.viewport(360, 640);
  });

  // 2.0.0-alpha.61 の点検: 列の幅を枠に合わせる直し方では、枠より広い物が、スクロールの届かない始まりの側へはみ出した
  it.each(['ltr', 'rtl'])('actions の物が枠より広くても、横に送れば、始まりから終わりまで読める (%s)', async (dir) => {
    document.documentElement.dir = dir;
    const button = uiButton('サーバーのファイルを上書きして、このダイアログを閉じる');
    for (const node of [button, uiRow(button), uiCol(button), { tag: 'div', children: [button] }] as RicNode[]) {
      const { root, footer } = await open({ actions: [node] }, 'Short.');
      const text = document.createRange();
      text.selectNodeContents(footer.querySelector('button')!);
      root.scrollLeft = 0;
      const frame = root.getBoundingClientRect();
      const start = text.getBoundingClientRect();
      expect(dir === 'ltr' ? start.left >= frame.left : start.right <= frame.right).toBe(true);
      root.scrollLeft = dir === 'ltr' ? 1e6 : -1e6;
      const end = text.getBoundingClientRect();
      expect(dir === 'ltr' ? end.right <= frame.right : end.left >= frame.left).toBe(true);
    }
  });

  it('長い文と並べた短いボタンは、縮まず、1 行のまま', async () => {
    const text: RicNode = { tag: 'span', children: ['There are changes that are not saved yet. '.repeat(4)] };
    const size = async (...actions: RicNode[]): Promise<number[]> => {
      const { footer } = await open({ actions }, 'Short.');
      const { width, height } = footer.querySelector('button')!.getBoundingClientRect();
      return [width, height];
    };
    const alone = await size(uiButton('Save now'));
    expect(await size(text, uiButton('Save now'))).toEqual(alone);
    expect(await size({ tag: 'div', style: { display: 'flex', alignItems: 'center' }, children: [text, uiButton('Save now')] })).toEqual(alone);
    expect(await size(uiRow({ style: { flexWrap: 'nowrap' } }, text, uiButton('Save now')))).toEqual(alone);
    // flex: 1 で並べたボタンは、入りきらなければ次の行へ送られる。中では折り返さない
    const even = ['Close without saving', 'Go back', 'Save'].map((t) => uiButton({ style: { flex: 1 } }, t));
    expect((await size(...even))[1]).toBe(alone[1]);
  });

  it('横に送って閉じても、開き直すと始まりから見える (低い窓では全体、ふつうは本文)', async () => {
    for (const height of [300, 640]) {
      await page.viewport(360, height);
      const { app, root, body } = await open({ actions: [uiButton('OK')] }, { tag: 'div', style: { whiteSpace: 'nowrap' }, children: ['long text '.repeat(30)] });
      const box = height === 300 ? root : body;
      box.scrollLeft = 200;
      expect(box.scrollLeft).toBe(200);
      app.dlg.open = false;
      await flush();
      app.dlg.open = true;
      await flush();
      await dialogOpened();
      expect([root.scrollLeft, body.scrollLeft]).toEqual([0, 0]);
    }
    await page.viewport(360, 640);
  });

  it('本文の端の入力欄のフォーカスの線 (3px) が切れない。となりの余白は、これまでと同じ', async () => {
    for (const n of [0, 60]) {
      const { root, header, body, footer } = await open({ actions: [uiButton('OK')] }, uiInput({}), ...lines(n));
      const [r, h, b, f, i] = [root, header, body, footer, body.firstElementChild!].map((el) => el.getBoundingClientRect());
      const space = parseFloat(getComputedStyle(root).columnGap);
      expect(i!.left - b!.left).toBeGreaterThanOrEqual(3);
      expect(i!.top - b!.top).toBeGreaterThanOrEqual(3);
      expect(i!.left - r!.left).toBeCloseTo(space + 1, 0); // 枠の 1px と、dialog の余白
      expect(i!.top - h!.bottom).toBeCloseTo(space, 0);
      if (!n) expect(f!.top - i!.bottom).toBeCloseTo(space, 0);
    }
  });
});
