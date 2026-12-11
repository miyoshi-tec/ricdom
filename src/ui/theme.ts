// ricdom/ui — テーマ (設計書 §4)
//
// v1 (ric_ui/context.js の make_css_vars / create_theme / export_theme) を
// TypeScript + camelCase へ移植したもの。v1 との相違点:
//   - `make_css_vars(opts)` (文字列を返す) → `applyTheme(el, opts)` (el.style に直接当てる)。
//     v1 は create_ui_page がこの文字列を受け取って `.ric-page` 要素の style に代入していたが、
//     v2 には page コンポーネントが無いため、el への適用まで 1 関数で完結させる
//     (`:root` は使わない。同一ページ内で複数要素が別テーマを持てる、v1 踏襲)。
//   - density / fontSize は camelCase 化 (v1 は density / font_size)。
//   - v1 の `create_density` / `create_font_size` は当初最小移植スコープに含めなかったが、
//     パイロット第 9 号 (App-A) の報告を受け 2.0.0-alpha.10 で追加した (下記参照)。
//     `export_settings` も当初は対象外だったが、v1→v2 パリティ一括監査 #2 を受け
//     2.0.0-alpha.14 で `exportSettings` として追加した (下記参照)。
//   - **無効な theme/density/fontSize 名を console.warn する** (2.0.0-alpha.7)。v1 は
//     タイポ (例 `density: 'md'` — 正しくは comfortable/compact/tight) を黙って既定値に
//     落としており、consumer が誤設定に気づかないまま動いていた実例がある。挙動 (既定値
//     フォールバック) 自体は変えず、気づけるようにするだけ (`src/ui/focusWhen.ts` /
//     `src/ui/focusWhen.ts` と同じ dev-only warn の慣例に揃える — `ricdom/ui` はコアへの
//     実行時依存ゼロなので、コアの `isDevMode` を import せず `internal/pureHelpers.ts` に
//     複製されたものを使う)。

import { bakedDevMode, isDevMode } from './internal/pureHelpers.js';

export type ThemeName = 'light' | 'dark' | 'teal' | 'cyber' | 'aqua' | 'glass' | 'glass-dark';
export type DensityName = 'comfortable' | 'compact' | 'tight';
export type FontSizeName = 'sm' | 'md' | 'lg';

/** CSS カスタムプロパティのキー (`--ric-*`) → 値、または `color-scheme` の素の値 */
export type ThemeVars = Record<string, string>;

export interface ApplyThemeOptions {
  theme?: ThemeName | ThemeVars;
  density?: DensityName | ThemeVars;
  fontSize?: FontSizeName | ThemeVars;
}

// ── theme → 色変数 (v1 ric_ui/context.js の COLOR_VARS_* をそのまま移植) ──

const COLOR_VARS_LIGHT: ThemeVars = {
  '--ric-color-fg': '#111827',
  '--ric-color-fg-muted': '#6b7280',
  '--ric-color-bg': '#f9fafb',
  // フローティング/コンテナ面 (.ric-panel/.ric-tweak) の背景トークン (2.0.0-alpha.20、
  // App-D #16 で発覚した「透明ウィンドウ recipe が panel の見た目まで消す」バグの
  // 修正、詳細は cssTemplates.ts の PANEL_CSS/TWEAK_CSS 直前のコメント参照)。既存 5 テーマ
  // は `--ric-color-bg` と完全に同じ値 (リテラルコピー) にして見た目を一切変えない。
  '--ric-panel-bg': '#f9fafb',
  '--ric-color-control': '#ffffff',
  '--ric-color-border': '#e5e7eb',
  '--ric-color-accent': '#2563eb',
  '--ric-color-accent-fg': '#ffffff',
  '--ric-tooltip-bg': '#1f2937',
  '--ric-tooltip-fg': '#f9fafb',
  '--ric-code-bg': '#f6f8fa',
  '--ric-code-fg': '#24292f',
  // --ric-popup-bg/--ric-popup-blur/--ric-panel-shadow (2.0.0-alpha.21、App-B 報告 #6):
  // 以前は cyber/aqua/glass/glass-dark だけが明示していたため、cyber → dark のように
  // これらのキーを持たないテーマへ同一要素上で切り替えると、cyber の値が inline style に
  // 残ったまま (applyTheme は新テーマが持たないキーを削除していなかった) だった。
  // ここではリテラル値を --ric-color-bg/--ric-shadow と完全に同じにして、CSS 側の
  // フォールバック (`var(--ric-popup-bg, var(--ric-color-bg))` 等、cssTemplates.ts) が
  // 今まで解決していた値と 1px も変えない (見た目不変の回帰ガード)。
  '--ric-popup-bg': '#f9fafb',
  '--ric-popup-blur': 'none',
  '--ric-panel-shadow': '0 4px 16px rgba(0,0,0,0.10)',
  '--ric-shadow': '0 4px 16px rgba(0,0,0,0.10)',
  '--ric-radius': '8px',
  // フローティング面 (dialog/popup/toast/tooltip/panel 等) の backdrop-filter 用トークン
  // (2.0.0-alpha.18、glass/glass-dark 新設に伴う追加)。glass 系以外は 'none' を明示して
  // トークン集合を全テーマで揃える (exportTheme の往復・トークン網羅テストの対象にするため)。
  '--ric-surface-blur': 'none',
  // ricdom/md-editor (opt-in サブパス) のトークン。VS Code の light テーマに寄せた配色。
  '--ric-md-heading': '#1f5fbf',
  '--ric-md-emphasis': '#b45309',
  '--ric-md-link': '#2563eb',
  '--ric-md-url': '#6b7280',
  '--ric-md-code-bg': 'rgba(0,0,0,0.06)',
  '--ric-md-quote': '#6b7280',
  '--ric-md-marker': '#6b7280',
  '--ric-md-meta': '#6b7280',
  'color-scheme': 'light',
  // データマーカー、CSS では一切参照しない (2.0.0-alpha.19、詳細は下の解説コメント参照)。
  '--ric-theme': 'light',
};

