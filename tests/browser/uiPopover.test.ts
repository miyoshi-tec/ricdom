// 実ブラウザ回帰テスト: createPopover の flip (viewport 下端付近で above になる、設計書 F)。
// jsdom は getBoundingClientRect/window.innerHeight による実測フローを持たないため、
// below/above の実測フリップはここでのみ検証できる。
// 2.0.0-alpha.48 で開くボタン (trigger) を廃止し、createMenu と同じ openAt で開くようにした (設計書 §77)。
// 開くボタンはアプリが書き、その onclick から s.pop.openAt(ev.currentTarget) で開く。ここでもその書き方で確かめる。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import type { RicNode } from '../../src/types.js';
import { uiButton } from '../../src/ui/button.js';
import { createPopover } from '../../src/ui/popover.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { captureConsole } from '../_helpers/console.js';
import { closedAfterMotion, flush, settled, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

// 開いている本体。閉じた本体も文書に残り、inert で、閉じる動きのあと隠れる (2.0.0-alpha.53、設計書 §85)
const body = (): HTMLElement | null => document.querySelector('.ric-popover:not([inert])');

// popover を state の 1 段目に置き、アプリが書く開くボタン (.opener) を描く。
// layout は、開くボタンの周りに置くもの (ボタンを画面の下へ押し下げる、など)。省略するとボタンだけ
const mountPopover = (pop: ReturnType<typeof createPopover>, label: string, layout: (opener: RicNode) => RicNode = (o) => o) => {
  const app = setupApp();
  const handle = createApp('#app', { pop }, (s) =>
    layout(uiButton({ class: 'opener', 'aria-expanded': String(s.pop.open), onclick: (ev: MouseEvent) => s.pop.openAt(ev.currentTarget) }, label)),
  );
  const opener = app.querySelector('.opener') as HTMLElement;
  return { app, handle, pop: handle.pop, opener };
};

describe('実ブラウザ: createPopover', () => {
  it('viewport 上部のボタンから開くと below 方向に開く (通常ケース)', async () => {
    const { app, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), '選択肢');
    await flush();

    await userEvent.click(opener);
    await settled(body);
    expect(app.querySelector('.ric-popover')!.className).toContain('ric-popover--below');
  });

  it('viewport 下端付近のボタンから開くと above 方向に開く (flip)', async () => {
    const { app, opener } = mountPopover(
      createPopover(Array.from({ length: 12 }, (_, i) => ({ tag: 'div', children: [`項目 ${i}`] }))),
      '選択肢',
      (o) => [{ tag: 'div', style: { height: '92vh' } }, o], // ボタンを画面下端付近まで押し下げる
    );
    await flush();

    await userEvent.click(opener);
    await settled(body);

    const b = app.querySelector('.ric-popover')!;
    expect(b.className).toContain('ric-popover--above');
    // above 方向では top ではなく bottom で位置決めしている (viewport をはみ出さない)
    expect((b as HTMLElement).style.top).toBe('');
    expect((b as HTMLElement).style.bottom).not.toBe('');
  });

  // どのボタンでも同じ規則。本体の幅は、CSS の最小の幅 (10em) と、openAt に渡した要素の幅の、広いほう (中身が短いとき)。
  // 10em は文字の大きさで変わるので、テストも文字の大きさから計算する
  const tenEm = (b: HTMLElement): number => parseFloat(getComputedStyle(b).fontSize) * 10;
  for (const label of ['⚙', '本体の最小幅よりも幅の広い、長いラベルのボタンです']) it(`本体は開いたボタンより狭くならず、10em より狭くもならない (${label})`, async () => {
    const { opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), label);
    await flush();

    const openerWidth = opener.getBoundingClientRect().width;
    await userEvent.click(opener);
    const b = await settled(body);
    expect(b.getBoundingClientRect().width).toBeCloseTo(Math.max(tenEm(b), openerWidth), 0);
    expect(openerWidth > tenEm(b), '前提: 片方は狭く、片方は広い').toBe(label !== '⚙');
  });

  // px の決まった数 (160) と比べていたときは、文字 14px の本体 (10em = 140px) が 150px のボタンより狭くなり、
  // 文字 24px の本体 (10em = 240px) が 200px のボタンに合わせて 10em より狭くなった
  for (const { font, button, expected } of [
    { font: 14, button: 150, expected: 150 },
    { font: 14, button: 130, expected: 140 },
    { font: 24, button: 200, expected: 240 },
    { font: 24, button: 260, expected: 260 },
  ]) it(`文字 ${font}px・幅 ${button}px のボタンから開くと、本体の幅は ${expected}px`, async () => {
    const { app, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), '選択肢');
    app.style.fontSize = `${font}px`;
    opener.style.width = `${button}px`;
    await userEvent.click(opener);
    const b = await settled(body);
    expect(b.getBoundingClientRect().width).toBeCloseTo(expected, 0);
    expect(b.style.minWidth, 'ボタンのほうが広いときだけ書く').toBe(button === expected ? `${button}px` : '');
  });

  it('ボタンに合わせて広げたときも、画面の右端との間 (8px) が残る', async () => {
    const { app, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), '選択肢');
    app.style.fontSize = '14px';
    Object.assign(opener.style, { position: 'fixed', top: '50px', right: '0px', width: '150px' });
    await userEvent.click(opener);
    const r = (await settled(body)).getBoundingClientRect();
    expect(r.width).toBeCloseTo(150, 0);
    expect(r.right).toBeCloseTo(window.innerWidth - 8, 0);
  });

  it('アプリの CSS が決めた最小の幅は、ボタンのほうが狭ければそのまま効く', async () => {
    const css = document.head.appendChild(document.createElement('style'));
    css.textContent = '.ric-popover { min-width: 250px; }';
    const { opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), '選択肢');
    opener.style.width = '200px';
    await userEvent.click(opener);
    const { width } = (await settled(body)).getBoundingClientRect();
    css.remove();
    expect(width).toBeCloseTo(250, 0);
  });

  // #14 (2.0.0-alpha.5): 実測 render (visibility:hidden) の間、本体は `left: rect.left` の
  // ままだった — ボタンが viewport 右端に近いと、本体 (position:fixed, 幅未指定 =
  // shrink-to-fit) の利用可能幅が `innerWidth - rect.left` に制限され、折り返し可能な
  // 長文が本来より狭く折り返されて offsetWidth が過小に測られる。過小な幅で右端揃えの
  // clamp をすると、本体は本来より狭いまま viewport 右端に余白なしで張り付いていた。
  // 修正: 実測 render の間だけ本体を `left: margin (8px)` に仮置きし、実測時の利用可能幅を
  // ほぼ viewport 全幅にする (popupPosition.ts の measuringLeft)。
  it('viewport 右端に密着したボタンから開いても、実測幅が本来幅より狭くならない (2.0.0-alpha.5、#14 バグ修正)', async () => {
    // 折り返し可能な単語区切りを含む長文 1 行。自然幅 (折り返しなしで収まる幅) は
    // 10em (本体の最小の幅) より広いが、viewport 幅よりは十分狭い —
    // 「本来幅が innerWidth − rect.left より広い」再現条件を単語区切りで作る。
    const LONG_TEXT = 'Alpha bravo charlie delta echo';

    const buildAndMeasure = async (openerStyle: { left?: string; right?: string }): Promise<{ width: number; right: number }> => {
      const { app, opener } = mountPopover(createPopover({ tag: 'div', children: [LONG_TEXT] }), '選択肢');
      await flush();
      Object.assign(opener.style, { position: 'fixed', top: '50px' }, openerStyle);
      opener.click();
      await settled(body);
      const b = app.querySelector('.ric-popover') as HTMLElement;
      // offsetWidth/rect は数値としてここで確定させる (次の buildAndMeasure が
      // setupApp() で DOM を丸ごと差し替えるため、要素参照のまま後段で読むと
      // detached 状態の offsetWidth=0 を拾ってしまう)。
      return { width: b.offsetWidth, right: b.getBoundingClientRect().right };
    };

    // 本来幅の参照値: ボタンを viewport 左端近くに置く (利用可能幅が広く、
    // 実測 render でも折り返されない = 本来の 1 行分の幅がそのまま測れる)。
    const reference = await buildAndMeasure({ left: '8px' });
    // 再現条件: ボタンを viewport 右端に密着させる (report の再現条件そのもの)。
    const actual = await buildAndMeasure({ right: '8px' });

    expect(Math.abs(actual.width - reference.width)).toBeLessThanOrEqual(2);
    expect(actual.right).toBeLessThanOrEqual(window.innerWidth - 8 + 1);
  });
});

