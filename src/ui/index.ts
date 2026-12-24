// ricdom/ui — 公開エントリポイント
// 部品契約 + portal + テーマ + CSS 配布、状態を持たない部品 (control/layout/text) + bind* を提供する。
//
// IIFE ビルド (dist/ricdom-ui.iife.min.js) はここから globalName `ricdomUI` として
// まとめてグローバルに公開される (tsup.config.ts 参照)。コアのうち使う物 (component・createTag・styleToObject など) は
// ビルドのときに ui の束に取り込むので、ui のファイルがコアのファイルを読み込むことは無い。

// `version` export (v1→v2 パリティ一括監査 #3、2.0.0-alpha.14)。コア src/index.ts の
// version と同じ理由・同じ仕組み (__RICDOM_VERSION__、tsup.config.ts / src/env.d.ts 参照)。
// コアと ui は別々のファイルで配るので、同じ定数をここでも焼き込む (コアの export を re-export しない)。
// コアを読み込まないページでも、ricdomUI.version を使える。
export const version: string = typeof __RICDOM_VERSION__ === 'string' ? __RICDOM_VERSION__ : '0.0.0-dev';

export { applyTheme, createTheme, palettes } from './theme.js';
export type { ThemeName, ThemeProps, ThemeInstance } from './theme.js';

export { injectStyles } from './injectStyles.js';

export { uiButton } from './button.js';
export type { UiButtonProps, UiButtonVariant } from './button.js';

export { uiInput } from './input.js';
export type { UiInputProps } from './input.js';

// ── 状態を持たない部品 (control) ──
export { uiTextarea } from './textarea.js';
export type { UiTextareaProps, UiTextareaAutoResize } from './textarea.js';

export { uiCheckbox } from './checkbox.js';
export type { UiCheckboxProps } from './checkbox.js';

export { uiRadiobutton } from './radiobutton.js';
export type { UiRadiobuttonProps, UiRadiobuttonOption } from './radiobutton.js';

export { uiSelect } from './select.js';
export type { UiSelectProps, UiSelectOption } from './select.js';

export { uiRange } from './range.js';
export type { UiRangeProps } from './range.js';

export { uiColor } from './color.js';
export type { UiColorProps } from './color.js';

export { uiSeparator } from './separator.js';
export type { UiSeparatorProps } from './separator.js';

export { uiProgress } from './progress.js';
export type { UiProgressProps } from './progress.js';

export { uiText } from './text.js';
export type { UiTextProps, UiTextVariant } from './text.js';

export { uiIcon } from './icon.js';
export type { IconDescriptor, UiIconOptions } from './icon.js';

export { bindInput, bindTextarea, bindCheckbox, bindSelect, bindRange, bindRadiobutton, bindColor } from './bind.js';

// ── レイアウト ──
export { uiCol } from './col.js';
export type { UiColProps } from './col.js';

export { uiRow } from './row.js';
export type { UiRowProps } from './row.js';

export { uiGrid } from './grid.js';
export type { UiGridProps } from './grid.js';

export { uiPanel } from './panel.js';
export type { UiPanelProps, UiPanelLayout } from './panel.js';

// ── テキスト ──
export { uiMdPre } from './mdPre.js';
export type { UiMdPreProps, MdTransformText, MdTransformImageSrc } from './mdPre.js';

export { uiCodePre } from './codePre.js';
export type { UiCodePreProps } from './codePre.js';

export { createDialog } from './dialog.js';
export type { DialogProps, DialogInstance } from './dialog.js';

export { createMenu } from './menu.js';
export type { MenuProps, MenuInstance, OpenAtPoint } from './menu.js';

export { createToast } from './toast.js';
export type { ToastInstance, ToastProps, ToastShowOptions, ToastVariant } from './toast.js';

export { createUiTooltip } from './tooltip.js';
export type { TooltipProps, TooltipInstance, TooltipPlacement } from './tooltip.js';

// ── 状態を持つ部品 ──
export { createUiSplitter } from './splitter.js';
export type { SplitterProps, SplitterInstance, SplitterPlacement } from './splitter.js';

export { createUiScrollPane } from './scrollPane.js';
export type { ScrollPaneProps, ScrollPaneInstance, ScrollPaneFollow } from './scrollPane.js';

export { createUiCollapseBox } from './collapseBox.js';
export type { CollapseBoxProps, CollapseBoxInstance, CollapseBoxDirection } from './collapseBox.js';

export { createUiAccordion } from './accordion.js';
export type { AccordionProps, AccordionInstance, AccordionItem } from './accordion.js';

export { createUiTabs } from './tabs.js';
export type { TabsProps, TabsInstance, TabItem, TabsVariant } from './tabs.js';

export { createPopover } from './popover.js';
export type { PopoverProps, PopoverInstance } from './popover.js';

// ── パラメータ調整パネル ──
export { createUiTweakPanel } from './tweakPanel.js';
export type { TweakPanelProps, TweakPanelInstance, TweakKeyOverride, TweakKeys, TweakRowType } from './tweakPanel.js';

export type { Component, Host } from './internal/component.js';
