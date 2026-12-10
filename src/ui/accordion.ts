// ricdom/ui — createAccordion (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/create_ui_accordion.js) の移植。開閉パネルリスト、内部状態付き。
//
// v1 との相違点:
//   - 状態を持つので `app.use(createAccordion())` で明示登録する (設計書 §3.4)。
//   - a11y を新規実装 (v1 未対応): ヘッダは `<button aria-expanded aria-controls>`、
//     パネルは `role="region"` + `aria-labelledby`。Enter/Space は `<button>` タグの
//     ネイティブ挙動でそのまま満たされる (v1 も元々 `<button>` を使っていたため無料)。
//   - `label` に文字列だけでなくノード (アイコン混在等) を渡せる契約は v1 から継承。
//   - 開閉はアプリが持つ (`open`) ことも、部品が持つ (`defaultOpen`) こともできる。どちらでも
//     `onOpenChange(next, key)` に「次の状態の全体」を渡すので、`s.sections = next` と書けば済む。
//   - `setOpen()` のような命令的なメソッドは持たない: 外から変える方法は `open` の 1 つにする。
//
// アニメーション: `grid-template-rows: 0fr → 1fr` のトリックで auto 高さに対して
// アニメーションする (scrollHeight 計測不要、v1 継承)。
//
// 使い方:
//   const acc = app.use(createAccordion());
//   部品が状態を持つ:   acc({ defaultOpen: { a: true }, items: [{ key: 'a', label: 'A', children: … }] })
//   アプリが状態を持つ: acc({ items, open: s.acc, onOpenChange: (next) => { s.acc = next; } })

import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, createAttachGuard, createPartValue } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { uiIcon } from './icon.js';
import { button, div, span } from './internal/tags.js';

// 開閉インジケータ (chevron-down)。閉=下向き、開=CSS で 180° 回転して上向き (v1 継承)。
const CHEVRON_DOWN = { p: 'm6 9 6 6 6-6' };

export interface AccordionItem {
  key: string;
  // v1 継承の契約。
  /** VDOM ノード可 (アイコン混在等) */
  label: RicNode | RicNode[];
  children?: RicNode | RicNode[];
}

export interface AccordionProps {
  items: AccordionItem[];
  /** true (既定) = 複数パネル同時展開可 / false = 常に 1 パネルのみ展開 (排他) */
  multi?: boolean;
  /** 開いているパネル (`{ [key]: true }`)。アプリが状態を持つときに渡す */
  open?: Record<string, boolean>;
  /** 最初に開いておくパネル (`{ [key]: true }`)。開閉は部品が持つ */
  defaultOpen?: Record<string, boolean>;
  /** 利用者がパネルを開閉したときに呼ばれる。next は全パネルの次の状態、key は押されたパネル */
  onOpenChange?: (next: Record<string, boolean>, key: string) => void;
}

export interface AccordionInstance extends Component<AccordionProps> {
  /** 指定した key のパネルが開いているか */
  isOpen(key: string): boolean;
}

let nextAccordionId = 0;

/**
 * 開閉パネルリストを作る。状態を持つため `app.use(createAccordion())` で登録する。
 *   const acc = app.use(createAccordion());
 *   acc({ items: [{ key: 'a', label: 'A', children: [...] }] })
 */
export const createAccordion: () => AccordionInstance = (...args: unknown[]) => {
  const fid = ++nextAccordionId;
  const guard: AttachGuard = createAttachGuard('createAccordion', { args });
  const openValue = createPartValue<Record<string, boolean>>(guard, {});

  const headerId = (id: string): string => `ricdom-accordion-${fid}-${encodeURIComponent(id)}-header`;
  const panelId = (id: string): string => `ricdom-accordion-${fid}-${encodeURIComponent(id)}-panel`;

  const inst = guard.part<AccordionInstance, AccordionProps>((bakedDevMode ?? isDevMode()) && { items: 'items', multi: 'boolean', open: 'map', defaultOpen: 'map', onOpenChange: 'function' }, (props) => {
    const { items = [], multi = true } = props;
    const open = openValue.read(props.open, props.defaultOpen, props.onOpenChange);

    return div(
      { class: 'ric-accordion', 'data-ricdom-role': UI_ROLE.accordion },
      items.map(({ key, label, children: itemChildren }) => {
        const isItemOpen = !!open[key];
        return div(
          { class: 'ric-accordion__item', 'data-ricdom-role': UI_ROLE.accordionItem },
          button(
            {
              class: `ric-accordion__header${isItemOpen ? ' ric-accordion__header--open' : ''}`,
              'data-ricdom-role': UI_ROLE.accordionHeader,
              id: headerId(key),
              'aria-expanded': isItemOpen ? 'true' : 'false',
              'aria-controls': panelId(key),
              // multi: false は、押したパネル以外をすべて閉じる
              onclick: () => {
                const now = openValue.get();
                openValue.change(multi ? { ...now, [key]: !now[key] } : Object.fromEntries(items.map((it) => [it.key, it.key === key && !now[key]])), key);
              },
            },
            span({ class: 'ric-accordion__title', 'data-ricdom-role': UI_ROLE.accordionTitle }, label),
            // 開閉インジケータ: uiIcon の chevron。header--open のとき CSS で 180° 回転。
            // uiIcon は data-ricdom-role を常に 'icon' で確定させる (icon.ts 参照) ため、
            // ここに 'data-ricdom-role' を渡しても反映されない — 渡さない (dead prop を作らない)。
            uiIcon(CHEVRON_DOWN, { size: '1em', class: 'ric-accordion__arrow' }),
          ),
          div(
            {
              class: `ric-accordion__body${isItemOpen ? ' ric-accordion__body--open' : ''}`,
              'data-ricdom-role': UI_ROLE.accordionBody,
              id: panelId(key),
              role: 'region',
              'aria-labelledby': headerId(key),
              // 閉じたパネルは inert でフォーカス (Tab) と a11y ツリーの両方から除外する
              // (2.0.0-alpha.23、App-M 報告)。以前は `hidden` 属性を使っていたが、
              // CSS 側が `.ric-accordion__body { display: grid; ... }` という author 規則を持つ
              // (grid-template-rows のクローズアニメーション用) ため UA スタイルシートの
              // `[hidden] { display: none }` に勝ち、hidden は何の効果も持たなかった —
              // 閉じていても中の input が Tab でフォーカスされ、AX ツリーにも残っていた
              // (Chromium 140/154 で実測)。inert は描画 (display / 高さ 0 のアニメーション) に
              // 影響せず、フォーカスと AX だけを除外する。role="region" 自体は維持される。
              // 中の要素は高さ 0 のレイアウトボックスを持ち続けるが、inert なので操作できない。
              inert: !isItemOpen,
            },
            div({ class: 'ric-accordion__body-inner' }, Array.isArray(itemChildren) ? itemChildren : [itemChildren ?? null]),
          ),
        );
      }),
    );
  });

  inst.isOpen = (key: string): boolean => !!openValue.get()[key];

  return inst;
};