const COLOR_VARS_DARK: ThemeVars = {
  '--ric-color-fg': '#e5e7eb',
  '--ric-color-fg-muted': '#9ca3af',
  '--ric-color-bg': '#111318',
  '--ric-panel-bg': '#111318',
  '--ric-color-control': '#1a1d24',
  '--ric-color-border': '#2a2f3a',
  '--ric-color-accent': '#60a5fa',
  '--ric-color-accent-fg': '#0f1115',
  '--ric-tooltip-bg': '#374151',
  '--ric-tooltip-fg': '#f9fafb',
  '--ric-code-bg': '#374151',
  '--ric-code-fg': '#f9fafb',
  // 2.0.0-alpha.21、App-B 報告 #6 (COLOR_VARS_LIGHT の同名コメント参照)。
  '--ric-popup-bg': '#111318',
  '--ric-popup-blur': 'none',
  '--ric-panel-shadow': '0 4px 24px rgba(0,0,0,0.50)',
  '--ric-shadow': '0 4px 24px rgba(0,0,0,0.50)',
  '--ric-radius': '8px',
  '--ric-surface-blur': 'none',
  '--ric-md-heading': '#8ab4f8',
  '--ric-md-emphasis': '#f59e0b',
  '--ric-md-link': '#60a5fa',
  '--ric-md-url': '#9ca3af',
  '--ric-md-code-bg': 'rgba(255,255,255,0.08)',
  '--ric-md-quote': '#9ca3af',
  '--ric-md-marker': '#9ca3af',
  '--ric-md-meta': '#9ca3af',
  'color-scheme': 'dark',
  '--ric-theme': 'dark',
};

const COLOR_VARS_TEAL: ThemeVars = {
  '--ric-color-fg': '#0d2b24',
  '--ric-color-fg-muted': '#46605a',
  '--ric-color-bg': 'linear-gradient(135deg, #e6f9f0 0%, #f2f9f7 40%, #fef3c7 70%, #fce7f3 100%)',
  '--ric-panel-bg': 'linear-gradient(135deg, #e6f9f0 0%, #f2f9f7 40%, #fef3c7 70%, #fce7f3 100%)',
  '--ric-color-control': 'rgba(255,255,255,0.9)',
  '--ric-color-border': '#c5ddd8',
  '--ric-color-accent': '#007f6d',
  '--ric-color-accent-fg': '#ffffff',
  '--ric-tooltip-bg': '#0d2b24',
  '--ric-tooltip-fg': '#f0fdf9',
  '--ric-code-bg': '#e6f2ef',
  '--ric-code-fg': '#0d2b24',
  // 2.0.0-alpha.21、App-B 報告 #6 (COLOR_VARS_LIGHT の同名コメント参照)。teal は
  // --ric-color-bg がグラデーションなので、そのリテラルをそのままコピーする。
  '--ric-popup-bg': 'linear-gradient(135deg, #e6f9f0 0%, #f2f9f7 40%, #fef3c7 70%, #fce7f3 100%)',
  '--ric-popup-blur': 'none',
  '--ric-panel-shadow': '0 4px 16px rgba(0,60,50,0.12)',
  '--ric-shadow': '0 4px 16px rgba(0,60,50,0.12)',
  '--ric-radius': '8px',
  '--ric-surface-blur': 'none',
  '--ric-md-heading': '#1d6fa5',
  '--ric-md-emphasis': '#c2410c',
  '--ric-md-link': '#007f6d',
  '--ric-md-url': '#46605a',
  '--ric-md-code-bg': 'rgba(0,0,0,0.06)',
  '--ric-md-quote': '#46605a',
  '--ric-md-marker': '#46605a',
  '--ric-md-meta': '#46605a',
  'color-scheme': 'light',
  '--ric-theme': 'teal',
};

const COLOR_VARS_CYBER: ThemeVars = {
  '--ric-color-fg': '#e2e8f0',
  '--ric-color-fg-muted': '#7aa8c8',
  '--ric-color-bg':
    'radial-gradient(ellipse at top left,#5500aa 0%,transparent 50%),radial-gradient(ellipse at top right,#007799 0%,transparent 50%),radial-gradient(ellipse at bottom left,#660033 0%,transparent 50%),radial-gradient(ellipse at bottom right,#003388 0%,transparent 50%),#04070f',
  '--ric-panel-bg':
    'radial-gradient(ellipse at top left,#5500aa 0%,transparent 50%),radial-gradient(ellipse at top right,#007799 0%,transparent 50%),radial-gradient(ellipse at bottom left,#660033 0%,transparent 50%),radial-gradient(ellipse at bottom right,#003388 0%,transparent 50%),#04070f',
  '--ric-color-control': 'rgba(10,18,40,0.5)',
  '--ric-color-border': 'rgba(80,200,255,0.65)',
  '--ric-color-accent': '#38bdf8',
  '--ric-color-accent-fg': '#04070f',
  '--ric-tooltip-bg': 'rgba(4,7,15,0.92)',
  '--ric-tooltip-fg': '#38bdf8',
  '--ric-code-bg': 'rgba(4,7,15,0.92)',
  '--ric-code-fg': '#38bdf8',
  '--ric-popup-bg': 'rgba(10,18,40,0.4)',
  '--ric-popup-blur': 'blur(10px)',
  '--ric-surface-blur': 'none',
  '--ric-panel-shadow': 'inset 0 1px 0 rgba(255,255,255,0.15), inset 0 0 0 1px rgba(80,200,255,0.5)',
  '--ric-radius': '0px',
  '--ric-shadow': '0 0 20px rgba(0,200,255,0.25), inset 0 1px 0 rgba(80,200,255,0.15)',
  '--ric-duration': '80ms',
  '--ric-easing': 'linear',
  '--ric-md-heading': '#7dd3fc',
  '--ric-md-emphasis': '#fb923c',
  '--ric-md-link': '#38bdf8',
  '--ric-md-url': '#7aa8c8',
  '--ric-md-code-bg': 'rgba(255,255,255,0.08)',
  '--ric-md-quote': '#7aa8c8',
  '--ric-md-marker': '#7aa8c8',
  '--ric-md-meta': '#7aa8c8',
  'color-scheme': 'dark',
  '--ric-theme': 'cyber',
};

