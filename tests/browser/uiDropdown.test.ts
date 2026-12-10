// 実ブラウザ回帰テスト: createDropdown の flip (viewport 下端付近で above になる、設計書 F)。
// jsdom は getBoundingClientRect/window.innerHeight による実測フローを持たないため、
// below/above の実測フリップはここでのみ検証できる。

import { describe, expect, it } from 'vitest';
import { userEvent } from '@vitest/browser/context';
import { createApp } from '../../src/app.js';
import { createDropdown } from '../../src/ui/dropdown.js';
import { injectStyles } from '../../src/ui/injectStyles.js';
import { applyTheme } from '../../src/ui/theme.js';
import { flush, place, settled, setupApp, until } from '../_helpers/dom.js';

injectStyles(document);

describe('実ブラウザ: createDropdown', () => {
  it('viewport 上部のトリガーは below 方向に開く (通常ケース)', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: '選択肢' }, { tag: 'div', children: ['項目'] }));
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await flush(100); // rAF 実測フェーズ
    expect(app.querySelector('.ric-dropdown__body')!.className).toContain('ric-popup__body--below');
  });

  it('viewport 下端付近のトリガーは above 方向に開く (flip)', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () =>
      dd
        ? [
            { tag: 'div', style: { height: '92vh' } }, // トリガーを画面下端付近まで押し下げる
            dd(),
          ]
        : null,
    );
    dd = place(handle, createDropdown({ trigger: '選択肢' }, Array.from({ length: 12 }, (_, i) => ({ tag: 'div', children: [`項目 ${i}`] }))));
    await flush();

    const trigger = app.querySelector('button')!;
    await userEvent.click(trigger);
    await flush(100); // rAF 実測フェーズ

    const body = app.querySelector('.ric-dropdown__body')!;
    expect(body.className).toContain('ric-popup__body--above');
    // above 方向では top ではなく bottom で位置決めしている (viewport をはみ出さない)
    expect((body as HTMLElement).style.top).toBe('');
    expect((body as HTMLElement).style.bottom).not.toBe('');
  });

  // 2.0.0-alpha.43: どのボタンでも同じ規則。CSS の最小幅 160px とボタンの幅の、広いほう
  for (const label of ['⚙', '本体の最小幅よりも幅の広い、長いラベルのボタンです']) it(`本体はトリガーより狭くならず、160px より狭くもならない (${label})`, async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: label }, { tag: 'div', children: ['項目'] }));
    await flush();

    const trigger = app.querySelector('button')!;
    const triggerWidth = trigger.getBoundingClientRect().width;
    await userEvent.click(trigger);
    await flush(100);

    const body = app.querySelector('.ric-dropdown__body') as HTMLElement;
    expect(parseFloat(getComputedStyle(body).minWidth)).toBeCloseTo(Math.max(160, triggerWidth), 0);
    expect(triggerWidth > 160, '前提: 片方は狭く、片方は広い').toBe(label !== '⚙');
  });

  // #14 (2.0.0-alpha.5): 実測 render (visibility:hidden) の間、本体は `left: rect.left` の
  // ままだった — トリガーが viewport 右端に近いと、本体 (position:fixed, 幅未指定 =
  // shrink-to-fit) の利用可能幅が `innerWidth - rect.left` に制限され、折り返し可能な
  // 長文が本来より狭く折り返されて offsetWidth が過小に測られる。過小な幅で右端揃えの
  // clamp をすると、本体は本来より狭いまま viewport 右端に余白なしで張り付いていた。
  // 修正: 実測 render の間だけ本体を `left: margin (8px)` に仮置きし、実測時の利用可能幅を
  // ほぼ viewport 全幅にする (popupPosition.ts の measuringLeft)。
  it('viewport 右端に密着したトリガーから開いても、実測幅が本来幅より狭くならない (2.0.0-alpha.5、#14 バグ修正)', async () => {
    // 折り返し可能な単語区切りを含む長文 1 行。自然幅 (折り返しなしで収まる幅) は
    // 160px (.ric-popup__body の min-width) より十分広いが、viewport 幅よりは十分狭い —
    // 「本来幅が innerWidth − rect.left より広い」再現条件を単語区切りで作る。
    const LONG_TEXT = 'Alpha bravo charlie delta echo';

    const buildAndMeasure = async (triggerStyle: { left?: string; right?: string }): Promise<{ width: number; right: number }> => {
      const app = setupApp();
      let dd: ReturnType<typeof createDropdown>;
      const handle = createApp('#app', {}, () => (dd ? dd() : null));
      dd = place(handle, createDropdown({ trigger: '選択肢' }, { tag: 'div', children: [LONG_TEXT] }));
      await flush();
      const trigger = app.querySelector('button')!;
      Object.assign(trigger.style, { position: 'fixed', top: '50px' }, triggerStyle);
      trigger.click();
      await flush(100); // rAF 実測フェーズ + 再描画を待つ
      const body = app.querySelector('.ric-dropdown__body') as HTMLElement;
      // offsetWidth/rect は数値としてここで確定させる (次の buildAndMeasure が
      // setupApp() で DOM を丸ごと差し替えるため、要素参照のまま後段で読むと
      // detached 状態の offsetWidth=0 を拾ってしまう)。
      return { width: body.offsetWidth, right: body.getBoundingClientRect().right };
    };

    // 本来幅の参照値: トリガーを viewport 左端近くに置く (利用可能幅が広く、
    // 実測 render でも折り返されない = 本来の 1 行分の幅がそのまま測れる)。
    const reference = await buildAndMeasure({ left: '8px' });
    // 再現条件: トリガーを viewport 右端に密着させる (report の再現条件そのもの)。
    const actual = await buildAndMeasure({ right: '8px' });

    expect(Math.abs(actual.width - reference.width)).toBeLessThanOrEqual(2);
    expect(actual.right).toBeLessThanOrEqual(window.innerWidth - 8 + 1);
  });
});

