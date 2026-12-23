// 決まった値だけの指定に、知らない値が来たら、開発用のビルドで知らせる (2.0.0-alpha.57)。
// alpha.56 までは、型検査の無い JavaScript で `variant: 'secondary'` と書くと、見た目が変わらないだけで何も出なかった。
// 知らせるだけで、動き (付くクラスなど) は変えない。製品用のビルドに文が残らないことは tests/browser/devIifeWarn.test.ts。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiMdEditor } from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';
import { captureConsole, type CapturedConsole } from '../_helpers/console.js';
import { setupApp } from '../_helpers/dom.js';

type Any = any;
let warn: CapturedConsole;
beforeEach(() => {
  warn = captureConsole('warn');
});
afterEach(() => vi.restoreAllMocks());

/** render を 3 回走らせる */
const show = (state: object, render: (s: Any) => Any): Any => {
  setupApp();
  const app = createApp('#app', state, render) as Any;
  app.renderNow();
  app.renderNow();
  return app;
};
const part = (create: Any, props: object = {}) => (given: object): unknown => show({ part: create(props) }, (s) => s.part(given));
const items = [{ key: 'a', label: 'A' }];

// [文に出る名前, 指定, 使える値の全部, 指定を渡して 3 回描く (toast.show は 3 回呼ぶ) 関数]
const ROWS: [string, string, string[], (given: Any) => unknown][] = [
  ['uiButton', 'variant', ['default', 'primary', 'ghost', 'link'], (given) => show({}, () => ui.uiButton(given, 'x'))],
  ['uiText', 'variant', ['default', 'muted', 'title', 'label'], (given) => show({}, () => ui.uiText(given, 'x'))],
  ['uiPanel', 'layout', ['col', 'row'], (given) => show({}, () => ui.uiPanel(given, 'x'))],
  ['createUiTabs', 'variant', ['line', 'pill'], part(ui.createUiTabs, { items })],
  ['createUiCollapseBox', 'direction', ['vertical', 'horizontal', 'both'], part(ui.createUiCollapseBox)],
  ['createUiScrollPane', 'follow', ['bottom', 'top', 'none'], part(ui.createUiScrollPane)],
  ['createUiSplitter', 'placement', ['left', 'right', 'top', 'bottom'], part(ui.createUiSplitter)],
  ['createUiTooltip', 'placement', ['auto', 'top', 'bottom', 'right', 'left'], part(ui.createUiTooltip, { content: 'c' })],
  ['show of createToast', 'variant', ['default', 'success', 'error', 'warning', 'info'], (given) => {
    const app = show({ toast: ui.createToast() }, () => null);
    for (let i = 0; i < 3; i++) app.toast.show('m', given);
    app.unmount();
  }],
  ['createUiTweakPanel keys (n)', 'type', ['number', 'range', 'checkbox', 'text', 'select', 'radiobutton', 'color'], (given) => show({ p: ui.createUiTweakPanel({ data: { n: 1 }, keys: { n: given } }) }, (s) => s.p())],
  ['createUiMdEditor', 'highlight', ['markdown', 'none'], part(createUiMdEditor)],
];
const oneOf = (values: string[]): string => `${values.slice(0, -1).map((v) => `'${v}'`).join(', ')} or '${values[values.length - 1]}'`;

describe.each(ROWS)('%s の %s', (name, key, values, use) => {
  // 値は部品ごとに変える: 状態を持たない部品は、同じ値をページで 1 回しか知らせない (前のテストで知らせた値はもう出ない)
  it('知らない値は、使える値と渡した値を書いて、何回描いても 1 回だけ知らせる', () => {
    use({ [key]: 'nope' });
    expect(warn.messages()).toEqual([`ricdom: "${key}" of ${name} must be ${oneOf(values)}, not "nope".`]);
  });

  it('文字列でない値も知らせる', () => {
    use({ [key]: 3 });
    use({ [key]: null });
    expect(warn.messages()).toEqual([3, null].map((v) => `ricdom: "${key}" of ${name} must be ${oneOf(values)}, not ${v}.`));
  });

  it('正しい値の全部と、undefined と、渡さないときは知らせない', () => {
    for (const value of values) use({ [key]: value });
    use({ [key]: undefined });
    use({});
    expect(warn.messages()).toEqual([]);
  });
});

describe('知らせ方', () => {
  it('違う値は別に知らせる。元からある名前 (toString など) も知らない値', () => {
    let variant = 'one';
    const app = show({}, () => ui.uiButton({ variant } as Any, 'x'));
    for (variant of ['two', 'one', 'toString']) app.renderNow();
    expect(warn.messages().map((m) => m.split(', not ')[1])).toEqual(['"one".', '"two".', '"toString".']);
  });

  it('作るとき・代入・関数で渡したとき・描くときのどれでも知らせる', () => {
    const app = show({ n: 'fromState', made: ui.createUiTabs({ items, variant: 'made' } as Any), fn: ui.createUiTabs({ items, variant: (s: Any) => s.n } as Any) }, (s) => [s.made(), s.fn()]);
    app.made.variant = 'assigned';
    app.renderNow();
    app.n = 'pill';
    app.renderNow();
    expect(warn.messages().map((m) => m.split(', not ')[1])).toEqual(['"made".', '"fromState".', '"assigned".']);
  });

  it('動きは変えない (付くクラスは今までどおり)', () => {
    show({}, () => ui.uiButton({ variant: 'keep' } as Any, 'x'));
    expect(document.querySelector('button')!.className).toBe('ric-button ric-button--keep');
    expect(warn.messages().length).toBe(1);
  });

  it('createTheme の palette は、今までの文と回数のまま (描くたびに知らせる)', () => {
    show({ theme: ui.createTheme({ palette: 'neon' } as Any) }, () => null);
    const told = `ricdom: theme: palette "neon" is not valid (valid: ${ui.palettes.join(' / ')}). The default light is used.`;
    expect(new Set(warn.messages())).toEqual(new Set([told]));
    expect(warn.messages().length).toBeGreaterThan(1);
  });

  it('製品用 (NODE_ENV=production) では知らせない', () => {
    vi.stubEnv('NODE_ENV', 'production');
    for (const [, key, , use] of ROWS) use({ [key]: 'silent' });
    expect(warn.messages()).toEqual([]);
  });
});
