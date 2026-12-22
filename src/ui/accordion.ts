// ricdom/ui — createUiAccordion (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/create_ui_accordion.js) の移植。開閉パネルリスト、内部状態付き。
//
// v1 との相違点:
//   - 状態を持つので、state の 1 段目に置く (設計書 §70)。
//   - a11y を新規実装 (v1 未対応): ヘッダは `<button aria-expanded aria-controls>`、
//     パネルは `role="region"` + `aria-labelledby`。Enter/Space は `<button>` タグの
//     ネイティブ挙動でそのまま満たされる (v1 も元々 `<button>` を使っていたため無料)。
//   - `label` に文字列だけでなくノード (アイコン混在等) を渡せる契約は v1 から継承。
//   - 開いている項目は `value` (key の配列、tabs の `value` と同じ名前)。`onValueChange(next, { key })` に
//     「次の状態の全体」を渡す。外から変えるときは代入: `s.acc.value = [...]` (設計書 §70・§72)。
//
// アニメーション: `grid-template-rows: 0fr → 1fr` のトリックで auto 高さに対して
// アニメーションする (scrollHeight 計測不要、v1 継承)。
//
// 使い方:
//   置く: createApp('#app', { acc: createUiAccordion({ value: ['a'], items: [{ key: 'a', label: 'A', children: … }] }) }, …)
//   描く: s.acc()   変える: s.acc.value = ['a', 'b']   読む: s.acc.value
//   アプリが値を持つ: createUiAccordion({ items, value: (s) => s.sections, onValueChange: (next) => { app.sections = next; } })

import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, createPartValue, type Lazy, now } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { uiIcon } from './icon.js';
import { button, div, span } from './internal/tags.js';

// 開閉インジケータ (chevron-down)。閉=下向き、開=CSS で 180° 回転して上向き (v1 継承)。
// 形は Feather の chevron-down と同じ (MIT、THIRD_PARTY_NOTICES.md)。
const CHEVRON_DOWN = { p: 'm6 9 6 6 6-6' };

export interface AccordionItem {
  key: string;
  // v1 継承の契約。
  /** 見出し。VDOM ノード可 (アイコン混在等)。関数で渡すと、描くときに呼ばれる */
  label: Lazy<RicNode | RicNode[]>;
  /** 中身。関数で渡すと、描くときに呼ばれる */
  children?: Lazy<RicNode | RicNode[]>;
}

export interface AccordionProps {
  items: AccordionItem[];
  /** true (既定) = 複数パネル同時展開可 / false = 常に 1 パネルのみ展開 (排他) */
  multi?: boolean;
  /** 開いているパネルの key の配列 */
  value?: string[];
  /** パネルの開閉が変わったときに呼ばれる。next は開いているパネルの全体。`detail.key` は押されたパネル (利用者の操作のときだけ入る) */
  onValueChange?: (next: string[], detail: { reason: 'user' | 'api'; key?: string }) => void;
}

export interface AccordionInstance extends Component<AccordionProps> {}

let nextAccordionId = 0;

/**
 * 開閉パネルリストを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { acc: createUiAccordion({ items: [{ key: 'a', label: 'A', children: [...] }] }) }, (s) => s.acc())
 */
export const createUiAccordion: (...args: CreateArgs<AccordionProps>) => AccordionInstance = (...args: unknown[]) => {
  const fid = ++nextAccordionId;
  const guard: AttachGuard = createAttachGuard('createUiAccordion', { args });
  const none: string[] = []; // 既定。部品ごとに 1 つ (読むたびに同じ配列を返す)
  const valueAt = createPartValue<string[]>(guard, 'value', () => none);

  const headerId = (id: string): string => `ricdom-accordion-${fid}-${encodeURIComponent(id)}-header`;
  const panelId = (id: string): string => `ricdom-accordion-${fid}-${encodeURIComponent(id)}-panel`;

  const inst = guard.part<AccordionInstance, AccordionProps>((bakedDevMode ?? isDevMode()) && { items: 'items', multi: 'boolean', value: 'array', onValueChange: 'function' }, (props, _children, host, given) => {
    const { items = [], multi = true } = props;
    const here = valueAt(given);
    const open = here.get(); // 開いている項目の key の配列 (tabs と同じ value)

    return div(
      { class: 'ric-accordion', 'data-ricdom-role': UI_ROLE.accordion },
      items.map(({ key, label, children: content }) => {
        const isItemOpen = open.includes(key);
        // 中身は、開いているときだけ作る。閉じている間は島にして、最後に開いていたときの中身のまま止める (§85.4)
        const itemChildren = isItemOpen ? now(content, host) : null;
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
                const now = here.get();
                here.change(now.includes(key) ? now.filter((k) => k !== key) : multi ? [...now, key] : [key], { key });
              },
            },
            span({ class: 'ric-accordion__title', 'data-ricdom-role': UI_ROLE.accordionTitle }, now(label, host)),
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
            div({ class: 'ric-accordion__body-inner', ...(isItemOpen ? {} : { island: true as const }) }, Array.isArray(itemChildren) ? itemChildren : [itemChildren ?? null]),
          ),
        );
      }),
    );
  });

  return guard.expose(inst);
};
