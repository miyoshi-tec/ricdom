// ricdom/ui — createToast (設計書 §3.4 部品契約 + §5/付録 E a11y)
//
// v1 (ric_ui/popup/create_ui_toast.js) の移植。v1 との相違点は portal の描画先が
// host.portal になったこと (§3.5)、state の 1 段目に置いて登録すること (§70) に加えて、
// a11y (role="status"/"alert" + aria-live) — v1 には無く、v2 で新設した
// (v1_parity_audit #8。v1 は data-ric-role のみで aria 属性を持たず、スクリーンリーダーは
// トースト表示に気づけなかった)。
//
// 使い方:
//   置く: createApp('#app', { toast: createToast() }, …)   (画面に場所が無いので、render では呼ばない)
//         日本語のアプリなら createToast({ closeLabel: '閉じる' }) (✕ の読み上げ名。2.0.0-alpha.50)
//   どこからでも: s.toast.show('保存しました', { variant: 'success', duration: 3000 });
//                 s.toast.show('エラー', { variant: 'error', duration: 0 }); // 0 = 自動消去なし
//                 s.toast.clear(); // 出ている物を全部閉じる (2.0.0-alpha.54、設計書 §86)
//
// clear: 出ている toast を全部、✕ と同じ形で閉じる (閉じた見た目と inert、閉じる動きのあと外れる)。閉じる途中の物は
// そのまま。1 件だけを閉じる手段は持たない (見送り。再検討の条件は §86)。使い道は「次の知らせの前に前の物を消す」
// 「利用者が操作したら消す」。それまでアプリは ✕ を DOM から押していた。
//
// 閉じた toast を文書から外す時 (2.0.0-alpha.53、設計書 §85): その要素自身の動き (getAnimations) が終わったとき。
// 時刻は持たない (保険のタイマーも、animationend も使わない)。数えるのは、その要素自身の、長さが有限で動いている
// 物だけ (子の動き・無限の動き・止めた動きは数えない)。終わったら、まだ閉じているかを見直してから外す。
// 画面が描かれていない間 (裏のタブなど) はブラウザが動きを進めないので、表示されてから外れる。

import type { RicNode } from '../types.js';
import { checkProps, type Choices } from './internal/checkProps.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard } from './internal/component.js';
import { bakedDevMode, isDevMode } from './internal/pureHelpers.js';
import { button, div, span } from './internal/tags.js';

// 見た目の種類。'error' は、読み上げの役割も alert になる (ほかは status)
export type ToastVariant = 'default' | 'success' | 'error' | 'warning' | 'info';

export interface ToastShowOptions {
  variant?: ToastVariant;
  /** ミリ秒。0 で自動消去なし (✕ での手動クローズのみ)。既定 3000。 */
  duration?: number;
}

interface ToastItem {
  id: number;
  msg: string;
  variant: ToastVariant;
  closing: boolean;
  /** 閉じる動きの終わりを待ち始めたか (待ちは 1 件につき 1 本) */
  waiting: boolean;
}

let nextToastQueueId = 0;

export interface ToastProps {
  /** ✕ ボタンの読み上げ名 (aria-label)。既定は `'Close'`。アプリの言語で渡す (`'閉じる'`) */
  closeLabel?: string;
}

/** 画面に場所が無いので、render では呼ばない (呼んでも何も描かない) */
export interface ToastInstance extends Component<ToastProps> {
  show: (msg: string, options?: ToastShowOptions) => void;
  /** 出ている toast を全部、✕ と同じ形で閉じる (閉じる動きのあと外れる)。閉じる途中の物はそのまま (2.0.0-alpha.54) */
  clear: () => void;
}

/**
 * トースト通知キューを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { toast: createToast() }, …);  app.toast.show('保存しました', { variant: 'success' });
 */
