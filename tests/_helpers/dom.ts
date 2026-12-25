// テスト共通ヘルパー。jsdom の unit (tests/) と実ブラウザのテスト (tests/browser/) の両方から使う
// (vitest.config.ts の 2 つの project)。実ブラウザでだけ意味を持つ待ち (フレーム・アニメーション) は、
// jsdom では時間待ちか素通りになる。console の受け取りは ./console.ts、実ブラウザ専用は ./pointer.ts。
import type { Host, RicNode } from '../../src/types.js';

export const setupApp = (): HTMLDivElement => {
  document.body.innerHTML = '<div id="app"></div>';
  return document.getElementById('app') as HTMLDivElement;
};

// 実ブラウザで動いているか (jsdom では従来どおりの固定時間待ちにする)
const IN_REAL_BROWSER = typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent) && typeof requestAnimationFrame === 'function';

// フレームが実際に n 回届くまで待つ。フレームが止まっている環境 (非表示のタブなど) でも
// 固まらないよう、capMs で打ち切る。
const framesDelivered = (n: number, capMs: number): Promise<void> =>
  new Promise((resolve) => {
    let left = n;
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      resolve();
    };
    const tick = (): void => {
      left -= 1;
      if (left <= 0) finish();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(finish, capMs);
  });

/**
 * 描画が一巡するのを待つ: `ms` 待ち、実ブラウザではさらに **フレームが実際に 3 回届くまで** 待つ。
 *
 * ricdom の再描画は「次のフレーム (rAF)、遅くとも 200ms 後 (バックストップ)」に走り、アニメーションの
 * 終了イベントもフレームの更新の中で届く。固定時間だけの待ちは、フレームの遅い環境 (CI の遅い
 * ランナー) では描画やイベントより先に assert してしまう — 2026-10〜11 の CI で、準備に 550 秒
 * 以上かかった実行のたびに、毎回別のテストが 1 件ずつ落ちた (待ちが 30〜300ms の箇所)。
 * 時間ではなくフレームの進みを待てば、環境の速さに合わせて伸びる。3 回なのは
 * 「イベントが届くフレーム → それを受けた再描画のフレーム → 余裕 1 回」。
 * フレームが止まっている環境でも、バックストップ (200ms) より長い 2 秒で打ち切る。
 *
 * 位置や大きさの最終状態を見るなら settled() (いくつもの要素なら motionDone())、特定の状態を待つなら until() のほうが確実
 * (こちらは「だいたい落ち着いた」まで)。jsdom では従来どおり `ms` だけ待つ。
 */
export const flush = async (ms = 30): Promise<void> => {
  await new Promise((r) => setTimeout(r, ms));
  if (IN_REAL_BROWSER) await framesDelivered(3, 2000);
};

/**
 * いま積まれている microtask (Promise の続きや queueMicrotask) が終わるのを待つ。
 * setTimeout と違って、マクロタスクの境界はまたがない (「同じタスクの直後」に起きることを見るとき)。
 */
export const flushMicrotasks = (): Promise<void> => new Promise((r) => queueMicrotask(r));

/**
 * 条件が成り立つまで待つ (16ms ごとに確かめる)。固定時間待ちの代わりに使う。
 * 成り立たなければ `what` を含むメッセージで throw する (= テストはそこで落ちる)。
 */
export const until = async (cond: () => boolean, what = '条件', timeout = 3000): Promise<void> => {
  const t0 = performance.now();
  while (!cond()) {
    if (performance.now() - t0 > timeout) throw new Error(`until: ${timeout}ms 待っても成り立たなかった: ${what}`);
    await new Promise((r) => setTimeout(r, 16));
  }
};

// 開いている dialog (閉じた dialog も文書に残る。閉じた物は inert。2.0.0-alpha.53、設計書 §85)
const dialogEl = (): HTMLElement | null => document.querySelector('[role="dialog"]:not([inert])');

/**
 * ダイアログが **開ききる** まで待って、その要素を返す: 開いた要素がある / 開くアニメーションが終わった /
 * 初期フォーカスがダイアログの中に入った (createDialog は開いた描画のすぐあとにフォーカスを移す)。
 */
