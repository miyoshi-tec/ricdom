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

import type { RicNode } from '../types.js';
import { ANIMATION_FALLBACK_MS, type AttachGuard, type Component, type CreateArgs, createAttachGuard } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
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
  entering: boolean;
}

export interface ToastProps {
  /** ✕ ボタンの読み上げ名 (aria-label)。既定は `'Close'`。アプリの言語で渡す (`'閉じる'`) */
  closeLabel?: string;
}

/** 画面に場所が無いので、render では呼ばない (呼ぶと、開発用のビルドが知らせる。何も描かない) */
export interface ToastInstance extends Component<ToastProps> {
  show: (msg: string, options?: ToastShowOptions) => void;
}

/**
 * トースト通知キューを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { toast: createToast() }, …);  app.toast.show('保存しました', { variant: 'success' });
 */
export const createToast: (...args: CreateArgs<ToastProps>) => ToastInstance = (...args: unknown[]) => {
  const guard: AttachGuard = createAttachGuard('createToast', { topLayer: true, args });
  const items: ToastItem[] = [];
  let nextId = 0;

  // remove は「見つかれば消す」だけの冪等な処理 (2 回目は findIndex が -1 で no-op)。
  // 実 animationend と ANIMATION_FALLBACK_MS のフォールバックタイマーの両方から
  // 安全に呼べる。consumer が ricdom-ui.css を読み込み忘れている等でアニメーションが
  // 走らない場合、animationend が永久に発火せず toast が消えないまま残るのを防ぐ。
  const remove = (id: number): void => {
    const idx = items.findIndex((x) => x.id === id);
    if (idx >= 0) items.splice(idx, 1);
    guard.host?.notify();
  };

  const beginClose = (item: ToastItem): void => {
    if (item.closing) return;
    item.closing = true;
    guard.host?.notify();
    if (typeof setTimeout !== 'undefined') setTimeout(() => remove(item.id), ANIMATION_FALLBACK_MS);
  };

  const inst = guard.part<ToastInstance, ToastProps>((bakedDevMode ?? isDevMode()) && { closeLabel: 'string' }, () => {
    // 開発用のビルドだけ (式の形にすると、製品用のビルドで文ごと消える)
    (bakedDevMode ?? isDevMode()) && guard.noPlace('show a message with s.key.show(text).');
    return null;
  });

  inst.renderPortal = (): RicNode => {
    if (!guard.host || items.length === 0) return null;
    const closeLabel = (guard.view(guard.host)[0] as ToastProps).closeLabel ?? 'Close';
    return div(
      { class: 'ric-toast__container', 'data-ricdom-role': UI_ROLE.toast },
      items.map((item) => div(
        {
          class: `ric-toast__item${item.entering ? ' ric-toast__item--in' : ''}${item.variant !== 'default' ? ` ric-toast__item--${item.variant}` : ''}${item.closing ? ' ric-toast__item--out' : ''}`,
          role: item.variant === 'error' ? 'alert' : 'status',
          'aria-live': item.variant === 'error' ? 'assertive' : 'polite',
          'data-ricdom-role': UI_ROLE.toastItem,
          onanimationend: item.closing ? () => remove(item.id) : item.entering ? () => { item.entering = false; } : undefined,
        },
        span({ class: 'ric-toast__msg', 'data-ricdom-role': UI_ROLE.toastMsg }, item.msg),
        button({ class: 'ric-toast__close', 'data-ricdom-role': UI_ROLE.toastClose, 'aria-label': closeLabel, onclick: () => beginClose(item) }, '✕'),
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
    const { variant = 'default', duration = 3000 } = options;
    const item: ToastItem = { id: nextId++, msg, variant, closing: false, entering: true };
    items.push(item);
    host.notify();
    if (duration > 0) setTimeout(() => beginClose(item), duration);
  };

  return guard.expose(inst);
};
