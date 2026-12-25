// ricdom/ui 内部 — 開いている浮かぶ部品 (dialog・menu・popover) を、開いた順に覚える列
//
// 規則は 1 つ: あとから開いた物が前に出て、キーは一番前の物だけが受ける。
// 部品がそれぞれ document の keydown を聞くと、Escape 1 回で重なった物が全部閉じ、下の dialog が Tab を引き戻す。前後を
// 部品の種類と state の順で決めると、dialog の中から開いた menu が dialog の後ろに隠れる。ここに 1 本の列を置き、キーと前後の
// 両方をこの列の順で決める。
//
// 列はページに 1 つ (アプリごとではない): 2 つのアプリの部品が重なっても、同じ規則で動く。
// 並べるのは「開いた描画」で、同じ描画で 2 つ開いたときは state の順。閉じた・外れた部品は removeLayer で抜ける。
// tooltip は列に入らないが、前後は同じ規則: 出したときに開いているどれよりも前 (frontZ)。そのあとで開いた物は、
// tooltip より前に出る (いつも一番前にすると、WebKit では、押したボタンの tooltip が、開いた dialog の幕の前に残った。
// WebKit はクリックでボタンにフォーカスを移さないので、dialog が開いても tooltip を消すきっかけが無い)。
// tooltip の Escape だけは tooltip.ts が自分で聞く (出ている tooltip を消すだけで、一番前の部品も同じ Escape を受ける。
// フォーカスで出た tooltip のために、dialog を閉じる Escape が 2 回要ることが無いように)。
// toast は、いつも一番前 (cssTemplates.ts の z-index 600)。

import type { Host } from './component.js';
import { raisePortal } from './topLayer.js';

export interface Layer {
  /** 部品の本体の要素 */
  el(): HTMLElement | null;
  host(): Host | null;
  /** 一番前にあるときだけ呼ばれる (Tab 以外のキー) */
  onKey(ev: KeyboardEvent): void;
  /** Tab を自分の中で回す部品 (dialog) だけが持つ。inside は、自分と、自分より前にある物の要素 (開いた順) */
  onTab?(ev: KeyboardEvent, inside: HTMLElement[]): void;
  /** 閉じたときにフォーカスを戻す要素 */
  returnTo: HTMLElement | null;
  /**
   * 前後の順。部品が inline の z-index にする。クラスの CSS ではなく inline なのは、開くたびに変わる番号だから
   * (CSS だけで書くには、番号を渡す変数がもう 1 つ要る)。閉じても変えない (閉じる動きのあいだ、同じ所に見える)
   */
  z: number;
}

/** 列の一番後ろの z-index。1 枚ごとに 2 ずつ増え (間の番号は tooltip が使う)、全部閉じるとここへ戻る。toast は 600 */
export const BASE_Z = 402;

const layers: Layer[] = [];

/** 今開いているどれよりも前で、次に開く物より後ろの z-index (tooltip 用) */
export const frontZ = (): number => (layers.length ? layers[layers.length - 1]!.z : BASE_Z - 2) + 1;

const handleKeydown = (ev: KeyboardEvent): void => {
  // 日本語などの変換中のキーは、変換の操作 (Escape は変換の取り消し)。ここで受けると、取り消しただけで dialog が閉じた
  if (ev.isComposing) return;
  if (ev.key !== 'Tab') {
    // 選択肢の一覧 (<select>) を閉じる Escape も、選択肢からここまで届く。一覧だけが閉じる
    if (!(ev.target instanceof HTMLOptionElement)) layers[layers.length - 1]?.onKey(ev);
    return;
  }
  // Tab は、一番前の dialog と、その前に開いた menu・popover の中を回る。dialog が無ければブラウザに任せる
  let i = layers.length - 1;
  while (i >= 0 && !layers[i]!.onTab) i--;
  layers[i]?.onTab!(ev, layers.slice(i).map((l) => l.el()).filter((el): el is HTMLElement => !!el));
};

// ほかのアプリの部品と重なっているときだけ、一番前の部品の portal を前に出す (portal はアプリごとに 1 つで、
// portal の間の前後は z-index では決まらない)。重なっていなければ動かさない (ほかのアプリの toast を隠さないため)
const raiseTop = (): void => {
  const portal = layers[layers.length - 1]?.host()?.portal;
  if (portal && layers.some((l) => l.host()?.portal !== portal)) raisePortal(portal);
};

// 閉じる部品が戻そうとして、中に残ったフォーカス。戻り先がフォーカスを受けない要素だったときと、一度に
// 閉じる別の dialog がまだ背景を inert にしているときに起きる。残ったフォーカスは、同じ描画であとから閉じる dialog が、
// 自分の中にある物と同じに扱って戻す (だれも戻さなければ、描画の終わりに app.ts が外す)。
let stuck: Element | null = null;
export const isStuck = (el: Element | null): boolean => el === stuck;

/** 閉じる部品から、戻り先へフォーカスを移す */
export const focusBack = (layer: Layer, target: HTMLElement | null): void => {
  target?.focus?.();
  if (layer.el()?.contains(document.activeElement)) stuck = document.activeElement;
};

/** 列の一番前に入れる。開いている間、描くたびに呼んでよい (もう入っていれば何もしない) */
export const pushLayer = (layer: Layer): void => {
  if (typeof document === 'undefined' || layers.includes(layer)) return;
  stuck = null; // 閉じた部品を開き直すと、覚えた要素がまた使われる
  layer.z = frontZ() + 1;
  if (layers.push(layer) === 1) document.addEventListener('keydown', handleKeydown);
  raiseTop();
};

/** 列から抜く (閉じた・外れた)。入っていなければ何もしない */
export const removeLayer = (layer: Layer): void => {
  const i = layers.indexOf(layer);
  if (i < 0) return;
  layers.splice(i, 1);
  // この部品の中から開いた物がまだ開いていれば、戻り先を引き継ぐ (閉じた部品の中のボタンへは戻れない)
  const el = layer.el();
  for (const l of layers) if (el?.contains(l.returnTo)) l.returnTo = layer.returnTo;
  if (!layers.length) document.removeEventListener('keydown', handleKeydown);
  raiseTop();
};