export const dialogOpened = async (timeout = 3000): Promise<HTMLElement> => {
  const el = await settled(dialogEl, timeout);
  await until(() => el.contains(document.activeElement), '初期フォーカスがダイアログの中に入る', timeout);
  return el;
};

/**
 * 要素が **隠れきる** まで待つ: 無い、または閉じる動きが終わって `display: none` になった。
 * 閉じた dialog・menu・popover・tooltip は文書に残り、閉じる動きのあとブラウザが隠す (設計書 §85)。
 */
export const hiddenAfterMotion = (get: () => Element | null, what = '要素が隠れる', timeout = 3000): Promise<void> =>
  until(() => {
    const el = get();
    return !el || getComputedStyle(el).display === 'none';
  }, what, timeout);

/**
 * ダイアログが **閉じきる** まで待つ: 開いた dialog が無くなり、閉じる動きが終わって隠れるまで。
 * フォーカスの復帰と背景の inert の解除は、閉じた描画で済んでいる。
 */
export const dialogClosed = async (timeout = 3000): Promise<void> => {
  await until(() => dialogEl() === null, 'ダイアログが閉じる', timeout);
  await hiddenAfterMotion(() => document.querySelector('[role="dialog"]'), 'ダイアログが隠れる', timeout);
};

/** いま開いている (inert でない) 要素。閉じた部品も文書に残るので、開いた物だけを探すときに使う */
export const openOne = <T extends Element = HTMLElement>(selector: string): T | null => document.querySelector<T>(`${selector}:not([inert])`);

/** 開いていた物 (menu・popover など) が **閉じきる** まで待つ: 開いた物が無くなり、閉じる動きが終わって隠れるまで。dialog は dialogClosed() */
export const closedAfterMotion = async (selector: string, timeout = 3000): Promise<void> => {
  await until(() => openOne(selector) === null, `${selector} が閉じる`, timeout);
  await hiddenAfterMotion(() => document.querySelector(selector), `閉じた ${selector} が隠れる`, timeout);
};

/**
 * 浮遊面 (popup / dropdown / dialog …) が **最終状態** になるまで待って、その要素を返す。
 * 条件: 要素が現れている / 実測用の非表示 render (`visibility: hidden`) を抜けている /
 * 開閉アニメーションが終わっている。
 *
 * 位置や大きさを assert する前は、固定時間待ち (`flush(150)` など) ではなくこれを使う。
 * 固定時間待ちは遅い環境で早すぎて落ちるだけでなく、**速い環境でアニメーションの途中を測って
 * 偽の緑になる** (2.0.0-alpha.31: popup の下端が画面を 2px はみ出すバグを、`scaleY(0.6→1)` の
 * 途中 = 実寸より小さい瞬間を測っていたローカルのテストが見逃し、遅い CI だけが検出していた)。
 * 実ブラウザ専用 (jsdom には getAnimations が無いので、呼べば要素が現れた時点で返る)。
 */
export const settled = async (get: () => HTMLElement | null, timeout = 3000): Promise<HTMLElement> => {
  const t0 = performance.now();
  // 落ちたときに、最後に見た状態を書く (要素が無かったのか、隠れていたのか、動きが終わらなかったのか。
  // 2026-12-20 の CI の Firefox で tooltip のテストがここで落ち、どれだったかが分からなかった)
  let last = '一度も確かめていない';
  for (;;) {
    const el = get();
    if (el && getComputedStyle(el).visibility !== 'hidden') {
      const running = (): Animation[] => (el.getAnimations?.() ?? []).filter((a) => a.playState !== 'finished');
      await Promise.all(running().map((a) => a.finished.catch(() => undefined)));
      if (get() === el && running().length === 0) return el;
      last = `要素はあるが、動きが終わらないか入れ替わった (同じ要素: ${get() === el}、動き: ${describeAnimations(running())})`;
    } else {
      last = el ? `要素は visibility: hidden (class="${el.className}")` : '要素が無い';
    }
    if (performance.now() - t0 > timeout) {
      throw new Error(`settled: ${timeout}ms 待っても最終状態にならなかった。最後に見た状態: ${last}。文書のフォーカス: ${document.hasFocus()}、activeElement: ${describeElement(document.activeElement)}`);
    }
    await new Promise((r) => setTimeout(r, 16));
  }
};

