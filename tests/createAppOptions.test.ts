// createApp の第 4 引数 (options) の確認 (2.0.0-alpha.45、設計書 §70.12)。
//
// 知らない名前や、違う形の値を、黙って無視しない:
//   - 前の版の `setup` を渡したまま更新すると、呼ばれないだけで何も出ず、あとで「部品が関数ではない」という
//     分かりにくいエラーになっていた → 開発時に、知らない名前を知らせる
//   - `portalTo` にセレクタの文字列を渡すと、中で例外になっていた → 知らせて、自動の置き場所を使う

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { fakePart, flush, place, setupApp } from './_helpers/dom.js';

describe('createApp の options', () => {
  let originalNodeEnv: string | undefined;
  let warnSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    originalNodeEnv = process.env.NODE_ENV;
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  const said = (spy: ReturnType<typeof vi.spyOn>, text: string): boolean => spy.mock.calls.some((c: unknown[]) => String(c[0]).includes(text));

  it('開発時: 知らない名前 (前の版の setup など) を知らせる。使える名前も言う', () => {
    process.env.NODE_ENV = 'development';
    setupApp();
    createApp('#app', {}, () => ({ tag: 'div' }), { setup: () => {} } as never);
    expect(said(warnSpy, '"setup"')).toBe(true);
    expect(said(warnSpy, 'portalTo')).toBe(true);
  });

  it('開発時: portalTo だけなら何も言わない', () => {
    process.env.NODE_ENV = 'development';
    document.body.innerHTML = '<div id="app"></div><div id="layer"></div>';
    createApp('#app', {}, () => ({ tag: 'div' }), { portalTo: document.getElementById('layer')! });
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('製品用のビルドでは、知らない名前では何も言わない', () => {
    process.env.NODE_ENV = 'production';
    setupApp();
    createApp('#app', {}, () => ({ tag: 'div' }), { setup: () => {} } as never);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('portalTo が要素でない (セレクタの文字列など): エラーで知らせて、自動の置き場所を使う', async () => {
    const app = setupApp();
    const handle = createApp('#app', {} as { part?: unknown }, () => ({ tag: 'div', id: 'main' }), { portalTo: '#layer' as never });
    expect(said(errorSpy, 'portalTo')).toBe(true);
    place(handle, fakePart({ renderPortal: () => ({ tag: 'span', id: 'out', children: ['x'] }) }));
    await flush();
    expect(app.querySelector('#main')).not.toBeNull();
    expect(app.querySelector('[data-ricdom-role="portal"] #out')!.textContent).toBe('x');
  });
});