const COLOR_VARS_AQUA: ThemeVars = {
  '--ric-color-fg': '#1a2c3c',
  '--ric-color-fg-muted': '#5c7a8a',
  '--ric-color-bg':
    'radial-gradient(ellipse at top left,#c0e8f8 0%,transparent 55%),radial-gradient(ellipse at top right,#a0d4f0 0%,transparent 55%),radial-gradient(ellipse at bottom left,#7ab8e8 0%,transparent 55%),radial-gradient(ellipse at bottom right,#90c8e0 0%,transparent 55%),#a0d8f0',
  '--ric-panel-bg':
    'radial-gradient(ellipse at top left,#c0e8f8 0%,transparent 55%),radial-gradient(ellipse at top right,#a0d4f0 0%,transparent 55%),radial-gradient(ellipse at bottom left,#7ab8e8 0%,transparent 55%),radial-gradient(ellipse at bottom right,#90c8e0 0%,transparent 55%),#a0d8f0',
  '--ric-color-control': 'rgba(255,255,255,0.5)',
  '--ric-color-border': 'rgba(100,170,210,0.35)',
  '--ric-color-accent': '#0284c7',
  '--ric-color-accent-fg': '#ffffff',
  '--ric-tooltip-bg': 'rgba(20,45,70,0.92)',
  '--ric-tooltip-fg': '#f0f8ff',
  '--ric-code-bg': 'rgba(255,255,255,0.55)',
  '--ric-code-fg': '#1a2c3c',
  '--ric-popup-bg': 'rgba(255,255,255,0.4)',
  '--ric-popup-blur': 'blur(10px)',
  '--ric-surface-blur': 'none',
  '--ric-panel-shadow': '0 8px 32px rgba(20,80,140,0.08), inset 0 1px 0 rgba(255,255,255,0.75)',
  '--ric-radius': '20px',
  '--ric-shadow': '0 4px 20px rgba(20,80,140,0.12), inset 0 1px 0 rgba(255,255,255,0.60)',
  '--ric-duration': '600ms',
  '--ric-easing':
    'linear(0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.069, 1.099 24.3%, 1.105 26%, 1.096 27.9%, 1.053 32.8%, 1.019 38.1%, 0.999 44.2%, 0.995 51.9%, 1.0 62.6%, 1.001 99.9%)',
  '--ric-md-heading': '#0b4f7a',
  '--ric-md-emphasis': '#c2410c',
  '--ric-md-link': '#0284c7',
  '--ric-md-url': '#5c7a8a',
  '--ric-md-code-bg': 'rgba(0,0,0,0.06)',
  '--ric-md-quote': '#5c7a8a',
  '--ric-md-marker': '#5c7a8a',
  '--ric-md-meta': '#5c7a8a',
  'color-scheme': 'light',
  '--ric-theme': 'aqua',
};

