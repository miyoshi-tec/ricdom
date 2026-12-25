// 描画の中で描画しない (2.0.0-alpha.54、設計書 §85.5)。同じアプリの描画の途中に呼ばれた renderNow() は、その場では
// 描かず、その描画が終わった直後にもう一度描く。続けて描くのは 10 回までで、残りは次のフレームに回し、開発用の
// ビルドで知らせる。実ブラウザでのフォーカスの件は tests/browser/renderInsideRender.test.ts。

import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { setupApp } from './_helpers/dom.js';
import { captureConsole } from './_helpers/console.js';

describe('描画の途中に呼ばれた renderNow()', () => {
  it('その描画の中では描かず、終わった直後にもう一度描く', () => {
    const root = setupApp();
    let renders = 0;
    let depth = 0;
    let maxDepth = 0;
    let handle: any = null;
    handle = createApp('#app', { once: false, n: 0 } as any, (s: any) => {
      renders++;
      depth++;
      maxDepth = Math.max(maxDepth, depth);
      if (s.once) {
        s.once = false;
        s.n = 5;
        handle.renderNow(); // この描画の途中
      }
      depth--;
      return { tag: 'div', children: [String(s.n)] };
    });
    renders = 0;
    handle.once = true;
    handle.renderNow();
    expect(renders).toBe(2); // 1 回目の描画のあと、続けてもう 1 回
    expect(maxDepth).toBe(1); // 入れ子にならない
    expect(root.textContent).toBe('5');
  });

  it('描くたびに呼ばれ続けると、続けて 10 回まで描き、残りは次のフレームに回して知らせる', async () => {
    const root = setupApp();
    const warns = captureConsole('warn');
    let renders = 0;
    let handle: any = null;
    handle = createApp('#app', { loop: false, n: 0 } as any, (s: any) => {
      renders++;
      if (s.loop) handle.renderNow(); // 誤った書き方: render の中で renderNow()
      return { tag: 'div', children: [String(s.n)] };
    });
    renders = 0;
    handle.loop = true;
    handle.n = 1;
    handle.renderNow();
    expect(renders).toBe(10);
    expect(root.textContent).toBe('1');
    expect(warns.matching('ricdom: renderNow() was called during every drawing').length).toBe(1);
    // 次のフレームに回した描画は、予約した描画と同じく描かれる
    handle.loop = false;
    handle.n = 2;
    await new Promise((r) => setTimeout(r, 250)); // 余分な描画が来ないことも見るので、描画の予約の締め切り (200ms) より長く待つ
    expect(renders).toBe(11);
    expect(root.textContent).toBe('2');
    expect(warns.matching('ricdom:').length).toBe(1);
    warns.restore();
    handle.unmount();
  });
});
