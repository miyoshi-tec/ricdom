// 1 つの部品が、state の 1 段目の 2 つのキーにあるとき。
// 部品を別のキーへ移す (`app.b = app.a; delete app.a`) と、移した先で登録が外れていた
// (キーが 1 つ消えた時点で破棄していた)。破棄は、その部品を持つ最後のキーが消えたときだけにする。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { Host, Part } from '../src/types.js';
import { setupApp } from './_helpers/dom.js';

const makePart = (): Part & { (): null; attached: number; disposed: number } => {
  const part = (() => null) as Part & { (): null; attached: number; disposed: number };
  part.attached = 0;
  part.disposed = 0;
  part.attach = (_h: Host) => {
    part.attached += 1;
  };
  part.dispose = () => {
    part.disposed += 1;
  };
  return part;
};

const originalNodeEnv = process.env.NODE_ENV;
afterEach(() => {
  vi.restoreAllMocks();
  process.env.NODE_ENV = originalNodeEnv;
});

describe.each(['production', 'development'])('1 つの部品が 2 つのキーにあるとき (%s)', (mode) => {
  beforeEach(() => {
    process.env.NODE_ENV = mode;
  });

  it('別のキーへ移しても、破棄されない', () => {
    setupApp();
    const part = makePart();
    const app = createApp('#app', { a: part } as Record<string, unknown>, () => ({ tag: 'div' }));
    app.b = app.a;
    delete app.a;
    expect(part.disposed).toBe(0);
    expect(part.attached).toBe(1);
  });

  it('片方のキーを別の値に入れ替えても、破棄されない', () => {
    setupApp();
    const part = makePart();
    const app = createApp('#app', { a: part, b: part } as Record<string, unknown>, () => ({ tag: 'div' }));
    app.a = 1;
    expect(part.disposed).toBe(0);
  });

  it('最後のキーが消えたときに、1 回だけ破棄される', () => {
    setupApp();
    const part = makePart();
    const app = createApp('#app', { a: part, b: part } as Record<string, unknown>, () => ({ tag: 'div' }));
    delete app.a;
    delete app.b;
    expect(part.disposed).toBe(1);
  });

  it('外したあとで置き直すと、もう一度登録される', () => {
    setupApp();
    const part = makePart();
    const app = createApp('#app', { a: part } as Record<string, unknown>, () => ({ tag: 'div' }));
    delete app.a;
    app.a = part;
    expect(part.disposed).toBe(1);
    expect(part.attached).toBe(2);
  });
});
