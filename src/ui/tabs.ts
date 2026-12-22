// ricdom/ui — createUiTabs (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/ui_tabs.js + bind_tabs.js) の移植。
//
// v1 との相違点:
//   - v1 の ui_tabs は状態を持たない純粋関数 (`bind_tabs` はその双方向バインド糖衣) だった。
//     v2 は、選ばれているタブ (`value`) を部品が持つ。
//     状態を持つため、state の 1 段目に置く (設計書 §70)。
//   - a11y を新規実装 (v1 未対応): `role="tablist"/"tab"/"tabpanel"`、`aria-selected`、
//     **roving tabindex** (アクティブなタブだけ `tabindex=0`、他は `-1`) +
//     矢印キー/Home/End でのタブ移動 (付録 E、automatic activation — フォーカス移動が
//     即アクティブ切り替えを兼ねる。v1 のクリック切り替えと同じ単純さを保つ選択、
//     最終報告に記載)。
//
// 使い方:
//   置く: createApp('#app', { tabs: createUiTabs({ items: [{ key:'a', label:'A', children:[...] }, ...] }) }, …)
//   描く: s.tabs()   変える: s.tabs.value = 'b'   読む: s.tabs.value
//   アプリが値を持つ: createUiTabs({ items, value: (s) => s.tab, onValueChange: (next) => { app.tab = next; } })

import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, createPartValue, type Lazy, now } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { button, div } from './internal/tags.js';

export interface TabItem {
  key: string;
  /** 見出し。関数で渡すと、描くときに呼ばれる */
  label: Lazy<RicNode | RicNode[]>;
  /** 中身。関数で渡すと、描くときに呼ばれる */
  children?: Lazy<RicNode | RicNode[]>;
}

export type TabsVariant = 'line' | 'pill';

export interface TabsProps {
  items: TabItem[];
  /** 選ばれているタブの key (既定は先頭の項目) */
  value?: string;
  /** タブが替わったときに呼ばれる。`detail.reason` は `'user'`、アプリが変えたときは `'api'` */
  onValueChange?: (next: string, detail: { reason: 'user' | 'api' }) => void;
  variant?: TabsVariant;
}

export interface TabsInstance extends Component<TabsProps> {}

let nextTabsId = 0;

/**
 * タブ切り替えを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { tabs: createUiTabs({ items: [{ key: 'a', label: 'A', children: [...] }] }) }, (s) => s.tabs())
 */