// glass / glass-dark (2.0.0-alpha.18、フロストガラス／Windows 11 Acrylic／iOS 半透明風テーマ、
// ユーザー決定 2026-09-17)。動機は「デスクトップの背景が透けて見える透明ウィンドウの
// Electron アプリで見栄えがする UI」— `--ric-color-bg` に組み込みの壁紙風グラデーションを
// 持たせているのはプレーンなブラウザでも単体で様になるようにするため (consumer は
// Electron 側で `--ric-color-bg: transparent` に上書きする、docs/TUTORIAL.md §6 参照)。
// 新設トークン `--ric-surface-blur` はフローティング面 (dialog/popup/dropdown/toast/
// tooltip/panel/tweak) にかける backdrop-filter の実体 (cssTemplates.ts)。
// **`--ric-popup-blur` にも同じ値を "リテラルで" 重複代入する** (var() 経由にしない) —
// exportTheme はインラインスタイルの生値をそのまま読み出すだけなので、var() 参照だと
// ラウンドトリップ後に別要素へ当てたときに `--ric-surface-blur` 側が無いと解決できない
// (2 つの独立したカスタムプロパティとして両方を持たせるのが正しい、既存の cyber/aqua が
// --ric-popup-blur を独自に明示しているのと同じ形)。
const COLOR_VARS_GLASS: ThemeVars = {
  '--ric-color-fg': '#111827',
  '--ric-color-fg-muted': '#4b5563',
  '--ric-color-bg': 'linear-gradient(135deg, #dbeafe 0%, #fce7f3 45%, #d1fae5 100%)',
  // `--ric-color-bg` とは独立した値 (2.0.0-alpha.20、App-D #16)。Electron 透明ウィンドウ
  // recipe (TUTORIAL.md §6) は `--ric-color-bg` だけを 'transparent' に上書きするが、
  // .ric-panel/.ric-tweak はこのトークンを読むため、ページ背景を透明にしても panel の
  // 表面 (surface) は rgba(255,255,255,0.55) の半透明白のまま残る — デスクトップの上に
  // すりガラスの panel が浮く、これが本来の glass の見た目。
  // 0.45 → 0.55 (2.0.0-alpha.22、App-D 追報 2): 最悪ケース (黒背景) で本文文字
  // (--ric-color-fg #111827) とのコントラストが 3.73:1 で AA (4.5:1) 未達だったのを修正
  // (--ric-popup-bg も同じ理由・同じ値、下記参照)。詳細は docs/SPEC.md §8 のコントラスト表。
  '--ric-panel-bg': 'rgba(255,255,255,0.55)',
  '--ric-color-control': 'rgba(255,255,255,0.55)',
  '--ric-color-border': 'rgba(255,255,255,0.6)',
  '--ric-color-accent': '#2563eb',
  '--ric-color-accent-fg': '#ffffff',
  '--ric-tooltip-bg': 'rgba(17,24,39,0.75)',
  '--ric-tooltip-fg': '#f9fafb',
  '--ric-code-bg': 'rgba(255,255,255,0.55)',
  '--ric-code-fg': '#111827',
  // 0.5 → 0.55 (2.0.0-alpha.22、--ric-panel-bg の同名コメント参照)。
  '--ric-popup-bg': 'rgba(255,255,255,0.55)',
  '--ric-popup-blur': 'blur(24px) saturate(160%)',
  '--ric-surface-blur': 'blur(24px) saturate(160%)',
  // ガラスの縁を表現するソフトな外側シャドウ + 内側ハイライト。
  '--ric-shadow': '0 8px 32px rgba(31,41,55,0.18), inset 0 1px 0 rgba(255,255,255,0.6)',
  // --ric-panel-shadow (2.0.0-alpha.21、App-B 報告 #6): cyber/aqua は既に独自の値を
  // 明示していたが glass/glass-dark は欠けていた (トークン集合の穴)。--ric-shadow と
  // 同じリテラルにして見た目は変えない (フォールバック var(--ric-panel-shadow,
  // var(--ric-shadow)) が今まで解決していた値と同じ)。
  '--ric-panel-shadow': '0 8px 32px rgba(31,41,55,0.18), inset 0 1px 0 rgba(255,255,255,0.6)',
  '--ric-radius': '12px',
  '--ric-md-heading': '#1f5fbf',
  '--ric-md-emphasis': '#b45309',
  '--ric-md-link': '#2563eb',
  '--ric-md-url': '#4b5563',
  '--ric-md-code-bg': 'rgba(255,255,255,0.35)',
  '--ric-md-quote': '#4b5563',
  '--ric-md-marker': '#4b5563',
  '--ric-md-meta': '#4b5563',
  'color-scheme': 'light',
  '--ric-theme': 'glass',
};

const COLOR_VARS_GLASS_DARK: ThemeVars = {
  '--ric-color-fg': '#f1f5f9',
  '--ric-color-fg-muted': '#94a3b8',
  '--ric-color-bg': 'linear-gradient(135deg, #0f172a 0%, #312e81 50%, #134e4a 100%)',
  // COLOR_VARS_GLASS の --ric-panel-bg 直前のコメント参照 (2.0.0-alpha.20、App-D #16)。
  // 0.5 → 0.72 (2.0.0-alpha.22、App-D 追報 2): 最悪ケース (白背景) で本文文字
  // (--ric-color-fg #f1f5f9) とのコントラストが 3.1:1 で AA (4.5:1) 未達だった実測報告を
  // 受けて引き上げ (新値で 6.5:1)。RGB (15,23,42) 自体は変えていない。詳細は
  // docs/SPEC.md §8 のコントラスト表。
  '--ric-panel-bg': 'rgba(15,23,42,0.72)',
  // 0.45 → 0.65 (2.0.0-alpha.22、--ric-panel-bg の同名コメント参照。旧値は 2.68:1)。
  '--ric-color-control': 'rgba(15,23,42,0.65)',
  '--ric-color-border': 'rgba(255,255,255,0.18)',
  '--ric-color-accent': '#60a5fa',
  '--ric-color-accent-fg': '#0f172a',
  '--ric-tooltip-bg': 'rgba(15,23,42,0.85)',
  '--ric-tooltip-fg': '#f1f5f9',
  '--ric-code-bg': 'rgba(15,23,42,0.55)',
  '--ric-code-fg': '#f1f5f9',
  // 0.5 → 0.80 (2.0.0-alpha.22、--ric-panel-bg の同名コメント参照。旧値は 3.1:1)。
  '--ric-popup-bg': 'rgba(15,23,42,0.80)',
  '--ric-popup-blur': 'blur(24px) saturate(140%)',
  '--ric-surface-blur': 'blur(24px) saturate(140%)',
  '--ric-shadow': '0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)',
  // 2.0.0-alpha.21、App-B 報告 #6 (COLOR_VARS_GLASS の同名コメント参照)。
  '--ric-panel-shadow': '0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)',
  '--ric-radius': '12px',
  '--ric-md-heading': '#93c5fd',
  '--ric-md-emphasis': '#fbbf24',
  '--ric-md-link': '#60a5fa',
  '--ric-md-url': '#94a3b8',
  '--ric-md-code-bg': 'rgba(255,255,255,0.08)',
  '--ric-md-quote': '#94a3b8',
  '--ric-md-marker': '#94a3b8',
  '--ric-md-meta': '#94a3b8',
  'color-scheme': 'dark',
  '--ric-theme': 'glass-dark',
};