const describeElement = (el: Element | null): string =>
  el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].join('.')}` : ''}` : 'null';

const describeAnimations = (list: Animation[]): string =>
  list.length === 0
    ? 'なし'
    : list
        .map((a) => {
          const name = (a as Animation & { transitionProperty?: string; animationName?: string }).transitionProperty ?? (a as Animation & { animationName?: string }).animationName ?? a.constructor.name;
          return `${name} ${a.playState} ${String(a.currentTime)}`;
        })
        .join(', ');

// 有限の長さで、いま動いている物 (回り続けるアイコンのような無限の動きと、止めた動きは数えない)
const moving = (): Animation[] =>
  (document.getAnimations?.() ?? []).filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);

/**
 * 描画が一巡して、**文書の中の動き (transition・animation) が全部終わる** まで待つ。変えた直後に呼んでよい
 * (はじめの flush() が、その変更の描画 = 動きの始まりを待つ)。
 *
 * いくつもの要素が一緒に動くとき (重なった部品、本体と幕、伸び縮みする箱) に使う。1 つの要素の最終状態なら settled()、
 * 隠れるまでなら hiddenAfterMotion()。終わりの flush() は、動きが終わった時点で、要素がまだ最後の見た目になっていない
 * ことがあるため (遅い CI の WebKit で、閉じた要素の display が none に変わるのも、箱の高さが 0 になるのも、1 描画遅れた)。
 * 実ブラウザ専用 (jsdom には getAnimations が無いので、flush() 2 回と同じになる)。
 */
export const motionDone = async (timeout = 6000): Promise<void> => {
  await flush();
  const t0 = performance.now();
  while (moving().length > 0) {
    if (performance.now() - t0 > timeout) throw new Error(`motionDone: ${timeout}ms 待っても動きが終わらなかった: ${describeAnimations(moving())}`);
    await new Promise((r) => setTimeout(r, 16));
  }
  await flush();
};

/**
 * 要素の動きが、始まってから `ms` の所まで **進む** のを待つ。動きの途中を見るテスト (途中で割り込む・途中で切れない) で使う。
 * 時計で `ms` 待つと、遅い環境では動きがまだ始まっていなかったり、もう終わっていたりする。動き自身の進み (currentTime)
 * なら、どの環境でも同じ所で見られる。時計は進みより遅れないので、「始まってから少なくとも `ms` たった」も言える。
 */
export const motionAt = (get: () => Element | null, ms: number, timeout = 6000): Promise<void> =>
  until(() => (get()?.getAnimations() ?? []).some((a) => a.playState === 'running' && Number(a.currentTime) >= ms), `動きが ${ms}ms の所まで進む`, timeout);

/**
 * キーを 1 回押す (keydown を 1 つ送る)。本物のキー入力と同じく、祖先へ伝わる (bubbles)。
 * Esc で閉じる部品 (dialog・menu・popover・tooltip) は document で聞いているので、`pressKey(document, 'Escape')` と書く。
 * 修飾キーや cancelable が要るテストは、KeyboardEvent を自分で作る。実ブラウザのテストは userEvent.keyboard を使う。
 */
export const pressKey = (target: Element | Document, key: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
};

// 部品を登録する方法は 1 つ: アプリの state の 1 段目に置く (createApp に渡す state に書くか、あとから代入する)。
// place は「アプリを作ったあとで部品を置く」テスト用の近道で、まだ使っていない名前に代入して、その部品を返す。
// 代入は描き直しを頼むので、部品が画面に出るのは次の描画から。
let placed = 0;
export const place = <T>(app: object, part: T): T => {
  placed += 1;
  (app as Record<string, unknown>)[`part${placed}`] = part;
  return part;
};

// 何も描かない部品 (部品 = attach を持つ関数)。登録・portal・破棄の動きだけを見るテスト用。
export const fakePart = (hooks: { attach?: (host: Host) => void; dispose?: () => void; renderPortal?: () => RicNode } = {}) =>
  Object.assign((): RicNode => null, { attach: (_host: Host): void => {}, ...hooks });