// 2.0.0-alpha.48: popover にも openAt が付いた (それまでは自分の trigger でだけ開いた)。
// アプリのボタンを渡すと、その下に開き、幅はそのボタンより狭くならず、同じボタンでもう一度押すと閉じて
// フォーカスがそのボタンへ戻り、外側を押すと閉じる。
describe('実ブラウザ: createPopover の openAt(ボタン) (2.0.0-alpha.48)', () => {
  const WIDE_LABEL = '本体の最小の幅 (10em) よりも幅の広い、長いラベルのボタン';

  it('ボタンの下に開き、本体の幅はボタンの幅以上 (ボタンが 10em より広いとき)', async () => {
    const { opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), WIDE_LABEL);
    await flush();
    const r = opener.getBoundingClientRect();

    await userEvent.click(opener);
    const b = await settled(body);
    const br = b.getBoundingClientRect();
    expect(r.width, '前提: ボタンは 10em より広い').toBeGreaterThan(parseFloat(getComputedStyle(b).fontSize) * 10);
    expect(b.className).toContain('ric-popover--below');
    expect(br.top, 'ボタンの下端より下').toBeGreaterThanOrEqual(r.bottom);
    expect(br.top - r.bottom, 'ボタンの直下 (間隔は小さい)').toBeLessThan(10);
    expect(br.width).toBeGreaterThanOrEqual(r.width - 0.5);
  });

  it('同じボタンをもう一度押すと閉じ、フォーカスはそのボタンへ戻る。aria-expanded はアプリが s.pop.open から書く', async () => {
    const { pop, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), WIDE_LABEL);
    await flush();
    expect(opener.getAttribute('aria-expanded')).toBe('false');

    await userEvent.click(opener);
    await settled(body);
    expect(pop.open).toBe(true);
    expect(opener.getAttribute('aria-expanded')).toBe('true');

    // ボタンの上の pointerdown は外側として数えない (数えると、pointerdown で閉じ → click で開き直す、になる)
    await userEvent.click(opener);
    await until(() => body() === null, '本体が閉じる');
    expect(pop.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
  });

  it('外側を押すと閉じる', async () => {
    const { pop, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), WIDE_LABEL);
    await flush();
    const outside = document.createElement('button');
    Object.assign(outside.style, { position: 'fixed', top: '450px', left: '10px' });
    outside.textContent = '外側';
    document.body.appendChild(outside);

    await userEvent.click(opener);
    await settled(body);
    expect(pop.open).toBe(true);

    await userEvent.click(outside);
    await until(() => body() === null, '本体が閉じる');
    expect(pop.open).toBe(false);
  });

  it('s.pop.open = true は開かない (開く場所が要るので openAt で開く。開発用のビルドで警告する)', async () => {
    const { pop } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), WIDE_LABEL);
    await flush();
    const warn = captureConsole('warn');
    try {
      pop.open = true;
      await flush(100); // 開かないことを確かめるので、決まった時間だけ待つ
    } finally {
      warn.restore();
    }
    expect(body()).toBeNull();
    expect(pop.open).toBe(false);
    expect(warn.said('createPopover() opens at a place')).toBe(true);
  });
});