// prefers-reduced-transparency で glass/glass-dark に上書きするオパーク (不透明) セット
// (2.0.0-alpha.18)。テーマ変数は applyTheme が inline style として当てるため、CSS 側の
// `@media (prefers-reduced-transparency: reduce)` では上書きできない — 呼び出し時点で
// 判定し、該当すればこのセットをベースのテーマ変数にマージしてから適用する
// (下の `prefersReducedTransparency`/`applyTheme` 参照)。
// **マージ順は「ベース → consumer の overrides → このセット」** (Object.assign を vars に
// 対して後段で適用する、applyTheme 参照)。アクセシビリティ設定が最終的に勝つ必要がある
// ため。ただし **このセットに `--ric-color-bg` は含めない** — Electron の透明ウィンドウ
// recipe (`createTheme('glass', { '--ric-color-bg': 'transparent' })`、TUTORIAL.md §6) が
// consumer の意図した透明背景を保ったまま reduced-transparency に対応できるようにするため
// (不透明化したいのはフローティング面の blur とコントロールの背景であって、consumer が
// 明示的に選んだページ背景ではない)。
const GLASS_REDUCED_TRANSPARENCY: Record<'glass' | 'glass-dark', ThemeVars> = {
  glass: {
    '--ric-surface-blur': 'none',
    '--ric-popup-blur': 'none',
    '--ric-color-control': '#f1f5f9',
    '--ric-popup-bg': '#ffffff',
    '--ric-color-border': '#cbd5e1',
    // .ric-panel/.ric-tweak も他のフローティング面と同じくオパーク化する (2.0.0-alpha.20)。
    // --ric-color-control の reduced 値 (#f1f5f9) と揃える — どちらも「不透明なコントロール面」
    // という同じ役割の色なので、別の色を新設せず既存の判断を再利用する。
    '--ric-panel-bg': '#f1f5f9',
  },
  'glass-dark': {
    '--ric-surface-blur': 'none',
    '--ric-popup-blur': 'none',
    '--ric-color-control': '#1e293b',
    '--ric-popup-bg': '#0f172a',
    '--ric-color-border': '#334155',
    '--ric-panel-bg': '#1e293b',
  },
};

// ── density → 寸法変数 ──

const SIZE_VARS_COMFORTABLE: ThemeVars = { '--ric-gap': '6px', '--ric-pad-x': '14px', '--ric-pad-y': '8px', '--ric-control-h': '36px' };
const SIZE_VARS_COMPACT: ThemeVars = { '--ric-gap': '4px', '--ric-pad-x': '10px', '--ric-pad-y': '4px', '--ric-control-h': '28px' };
const SIZE_VARS_TIGHT: ThemeVars = { '--ric-gap': '1px', '--ric-pad-x': '6px', '--ric-pad-y': '1px', '--ric-control-h': '22px' };

// ── fontSize → ベースフォントサイズ ──

const FONT_VARS_SM: ThemeVars = { '--ric-font-size': '12px' };
const FONT_VARS_MD: ThemeVars = { '--ric-font-size': '14px' };
const FONT_VARS_LG: ThemeVars = { '--ric-font-size': '16px' };

// 有効な名前一覧 (無効値検知 + warn メッセージ組み立ての両方に使う、2.0.0-alpha.7)。
const THEME_NAMES: readonly ThemeName[] = ['light', 'dark', 'teal', 'cyber', 'aqua', 'glass', 'glass-dark'];
const DENSITY_NAMES: readonly DensityName[] = ['comfortable', 'compact', 'tight'];
const FONT_SIZE_NAMES: readonly FontSizeName[] = ['sm', 'md', 'lg'];

// 2.0.0-alpha.7 で追加。
/**
 * 無効な theme/density/fontSize の文字列値を検知して console.warn する
 * (dev ビルドのみ — focusWhen と同じ慣例)。object (ThemeVars)
 * や既知の名前、`undefined` (= 省略。既定値を使う正常系) は対象外。
 */
const warnIfInvalidName = <T extends string>(kind: string, value: T | ThemeVars | undefined, validNames: readonly T[], fallbackLabel: string): void => {
  if (value === undefined || typeof value === 'object') return;
  if ((validNames as readonly string[]).includes(value)) return;
  // `!isDevMode()` ではなく `!(bakedDevMode ?? isDevMode())` (定数を `??` の左) にする理由は
  // internal/pureHelpers.ts の bakedDevMode 定義直前のコメント参照。production IIFE では
  // `!(false ?? …)` → `true` に畳み込まれて無条件 return になり、続く console.warn が
  // 到達不能コードとして dead-code elimination される。
  if (!(bakedDevMode ?? isDevMode())) return;
  console.warn(`ricdom: applyTheme: ${kind} "${value}" is not valid (valid: ${validNames.join(' / ')}). The default ${fallbackLabel} is used.`);
};

const resolveColorVars = (theme: ThemeName | ThemeVars | undefined): ThemeVars => {
  if (theme && typeof theme === 'object') return theme;
  warnIfInvalidName('theme', theme, THEME_NAMES, 'light');
  return theme === 'dark'
    ? COLOR_VARS_DARK
    : theme === 'teal'
      ? COLOR_VARS_TEAL
      : theme === 'cyber'
        ? COLOR_VARS_CYBER
        : theme === 'aqua'
          ? COLOR_VARS_AQUA
          : theme === 'glass'
            ? COLOR_VARS_GLASS
            : theme === 'glass-dark'
              ? COLOR_VARS_GLASS_DARK
              : COLOR_VARS_LIGHT;
};

