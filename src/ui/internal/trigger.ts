// ricdom/ui 内部 — 開くボタン (trigger) の扱い (2.0.0-alpha.43、設計書 §68)
//
// popup と dropdown は、利用者が作ったボタンをそのまま受け取り、開くための属性とクリックを足す。
// 見た目・無効化・aria-label などは uiButton の指定で書けるので、部品側に同じ指定を持たない。

import type { RicNode } from '../../types.js';
import { uiButton } from '../button.js';

export interface TriggerContract {
  'data-ricdom-role': string;
  'aria-haspopup': 'menu' | 'dialog';
  'aria-expanded': 'true' | 'false';
  onclick: (ev: MouseEvent) => void;
  [marker: `data-${string}`]: string;
}

/**
 * 渡されたものの中の最初の <button> に contract を足す (利用者の onclick は先に呼ぶ)。
 * tooltip などで包まれたボタンも見つける。ボタンが無ければ (文字・アイコン)、uiButton の中身にする。
 */
export const asTrigger = (given: RicNode | RicNode[], contract: TriggerContract): RicNode => {
  let found = false;
  const visit = (node: RicNode): RicNode => {
    if (found || typeof node !== 'object' || node === null) return node;
    if (Array.isArray(node)) return node.map(visit);
    const el = node as unknown as Record<string, any>;
    if (el.tag === 'button') {
      found = true;
      return {
        ...el,
        ...contract,
        onclick: (ev: MouseEvent) => {
          if (typeof el.onclick === 'function') el.onclick(ev); // 「条件 && 関数」の false も来る
          contract.onclick(ev);
        },
      } as unknown as RicNode;
    }
    return el.children === undefined ? node : ({ ...el, children: visit(el.children) } as unknown as RicNode);
  };
  const own = visit(given);
  return found ? own : visit(uiButton(given));
};
