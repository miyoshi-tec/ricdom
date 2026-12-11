// createTheme は、state に置くテーマの部品 (設計書 §72)。
//   - 当てる先は、アプリのマウント先 (と portalTo のときのアプリの入れ物)。document.body には触らない
//   - s.theme.palette = 'dark' で変わる。関数で渡すと、描くたびに state から決まる
//   - アプリを外す・キーから外すと、当てたものを消す
//   - アプリごとに独立
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { bindSelect } from '../../src/ui/bind.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createTheme } from '../../src/ui/theme.js';

afterEach(() => vi.restoreAllMocks());

const mount = (): { a: HTMLElement; b: HTMLElement; layer: HTMLElement } => {
  document.body.removeAttribute('style');
  document.body.removeAttribute('data-ricdom-theme');
  document.body.innerHTML = '<div id="a"></div><div id="b"></div><div id="layer"></div>';
  return { a: document.getElementById('a')!, b: document.getElementById('b')!, layer: document.getElementById('layer')! };
};
const scheme = (el: Element): string => (el as HTMLElement).style.getPropertyValue('color-scheme');
const ricVars = (el: Element): string[] => Array.from((el as HTMLElement).style).filter((k) => k.startsWith('--ric-'));

describe('createTheme: アプリのマウント先に当てる', () => {
  it('置くだけで、マウント先に当たる。document.body には触らない', () => {
    const { a } = mount();
    createApp('#a', { theme: createTheme({ palette: 'dark', density: 'compact', fontSize: 'lg' }) }, () => 'x');
    expect(a.getAttribute('data-ricdom-theme')).toBe('dark');
    expect(scheme(a)).toBe('dark');
    expect(a.style.getPropertyValue('--ric-font-size')).not.toBe('');
    expect(document.body.getAttribute('style')).toBeNull();
    expect(document.body.hasAttribute('data-ricdom-theme')).toBe(false);
  });

  it('s.theme.palette = … で変わる (density・fontSize も同じ)', () => {
    const { a } = mount();
    const app = createApp('#a', { theme: createTheme({ palette: 'light' }) }, () => 'x');
    const size = a.style.getPropertyValue('--ric-font-size');
    app.theme.palette = 'dark';
    app.theme.fontSize = 'lg';
    app.renderNow();
    expect(scheme(a)).toBe('dark');
    expect(a.style.getPropertyValue('--ric-font-size')).not.toBe(size);
  });

  it('bindSelect(s.theme, "palette", …) で選べる', () => {
    const { a } = mount();
    const app = createApp('#a', { theme: createTheme({ palette: 'light' }) }, (s) => bindSelect(s.theme, 'palette', { options: ['light', 'dark'] }));
    const select = a.querySelector('select')!;
    select.value = 'dark';
    select.dispatchEvent(new Event('change'));
    app.renderNow();
    expect(app.theme.palette).toBe('dark');
    expect(scheme(a)).toBe('dark');
  });

  it('関数で渡すと、描くたびにアプリの state から決まる', () => {
    const { a } = mount();
    const app = createApp('#a', { dark: false, theme: createTheme({ palette: (s: { dark: boolean }) => (s.dark ? 'dark' : 'light') }) }, () => 'x');
    expect(scheme(a)).toBe('light');
    app.dark = true;
    app.renderNow();
    expect(scheme(a)).toBe('dark');
  });

  it('vars で、名前を指定して CSS 変数を上書きできる', () => {
    const { a } = mount();
    createApp('#a', { theme: createTheme({ palette: 'light', vars: { '--ric-color-accent': 'rgb(1, 2, 3)' } }) }, () => 'x');
    expect(a.style.getPropertyValue('--ric-color-accent')).toBe('rgb(1, 2, 3)');
  });

  it('自前の portal (dialog・toast の描き先) は、マウント先の中にある (テーマを受け継ぐ)', () => {
    const { a } = mount();
    createApp('#a', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({ title: '題', open: true }, '本文') }, (s) => s.dlg());
    expect(a.contains(document.querySelector('[role="dialog"]'))).toBe(true);
  });

  it('portalTo のときは、そのアプリの入れ物にも当てる。portalTo の要素そのものには当てない', () => {
    const { a, layer } = mount();
    createApp('#a', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({ title: '題', open: true }, '本文') }, (s) => s.dlg(), { portalTo: layer });
    const box = document.querySelector('[role="dialog"]')!.closest('#layer > div')!;
    expect(scheme(a)).toBe('dark');
    expect(scheme(box)).toBe('dark');
    expect(scheme(layer)).toBe('');
  });
});

describe('createTheme: 外す', () => {
  it('アプリを外すと、当てたものを消す (ほかの inline style は残す)', () => {
    const { a } = mount();
    a.style.setProperty('margin', '3px');
    const app = createApp('#a', { theme: createTheme({ palette: 'dark' }) }, () => 'x');
    app.unmount();
    expect(ricVars(a)).toEqual([]);
    expect(scheme(a)).toBe('');
    expect(a.hasAttribute('data-ricdom-theme')).toBe(false);
    expect(a.style.getPropertyValue('margin')).toBe('3px');
  });

  it('キーを消すと外れ、新しいテーマを代入すると入れ替わる', () => {
    const { a } = mount();
    const app = createApp('#a', { theme: createTheme({ palette: 'dark' }) } as { theme?: ReturnType<typeof createTheme> }, () => 'x');
    app.theme = createTheme({ palette: 'teal' });
    app.renderNow();
    expect(a.getAttribute('data-ricdom-theme')).toBe('teal');
    delete app.theme;
    app.renderNow();
    expect(ricVars(a)).toEqual([]);
  });
});

describe('createTheme: アプリごとに独立', () => {
  it('2 つのアプリは、それぞれのマウント先に別のテーマを持つ', () => {
    const { a, b } = mount();
    const appA = createApp('#a', { theme: createTheme({ palette: 'dark' }) }, () => 'A');
    createApp('#b', { theme: createTheme({ palette: 'teal' }) }, () => 'B');
    appA.theme.palette = 'cyber';
    appA.renderNow();
    expect(a.getAttribute('data-ricdom-theme')).toBe('cyber');
    expect(b.getAttribute('data-ricdom-theme')).toBe('teal');
    appA.unmount();
    expect(b.getAttribute('data-ricdom-theme')).toBe('teal');
  });

  it('同じアプリに 2 つ置くと、エラーで知らせる (1 回だけ)', () => {
    const { a } = mount();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = createApp('#a', { theme: createTheme({ palette: 'dark' }), other: createTheme({ palette: 'teal' }) }, () => 'x');
    app.renderNow();
    app.renderNow();
    expect(a.getAttribute('data-ricdom-theme')).toBe('dark');
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toContain('already has a createTheme');
  });
});

describe('createTheme: 間違いを知らせる', () => {
  it('書き間違えた名前と、無いパレットの名前', () => {
    mount();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const app = createApp('#a', { theme: createTheme({ palette: 'light' }) }, () => 'x');
    (app.theme as unknown as Record<string, unknown>).pallete = 'dark';
    expect(String(warn.mock.calls[0]![0])).toContain('createTheme has no prop "pallete". Available: palette, density, fontSize, vars');
    (app.theme as unknown as Record<string, unknown>).palette = 'nope';
    app.renderNow();
    expect(String(warn.mock.calls[1]![0])).toContain('palette "nope" is not valid');
  });
});
