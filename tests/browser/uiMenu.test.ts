// 実ブラウザ回帰テスト: createMenu の矢印キー移動と openAt 位置 (設計書 F、付録 E)。
// 2.0.0-alpha.48 で開くボタン (trigger) を廃止した (設計書 §77)。開くボタンはアプリが書き、
// その onclick から s.menu.openAt(ev.currentTarget) で開く。ここでもその書き方で確かめる。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { uiButton } from '../../src/ui/button.js';
import { createMenu } from '../../src/ui/menu.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { flush, setupApp, until } from '../_helpers/dom.js';

// CSS を読み込んでおく (`.ric-popup__body { position: fixed }` が無いと、
// 位置計算で入れる top/left の inline style が効かない — position:static のままだと
// top/left は無視される、という CSS の基礎仕様どおりの挙動)。
injectStyles(document);

// メニューが閉じきる (閉じるアニメーションが終わり、要素が DOM から消える) まで待つ。
// 閉じるアニメーションは 200ms で、遅くとも 700ms のタイマーで片付く (ANIMATION_FALLBACK_MS)。
// 300ms の固定待ちでは、遅い環境でアニメーションの途中を確かめて落ちた (2026-12-10 の CI、
// 要素に `ric-popup__body--out` が付いたまま残っていた)。ダイアログの dialogClosed() と同じ考え方。
const menuGone = (app: HTMLElement): Promise<void> =>
  until(() => app.querySelector('[role="menu"]') === null, 'メニューが DOM から消える');

// メニューを state の 1 段目に置き、アプリが書く開くボタン (.opener) を描く。
// 開くボタンの aria-haspopup・aria-expanded はアプリが書く (部品はボタンを持たない)。
const mountMenu = (...args: Parameters<typeof createMenu>) => {
  const app = setupApp();
  const handle = createApp('#app', { menu: createMenu(...args) }, (s) =>
    uiButton(
      {
        class: 'opener',
        'aria-haspopup': 'menu',
        'aria-expanded': String(s.menu.open),
        onclick: (ev: MouseEvent) => s.menu.openAt(ev.currentTarget),
      },
      '⋯',
    ),
  );
  const opener = app.querySelector('.opener') as HTMLElement;
  return { app, handle, menu: handle.menu, opener };
};