// light dismiss (#A、2.0.0-alpha.12、パイロット第 10 号・App-F からの報告)。詳細は
// uiMenu.test.ts の同名 describe のコメント参照 (userEvent.click が必須な理由 = pointerdown
// を発火させるため)。
describe('実ブラウザ: createPopover の light dismiss (2.0.0-alpha.12)', () => {
  it('外側のボタンをクリックすると閉じ、かつそのクリックがボタンの onclick まで届く (修正前は閉じるだけでボタンは呼ばれなかった)', async () => {
    const { pop, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), '選択肢');
    await flush();

    const outsideBtn = document.createElement('button');
    Object.assign(outsideBtn.style, { position: 'fixed', top: '450px', left: '10px' });
    outsideBtn.textContent = '外側';
    let clicked = 0;
    outsideBtn.addEventListener('click', () => {
      clicked++;
    });
    document.body.appendChild(outsideBtn);

    await userEvent.click(opener);
    await settled(body);
    expect(pop.open).toBe(true);

    await userEvent.click(outsideBtn);
    await closedAfterMotion('.ric-popover');

    expect(pop.open).toBe(false);
    expect(clicked).toBe(1); // 修正前: 0 (overlay がクリックを吸っていた)
  });

  it('本体内のチェックボックスを切り替えても閉じない (外側判定に巻き込まれない)', async () => {
    const { app, pop, opener } = mountPopover(createPopover({ tag: 'input', type: 'checkbox', id: 'chk' }), '選択肢');
    await flush();

    await userEvent.click(opener);
    await settled(body);
    expect(pop.open).toBe(true);

    const checkbox = app.querySelector('#chk') as HTMLInputElement;
    await userEvent.click(checkbox);
    await flush(100); // 閉じないことを確かめるので、決まった時間だけ待つ

    expect(checkbox.checked).toBe(true);
    expect(pop.open).toBe(true); // 閉じていない (開いたまま)
  });

  it('開いたボタンを再クリックすると閉じてフォーカスが復帰する (外側の pointerdown の判定は openAt の要素の上を除くため、二重に close が走らない)', async () => {
    const { pop, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), '選択肢');
    await flush();

    await userEvent.click(opener);
    await settled(body);
    expect(pop.open).toBe(true);

    await userEvent.click(opener); // 再クリック (同じ要素の openAt = 閉じる)
    await closedAfterMotion('.ric-popover');

    expect(pop.open).toBe(false);
    // 外側の pointerdown の経路 (close のみ、フォーカス復帰なし) が開いたボタンのクリックにも
    // 反応してしまっていると、openAt 側の closeAndRestoreFocus() が isClosing ガードで
    // 早期 return し、フォーカスが復帰しなくなる — この assert がその回帰を検知する。
    expect(document.activeElement).toBe(opener);
  });
});