export const createUiTabs: (...args: CreateArgs<TabsProps>) => TabsInstance = (...args: unknown[]) => {
  const id = ++nextTabsId;
  const guard: AttachGuard = createAttachGuard('createUiTabs', { args });
  // value の既定は先頭の項目。読むたびに決めるので、項目が替われば、選んでいない間は新しい先頭になる。
  // 項目を関数で渡したときは、アプリの state で呼ぶ (置く前は undefined)。その関数が s.tabs.value を読むと、また
  // ここに来て終わらなくなるので、決めている途中は undefined を返す
  let asking = false;
  const valueAt = createPartValue<string | undefined>(guard, 'value', () => {
    const { items } = guard.props;
    if (asking || (typeof items === 'function' && !guard.host)) return undefined;
    asking = true;
    try {
      return (guard.pick('items') as TabItem[] | undefined)?.[0]?.key;
    } finally {
      asking = false;
    }
  });

  const tablistMarker = `ricdom-tabs-${id}`;
  const tabId = (key: string): string => `ricdom-tabs-${id}-${encodeURIComponent(key)}-tab`;
  const panelId = `ricdom-tabs-${id}-panel`;

  const getTabButtons = (): HTMLElement[] => {
    if (typeof document === 'undefined') return [];
    const bar = document.querySelector(`[data-ricdom-tabs-id="${tablistMarker}"]`);
    return bar ? Array.from(bar.querySelectorAll<HTMLElement>(`[data-ricdom-role="${UI_ROLE.tabsTab}"]`)) : [];
  };

  const inst = guard.part<TabsInstance, TabsProps>((bakedDevMode ?? isDevMode()) && { items: 'items', value: 'string', onValueChange: 'function', variant: 'string' }, (props, _children, host, given) => {
    const { items = [], variant = 'line' } = props;
    // パネル無しモード (2.0.0-alpha.2、v1 parity — セグメントコントロール用途)。
    // 全 item に children が無ければ tabpanel 自体を描かず、aria-controls も省略する。
    // 1 つでも children があれば (undefined でない item が 1 つでもあれば) 従来どおり。
    const hasAnyPanel = items.some((it) => it.children !== undefined);

    const select = (key: string): void => valueAt(given).change(key);

    // 値が無い・items に無いときは、この場所の先頭を出す (state が空でも壊れないため、v1 継承)
    const activeKey = items.some((it) => it.key === props.value) ? props.value! : (items[0]?.key ?? null);

    const moveFocus = (fromKey: string, delta: number): void => {
      const idx = items.findIndex((it) => it.key === fromKey);
      if (idx < 0) return;
      const nextIdx = (idx + delta + items.length) % items.length;
      const nextKey = items[nextIdx]!.key;
      select(nextKey);
      // フォーカスも一緒に移動する (roving tabindex、次の描画後の DOM を探す)
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(() => {
          getTabButtons().find((el) => el.id === tabId(nextKey))?.focus();
        });
      }
    };

    const handleKeydown = (ev: KeyboardEvent, key: string): void => {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
        ev.preventDefault();
        moveFocus(key, 1);
      } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        moveFocus(key, -1);
      } else if (ev.key === 'Home') {
        ev.preventDefault();
        if (items[0]) select(items[0].key);
        if (items[0] && typeof requestAnimationFrame !== 'undefined') {
          const firstKey = items[0].key;
          requestAnimationFrame(() => getTabButtons().find((el) => el.id === tabId(firstKey))?.focus());
        }
      } else if (ev.key === 'End') {
        ev.preventDefault();
        const last = items[items.length - 1];
        if (last) select(last.key);
        if (last && typeof requestAnimationFrame !== 'undefined') {
          const lastKey = last.key;
          requestAnimationFrame(() => getTabButtons().find((el) => el.id === tabId(lastKey))?.focus());
        }
      }
    };

    const tabBar = div(
      {
        class: 'ric-tabs__bar',
        'data-ricdom-role': UI_ROLE.tabsBar,
        'data-ricdom-tabs-id': tablistMarker,
        role: 'tablist',
      },
      items.map((item) => {
        const isActive = item.key === activeKey;
        return button(
          {
            class: `ric-tabs__tab${isActive ? ' ric-tabs__tab--active' : ''}`,
            'data-ricdom-role': UI_ROLE.tabsTab,
            id: tabId(item.key),
            role: 'tab',
            'aria-selected': isActive ? 'true' : 'false',
            'aria-controls': hasAnyPanel ? panelId : undefined,
            tabIndex: isActive ? 0 : -1,
            onclick: () => {
              if (item.key !== activeKey) select(item.key);
            },
            onkeydown: (ev: KeyboardEvent) => handleKeydown(ev, item.key),
          },
          now(item.label, host),
        );
      }),
    );

    const activeItem = items.find((it) => it.key === activeKey);
    const panel = hasAnyPanel
      ? div(
        {
          class: 'ric-tabs__panel',
          'data-ricdom-role': UI_ROLE.tabsPanel,
          id: panelId,
          role: 'tabpanel',
          'aria-labelledby': activeKey ? tabId(activeKey) : undefined,
          tabIndex: 0,
        },
        activeItem ? (now(activeItem.children, host) ?? []) : [],
      )
      : null;

    return div(
      { class: `ric-tabs${variant !== 'line' ? ` ric-tabs--${variant}` : ''}`, 'data-ricdom-role': UI_ROLE.tabs },
      tabBar,
      panel,
    );
  });

  return guard.expose(inst);
};
