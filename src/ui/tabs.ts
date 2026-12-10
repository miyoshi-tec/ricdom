// ricdom/ui — createTabs (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/ui_tabs.js + bind_tabs.js) の移植。
//
// v1 との相違点:
//   - v1 の ui_tabs は状態を持たない純粋関数 (`bind_tabs` はその双方向バインド糖衣) だった。
//     v2 は、選ばれているタブをアプリが持つ (`value`) ことも、部品が持つこともできる。
//     状態を持ちうるため `app.use(createTabs())` で明示登録する (設計書 §3.4)。
//   - a11y を新規実装 (v1 未対応): `role="tablist"/"tab"/"tabpanel"`、`aria-selected`、
//     **roving tabindex** (アクティブなタブだけ `tabindex=0`、他は `-1`) +
//     矢印キー/Home/End でのタブ移動 (付録 E、automatic activation — フォーカス移動が
//     即アクティブ切り替えを兼ねる。v1 のクリック切り替えと同じ単純さを保つ選択、
//     最終報告に記載)。
//
// 使い方:
//   const tabs = app.use(createTabs());
//   部品が状態を持つ:   tabs({ items: [{ key:'a', label:'A', children:[...] }, ...] })
//   アプリが状態を持つ: tabs({ items, value: s.tab, onValueChange: (next) => { s.tab = next; } })

import type { RicNode } from '../types.js';
import { type AttachGuard, type Component, createAttachGuard, createPartValue } from './internal/component.js';
import { bakedDevMode, isDevMode, UI_ROLE } from './internal/pureHelpers.js';
import { button, div } from './internal/tags.js';

export interface TabItem {
  key: string;
  label: RicNode | RicNode[];
  children?: RicNode | RicNode[];
}

export type TabsVariant = 'line' | 'pill';

export interface TabsProps {
  items: TabItem[];
  /** 選ばれているタブの key。アプリが状態を持つときに渡す */
  value?: string;
  /** 最初に選んでおくタブの key (省略時は先頭)。選択は部品が持つ */
  defaultValue?: string;
  /** 利用者がタブを選んだときに呼ばれる */
  onValueChange?: (next: string) => void;
  variant?: TabsVariant;
}

export interface TabsInstance extends Component<TabsProps> {
  /** 表示しているタブの key */
  getValue(): string | null;
}

let nextTabsId = 0;

/**
 * タブ切り替えを作る。状態を持つため `app.use()` で登録する。
 *   const tabs = app.use(createTabs());
 *   tabs({ items: [{ key: 'a', label: 'A', children: [...] }] })
 */
export const createTabs: () => TabsInstance = (...args: unknown[]) => {
  const id = ++nextTabsId;
  const guard: AttachGuard = createAttachGuard('createTabs', { args });
  const value = createPartValue<string>(guard, '');

  let shownKey: string | null = null; // 直近に表示したタブ (getValue 用)
  const tablistMarker = `ricdom-tabs-${id}`;
  const tabId = (key: string): string => `ricdom-tabs-${id}-${encodeURIComponent(key)}-tab`;
  const panelId = `ricdom-tabs-${id}-panel`;

  const getTabButtons = (): HTMLElement[] => {
    if (typeof document === 'undefined') return [];
    const bar = document.querySelector(`[data-ricdom-tabs-id="${tablistMarker}"]`);
    return bar ? Array.from(bar.querySelectorAll<HTMLElement>(`[data-ricdom-role="${UI_ROLE.tabsTab}"]`)) : [];
  };

  const inst = guard.part<TabsInstance, TabsProps>((bakedDevMode ?? isDevMode()) && { items: 'items', value: 'string', defaultValue: 'string', onValueChange: 'function', variant: 'string' }, (props) => {
    const { items = [], variant = 'line' } = props;
    // パネル無しモード (2.0.0-alpha.2、v1 parity — セグメントコントロール用途)。
    // 全 item に children が無ければ tabpanel 自体を描かず、aria-controls も省略する。
    // 1 つでも children があれば (undefined でない item が 1 つでもあれば) 従来どおり。
    const hasAnyPanel = items.some((it) => it.children !== undefined);

    const select = (key: string): void => value.change(key);

    // 値が無い・items に無いときは先頭を出す (state が空でも壊れないため、v1 継承)
    const wanted = value.read(props.value, props.defaultValue ?? items[0]?.key, props.onValueChange);
    const activeKey = items.some((it) => it.key === wanted) ? wanted : (items[0]?.key ?? null);
    shownKey = activeKey;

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
          item.label,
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
        activeItem ? (activeItem.children ?? []) : [],
      )
      : null;

    return div(
      { class: `ric-tabs${variant !== 'line' ? ` ric-tabs--${variant}` : ''}`, 'data-ricdom-role': UI_ROLE.tabs },
      tabBar,
      panel,
    );
  });

  inst.getValue = (): string | null => shownKey;

  return inst;
};