// 2.0.0-alpha.36: サンプル 13 を書く過程で見つかった 2 件。
describe('実ブラウザ: createPopover の close() とフォーカス (2.0.0-alpha.36)', () => {
  // 本体の中のボタンから s.pop.open = false で閉じると、そのボタンは本体ごと DOM から消える。フォーカスを
  // 戻さないと <body> に落ち、キーボードの利用者は位置を見失う (以前は Escape と開くボタンの
  // toggle だけがフォーカスを戻していた)。
  it('本体の中から open = false で閉じると、フォーカスが開いたボタンへ戻る', async () => {
    let close = (): void => {};
    const { handle, pop, opener } = mountPopover(createPopover({ tag: 'button', id: 'pick', onclick: () => close(), children: ['名前順'] }), '並び順');
    close = () => {
      pop.open = false;
    };
    await flush();

    // キーボードの利用者の操作で確かめる: 開くボタンにフォーカスを置いて Enter で開き、本体の中のボタンへ
    // フォーカスを移して Enter で押す。クリックでボタンにフォーカスが移るかはブラウザで違い (Safari は移さない)、
    // 移らなければフォーカスは初めから本体の外 (<body>) にある — その場合は下の「クリックでフォーカスが移らない…」
    opener.focus();
    await userEvent.keyboard('{Enter}');
    await settled(body);
    (document.getElementById('pick') as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    await until(() => body() === null, '本体が閉じる');
    expect(document.activeElement, 'フォーカスは開いたボタンに戻る (body に落ちない)').toBe(opener);
    handle.unmount();
  });

  // 上と対になる。Safari では、ボタンをクリックしてもフォーカスは移らない。開くボタンも本体の中のボタンも
  // クリックで押すと、フォーカスは初めから本体の外 (<body>) にあり、閉じても動かさない (本体の外にあるフォーカスは
  // 奪わない。WebKit のネイティブの popover も、このとき <body> のまま。WebKit 26 で確かめた)。
  // どのブラウザでも同じ状況を作るため、フォーカスを移さない click() で押す
  it('クリックでフォーカスが移らない (Safari) とき、本体の中から閉じても、フォーカスは <body> のまま', async () => {
    let close = (): void => {};
    const { handle, pop, opener } = mountPopover(createPopover({ tag: 'button', id: 'pick', onclick: () => close(), children: ['名前順'] }), '並び順');
    close = () => {
      pop.open = false;
    };
    await flush();
    (document.activeElement as HTMLElement | null)?.blur();

    opener.click();
    await settled(body);
    expect(document.activeElement, '前提: 開いてもフォーカスは <body>').toBe(document.body);
    (document.getElementById('pick') as HTMLElement).click();
    await until(() => body() === null, '本体が閉じる');
    expect(pop.open).toBe(false);
    expect(document.activeElement, 'フォーカスは <body> のまま').toBe(document.body);
    handle.unmount();
  });

  it('フォーカスが本体の外にあるときの open = false は、フォーカスを動かさない', async () => {
    const { handle, pop, opener } = mountPopover(createPopover({ tag: 'div', children: ['項目'] }), '並び順', (o) => ({
      tag: 'div',
      children: [o, { tag: 'input', id: 'elsewhere' }],
    }));
    await flush();

    await userEvent.click(opener);
    await settled(body);
    const elsewhere = document.getElementById('elsewhere') as HTMLInputElement;
    elsewhere.focus(); // プログラムからのフォーカス移動 (pointerdown を伴わないので、外側クリック扱いにはならない)
    expect(body(), '前提: まだ開いている').not.toBeNull();
    pop.open = false;
    await until(() => body() === null, '本体が閉じる');
    expect(document.activeElement, 'フォーカスは奪わない').toBe(elsewhere);
    handle.unmount();
  });
});
