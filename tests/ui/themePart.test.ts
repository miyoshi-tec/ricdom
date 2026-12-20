// createTheme は、state に置くテーマの部品 (設計書 §72)。
//   - 当てる先は、アプリのマウント先 (と portalTo のときのアプリの入れ物)。document.body には触らない
//   - s.theme.palette = 'dark' で変わる。関数で渡すと、描くたびに state から決まる
//   - アプリを外す・キーから外すと、当てたものを消す
//   - アプリごとに独立
// 2.0.0-alpha.55 (CSS の B 案): テーマが要素に書くのは属性 data-ricdom-theme と、style の指定に書いた物だけ。パレットの値は CSS にある
// (色が実際に変わることは実ブラウザで確かめる: tests/browser/uiTheme.test.ts・themeAuto.test.ts)。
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
const palette = (el: Element): string | null => el.getAttribute('data-ricdom-theme');
const ricVars = (el: Element): string[] => Array.from((el as HTMLElement).style).filter((k) => k.startsWith('--ric-'));

describe('createTheme: アプリのマウント先に当てる', () => {
  it('置くだけで、マウント先に当たる。document.body には触らない', () => {
    const { a } = mount();
    createApp('#a', { theme: createTheme({ palette: 'dark', style: { '--ric-space': '.25em', fontSize: '14px' } }) }, () => 'x');
    expect(palette(a)).toBe('dark');
    expect(a.style.getPropertyValue('--ric-space')).toBe('.25em');
    expect(a.style.getPropertyValue('font-size')).toBe('14px');
    expect(document.body.getAttribute('style')).toBeNull();
    expect(document.body.hasAttribute('data-ricdom-theme')).toBe(false);
  });

  it('s.theme.palette = … で変わる (style も同じ。前の style に有って今回無い物は消える)', () => {
    const { a } = mount();
    const app = createApp('#a', { theme: createTheme({ palette: 'light', style: { '--ric-space': '.25em' } }) }, () => 'x');
    app.theme.palette = 'dark';
    app.theme.style = { fontSize: '20px' };
    app.renderNow();
    expect(palette(a)).toBe('dark');
    expect(a.style.getPropertyValue('font-size')).toBe('20px');
    expect(a.style.getPropertyValue('--ric-space')).toBe('');
  });

  it('bindSelect(s.theme, "palette", …) で選べる', () => {
    const { a } = mount();
    const app = createApp('#a', { theme: createTheme({ palette: 'light' }) }, (s) => bindSelect(s.theme, 'palette', { options: ['light', 'dark'] }));
    const select = a.querySelector('select')!;
    select.value = 'dark';
    select.dispatchEvent(new Event('change'));
    app.renderNow();
    expect(app.theme.palette).toBe('dark');
    expect(palette(a)).toBe('dark');
  });

  it('関数で渡すと、描くたびにアプリの state から決まる', () => {
    const { a } = mount();
    const app = createApp('#a', { dark: false, theme: createTheme({ palette: (s: { dark: boolean }) => (s.dark ? 'dark' : 'light') }) }, () => 'x');
    expect(palette(a)).toBe('light');
    app.dark = true;
    app.renderNow();
    expect(palette(a)).toBe('dark');
  });

  it('style で、名前を指定して CSS 変数を上書きできる', () => {
    const { a } = mount();
    createApp('#a', { theme: createTheme({ palette: 'light', style: { '--ric-color-accent': 'rgb(1, 2, 3)' } }) }, () => 'x');
    expect(a.style.getPropertyValue('--ric-color-accent')).toBe('rgb(1, 2, 3)');
  });

  it('自前の portal (dialog・toast の描き先) は、マウント先の中にある (テーマを受け継ぐ)', () => {
    const { a } = mount();
    createApp('#a', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({ title: '題', open: true }, '本文') }, () => 'x');
    expect(a.contains(document.querySelector('[role="dialog"]'))).toBe(true);
  });

  it('portalTo のときは、そのアプリの入れ物にも当てる。portalTo の要素そのものには当てない', () => {
    const { a, layer } = mount();
    createApp('#a', { theme: createTheme({ palette: 'dark' }), dlg: createDialog({ title: '題', open: true }, '本文') }, () => 'x', { portalTo: layer });
    const box = document.querySelector('[role="dialog"]')!.closest('#layer > div')!;
    expect(palette(a)).toBe('dark');
    expect(palette(box)).toBe('dark');
    expect(palette(layer)).toBeNull();
  });
});