export const createToast: (...args: CreateArgs<ToastProps>) => ToastInstance = (...args: unknown[]) => {
  const guard: AttachGuard = createAttachGuard('createToast', { topLayer: true, args });
  const items: ToastItem[] = [];
  let nextId = 0;
  const queueId = ++nextToastQueueId;
  const marker = (item: ToastItem): string => `${queueId}-${item.id}`;

  const remove = (item: ToastItem): void => {
    const idx = items.indexOf(item);
    if (idx < 0) return; // 片付け済み (unmount など)
    items.splice(idx, 1);
    guard.host?.notify();
  };

  // 閉じる動きが終わるのを待って外す。描画で閉じた見た目 (--out) が付いたあとに呼ぶ。
  const removeAfterMotion = (item: ToastItem): void => {
    if (!items.includes(item)) return;
    const el = guard.host?.portal.querySelector(`[data-ricdom-toast-id="${marker(item)}"]`);
    const moving = (el?.getAnimations?.() ?? []).filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
    if (moving.length === 0) {
      remove(item);
      return;
    }
    // 取り消された動き (開き直し・文書から外れた) も「終わった」として見直す
    void Promise.allSettled(moving.map((a) => a.finished)).then(() => removeAfterMotion(item));
  };

  const beginClose = (item: ToastItem): void => {
    if (item.closing) return;
    item.closing = true;
    guard.host?.notify();
  };

  const inst = guard.part<ToastInstance, ToastProps>(
    (bakedDevMode ?? isDevMode()) && { closeLabel: 'string' },
    (bakedDevMode ?? isDevMode()) && 'show a message with s.key.show(text).', // 描く関数の代わりに、代わりにどう書くか
  );

  inst.renderPortal = (): RicNode => {
    if (!guard.host || items.length === 0) return null;
    const closeLabel = (guard.view(guard.host)[0] as ToastProps).closeLabel ?? 'Close';
    for (const item of items) {
      // 閉じた見た目を付けるこの描画の DOM の反映のあとで、動きを調べ始める
      if (item.closing && !item.waiting) {
        item.waiting = true;
        queueMicrotask(() => removeAfterMotion(item));
      }
    }
    return div(
      { class: 'ric-toast' },
      items.map((item) => div(
        {
          key: item.id,
          class: `ric-toast__item${item.variant !== 'default' ? ` ric-toast__item--${item.variant}` : ''}${item.closing ? ' ric-toast__item--out' : ''}`,
          inert: item.closing,
          role: item.variant === 'error' ? 'alert' : 'status',
          'aria-live': item.variant === 'error' ? 'assertive' : 'polite',
          'data-ricdom-toast-id': marker(item),
        },
        span({ class: 'ric-toast__msg' }, item.msg),
        button({ class: 'ric-toast__close', 'aria-label': closeLabel, onclick: () => beginClose(item) }, '✕'),
      )),
    );
  };

  inst.dispose = (): void => {
    items.length = 0;
    guard.dispose();
  };

  inst.show = (msg: string, options: ToastShowOptions = {}): void => {
    // 登録していなければ、ここでエラーを出して何もしない (描かなくてよい部品なので、ここが唯一の入口)
    const host = guard.ensure();
    if (!host) return;
    // 式の形で書く: `if (定数) for (const … in …)` は、条件が false に畳まれても min に残る (実測)
    (bakedDevMode ?? isDevMode()) &&
      Object.keys(options).forEach((key) => {
        if (key !== 'variant' && key !== 'duration') console.warn(`ricdom: show of createToast has no option "${key}". Available: variant, duration`);
      });
    if (bakedDevMode ?? isDevMode()) {
      checkProps('show of createToast', { variant: options.variant }, { variant: { default: true, success: true, error: true, warning: true, info: true } satisfies Choices<ToastVariant> });
    }
    const { variant = 'default', duration = 3000 } = options;
    const item: ToastItem = { id: nextId++, msg, variant, closing: false, waiting: false };
    items.push(item);
    host.notify();
    if (duration > 0) setTimeout(() => beginClose(item), duration);
  };

  inst.clear = (...args: unknown[]): void => {
    // 1 件だけを閉じる手段は無い。引数を渡す書き方 (clear(id)) は、黙って全部閉じないよう開発時に知らせる
    (bakedDevMode ?? isDevMode()) && args.length > 0 && console.warn('ricdom: clear of createToast takes no arguments. It closes every message.');
    // 登録していなければ出ている物が無いので、何もしない (show のようなエラーは出さない)
    for (const item of items) beginClose(item);
  };

  return guard.expose(inst);
};