// prefers-reduced-transparency の判定 (2.0.0-alpha.18)。matchMedia が無い環境 (jsdom 等) や
// 例外を投げる環境では「reduce ではない」として扱う (判定不能なら透明のまま = 見た目が
// 変わらない側にフォールバックする。silent failure を増やさない方針はコアの isDevMode と同じ)。
// **一発勝負であることに注意**: ここで読むのは applyTheme が呼ばれた瞬間の設定値であり、
// 以後の設定変更を継続監視するものではない。ライブ追従が要る consumer は
// `matchMedia('(prefers-reduced-transparency: reduce)').addEventListener('change', ...)`
// を自前で張り、変化のたびに applyTheme を呼び直す (docs/TUTORIAL.md §6 にスニペットあり)。
const prefersReducedTransparency = (): boolean => {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
  } catch {
    return false;
  }
};

const resolveSizeVars = (density: DensityName | ThemeVars | undefined): ThemeVars => {
  if (density && typeof density === 'object') return density;
  warnIfInvalidName('density', density, DENSITY_NAMES, 'comfortable');
  return density === 'tight' ? SIZE_VARS_TIGHT : density === 'compact' ? SIZE_VARS_COMPACT : SIZE_VARS_COMFORTABLE;
};

const resolveFontVars = (fontSize: FontSizeName | ThemeVars | undefined): ThemeVars => {
  if (fontSize && typeof fontSize === 'object') return fontSize;
  warnIfInvalidName('fontSize', fontSize, FONT_SIZE_NAMES, 'md');
  return fontSize === 'sm' ? FONT_VARS_SM : fontSize === 'lg' ? FONT_VARS_LG : FONT_VARS_MD;
};

// v1 の make_css_vars 本体 (文字列化する直前の object 表現) に当たる。
/**
 * theme/density/fontSize から実際に適用する CSS 変数一式 (object) を計算する。
 */
const computeThemeVars = ({ theme, density, fontSize }: ApplyThemeOptions): ThemeVars => {
  const color = resolveColorVars(theme);
  const size = resolveSizeVars(density);
  const font = resolveFontVars(fontSize);
  const vars: ThemeVars = { ...size, ...font, ...color };

  if (!vars['--ric-color-fg-muted']) vars['--ric-color-fg-muted'] = 'color-mix(in srgb, var(--ric-color-fg) 50%, transparent)';
  if (!vars['--ric-color-border']) vars['--ric-color-border'] = 'color-mix(in srgb, var(--ric-color-fg) 15%, transparent)';
  if (!vars['--ric-scrollbar-thumb']) vars['--ric-scrollbar-thumb'] = 'color-mix(in srgb, var(--ric-color-fg) 30%, transparent)';
  if (!vars['--ric-scrollbar-thumb-hover']) vars['--ric-scrollbar-thumb-hover'] = 'color-mix(in srgb, var(--ric-color-fg) 50%, transparent)';
  if (!vars['--ric-gap-md']) vars['--ric-gap-md'] = 'calc(var(--ric-gap) * 2)';
  if (!vars['--ric-duration']) vars['--ric-duration'] = '200ms';
  if (!vars['--ric-easing']) vars['--ric-easing'] = 'ease';
  return vars;
};

// v1 の make_css_vars 後継 (`:root` を使わないのは設計書 §4)。`color-scheme` の設定は
// v1 v0.4.2 由来。
// `data-ricdom-theme` 属性は設計書 §13 で確定した方式: v1 はページ全体のスクロールバー既定
// スタイルを `.ric-page, .ric-page *` に適用していたが、v2 に page 部品が無いため、この属性を
// CSS 側のスコープ用マーカーとして使う (cssTemplates.ts 参照)。el 自身に background/color を
// 塗る規則は #11、2.0.0-alpha.3 (v1 の create_ui_page が `.ric-page` に塗っていたパリティ)。
// 属性値は 2.0.0-alpha.19 まではキー ("") 固定だった (自前パレットで空文字列になるのはその名残)。
/**
 * 要素にテーマ CSS 変数 (`--ric-*` + `color-scheme`) を inline style として当てる
 * (`:root` は使わない — 同一ページ内で複数要素が別テーマを持てる)。
 * `color-scheme` を設定するので、要素の子孫にあるネイティブ部品
 * (スクロールバー・select・checkbox・日付ピッカー等) も自動でライト/ダークに追従する。
 *
 * `data-ricdom-theme` 属性を el に付与する。この属性は CSS 側
 * (`[data-ricdom-theme]`/`[data-ricdom-theme] *`) のスコープ用マーカーで、スクロールバーの
 * 既定スタイルがこれを使う。同じ属性を使い、el 自身にも `background`/`color` を塗る規則が
 * ricdom-ui.css 側にある (この関数自体は CSS 変数を当てるだけで、実際に塗るのは CSS 側の
 * `[data-ricdom-theme]` 規則)。
 *
 * **属性値は解決したテーマ名**。`--ric-theme` マーカー変数 (各 COLOR_VARS_* が持つ、
 * CSS からは一切参照されないデータ専用トークン) の値をそのまま使う。`theme` を bundled 名の
 * 文字列で渡した場合はもちろん、`createTheme(base, overrides)` の戻り値 (base の
 * COLOR_VARS_* を spread しているので `--ric-theme` を自動的に引き継ぐ) を渡した場合も
 * 同じく解決される — consumer が完全な自前パレット (ThemeVars を直書き、`--ric-theme` を
 * 持たない) を渡した場合のみ、空文字列になる。CSS 側 (`[data-ricdom-theme]`) は属性の
 * 「有無」で一致するセレクタなので、値があっても THEME_PAINT_CSS/SCROLLBAR_CSS の挙動は
 * 変わらない — consumer は `[data-ricdom-theme="dark"]` のように値でも分岐できる
 * (SPEC §8 参照)。
 */