describe('実ブラウザ: createMenu', () => {
  it('矢印キー (↓↑) でメニュー項目間をループ移動する', async () => {
    const { app, opener } = mountMenu(
      { tag: 'button', class: 'ric-button', children: ['A'] },
      { tag: 'button', class: 'ric-button', children: ['B'] },
      { tag: 'button', class: 'ric-button', children: ['C'] },
    );
    await flush();

    await userEvent.click(opener);
    await flush(100); // rAF 実測フェーズを待つ

    const items = app.querySelectorAll('[role="menuitem"]') as NodeListOf<HTMLElement>;
    items[0]!.focus();
    expect(document.activeElement).toBe(items[0]);

    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(items[1]);
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(items[2]);
    await userEvent.keyboard('{ArrowDown}'); // 末尾から先頭へループ
    expect(document.activeElement).toBe(items[0]);
    await userEvent.keyboard('{ArrowUp}'); // 先頭から末尾へループ
    expect(document.activeElement).toBe(items[2]);
  });

  // 2.0.0-alpha.36: native の disabled な <button> はフォーカスを受けない。以前は ↓ がその項目に
  // focus() して何も起きず、「いまの位置」が進まないので、無効な項目の手前で止まっていた
  // (その先の項目へ ↓ では行けない)。矢印・Home・End は、フォーカスできる項目だけを巡る。
  // aria-disabled="true" の項目はフォーカスを受けるので、従来どおり止まる (読み上げで存在が伝わる)。
  it('矢印キーは native の disabled な項目を飛ばし、aria-disabled の項目には止まる', async () => {
    const { app, handle, opener } = mountMenu(
      { tag: 'button', class: 'ric-button', disabled: true, children: ['先頭 (無効)'] },
      { tag: 'button', class: 'ric-button', children: ['A'] },
      { tag: 'button', class: 'ric-button', disabled: true, children: ['無効'] },
      { tag: 'button', class: 'ric-button', 'aria-disabled': 'true', children: ['ソフト無効'] },
      { tag: 'button', class: 'ric-button', children: ['B'] },
      { tag: 'button', class: 'ric-button', disabled: true, children: ['末尾 (無効)'] },
    );
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const items = app.querySelectorAll('[role="menuitem"]') as NodeListOf<HTMLElement>;
    const texts = (): string => document.activeElement?.textContent ?? '';
    items[1]!.focus();
    expect(texts()).toBe('A');

    await userEvent.keyboard('{ArrowDown}');
    expect(texts(), 'A の次は、無効を飛ばしてソフト無効').toBe('ソフト無効');
    await userEvent.keyboard('{ArrowDown}');
    expect(texts()).toBe('B');
    await userEvent.keyboard('{ArrowDown}');
    expect(texts(), '末尾の無効を飛ばして A へ戻る').toBe('A');
    await userEvent.keyboard('{ArrowUp}');
    expect(texts(), '先頭の無効を飛ばして B へ').toBe('B');
    await userEvent.keyboard('{Home}');
    expect(texts(), 'Home は最初のフォーカスできる項目').toBe('A');
    await userEvent.keyboard('{End}');
    expect(texts(), 'End は最後のフォーカスできる項目').toBe('B');
    await userEvent.keyboard('{Escape}');
    handle.unmount();
  });

  it('Home/End で先頭/末尾の項目へ移動する', async () => {
    const { app, opener } = mountMenu(
      { tag: 'button', class: 'ric-button', children: ['A'] },
      { tag: 'button', class: 'ric-button', children: ['B'] },
      { tag: 'button', class: 'ric-button', children: ['C'] },
    );
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const items = app.querySelectorAll('[role="menuitem"]') as NodeListOf<HTMLElement>;
    items[1]!.focus();
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toBe(items[2]);
    await userEvent.keyboard('{Home}');
    expect(document.activeElement).toBe(items[0]);
  });

  it('Esc で開いたボタンへフォーカスが復帰する', async () => {
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);
    expect(app.querySelector('[role="menu"]')).not.toBeNull();

    await userEvent.keyboard('{Escape}');
    expect(document.activeElement).toBe(opener);
  });

  // 開くボタンの aria-expanded はアプリが s.menu.open から書く (2.0.0-alpha.48 までは部品が自分のボタンに書いていた)。
  // s.menu.open は開閉そのものなので、開く・閉じるに合わせて描き直される
  it('アプリが s.menu.open から書いた aria-expanded は、開く・閉じるに合わせて変わる', async () => {
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();
    expect(opener.getAttribute('aria-haspopup')).toBe('menu');
    expect(opener.getAttribute('aria-expanded')).toBe('false');

    await userEvent.click(opener);
    await flush(100);
    expect(opener.getAttribute('aria-expanded')).toBe('true');

    await userEvent.keyboard('{Escape}');
    await menuGone(app);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
  });

  it('viewport 右端近くのボタンから開いても、本体は画面外にはみ出ない (2.0.0-alpha.2、実機バグ修正)', async () => {
    const { app, opener } = mountMenu(
      { tag: 'button', class: 'ric-button', children: ['項目 A'] },
      { tag: 'button', class: 'ric-button', children: ['項目 B'] },
      { tag: 'button', class: 'ric-button', children: ['非常に長いメニュー項目のラベル文字列'] },
    );
    await flush();

    // 開くボタンを viewport 右端 40px の位置に固定 (report の再現条件)。
    opener.style.position = 'fixed';
    opener.style.top = '50px';
    opener.style.left = `${window.innerWidth - 40}px`;

    await userEvent.click(opener);
    await flush(100); // rAF 実測フェーズを待つ

    const body = app.querySelector('[role="menu"]') as HTMLElement;
    expect(body).not.toBeNull();
    const rect = body.getBoundingClientRect();
    expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
    expect(rect.left).toBeGreaterThanOrEqual(0);
  });

  // #14 (2.0.0-alpha.5): 上のテストは「画面外にはみ出さない」ことしか見ていなかったため、
  // 「本体が本来より狭く測られたまま右端に張り付く」(はみ出しはしないが右マージンが消える)
  // バグは検知できていなかった。ここでは offsetWidth 自体が本来幅と一致するかを見る
  // (popover 側と同じ再現方法・同じ許容差)。
  const LONG_TEXT = 'Alpha bravo charlie delta echo';

  it('openAt(要素) 経路: viewport 右端に密着したボタンから開いても、実測幅が本来幅より狭くならない (2.0.0-alpha.5、#14 バグ修正)', async () => {
    const buildAndMeasure = async (openerStyle: { left?: string; right?: string }): Promise<{ width: number; right: number }> => {
      // 項目は `.ric-button` ではなく plain な div にする — `.ric-button` は
      // `white-space: nowrap` を持つため、折り返し可能な長文での再現条件 (available
      // width が狭いと折り返されて過小に測られる) が成り立たない。`.ric-popup__item`
      // 自体には white-space 指定が無いので既定 (normal、折り返し可) のまま使える。
      const { app, opener } = mountMenu({ tag: 'div', children: [LONG_TEXT] });
      await flush();
      Object.assign(opener.style, { position: 'fixed', top: '50px' }, openerStyle);
      opener.click();
      await flush(100); // rAF 実測フェーズ + 再描画を待つ
      const body = app.querySelector('[role="menu"]') as HTMLElement;
      return { width: body.offsetWidth, right: body.getBoundingClientRect().right };
    };

    const reference = await buildAndMeasure({ left: '8px' });
    const actual = await buildAndMeasure({ right: '8px' });

    expect(Math.abs(actual.width - reference.width)).toBeLessThanOrEqual(2);
    expect(actual.right).toBeLessThanOrEqual(window.innerWidth - 8 + 1);
  });

  it('openAt({x,y}) 経路: viewport 右端近くの座標に開いても、実測幅が本来幅より狭くならない (2.0.0-alpha.5、#14 バグ修正)', async () => {
    const buildAndMeasure = async (x: number): Promise<{ width: number; right: number }> => {
      // 項目を plain な div にする理由は上のテストと同じ (折り返せる長文で再現条件を作る)
      const { app, menu } = mountMenu({ tag: 'div', children: [LONG_TEXT] });
      await flush();
      menu.openAt({ x, y: 50 });
      await flush(100); // rAF 実測フェーズ + 再描画を待つ
      const body = app.querySelector('[role="menu"]') as HTMLElement;
      return { width: body.offsetWidth, right: body.getBoundingClientRect().right };
    };

    // 本来幅の参照値: viewport 左端近くの座標に開く (利用可能幅が広い)。
    const reference = await buildAndMeasure(8);
    // 再現条件: viewport 右端近くの座標に開く (openAt には rect がなく、修正前は
    // `left: x` のまま実測していた)。
    const actual = await buildAndMeasure(window.innerWidth - 8);

    expect(Math.abs(actual.width - reference.width)).toBeLessThanOrEqual(2);
    expect(actual.right).toBeLessThanOrEqual(window.innerWidth - 8 + 1);
  });

  it('アイコン+テキストの menu 項目は中心 y が一致する (2.0.0-alpha.2、.ric-popup__item の align-items 修正)', async () => {
    const { app, opener } = mountMenu({
      tag: 'button',
      class: 'ric-button',
      children: [{ tag: 'span', id: 'icon-el', style: { display: 'inline-block', width: '20px', height: '20px', background: 'red' } }, { tag: 'span', id: 'text-el', children: ['項目'] }],
    });
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const icon = app.querySelector('#icon-el')!.getBoundingClientRect();
    const text = app.querySelector('#text-el')!.getBoundingClientRect();
    const iconCenterY = icon.top + icon.height / 2;
    const textCenterY = text.top + text.height / 2;
    expect(Math.abs(iconCenterY - textCenterY)).toBeLessThan(2); // 誤差 2px 未満で一致
  });

  it('openAt({x,y}) で座標付近に開く', async () => {
    const { app, menu } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    menu.openAt({ x: 100, y: 100 });
    await flush();
    await flush(100); // rAF 実測フェーズ

    const body = app.querySelector('[role="menu"]') as HTMLElement;
    expect(body).not.toBeNull();
    const rect = body.getBoundingClientRect();
    // below 方向で開くケース (十分な下スペースがある座標): top はクリック位置の少し下
    expect(rect.top).toBeGreaterThanOrEqual(100);
    expect(rect.top).toBeLessThan(150);
    expect(rect.left).toBeGreaterThanOrEqual(8); // 画面外にはみ出ないよう clamp されている
  });
});