// light dismiss (#A、2.0.0-alpha.12、パイロット第 10 号・App-F からの報告)。詳細は
// uiPopup.test.ts の同名 describe のコメント参照 (userEvent.click が必須な理由 = pointerdown
// を発火させるため)。
describe('実ブラウザ: createDropdown の light dismiss (2.0.0-alpha.12)', () => {
  it('外側のボタンをクリックすると閉じ、かつそのクリックがボタンの onclick まで届く (修正前は閉じるだけでボタンは呼ばれなかった)', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: '選択肢' }, { tag: 'div', children: ['項目'] }));
    await flush();

    const outsideBtn = document.createElement('button');
    Object.assign(outsideBtn.style, { position: 'fixed', top: '450px', left: '10px' });
    outsideBtn.textContent = '外側';
    let clicked = 0;
    outsideBtn.addEventListener('click', () => {
      clicked++;
    });
    document.body.appendChild(outsideBtn);

    await userEvent.click(app.querySelector('button')!);
    await flush(100);
    expect(dd!.props.open).toBe(true);

    await userEvent.click(outsideBtn);
    await flush(350); // exit アニメーション終了を待つ

    expect(dd!.props.open).toBe(false);
    expect(clicked).toBe(1); // 修正前: 0 (overlay がクリックを吸っていた)
  });

  it('本体内のチェックボックスを切り替えても閉じない (外側判定に巻き込まれない)', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: '選択肢' }, { tag: 'input', type: 'checkbox', id: 'chk' }));
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await flush(100);
    expect(dd!.props.open).toBe(true);

    const checkbox = app.querySelector('#chk') as HTMLInputElement;
    await userEvent.click(checkbox);
    await flush(100);

    expect(checkbox.checked).toBe(true);
    expect(dd!.props.open).toBe(true); // 閉じていない (開いたまま)
  });

  it('トリガーを再クリックすると閉じてフォーカスが復帰する (outside pointerdown 判定はトリガー上のクリックを除外するため、二重に close が走らない)', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => (dd ? dd() : null));
    dd = place(handle, createDropdown({ trigger: '選択肢' }, { tag: 'div', children: ['項目'] }));
    await flush();

    const trigger = app.querySelector('button')!;
    await userEvent.click(trigger);
    await flush(100);
    expect(dd!.props.open).toBe(true);

    await userEvent.click(trigger); // 再クリック (トグルで close)
    await flush(350); // exit アニメーション終了を待つ

    expect(dd!.props.open).toBe(false);
    // outside-pointerdown 経路 (doClose のみ、フォーカス復帰なし) がトリガークリックにも
    // 反応してしまっていると、toggle 側の closeAndRestoreFocus() が isClosing ガードで
    // 早期 return し、フォーカスが復帰しなくなる — この assert がその回帰を検知する。
    expect(document.activeElement).toBe(trigger);
  });
});

// 2.0.0-alpha.36: サンプル 13 を書く過程で見つかった 2 件。
describe('実ブラウザ: createDropdown の close() とフォーカス (2.0.0-alpha.36)', () => {
  const body = (): HTMLElement | null => document.querySelector('[data-ricdom-role="dropdown"]');

  // 本体の中のボタンから (dd({ open: false })) を呼ぶと、そのボタンは本体ごと DOM から消える。フォーカスを
  // 戻さないと <body> に落ち、キーボードの利用者は位置を見失う (以前は Escape とトリガーの
  // toggle だけがフォーカスを戻していた)。
  it('本体の中から close() を呼ぶと、フォーカスがトリガーへ戻る', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () =>
      dd ? dd() : null,
    );
    dd = place(handle, createDropdown({ trigger: '並び順' }, { tag: 'button', id: 'pick', onclick: () => (dd({ open: false })), children: ['名前順'] }));
    await flush();
    const trigger = app.querySelector('button') as HTMLElement;

    await userEvent.click(trigger);
    await settled(body);
    await userEvent.click(document.getElementById('pick')!);
    await until(() => body() === null, '本体が消える');
    expect(document.activeElement, 'フォーカスはトリガーに戻る (body に落ちない)').toBe(trigger);
    handle.unmount();
  });

  it('フォーカスが本体の外にあるときの close() は、フォーカスを動かさない', async () => {
    const app = setupApp();
    let dd: ReturnType<typeof createDropdown>;
    const handle = createApp('#app', {}, () => ({
      tag: 'div',
      children: [dd ? dd() : null, { tag: 'input', id: 'elsewhere' }],
    }));
    dd = place(handle, createDropdown({ trigger: '並び順' }, { tag: 'div', children: ['項目'] }));
    await flush();

    await userEvent.click(app.querySelector('button')!);
    await settled(body);
    const elsewhere = document.getElementById('elsewhere') as HTMLInputElement;
    elsewhere.focus(); // プログラムからのフォーカス移動 (pointerdown を伴わないので、外側クリック扱いにはならない)
    expect(body(), '前提: まだ開いている').not.toBeNull();
    (dd({ open: false }));
    await until(() => body() === null, '本体が消える');
    expect(document.activeElement, 'フォーカスは奪わない').toBe(elsewhere);
    handle.unmount();
  });
});