export const applyTheme = (el: Element, opts: ApplyThemeOptions = {}): void => {
  if (!el || typeof (el as HTMLElement).style === 'undefined') {
    console.error('ricdom: the first argument of applyTheme must be a DOM element.');
    return;
  }
  const vars = computeThemeVars(opts);
  // 解決したテーマ名 (`--ric-theme` マーカー、2.0.0-alpha.19)。bundled 名の文字列で
  // 指定した場合も `createTheme(base, overrides)` の戻り値を渡した場合も、ベースの
  // COLOR_VARS_* から継承されてここに現れる。--ric-theme を持たない ThemeVars (自前の
  // フルカスタムパレット) では undefined → '' にフォールバックする (従来どおりの挙動)。
  const resolvedThemeName = typeof vars['--ric-theme'] === 'string' ? vars['--ric-theme'] : '';
  // glass/glass-dark の prefers-reduced-transparency 上書きは「解決結果が glass/glass-dark
  // かどうか」で判定する (2.0.0-alpha.19 で `--ric-theme` マーカーをキーに変更)。
  // 変更前は opts.theme が文字列リテラル 'glass'/'glass-dark' のときしか発動せず、
  // `createTheme('glass', { '--ric-color-bg': 'transparent' })` の戻り値 (= TUTORIAL.md §6
  // が案内する Electron 向け公式 recipe そのもの) を渡すと reduced-transparency 対応が
  // 抜け落ちる実害があった (統括がアナウンス文書執筆中に発見)。`--ric-theme` はこの
  // ThemeVars にも `createTheme` の spread で自動的に乗っているため、判定を「文字列か
  // どうか」ではなく「解決したテーマ名が何か」に変えるだけで両方のケースを一律に拾える。
  if ((resolvedThemeName === 'glass' || resolvedThemeName === 'glass-dark') && prefersReducedTransparency()) {
    Object.assign(vars, GLASS_REDUCED_TRANSPARENCY[resolvedThemeName]);
  }
  const style = (el as HTMLElement).style;
  // applyTheme は el の inline `--ric-*` カスタムプロパティを「所有」する (2.0.0-alpha.21、
  // App-B 報告 #6、SPEC §8 に FACT 明記)。同一要素に applyTheme を複数回呼んでテーマを
  // 切り替えたとき、前のテーマだけが持っていたキー (例: cyber の --ric-popup-bg) が新しい
  // テーマ (例: dark) の vars に含まれなければ、新規 setProperty では上書きされずに inline
  // style に残ってしまう (すべてのパレットがキー集合を揃えた 2.0.0-alpha.21 の今も、
  // consumer 自前の ThemeVars や `--ric-my-extra` のような独自キーでは依然起こり得る)。
  // そのため新しい vars に無い既存の `--ric-*` インラインプロパティを先に洗い出しておき、
  // 新しい値を設定したあとに削除する (先に消すと新テーマのキーまで誤って集めてしまう
  // 心配は無いが、setProperty 後に消すことで「新旧どちらの値だったか」の判定が終わった
  // 状態で安全に片付けられる)。`--ric-*` 以外のインラインプロパティ (consumer が独自に
  // 設定した `--app-x` や `width` 等) には一切触れない。
  const staleKeys: string[] = [];
  for (let i = 0; i < style.length; i++) {
    const key = style.item(i);
    if (key && key.startsWith('--ric-') && !(key in vars)) staleKeys.push(key);
  }
  // vars のキーは常に `--ric-*` か `color-scheme` のいずれか (COLOR_VARS_*/SIZE_VARS_*/
  // FONT_VARS_* の定義・createTheme の overrides とも同じ形)。setProperty はどちらの
  // 形にも使える (CSS カスタムプロパティ / 通常プロパティ)。`--ric-theme` もこの一括
  // ループで el.style に書かれる (CSS からは参照されないデータマーカーなので実害は無い)。
  for (const [key, val] of Object.entries(vars)) style.setProperty(key, val);
  for (const key of staleKeys) style.removeProperty(key);
  // 属性は、変わったときだけ書く。setAttribute は同じ値でも「書いた」ことになる (MutationObserver に届く)。
  // テーマが state にあるときは render の中で毎回呼ぶので (設計書 §71.3)、同じ指定なら要素に何も書かない
  // ようにしておく (style.setProperty は、値が同じならブラウザが何もしない。Chromium で実測)。
  if (el.getAttribute('data-ricdom-theme') !== resolvedThemeName) el.setAttribute('data-ricdom-theme', resolvedThemeName);
};

// v1 の create_theme 継承。
/**
 * ベーステーマに部分上書きしたカスタムテーマオブジェクトを返す。
 *   const myTheme = createTheme('teal', { '--ric-color-accent': '#e91e8c' });
 *   applyTheme(el, { theme: myTheme });
 */
export const createTheme = (base: ThemeName | ThemeVars = 'light', overrides: ThemeVars = {}): ThemeVars => ({
  ...resolveColorVars(base),
  ...overrides,
});