describe('実ブラウザ: createMenu のメニューが項目選択で閉じる (2.0.0-alpha.3、#10)', () => {
  it('button 項目の click で閉じ、開いたボタンへフォーカスが復帰する (既定 closeOnSelect: true)', async () => {
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['削除'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);
    expect(app.querySelector('[role="menu"]')).not.toBeNull();

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    await userEvent.click(item);
    await menuGone(app); // 閉じるアニメーションが終わって、DOM から消えるまで待つ

    expect(app.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('button 項目への Enter (native click) でも閉じる', async () => {
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    item.focus();
    await userEvent.keyboard('{Enter}'); // <button> はネイティブに Enter → click を発火する
    await menuGone(app); // 閉じるアニメーションが終わって、DOM から消えるまで待つ

    expect(app.querySelector('[role="menu"]')).toBeNull();
  });

  it('button 項目への Space (native click) でも閉じる', async () => {
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    item.focus();
    await userEvent.keyboard(' ');
    await menuGone(app); // 閉じるアニメーションが終わって、DOM から消えるまで待つ

    expect(app.querySelector('[role="menu"]')).toBeNull();
  });

  it('closeOnSelect: false では項目を選択しても閉じない (チェック型メニュー用)', async () => {
    const { app, opener } = mountMenu({ closeOnSelect: false }, { tag: 'button', class: 'ric-button', children: ['チェック'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    await userEvent.click(item);
    await flush(100);

    expect(app.querySelector('[role="menu"]')).not.toBeNull(); // 閉じていない
  });

  it('disabled な項目をクリックしても閉じない', async () => {
    let clicked = false;
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', disabled: true, onclick: () => { clicked = true; }, children: ['無効'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    expect(item.hasAttribute('disabled')).toBe(true);
    item.click(); // ネイティブ disabled な <button> は実ブラウザでは click 自体を発火しない
    await flush(100);

    expect(clicked).toBe(false); // 発火していないことの確認 (ブラウザの標準挙動)
    expect(app.querySelector('[role="menu"]')).not.toBeNull(); // 閉じていない
  });

  it('aria-disabled="true" な項目 (soft disabled) はクリックが発火しても閉じない', async () => {
    let clicked = false;
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', 'aria-disabled': 'true', onclick: () => { clicked = true; }, children: ['ソフト無効'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    // userEvent.click (Playwright 経由) は aria-disabled="true" を「操作不能」とみなして
    // actionability チェックでタイムアウトする (native disabled と違い、ブラウザの
    // click() メソッド自体は aria-disabled を尊重しないため実際には発火できる操作) —
    // ここで見たいのは「aria-disabled でも onclick は発火するが menu は閉じない」という
    // 部品の契約そのものなので、native の click() で直接発火させる。
    item.click();
    await flush(100);

    expect(clicked).toBe(true); // aria-disabled は見た目だけなので onclick 自体は発火する
    expect(app.querySelector('[role="menu"]')).not.toBeNull(); // それでも閉じない
  });

  it('項目の onclick が stopPropagation() していても閉じる', async () => {
    const { app, opener } = mountMenu({ tag: 'button', class: 'ric-button', onclick: (ev: MouseEvent) => ev.stopPropagation(), children: ['A'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    await userEvent.click(item);
    await menuGone(app); // 閉じるアニメーションが終わって、DOM から消えるまで待つ

    // menu 側は「document 全体の click 監視」ではなく項目の onclick 呼び出しそのものを
    // 包んでいるため (wrapMenuItem)、consumer の stopPropagation() の影響を受けない。
    expect(app.querySelector('[role="menu"]')).toBeNull();
  });

  it('openAt({x,y}) 経路で開いたメニューでも、項目選択で閉じる', async () => {
    // 右クリックのコンテキストメニューのように、ボタンを経由せず座標で開く使い方を模す。
    // 項目は作るときに渡したもので、renderPortal が描くたびに今の値にする (render では呼ばない)
    const { app, menu } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();

    menu.openAt({ x: 100, y: 100 });
    await flush();
    await flush(100); // rAF 実測フェーズ
    expect(app.querySelector('[role="menu"]')).not.toBeNull();

    const item = app.querySelector('[role="menuitem"]') as HTMLElement;
    await userEvent.click(item);
    await menuGone(app); // 閉じるアニメーションが終わって、DOM から消えるまで待つ

    expect(app.querySelector('[role="menu"]')).toBeNull();
  });
});

// light dismiss (#A、2.0.0-alpha.12、パイロット第 10 号・App-F からの報告)。
// alpha.11 以前は `.ric-popup__overlay` (viewport 全面、pointer-events:auto + onclick) が
// 外側クリックを吸っていたため、「開いたまま別のボタンを押す」操作は「閉じるだけ」に
// なり、実ユーザー・Playwright の actionability 待ち双方で「1 回目のクリックは効かない」
// 問題になっていた。ここでは userEvent.click (実マウスイベント列 = pointerdown を含む) を
// 使う — `element.click()` (プログラム的呼び出し) は 'click' イベントのみで pointerdown を
// 発火しないため、light dismiss の再現には userEvent 経由が必須。
describe('実ブラウザ: createMenu の light dismiss (2.0.0-alpha.12)', () => {
  const addOutsideButton = (): { el: HTMLButtonElement; clicks: () => number } => {
    const el = document.createElement('button');
    Object.assign(el.style, { position: 'fixed', top: '450px', left: '10px' });
    el.textContent = '外側';
    let clicked = 0;
    el.addEventListener('click', () => {
      clicked++;
    });
    document.body.appendChild(el);
    return { el, clicks: () => clicked };
  };

  it('外側のボタンをクリックすると閉じ、かつそのクリックがボタンの onclick まで届く (修正前は閉じるだけでボタンは呼ばれなかった)', async () => {
    const { menu, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();
    const outside = addOutsideButton();

    await userEvent.click(opener);
    await flush(100);
    expect(menu.open).toBe(true);

    await userEvent.click(outside.el);
    await flush(350); // exit アニメーション終了を待つ

    expect(menu.open).toBe(false);
    expect(outside.clicks()).toBe(1); // 修正前: 0 (overlay がクリックを吸っていた)
  });

  it('本体内 (menuitem ではない領域) をクリックしても閉じない (外側判定に巻き込まれない)', async () => {
    const { app, menu, opener } = mountMenu({ closeOnSelect: false }, { tag: 'div', style: { padding: '20px' }, children: ['本文'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);
    expect(menu.open).toBe(true);

    const body = app.querySelector('[role="menu"]') as HTMLElement;
    await userEvent.click(body);
    await flush(100);

    expect(menu.open).toBe(true); // 閉じていない
  });

  it('開いたボタンを再クリックすると閉じてフォーカスが復帰する (外側の pointerdown の判定は openAt の要素の上を除くため、二重に close が走らない)', async () => {
    const { menu, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();

    await userEvent.click(opener);
    await flush(100);
    expect(menu.open).toBe(true);

    await userEvent.click(opener); // 再クリック (同じ要素の openAt = 閉じる)
    await flush(350); // exit アニメーション終了を待つ

    expect(menu.open).toBe(false);
    // 外側の pointerdown の経路 (close のみ、フォーカス復帰なし) が開いたボタンのクリックにも
    // 反応してしまっていると、openAt 側の closeAndRestoreFocus() が isClosing ガードで
    // 早期 return し (同じ要素でも開き直しになり)、フォーカスが復帰しなくなる — この assert がその回帰を検知する。
    expect(document.activeElement).toBe(opener);
  });

  it('openAt({x,y}) で開いたメニューも外側クリックで閉じる (ボタンを押さずに開いた場合)', async () => {
    const { menu } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();

    menu.openAt({ x: 100, y: 100 });
    await flush();
    await flush(100); // rAF 実測フェーズ
    expect(menu.open).toBe(true);

    const outside = addOutsideButton();
    await userEvent.click(outside.el);
    await flush(350);

    expect(menu.open).toBe(false);
    expect(outside.clicks()).toBe(1);
  });
});

// open は開閉そのもの。読むと今の状態、false で閉じる。true には開く場所が無いので、何もせず開発用のビルドで知らせる
// (2.0.0-alpha.48。それまでは open = true で trigger の下に開いていた)
describe('実ブラウザ: createMenu の open (2.0.0-alpha.48)', () => {
  it('s.menu.open = false で閉じる。s.menu.open = true は何もせず警告する', async () => {
    const { app, menu, opener } = mountMenu({ tag: 'button', class: 'ric-button', children: ['A'] });
    await flush();

    const warns: string[] = [];
    const original = console.warn;
    console.warn = (...a: unknown[]) => {
      warns.push(a.map(String).join(' '));
    };
    try {
      menu.open = true;
      await flush(100);
    } finally {
      console.warn = original;
    }
    expect(app.querySelector('[role="menu"]'), 'open = true では開かない').toBeNull();
    expect(menu.open).toBe(false);
    expect(warns.some((w) => w.includes('createMenu() opens at a place'))).toBe(true);

    await userEvent.click(opener);
    await flush(100);
    expect(menu.open).toBe(true);
    menu.open = false;
    await menuGone(app);
    expect(menu.open).toBe(false);
  });
});