describe('createTheme: 外す', () => {
  it('アプリを外すと、当てたものを消す (ほかの inline style は残す)', () => {
    const { a } = mount();
    a.style.setProperty('margin', '3px');
    const app = createApp('#a', { theme: createTheme({ palette: 'dark', style: { '--ric-space': '1em', padding: '2px' } }) }, () => 'x');
    app.unmount();
    expect(ricVars(a)).toEqual([]);
    expect(a.style.getPropertyValue('padding')).toBe('');
    expect(a.hasAttribute('data-ricdom-theme')).toBe(false);
    expect(a.style.getPropertyValue('margin')).toBe('3px');
  });

  it('キーを消すと外れ、新しいテーマを代入すると入れ替わる', () => {
    const { a } = mount();
    const app = createApp('#a', { theme: createTheme({ palette: 'dark', style: { '--ric-space': '1em' } }) } as { theme?: ReturnType<typeof createTheme> }, () => 'x');
    app.theme = createTheme({ palette: 'teal' });
    app.renderNow();
    expect(a.getAttribute('data-ricdom-theme')).toBe('teal');
    expect(ricVars(a)).toEqual([]);
    delete app.theme;
    app.renderNow();
    expect(a.hasAttribute('data-ricdom-theme')).toBe(false);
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
    expect(String(warn.mock.calls[0]![0])).toContain('createTheme has no prop "pallete". Available: palette, style');
    (app.theme as unknown as Record<string, unknown>).palette = 'nope';
    app.renderNow();
    expect(String(warn.mock.calls[1]![0])).toContain('palette "nope" is not valid');
  });
});

describe('createTheme: 外すと、当てる前の状態に戻す (設計書 §72.5)', () => {
  it('前からあった同じ名前の style・属性は、元の値に戻る。テーマが足したものは消える。テーマが触らない物は残る', () => {
    const { a } = mount();
    a.style.setProperty('--ric-color-accent', 'rgb(9, 9, 9)');
    a.style.setProperty('--ric-my-extra', '1px', 'important');
    a.style.setProperty('margin', '3px');
    a.setAttribute('data-ricdom-theme', 'mine');
    const app = createApp('#a', { theme: createTheme({ palette: 'light', style: { '--ric-color-accent': 'rgb(1, 2, 3)', margin: '5px' } }) }, () => 'x');
    expect(a.style.getPropertyValue('--ric-color-accent')).toBe('rgb(1, 2, 3)'); // 当たっている間はテーマの値
    expect(a.style.getPropertyValue('margin')).toBe('5px');
    expect(a.getAttribute('data-ricdom-theme')).toBe('light');
    // 途中で書く名前が増えても、増えた名前の前の値を覚える
    app.theme.style = { '--ric-color-accent': 'rgb(1, 2, 3)', '--ric-space': '1em' };
    app.theme.palette = 'dark';
    app.renderNow();
    app.unmount();
    expect(a.style.getPropertyValue('--ric-color-accent')).toBe('rgb(9, 9, 9)');
    expect(a.style.getPropertyValue('--ric-my-extra')).toBe('1px');
    // !important が戻ることは実ブラウザで確かめる (jsdom は変数の !important を持たない): tests/browser/themePart.test.ts
    expect(a.style.getPropertyValue('margin')).toBe('3px');
    expect(a.getAttribute('data-ricdom-theme')).toBe('mine');
    expect(ricVars(a).sort()).toEqual(['--ric-color-accent', '--ric-my-extra']);
  });

  it('入れ替えても、外したときに戻るのは最初の状態 (間のテーマの値は残らない)', () => {
    const { a } = mount();
    a.style.setProperty('--ric-color-accent', 'rgb(9, 9, 9)');
    const app = createApp('#a', { theme: createTheme({ palette: 'dark', style: { '--ric-color-accent': 'red' } }) } as { theme?: ReturnType<typeof createTheme> }, () => 'x');
    app.theme = createTheme({ palette: 'teal', style: { '--ric-color-accent': 'blue' } });
    app.renderNow();
    delete app.theme;
    expect(ricVars(a)).toEqual(['--ric-color-accent']);
    expect(a.style.getPropertyValue('--ric-color-accent')).toBe('rgb(9, 9, 9)');
    expect(a.hasAttribute('data-ricdom-theme')).toBe(false);
  });
});