// v1 `ric_ui/context.js` の `create_density(base='comfortable', overrides={})` 継承
// (パイロット第 9 号 = App-A からの報告、2.0.0-alpha.10)。v1 のこの関数は値をそのまま返す
// 純粋関数で、consumer (RicUI デザイナ) はプリセットの寸法一式を「テーマ適用前に」読み取って
// UI 自体のレイアウト計算に使っていた。v2 には当初 `createTheme` (色) しか無く、consumer は
// 「detached div に applyTheme して el.style から読み戻す」という回避策 — しかも
// `--ric-gap`/`--ric-pad-x` 等の非公開の変数名決め打ちに依存する — を書かざるを得なかった。
/**
 * ベース密度に部分上書きした ThemeVars を返す。値をそのまま返す純粋関数なので、
 * プリセットの寸法一式を「テーマ適用前に」読み取ってレイアウト計算に使うこともできる。
 * `createTheme` と同じ形 (base → 解決 → overrides 上書き) で、
 * `applyTheme(el, { density: createDensity('compact') })` にそのまま渡せる。
 *   const myDensity = createDensity('compact', { '--ric-gap': '2px' });
 *   applyTheme(el, { density: myDensity });
 */
export const createDensity = (base: DensityName | ThemeVars = 'comfortable', overrides: ThemeVars = {}): ThemeVars => ({
  ...resolveSizeVars(base),
  ...overrides,
});

// v1 `ric_ui/context.js` の `create_font_size(base='md', overrides={})` 継承、
// createDensity と同じ経緯 (2.0.0-alpha.10)。
/**
 * ベースフォントサイズに部分上書きした ThemeVars を返す (createDensity と同じ形)。
 *   const myFontSize = createFontSize('lg', { '--ric-font-size': '18px' });
 *   applyTheme(el, { fontSize: myFontSize });
 */
export const createFontSize = (base: FontSizeName | ThemeVars = 'md', overrides: ThemeVars = {}): ThemeVars => ({
  ...resolveFontVars(base),
  ...overrides,
});

// `color-scheme` は `--ric-` プレフィックスを持たない通常の CSS プロパティだが、
// テーマの一部として export 対象に含める (他の --ric-* と同様、v1 v0.4.2 由来)。
const isThemeKey = (key: string): boolean => key === 'color-scheme' || key.startsWith('--ric-');
const DENSITY_PREFIXES = ['--ric-gap', '--ric-pad-', '--ric-control-h'];
const FONT_PREFIXES = ['--ric-font-'];
const isDensityVar = (key: string): boolean => DENSITY_PREFIXES.some((p) => key.startsWith(p));
const isFontVar = (key: string): boolean => FONT_PREFIXES.some((p) => key.startsWith(p));

// v1 の export_theme 継承。
/**
 * 要素から現在のテーマ変数をオブジェクトで取り出す。
 * density・fontSize 系の変数は除外し、テーマ固有の変数 (色・装飾) のみ返す。
 *   const saved = exportTheme(document.querySelector('#app'));
 *   localStorage.setItem('theme', JSON.stringify(saved));
 *   applyTheme(el, { theme: JSON.parse(localStorage.getItem('theme')!) });
 */
export const exportTheme = (el: Element): ThemeVars => {
  if (!el || typeof (el as HTMLElement).style === 'undefined') {
    console.error('ricdom: exportTheme needs a DOM element.');
    return {};
  }
  const style = (el as HTMLElement).style;
  const result: ThemeVars = {};
  for (let i = 0; i < style.length; i++) {
    const key = style.item(i);
    if (!key || !isThemeKey(key) || isDensityVar(key) || isFontVar(key)) continue;
    result[key] = style.getPropertyValue(key).trim();
  }
  return result;
};

// v1 export_settings の 3 グループを camelCase 化したもの。
/** exportSettings の戻り値 (theme / density / fontSize の 3 グループ)。 */
export interface ExportedSettings {
  theme: ThemeVars;
  density: ThemeVars;
  fontSize: ThemeVars;
}

// v1 `ric_ui/context.js` の `export_settings` 継承、v1→v2 パリティ一括監査 #2、
// 2.0.0-alpha.14。density/fontSize を保存したい consumer は本来 v1 でも `export_settings` を
// 使っていた (`export_theme` の JSDoc にも明記されている使い分け)。
/**
 * 要素から theme / density / fontSize をグループ別にまとめて取り出す。
 * `exportTheme` は density/fontSize 系の変数を除外して返すので、それらも保存したい
 * 場合はこちらを使う。分類ロジックは exportTheme と
 * 同じ判定 (isThemeKey/isDensityVar/isFontVar) を使うため、
 * `exportSettings(el).theme` は必ず `exportTheme(el)` と一致する。
 *   const saved = exportSettings(document.querySelector('#app'));
 *   localStorage.setItem('settings', JSON.stringify(saved));
 *   const restored = JSON.parse(localStorage.getItem('settings')!);
 *   applyTheme(el2, restored); // { theme, density, fontSize } をそのまま渡せる
 */
export const exportSettings = (el: Element): ExportedSettings => {
  if (!el || typeof (el as HTMLElement).style === 'undefined') {
    console.error('ricdom: exportSettings needs a DOM element.');
    return { theme: {}, density: {}, fontSize: {} };
  }
  const style = (el as HTMLElement).style;
  const theme: ThemeVars = {};
  const density: ThemeVars = {};
  const fontSize: ThemeVars = {};
  for (let i = 0; i < style.length; i++) {
    const key = style.item(i);
    if (!key || !isThemeKey(key)) continue;
    if (isFontVar(key)) {
      fontSize[key] = style.getPropertyValue(key).trim();
    } else if (isDensityVar(key)) {
      density[key] = style.getPropertyValue(key).trim();
    } else {
      theme[key] = style.getPropertyValue(key).trim();
    }
  }
  return { theme, density, fontSize };
};
