# ricdom 2 設計書 (内部記録・日本語)

> **過去の記録です。** 書いた時点の判断と調査を残したもので、その後の変更は反映していないことがあります。現在の使い方は [README](../README.ja.md) と [SPEC.md](SPEC.md) を参照してください。

> この文書はプロジェクト内部の設計判断の記録です (Phase ごとの確定事項を追記して育てる)。利用者向けの契約は [docs/SPEC.md](SPEC.md) (英語、FACT のみ)、導入は [docs/TUTORIAL.md](TUTORIAL.md) を参照してください。「統括」= 設計・検証を担当する AI (Claude)、判断の承認者 = 山崎 (三好製作所)。

## 経緯: ドラフト v0.2 (2026-09-02)

- 作成: 2026-09-02、統括 (Claude) ドラフト、山崎レビュー待ち
- 位置づけ: RicDOM/RicUI v1 (v0.4.3) を**プロトタイプ FIX**とし、思想と実戦知見を引き継いだ後継を新規構築する
- 決定済み: **TypeScript 実装 / 公開 API は camelCase / ライセンスは全体 MIT / 設計書先行**
- 未決: §11 (名称・リポジトリ・設計選択 5 点)
- v0.1 → v0.2: 競合調査 (付録 A/E) と v1 棚卸し (付録 B/C/D) を反映。本文 §2 / §3.1 / §3.2 / §3.6 / §6 / §9 を更新

---

## 0. 一言で

> オブジェクトで UI ツリーを書き、Proxy state を代入するだけで実 DOM が差分更新される、ビルド不要・型付き・アクセシブルな軽量 UI ライブラリ。Electron・社内ツール・計測/制御系 UI のために。

**差別化 (付録 A)**: 「手書き plain object の UI 木 × Proxy 再描画 × ビルド不要」を全部揃えた競合は 2026-09 時点で不在。VanJS は関数呼び出し、Mithril は `m()` の戻り値、Alpine/petite-vue は HTML 属性、Solid は JSX 必須。README 冒頭はこの 1 行と比較表で位置を示す。

## 1. なぜ作り直すか (v1 監査の要約)

v1 は 5 か月・46 リリース・社内 11 アプリの実戦で API が磨かれたが、以下は**継ぎ足しでは直せない**構造の問題 (詳細は付録 C):

| # | v1 の構造的弱点 | 症状 (実害) |
|---|---|---|
| 1 | `__notify` の暗黙注入 (state トップレベル配置で set trap が注入) | 置き場所を誤ると silent failure。**controlled dialog など親 state 駆動の部品は警告すら出ない**。ほぼ全 consumer が 1 回は踏んだ |
| 2 | portal が `create_ui_page` の render に結合 | page 無しで dialog が消えない・css_for 島で portal 不可・「意図しない別 page に出る」は検知不能 |
| 3 | per-instance の使用クラス収集による CSS 注入 | page を通らない mount が**無装飾のまま DOM テストは通る**。5 consumer が同じ穴 |
| 4 | 浅い Proxy (1〜2 段) で未追跡代入が無警告 | `s.a.b.c = 1` が描画されない。canon は正しいが検知が無い |
| 5 | 公式 API の穴 → consumer が DOM 直書き → 次 render で上書き | App-D の popup 横伸び |
| 6 | a11y が設計目標外 | menu の ARIA/キーボードを意図的に不搭載、dialog に focus trap なし |
| 7 | テストが jsdom のみ | 直近の重大バグ 3 件は全てブラウザ固有 |
| 8 | 発見性・信頼シグナル | snake_case・`ctx`・CJS・日本語のみ・npm 未公開・型なし (★1) |

**引き継ぐ思想**: plain object → 実 DOM 差分 (VDOM なし)、Proxy 代入で自動再描画、IME/フォーカスを壊さない、**利用者はビルド不要**、canon は 1 つ、docs は FACT、speculative fix しない、consumer 駆動、diff 対象外の島、CSS 変数テーマの島ごと適用、アイコンは「データ + 変換器 + CLI」、throw しない (グルーコードを連鎖破壊しない)、「consumer の DOM 直書き = 公式 API の穴のシグナル」。

## 2. ゴール / 非ゴール

**ゴール**
- G1 `<script>` 1 本 (jsDelivr IIFE) または `import` 1 本 (ESM) で 10 秒で動く。**TypeScript は制作側の道具であり、利用者にビルドを強いない** (付録 C の B16 への回答: ビルド不要哲学は「利用側」の性質として再定義する)
- G2 型でオブジェクトツリーの補完・検査が効く (タグ名 → 属性型、アイコン名 → Union 型)
- G3 部品の置き場所・page の有無・CSS の到達を**間違えようがない**構造 (silent failure の構造的排除)
- G4 主要部品が WAI-ARIA APG 準拠のキーボード操作を最初から持つ
- G5 実ブラウザテストが CI で回る
- G6 英語が正のドキュメント、日本語は翻訳。競合比較表を README 冒頭に
- G7 v1 の 11 アプリが段階移行できる (純粋ノードは自動変換、部品/portal は移行ガイド)

**非ゴール**: 大規模 SPA のルーティング/状態管理化、SSR/hydration、v1 との字面互換。

## 3. コア設計

### 3.1 ノード表現
- `{ tag, class, style, children, ref, key, ...attrs }`。**`ctx` → `children`** (付録 E: React/Preact/Solid/Mithril の多数派、確定)
- 文字列/number はテキスト、`null`/`false`/`undefined` は不可視 (v1 継承)
- 型: `type Node = string | number | null | false | undefined | Element | Node[]`。`Element` はタグ名で属性型を導く discriminated union。`style` は object のみ (v1 の string/object/array 3 形態を 1 つに)
- **島 (diff 対象外)**: v1 は「`ctx` キーを省略した要素の子孫は触らない」。v2 では **明示フラグ `{ tag: 'div', island: true }`** を推奨 — TS では `children` の省略忘れが silent な島になり、v1 と逆向きの罠になるため。`children` を持たない通常要素は「空として管理」。**(§11 判断事項 e)**

### 3.2 差分パッチ
- 継承: position-based + key-based reconciliation (A5)、`FORCE_REAPPLY` (value/checked/selected/scroll、A3)、select の value 再適用 (A4)、SVG namespace 継承、`data-*-role` 安定セレクタ (A14)
- **一般化**: v1 が ui_tweak にだけ入れた「編集中ガード」(A7) を**コアの規則**にする — `document.activeElement` である input/textarea/select には `value` の FORCE_REAPPLY を行わない (ユーザーの編集バッファを潰さない)。blur 後の render で同期。v1 の実害 (小数点ドロップ) の根本解消
- style の全キー再適用 (VDOM が正) は維持。dev モードで管理下属性への直書きを検知 (§3.6)

### 3.3 リアクティビティ
- 案 A: **浅い Proxy (v1 と同じ) + 深い代入を dev で検知して警告** (2 段目以降を read-only Proxy で包み set を捕まえる)
- 案 B: 深い Proxy (全追跡)。直感的だが Proxy 化コストと巨大データの逃げ道 (`ignore`) が要る
- **統括推奨: A**。shallow copy 差し替え canon (A10) は性能と予測可能性で正しかった。欠けていたのは検知だけ **(§11 b)**
- `renderNow()` / `nextRender()` の対 (A2)、rAF + setTimeout バックストップ (A6)、2 rAF ルールの FACT (A1) は継承

### 3.4 部品契約 — v1 最大の負債 (B1) の解消
- v1: `s.foo = createX()` で set trap が `__notify` を注入 (置き場所依存、型で検出不能、親 state 駆動部品は無警告)
- v2: **状態を持つ部品は `app.use(createDialog())` で明示登録** (notify と portal ホストを受け取る)。**状態を持たない部品は純粋関数** (v1 の `ui_inline_menu` 方式を button/input/icon… 全部に)。登録忘れは render 中に未登録インスタンスが呼ばれた瞬間に検知できる (暗黙注入が無い = 検知の穴が構造的に無い)
- `use()` は dispose を返し、v1 の `_popup_registry` 無制限成長 (B13) も解消 (登録解除 or WeakRef)
- controlled / uncontrolled 二重モード (A20)、`onClose(reason)` (A18)、rest スプレッド契約 + 内部 input 隔離 (A15) は継承。boolean/number の内部変換漏れ (B15) は型で吸収 **(§11 c)**

### 3.5 portal 層 (B2/B3)
- **mount 単位の portal ホスト**: `createApp(target)` がマウント直下に portal 要素を 1 つ持ち、`use()` 登録済みの popup/dialog/toast/tooltip はそこへ描画。page 部品への依存を廃止。テーマは §4 の CSS 変数継承で portal にも届く
- 複数 mount = 複数 portal (v1 の「最深 page 直下」不変条件 A13 を「自分の app の portal」に置き換え)。`portalTo(el)` で任意要素も指定可 (v1 の portal_to / page 非依存 dialog 要望 2 系統を吸収)
- v1 の SPEC と実装の乖離 (B3、スタック記述 vs 単純配列) は「型定義と実ブラウザテストを spec の単一ソース」にして再発防止

### 3.6 dev モードの安全網 + 「throw しない」の型付き再定義
- dev ビルド: 深い代入の警告 (§3.3) / `use()` 忘れ / 管理下 DOM への直書き検知 (MutationObserver、任意) / a11y 属性欠落の警告
- **NOOP の再定義 (B14)**: v1 の `NOOP_PROXY` は TS では `any` になり型が嘘をつく。v2 は**インターフェースごとの型付き NOOP オブジェクト** (例: 無効な target で `createApp` は console.error し、`App` 型を満たす no-op 実装を返す)。「グルーコードを連鎖破壊しない」哲学 (A9) を型安全のまま継承

## 4. スタイル配布 — 無装飾 silent failure (B4) の構造的排除
- UI 部品の CSS は **1 枚のスタイルシート**として配布 (`<link>` or JS から 1 回注入)。per-instance 収集を廃止 = 「知らないと踏む」問題自体が消える
- テーマは **CSS 変数を要素に当てる** (`applyTheme(el, 'dark')` = make_css_vars 後継、`color-scheme` 込み、A12 の 3 点セットは 1 関数に)。`:root` 強制なし、島ごと共存維持
- サイズ想定: 全規則常時ロードで 60〜70KB (gzip ~12KB)。「使う分だけ」は gzip に任せる **(§11 d)**
- `:active` は translate (A16) 等の CSS 契約は継承

## 5. アクセシビリティ (B7、初期設計に含める)
付録 E の APG 要点をそのまま契約に: dialog (role/aria-modal/focus trap/Esc 復帰/inert)、menu (haspopup/expanded/矢印/Home・End/Esc)、tabs (tablist/roving tabindex)、toast (role=status / alert、フォーカスを奪わない)、tooltip (describedby)。

## 6. 配布・ツールチェーン (B9/B12)
- TypeScript → **tsup** で ESM + CJS + IIFE (グローバル) + 単一 `.d.ts`。`exports` 条件分岐 (付録 E)
- npm 公開 + **jsDelivr** で `<script src>` 1 行、esm.sh で `import` 1 行。README 冒頭に両方
- LZ 自己展開版は v1 の独立 product として継続、v2 本体には含めない (CSP 誤解の回避)
- アイコン: v1 の descriptor 形式 `{ v?, s?, p }` (A17、型化しやすい) と CLI を継承。アイコン名を Union 型にして「手書き禁止」をコンパイル時に強制

## 7. テスト戦略 (B8)
- 単体: Vitest (jsdom) + 型テスト (expect-type)
- 実ブラウザ: **Vitest browser mode (Playwright provider)** を CI で。v1 でブラウザ固有だった 3 件 (rAF 停止環境 / select value / 編集中の number 入力) を**最初の回帰テスト**として移植
- consumer の adversarial lab 文化を CONTRIBUTING に明記

## 8. ドキュメント (B11)
- 英語 README (30 秒で価値 + 比較表 + CDN 1 行 + 3 行の例)、日本語は翻訳
- SPEC は FACT のみ、TUTORIAL は 10 章以内、CHANGELOG (Keep a Changelog)、SemVer、tag は 1.0.0 から途切れさせない

## 9. 移行 (v1 の 11 アプリ、付録 D)
- **自動変換できる**: 純粋ノード (`ctx`→`children`、snake_case → camelCase の対応表、style 3 形態 → object)
- **手動書き換え**: 状態を持つ部品 (`s.x = create_ui_x()` → `app.use(createX())`)、portal 系 (API 自体が変わる)
- **説明が要る**: ビルド不要を採用理由にしている consumer (App-A の single-file、App-H の vendoring) へ「利用側は IIFE 1 本で従来どおり」を明示
- パイロット: 最小の consumer 1 つで移行し摩擦を測る (候補: App-K or App-D)

## 10. フェーズ
| Phase | 内容 | 完了条件 |
|---|---|---|
| 0 | 本設計書の確定 + 名称/リポジトリ | 山崎承認 |
| 1 | コア (木→DOM、差分、Proxy、スケジューラ、島、編集中ガード、型) | 単体 + ブラウザで v1 回帰 3 件 pass、`<script>` 1 本デモ |
| 2 | 部品契約 (`use`) + portal ホスト + テーマ + CSS 1 枚配布 | dialog/popup/toast が page 無しで動く、a11y キーボード操作 |
| 3 | UI 部品の移植 (v1 RicUI から、a11y を足しながら) | v1 部品の 8 割 |
| 4 | docs (EN/JA)・npm・CDN・CI・CHANGELOG | 外部の人が README だけで動かせる |
| 5 | パイロット移行 1 アプリ → 自動変換ツール → 他 consumer | 1 アプリ本番 |

## 11. 判断事項

**決定済み (2026-09-02、山崎承認)**
- b. リアクティビティ: **浅い Proxy + dev で深い代入を警告** (§3.3 案 A)
- c. 部品契約: **`app.use(createX())` 明示登録 + 状態なし部品は純粋関数** (§3.4)
- d. CSS 配布: **1 枚のスタイルシート** (§4)
- e. 島の表現: **明示フラグ `island: true`** (§3.1)

- a. 名称・リポジトリ: **ブランド継続 `ricdom` (npm 無スコープ、2026-09-02 時点で未登録を確認)、新規リポジトリ `miyoshi-tec/ricdom`**。v1 は `miyoshi-tec/RicDOM` として凍結 (保守モード)。バージョンは **2.0.0** から (v1 = 0.x/0.4.x なので 1.0 を飛ばして「後継」を明示)

**Phase 0 完了 (2026-09-02)。以降は Phase 1 (コア) へ。**

## 12. Phase 1 実装での確定事項 (2026-09-02、実装からのフィードバック)

- 型名は **`RicNode` / `RicElementNode`** (設計書の `Node` / `Element` は DOM のグローバル型と衝突するため改名)
- **`createApp(target, state, render)` の 3 引数**に変更。v1 の「state の中に render を置く」形は TS で `S` の推論が自己参照になり render 内の `s` が `any` に落ちるため。render を分離すると `S` が state から素直に推論され、render 内も完全に型付く。v1 からの移行は機械的 (`render` プロパティを第 3 引数へ)
- target が未解決のとき: v1 の 20 秒ポーリングは持たず、**`DOMContentLoaded` を 1 回だけ待って再解決** (それでも無ければ console.error + 型付き NOOP)。`<head>` 内 script の典型ケースだけを救う、予測可能な挙動
- 複数 `createApp` 間の state 共有 (v1 の WeakMap 共有) は**持たない**。必要なら state オブジェクトを外で作って各 app に渡す (明示的)
- HTML/SVG で同名タグ (`a` / `title` / `script` / `style`) は HTML 側の属性型を採用 (SVG 側は `svg` 配下でも HTML 型で受ける。実害が出たら再検討)
- `tag` は型上**必須** (`{}` は型エラー)。実行時に tag 欠落なら console.error + 不可視扱い (v1 踏襲)
- gzip 目標: IIFE **4.6KB** (Phase 1 実測、≤5KB 達成)

## 13. Phase 2 実装での確定事項 (2026-09-02)

- **部品契約**: `UsePart` = `attach(host)` / `dispose()` / `renderPortal()`。`Host = { notify(), portal, app }` は `app.use()` 経由でのみ渡される。`Host.app` の型は `App<any>` (ジェネリック化すると構造的部分型の分散で `attach` が合わなくなるため。部品側が state の型に依存しない設計なので実害なし)
- **portal**: `createApp(target, state, render, { portalTo? })`。portal 要素は差分の位置ズレを防ぐため **安定 key 付きの sentinel** として管理 (Phase 2 で実際に踏んだバグ: render 結果の可視/不可視切替で index がずれ portal が再生成されていた)
- **dialog の `inert`**: portal の兄弟要素に対して掛ける (単一 app の一般ケース)。ページ内の無関係な他 app までは inert にしない。document 全体を inert にするオプションは要望が出たら (再検討条件)
- **`createPopup` は menu 専用** (ARIA の `role="menu"` 前提)。v1 の label/icon/chevron ドロップダウンモードは **Phase 3 で `createDropdown` (Popover 系) として別部品に** — canon 1 つを守るため 1 部品に 2 つの意味論を持たせない
- **ページ全体のスクロールバー既定スタイルは Phase 3 で**: v2 に page 部品が無いため、`applyTheme(el)` が付与するマーカー属性 (`data-ricdom-theme`) 配下にスクロールバー規則を当てる方式で移植する (トークンは Phase 2 で用意済み)
- **部品ごとのテーマ上書き props (v1 の `{theme, density, fontSize}`) は持たない**。portal は target 配下なので `applyTheme` の CSS 変数継承で足りる。再検討条件: 「同一 app 内で portal だけ別テーマ」の具体要望 (alpha.55 で density・fontSize そのものを無くした。§87)
- **`ricdom/ui` はコアへの実行時依存ゼロ** (型のみ)。部品は `host` 経由でしか app に触らないため、IIFE 2 本は論理的な組でありバンドラ的な依存ではない。意図どおりとして確定
- **アニメ完了待ちは `animationend` + 700ms setTimeout バックストップ** (CSS 未ロード / `--ric-duration` 未設定でも状態遷移が固まらない。コアの rAF+バックストップと同じ思想)。CSS 変数は `var(--x, fallback)` で既定値を持つ
- focus trap の可視要素フィルタ (`offsetParent` 判定) は Phase 2 では省略 → **Phase 3 で実ブラウザテスト付きで追加**
- **コア gzip 5,037B (5KiB 天井)。Phase 3 以降、コアには機能を足さない** (部品側・ui 側で解決する)

## 14. Phase 3a 実装での確定事項 (2026-09-02)

- **`data-ricdom-role` は全部品に付与する** (Phase 2 の `uiButton` / `uiInput` は Phase 3b で追補)。値は `UI_ROLE` 列挙で一元管理
- bind 系は `bindInput` / `bindTextarea` / `bindCheckbox` / `bindSelect` / `bindRange` の 5 つ。`bindColor` / `bindRadiobutton` は要望が出たら (再検討条件)
- **v1 の潜在バグを移植時に発見**: `bind_textarea` だけ `...options` を value/oninput の後に展開しており、options が計算済み値を上書きできた。v2 は 5 つとも「options → 計算済み」の順で統一 (rest スプレッド契約 A15 と同じ)。v1 側は保守モードのため記録のみ
- `uiIcon` の「descriptor 手書き禁止」は **Phase 3c (アイコン同梱データ + `ricdom-icon` CLI 移植) で完成**。それまでテスト/デモは v1 の検証済み descriptor を再利用
- CSS: cyber/aqua のみ定義する `--ric-popup-blur` / `--ric-panel-shadow` は `var(--x, fallback)` で他テーマにも既定値を持たせる (宣言全体が invalid になるのを防ぐ) (alpha.55 でこの 2 つの変数は無くなった。§87)
## 22. パイロット第 2 号の追報 3 (#13 重複 key) からの確定事項 (2026-09-04、2.0.0-alpha.4)

- **バグ**: 兄弟内で `key` が重複すると render ごとに子要素が増殖・リークする (5 → 7 → 9 → 11 → 13)。`patchChildrenByKey` の prev 側 Map 上書きで DOM が削除パスから漏れ、next 側は 2 個目以降を毎回新規生成していた。**v1 の `patch_children_by_key` から継承したバグ** (v1 でも同じ入力で同じ増殖を再現。v1 は v0.4.5 として develop に修正、警告なし)
- **修正の範囲は「重複」に限定する**: prev 側は各 key の最初の 1 個だけ keyed map へ、2 個目以降は unkeyed キューへ。next 側は「同じ pass で既出の key (= 重複の 2 個目以降)」のときだけ位置ベースの unkeyed 経路へフォールスルーし、**新規 key (prev に無く同 pass でも初出) は従来どおり新規生成**。広く「map miss なら unkeyed 経路」に倒すと、keyed/unkeyed 混在リストで新規 keyed 要素が同 tag の unkeyed prev DOM (input の入力状態など) を奪う挙動変更になるため (統括レビューで差し戻し)。実装は consumed を delete せず `null` でマークして `get()` の undefined/null で「初出/既出」を区別する sentinel 方式 (Set 方式より gzip で 29B 小さい)
- **dev 警告**: 重複を検知したら `isDevMode()` (reactivity.ts から export、定義は 1 箇所) で `console.warn` を親要素 1 render につき 1 回。検知は next 側のみで十分 (prev 側の重複は前回 render の next 側で検知済み)。初回 mount は `buildDomNode` 経由で `patchChildrenByKey` を通らないため対象外
- **コア gzip 天井を 5,120B → 5,200B に再設定 (ユーザー決定)**: 修正のみで 5,126B (+6B)、警告込みで 5,215B。相殺 (属性適用分岐の `applyPlainAttr` 共通化、内部構造体のプロパティ名短縮) を尽くしても収まらず、選択肢 (修正のみ / 短い警告 / 長い警告 / 入れない) を実測付きで提示 → **修正 + 短い警告文言 (5,169B)、天井 5,200B** を採用。理由: 「silent failure を dev 警告で可視化する」は v2 の思想 (README の競合表にも掲げている) で、バグ修正に付随する警告まで削るのは本末転倒。README の「≤ 5KB (core) / ≤ 5,120B」は「≤ 5.1KB / ≤ 5,200B」に更新。**§13 の「コアに機能を足さない」は継続** — 今回はバグ修正 + その可視化であり、機能追加ではない。残り 31B
- 警告文言は gzip に効く (日本語長文 +95B → 短文 +49B → 英語短文 +27B)。既存の警告が日本語なので一貫性を優先して日本語短文。以後コアの文字列は最小に
- **SPEC FACT**: key は兄弟内で一意であること。重複は 2 個目以降が unkeyed 扱い (位置ベース、tag 一致なら再利用)、新規 key は新規生成、dev で console.warn
- 移行プロンプトの罠 11 に追加 (v1 全版と alpha.3 以前は増殖する)。**v1 consumer 全員に潜在する穴**なので、v0.4.5 のリリース時に告知する
- **追報 4 (alpha.4 取り込み) で第 2 号は完了**: 再現スクリプト 5→5→5→5→5、E2E 10/10、回避策ゼロ。初報 10 + 追報 5 = 15 件が同日中に公式 API で閉じた
- ~~観察 (対応なし)~~ → **§23 で実バグ (#14) と判明**。DPI 150% の実機で右端密着トリガーの dropdown body の `right` が `innerWidth` を 0.33px 超えた件、統括は「`clampLeft` が右端も収めるので最終位置では起き得ない、実測フェーズの rect を拾ったのでは」と判断したが誤り。consumer が再計測後 (200ms / 600ms) の inline `left` / `offsetWidth` / 本来幅を取り直し、**測った幅そのものが位置依存で過小**になっていることを示した (§23)。教訓: 「式は正しい」で止めず、式に入る実測値の取り方まで疑う

## 88. 正式版の前の不具合・警告・AI 向け資料 = 2.0.0-alpha.56 (2026-12-22)

### 88.1 きっかけと決めたこと

- **きっかけ**: 正式版の前の最後の棚卸し。オーナー「alpha.56 の作業を開始してください。不具合5件、警告の改善、AI向け資料の改善、指示文のコピーボタン2種類に賛成です。数値入力の問題は、設計・計算アプリでは重大な不具合になるため、再現条件と原因を明確にしてください。」壊す変更 7 件は alpha.57。
- **数の欄 (tweakPanel) の原因**: 窓を切り替えると、欄にフォーカスがあるまま `blur` が来る。欄の文字と、描いたときの値から、値を作り直して `data` に書いていた。その間にアプリが変えた値と、欄に出していない桁が失われた。**決まり: `data` に書くのは、利用者が打ったときと、打った値を離れるときに範囲へ収めたときだけ。** `uiInput`・`bindInput` には無かった。
- **重なった浮かぶ部品**: 規則は 1 つ。開いた順に前へ出て、キーは一番前だけが受ける (`src/ui/internal/layerStack.ts`、ページに 1 本。SPEC §7)。前後は inline の z-index (開くたびに変わる番号なので)。tooltip は「出したときに開いている物より前」。いつも一番前にすると、WebKit で、押したボタンの tooltip が、開いた dialog の幕の前に残る。
- **変換中のキー (`isComposing`) は受けない**: 変換を取り消す Escape で dialog が閉じていた (Chromium で確認)。
- **描画の途中の `unmount()`**: その場では印だけ付け、描画が終わったところで片付ける。`nextRender()` は unmount で終わる。予約が無いときに待ち続けるのは変えない (描画のたびに呼び直して「描画のあとの処理」に使うアプリがあり、すぐ終わらせると回り続ける)。
- **ノードでない子の知らせ**: 何が来たか・どこの子か・直し方を 1 回だけ。きっかけは AI の開発実験で `a node has no tag` から直し方が分からなかったこと。

### 88.2 AI 向け資料と到達性

- `llms.txt` は 12,000 文字まで (`scripts/build-llms.mjs` の `LLMS_LIMIT` が超えると落とす)。第 3 回の実験で、取得のツールが長いページを途中で切った (`llms-full.txt` は第 4 章まで)。最初に読む 1 枚で、アプリが 1 つ書けるようにする。
- 1 段目の配列の直接更新を、例と決まりの両方に書いた (実験の 2 つの AI が使えなかった)。

### 88.3 App-K・App-L の移行の報告 (2026-12-22) への対応

| 件 | 事実 (Chromium で計測) | 対応 |
|---|---|---|
| 透明効果を減らす設定で glass の dialog が透ける | `--ric-color-bg` だけ半透明のまま | 直した (alpha.54 と同じ不透明の色)。「アプリの透明の選択を残すため触らない」という alpha.55 の理由は誤り: 規則は詳細度 0 なので、アプリの指定は残る |
| フォーカスの枠が切れる | 切り取る箱の端の見出し・仕切りで 2〜3px | 直した (この 3 つだけ内側に描く。全部を内側にすると、強調色のボタンで枠が見えない) |
| 主ボタンの乗せた・押した時のコントラスト (light) | 5.17 → 4.03 → 3.38 | 「白い文字の主ボタンは押すと明るくなる」はオーナー決定なので、判断を仰ぐ |
| 無効の欄が薄い | 2.96:1 | 変えない。値を見せるだけの欄は `readonly: true` (17.7:1、選んで写せる) と SPEC に書いた |
| splitter のたたむボタン | 15 × 27px | 大きさは直した (20 × 40px 以上)。読み上げの名前は正式版以降 (オーナー決定) |

### 88.4 見送りと、再検討の条件

| 件 | いま | 再検討の条件 |
|---|---|---|
| menu を開いたまま dialog の幕を押す | 両方閉じる | 1 枚ずつ閉じてほしいという報告 |
| `portalTo` の要素が違うアプリどうしの前後 | ページの重なりの決まりに従う | そう使うアプリが出たとき |
| ほかのアプリの浮かぶ部品と重なったときの toast | 後ろになることがある | toast が見えないという報告 |
| `div(s.user)`、`div({ type, children })` | 知らせない (正しい属性と見分けられない) | AI の実験で、また出たとき |
| 範囲外の値が、欄ごと消えたとき残る | 残る | アプリの報告 |
| `bindInput` の `type: 'number'` が state の数を文字列にする、数の欄の上のホイールが値を変える (Chromium) | 今のまま | alpha.57 で提案する |
| `#rrggbbaa` の色の透明度が色の欄で落ちる | 落ちる | 透明度のある色を調整パネルで扱うアプリが出たとき |

## 87. CSS の B 案 = 2.0.0-alpha.55: 大きさは文字と余白から、テーマは `{ palette, style }`、押すと 1px 沈む (2026-12-18〜20)

### 87.1 きっかけと決めたこと

- **きっかけ**: §80 の「次の設計課題」(CSS 変数・テーマ・文字サイズ・密度の棚卸しと再検討)。alpha.54 までの CSS は v1 から移した作りで、部品ごとに高さを書いていた (既定のテーマで 1 行の部品が 28〜37px とばらばら、ブラウザの間で select と日付・時刻が 2px 違う)。変数は 41 個、パレットは JavaScript の表 (7 × 約 30)。試作と比較は `_drafts/css-2026-12/ab/`、報告は v1 フォルダの `_response_to_css_b_prototype.md` (試作 2、利用アプリ 7 個に CSS だけ当てた前後の比較を含む)。
- **オーナー決定**: 2026-12-18「B 案を土台に進める」。2026-12-20 に比較画面を確認して「B案の方向性に賛成です。」「強調色上の文字色は白黒の自動選択を採用し、--ric-color-accent-fg は任意指定として残してください。リンクとcyberのタブは可読性を改善してください。その他は今回の提案どおりで、段階2に進んでください。」。押す部品の 1px と、iOS・動きを減らす設定・移行の案内の決定は 87.2。
- **決めたこと**:

| # | 件 | 決定 |
|---|---|---|
| 1 | 大きさ | 高さを書かない。1 行の部品は「行の高さ `round(1.5em, 1px)` + 上下の `--ric-space` + 枠 1px」。左右の余白は `--ric-space` + 行の余り (アイコンだけのボタンは正方形)。16 種が同じ高さ (`tests/browser/uiControlHeights.test.ts`) |
| 2 | 文字の大きさ | テーマは持たない。部品はページの文字を受け継ぐ (ブラウザの既定 16px なら 1 行の部品は 42px。alpha.54 は 14px で 36〜37px) |
| 3 | テーマの指定 | `createTheme({ palette, style })` と `applyTheme(el, 同じ)` だけ。`density`・`fontSize`・`vars` は削除。互換の処理は持たない。渡すと開発用のビルドが知らない指定として知らせる |
| 4 | パレット | `'auto'` を足す (`color-scheme: light dark`、OS の明暗に従い、変わればその場で変わる)。既定は `light` のまま |
| 5 | 値の置き場所 | パレットの値と変数の既定値は CSS (`:where(:root)` と `:where([data-ricdom-theme="…"])`、詳細度 0)。テーマは属性と `style` を書くだけ。変数は 41 → 15 (SPEC §8 の表)。線・薄い文字・入力欄の地は `currentColor` から作る |
| 6 | ボタンの `size` | 廃止 (試作の報告の案 a)。開発用のビルドがページごとに 1 回知らせる。小さくするのは CSS (行に `fontSize: '.85em'` と `--ric-space: .25em`) |
| 7 | ブラウザの下限 | Chrome・Edge 123、Firefox 120、Safari 17.5 (`light-dark()` が決める)。相対色の無い Firefox 120〜127・Safari 17.5〜17.x は、強調の地の上を白にする (`@supports not`) |
| 8 | 並べる | `uiRow` は折り返す。行の中の select は中身の幅 |
| 9 | パネルの影、cyber のパネルの飾り | あきらめる (戻すと変数が 1〜2 個増える) |
| 10 | 利用アプリのための読み替え | 本体に入れない。書き換える所を移行の案内に書く (CHANGELOG の alpha.55) |
| 11 | `@layer`、基本の色 7 個の名前 | `@layer` は使わない (§58)。名前は変えない |
| 12 | 浮かぶ面の動き | 1 種 (薄く + 0.96 倍)。toast の横から入る動きと menu の縦に伸びる動きは無くす |
| 13 | 強調の地の上の文字 | 強調の色の相対輝度から、使う規則の中で白か黒を選ぶ (0.179 が境)。`--ric-color-accent-fg` は任意の指定として残す (書けば勝つ) |
| 14 | 強調の色で書く文字 | 足りない分だけ暗く (明るい配色) / 明るく (暗い配色) して 4.5:1。色の向きは変えない。cyber のピルのタブの帯の地を変える |
| 15 | 0.7 秒の保険 (試作の報告の「決めていただきたいこと」7) | alpha.53 で保険そのものを無くした (§85)。長い `--ric-duration` も途中で切れない |

### 87.2 段階 2 の追加の決定 (2026-12-20)

e88d2ca (B 案) のあとのオーナー決定。

- **押したときの 1px は中身だけ** (オーナー「ボタンを押したときに1px沈む動きが気に入りました。ラジオボタン、チェックボックス、セレクト、タブ、メニューなど、押す操作をする部品は、押している間だけ1px沈むという共通の操作ルールに統一してください。周囲のレイアウトや既存のアニメーションに影響を与えないこと、マウス・タッチ・キーボード操作への配慮もお願いします。」「押したときに1px沈む表現については、見た目が移動してもクリック判定領域は変わらないことを原則としてください。」): 部品の箱 (枠・地・大きさ・位置) は動かさず、押している間だけ上の余白を 1px 増やし下の余白を 1px 減らす (`--ric-press`、部品の規則が 0px を書き、押した部品が 1px を書く)。余白が 1px 未満なら減らせる分だけ。link のボタンは透明な枠の上下の太さ、splitter のたたむボタンは中の矢印 (span) の translate、select の矢印は地の絵の位置。e88d2ca の translate と `::after` の当たりの帯は無くした。押せる範囲が動かないので、上の端の行を押して離しても click がその部品に届く (CI の Firefox で、e88d2ca の形は親に届いた)。アプリが部品の padding を書くと、その部品は沈まない (大きさはアプリの値のまま)。無効の部品と inert の中は沈まない。
- **iOS の :active** (オーナー「iPhone・iPadへの対応は案aで進めてください。スクロールへの影響、unmount時の解除、アプリの独立性に配慮してください。」): `createApp` がアプリの描く場所 (マウント先と、`portalTo` の中のこのアプリの入れ物) に、何もしない `touchstart` の受け手を `{ passive: true }` で 1 つずつ置き、`unmount()` で外す。document と window には置かない。コアに置く理由: ricdom/ui には、どのアプリも必ず通る「アプリの始まりと終わり」が無い (部品を登録しないアプリもある) ので、アプリの数と一致させられるのは createApp だけ。アプリが自分で書いた `:active` も指で効く。部品ごとには置かない (受け手が部品の数だけ増える)。コアの gzip は 5,590 → 5,626 B (+36 B。版の文字列 alpha.55 を入れた配布用のビルドで測った)。jsdom で、置き場所・passive・外す・ほかのアプリに触らないことを確かめる (tests/touchActive.test.ts)。
- **動きを減らす設定で明滅しない** (オーナー「OSの「動きを減らす」設定については、明滅への置き換えには慎重です。静止状態でも処理中であることが分かる表現を検討してください。」): 終わりの分からない uiProgress は棒全体に止まった斜めの縞、回るアイコン (`spin`) は回転を止めて輪の向きに濃さを変える (`mask-image: conic-gradient(…)`。どのアイコンでも効く)。e88d2ca の `ric-busy` (濃さを変え続ける) は無くした。読み上げ (role・aria) は変えない。
- **コントラスト 4.5:1** (地のいちばん暗い所で計る。`_drafts/css-2026-12/phase2/contrast_round2.txt`): aqua の中だけ、強調の色で書く文字の y を 0.15 → 0.115 以下に (aqua の地は半透明で、下のグラデーションの #7ab8e8 の上で相対輝度 0.79。リンクの最小 3.89 → 4.69、sRGB の外の色を含む 122 色)。CSS からは下のグラデーションが見えないので、パレットの名前で分ける (変数は足さない)。選んでいないタブの文字は `--ric-color-fg-muted` と文字色の 7:3 (既定の配色で文字色の 75%。ピルの選んでいないタブ teal 4.23 → 5.77、aqua 3.76 → 4.97)。あわせて、e88d2ca で下線のタブのいまのタブが強調の色にならず薄い文字になっていた (TABS_CSS の規則が ACCENT_CSS に勝っていた) のを直した。
- **アプリが読む `--ric-color-accent-fg`** (オーナー、案 a を承認): パレットは値を入れない。アプリが書けば部品はそれを使い、書かなければ部品が白か黒を選ぶ。アプリの CSS が強調色の地に自分で文字を書くときは、部品と同じ白黒の式を書く (移行の案内と SPEC に式を載せた)。テーマの要素が自動の色をこの変数に入れる案 (b) は、アプリが内側で強調色を変えたとき文字色が計算し直されない問題が戻るので採らない。強調色の地に付けるクラスを ricdom が持つ案 (c) は、公開する API が増えるので採らない。
- **移行の案内で、alpha.54 の文字の大きさを再現する書き方** (オーナー「移行ガイドで従来の文字サイズを再現する方法は、14px固定よりも0.875remを優先して紹介してください。」): 先に `createTheme({ style: { fontSize: '0.875rem' } })` を書き、`'14px'` はページに従わない書き方として後に書く (CHANGELOG・SPEC §8・GUIDE §6)。

### 87.3 確かめたこと (事実)

- **高さ**: 1 行の部品 16 種が同じ高さ。Chromium 140・Firefox 141・WebKit 26 の CI で確かめる (`uiControlHeights.test.ts`)。Linux の WebKit では日付と時刻の欄が 2px 高かった (44px)。値の箱 (`::-webkit-date-and-time-value`) の上下 1px の margin と、中の欄の 1px の padding を 0 にして 42px (12b859e・66967b6。Windows の WebKit には日付の欄が無いので、この PC では見えない)。
- **移行の書き方を測った** (Chromium 140・WebKit 26、dist の CSS、2026-12-20): テーマに `fontSize: '0.875rem'` で、ボタンと入力欄は 37.00px (文字 14px)。行に `fontSize: '.85em'` と `--ric-space: .25em` で 28.78px (ページ 16px) / 25.94px (ページ 14px)。2 つのブラウザで同じ値。
- **強調の地の上の文字**: 122 色 × 明暗で、白と黒のうちコントラスト比が大きいほうを選ぶ (SPEC §8)。強調の色で書く文字は、aqua を除く 6 パレットの地で最小 4.51:1、aqua のいちばん暗い所で 4.69:1。
- **大きさ (gzip、Node の zlib の既定)**: `ricdom.iife.min.js` 5,590 → 5,626 B、`ricdom-ui.iife.min.js` 26,278 → 24,287 B、`ricdom-ui.css` 5,529 → 5,948 B (パレットが CSS に入った)、`ricdom-md-editor.iife.min.js` 5,927 B (変わらず)。
- **Firefox のボタンは Space で `:active` にならない** (Mozilla bug 68851。CI の Firefox 141 で沈まなかった)。チェックボックスとラジオは沈む。テストは「Space で `:active` になるか」をブラウザで調べて、沈む側と沈まない側の対にした (`uiPressSink.test.ts`)。

### 87.4 見送りと、再検討の条件

| 件 | いま | 再検討の条件 |
|---|---|---|
| aqua の薄い文字 (`--ric-color-fg-muted`、引用・補足・placeholder) | 下のグラデーションのいちばん暗い所で 4.1:1 前後のまま。リンク・タブ・強調の地の上の文字は 4.5:1 以上 | aqua の薄い文字が読みにくいという報告、または資料でコントラストの約束を全部の文字に広げるとき |
| iOS の `:active` | `touchstart` の受け手を置いたが、iOS では動かしていない (公開されている資料による。WebKit の bug 138816 など) | iOS の実機か Simulator で確かめられるとき、または iOS で押した表示が出ないという報告 |
| Firefox で Space を押している間のボタン | 沈まない。`:active` の代わりを JavaScript で作らない (キーの扱いを部品ごとに持つことになる) | Mozilla bug 68851 が直ったとき (テストの沈む側が自動で走る)、または Firefox のキーボードの利用者からの報告 |
| アプリが部品の padding を書いたときの沈み | 沈まない (大きさはアプリの値) | 押したときの余白を別の変数で受け取る形の要望 |
| 相対色の無いブラウザの代わりの値 (白い文字など) | 古い版 (Firefox 120〜127、Safari 17.5〜17.x) で動かしていない | その版の利用者からの報告、または確かめる環境ができたとき |
| アプリの CSS で強調色の地の上の文字色 | 部品と同じ白黒の式 (相対色) をアプリが書く | 必要なブラウザの下限が標準の `contrast-color()` を持つ版 (公開資料では Chrome 147・Firefox 146・Safari 26) に上がったとき、式を `contrast-color()` 1 つに置き換え、資料もそれにする |
| パネルの影、cyber のパネルの飾り | 無い | 戻してほしいという要望 (変数が 1〜2 個増える) |
| ボタンだけの大きさの指定 (試作の報告の案 c: 文字と余白を一緒に変える `size`) | 持たない | 行ごとの指定では書けない例が、移行で出たとき |
| 古い変数の読み替え (互換の処理) | 持たない (移行の案内の表で足りる) | 利用アプリの移行で、書き換えの量が問題になったとき |
| 確かめていないこと | 強制カラーの画面、画面の倍率、印刷、右から左の言語、本物の Safari (Mac・iPhone) | それぞれの報告、または正式版の前の確認 |

- 主ボタンの文字のコントラストの最小は 4.62:1 (`#767676`)。段階 2 で、122 色 × 7 パレット × Chromium・WebKit を測った値。
- **次の作業** (オーナー「CSSの再設計が完了した段階で、正式版に向けた破壊的変更と未解決事項の棚卸しを改めてお願いします。未検証の描画中のunmountと、複数アプリ間の描画についても、正式版までの確認事項に含めてください。」): alpha.55 の公開のあとに、正式版に向けた棚卸しをする。

## 86. 2.0.0-alpha.54: toast の `clear()`、と この版で決めたことの一覧 (2026-12-20)

### 86.1 toast の `clear()` (オーナー「toastについては、(利用アプリ 1 本) の利用実態を踏まえ、clear()の追加を承認します。個別消去は見送ります。」。アプリ名は伏せた)

- **きっかけ**: 利用アプリ 1 本 (知らせを 1 つずつ出す。次の `show` の前と利用者の操作のときに、出ている物を全部閉じる) が、✕ を DOM から押して消していた。alpha.53 からは閉じる途中の toast も文書に残るので、閉じる途中の ✕ を除く処理も要っていた。`duration: 0` の toast をコードから消す方法が無かった。
- **決めたこと**: `s.toast.clear()` を足す。出ている toast を全部、✕ と同じ形で閉じる (閉じた見た目 `ric-toast__item--out` と `inert`、その要素自身の動きが終わってから外す)。閉じる途中の物はそのまま (動きをやり直さない)。同じ処理の中で clear のあとに `show` した物は残る。引数なし、戻り値なし。登録していない toast の clear は何もしない (閉じる物が無い。エラーは `show` が出す)。引数を渡すと開発用のビルドで知らせる (`clear(id)` が黙って全部を閉じないよう)。フォーカスが toast の ✕ にあるときは、✕ を押したときと同じく、inert になった描画の最後に外れて `<body>` へ (§85.5 のコアの処理。部品は何もしない)。
- **見送り: 1 件だけ閉じる手段** (`show()` が閉じる関数を返す形など)。使い道の 1 本は全部閉じれば足りる。1 件ずつの形にすると、全部閉じるためにアプリが控えを持つことになる。**再検討の条件**: 複数出ている toast のうち 1 つだけを閉じる必要のあるアプリが出たとき。
- **テスト**: unit `tests/ui/toast.test.ts` (10 件: 0・1・3 件、clear のあとの show、描く前の clear、閉じる途中、自動で消える時刻、登録なし、代入できない、引数の警告)。実ブラウザ `tests/browser/uiToast.test.ts` (5 件: 動きのあいだ文書に残って押せない、clear のあとの show、閉じる途中の動きは同じ物が続く、動きを減らす設定、✕ にフォーカスがあるとき)。先に書いて、Chromium 140・WebKit 26 で赤 (`clear is not a function`) を確かめた。
- **大きさ**: 本番の ui の gzip は CHANGELOG の alpha.54 の項。

### 86.2 この版で決めたこと (オーナー、2026-12-19・20)

| 件 | 決定 | 記録 | 再検討の条件 |
|---|---|---|---|
| 閉じた部品とフォーム | 現状維持 (資料の事実のまま) | §85.4 | 閉じた部品を含むフォームを送るアプリ、など。第一候補は「その部品だけ止めない」 |
| tweakPanel の folder | 6 部品と同じに止める (採用・実施) | §85.5 | — (CSS の共有は CSS の B 案の版で) |
| Firefox の閉じる動き | 現状維持、事実を仕様に | §85.6 | Firefox の対応、または利用者の報告 |
| collapseBox の最初の描画の動き | 現状維持、止める書き方を資料で紹介 | §85.7 | 書き方で足りないアプリ、指定の要望 2 件目 |
| toast の消去 | `clear()` を追加、1 件だけの消去は見送り | §86.1 | 1 件だけ閉じる必要のあるアプリ |
| 不具合の修正 (閉じた部品に残るフォーカス、描画の中の描画、WebKit のテーマの `!important`、collapseBox の key、textarea の margin) | 提案どおり | §85.5 (フォーカス・描画の中の描画)、CHANGELOG | WebKit の `!important` は、コアの `style` の書き込みにも同じ癖がある (`setProperty` に priority が無いと変わらない)。報告が無いので直さず事実として記録。再検討の条件: 利用アプリからの報告 |
| CI で Firefox と WebKit も走らせる (必須にする) | 提案どおり。テストは機能で分けた (Firefox の閉じる動きは §85.6) | `.github/workflows/ci.yml` (`continue-on-error` を外すのは、続けて緑になってから。ファイルのコメント) | — |
| アニメーションのサンプル 18 と、AI 向け資料の Animation の節 | 提案どおり | `examples/18-animation.html`、llms-full | — |

## 85. 閉じた部品を文書に残し、開閉の動きをブラウザに任せる (2026-12-19、2.0.0-alpha.53、オーナー「ブラウザ標準の仕組みを最大限に活用し、保険タイマーや終了イベントの監視を廃止する方針に賛成です。閉じた部品をDOMに残す方式を基本として、実装と検証を進めてください。」)

- **きっかけ**: alpha.52 まで、dialog・menu・popover・toast・collapseBox は動きの終わりを `animationend` / `transitionend` で待ち、来なければ 700ms の保険 (`ANIMATION_FALLBACK_MS`、§13) で終えていた。splitter は保険が無く、時間 0 で壊れた (§83)。保険があるせいで、700ms を超える動きは途中で切れ、時間 0 の collapseBox は最大 700ms 高さが固まった。調べた報告は v1 フォルダの `_response_to_animation_end_wait.md`。オーナーの問い「ブラウザがアニメーションの状態を管理しているのに、RicDOM 側でも終了時刻を管理する必要があるのか」への答えは「無い」。
- **決めたこと (2 つの形)**:
  - **待たない形** (dialog・menu・popover・tooltip・collapseBox・splitter。accordion は前から): 閉じた部品も文書に残し、`inert` を付け、`--open` の class を外す。隠すのは CSS (`transition` の `display … allow-discrete` と `@starting-style`、collapseBox と splitter は `visibility`)。state を変えた描画で DOM も変わり、閉じる動きはブラウザが描く。部品は動きの終わりを知らなくてよい。
  - **待つ形** (toast だけ): 閉じた項目は、その要素の有限で走っている動き (`el.getAnimations()`) の `finished` を `Promise.allSettled` で待ってから外し、外す前にもう一度確かめる。時刻は持たない。無限の動き (アプリのスピナー) は待たない。
- **消した物**: `ANIMATION_FALLBACK_MS`、部品の `onanimationend` / `ontransitionend`、menu と popover の「閉じる途中」の状態 (`isClosing`)、splitter の `isToggling` とタイマー、collapseBox の `duration` / `easing` / `isAnimating()` と高さを測る処理 (オーナー「collapseBoxのduration、easing、isAnimatingの廃止にも賛成です。」)。collapseBox は CSS grid の `0fr ↔ 1fr` と `.ric-collapse-box__inner` で開閉する。
- **フォーカス**:
  - dialog は、開いた描画のすぐあと (microtask) に最初のフォーカスを置く。今までは開く動きの終わり (0.2 秒、aqua は 0.6 秒) まで、フォーカスがどこにも無かった。
  - 閉じたとき、フォーカスを戻すのは、フォーカスが dialog の中か `body` にあるときだけ (ネイティブの popover と同じ)。閉じる途中でアプリがほかへ移したフォーカスは取り返さない。
  - 閉じた部品は `inert` なので、Tab で入らず、読み上げの対象にもならない。キーも受けない (menu と popover の「閉じる途中はキーを扱わない」は、状態ではなく `inert` で成り立つ)。
- **動きを減らす**: 部品の CSS の最後に `@media (prefers-reduced-motion: reduce) { * { --ric-duration: 0s !important } }`。アプリは何も書かない。`--ric-duration` を使うアプリの動きも止まる (同じ設定に従うので、それでよい)。時間 0 でも、待たない形は描画と同時に、待つ形は動きが無いのでその場で終わる。
- **ネイティブの `<dialog>.showModal()` は採らない**: 実験 (`_drafts/animation-2026-12/native/exp4.cjs`、Chromium 140 と WebKit 26) で、モーダルの dialog の外にある popover は、フォーカスもクリックも受けなかった。dialog の中から開いた menu を同じ portal の dialog の外に描く今の作り (topLayer.ts) が壊れる。再検討の条件: menu を開いた dialog の中に描く作りに変えるとき。
- **中断の確認**: `tests/browser/animationInterrupt.test.ts` (25 件)。開閉の連打、長い動き (2 秒)、動きの途中のテーマの変更、無限の動き、時間 0、動きの途中の unmount を、dialog・menu・popover・toast・tooltip・collapseBox・accordion・splitter で試し、最後に state と DOM とフォーカスが一致することを見る。先に書いて、alpha.52 では 11 件が落ちた。WebKit 26 でも同じ 25 件を走らせた (本体の設定は Chromium だけ。下書きの `_drafts/animation-2026-12/vitest.webkit.config.ts`)。
- **利用アプリへの影響**:
  - 閉じた dialog・menu の要素が文書にある。「閉じたら要素が無い」を見ている e2e は、`[role="dialog"]:not([inert])` や `--open` の class で見るよう書き換える。
  - collapseBox の `duration` を使う 1 アプリは、外側の要素に `--ric-duration` を書く。そのアプリが動きの時間に合わせて書いている JS のタイマー (220ms) は、要らなくなる (閉じた中身も文書に残るので、外すのを待たなくてよい)。e2e が待っている `ric-collapse-box--closing` は無くなった。
- **費用と、閉じた中身が文書にあることの影響**: 下の 85.1 と 85.2。

### 85.1 費用 (閉じた中身を文書に残さない alpha.52 と、残す alpha.53)

オーナー「以前計測した閉じたダイアログの評価コストは、実DOMを保持していない状態での結果です。今回の方式でも、初期表示、再描画、メモリ消費、再表示のコストを比較してください。」への答え。§73 の 8 番の計測 (上の alpha.49 の表) と同じページで、製品用のビルド、Chromium 140 (CPU 1 倍) と WebKit 26。下書きは `_drafts/animation-2026-12/measure-closed/` (`run.cjs`・`reopen.cjs`・`results*.json`)。「中身をいつも渡す」= `(s) => 中身`、「条件で作る」= `(s) => s.dlg.open ? 中身 : null`。

| 閉じた dialog | 初期表示 (createApp) ms 52 → 53 | 再描画 1 回 ms 52 → 53 | JS ヒープ MB 52 → 53 |
|---|---|---|---|
| 38 ノード × 1 | 1.8 → 3.1 | 0.03 → 0.16 | 1.60 → 1.62 |
| 38 ノード × 10 | 2.4 → 7.1 | 0.19 → 1.11 | 1.66 → 1.76 |
| 38 ノード × 50 | 4.4 → 14.0 | 0.81 → 5.40 | 1.77 → 2.16 |
| 502 ノード × 1 | 2.0 → 3.6 | 0.11 → 0.41 | 1.65 → 1.67 |
| 502 ノード × 10 | 4.6 → 12.5 | 0.63 → 4.69 | 1.72 → 2.38 |
| 5,002 ノード × 1 | 5.6 → 11.9 | 0.87 → 3.92 | 2.30 → 2.31 |
| 5,002 ノード × 10 | 20.0 → 67.3 | 8.14 → 37.88 | 1.60 → 8.80 |
| 38 ノード × 10、条件で作る | 1.9 → 2.6 | 0.04 → 0.22 | 1.66 → 1.68 |

- **再描画**: 閉じた中身も、開いた中身と同じように毎回比べる。プロファイルでは時間の大半がコアの差分 (`normalizeNode`・`patchChildren`・`patchAttributes`) で、閉じた部品に特有の無駄は無かった。閉じた dialog 1 個あたり、38 ノードで 0.014 → 0.13 ms、502 ノードで 0.08 → 0.40 ms。1 フレームの 10% (1.67 ms) を使うのは、alpha.52 では中身の合計が約 12,000 ノードからだったが、alpha.53 では約 500〜2,000 ノードから。WebKit も同じ傾向 (38 ノード × 50 で 0.48 → 3.54 ms)。
- **条件で作る形**でも、閉じた dialog の枠 (幕・見出し・✕・本文の箱) が文書にあるので、1 個あたり約 0.02 ms かかる (alpha.52 は約 0.002 ms)。
- **初期表示**: 閉じた中身の DOM も作るので、その分だけ増える。
- **メモリ**: 閉じた中身の DOM と、差分のために覚えておく前回の木の分だけ増える。
- **開き直し** (閉じきってから開き、ブラウザがスタイルと配置を計算し終えるまで): どちらの版もほぼ同じ (Chromium: 38 ノード 1.1〜3.2 ms、502 ノード 2.2〜2.9 ms、5,002 ノード 17〜25 ms。WebKit は 5,002 ノードで 34 → 11 ms と alpha.53 が速い)。大半はブラウザの配置の計算で、DOM を作る時間の差は小さい。
- **閉じる描画**: 条件で作る形は、中身を外す時間が閉じる描画に入る (5,002 ノードで 21 ms)。alpha.52 では同じ時間が動きの終わりにかかっていた。

### 85.2 閉じた中身が文書にあることの影響

オーナー「閉じた部品がDOMに残ることによるフォーム、フォーカス、外部リソースなどへの影響と、アプリ側で中身を条件付き生成した場合の閉じるアニメーションとの整合性も確認してください。」への答え。`_drafts/animation-2026-12/measure-closed/effects.cjs`、Chromium 140 と WebKit 26 で同じ結果 (違う所だけ書く)。

- **フォーカス**: 問題なし。閉じた dialog に Tab で入らない。閉じた中身の `autofocus` は、読み込み時にフォーカスを取らない。開いたときの最初のフォーカスは今までどおり。
- **フォーム**: アプリ全体を `<form>` で包むと、閉じた dialog の `name` 付きの入力欄も送信に入る (`FormData` に出る)。`inert` も `display: none` も送信からは外さない (ネイティブの `<dialog>` と同じ)。alpha.52 では閉じている間は入らなかった。
- **id**: 閉じた中身の id も文書にある。ページと同じ id があると、`getElementById` と `label for` は文書で先に来る方を指す。id はページ全体で 1 つにする必要が、閉じている間にも及ぶ。
- **読み込み**: 閉じた中身の `<img>` と `<iframe>` と `<audio>` は、ページを開いた時点で読み込まれる。`loading="lazy"` の画像は、Chromium は開くまで待ち、WebKit は読み込む。alpha.52 では開いたときに読み込んでいた。
- **音と動画**: 開いて鳴らした `<audio>` は、閉じても Chromium では鳴り続ける (`display: none` は再生を止めない)。WebKit は止まった。alpha.52 では閉じると要素ごと消えて止まっていた。
- **中身を条件で作る形と閉じる動き**: 閉じる描画で中身が消えるので、閉じる動きの間は空の枠が縮みながら消える (中身の高さ 300px の dialog: 開いて 324px、閉じ始めて 50ms で 23px)。alpha.52 も同じだった (閉じる途中も中身の関数を呼んでいた)。

### 85.3 閉じている間は中身を止める案 (試作。85.4 で採用)

85.1 と 85.2 の多くは「閉じている間も中身を比べ、文書に置く」ことから来る。dialog だけで試した (`_drafts/animation-2026-12/measure-closed/freeze-prototype.md`、本体には入れていない)。

- **作り**: 閉じている間は本文の箱を `island: true` (§2.5。コアは子孫を作らず比べない) にし、最後に開いていた描画の子を渡す。部品は「最後に開いていた中身」を 1 つ覚える。新しい API は無い。
- **結果** (Chromium 140、上と同じ条件。alpha.52 / alpha.53 / 試作):
  - 再描画: 38 ノード × 50 で 0.81 / 5.40 / 1.26 ms、502 ノード × 10 で 0.63 / 4.69 / 1.04 ms、5,002 ノード × 10 で 8.14 / 37.88 / 6.64 ms。
  - 初期表示: 38 ノード × 10 で 2.4 / 7.1 / 3.0 ms、5,002 ノード × 10 で 20.0 / 67.3 / 14.9 ms。
  - 開き直し: 3 つともほぼ同じ。
  - 一度も開いていない dialog は中身の DOM を作らないので、フォーム・id・読み込みは alpha.52 と同じ (開く前は何も読み込まない)。一度開いたあとは、alpha.53 と同じく文書に残る。
  - 中身を条件で作る形でも、閉じる動きの間は最後の中身が見える (324px → 閉じ始めて 50ms で 310px)。
  - 音は、Chromium では閉じても鳴り続ける (alpha.53 と同じ)。
- **残る費用**: 中身の関数は閉じている間も呼ばれる (alpha.52 と同じ)。呼ばないようにするには、部品が子を作るのを開いているときだけにする変更が要り、§6 の決まり 3 (「閉じた dialog の中身も毎回作る」) が「閉じている間は呼ばない」に変わる。
- **判断はオーナー** (オーナー「新しいAPIや管理状態の追加は、実際に必要性が確認されてから検討してください。」)。この案は部品ごとに状態を 1 つ足す (場所を持つ部品は場所ごと)。

### 85.4 止める方式をコアで、全部品に (2026-12-19、オーナー「停止方式をコアで実装する方針に賛成です。提案された5項目をdevelopで進めてください。」)

その前の依頼 (オーナー「すべての部品を一度開いて閉じた後の再描画時間、メモリ消費、フォームや外部リソースへの影響も確認してください。…閉じる動きが終わったら中身を解放する方式も検討してください。全部品で同じ管理方式を採用することが合理的かも含め…」) への比較は v1 フォルダの `_response_to_closed_content_modes.md`、試作は `_drafts/animation-2026-12/closed-modes/` (`prototype.diff`、`reopen.test.ts`)、計測は `measure-closed/` の `page2.html`・`run2.cjs`・`effects2.cjs`。

- **比べた方式** (dialog・popover・menu・collapseBox 各 10、accordion の項目 10、splitter 1、中身は各約 500 ノード。全部を 1 回開いて閉じたあと、Chromium 140):
  - 再描画: alpha.52 7.34 ms / 文書に残す 17.19 / 止める 4.10 / 止める+中身の関数を呼ばない 2.05 / 同じくコアで 2.06 / 閉じる動きのあと解放 1.55。
  - ノード数 10,083 / 46,314 / 46,314 / 46,314 / 46,314 / 302。JS ヒープ 2.81 / 5.69 / 5.37 / — / — / 2.14 MB。開き直しは、どれもほぼ同じ (ばらつきが大きく差は読めない)。WebKit 26 も同じ傾向。
  - 閉じている間に state を変えて開き直す 37 件 (6 部品 × 順番 6 通り + unmount): どの方式も Chromium と WebKit で通った。
- **採ったもの**: 止める方式。部品は中身を覚えず、コアが「島になる前に描いた子」を覚える (SPEC §2.5)。閉じている間は中身の箱を島にし、中身の関数を呼ばない (部品の指定 `lazy`、`src/ui/internal/component.ts`)。6 部品 (dialog・menu・popover・collapseBox・accordion・splitter の側) で同じ。tooltip は今のまま (中身は短い説明で、読み上げの参照先としていつも要る)。
- **解放する方式を採らなかった理由**: splitter に合わない (たたむたびにスクロール位置が戻り、iframe が読み直される)。splitter だけ止めると方式が 2 つになる。解放には 5〜6 部品で動きの終わりを待つ処理が要る (§85 の「待たない」と逆)。
  - **再検討の条件**: 閉じた中身の大きさ (メモリ・ノード数) が実際のアプリで問題になったとき、またはフォームや音のために閉じたら外す必要が報告されたとき。
- **フォーム** (オーナー「一度も開いていない部品と、開いてから閉じた部品で、同じstateにもかかわらずフォームの送信結果が異なる可能性があります。また、閉じている間にstateを変更すると、古いDOMの値が送信される可能性もあります。この点を検証し、対策の必要性を検討してください。」)。`_drafts/animation-2026-12/closed-forms/probe_forms.test.ts`、Chromium 140 と WebKit 26 で同じ:
  - 一度も開いていない部品の欄は送信に入らない。開いて閉じた部品の欄は、閉じたときの値で入る。閉じている間に state を変えても、送信は閉じたときの値 (指摘のとおり)。
  - 閉じた部品に空の `required` の欄があると、送信が止まる (`requestSubmit` で submit が起きない)。ブラウザはその欄を見せられない。閉じた `<details>` と同じ。
  - 試した対策: 閉じた中身を `<fieldset disabled>` に入れると、送信にも検査にも入らない (開く前と後で同じになる)。費用は、中身の箱が `fieldset` になること (ブラウザの既定の枠・余白・`min-inline-size: min-content` を消す CSS)、閉じる動きの間に中のボタンが `:disabled` の見た目 (`opacity: .45`) になること、ネイティブの `<details>` / `<dialog>` と振る舞いが違うこと。
  - **判断: 対策は入れず、事実を書く** (SPEC §10.3 の closed content、llms-full)。値は state から読む (RicDOM の欄は `bind…` で state と結ぶのが正規)。v2 を使うアプリの調べでは、閉じる部品を `<form>` で包んで送るアプリは無い (フォームを使う 1 本は、ページの本文の中だけ)。
  - **再検討の条件**: 閉じた部品を含むフォームを送るアプリが出たとき、または AI の評価で `FormData` から閉じた部品の値を読むコードが出たとき。その時は `<fieldset disabled>` を第一候補にする。
  - **オーナー決定 (2026-12-19)**: 「フォームについては、今回は本体に対策を入れず、仕様と注意事項を資料に明記してください。」「対応はalpha.54の検討課題とします。」→ alpha.53 は資料だけ (SPEC §10.3 の closed content、GUIDE の dialog の節、llms-full の Closed content)。**alpha.54 で検討する**: 上の再検討の条件を待たずに、`<fieldset disabled>` を含めて対策の要否をもう一度決める。
  - **alpha.54 の決定 (2026-12-19、オーナー「フォームは現状維持」)**: 本体は変えない (今の資料の事実のまま)。調べと試しは `_drafts/alpha54/forms/REPORT.md` (Chromium 140・WebKit 26 で 37 件、結果は同じ)。
    - `<fieldset disabled>` (案 b) は第一候補から外す。開閉そのもので送る・送らないが決まり、節に分けたフォームで利用者が閉じた節に入力した値を落とす (ネイティブの `<details>` と逆の結果)。「表示とデータは別」というオーナーの立場とぶつかる。
    - 開発用ビルドだけの警告 (案 c、本番 +7 B・開発用 +404 B) も入れない。閉じたときの値が古いかは中身の関数を呼ばないと分からず、正しい値 (利用者の入力 = state) にも出る。
    - **再検討の条件** (今までどおり): 閉じた部品を含むフォームを送るアプリが出たとき、または AI の評価で `FormData` から閉じた部品の値を読むコードが出たとき。**そのときの第一候補は「その部品だけ止めない」** (閉じても中身を作って比べる)。表示とデータを切り離せる唯一の形で、4 つの使い方すべてでネイティブの `<details>` と同じ結果になった。費用 (この節の計測で再描画 2.06 → 17.19 ms) をそのアプリで計ってから決める。
- **アプリから中身を外す** (オーナー「外部リソースや大規模なコンテンツを持つ部品について、必要に応じてアプリ側から中身を解放する方法が、既存の仕組みで実現できるか調査してください。」)。同じテストで:
  - その場の部品 (collapseBox・accordion・splitter): render で描かなくする (`s.showBox && s.box()`)。要素ごと外れ、また描くと中身の無い状態から始まる。
  - 浮かぶ部品 (dialog・menu・popover): state に作り直して入れる (`app.dlg = createDialog(…)`)。中身の無い状態から始まる。これは下の key の修正のあとで成り立つ。
  - 開閉をアプリが持ち (`open: (s) => s.show`)、`onOpenChange` の中で中身を外して `app.renderNow()` してから閉じても外れる。書くことが多く、すすめない。
  - `(s) => s.dlg.open && …` は外れない (閉じる描画で中身の関数を呼ばないため)。資料にそう書いた。
  - 音は `onOpenChange` で止める (Chromium は閉じても鳴り続ける)。
  - 新しい API は足さない。再検討の条件: 上の書き方では足りない例が出たとき。
- **途中で見つけて直した不具合 3 つ** (どれも alpha.52 にもある):
  - **浮かぶ部品の置き場所を位置で比べていた**: state で dialog より前に置いた toast を出すと、開いた dialog が作り直され、入力中の文字とフォーカスが消えた (alpha.52 の公開物で確かめた。`_drafts/animation-2026-12/measure-closed/toastdlg.cjs`)。部品を state で入れ替えると、新しい部品の閉じた要素に前の部品の中身が残った。置き場所の子に部品ごとの key を付けた (`collectPortalChildren`)。テスト `tests/browser/floatingPartsIdentity.test.ts`。
  - **浮かぶ部品の中身の中の部品が描かれなかった**: dialog の中の collapseBox・tabs・accordion・tooltip は「render の外で変える」呼び方とみなされ、何も描かなかった (開発用は廃止予定の警告)。renderPortal の間も描画中とした。tooltip は、場所の番号を振り直す時を「renderPortal」から「描画の処理の終わり」に変えた (dialog の中の場所が次の回の番号になり、ほかの場所の説明と入れ違ったため)。テスト `tests/ui/partsInFloating.test.ts`。
  - **戻す先が無いまま dialog を閉じると、フォーカスが閉じた欄に次のフレームまで残った**: その間の描画では欄が編集中とみなされ (§3.2)、同じ処理で開き直すと古い値が残った。閉じるとき、中に残ったフォーカスを外す。
- **テスト**: `tests/browser/closedContent.test.ts` (46 件: 開き直し 37、中身を作らない・呼ばない 6、フォームの事実 2、フォーカス 1)、`tests/island.test.ts` (島の切り替え 3)。WebKit でも通る。
- **サイズ** (gzip): コア 5,342 → 5,479 B (+137)、ui 26,089 → 26,260 B (+171、85 全体では alpha.52 から −502)。

### 85.5 tweakPanel の folder: 現状の問題点と改善の方向性 (2026-12-19、alpha.54 で採用・実施)

オーナー「tweakPanelについては、alpha.53では現状の問題点と改善の方向性を整理し、設計書に記録するところまでとしてください。」「対応はalpha.54の検討課題とします。」alpha.53 では本体を変えていない。

- **現状 (alpha.53)**: folder の見た目と開閉は accordion と同じ形 (見出しの `<button aria-expanded>`、本文の `role="region"`、閉じている間は `inert`、高さは `grid-template-rows` の 0fr ↔ 1fr)。ただし中身は、閉じていても描画のたびに全部作って比べる (`buildFolder` が開閉に関係なく `buildRows` を呼ぶ)。一度も開いていない folder の行も、最初から文書にある。`keys` の関数・`get` の行・folder の `rows` も、閉じた folder の分まで毎回呼ぶ。SPEC §10.3.3b に事実として書いた。
- **問題点**:
  1. **決まりの例外**: §85.4 で 6 部品は「閉じた中身は初めて開いたときに作り、閉じている間は止める」にそろえた。tweakPanel の folder だけが違い、資料に例外として書いている (原則 3「例外を作らない」)。
  2. **費用**: 閉じた folder の行も毎回作って比べる。パネルの行の数だけ、開閉に関係なく描画が重くなる。閉じた folder の `get` の行は、見えないのに毎回呼ばれる。
  3. **フォームの結果が 6 部品と違う**: folder の欄はいつも文書にあり、値はいつも今の state (6 部品は「開く前は無い・閉じたあとは閉じたときの値」)。tweakPanel のほうが state と一致しているが、同じ「閉じた中身」で結果が 2 通りある。
  4. **実装の重複**: 開閉の CSS (body・body-inner・`--open`) と ARIA の組み立てを、accordion と別に持っている。
- **改善の方向性 (おすすめ)**: 6 部品にそろえる。閉じた folder の `ric-tweak-folder__body-inner` を島にし、開いているときだけ `buildRows` を呼ぶ (部品の数行。API と管理する状態は増えない。開閉は今の `openFolders` のまま。入れ子の folder は、親が閉じると子もまとめて止まる)。そろえると問題点 1〜3 が消える。閉じている間に見せたい値は、今ある `summary` (閉じている間だけ見出しに出る) で足りる。
  - 4 の CSS の共有は、見た目を整理する CSS の B 案の版で一緒に決める。
  - 今のまま例外として残す案もある (パネルは小さく、閉じた欄もいつも最新)。採らない理由は、例外が 1 つ残ることと、閉じた中身の扱いを 2 通り覚えることになるため。
- **alpha.54 で確かめること**:
  - 利用アプリ (v2 で tweakPanel を使うのは 1 本、`openFolders` と `onOpenFoldersChange` で開閉を持つ) のテストが、閉じた folder の中の行 (`data-ricdom-tweak-key`) を探していないか。そろえると、一度も開いていない folder の行は見つからなくなる。
  - 行の多いパネルで、閉じた folder を止めたときの再描画の差 (§85.4 と同じ計り方)。
  - 閉じている間に state を変えて開き直すテスト (§85.4 の 37 件と同じ形) を folder にも足す。
- **alpha.54 で行ったこと** (2026-12-19、オーナー「tweakPanelの改善は採用してください。」): 上の「改善の方向性」のとおり 6 部品にそろえた。
  - `buildFolder` は、開いているときだけ `buildRows` と folder の `rows` を並べ、閉じている間は `ric-tweak-folder__body-inner` を島にする。API と部品が持つ状態は増えていない (開閉は今の `openFolders`)。一度も開いていない folder の行は文書に無い。入れ子の folder は、親が閉じていれば作られない。閉じている間は `keys` の `get` を呼ばない。`keys` を関数で渡したときの、その関数は今までどおり毎回呼ぶ (部品の props の決まり)。見出し (ラベル・summary・`aria-expanded`) は閉じていても毎回今の state で描く。
  - 確かめたこと: 利用アプリ (1 本) のテストは DOM を見ず、閉じた folder の行を探す所は無い (コードを読んだだけ)。再描画は、閉じた folder の多いパネル (10 folder × 200 行) で 1 回あたり約 16〜18 ms → 0.1〜0.2 ms (Chromium 140・WebKit 26、各条件 1 回の計測)。全部開いているときは前後で差なし。テストは `tests/browser/tweakFolderClosed.test.ts` (13 件、§85.4 の 6 順番と同じ形)。
  - フォーカス: 試作では、閉じた folder の中にフォーカスが残る穴 (state で閉じて、値を変えて同じ処理で開き直すと古い値のまま) を部品の中で直していた。同じ穴が accordion・collapseBox・splitter・menu・popover にもあった (dialog は alpha.53 の `leave` で直していた) ので、alpha.54 でコアの 1 か所に移した: コアが要素に `inert` を付けた描画の最後に、その中にフォーカスがあれば `blur()` する (`src/dom.ts` の `patchAttributes` が inert を付けた要素を覚え、`src/app.ts` の `doRender` の最後で確かめる。`inert` の値が前の描画と変わった要素だけ)。描画の途中 (patch の中) で外す形を一度入れたが、blur の処理がその場で同期に走り、そこからアプリが `renderNow()` を呼ぶと描きかけの木の上で描画が入れ子に走り、外側の描画が古い木を前の木として覚えて DOM と食い違ったので (`tests/browser/blurAfterRender.test.ts`)、描画の最後に移した。
  - 描画の中で描画しない: dialog の `leave()` が開いたボタンへフォーカスを戻す `focus()` も描画の途中 (`renderPortal` の中) で走り、欄の blur やボタンの focus の処理が `renderNow()` を呼ぶと、同じく入れ子の描画で DOM と前の木が食い違った (alpha.53 から)。フォーカスを動かす呼び出しを 1 つずつ動かす代わりに、`src/app.ts` の `doRender` を 1 か所で守る: 描画の途中に呼ばれた描画 (renderNow・render の差し替え) はその場では描かず印を付け、描画が終わった直後にもう一度描く。続けて描くのは 10 回までで、残りは次のフレーム (scheduleRender) に回し、開発用のビルドで知らせる (render の中で renderNow() を呼ぶ誤りで画面が固まらないように。alpha.53 まではスタックが尽きて例外)。予約した描画は rAF / setTimeout から来るので入れ子にならない。テストは `tests/browser/renderInsideRender.test.ts` と `tests/renderNowNested.test.ts`。
  - この守りを入れたあと、閉じた中身のフォーカスを inert を付けたその場で外す形 (小さい、本番 gzip で 33 B 少ない) に戻せるかを確かめた。入れ子の描画は起きなくなるが、blur の処理が描きかけのページの上で、前の描画の関数で走る (`blurAfterRender.test.ts` の 3 件目が `'A A'`、描画の最後で外す形は `'B B'`)。ブラウザが次のフレームで外すときと同じ「描き終えたページ・いちばん新しい関数」にそろえるため、描画の最後で外す形を残した。部品ごとの処理 (tweakPanel の試作の分と dialog の `leave` の分) は消した。テストは `tests/browser/focusLeavesInert.test.ts` (7 部品、ほかに外のフォーカスに触らない 2 件)。
  - 既存のテストで直したもの: 一度も開いていない folder の行を前提にしていた 3 件 (`tests/ui/tweakPanel.test.ts` 2 件、`tests/browser/uiTweakPanel.test.ts` 1 件) と、行を数える 2 件 (`tests/browser/uiControlFont.test.ts`。folder を開いて描くようにし、summary は閉じた folder を 1 つ置いて確かめる)。確かめる中身は変えていない。
  - 資料: SPEC §10.3 (closed content) と §10.3.3b・§10.6、GUIDE §7・§8、llms-full の Closed content と `TweakKeyOverride`。
  - 問題点 4 (CSS の共有) は今回はしていない。CSS の B 案の版で決める。

### 85.6 Firefox の閉じる動き: 今のまま、ブラウザの対応で決まることを仕様に書く (2026-12-20、2.0.0-alpha.54、オーナー「Firefoxの閉じるアニメーションは現状維持とし、ブラウザの対応状況に応じた動作を仕様として明記してください。」)

- **事実**: dialog (本体と幕)・menu・popover・tooltip は、閉じた要素を `display: none` で隠し、`transition: … display … allow-discrete` で閉じる動きの終わりまで見せる (§85)。`display` を transition しないブラウザでは、閉じた描画でその場で隠れる (閉じる動きが出ない)。公開資料では Chrome・Edge 117、Safari 17.4 から対応、Firefox は未対応 (141 を含む。Mozilla bug 1834877)。CI の Firefox 141 で、閉じる途中が見えることを確かめるテスト 9 件が落ちて分かった (animationInterrupt の長い動き 3、uiFloatingClosingKeys 6)。開く動き (`@starting-style`) は出る。state・inert・フォーカス・キーは同じ (どれも動きを待たないので)。アプリ自身の要素を `display … allow-discrete` で隠すとき (llms-full の Animation の表、サンプル 18 の 2 番) も同じ。toast (自分の動きの終わりで外す)・collapseBox・accordion・splitter・tweakPanel の folder は `display` を使わないので、Firefox でも閉じる動きが出る。
- **試して採らなかった物** (`_drafts/alpha54/wp2/REPORT.md`、Chromium 140・WebKit 26、閉じた dialog・menu・popover・tooltip 各 10 個 × 約 500 ノード、5 回の中央値):
  - **A: `visibility: hidden` で隠す** (collapseBox と同じ形、CSS +10 B): Firefox でも閉じる動きが出る形になる。代わりに、閉じた中身のスタイルが計算され続け、テーマ・文字の大きさの切り替えが Chromium 0.4 → 23〜35 ms、WebKit 1 → 67〜93 ms。tooltip の中身が大きいと初回描画も 11.7 → 29.1 ms (Chromium)。閉じた中身の `@keyframes` が開き直しで頭から走らない (サンプル 18 の「開くたびに 1 行ずつ出る」が 2 回目から出ない)。閉じた中の無限の動きが止まらない (何もしない 2 秒でスタイル計算 0 → 121 回)。
  - **B: A + 閉じた子孫に `animation-name: none !important`**: 動きの 2 つは戻るが、費用は A と同じ。ricdom が利用者の CSS を `!important` で上書きする例外の規則になる。
  - **D: A + 閉じた部品に `content-visibility: hidden`**: Chromium は費用が今と同じに戻る (テーマの切り替え 0.4 ms) が、WebKit 26 では閉じる動きの始め (約 50 ms) から中身が描かれず枠だけが薄れていく (画素で確かめた)。WebKit のテーマの切り替えも 30〜42 ms。Firefox で効くかは分からない。
- **決めたこと**: 今のまま (`display`)。資料に事実を書いた (SPEC §10.3 の「The closing animation depends on the browser」、llms-full の Animation の節、サンプル 18 の 2 番の文)。本体は変えていない。
- **テスト** (ブラウザの名前でなく、機能で分ける): `tests/_helpers/displayTransition.ts` の `DISPLAY_TRANSITIONS` は、`transition: display 1s allow-discrete` の要素を `display: none` にして、同じ処理の中でまだ表示されているかを見る (Chromium 140・WebKit 26 で true)。落ちていた 9 件はこれが true のときだけ走らせる。対のテスト (`tests/browser/closingWithoutDisplayTransition.test.ts` 5 件と、uiFloatingClosingKeys の最後の describe 3 件) は、閉じた描画でその場で隠れる・押せない・フォーカスが入らない・state と DOM とフォーカスが一致する・キーが入力欄に届くことを、どのブラウザでも確かめる。対応しているブラウザでは `transition-behavior: normal !important` を当てて同じ状態を作る。Chromium でこの状態をファイル全体に当てると、Firefox で落ちたのと同じ 9 件が同じ所で落ちる (Firefox と同じ状態になっていることの確かめ。`_drafts/alpha54/wp4/`)。
- **再検討の条件**: Firefox が `display` の transition に対応したとき (そのときは CI で 9 件が走ることを確かめるだけ。本体は変えない)、または Firefox の利用者から閉じる動きについて報告が来たとき。

### 85.7 collapseBox の最初の描画の開く動き: 今のまま、止めたいアプリの書き方を資料で紹介 (2026-12-20、2.0.0-alpha.54、オーナー「collapseBoxの初期表示時のアニメーションも現状維持とします。ただし、必要なアプリだけが初期表示時のアニメーションを抑制できる簡潔な方法があれば、資料で紹介してください。」)

- **事実** (alpha.53 から。alpha.54 で資料に書いた): 開いた状態で新しく作られた箱は `@starting-style` で 0 から開く。アプリの最初の描画で開いている箱も同じで、ページを開くと開く動きで現れる。
- **新しい API は足さない**。紹介する書き方 (資料: SPEC の `createUiCollapseBox`、llms-full の collapse box):
  - CSS `.starting * { --ric-duration: 0s !important; }`、マウント先 `el` に `el.classList.add('starting')` → `createApp(el, …)` → `el.offsetHeight` → `el.classList.remove('starting')`。
  - クラスはアプリのマウント先に付ける (統括の指示、オーナーの決まり「同じページのアプリは互いに独立。ページ全体の切り替えを使わない」)。最初の案は `<html>` に付けていた。`createApp` とテーマはマウント先の `class` に触らない (`dom.ts` が `class` を書くのは自分が描いた要素だけ、テーマは `style` と `data-ricdom-theme` だけ。テストでも確かめる)。`el.offsetHeight` はページ全体の配置を計算させるので、マウント先の中のスタイルも計算される。
  - 最初の描画で作られた物は、ブラウザが `offsetHeight` でスタイルを計算したときに時間 0 で transition を始める (= 動かない)。戻したあとに `--ric-duration` が変わっても、`grid-template-rows` は変わらないので動きは起きない。あとで開いた箱・あとで足した行の箱は今までどおり動く。最初の描画で開いている dialog や、アプリの `@starting-style` も同じく動かない (最初の描画のすべてに効く)。
  - `!important` が要るのは、テーマ (`createTheme`・`applyTheme`) がマウント先の style に `--ric-duration` を書くため。マウント先に `0s` を書く形は、テーマに上書きされて効かなかった。
- **試した形** (`_drafts/alpha54/wp4/collapse/`、`transitionrun` のできごとで数えた。`getAnimations()` や大きさの読み取りはスタイルの計算を起こして結果を変えるので使わない。Chromium 140・WebKit 26、テーマなしと aqua、各 2 回):
  - すぐ戻す: 両方で動く (止まらない)。
  - `offsetHeight` (または `getComputedStyle(document.body)`) のあとで戻す: 両方で止まる。あとの箱は動く。
  - rAF 1 回のあとで戻す: **Chromium では動く**、WebKit は止まる。時刻に頼る形なので資料に載せない。
  - rAF 2 回のあとで戻す: 両方で止まる。ただしフレームの知識が要るので、同期の `offsetHeight` の形を選んだ。
  - CSS だけ (アプリの根の要素に `@keyframes { from, to { --ric-duration: 0s } }` を 1ms): WebKit は止まるが、**Chromium では止まらない** (新しく作られた子は、親の動きの値でなく元の値で最初の transition を始めた)。載せない。
- **テスト**: `tests/browser/uiCollapseBox.test.ts` の「最初の描画の開く動きを止める書き方 (資料の例)」。資料と同じ形 (マウント先のクラス) で、テーマ (aqua) 付き。同じ処理の中で作った同じページのもう 1 つのアプリの開いた箱は、その最初の描画で動く。`offsetHeight` の行を外すと Chromium・WebKit とも落ちる。Firefox は CI で確かめる。
- **再検討の条件**: この書き方で足りないアプリが出たとき (例: 最初の描画のあとに非同期で行を描くアプリが、その行も止めたいとき)、または最初の描画を止める指定を求める報告が 2 件目になったとき。

## 84. class の配列に false / null / undefined を入れられる: 実行時・型・資料をそろえる (2026-12-18、2.0.0-alpha.52、オーナー「class配列の型については、実行時の挙動と型定義・資料を一致させる方針に賛成します。」)

- **きっかけ**: アニメーションの調査のサンプルが `class: ['drawer', s.open && 'open']` と書いた。`children` が `cond && node` を受けるので、同じ書き方を `class` にも書くのは自然 (既知から推論できる)。
- **事実 (調べて分かった)**:
  - コアは前から配列の中の偽の値を取り除いていた (`normalizeClass` の `filter(Boolean)`)。型 `ClassValue` は `string[]` で通らず、SPEC にも書いていなかった。
  - **ui の部品は取り除いていなかった**。部品は呼び出し側の class を `mergeClass` で自分の class に連結してから渡すが、配列を `join(' ')` していたので、`uiButton({ class: ['x', false] })` は `class="ric-button x false"` になっていた。コアの要素と部品で同じ値の結果が違う (例外) = 不具合。
- **直したこと**: `ClassValue` を `string | (string | false | null | undefined)[] | Record<string, boolean>` に。`mergeClass` も偽の値を取り除く (サイズは CHANGELOG)。SPEC の表、llms-full の表、CHANGELOG。
- **入れなかった物**: 入れ子の配列 (`['a', ['b', 'c']]`)、数の 0。実行時はどちらも今までどおり (入れ子は文字列化されて 1 つの class 名になる、0 は取り除かれる) で、型は受けない。再検討の条件: 利用アプリや AI の評価で、入れ子の配列を書く例が出たとき。
- テスト: `tests/classArray.test.ts` (5 件。直す前は ui の 3 件が落ちて、型の検査で 8 か所が通らなかった)。

## 83. splitter のたたみに、時間切れの保険を入れる (2026-12-18、2.0.0-alpha.52、不具合の修正)

アニメーションの統一設計の調査 (v1 フォルダの `_response_to_animation_unified.md` §2.3) で見つかった不具合。統括が失敗するテストで再現してから直した。

- **事実**: `--ric-duration: 0s` で splitter をたたんで開くと、サイドパネルに `overflow: hidden` と行内の `transition` が残り、枠より大きい中身をスクロールできなくなる。時間 0 の transition はブラウザが走らせず、`transitionend` が来ない。splitter だけ、終わりを `transitionend` だけで待っていた (dialog・menu・popover・toast・collapseBox には §13 の保険 `ANIMATION_FALLBACK_MS` がある)。アプリの CSS の `transition: none` や、表示されていない splitter でも同じことが起きる。
- **なぜ急ぐか**: alpha.51 の `llms-full.txt` が、「動きを減らす」設定に合わせる規則として `--ric-duration: 0s !important` を案内している (§81 で、資料の誤りを直したときに載せた)。この規則を入れた splitter のあるアプリが壊れる。載せたとき、dialog・toast・menu・tooltip・accordion は確かめたが、splitter と collapseBox は確かめていなかった。**教訓: 「全部の部品に効く」規則を資料に載せるときは、動きを持つ部品を全部並べて確かめる** (一覧は上の文書の §2.1)。
- **直し方**: ほかの部品と同じ保険を足した (最小の変更)。開閉が変わった描画でタイマーを張り、`transitionend` と保険のどちらが先でも 1 回だけ終える。前の動きの保険は、次の開閉で捨てる (捨てないと、あとの動きを途中で打ち切る。テストで確かめた)。
- **残る事実**: 時間 0 のとき、スクロールできるようになるまで 700ms かかる。上の文書の「決まり 2」(終わりを要素自身の動きに聞く) を採れば 0ms になるが、部品 6 つの待ち方を変える話で、オーナーの判断待ち。
- **費用**: `ricdom-ui.iife.min.js` gzip 26,740 → 26,763 B (+23 B。class の修正と合わせた alpha.52 の最終は 26,762 B)。
- テスト: `tests/browser/uiSplitter.test.ts` に 3 件 (時間 0 / ふつうの時間は transitionend で終える / 前の保険があとの動きを打ち切らない)。
- 直していないこと (同じ調査で分かった不ぞろい。統一設計の判断と一緒に決める): たたんだ側に `inert` が付かない、子の transition の終わりを自分の終わりと取り違える、collapseBox が変数を見ない。

## 82. key 付きの並べ替えは、ブラウザにあれば `moveBefore` で移す (2026-12-18、2.0.0-alpha.52、オーナー「moveBeforeの検討…を進めてください。専用APIの追加は不要です。」)

アニメーションの調査 (v1 フォルダの `_response_to_animation_design.md`) で出た事実: key 付きの並べ替えで DOM の中を移された要素は、`@keyframes` が 0 秒に戻り、transition が打ち切られる。`insertBefore` で移すと、要素が一度 DOM から外れた扱いになるため。`Element.moveBefore()` は外さずに移す。

- **入れた場所**: `src/dom.ts` の `patchChildrenByKey` の、使い回す要素を置く 1 行。API は増えない。どの要素を移すか (§ alpha.44 の決まり) は変えていない。
- **実測 (Chromium 140、`_drafts/movebefore/raw*.cjs` と `tests/browser/reorderKeepsMotion.test.ts`)**: 移された要素の `@keyframes` は続きから走る、transition は途中の値から続く、スクロール位置が残る、`<iframe>` が読み直されない (`insertBefore` では読み直しが 1 回、中の状態も消える)。
- **例外を 1 つ入れた: フォーカスのある要素を含む要素は、従来どおり `insertBefore` で移す**。実測で、Chromium 140 の `moveBefore` は、フォーカスのある入力欄ごと移すと、`document.activeElement` も `:focus` もそのままなのに、選択位置が `[0, 0]` になり、キーを打っても `keydown` だけが届いて文字が入らない (`setSelectionRange` を入れ直すと直る。`focus()` だけでは直らない)。利用者には「フォーカスの輪はあるのに打てない」と見える。既存のテスト (`focusOnReorder.test.ts` の 2 件) がこれで落ちて分かった。
  - 選んだ形: 移す前に `heldFocus` (描き直しの前にフォーカスがあった要素、§57 で入れた物) を含むかを見る。含むなら今までの道 (`insertBefore` → app.ts がフォーカスを戻す → カーソルは要素が覚えている) をそのまま通る。alpha.38 からの動きとテストが、この要素については 1 つも変わらない。
  - 見送った形: `moveBefore` のあとで選択位置を入れ直す。保存と復元のコードが要り (見積もり +40〜60 B)、contenteditable と IME の扱いが別に要る。
  - 残る事実: フォーカスのある行だけは、並べ替えで動きがやり直しになる (今までと同じ)。SPEC に書いた。
- **新しく作った要素には使わない**。親の無い要素を `moveBefore` に渡すと例外になるので、`targetDom.parentNode === parentEl` を見る。使い回す要素は必ず `parentEl.childNodes` から取っているので、この条件で足りる。
- **費用**: コア gzip 5,318 → 5,342 B (+24 B)。書き方を 2 通り計った (`(a || b).call(…)` の形は +4 B 大きかった)。
- **TypeScript**: lib.dom (5.9.3) に `moveBefore` がまだ無いので、`dom.ts` の中だけで型を足した。
- **新しい版での事実**: Chromium 156 (Claude のデスクトップアプリの中のブラウザ) では、同じ操作で選択位置が `[2, 2]` のまま残り、続きが打てた (`_drafts/movebefore/caret.html` を開いて `moveIt()` → 1 文字打つ)。140 と 156 の間のどの版で直ったかは確かめていない。利用アプリの Electron の版はまちまちなので、例外は残す。
- **確かめていないこと**: Firefox (Playwright の Firefox が開発機で起動しない。Windows の side-by-side のエラー)。Chromium 141〜155。IME の変換中の要素を移したとき。
- **再検討の条件**: 利用アプリの Electron がどれも「直った版」以上になったと確かめられたとき (直った版の特定が先。`_drafts/movebefore/raw2.cjs` を各版で回す) → フォーカスの例外を外すかを検討する (外すと blur / change のイベントも出なくなり、「blur で確定」の処理が並べ替えで走らなくなる。動きが変わるので、利用アプリに知らせてから)。
- ついでに分かったこと (未対応、オーナーに提案): `class` の配列の中の `false` は、実行時は取り除かれる (`filter(Boolean)`) が、型は `string[]` で通らず、SPEC にも書いていない。`children` は `cond && node` を受けるので、同じ書き方を `class` でも書きたくなる (アニメーションの調査のサンプルが実際にそう書いていた)。

## 81. 2.0.0-alpha.51: 呼んで変える書き方に開発用の警告、版の不一致の検出、資料の例を開発用のビルドに統一 (2026-12-18、オーナー承認「alpha.51の予定3項目も承認します。」)

§80 で決まった 3 項目の実装の記録。どれも本番用のビルドの動きは変えない。

- **1. 呼んで変える書き方 (`s.dlg({ open: true })`) に、開発用の警告** (2.0.0-alpha.50 で廃止予定にした。2.0.0 で削除)。
  - 入れた場所は `src/ui/internal/component.ts` の `guard.part` の「render の外で呼ばれた」分岐の 1 か所。部品ごとに 1 回。
  - 文は書き直し方を名指しする: 指定が 1 つなら `s.key.open = …`、2 つ以上なら `Object.assign(s.key, { title: …, open: … })`、子なら `s.key.children = […]`。値は出さない (オブジェクトや関数が来るため)。
  - 知らせないもの: 作るとき、render の中で描くとき (指定を渡しても)、render の外で何も渡さずに呼んだとき (変える物が無い)。
  - **アプリに置いていない部品では出さない**。host が無いと、render の中か外か分からない (render の中で作った部品を、その場で呼んだ場合も同じ分岐に来る)。そちらは今までどおり「not registered」のエラーが出る。誤った案内を出さないほうを選んだ。
  - 本番用に残さないための事実 (実測): 開発用の `if` の中で `const` を宣言すると、esbuild は `if (false) { … }` を消さずに残した (`ricdom-ui.iife.min.js` が gzip +170 B)。宣言をやめ、「知らせた」の印は指定の検査と同じ `told` に入れた (変数を足すと +4 B 残る)。結果は 26,744 → 26,740 B。
  - テスト: 既存のテストで呼ぶ形を使っていた約 35 か所を分けた。呼ぶ形そのものの動きを見るテスト (`partsUnified` の「変える」、`callConvention`、`partAssign` の比較、`partChildrenGiven`、`partProps`) は残し、`allowCallToChange()` (tests/_helpers/console.ts) でこの知らせだけを受け取る。ほかは代入に直した。2.0.0 で削除するときは `allowCallToChange` と `CALL_TO_CHANGE` を使っている所を消す。
  - 読み直しで見つけた漏れ: SPEC に呼ぶ形の例が 6 か所、ソースのコメント (accordion・collapseBox・splitter・tabs) に 5 か所残っていた。collapseBox の 1 つは JSDoc で、型定義と llms-full.txt に出る。代入に直した。alpha.50 の読み直しは README・GUIDE・SPEC の「規則 2」だけを見ていた。**呼ぶ形を探すときは `\w+\(\{ ?(open|value|size|openFolders|palette)` で文書とソースの全体を引く**。
- **2. 版の不一致の検出**。開発用の IIFE 2 本 (`ricdom.iife.js`・`ricdom-ui.iife.js`) の footer に 1 文。読み込まれたときに `globalThis.ricdom.version` と `globalThis.ricdomUI.version` を比べ、両方あって違えば `console.warn`。
  - 比べるのは、あとから読まれたファイル。開発用 2 本なら、どちらを先に読んでも気づく。片方だけが開発用のときは、開発用をあとに読んだ場合だけ気づく (本番用も `version` は持っている)。**気づかない組み合わせ**: 開発用 → 別の版の本番用の順と、本番用 2 本 (本番用には入れていない。0 B)。公開する .tgz と前の版の本物のファイルを組み合わせた確認で、最初の説明 (「片方が開発用なら気づく」) が誤りだと分かり、文書とテストを直した。先に読まれた開発用が待ってから比べる形 (`load` を待つなど) は、二重の知らせを防ぐ印が要り、仕組みが増えるので入れていない。**再検討の条件**: 開発用と本番用を混ぜて読んで版がずれた報告が出たとき。
  - ESM / CJS には入れない (1 つのパッケージから両方を読むので、ずれない)。
  - md-editor は `version` を持たないので比べない。**再検討の条件**: md-editor の版がずれて困ったという報告が出たとき (`version` を足すのは公開 API の追加になる)。
  - 大きさ (gzip): `ricdom.iife.js` 8,498 → 8,577 B、`ricdom-ui.iife.js` 36,373 → 36,459 B (1. の警告を含む)。
  - テストは実ブラウザ (`tests/browser/versionMismatch.test.ts`)。dist のファイルの版の文字列を書き換えて、別の版の代わりにする。
- **3. 資料の例を開発用のビルドに統一** (オーナー「AI向け資料だけでなく、人間向けREADMEも含めて統一してください。開発時は開発用、公開時は本番用という原則を共通にします。」)。
  - 直した文書: README (英・日)、GUIDE、TUTORIAL (英・日)、サイトのトップ (静的な入口と、それを読んで描く部分)、`docs/llms/llms.md`・`llms-full.md` と `docs/llms/examples/*.html` (→ llms.txt・llms-full.txt)。例の `<script>` は `.iife.js`、各文書に 1 回「公開するときはファイル名に `.min` を足す。動きは同じ」。
  - **線引き**: 読者が写して書きはじめる例は開発用。サイト自身のページ (`site/*.html` の自分の `<script>`) とサンプル (`examples/*.html`) は、公開している物なので本番用のまま。これも同じ原則の適用 (公開時は本番用)。サンプルを開発用で動かして警告 0 件を見る検査は入れていない。**再検討の条件**: サンプルを写したアプリが、開発用に替えたら警告が出たという報告が出たとき。
  - 検査: `tests/docsDevBuild.test.ts` (例の `<script>` がすべて `.iife.js`、各文書に `ricdom.iife.min.js` の記述)。`scripts/checkLlms.mjs` は完成したページを 2 回動かす (書いたとおり = 開発用で警告 0 件、`.min` を足した形でも同じ操作が通る)。`scripts/examplesSmoke.mjs` のトップの検査も `.iife.js` に。
  - llms-full.txt の「Messages and causes」に、1. と 2. の文を足した。
- **資料の誤りを 1 つ直した** (アニメーションの調査で見つかった): llms-full.txt の「`prefers-reduced-motion` は部品が守っている」は事実と違った。守るのは progress だけで、dialog・menu・popover・toast・tooltip・accordion は `--ric-duration` (200ms) のまま動き、collapseBox は自分の `duration` で動く。文を事実に直し、止める CSS の規則 1 つ (`[data-ricdom-theme] { --ric-duration: 0s !important }`) を載せた。Chromium で「動きを減らす」を入れて確かめた (規則なし 0.2s、規則あり 0s で、どれも閉じ終わる)。部品そのものを直すかは、アニメーションと CSS の再設計の判断 (オーナー待ち)。
- **確かめていないこと**: チャットの AI のプレビュー欄が console の警告を見せるか (§80 と同じ)。開発用のファイルのまま公開されたページが増えるか (費用は §80 の事実 3: gzip でコア +3.3 KB、ui +9.7 KB、描画の時間は差が測れない)。

## 80. AI 4 件の評価 (2 回目) への対応: `palettes`、`closeLabel`、資料は代入を教える、llms.txt だけで書けるようにする (2026-12-18、2.0.0-alpha.50、オーナー決定「1〜5：採用。alpha.50に反映してください。」)

- **きっかけ**: オーナーが 4 つの AI (Grok、Gemini、ChatGPT、Claude) に alpha.49 でリバーシを書かせた。3 件は API の間違い 0・開発用の警告 0。Gemini だけ、サイトのトップの HTML しか読めず、`window.ricdom.ui` と推測して ricdom/ui も CSS も読み込まなかった。
- **物差しを足した (オーナー)**: 「AIが間違えずに書けるかに加えて、AIに余計なコードを書かせていないかも評価してください。」「利用者が書くコードと覚える規則を減らすことを重視し、追加と同時に廃止・簡略化も積極的に検討してください。」以後の評価では、間違いの数・ライブラリの知識の書き写し・決まり文句を、別々に数える。
- **入れたもの (1〜5)**:
  1. サイトのトップの静的な部分 (`.site-static`) に、ricdom/ui の最小の例 (CSS、スクリプト 2 本、グローバル `ricdom` と `ricdomUI`)。例は llms.txt の最初の例と同じ物で、`tests/docsCdnVersion.test.ts` が食い違いを止める。画面の側は、その `<pre>` から読む (書くのは 1 か所)。
  2. 待ち方の例 (llms-full §10、サンプル 17) に上限時間 (2 秒)。実ブラウザで再現した 2 つの場合: 表示されていないページでは transition の `finished` が 3 秒待っても来ない、`infinite` のアニメーションが 1 つあると終わらない。待つ関数をコアに入れる件 (§71.4) は、使ったのが今回も 1 件なので見送りのまま。
  3. `bindCheckbox(s, 'hints', { onchange: save }, 'Show hints')` の例 (props とラベルの順を 1 件が推測していた)。
  4. 部品が持つ値は部品から読む (`s.tabs.value`)。state に写しを持たなくてよい、と規則 4 の下に書いた。
  5. `closeLabel`: dialog と toast の ✕ の `aria-label`。`'Close'` で固定だった。ricdom/ui の中で、アプリが変えられない英語の文はこの 2 か所だけだった (src/ui を調べた)。
- **toast も指定を持つ部品にした**: `closeLabel` を入れる先として、`createToast(props?)` をほかの部品と同じ形にした。「指定を持たない唯一の部品」という例外と、警告 `…() takes no arguments`、それ専用の入口 (`noArgs`) を消した。規則が 1 つ減り、ui の大きさは 3 B 減った (26,748 → 26,745 B)。
- **資料は代入だけを教える (6 番の先行分)**: 部品の変え方が 3 通り (代入、`Object.assign`、render の外で指定を渡して呼ぶ) あるという指摘が 2 件。llms-full・GUIDE・チュートリアル・V1_VS_V2・サンプル 05 と共通ナビを、代入 (`s.dlg.open = true`) に揃えた。呼ぶ形はこの版でも動き、SPEC には事実として残した。
- **6 番の調査 (呼ぶ形での変更の廃止。オーナー「廃止を前提に影響を調査してください。一括変更時の通知の原子性にも注意してください。」)**。**決定 (オーナー、調査の報告のあと): 「呼ぶ形での状態変更は、alpha.51で開発用警告、2.0.0で削除する2段階で進めてください。」** alpha.50 では動きを変えていない。
  - ライブラリ自身は、この道に頼っていない (呼んでいるのは `guard.part` の 1 か所だけ)。
  - 取り込み側 (いまの記法の 11 アプリ): render の外で呼んで変えているのは 2 か所。App-Q の splitter (`size` 1 つ) と、App-B のテーマ (4 つの指定を 1 回で。テーマには `onXChange` が無い)。子を渡す形と、順番に意味がある形 (`returnFocus`) は 0。古い記法 (`app.use`) のままのアプリが約 10 あり、こちらは移行のときに一緒に直る。
  - テスト: 呼ぶ形を例外にして回すと、unit 1,261 のうち 22 ファイル 101 件が落ちた (代入に書き換える機械的な直し)。
  - 原子性: 呼ぶ形は「全部の指定を入れてから、変わった指定ごとに `onXChange` を呼ぶ」。代入を並べる形と `Object.assign` は、1 つ入れるごとに呼ぶ (描画は、どれも 1 回にまとまる)。違いが見えるのは、`onXChange` の中でその部品のほかの指定を読むときだけ。`onXChange` を 2 つ持つ部品は splitter だけ (`onSizeChange` と `onOpenChange`)。取り込み側に、この違いに頼る書き方は無かった。
  - 案: α = 代入の順で決める (「`onXChange` のある指定を最後に」。alpha.50 の資料はこれ)、β = 通知を次の描画の前にまとめる (同期で呼ばれるという今の決まりが変わり、規則が 1 つ増える)、γ = まとめて変える専用の関数を足す (経路が増える)。統括のおすすめは α。
  - 廃止の形の案: render の外で指定を渡して呼んだら、開発用で `ricdom: …: change a prop by assignment` と知らせる (黙って無視しない)。`create…` (場所を持たない部品) は型から呼び出しを消せる (TypeScript が止める)。`createUi…` の「render の中で指定を渡して描く」は残る (tooltip が使う)。
- **7 番 (`s` と `app`)**: 変えない。オーナー「現状維持。状態へのアクセス経路は増やしません。」
- **8 番の計測 (閉じた dialog の中身)**: Chromium 140、公開済みの alpha.49、`renderNow()` 400 回の中央値。
  - 閉じた dialog のコストは、関数で渡した中身のノードを作る時間と、その使い捨てのメモリだけ。DOM は増えず、差分も走らない。
  - 素のタグで 1 ノード約 0.13 µs、部品で約 0.29 µs。設定 dialog 1 つ (38 ノード) で +0.015 ms (1 フレームの 0.1%)。38 ノード × 50 個で 0.64 ms (3.8%)、× 200 個で 2.25 ms (13.5%)。502 ノード × 200 個 (合計 10 万ノード) で 12.4 ms (74%)。
  - 1 フレームの 10% を使うのは、閉じた dialog の中身の合計が約 12,000 ノード (CPU を 4 倍遅くした条件では約 2,000 ノード) から。
  - 値で渡す形と、`(s) => s.dlg.open && 中身()` は、200 個でも 0.3 ms 未満。
  - §73.4 の条件 (「計って問題になったという報告」) は、ふつうの大きさのアプリでは満たさない。**決定 (オーナー): 「閉じたDialogは現状維持とし、今回の計測結果を残してください。」** 上の数字がその記録。次に同じ指摘が来たら、中身の合計のノード数を聞いて、この表と比べる。
- **9 番 (テーマの候補の一覧の公開。オーナー「採用寄りで検討してください。…定義の二重管理なしで公開する方法を検討してください。」)**。**決定 (オーナー、試作の報告のあと): 「`palettes` は公開してください。`densities` と `fontSizes` の公開は、後述のCSS設計の再検討まで保留します。」**
  - いまは名前が 3 か所にある (型、警告用の配列、三項演算子の連なり)。試作は、名前 → 変数の表 `Record<ThemeName, ThemeVars>` を 1 つ置き、公開する一覧 `palettes`・`densities`・`fontSizes` も、警告の文も、値の選択も、そこから作る。名前を書くのは型と表の 2 か所になり、食い違えば型のエラーで止まる。
  - 試作の結果 (3 つとも公開): 型検査と ui の unit 828 件が通り、`ricdom-ui.iife.min.js` は 26,745 → 26,779 B (+34 B)。
  - 入れた形 (alpha.50): 表は 3 つとも中で使い (値の選択と警告の文。三項演算子の連なりと警告用の配列は消した)、公開するのは `palettes` だけ。`ricdom-ui.iife.min.js` は 26,745 → 26,744 B。`options: palettes` が型で通るように、`uiSelect` と `uiRadiobutton` の `options` を読み取り専用の配列も受ける型にした (動きは同じ)。
  - 資料とサンプルで名前を手で写していた所を `palettes` に替えた: llms.txt の 2 つ目の例、llms-full の例 2 つ、GUIDE、SPEC、サンプル 02、共通ナビ (`_nav.js`)。
  - 利用者の側で消えるもの: 今回の 3 件が手で写した 7 個の名前、取り込み側の 4 アプリが持つ自前の `THEMES` の配列 (1 つは、2 か所に持って一致をテストしている)。
- **llms.txt だけで一般的なアプリが書けるかの調査 (オーナーの追加の依頼。「資料の種類は増やさず、必要に応じて内容を拡充してください。」)**:
  - やり方: alpha.49 の llms.txt (5.2 KB) だけを読ませて、2 つのアプリ (設定つきのリバーシ、フォームのある顧客一覧) を書かせ、開発用のビルドで動かした。
  - 結果: 2 つとも警告 0・例外 0 で動いた。ただし顧客一覧は、使った 45 項目のうち 13 が推測 (フォームの部品、dialog のボタン、メニュー)。タブ・メニュー・select・checkbox は、名前も指定も分からないので自前で書いていた (JS 約 45 行と CSS の半分)。テーマは `'light'` と `'dark'` しか出せず、文字の大きさはライブラリの外で変えていた。
  - 直し: llms.txt に、部品の名前の一覧、テーマの選択肢、`bind…` の一族と `options`、dialog・menu・popover・tabs の使い方、子と属性の値の決まり、2 つ目の完成したアプリを足した (5.2 → 11.3 KB)。名前と選択肢は `scripts/build-llms.mjs` が公開している物から作る (`{{names ui}}`、`{{union ThemeName}}`) ので、二重管理にならない。2 つ目のアプリは `check:llms` が実ブラウザで操作する。
  - 確かめ: 新しい llms.txt だけで顧客一覧をもう一度書かせた。警告 0・例外 0 で動き、タブ・メニュー・`bind…` の部品・テーマの選択肢 (7 個と文字の大きさ) をライブラリの物で書いた (355 → 283 行)。推測は 13 → 8 で、呼び方の推測は 0 (残りは、フォーカスの動き・読み上げ・余白などの振る舞い)。「2 通りに読める」と挙げられた文を 5 か所直した。残った書き写しは、テーマの名前 7 個と文字の大きさ 3 個 (14 行) で、9 番の対象そのもの。
- **`ricdom-check` の実現性の調査 (オーナーの追加の依頼。正式な実装はしない)**:
  - 試作: jsdom で HTML を動かし、CDN の URL を手元の同じ版の開発用ファイルに読み替えて、`ricdom: ` の文と例外を集める。本体には触らない。
  - 検査できる範囲: わざと間違えた 19 個のうち、実行で 14、実行しない文字列の検査で 7 を検出。実行で拾えない 5 個は、本物のブラウザでも警告が出ない (`className`、key の無いリスト、3 段目の書き換え、`children` の指定、`uiButton` の指定の打ち間違い)。`ricdom: ` の文は、19 個すべてで jsdom と Chromium が同じだった。
  - 限界: jsdom は CSS を解析できず、レイアウトは全部 0。見た目・はみ出し・テーマの色・アニメーションは検査できない。今回 AI が実際に間違えた 5 件 (`ricdom.ui`、薄い石、暗いテーマで見えない石、横画面のはみ出し、終わらない待ち) は、実行で 0 件、文字列の検査で 1 件しか拾えない。正しいアプリへの誤検出もある (`matchMedia`・`fetch` などが jsdom に無い。公式サンプルは、自動操作ありで 17 個すべてに誤検出)。
  - 安全性: AI が書いたコードを Node の中で動かすことになる。ページのスクリプトから Node の `process` が取れた (6 通り)。`node --permission` でフォルダ外の読み書きと子プロセスは止まったが、通信は止まらなかった。本当に隔離するには OS の側 (コンテナ、通信の遮断) が要る。
  - 保守: jsdom に無い API の代わり (stub) の一覧と、版ごとに公式サンプルで誤検出を見る作業が要る。警告を `ricdom: ` の印で拾う前提は SPEC の事実として既にある。
  - **決定 (オーナー): 「ricdom-checkは見送ります。バージョン不一致と指定名の打ち間違いについては、開発ビルドでの検出方法を別途調査してください。」** 再検討の条件 = ブラウザの無い AI が、開発用のビルドなら警告が出たはずの API の間違いを残した、という報告が出たとき (今回は 0 件)。作るなら本体と別のパッケージにする。
  - 調査で分かった、警告の無い間違い: 本体と ui の版が違っても何も知らせない。`ui…` の指定の打ち間違い (`varient`) にも警告が無い (`create…` と `createUi…` にはある)。開発用のビルドでの検出方法は、別に調べる (上の決定)。
- **版の不一致と、指定の名前の打ち間違いを、開発用のビルドで見つける方法の調査 (オーナーの依頼。試作して計った。取り込んでいない)**:
  - 版の不一致: `<script>` で読む形でだけ起きる (npm の形は 1 つのパッケージなので、版は必ず同じ)。開発用の `<script>` 用ファイル (`ricdom.iife.js`、`ricdom-ui.iife.js`) の末尾で、もう片方のグローバルの `version` と比べて知らせる試作をした。結果: 読み込む順がどちらでも知らせた、同じ版では何も出ない、本番用 (`.min.js`) は 0 B、開発用はコア +79 B・ui +92 B (gzip)。ソースは変えず、ビルドの設定 (`tsup.config.ts` の footer) だけで済む。限界: 本番用のファイルだけで書いたアプリには出ない (llms.txt の例は本番用を読む)。
  - 打ち間違い: `ui…` は知らない指定をそのまま HTML の属性にするので、`uiButton({ varient: 'primary' })` は `<button varient>` になる。コアの開発用で、属性を付けるときに実物の要素に聞く (`名前 in 要素`、大文字小文字は無視。SVG・カスタム要素・ハイフンのある名前は見ない) 試作をした。部品ごとの表は要らない。
    - 拾えたもの: 間違い 20 個のうち 14 個 (`varient`、`placeholdr`、`hreff`、ほかの部品の指定 `columns`・`layout`・`gap` など)。拾えないもの: `className`・`htmlFor` (要素のプロパティとして実在する)、`onclik` (イベントの道を通る)、`children`、`<select>` の `options`、`<div>` の `value`。
    - 誤って知らせたもの: 公式サンプル 17 個 (操作あり) と実ブラウザのテスト 315 件で 0。jsdom の unit 1,267 件で 1 種類 (`inert`。jsdom に無い)。HTML の仕様の属性の組 2,141 個では、Chromium 140 で 13 種類 (microdata の `itemprop` など 5 つ、`exportparts`、`anchor`、`autocorrect`、`commandfor`、`capture`、`<meta charset>`、`<link color>`、`attributionsrc`)。ブラウザの版で変わるので、例外の一覧を持って保守することになる。
    - 大きさ: 開発用のコア +256 B (gzip)。本番用は、正式に書けば 0 B のはず (試作は消える形にしていないので未確認)。
  - TypeScript を使うアプリは、どちらの打ち間違いも型の検査で止まる (今もそう)。
  - **決定 (オーナー、調査の報告のあと)**: 「バージョン不一致の検出は、alpha.51に採用してください。」「指定名の打ち間違いの検出は、誤検出と保守コストを考慮して見送ります。」打ち間違いの再検討の条件 = TypeScript を使わないアプリで、`ui…` の指定の打ち間違いに気づけずに困ったという報告が出たとき (そのときは、例外の一覧を持たずに済む方法があるかから調べ直す)。
  - **検討 (オーナーの依頼、提案まで。採否は未決)**: 「AI向け資料の最初のサンプルで開発用ビルドを使用し、警告ゼロを確認してから本番用に切り替える流れを標準とすること」。
    - 事実 1: 手元に残っている AI が書いたページ 6 枚 (評価の 3 枚と、llms.txt だけで書かせた 3 枚) は、どれも本番用 (`.min.js`) だけを読み込んでいた。「開発中は `.min` の無いファイルを読む」の 1 文は llms-full.txt にあるが、どの AI も従っていない。AI は例の `<script>` の行を写す。llms.txt にはこの文が無い。
    - 事実 2: わざと間違いを入れたページ 19 枚を Chromium で操作つきで動かすと、本番用は 7 枚、開発用は 13 枚で知らせる。開発用だけが知らせる 6 枚 = 兄弟の中の同じ key、部品に無い名前への代入 (`opne`)、作るときの無い名前 (`titel`)、`onClick`、`create…` の部品を `render` の中で呼ぶ、値の所に関数。版の不一致の検出 (2.0.0-alpha.51) が入ると 14 枚。AI が書いた 6 枚は、どちらでも 0 件。
    - 事実 3 (開発用のまま公開したときの費用): 大きさは gzip でコア +3.2 KB、ui +9.4 KB。描画 1 回の時間は、llms.txt の 2 つ目の例 (要素 27 個) で本番用 0.09 ms・開発用 0.08 ms で、差は測れない。動きは同じ (§79、2.0.0-alpha.49 から)。
    - 限界: 知らせは console に出る。開発者ツールを開かない人と、ブラウザを持たない AI には届かない。チャットの AI のプレビュー欄が console の警告を見せるかは確かめていない。
    - 提案: 2.0.0-alpha.51 で、llms.txt と llms-full.txt の完成したページをすべて開発用のファイル (`.iife.js`) にし、最初の例の直後に 1 文「console に `ricdom: ` で始まる知らせが無くなったら、公開する物では `.min` を足す。動きは同じ」を置く。llms-full.txt の今の 1 文はこれに置き換える (文は増やさない)。サイトのトップの 2 つ目の例は llms.txt の最初の例と同じ、とテストで決めているので一緒に変わる。`check:llms` は「書いてあるとおり (開発用) で警告 0」と「`.min` に差し替えても動く」の両方を見る形にする。README (人向け) の最初の例をそろえるかは、オーナーの判断。
  - **公開前の読み直しで見つけた古い案内 (項目 3)**: README (英・日) と GUIDE・SPEC の「規則 2」が、「作る・変える・描くは同じ呼び方」「`s.dialog.open = true` (または `s.dialog({ open: true })`)」と、呼ぶ形を並べて案内していた。CHANGELOG の「廃止予定」と食い違うので、「作る・描くは呼ぶ、変えるは代入」に直し、GUIDE と SPEC には呼ぶ形が廃止予定であることを書いた。README は npm のページに出て、公開のあとは直せない。
- **物差しの追加 (オーナー、2 通目)**: 「今後のAIによる開発実験では、APIの誤用だけでなく、既存機能の不要な再実装や、ライブラリが持つ情報の転記も改善対象として評価してください。」
- **次の設計課題 (オーナー、alpha.50 の公開のあと)**: CSS 変数・テーマ・文字サイズ・密度の棚卸しと再検討。単位 (`px`・`rem`・`em`) の使い分け、ブラウザや OS の文字サイズの設定への対応、文字サイズと高さ・余白・角丸の連動、`fontSize` と `density` の役割、テーマが管理する範囲、変数の重複・統合・廃止、候補の一覧を公開する API のあり方。「現行仕様や後方互換性にとらわれず、あるべき姿から再検討してください。」「まずは調査と設計案の提示までとし、実装はその後に判断します。」`densities` と `fontSizes` の公開は、この結論まで保留。 → 結論は §87 (CSS の B 案、alpha.55。density と fontSize は廃止したので、`densities`・`fontSizes` は公開しない)
- **見送り (条件つき、オーナー「その他の見送り項目は提案どおりで構いません。」)**:
  - 待ち合わせの関数をコアに入れる: 使ったのは 1 件。§71.4 の条件 (2 件) のまま。
  - 15 KB 程度の短い資料を足す: 資料の種類は増やさない。llms.txt を拡充した。
  - 均等幅のタブ、盤面のヘルパー、アニメーションの API: どれも 1 件以下。2 件目で再検討。
  - `createNoopApp` を一般向けから外す: 2.0.0 の棚卸し (A3) で扱う。

## 79. 代入した物が、そのまま入る。警告用の Proxy をやめ、開発用と本番用を同じ動きにする (2026-12-17、2.0.0-alpha.49、オーナー決定「案1、警告用Proxyの廃止、開発用と本番用の統一、新しいAPIを追加しないという方針に賛成です。」)

- **きっかけ**: リファクタリングの点検で、`s.items.indexOf(obj)` が開発用で -1、本番用で 1 になると分かった。オーナー「直したいです。まず原因を突き止めてほしいです。」
- **原因**: 開発用のビルドだけが、2 段目より下の値を警告用の Proxy (`wrapDeepWarn`) で包んで返していた (§29 の「描き直されなかった深い代入の警告」のため)。dist で測ると、`indexOf`・`includes`・`===`・`find`・`Set.has`・`Map.get`・入れ子の同一性・要素の `structuredClone` が開発用と本番用で違った。さらに、開発用は代入した値を奥までたどって元に戻し (`unwrapDeep`)、本番用は直接代入した Proxy だけ元に戻していた (`toRaw`)。このため `s.hist = [...s.hist, s.cur]` は開発用で元の物、本番用で Proxy が入った。開発用の代入はデータの量に比例して遅かった (10 万要素で 47 ms、本番用 0.19 ms)。
- **退けた案**: C (開発用でも包まない代わりに警告を別の方法で出す) と B (描画のあとで state を走査して深い変更を見つける) はオーナーが採用しなかった。B は非同期の変更や ricdom の外の変更を区別できず、費用がデータに比例し、「イベントの関数で警告する」のは筋が違う。オーナー「警告機能を維持すること自体を目的にせず、JavaScript本来の動作、開発版と本番版の整合性、コアの簡潔さを優先してください。」 深い階層を再帰的にたどる仕組みは戻さない (オーナー「深い階層を再帰的に探索する仕組みを復活させてほしいわけではありません。」)。
- **決定 (案1)**: 規則は 2 つだけにした。① 1 段目に置いたオブジェクト・配列・部品は `s.x` で読むと ricdom の Proxy、それより下は入れた物そのもの ② 代入した物が、そのまま入る (ricdom は変換しない)。警告用の Proxy と `unwrapDeep` と、警告を待つ仕組み (queueMicrotask の保留) を消した。`toRaw` は内部だけ (2 段目の Proxy のキャッシュと、部品の登録・比較) に残した。新しい API は足さない。
- **知っておくこと (SPEC §3 に事実として書いた)**: 測った値 (本番用、直したあとは開発用も同じ)。
  - `s.hist.push(s.cur)` と `s.hist = [...s.hist, s.cur]` は、どちらも Proxy を入れる (alpha.47〜48 の本番用は push だけ元の物を入れていた)。
  - 入った Proxy を通した書き込みは、深さに関係なく描き直しを予約する。`cur` が state から外れても `unmount()` までは予約する (描き直しは今の state から描くので画面は正しく、1 回むだになる)。unmount のあとは 0 回。
  - 浅いコピー (`{ ...x }`) で安全に受け渡せるのは、中に Proxy が無いときだけ。中に入った Proxy はそのまま写る。
  - JSON の往復は、JSON に収まるデータ (文字列・有限の数・真偽・null のオブジェクトと配列) に限って正しい。普通のオブジェクトや配列の中でも、Date は文字列、Map・Set は `{}`、TypedArray は普通のオブジェクトになり、undefined と関数は消え (配列の中では null)、NaN・Infinity は null、BigInt と循環参照は TypeError、同じ物への 2 つの参照は別々のコピーになる。
  - Proxy がデータに入る道は 1 つ (`s.x` をどこかに入れる) なので、外に渡すデータの規則は「`s.x` そのものを入れない。コピーか元の物 (`state.x`) を入れる」。そうすれば createApp に渡したオブジェクトをそのまま渡せる。
  - ライブラリに `s.x` を渡すと、ライブラリの書き込みのたびに描き直しが予約される。render の中で書くライブラリなら描き直しが止まらない (jsdom で 400 ms に 25 回)。これは前からある性質で、元の物を渡せば起きない。
- **重要な発見 (オーナー)**: ricdom 自身のサンプル 14 (JSON エディタ) も、元に戻す履歴に `s.json` (Proxy) を入れていた。何も変えずに OK したときは `s.json = json` で Proxy そのものを state に入れていた。直したサンプルは履歴に `state.json` を入れ、新しい文書のときだけ代入する。実ブラウザで、名前の変更・削除・追加・元に戻す・やり直しのあと、毎回データの `structuredClone` が通ることを確かめた (直す前は最初の操作で `DataCloneError`)。
- **開発用と本番用の一致**: dist (`index.cjs`) を NODE_ENV=development と production で動かし、同一性 15 項目・入れ子の格納 5 項目・push と spread の比較・境界の 9 項目の出力が、`mode` の表記を除いて一致した (直す前は 4 つとも違った)。`tests/sameInBothBuilds.test.ts` (28 件、2 つのビルドで同じ表) は直す前に 14 件が失敗した。実ブラウザでも `.iife.js` と `.iife.min.js` で同じ表を確かめる (`tests/browser/devIifeWarn.test.ts`)。
- **大きさ (gzip、level 9)**: `ricdom.iife.min.js` 5,359 → 5,319 B (-40)、`ricdom.iife.js` 9,693 → 8,500 B (-1,193)、`index.js` 9,286 → 8,081 B (-1,205)、ui 26,752 → 26,748 B、md-editor 5,871 → 5,870 B。`src/reactivity.ts` は 482 → 161 行。
- **速さ (jsdom、中央値)**: 代入 `app.items = items.slice()` は 1,000 / 1 万 / 10 万要素で、開発用 0.317 / 3.629 / 48.3 ms → 0.001 / 0.006 / 0.192 ms、本番用は 0.002 / 0.007 / 0.182 → 0.004 / 0.015 / 0.183 ms (差は測るたびの揺れ)。2 段目より下の読み出し (10 万要素で `a[i].pos.x + a[i].tags.length`) は開発用 119.9 → 9.0 ms、本番用 19.3 → 9.2 ms (2 段目の Proxy の get の罠も無くなった)。2,000 行の描き直し 1 回は、前後・両ビルドとも 6.5〜8.9 ms で、差は測るたびの揺れの中。
- **消したテスト**: `devDeepAssignWarning`・`devArrayDeepWarning`・`deepAssignPendingDiscard` (消した警告そのもののテスト)。ほかに警告を前提にしていたテスト 6 つを、新しい規則の表に書き換えた。
- **影響**: `s.x` を履歴などに入れ、あとで `structuredClone`・`postMessage`・IndexedDB・Electron IPC に渡すアプリは、両方のビルドで `DataCloneError` になる (今までは開発用だけ通ることがあった)。CHANGELOG に書いた。開発用で出ていた「描き直されなかった深い代入」の警告は出なくなる。
- **今後も見ること (オーナー「外部とのデータの受け渡しは今後も注視してください」)**: これから予定している連携 (Web Worker・Electron・CAD・CAE のプログラム) で、データの受け渡しにつまずいた報告は、この節に足して事実を SPEC に書く。
- **将来の検討 `toPlain()`**: Proxy を取り除いた普通のデータを返す関数は、今回は入れない (オーナー「今回は追加しませんが、将来の検討事項として残してください」)。再検討の条件: 「`s.x` を入れない」では書きにくい受け渡しの具体例 (外のライブラリが Proxy を入れる、大きなデータを毎回コピーできない、など) が 2 件来たとき。入れるなら再帰はせず、ricdom が作った Proxy を元に戻すだけにするかを、そのとき測って決める。
- **警告の再検討の条件**: 深い代入が描き直されずに困ったという報告が、開発用と本番用で同じに動く方法の案とともに来たとき。

## 78. bind… に渡した同じ名前のイベントの関数を、state に値を入れたあとで呼ぶ (2026-12-17、2.0.0-alpha.49、オーナー決定「はい。入れてください。」)

- **依頼**: 数独を書いている AI から。`bindInput(s, 'x', { oninput: f })` の `f` を、新しい API を足さずに呼べるようにしたい。alpha.43 から、同じ名前の関数は捨てて開発用のビルドで警告していた (§68)。
- **今の決まりの理由**: v1 の `bind_textarea` だけ `...options` を後に展開していて、渡した `oninput` が結び付きを黙って消せた。v2 は 7 つとも「渡した指定を先、計算した値と関数を後」に固定した。守りたかったのは「結び付きを壊せないこと」で、「同じ名前の関数を呼ばないこと」そのものに理由は無かった。
- **決定**: 渡した関数は、bind が state に値を入れたあとで呼ぶ (1 回のイベントで 1 回)。結び付きは壊せない (state に入れるのは必ず bind で、順も必ず先)。bind の中の唯一の例外 (同じ名前の関数だけ無視) が消え、規則が 1 つ減る (原則 1・3)。
- **型と警告**: 型は `Omit<UiXProps, 'value'>` (checkbox は `'checked'`、radiobutton は `'value' | 'name'` に `name?` を足す形のまま)。警告は `value` / `checked` だけ (`"value" given to bindInput is not used. bindInput reads it from the state.`)。
- **知っておくこと (SPEC に事実として書いた)**: ① 関数は値を入れるのを止められない。確かめる・変換するときは `ui…` に自分の関数 ② 関数の中の代入は同じ描き直しにまとまる (jsdom で 7 つとも 1 回、実ブラウザで 3 文字打って 3 回) ③ 関数の中で同じキーを変えると、state はその値、フォーカスのある入力欄は打った文字のまま (編集中の書き戻しをしないコアの決まり。`uiInput` + 自分の関数でも同じ) ④ `bindRange` のホイールと `bindColor` の rgba では、関数に渡るのは `{ target: { value } }` (`ui…` と同じ)。
- **退けた案**: 関数を前に呼んで、値を入れるのを止められるようにする案。止めたいなら `ui…` で書ける。関数の戻り値で動きが変わる規則が増える。
- **大きさと速さ**: ui gzip 26,763 → 26,752 B (-11。`setKey` と警告の文が減り、渡した関数を呼ぶ分が増えた)。コアと md-editor は変わらない。Chromium で bind の部品 700 個: 描き直し 4.53 / 4.61 / 4.60 ms (alpha.48 / 関数なし / 関数あり、測るたびに入れ替わる幅)、input イベント 1 回 1.58 / 1.56 / 1.77 µs (差は渡した関数を呼ぶ分)。
- **テスト**: `tests/ui/bindChain.test.ts` (7 つすべての順・描き直しの回数・同じキーを変えたとき・擬似イベント・型、28 件、直す前に 20 件が失敗。指定の検査のテストの 1 件も警告の文を直した)、`tests/browser/bindChain.test.ts` (実ブラウザで打つ・選ぶ・ホイール、6 件)。サンプル 17 のチェックボックスを `bindCheckbox` + `onchange` にした。
- **影響**: 今まで渡していて捨てられていた関数が動き出す。alpha.43 から開発用のビルドで毎回警告していたので、残っているアプリは少ないはず。CHANGELOG に書いた。
- **再検討の条件**: 値を入れる前に止めたい・変えたいという報告が、`ui…` では書きにくい具体例とともに 2 件来たとき。

## 77. 部品の使い方を名前で表す (`ui…` / `create…` / `createUi…`)。trigger と createFocusWhen は廃止 (2026-12-14、2.0.0-alpha.48、初めて ricdom を使った AI の指摘)

- **指摘**: `createTheme`・`createToast` は render で呼ばないのに、`createDialog` は呼ぶ必要がある。名前から使い方を推論できず、個別の規則を覚える必要がある。依頼の決定事項は「`createDialog` も render で呼ばなくてよくする」。
- **棚卸し (14 個)**: その場に出る部品 (tabs・accordion・splitter・collapseBox・scrollPane・tweakPanel・mdEditor・tooltip) を render で呼ぶのは、`uiTextarea` を書くのと同じで個別の規則ではない。ずれていたのは、画面の決まった場所に出ないのに呼ばないと動かない 2 つ (trigger の無い dialog と popup) と、画面に何も出ないのに render の中で位置の引数で呼ぶ `createFocusWhen`。
- **規則を 2 つの独立した規則にした (採用)**: ① `create…` は自分で何かを覚えている部品。state の 1 段目に置く (今と同じ) ② render で呼ぶのは、画面のその場所に何かを出す部品だけ (`ui…` と同じ)。コアに新しい仕組みは入れない。最初の提案では「名前の接頭辞は増やさない (同じ `createPopup` でも、trigger があれば場所があり、`openAt` だけなら無い)」としたが、下の名前の決定で、この理由は trigger の廃止とともに無くなった。
- **直し方**: dialog・popup の描くたびの仕事 (関数の指定と子を今の値にする・開く/閉じるの始まり・Esc とリスナーの登録) を、その場で描く関数から `renderPortal` に移した。`renderPortal` は、アプリが描くたびに登録された全部の部品に呼ばれる (テーマもここで塗る) ので、render で呼ばれなくても動く。取り出しは `guard.view(h)` (部品の共通の仕組み) にまとめ、その場で描く関数と共有。dropdown も同じ形にした (trigger 必須なので呼ぶのは同じ)。
- **消したもの**: 「開いているのに render が描いていない」警告 (alpha.45〜) と、そのための `AttachGuard.drawn`・`floatingMenu.pending()`。描かなくても壊れなくなったので要らない。開いたまま trigger を描くのをやめたメニューは、中身のまま開いていて、いつもの閉じ方で閉じる (テストで確認)。
- **足したもの**: 画面に場所の無い部品 (trigger の無い dialog・popup、toast、theme) を render で呼ぶと、開発用のビルドで部品ごとに 1 回 `render calls a createX() component that has no place on the page` (依頼の「不要な呼び出しを警告できるか」)。呼んでも動きは今までどおり (渡した指定は重なる)。呼び出し側を `(bakedDevMode ?? isDevMode()) &&` の式にして、製品用のビルドから文ごと消す (最初は文が残って ui が +193 B だった)。
- **互換**: 書き換えは要らない。今まで呼んでいたアプリには、開発用のビルドで警告が出る (移行の案内になる)。中身を render の中の呼び出しでだけ渡していたメニューは、作るときに渡す形に移す。
- **大きさ**: コア 5,363 B (変わらず)。dialog・popup の変更だけで ui 27,429 → 27,486 (+57)。減る見込みと書いた提案は外れた: 描くたびの仕事は移しただけで、`view` の共有と `renderPortal` の入口の分だけ増えた。createFocusWhen の廃止を合わせて 27,343 (-86)。md-editor +1。
- **速さ** (実ブラウザ、ダイアログ 10・メニュー・タブのアプリの描き直し 1 回): alpha.47 (呼ぶ) 31〜35 µs、alpha.48 で呼ばない 24〜29 µs、呼び続ける 35〜37 µs (関数の指定を 2 回計算する。警告が出る形)。
- **テスト**: `tests/ui/partsNoPlace.test.ts` (12 件、直す前に 10 件失敗)、`tests/browser/dialogNotDrawn.test.ts` (3 件: 初期フォーカス・背景の inert・Esc・戻り先・閉じるアニメーションの間の中身・openAt のメニューの選択とフォーカスの戻り。直す前に 3 件失敗)。古い警告のテスト 6 件は消した。指定の検査のテスト 2 本は、場所の警告を数えないようにした。
- **`createFocusWhen` は廃止 (オーナー決定「createFocusWhenは廃止でお願いします」)**: 依頼は「形を変える前に、存在意義を見直す。廃止も選択肢」。調べたこと:
  - 導入: v1 の `focus_when` の後継。パイロット第 2 号 (App-D) の報告で alpha.2 に移植 (§21)。
  - 手元の v2 のアプリでの使用: 4 アプリ (App-E・App-D・App-P・App-C) とサンプル 05・14・15。条件は「チャットの入力欄が使えるようになった」(処理中が終わり、かつダイアログが閉じている、など複数の値から決まる) が 3 アプリ、アクションが立てる旗が 1 アプリ。
  - 代わりの書き方: ダイアログの中は `autofocus` (開いたときに部品が見る)。それ以外の `autofocus` は、あとから足した要素では効かない (Chromium で確認: フォーカスは body のまま)。アクションの中なら `app.renderNow(); app.refs.get('x')?.focus()` の 1 行。いくつもの値から決まる条件なら、前の値を `s.ignore` に置いて render の中で比べる 3 行 (`const ready = …; if (ready && !s.ignore.wasReady) s.nextRender().then(() => s.refs.get('chat')?.focus()); s.ignore.wasReady = ready;`、実ブラウザで確認: 立ち上がりで 1 回だけ移し、true が続く間は奪わない)。
  - 見立て: 既にある API の組み合わせで書ける。落とし穴は「立ち上がり」を忘れて毎回フォーカスを奪う書き方。
  - **案内する形は 1 つ (canon)**: 条件を変えるアクションの中で `app.renderNow(); app.refs.get(名前)?.focus()`。ダイアログの中は `autofocus`。await のあとは「フォーカスが失われていたら」だけ (`activeElement` が body か disabled)。render の中で前の値と比べる書き方は文書に書かない (render でフォーカスすると毎回奪う、だけを事実として書く)。
  - TypeScript では render の `s` の型に `renderNow`・`refs` が無い (実行時は同じ物)。文書の例は `app` で書く。
  - サンプル: 05 は名前の変更をアクションで、報告ダイアログは `autofocus`。14 は `beginEdit` の中で (Undo/Redo の `restore` と同じ形)。15 は応答が終わった `finally` で、フォーカスが失われていたときだけ。実ブラウザで 3 つとも確認 (警告 0)。
  - テスト: `tests/browser/focusAfterAction.test.ts` (部品が無いこと、アクションの形、ダイアログの autofocus、ダイアログの外の autofocus が効かないこと)。部品のテスト 2 本は削除。
  - 再検討の条件: 条件を変えるアクションが無く、アクションの中では書けない用途の報告。
- **再検討の条件 (dialog の振る舞い)**: 閉じている間も関数の中身を呼ぶ手間が問題になる数字の報告 (§73 の条件のまま)。

### 77.1 名前で使い方を表す (オーナー決定「おっけー。もう一度、なにをどう変えることにしたのかをまとめてから実装を開始してください。」)

- **指摘 (依頼者の 2 回目)**: 「画面に場所があるかで決める」規則は、利用者がその部品の性質を既に知っていることが前提。名前だけで使い方が決まるようにしたい。コアと内部の仕組みは変えない。
- **決定した名前の規則**: `ui…` = render で呼ぶ。`create…` = state の 1 段目に置き、render では呼ばない。`createUi…` = 両方。新しい言葉は無い (`create` と `ui` の意味を組み合わせただけ)。
  - `create…`: `createDialog`・`createToast`・`createTheme` (名前はそのまま)、`createMenu` (旧 `createPopup`)、`createPopover` (旧 `createDropdown`)。
  - `createUi…`: Tabs・Accordion・CollapseBox・Splitter・ScrollPane・TweakPanel・Tooltip・MdEditor。
  - 古い名前は残さない (残すと書き方が 2 通りになる。古い名前で呼ぶとエラーになるので、黙って動かなくなることは無い)。
- **途中で退けた案と理由** (経緯を残す):
  - 「少ない方 (場所の無い方) に印を付ける `createAuto…`」: オーナーの提案。名前の変わる部品は少ないが、印を付けたい 4 つ (dialog・toast・theme・ボタンの無いメニュー) に共通するのは「render で置かない」だけで、場所の決まり方は ricdom (中央・隅)・アプリ (`openAt`)・場所そのものが無い (テーマ) とばらばら。「Auto」はメニューに合わない (オーナーの疑問「ポップアップメニューは必ず表示する位置を指定するはず」)。ほかの一語も見つからなかった。
  - 型の名前を `UiTabsProps` に変える案: 型の名前は利用者が呼ぶものではなく、使い方の推論に効かない (オーナーの「これはなぜ？」)。`createUi…` の部品の型の名前は変えない。
  - ダイアログとメニューを `createDialog`/`createUiDialog` のように 2 つの名前に分ける案: 得るものは名前だけで render で呼ぶか分かることの 1 つ、失うものは同じ部品に名前が 2 つあること (オーナーの「２つに分けるメリットはなに？」)。
- **開くボタン (`trigger`) を廃止 (オーナー決定「ボタン付きが少ないのなら、ボタン付きは廃止して、アプリ側で自前でボタンを用意してもらう方針にしましょう」)**: この PC のアプリ 20 個で数えると、trigger 付きは dialog 79 か所中ほぼ 0、popup 27 か所中 3 ほど、dropdown 2 か所。失うものをソースで確かめた:
  - dialog: 閉じたあとのフォーカスの戻り先は「開く直前にフォーカスのあった要素」で、trigger と関係ない。失うのは `aria-haspopup`・`aria-expanded` と click の配線だけ。この 2 つの属性は、ダイアログを開くボタンには必須ではない (APG の dialog の型に決まりが無い)。
  - menu: `openAt(要素)` が、trigger と同じ動き (下に開く・同じ要素で閉じる・その要素の上の pointerdown は外側と数えない・閉じたらフォーカスを戻す) を既に持っていた。失うのは `aria-haspopup="menu"`・`aria-expanded` の自動付与だけ。APG のメニューボタンの型では必要なので、文書の例とサンプルのメニューのボタンに必ず書く。書き忘れを開発版で警告する案は取り下げた (AI も人も例を写して書く。警告のコードを足すほどではない)。
  - trigger を受け取る内部の仕組み (`internal/trigger.ts` の asTrigger、`popup-trigger`・`dropdown-trigger`・`dialog-trigger` の役割、floatingMenu の `triggerEl`・`scrollAnchor`・作るときの `open: true` を最初の描画のあとで開く `wantOpen`) を丸ごと消した。
  - menu と popover の `open = true` は何もしない (開く場所が無い)。黙って無視しないよう、開発用のビルドで警告する (原則 4)。trigger があった頃は trigger の位置に開いていた。
- **Dropdown と Popup の違いを名前に (オーナーの「Popup となにが違うの？」)**: 違いは中身 (命令の一覧か、使う間開いておく自由な中身か) で、名前からは分からなかった。中身で名前を付け、`createPopup` → `createMenu`、`createDropdown` → `createPopover` (HTML の `popover` と同じ言葉)。開き方は両方とも `openAt` (popover に足した。menu の `openAt` を floatingMenu に移して共有)。popover は要素で開くと、その要素より狭くならない (trigger のときと同じ)。CSS のクラスと `data-ricdom-role` (`popup`・`dropdown`) は変えない (見た目とテストの印は利用者の CSS が使っている。関数の名前だけを変えた)。
- **大きさ (gzip)**: コア 5,363 B (変わらず)。ui 27,429 (alpha.47) → 26,900 (-529。trigger と createFocusWhen の削除、openAt の共有、警告の追加)。md-editor 5,893 → 5,884。
- **書き換え**: 全アプリで名前の置き換え (機械的) と、trigger を使っていた所の自分のボタン。CHANGELOG に置き換え表と例を書いた。サンプル 05・08・11・13・14・15 とサイトの `_nav.js`、README の最初の例を書き換えた。サンプル 13 の題は「Menu, popover, tooltip, collapse box」(ファイル名はリンクのため変えなかったが、alpha.49 でオーナー決定「変えてください」により `13-menu-popover-tooltip.html` に変えた)。
- **再検討の条件**: 開くボタンを部品に任せたい、という具体的な報告が 2 件 (ARIA の書き忘れが実害になった、など)。そのときも名前の規則 (`createUi…` = その場で呼ぶ) に合わせた形で足す。

## 76. 部品の子: 子の引数を書いたら、空でも入れ替える (2026-12-12、2.0.0-alpha.47、App-B の alpha.46 移行の報告)

- **報告**: 値の子を 0 個にすると前の子が残る (`s.box(...items)` で `items = []`、`s.box([])`、`s.box(null)`、`s.box.children = []`)。開いたメニューの行のファイルが消えても、項目が残って押せた。関数の子 `(s) => items` なら空になる。「仕様か」という質問。
- **判断: 仕様ではなく不具合として直した。** 文書は「children, if you give any, replace the old ones」(SPEC 規則 2、GUIDE、llms-full、alpha.46 の CHANGELOG の「`s.dlg.children = […]` replaces the content」)。`children = []` を黙って無視するのは原則 4 に反する。
- **原因**: `component()` が子を平らにして見えない値を除いてから部品に渡すので、部品の `take` は `children.length` でしか「渡したか」を決められなかった。`s.box([])` と `s.box()` が同じに見えていた。
- **直し方**: 部品の呼び出しの入口 (`guard.part` の `inst`) で、`component()` に渡す前の引数から「子の引数を書いたか」を数える (`gaveChildren`: 最初の引数が props なら 2 つ目以降か props の中の `children`、最初の `undefined` は「props を省いた」として数えない)。`update(patch, children?)` は `children` を渡したら (空でも) 入れ替える。`s.box.children = v` は必ず渡した扱い。作るときの子も同じ。
- **規則**: 子の引数を書いたら、それが新しい子 (空の配列・`null` でも)。書かなければ前の子のまま。JavaScript の引数の数だけで決まるので、覚えることは増えない。
- **残る落とし穴 (事実として文書に書いた)**: `s.box(...items)` で `items` が空だと、JavaScript では引数が 0 個で、`s.box()` と区別できない。空になり得る一覧は配列のまま (`s.box(items)`、配列の子は何段でも平らにする) か関数で渡す。開発用の警告は付けない (`s.box()` は正しい書き方で、区別できない)。
- **影響**: 空の子や `null` を渡して「前の子を残す」つもりで書いていたコードは、中身が空になる。文書と違う動きに頼った書き方なので、CHANGELOG に書いた。ui gzip +83B、コアは変わらない。
- **テスト**: `tests/ui/partChildrenGiven.test.ts` (報告の再現 3 通り、`null`、props の中の `children`、子を書かないときは残る、展開の 0 個は残る、popup の項目が 0 個になる)。直す前に 6 件が失敗することを確かめた。
- **同じ報告の 2 件目 (確かめ方の 5 番が `document.body` を見ていた)** は、§73 の 2 で直してある (App-K・L の報告と同じ)。

## 75. 1 段目の配列を、1 段目のオブジェクトと同じに追跡する (2026-12-12、2.0.0-alpha.47、オーナー決定「お願いします。」)

- **きっかけ**: 数独を書かせた試験の AI から、`createApp` に `reactiveDepth` (監視の深さ、既定 1) を足して `s.values[i] = n` を追跡できるようにする提案。オーナーの指示は「検討してください」、評価のあとで試作 B の採用を決定。
- **前提の訂正**: 提案の「深さ 1 = 今の動き」は誤り。今の v2 は `s.x = …` と `s.x.y = …` を追跡し、1 段目の配列の中だけが例外だった (§3.3 案 A、A10 の「配列は差し替え」)。配列とオブジェクトを区別しない深さの数では、今の動きを表せない。
- **`reactiveDepth` を入れなかった理由** (試作 C、ローカルの `exp/reactive-depth` `c93d521`):
    - 同じ 1 行が、離れた所のオプションで動いたり動かなかったりする (原則 1・2)。深さ 1 では部品への代入 (`s.dlg.open = true`) が外れ、部品だけの例外が要る (原則 3)。
    - 深さ 3 以上で要素を包むと同一性が壊れる (実ブラウザで確認): `push` した物が `indexOf` で -1、`===` が false、要素の `structuredClone` が DataCloneError、同じ物を 2 か所に置くと別の Proxy、state から外した物への代入でも描き直す。直すには `indexOf` の差し替えや深さごとの対応表が要り、汎用の Deep Reactive になる。
    - 提案の「作るときと代入のときに先に包む」方式は、`createApp` に渡したオブジェクトの中身を Proxy に書き換える (渡した物の `structuredClone` が壊れ、SPEC §3 の「保存には渡した物を使う」が成り立たない)。オブジェクト 100 万件で作るのに約 1 秒。
    - コア +77B。
- **採った案 (試作 B)**: `isTrackableObject` に配列を足し、根の get の「配列は素通し (dev は警告 Proxy)」の分岐を消した。1 段目の配列は wrapChild (set と deleteProperty で notify) で返る。push などのメソッドは中で要素と `length` に代入するので、同じ set で捕まる。要素は包まない (読むと元の物)。規則は「`s.x = …` と `s.x.y = …`」の 1 つになり、配列の例外が消えた。
    - 開発用の警告: 1 段目の配列の中 (2 段目) から先を包む。要素の path は `users[0].name`。2 段目の配列のメソッドの警告の文を、代入と同じ「only app.x = … and app.x.y = … are tracked」にそろえた (前は「changing an array in place is not tracked」で、規則と食い違っていた)。
    - 本番用の wrapChild の set でも `toRaw` で元の物に戻して入れる (`s.history.push(s.current)` で、渡したオブジェクトに Proxy が入らない。根の set はもともと `toRaw`)。
    - コア gzip 5,358 → 5,363B (+5)。
- **代償 (実測)**:
    - 1 段目の配列の読み出しが Proxy を通る。Chromium で 1 要素あたり約 70ns (10 万要素を 1 回読む描画で 2.4 → 9.5ms、100 万で 53 → 122ms)。数独 (81 マス) は 0.035 → 0.042ms、1 万件の一覧は 3.6 → 4.3ms。避け方は今ある物で足りる: `ignore` の下に置く、1 段深く置く、渡したオブジェクトから読む。
    - 本番用でも `structuredClone(s.values)` が DataCloneError (開発用は前から)。ビルドの違いは 1 つ減った。
    - 既定の動きが変わる (提案の「既定は今と同じ」には合わない)。警告の出ていないアプリは、その場で書いたあと必ず追跡される代入をしているので、画面は変わらない。
- **テスト**: `tests/arrayFirstLevelTracked.test.ts` (本番用と開発用の両方で、要素の代入・9 つのメソッド・`length`・`delete`・1 行の差し替え・読むだけでは頼まない・2 段目は追跡しない・`ignore`・同一性・`structuredClone`・`toRaw`)。前の契約を固定していたテスト (ユニット 7 件、実ブラウザ 1 件) は 2 段目の配列に移した。
- **文書**: SPEC §3 (規則・Canon・配列の節・`structuredClone` の表)、README (英・日) の規則 1、GUIDE、TUTORIAL (英・日。12 章の ToDo は Vue と同じ `push`・`splice`)、llms-full §4 の表・よくある更新・§13、V1_VS_V2、サンプル 06・12・17 のコメント (12 はもともと「1 つ下への代入 (s.items[0] = …) に気づく」と書いていて、alpha.46 までは事実と違っていた)。
- **再検討の条件**: 深さ 3 以上が要る具体的なアプリが出て、同一性の問題を受け入れられる使い方だと分かったとき (`reactiveDepth`)。1 段目の大きな配列の読み出しが問題になったという報告 (どのアプリで何 ms か) があったとき (配列だけ素通しに戻す案と比べる)。

## 74. 同梱アイコンの由来を確かめ直した (2026-12-12、オーナーの指摘「pencil などは Feather 由来 (MIT) に見えます」)

- **結果**: 同梱 36 個のうち Feather 由来 23 個、Lucide 由来 5 個、オリジナル 8 個。v1 から引き継いだ「大半はオリジナル、Lucide 由来は `contrast` だけ」は誤りだった (v1 v0.3.28 でアイコンを入れたときの説明を、どちらの版でも確かめずに使い続けていた)。§60・§61 の「他者由来は `contrast` だけ」「`THIRD_PARTY_NOTICES.md` が要るのは `ricdom/icons` を使うアプリだけ」も同じく誤り。`createAccordion` と `uiTweakPanel` の開閉の矢印 (`m6 9 6 6 6-6`) も Feather の `chevron-down` と同じ形で、`dist/ui` にも入っている。
- **確かめ方**: Feather 4.29.2 (287 個) と Lucide 0.300.0・0.460.0 の全アイコンを `svgToDescriptor` で path にし、実ブラウザの canvas に 48px・線の太さ 2 で描いて、塗られた画素の重なり (IoU) が最大のものを探した。0.99 以上 = 同じ形。`loader` (0.81、8 本の線の並びが Feather と同じ) と `eye` (Lucide 0.300.0 と 0.94) は、元の形を変えたものとして由来に数えた。Lucide は Feather から分かれたので、両方に同じ形があるときは Feather。矢印や `x` のような単純な形も、座標が同じなので数えた (「単純だから著作物ではない」という判断はしない。帰属を書く手間は小さい)。
- **やったこと**:
    - `THIRD_PARTY_NOTICES.md` を書き直した: 36 個の表 (由来・元のアイコン・重なり)、確かめ方、Feather の MIT と Lucide の ISC の全文 (前は Lucide の著作権の 1 文だけで、許諾文が無かった)。
    - 由来の表を `src/icons/sources.ts` (公開 API ではない) にも持ち、`tests/icons/sources.test.ts` で文書の表と食い違わないことを検査する。
    - `ricdom-icon` CLI: 帰属のコメントを Feather と Lucide の 1 つにまとめ、由来のある同梱アイコンにも付ける (前は Lucide から取得したものだけ)。由来ごとに分けないのは、Lucide が Feather の後継で、使う人が区別する必要がないため。
    - 文書: README (英・日)、SPEC §12、GUIDE (配布するときは `LICENSE` と `THIRD_PARTY_NOTICES.md` を両方写す。「icons を使うときだけ」をやめ、規則を 1 つにした)、llms-full の Facts、CHANGELOG。
- **やらなかったこと**: アイコンを描き直して由来を消すこと。帰属を書けば使える許諾 (MIT・ISC) なので、描き直す理由がない。npm の alpha.41〜46 に入っている古い `THIRD_PARTY_NOTICES.md` は直せない (CHANGELOG に誤りだったと書いた)。
- **v1**: `docs/icons/ATTRIBUTION.md` も同じ誤り (同じ 36 個)。v1 は保守モードなので、直すかはオーナーの判断。

## 73. 移行の報告 (App-K・App-L、alpha.46、2026-12-12) への対応

移行そのものの問題は 0 件。気づき 5 件への判断:

1. **splitter が指で動かない (alpha.43 から同じ) → 直した。** mouse events だけで、pointer events も touch events も無かった。`pointerdown` (左ボタンだけ) と document の `pointermove`・`pointerup`・`pointercancel`、仕切りの CSS に `touch-action: none`。指の場合はブラウザが押した要素に暗黙に捕まえる (implicit capture) ので、`setPointerCapture` は使わない (マウスで iframe の上に出たときの振る舞いは前と同じ)。
    - 確かめ方: 報告と同じく、Playwright の `hasTouch` + CDP の `Input.dispatchTouchEvent` で 300px 動かす。npm の alpha.46 は 400 → 400 (再現)、直したものは 400 → 100。本物のマウス (`page.mouse`) でも動き、文字の選択は起きない。テストは実ブラウザで pointer events (mouse・touch・pointercancel・右ボタン)。
    - 影響: JavaScript で作った `mousedown` を送るテストは動かなくなる (CHANGELOG に書いた)。
2. **llms-full.txt §13 のテーマの確かめ方が body を見ていた → 直した。** alpha.46 でテーマがマウント先に移ったときの直し漏れ (check:llms はサイトの検査を直したが、文書の本文の確かめ方は見ていなかった)。「次の描画で当たる」も書いた (すべての変更と同じ。`renderNow()` で今すぐ)。
3. **maxSize に関数を渡せるか / maxSize < minSize → 文書に書いた。** 関数で渡せるのは規則 3 (全部の部品の全部の指定) なので、部品ごとの型に書かず、§8 の約束に 1 行。minSize が勝つことは事実として書き、テストで固定。
4. **閉じたダイアログの中身の関数も描くたびに呼ばれる → 振る舞いは変えず、事実を書いた。**
    - 関数を呼ぶのは部品ごとではなく共通の入口 (`guard.part`) で、規則 3「関数は描くたびに呼ぶ」のとおり。ダイアログだけ「閉じている間は呼ばない」にすると、部品ごとに「いつ呼ばれるか」を覚えることになる (原則 1・2 に反する)。
    - 報告の回避策 `(s) => (s.help.open ? 中身() : null)` は、閉じるアニメーションの間、本文が空になる (実ブラウザで確認: タイトルだけが残る)。文書にはこの形を勧めず、「重い計算は入力が変わったときにして、結果を state に置く」と書いた。
    - 再検討の条件: 閉じた部品の中身を作る手間が、計って問題になったという報告 (どの部品で何 ms か)。そのときは、部品が中身を見せる時だけ関数を呼ぶ形を、全部の部品にそろえて入れる案と比べる。
5. **小さな事**
    - splitter の `Home`・`End` → 見送り。APG の Window Splitter では任意。オーナーの「必要以上に機能を足さない」。再検討の条件: 2 件目の要望、または a11y の監査で求められたとき。
    - 書き間違いの代入 (`s.theme.palete = 'dark'`) が入る → 変えない。部品を呼んだとき (`s.theme({ palete: 'dark' })`) と同じ振る舞いで、知らない名前を知っているのは開発用のビルドだけ (本番用は名前の一覧を持たない)。開発用だけ入れないようにすると、開発用と本番用で値が変わる例外になる。警告で知らせ、黙って無視はしない (原則 4)。

## 72. 部品の指定をプロパティとして読み書きする。テーマは state に置く部品 (2026-12-11、試作、オーナー指示「すべての Part について、通常の JavaScript オブジェクトと同じように props を読み書きできる方向で設計・試作を進めてください」)

**材料**: §71.3 で「テーマは render の中で `applyTheme` を呼ぶ」にしたが、オーナーが書きたい形は次だった。

```js
createApp('#app', { theme: createTheme({ palette: 'light', density: 'comfortable', fontSize: 'md' }) }, (s) =>
  uiButton({ onclick: () => { s.theme.palette = s.theme.palette === 'light' ? 'dark' : 'light'; } }, 'テーマ切替'));
```

`s.theme.palette = 'dark'` だけで UI 全体に効く。統括の提案「テーマを部品にし、全部の部品の指定をプロパティとして読み書きできるようにする (`s.dlg.open = true` は `s.dlg({ open: true })` と同じ)」にオーナーが賛成した。目的はテーマだけでなく、API 全体の一貫性。オーナーは「既存の bind 系関数がそのまま使える」点を評価した。

**オーナーの条件**: テーマの範囲はアプリのマウント先。`document.body` を暗黙に変えない。dialog や toast などの portal にも、所属するアプリのテーマが届く。互換性より簡潔さと一貫性。新しい例外を作らず、今ある例外を減らす。

### 72.1 部品の指定は、ふつうのオブジェクトと同じに読み書きする

- **読む**: `s.dlg.open`、`s.tabs.value`。`.props` の入れ物は削除した (`s.dlg.props.open` → `s.dlg.open`)。`in`・`Object.keys`・`{ ...s.dlg }` は、部品が持っている指定だけを返す。
- **変える**: `s.dlg.open = true` は `s.dlg({ open: true })` と同じ。`s.dlg.children = [...]` は子の入れ替え。`delete s.dlg.width` で指定を消す (既定の値に戻る)。
- **bind…**: `bindSelect(s.tabs, 'value', …)`、`bindSelect(s.theme, 'palette', …)` がそのまま使える (`bind…` は `s[key]` を読み、`s[key] = v` で書くだけなので、部品の側で何も足していない)。
- **関数で渡した指定**: 読むと、アプリの state で呼んだ値になる (render が見る値と同じ)。持っているのは関数のままで、state が変われば読める値も変わる。`on…` は関数そのものが値なので呼ばない。アプリに置く前は、関数のまま返す (呼ぶ state が無い)。型は、読む値の型 (`Partial<P>`)。関数を渡すのは、作るときと呼ぶとき。
- **実装**: `createAttachGuard` に `update(patch, children)` と `expose(inst)` を足した。部品を作る関数は、最後に `guard.expose(inst)` を返す (13 部品と `createTheme`)。`expose` は部品の関数を Proxy で包む。

### 72.2 確認したこと (オーナーの 6 項目)

1. **名前の衝突 (関数のプロパティ・メソッド・指定)**:
    - 部品は関数なので、もともと `name` と `length` を持つ。`createMdEditor` の指定には `name` (textarea の属性) がある。→ `name`・`length` は関数のものを見せない (指定に無ければ `undefined`)。`createMdEditor({ name: 'body' }).name` は `'body'`。
    - メソッド (`attach`・`dispose`・`renderPortal` と、`openAt`・`show`・`scrollToBottom`・`scrollToTop`・`isAnimating`・`idFor`) と同じ名前の指定は、今は 1 つも無い。これを型のテスト (`tests/ui/partNames.test.ts`) で固定した: `XInstance` の interface に書いたメソッドの名前は、`XProps` の名前と重ならない。
    - 決める順: メソッド → 指定 → (`name`・`length` は見せない) → それ以外は関数のもの (`call`・`bind` など)。メソッドへの代入はエラーで知らせ、何も変えない。
2. **書き間違いの検出**: 代入は部品を呼ぶのと同じ入口 (`update`) を通るので、今ある指定の検査 (`checkProps`、開発用のビルドだけ) がそのまま効く。`s.dlg.opne = true` は「createDialog has no prop "opne". Available: …」、形の違う値 (`s.dlg.open = 'yes'`) も知らせる。`createScrollPane` と `createMdEditor` は div・textarea の属性を全部受けるので、今までどおり名前の検査をしない (呼ぶ形と同じ)。
    - これで、コアに入れていた開発用の検査 (`s.dlg.open = true` は無い名前、とエラーにする、alpha.45) を削除した。代入が正しい書き方になったため。
3. **呼び出しと代入の共通化**: 部品を render の外で呼んだときも、プロパティに代入したときも、`update(patch, children)` 1 つを通る。指定を重ね、子は渡したときだけ入れ替え、値が変わった指定の `onXChange` に `{ reason: 'api' }` で知らせ、描き直しを頼む。同じ値の代入では知らせない。
4. **リアクティブな依存**: 部品は state の 1 段目にあるので、`s.dlg.open = true` はコアの 2 段目の代入として描き直しを頼み、部品の側も `update` で頼む (同じ予約にまとまる)。render の中で読んだ `s.tabs.value` は、次の描画で新しい値になる。関数で渡した指定は、読むたびに state で呼ぶので、依存を記録する仕組みは要らない (ricdom は描くたびに全部を読み直す)。
    - あわせて直したこと: 開発用のビルドでは、コアが 2 段目の関数 (`s.dlg.onOpenChange`) を警告用の Proxy で包んで返していて、製品用のビルドと値が違っていた (`===` で比べると違う)。関数は包まないようにした (製品用と同じ値)。
5. **アプリを外したときのテーマの解除**: `createTheme` の `dispose` が、マウント先を当てる前の状態に戻す (72.5)。`app.unmount()`、`delete app.theme`、`app.theme = createTheme(…)` (古い方を外してから新しい方を当てる) のどれでも同じ。
6. **複数のアプリの独立**: テーマを当てる先は `host.roots` (そのアプリのマウント先と、`portalTo` のときのアプリ専用の入れ物)。2 つのアプリは別のテーマを持ち、それぞれの dialog がそれぞれの色になる (実ブラウザで確認)。1 つのアプリを外しても、もう 1 つのテーマは残る。

### 72.3 テーマは state に置く部品 `createTheme({ palette, density, fontSize, vars })` (alpha.55 で `{ palette, style }` に。§87)

- **当てる先**: アプリのマウント先。自前の portal はマウント先の中にあるので、dialog・メニュー・toast にも届く (top layer に上がっても、CSS 変数の受け継ぎは DOM の親子に従う)。`portalTo` のときは、portalTo の要素の中に作るアプリ専用の入れ物 (`display: contents` の div) にも当てる。portalTo の要素そのものには当てない (ほかのアプリと共有しうる)。`document.body` には触らない。
- **描かなくても効く**: `createToast` と同じ。置いた時点で当て、描くたびに当て直す (関数で渡した指定が state に従うため。同じ指定なら `applyTheme` は要素に何も書かない、§71.3)。
- **1 つのアプリに 1 つ**: 2 つ置くと、同じ要素を取り合うので、エラーで 1 回知らせ、あとから置いた方は当てない。
- **指定**: `palette` (テーマの名前、旧 `theme`)、`density`、`fontSize`、`vars` (CSS 変数を名前で上書き)。`applyTheme(el, …)` の 2 番目の引数も同じ 4 つにした。名前を変えた理由: `s.theme.theme` にならないように。`palette` の代わりにオブジェクトを渡す形は無くし、上書きは `vars` の 1 つにした (名前とオブジェクトのどちらでも受ける、という例外を減らす)。
- **削除したもの**: 値を返すだけだった `createTheme(base, overrides)`・`createDensity`・`createFontSize` (「`create` で始まる名前は state に置く部品」の例外だった、§71.3)。要素から読む `exportTheme`・`exportSettings` (指定は state にあるので、保存は `{ ...s.theme }` を書き出せばよい)。型 `ExportedSettings`。
- **知らない名前を知らせる**: `applyTheme(el, { theme: 'dark' })` (alpha.45 までの名前) は、黙って light にせず「applyTheme has no option "theme". Available: …」と知らせる (開発用のビルドだけ)。部品の `createTheme` は、ほかの部品と同じ指定の検査で知らせる。
- **残したもの**: `applyTheme(el, { palette, density, fontSize, vars })`。アプリの外の要素 (サイトのナビバー、`document.body` を自分で塗りたいとき) に使う。`create…` ではないので、名前の規則の例外ではない。
- **ページ全体の色**: テーマはマウント先に当たるので、マウント先の外 (body の余白) は塗らない。ページ全体を塗りたいときは、マウント先を画面いっぱいにするか、`applyTheme(document.body, …)` を自分で呼ぶ。これは文書に FACT として書く。

### 72.4 スナップショットの規則 (オーナーの確認依頼 3、2026-12-11)

`{ ...s.part }`・`Object.keys(s.part)`・`for…in` は、どの部品でも次の規則。

- **並ぶもの**: 部品が持っている指定 = 渡した指定 (作るとき・呼んだとき・代入したとき・指定を渡して描いたとき) と、**部品が自分で変える値** (onXChange で知らせる値: `open` (dialog・popup・dropdown・splitter)、`size` (splitter)、`value` (tabs・accordion)、`openFolders` (tweakPanel))。自分で変える値だけは、渡さなくても既定の値で入っている。ほかの指定は、既定の値があっても、渡したものだけ並ぶ (未指定は並ばない、`''` を渡せば `''` で並ぶ、`delete` で未指定に戻る)。`children` とメソッドは並ばない (`s.dlg.children` で読む)。(72.10 で、試作の例外 2 つを消してこの形にした)
- **値**: 読んだときと同じ。関数で渡した指定は、アプリの state で呼んだ値 (アプリに置く前は関数のまま)。`on…` は関数のまま (JSON には入らない。ふつうのオブジェクトと同じ)。
- **浅いコピー**: 写しのオブジェクトは新しく、そのプロパティに代入しても部品は変わらない。中の配列やオブジェクトは、部品が持っているものそのもの (`{ ...s.acc }.value === s.acc.value`)。その場で変えると (`push`)、部品の値も変わるが、描き直しも onXChange も起きない (state の配列と同じ。新しい配列を代入する)。関数で渡した指定は、関数が返したものそのもの。写しは取った時点の値で、あとで部品の指定が置き換わっても変わらない。
- **写しを代入し直す** (`Object.assign(s.theme, saved)`) と、関数で渡した指定は写した時点の値に置き換わり、state に付いていかなくなる。戻したい指定だけを代入する。
- **JSON**: 部品は関数なので、`JSON.stringify(s.part)` は `undefined`、`JSON.stringify(app)` からは抜ける (JavaScript の関数と同じ)。JSON は `JSON.stringify({ ...s.theme })` で作る。
    - `toJSON` を持たせる案は試して、やめた。持たせると `JSON.stringify(app)` に部品が入り、読み込みで `Object.assign(app, saved)` やキーごとの代入をすると、部品がただのオブジェクトに置き換わって外れる。§70.6 で決めた「state を丸ごと保存しても、部品が黙って抜けるので困らない」が崩れる。`toJSON(key)` の `key` で「直接のときだけ書き出す」こともできるが、`JSON.stringify(s.theme)` と `JSON.stringify({ theme: s.theme })` で結果が変わる例外になる。
    - 再検討の条件: `JSON.stringify(s.part)` が `undefined` で困ったという報告が来たとき。
- **値を持たない部品**: `createMdEditor` と `createScrollPane` は、textarea・div の属性をそのまま受ける部品 (今までどおり)。`createMdEditor` の `value` は textarea の値で、変えるのは利用者とアプリ (oninput)。部品が自分で変える値ではないので、渡したときだけ並ぶ。`createToast`・`createFocusWhen` は指定を持たない。`createTooltip` は描くときに指定を渡す部品で、渡したものが並ぶ。
- テスト: 全部の部品 (14) について、並ぶのが「渡した指定 + 自分で変える値」ちょうどであること、`children` とメソッドが並ばないこと、`JSON.stringify(part)` が `undefined` で `JSON.stringify(app)` から部品が抜けること。並ぶ名前・評価した値・`on…`・浅いコピー・取った時点の値。

### 72.5 テーマを外すと、マウント先を当てる前の状態に戻す (オーナーの確認依頼 2)

- **試作の問題**: 外すときに `--ric-*`・`color-scheme`・`data-ricdom-theme` を全部消していた。マウント先に前から同じ名前の変数や属性があると、それも消えていた。
- **直したこと**: テーマが要素を受け持つ最初の時点で、その要素の inline の `--ric-*` と `color-scheme` (値と `!important`)、`data-ricdom-theme` の属性を覚える。外すときは、テーマが書いたものを消してから、覚えた値を戻す。入れ替えても、戻るのは最初の状態 (間のテーマの値は残らない)。
- **当たっている間**: マウント先の `--ric-*`・`color-scheme`・`data-ricdom-theme` はテーマが決める (前からあった値は使わない。変えたいときは `vars`)。`--ric-` で始まらない inline style には触らない。
- テスト: jsdom で値・属性・入れ替え、実ブラウザで `!important` (jsdom は変数の `!important` を持たない)。

### 72.6 コアの代入の検査を消して、失われた検出は無いか (オーナーの確認依頼 1)

- **消した検査の範囲**: 条件は `typeof target === 'function' && 'attach' in target` で、部品への代入にだけ効いていた。部品以外の state (ふつうのオブジェクト) の名前は、もともと検査していない (形の決まりが無いので、何が書き間違いか分からない)。開発用の「同じタスクで描き直しが起きなかった深い代入」の警告は、そのまま。
- **部品への書き間違い**: コアを通る代入 (`app.dlg.opne = true`) も、部品が受け取って指定の検査で知らせる (`tests/ui/themePart.test.ts` の「書き間違えた名前」)。
- **1 つだけ減った検出**: 開発用のビルドは、2 段目に置いた関数 (`{ cfg: { validate: fn } }` の `validate`) を警告用の Proxy で包んでいたので、その関数のプロパティへの代入 (`s.cfg.validate.foo = 1`) が「描き直しが起きなかった」と警告された。72.2 の 4 で関数を包まないようにしたので、この警告は出ない。もともと 3 段目より深い関数は包んでいなかった (2 段目だけの扱いだった) ので、どの深さでも同じ扱いにそろったことになる。製品用のビルドとも同じ値になる。再検討の条件: 関数のプロパティを state として使うアプリの報告が来たとき。

### 72.7 大きさ (gzip、min)

コア 5,350 → 5,357 (+7、`host.roots`)、ui 26,592 → 27,296 (+704。72.10 で既定値 2 か所を消して 27,350 から 54 減)、md-editor 5,480 → 5,806 (+326、`expose` を含むため)。ui は、値を返す関数と読む関数を消した分を、`expose` と部品の `createTheme` が上回った。`toJSON` をやめた分 (72.4) と、どのパレットにもある `--ric-color-fg-muted` / `--ric-color-border` を補う処理 (パレットが必ず決まるので通らない) を消した分で、試作より 72 バイト小さい。

### 72.8 テスト

- 新しく: `tests/ui/partAssign.test.ts` (読む・変える・消す・bind・書き間違い・メソッドへの代入・写し、部品ごとに回す物を含めて 29 件)、`tests/ui/themePart.test.ts` (マウント先・body に触らない・代入・bind・関数・vars・portal・portalTo・外す・入れ替え・2 つのアプリ・2 つの theme・書き間違い・元に戻す、14 件)、`tests/browser/themePart.test.ts` (top layer の dialog の色・2 つのアプリ・`!important` を元に戻す・portalTo、4 件)。試作の前のソースでは 21 件、試作 (`a59c32d`) のソースでは確認 3 点の 17 件が落ち、新しいソースで全部通る。
- 書き換え: `.props.x` → `.x` (テスト 38 ファイル)、`applyTheme(el, { theme })` → `{ palette }`、`createTheme('glass', { … })` → `{ palette: 'glass', vars: { … } }`。値を返す関数と読む関数のテストは削除。
- 名前の規則のテスト: 「部品は `props` を持つ」を「指定は部品のプロパティとして読める」「メソッドと指定は同じ名前にしない」に替え、`createTheme` も部品として対象に入れた。

### 72.9 資料とサンプル (オーナー承認「問題がなければ、資料・サンプル・AI向け文書・CHANGELOGを更新し…developに取り込んでください」)

- 型の名前は `ThemeProps` 1 つにした。試作では `applyTheme` の引数を `ApplyThemeOptions`、部品の props をその別名 `ThemeProps` にしていたが、中身が同じ 2 つの名前は覚える物を増やすだけ (原則 1)。
- `llms-full.txt` を作る `scripts/build-llms.mjs`: `…Instance` の型は props をプロパティとしても持つようになったので、その一覧から props と `children` を外す (props は `…Props` の一覧で説明する)。`props` を一覧から外す特例は、`props` が無くなったので消した。
- サンプル 02: 自分のテーマを持つ箱は、2 つ目のアプリにした (`#box` にマウントし、state に `createTheme`)。テーマの選択は `s.theme.palette = …` の代入。
- サンプル 11 の portalTo の節は、意味が変わった。以前は「`portalTo` の先のダイアログはページのテーマになる」を見せていたが、アプリのテーマは `portalTo` の中の入れ物にも当たるので、どちらのダイアログもアプリのテーマになる。本文をそのように書き換えた。
- AI 向けの完全な例 (`docs/llms/examples/`): 中身を中央に寄せる `main { max-width; margin: 0 auto }` は、テーマが `#app` だけを塗るので、まわりが塗られなくなる。`#app { min-height: 100vh; padding: 16px max(16px, (100% - 幅) / 2) }` にして、`#app` がページを覆ったまま中央に寄せる。
- サイトのナビバー (`examples/_nav.js`) は、どのアプリのものでもない `<body>` にテーマを当てるので `applyTheme(document.body, { palette })` のまま (書き方だけ変えた)。
- 監査の記録 (`docs/API_AUDIT.ja.md`、`docs/V1_PARITY_AUDIT.ja.md`) は、その時点の記録なので書き換えない。

### 72.10 公開前の確認 3 点 (オーナー、2026-12-11「alpha.46として公開する方向で進めてください」)

**1. mdEditor の `value` の例外を、一般的な規則にできないか → できた。例外は mdEditor ではなく、試作が足した 2 か所だった。**

- 規則: **部品が自分で変えて onXChange で知らせる値だけが、渡さなくても既定の値で入っている。ほかの指定は、既定の値があっても、渡したときだけ入る** (未指定と `''` は別。`''` は渡した値)。onXChange の有無で決まるので、部品ごとに覚えることが無い。
- この規則に合わなかったのは、72.4 の試作で足した `createCollapseBox` の `open` と `createTheme` の `palette`・`density`・`fontSize` の既定値 (どちらも自分では変えない)。消した (コードが減る)。`createTheme()` の `s.theme.palette` は `undefined` になり、描くときの既定は light。読む・bind する指定は渡す (`createTheme({ palette: 'light' })`、文書の例はみなそう書いている)。
    - 失うもの: 指定を渡さずに `s.theme.palette === 'light' ? 'dark' : 'light'` と切り替えると、1 回目は light を代入するだけで見た目が変わらない。ほかの部品の `width` などと同じ扱いで、例外を作らない方を取った (オーナーの「互換性より簡潔さと一貫性」)。
    - 再検討の条件: 渡していない指定が `undefined` と読めて困ったという報告。そのときは「既定の値を持つ指定は全部、最初から入れる」にそろえる案 (部品ごとに既定の表が要る) と比べる。
- **前回の報告の誤り**: mdEditor の `value` に既定の `''` を入れない理由を「`value` を渡さずに使うと、描くたびに入力が消えるから」と書いたが、誤り。mdEditor は `uiTextarea` と同じ制御された欄で、`value` を渡さなければ、もともと描くたびに `''` を書く (uiInput・uiTextarea・uiSelect は `value` を常に書く。§3.2 の編集中ガードの間だけ書かない)。並ばない本当の理由は、部品が自分で変える値ではないこと。テストで事実を固定した (`tests/mdEditor/mdEditor.test.ts`: 渡さなければ描き直しで `''`、oninput と value で文字が残る)。

**2. 写しが浅いコピーであることを正確に説明できているか → 足りなかった。** 「配列やオブジェクトは部品のものそのもの」だけで、何が起きるかを書いていなかった。SPEC §6 と 72.4 に、写しへの代入は部品を変えない、中の配列をその場で変えると部品の値が描き直しも知らせも無く変わる (state の配列と同じ)、写しを代入し直すと関数の指定が値に置き換わる、を書いた。どれもテストで確かめた。

**3. `Object.assign(part, { a, b })` と `part({ a, b })` の違い (render の外)**

- 同じこと: どちらも同じ入口 (update) を通る。描き直しは次の描画の 1 回にまとまる (スケジューラが頼みをまとめる、§4)。onXChange は変わった値ごとに 1 回。開発用の検査も同じ。
- 違い: 知らせの時点。呼ぶ形は、全部の指定を入れてから onXChange を呼ぶ。`Object.assign` は 1 つずつ代入するので、前の指定の onXChange の中では、後の指定はまだ前の値。
- render の中では、呼ぶ形は描く、代入は変更 (もう 1 回の描画を頼む。state への代入と同じで、render の中に書かない)。
- 統一しない理由: `Object.assign` は JavaScript の決まりで 1 つずつ代入する。部品の側で束ねる仕組み (次のタスクまで知らせを遅らせる) を入れると、1 つの代入の知らせが遅れる例外ができる。違いは事実として書く。
- テスト: `tests/ui/partAssign.test.ts` (描画 1 回・知らせ 1 回・知らせの時点)。

## 71. AI にリバーシを書かせた評価 (3 件) への対応 (2026-12-11、オーナー決定「おすすめの順で進めてください」)

**材料**: alpha.45 の公開後、オーナーが 3 つの AI に `llms-full.txt` だけを渡してリバーシを書かせ、使いやすさを聞いた。API の名前や書き方を間違えたという報告は 0 件。指摘は、設計 (テーマ、警告の言語) と、資料の案内だった。

**判断の基準 (オーナー、2026-12-10)**: 複数の AI が同じ所でつまずいたら、設計の問題を見つける材料にする。AI の推測に無条件で合わせるのではなく、命名規則と記法の一貫性で判断する。

### 71.1 警告とエラーの文を英語に、先頭の印を `ricdom: ` の 1 つに

- **何が問題だったか**: 文書は英語が正なのに、実行時の文は 60 個のほぼ全部が日本語だった (英語は 1 個)。AI 向け文書にも「一部の警告は日本語」と断り書きを入れていた。先頭の印も `RicDOM:` (コアの古い文)、`RicDOM UI:` (ui の古い文)、`ricdom:` (alpha.42 以降の文) の 3 つが混ざっていた。「原因がわかる警告を出す」(原則 4) は、読めない言語では果たせない。
- **決めたこと**: 実行時に出る文は全部英語。先頭は `ricdom: ` の 1 つ (パッケージの名前と同じ小文字)。`svgToDescriptor` が投げるエラーは、関数の名前を先頭に付ける今の形のまま。CLI (`ricdom-icon`) の文も英語。
- **文の中身は API ではない**と SPEC に書いた。テストや絞り込みは、文ではなく印で行う。
- **テストで分かったこと**: 部品の指定の検査のテストが、印の違い (`ricdom:` と `RicDOM UI:`) を使って「指定の警告だけ」を拾っていた。印を 1 つにしたら、CSS を読み込んでいないという知らせ (テストでは毎回出る) も拾った。印が 3 つあったことに、たまたま寄りかかっていた。テスト側で、その知らせを除くようにした。
- **大きさ (gzip、min)**: コア 5,585 → 5,350 (−235)、ui 27,002 → 26,581 (−421)、md-editor 5,665 → 5,480 (−185)。日本語は `\uXXXX` の形で入るので、英語のほうが短い。
- **見送ったこと**: 文を言語ごとに切り替える仕組み。規則と大きさが増える。日本語の説明が要る人には、文書 (README.ja、チュートリアル) がある。再検討の条件: 日本語の利用者から、英語の警告で原因が分からなかったという報告が来たとき。

### 71.2 資料の版が混ざる件

- **事実**: 版を固定した AI 向け文書は、alpha.42 から npm の配布物に入っていて、`https://cdn.jsdelivr.net/npm/ricdom@<版>/llms-full.txt` で読める。llms.txt にもその URL を載せていた。足りなかったのは、llms-full.txt 自身と README が、その場所を言っていないこと。評価した AI は、検索の古い写し (README が alpha.42、llms-full が alpha.43) を混ぜて読んでいた。
- **足したこと**: llms-full.txt の冒頭に、自分の固定した写しの URL と「ほかの版の資料と混ぜない」。README (英・日) に、サイトの URL は最新で、固定した写しは CDN にあること。
- **あわせて足したこと**: 開発用のファイルで `ricdom:` の文が出なくなるまで確かめてから `.min` に替える (本番用は警告を出さない、という指摘への答え)。CDN に届かない所では npm の配布物から取る、GitHub の写しには `dist/` が無いのでビルドが要る。

### 71.3 テーマを state に従わせる: 新しい API は足さず、render の中で `applyTheme` を呼ぶ

- **指摘 (3 件中 2 件)**: state に代入すれば画面が変わるのが基本なのに、テーマだけは代入のあとに `applyTheme` を呼ぶ必要がある。そのため `bindSelect(s, 'theme')` が使えず、`uiSelect` と自分の `onchange` に書き換えることになる (`bind…` は自分の `onchange` を持つので、渡したものは使われない)。文書も「reactive ではない。選択が変わるたびに呼び直す」と案内していた。
- **調べたこと (実ブラウザ)**:
    - render の中で `applyTheme(document.body, { theme: s.theme })` を呼ぶ形は、今のままで動く。`bindSelect(s, 'theme')` だけで切り替わり、portal に出る dialog にも色が届き、警告は出ない。`createApp` は作った時に 1 回描くので、最初のテーマは表示の前に当たる。
    - 同じ指定での呼び直しは 1 回 0.03ms。`style.setProperty` は値が同じなら何もせず、スタイルの計算し直しも起きない (ボタン 1,000 個のページで、呼んだ直後に位置を読んでも時間は変わらない。テーマを変えたときは 41ms)。
    - 同じ指定でも書かれていたのは `data-ricdom-theme` の属性だけ (`setAttribute` は同じ値でも「書いた」ことになり、MutationObserver に届く)。
- **決めたこと**: 新しい API は足さない。テーマが state にあるときは render の中で呼ぶ、を文書の書き方にする。`applyTheme` は、属性を「変わったときだけ」書くようにした (1 行)。これで、同じ指定なら要素に何も書かない。
- **なぜ部品や新しい関数にしないか**:
    - テーマを当てる部品 (`create…` を state に置いて render で描く) は、描いても何も出ない部品になり、「描き忘れると効かない」という失敗の仕方が 1 つ増える。
    - render の中に置く包み (`uiTheme({ theme }, …)` のような形) は、portal に届かない。自動の portal はアプリの置き場所 (target) の子なので、target の中に描いた要素のテーマは dialog やメニューに届かない。包みの形は、この例外を新しく作る。
    - `applyTheme` を render で呼ぶ形は、覚える規則を増やさない (「state に従うものは render に書く」のまま)。v1 も、`create_ui_page({ theme })` を render の中で描いてテーマを当てていた。
- **「render の中で副作用を起こさない」との関係**: 保存や通信は、今までどおり、state を変えるイベントの処理に書く。`applyTheme` は、state から画面を決める処理で、何回呼んでも結果が同じ。画面を描くことの一部として扱う。
- **変えなかったこと**: アプリの中に描いた要素にだけテーマを当てる形 (島)。今までどおり、描いたあとで `ref` の要素に `applyTheme` を呼ぶ。評価では出てこなかった。再検討の条件: 島のテーマを state に従わせたいという報告が来たとき (そのときは、属性と変数を返すだけの関数が候補。`style` のオブジェクトに `--ric-*` を書けることは確かめた)。
- **見つけたが、決めていないこと**: `createTheme` / `createDensity` / `createFontSize` は、変数のオブジェクトを返すだけの関数で、state に置く部品ではない。「`create` で始まる名前は、state の 1 段目に置く部品」という規則の例外になっている (`createApp` も)。名前を変えるかはオーナーの判断。

### 71.4 サンプル 17 (ボードゲーム): CSS の transition と、終わるのを待つ書き方

- **指摘 (3 件中 2 件)**: 1 件は「要素が残るので、色を変えるだけで CSS のアニメーションが効く。ゲームではこれがいちばん効いた」と評価し、1 件は「状態を一気に更新すると、裏返り中の DOM がすぐ差し替わる。`lastFlips` と `setTimeout` でアニメーションの終わりを待ってから手番を進めた」と書いた。盤面のようなサンプルと、待ち方の案内が無かった。
- **足したもの**: `examples/17-board-game.html` (リバーシ)。盤面は state の 64 個の数の配列、マスは 64 個の `<button>` (位置が変わらないので `key` は付けない)、石は class だけで決まる。置く石は `scale`、裏返る石は `rotate` と色 (半分まで回った所で切り替え) を transition で動かす。遅れは、石ごとの `--wait` (style のオブジェクトに書く)。
- **待ち方**: `app.renderNow()` で描いてから、盤面の `getAnimations({ subtree: true })` の `finished` を `Promise.allSettled` で待つ。CSS の時間をタイマーに書き写さないので、時間を書く場所は CSS の 1 か所。動きを減らす設定 (`prefers-reduced-motion`) では transition が無いので、待つものが無いだけで、スクリプトは変わらない。同じ書き方を llms-full.txt の §10 (Animation) に足した。
- **ライブラリに足さなかったもの**: 「transition が終わるまで待つ」関数。ブラウザの標準の API 2 つで書けて、どの要素を待つかはアプリが決めること。再検討の条件: 同じ 4 行を書くアプリが 2 件出たとき。
- **サンプルの中のほかの判断**:
    - 打てないマスは `disabled` にせず、`aria-disabled` と `tabindex: -1` にした。`disabled` にすると、打った直後のマスからフォーカスが外れる。Tab は打てるマスだけを回る。
    - 「コンピュータが白を持つ」は `bindCheckbox` ではなく `uiCheckbox` と自分の `onchange`。値を入れるだけでなく、その場でコンピュータが打つことがあるため (bind は値を入れるだけ、という規則の実例)。
    - `render` の外の関数は `app` を使う、と 1 行で書いた (評価の 1 件が「`s` と `app` の使い分けがややこしい」と書いている。規則は「render の中は `s`、外は `app`、どちらも同じ state」)。
    - 盤面の色はテーマの変数から取る (特定の製品の見た目に寄せない)。
- **確認 (実ブラウザ、英・日 × 開発用・製品用)**: 打った直後に transition が動いていて、その間は打てるマスが 0。白 (コンピュータ) の石が増えるのは、黒の石が止まったあと。64 個のマスの要素は最後まで同じ要素。キーボード (Enter) で打てる。コンピュータを外すと白の番で止まり、入れるとすぐ打つ。

## 70. 状態を持つ部品: 作る・変える・描くを同じ記法に。名前は規則から決める (2026-12-10、オーナー決定「今回の方式を本体に採用する方向で進めてください」)

**目標 (オーナー)**: API を覚えるのではなく、規則から API を推論できるライブラリにする。後方互換より、設計の簡潔さ・記法の一貫性・安全性を優先する。

**設計の原則 (オーナー、2026-12-10)**: API の数だけでなく、**利用者が覚える独立した規則の数を減らす**。例外は 1 つでも規則 1 つ分の重さがある (試験では、例外にした所で外れた: 70.4 と 70.2 の toast)。新しい仕組みを足すより、今ある仕組みを整理して共通にする。

### 70.1 部品の書き方 (規則は 4 つ)

1. **state の 1 段目に置く。** `createApp('#app', { dlg: createDialog({ title: '設定' }, '本文') }, (s) => s.dlg())`。置けば登録され、キーに別の値を入れるか、キーを消すか、アプリを外すと破棄される。登録の方法は、これ 1 つ (`createApp` の `setup` と `app.use()` は削除した、70.5)。
2. **作る・変える・描くは、同じ `f(props?, ...children)`。**
   - 作る: `createX(props, ...children)`。必須の指定は、ここで渡す (型が要求する)。
   - 変える: render の外で `s.x(props, ...children)`。渡した指定だけが変わり、子は渡したときだけ入れ替わる。描き直しは部品が頼む。
   - 描く: render の中で `s.x()`。指定を渡すと、変えてから描く。
   - 読む: `s.x.props` が、部品が今持っている指定。
3. **値は渡した時点の内容、関数は描く時点の内容。** `on…` 以外の指定と、子には、関数 `(s) => …` を渡せる。描くたびに、アプリの state を引数にして呼ばれる。JavaScript の値と関数の違いそのまま。state を読む中身は関数で渡せば、描く側は `s.x()` だけで済む。
4. **利用者の操作で値が変わったら、部品は自分の指定を書き換え、`onXChange(next, detail)` で知らせる。** `detail` はどの部品でも同じ形のオブジェクトで、`detail.reason` が「何が変えたか」(§70.13)。アプリが render の外から変えたときも、同じ `onXChange(next, { reason: 'api' })` が呼ばれる。値を関数で渡しているとき (アプリの state から決まる値) は、部品は書き換えず、知らせるだけ。

- **無くなったもの**: 「指定を持たない部品」という例外 (70.4)、状態を読み書きするメソッド 13 個 (`open()` `close()` `isOpen()` `getValue()` `getSize()` `toggle()` など)、`defaultOpen` `defaultValue` `defaultSize` の 6 個、「アプリが持つ / 部品が持つ」の区別、`setup`。
- **内部**: 仕組みは `internal/component.ts` の `guard.part` の 1 か所。部品は「渡された指定を持つ」だけで、render の中か外かはコアの `host.rendering` で見分ける。`createPartValue` は、持っている指定の読み書きになった。

### 70.2 名前の規則 (既存の部品にも、これから足す部品にも当てはめる)

| 名前 | 意味 | 使っている部品 |
|---|---|---|
| `open` (true / false) | 出す・隠す | dialog / popup / dropdown / collapseBox / splitter (横の領域) |
| `value` | 選んでいるもの・入力の値 | tabs (key 1 つ) / accordion (開いている key の配列) / uiInput などの入力 |
| `size` | 大きさ (px) | splitter |
| `onXChange(next, …)` | 状態 x が変わった | 上の 3 つと `openFolders` |
| `placement` | 置く側 | tooltip / splitter / popup |
| `variant` | 見た目の種類 | uiButton / uiText / tabs / toast (`show` の指定) |
| `trigger` | 開くボタン | dialog / popup / dropdown |
| `title` / `actions` / `side` / `content` | 見出し / 下に並ぶボタン / 横の領域の中身 / ヒントの中身 | dialog / dialog / splitter / tooltip |
| `items: [{ key, label, children }]` | 項目の並び | tabs / accordion |
| 子 | 主な中身 | どれも |
| HTML にある名前 | HTML のまま (`disabled` `class` `onclick` `aria-label`) | どれも |

- **今回そろえた 3 つ**: accordion の `open` (連想配列) → `value` (key の配列)。dialog に `trigger`。tweakPanel の `open` (連想配列) → `openFolders` (path の配列)。`open` は「true / false」の 1 つの意味だけにした。
- **toast の `type` → `variant` (あとからそろえた)**: 最初は「読み上げの役割 (`alert` / `status`) も決めるので、見た目の種類とは別」として残した。未使用の課題の試験で、**10 体が 10 体とも `{ variant: 'error' }` と書いて外した** (再検討の条件にしていたとおり)。しかも、知らない指定は黙って捨てていたので、何も出ずにふつうの見た目になった。`variant` に変え、`show` に知らない指定が来たら開発時に警告するようにした。
- **そろえていないもの (理由つき)**: `createMdEditor` は `value` と `oninput` (textarea と同じ HTML の名前。`onValueChange` は無い)。collapseBox の `open` には `onOpenChange` が無い (利用者の操作で変わらないので、知らせることが無い。アプリが変えたときは、他の部品と同じく `'api'` で呼ばれる)。tweakPanel は `openFolders` (開いているフォルダは複数なので、true / false の `open` ではない)。
- **新しい部品を足すときの決め方**: まず上の表から名前を取る。表に無い概念のときだけ新しい名前を作り、表に足す。

### 70.3 残る値と、その時だけの値

- **指定は残る。** 部品に渡した指定は、次に変えるまで残る (状態も設定も同じ)。
- **1 回きりの操作は、メソッド。** `toast.show(msg, opts)`、`popup.openAt(点か要素)`、`scrollPane.scrollToBottom()`。引数は、その呼び出しだけのもの。
- **DOM 要素は、その時だけのもの。** dialog の `returnFocus` に渡した要素は、次に閉じるときに 1 回使って忘れる (`s.dlg.props` からも消える)。渡すのは、開くときでも、開いたあとでもよい。**戻り先は、閉じる時点で決める**: 渡した要素が文書につながっていればそこ、外れていれば開いたときにフォーカスのあった要素、それも外れていれば戻さない (開いている間に要素が作り直された場合のため)。`returnFocus: false` (戻さない) は設定なので残る。
- **指定に入れてよい「その時だけの値」は、これ 1 つ。** ほかの 1 回きりの値 (toast の文、popup を出す位置) は、メソッドの引数。`open: true` は「その時だけ」ではなく、状態 (閉じると `false` に変わり、`props` で読める)。
- **閉じる理由**: 利用者の操作 (`'escape'` `'overlay'` など) も、アプリからの変更 (`'api'`) も、`onOpenChange(next, { reason })` に届く (§70.13)。アプリが自分で決めた理由を部品に通す口は無い (閉じる側のコードが理由を知っているので、その場に書く)。

### 70.4 1 つの部品を何か所にも使うとき (tooltip / collapseBox)

- 試作の途中では、この 2 つだけ「指定を持たず、使う場所ごとに全部渡す」例外にしていた。文書だけで書かせた試験で、3 体とも `createCollapseBox({ open: false }, 中身)` と、他の部品と同じ書き方をして外した。**例外をやめて、全部の部品を同じ仕組みにした** (規則が 1 つ減り、内部の分岐と型も 1 つ減った)。
- 1 か所で使うなら、他の部品と同じ: `box: createCollapseBox({ open: false }, 中身)`、`s.box({ open: true })`、`s.box()`。
- 何か所にも使うなら、描くときに場所ごとの指定を渡す: `s.tip({ content: '保存' }, ボタン)`。規則 2 のとおり、渡した指定は部品に残る。**ある場所で渡して、次の場所で省いた指定は、前の場所のものが使われる。** 何か所にも使う部品には、場所ごとに同じ組の指定を渡す。
- **tooltip は、場所ごとの `content` と `placement` を覚える。** 以前は「最後に描いた content」がどの場所にも出た (§21 に既知の穴として書いていた。未使用の課題の手本を書いて、両方の記法で外れたので気づいた)。描いた順の番号を包む側の要素に付け、出すときにその番号の指定を使う。
- collapseBox を何か所にも使うときは、今までどおり `key` で場所を分ける (開閉のアニメーションの状態を、描き直しをまたいで同じ場所に結び付けるため。並びが変わるので、描いた順の番号は使えない)。
- `createFocusWhen` は今までどおり `fw(ref 名, 条件)`。`createToast` は描かなくてよく、指定も持たない (`toast.show()` だけ)。どちらも、作るときに引数を渡すと開発時に警告する。

### 70.5 app.use() は公開の API から削除した (オーナー決定、2026-12-10)

調べた結果、**state に置けない部品も、`app.use()` でしかできないことも、見つからなかった**。オーナーの決定「公開の口は消す方向で」で削除した。

- 部品は 13 個とも、state の 1 段目に置いて動く (試験の課題と、全部品を通したテストで確認)。
- 数が決まっていない部品 (文書ごとのエディタなど) は、`app['editor-' + id] = createMdEditor()` のように 1 段目のキーに入れれば登録され、キーを消せば破棄される。`app.use()` で登録した部品は、アプリを外すまで破棄できなかった。
- state を丸ごと保存するアプリ: `JSON.stringify(app)` からは部品が黙って抜けるので、困らない (70.6)。
- **内部の仕組みは残る。** state に置いたときに通る登録の関数 (`register`) は同じ。`use` は予約された名前ではなくなり、ふつうの state のキーとして使える。
- 同じ部品を 2 つのキーに置いたときは、最後のキーが無くなったときに破棄する (`app.b = app.a; delete app.a` で部品が壊れないように)。
- **再検討の条件**: state のキーを使わずに登録したい道具 (部品をまとめて配るものなど) が、実際に出てきたとき。

### 70.6 state の保存

- **`JSON.stringify(app)` は今までどおり使える。** 部品は関数なので、JSON からは黙って抜ける (保存したいのはデータなので、これで合っている)。読み戻すときは、データのキーだけを `app.x = …` で入れる。
- **`structuredClone` は、部品を置く前から使えない** (state が Proxy のため。`structuredClone(app)` も `structuredClone(app.doc)` も DataCloneError。実測、開発用と本番用の両方)。複製は `JSON.parse(JSON.stringify(app.doc))` で作る。
- 独自の保存の仕組みは足さない (オーナー)。

### 70.7 弱点と、その扱い

- **値で渡した中身が state を読むと、古いまま残る。** 警告は出せない (値か関数かは、利用者が選ぶもの)。文書に「state を読む中身は関数で」と書く。
- **描くときに値を毎回渡すと、部品が変えた値は次の描画で上書きされる** (アプリが持つ値として働く。今までの「アプリが持つ」と同じ)。
- **開くときの戻り先 (`returnFocus` 省略)** は、開く処理をする描画の時点でフォーカスのある要素になる。以前の `open()` は呼んだ時点で決めていた。
- **「関数は描くときに呼ばれる」は、部品の指定と子の規則。** 素の要素や `uiButton` の属性には当てはまらない。試験で `uiButton({ disabled: (s) => s.busy })` と書いた例が出た。`disabled` `value` `checked` などは DOM のプロパティに入れるので、関数は true として働き、ボタンは黙って押せないままになっていた (alpha.15 の警告は属性だけを見ていた)。コアで、プロパティに関数が来たときも属性と同じ警告を出し、何も設定しないようにした。

- **popup と dropdown の `open` には、関数を渡せない。** 規則 3 の例外として残す (オーナーの依頼で理由を確かめた、2026-12-10。「合理的な制約であれば無理に解消する必要はありません」)。
  - **理由**: メニューの開閉は、真偽値 1 つでは決まらない。開くには場所 (トリガー、`openAt` の点か要素) が要り、閉じるのは部品のほう (外側を押す・スクロール・Escape・項目を選ぶ・他のメニューが開く)。関数で渡せるようにすると、これらの閉じ方がどれも「知らせるだけで、閉じない」になる (規則 4)。アプリが state を書くまで開いたままのメニューは、メニューとして壊れている。HTML の popover も同じ分け方で、`open` 属性は無く、状態は要素が持ち、`toggle` イベントで知らせる (`<dialog open>` には属性がある)。
  - **直すと増える仕組み**: 「知らせるだけ」の経路を閉じ方 5 つに足す / `openAt` の場所を、アプリが true を返すまで覚えておく (返さなければ古い場所が残る) / 関数で持つメニュー 2 つが同時に true のときの扱い (1 つ開いたら他を閉じる決まりと両立しない)。要望は 0 件。
  - **アプリがしたいことは、今の形でできる**: 開閉を state に写すのは `onOpenChange(next)`、変えるのは `s.menu({ open: true / false })`、読むのは `s.menu.props.open`。
  - **黙って無視しない**: 型で弾く (`Component` と `CreateArgs` の 3 つ目の型引数に、値でしか渡せない名前を書く。`createPopup({ open: () => true })` は型エラー) と、開発時の警告 (「関数は渡せません (開閉は部品が持ちます)。アプリの state に写すときは onOpenChange を使ってください」)。
  - **再検討の条件**: アプリの state から開閉を決めたい、という報告が出たとき。
- **`splitter.props.size` は、渡した値のまま** (最小・最大に収めるのは描くときだけ)。収めた値を知りたいときは `onSizeChange` を使う。
- **`portalTo` の要素に中身があると、何も描かれなかった → 直した (オーナーの依頼「可能であれば修正し」、2026-12-10)。** 以前は、渡された要素の直下に位置で照合して描いていたので、もとの中身をアプリの物と取り違えた (alpha.44 も同じ)。**要素の中に、アプリ専用の入れ物 (`<div style="display:contents">`) を 1 つ足して、そこへ描く**ようにした。
  - 要素に、もとの中身があってよい。2 つのアプリが同じ要素を使える。`unmount()` は、自分の入れ物だけを外す。
  - 入れ物は箱を作らないので、置き方は要素の直下に描いたときと同じ (中身はどれも `position: fixed`)。
  - 部品に渡す `host.portal` は、`portalTo` の要素のまま (dialog は、その兄弟を操作できなくする。入れ物を渡すと、操作できなくなる範囲が「要素の中の他の物」に変わってしまう)。
  - 自前の portal (top layer に上げるほう) は変えていない。コアは +31 バイト。テストは `tests/portal.test.ts` (先に赤を確認: 3 件)。
- **`onXChange` の 2 番目の引数** は、§70.13 で 1 つの形 (`detail` のオブジェクト) にそろえた。それまでは文字列で、部品ごとに意味が違った (dialog は閉じ方、accordion は key、tweakPanel は path、ほかは無し)。accordion の key が `'api'` という項目を見分けられない弱点も、そこで無くなった。
- **部品が決める既定値は、作った時から `props` にある** (§70.12 で直した。それまでは最初の描画まで無く、render の中で描く前に `s.split.props.open` を読むと `undefined` だった)。tabs の `value` (既定は先頭の項目) も、項目が配列なら作った時に入る (§70.13)。項目が関数のときだけ、state が要るので最初の描画で決まる。
- **TypeScript: 関数で渡す指定の中で `app` を読むと、`app` の型を推論できない** (`createTabs({ value: () => app.tab })` は TS7022。`app` の型が、その関数の戻り値の型に依存するため。`render` の中で `app` を読むのも同じ)。**避け方は、規則 3 のとおりに引数の `s` から読むこと** (`value: (s) => s.tab`)。`on…` のハンドラは戻り値が型に関わらないので、`app` を使ってよい (`onValueChange: (next) => { app.tab = next; }`)。型を宣言して書くなら `const app: App<State> = createApp<State>(…)` (注釈だけだと、`busy: false` が `false` 型に絞られて代入できない)。tsc 5.9 の strict で 10 通りを確かめた (2026-12-10。最初にここへ書いた「ハンドラが `app` を使うとエラー」は誤りだった)。
- **`popup.openAt()` の型に `EventTarget | null` を足した。** `openAt(ev.currentTarget)` が、そのままでは型エラーになっていた (DOM の型では `EventTarget | null`。AI 向けの文書の例を型で検査して気づいた)。動作は変えていない (要素でも点でもなければ、エラーを出して何もしない)。

### 70.8 文書だけで書かせた試験 (2026-12-10)

道具は同じ: 規則を書いたメモと課題だけを渡し、答えを実ブラウザで採点する。課題は 14 個 (今までの 12 個に collapseBox と tooltip)。モデルは 2 種類 (3 体と 2 体)、記法ごとに 5 体。答えは書き直していない。

| | 今の記法 + 名前の規則 | 新しい記法 + 名前の規則 |
|---|---|---|
| 答えたときのビルドで採点 | 57 / 70 | 62 / 70 |
| 試験で分かった穴を API の側で直したあと (答えはそのまま) | 60 / 70 | 65 / 70 |
| さらに、課題の読み落とし 1 種類 (小さいボタン = `size: 'sm'`) だけ答えに足す | 64 / 70 | 69 / 70 |

- API の側の直し: 今の記法は accordion に `getValue()` (tabs にあって accordion に無かった、5 体中 3 体が外した)。新しい記法は 70.4 (collapseBox と tooltip の例外をやめる、5 体中 3 体が外した)。
- 残った外れ: 今の記法は、splitter に `style` を渡す (2 体)、作るときに指定を渡す `createDialog({ … })` (1 体、2 課題)、collapseBox に無いメソッド `toggle()` (2 体)。新しい記法は、70.7 の `disabled` に関数 (1 体)。
- 前回までの結果 (同じ道具、12 課題、3 体ずつ): 記法だけを変えた版は、今の記法と同じ点 (10 課題で 20/30 と 20/30)。名前の規則を書いて accordion を `value` にすると 26/36 → 25/36 (3 体とも dialog の `trigger` で外した)、dialog に `trigger` を足すと同じ答えで 34/36。
- **読み取れること**: 点を大きく上げたのは名前の規則。記法の統一の効果は、今回の 2 列の差 (5 点 = 7%) で、中身は「メソッドの有無を覚えなくてよい」「作るときに指定を渡してよい」の 2 つ。体数が少ないので、差の大きさは目安。

### 70.9 未使用の課題での試験 (2026-12-10、最終版)

70.8 の結果を見て API を直したので、**使っていない課題 12 個**を新しく作って、もう一度試した (オーナーの依頼)。道具と体数は同じ (記法ごとに 5 体、答えは書き直していない)。メモは、今の記法の側は 70.8 と同じ、新しい記法の側は「例外」の段落を外したもの。手本の答えは、両方とも 12 / 12。

| | 今の記法 + 名前の規則 | 新しい記法 + 名前の規則 |
|---|---|---|
| 答えたときのビルドで採点 (無修正) | 52 / 60 | 53 / 60 |
| toast の `type` を `variant` に直したあと (答えはそのまま、両方のビルドに同じ直し) | 57 / 60 | 58 / 60 |

- **10 体とも外したのは 1 課題**: toast のエラー表示。メモに名前が無く、全員が `variant` と推測した (70.2)。
- 残った外れ: 今の記法は 3 つとも collapseBox (無い指定 `defaultOpen` と無いメソッド `toggle()` が 2 体、1 つの部品で 2 つの箱を描いたのが 1 体)。新しい記法は、tooltip に DOM 要素を渡した 1 体と、答えの中の書き間違い (未定義の変数) の 1 体。
- **読み取れること**: 記法の差は 1 点で、この体数では差があるとは言えない。向きは 70.8 と同じ (今の記法の外れは「メソッドや指定の有無を覚える所」に集まり、新しい記法には、その種類の外れが無い)。点を動かしたのは、今回も名前の規則 (5 点)。
- 70.8 の 14 課題を最終版のビルドで採点し直すと、新しい記法は 65 / 70 のまま (あとの変更で下がっていない)。

### 70.10 登録・通知・破棄: 前の版 (プロトタイプ) の問題が戻らないこと

| 前の版で起きたこと | 今の決まり | 確かめるテスト |
|---|---|---|
| 登録を忘れても、黙って動かないだけだった (通知の口が、置き方しだいで入らなかった) | 登録していない部品は、エラーを出して何も描かない | `partsLifecycleAll` (13 個とも)、`partsInState` |
| 2 段目に置く・render の中で作る、でも見かけ上は動いた | エラーを 1 回出して、何も描かない | `partsInState` |
| 画面の外へ出す部品が、置き場所によって出なかった (ためた描画が流されない) | 部品は毎回の描画で聞かれる。1 段目に置けば最初の描画から出る | `createAppStateParts`、`partsLifecycleAll` |
| 部品が自分で変わっても、描き直しが起きない置き方があった | 部品の変更は、必ずアプリの描き直しになる | `partsLifecycleAll` (操作のある 6 個) |
| 外した部品が、document のイベントを聞き続けた | キーを消す・置き換える・アプリを外す、のどれでも聞くのをやめる | `partsLifecycleAll` (13 個を開いた状態で、付けた数と外した数を数える) |
| 外した部品が、あとからアプリを描き直した | 破棄した部品は、描き直しを頼まない | `partsLifecycleAll` |
| 1 つの部品を 2 つの画面で使うと、片方が黙って動かなかった | 2 つ目のアプリに置いた時点でエラー | `partsLifecycleAll` (13 個とも)、`partsInState` |
| (今回の整理で入りうる穴) 同じ部品を 2 つのキーに置いて、片方を消す | 最後のキーが無くなるまで破棄しない | `createAppPartKeys` (開発用と本番用) |

**この表を作るテストで見つけて直したもの 2 つ** (どちらも alpha.44 にもある):

- **登録していない toast の `show()` は、黙って何もしなかった。** 描かなくてよい部品なので、描くときの確認を通らなかった。`show()` でも確認するようにした。
- **`unmount()` しても、描いたものが画面に残った。** 開いた dialog があると、幕がページを覆ったまま、閉じる手段も無くなる (部品は、もう Escape もクリックも聞いていない)。実ブラウザで確認。`unmount()` は、アプリが描いたものを消すようにした (target の中と、portal の中。`portalTo` の要素そのものは残す)。**他の利用者の見え方も変わる**: アプリを外したあとの画面を残しておく使い方は、できなくなる。

### 70.11 大きさ (gzip、alpha.44 との差)

| | alpha.44 | 試作の最終版 | alpha.45 (develop) | alpha.44 との差 |
|---|---|---|---|---|
| コア | 5,335 | 5,487 | 5,585 | +250 (4.7%) |
| ui | 26,500 | 27,063 | 27,002 | +502 (1.9%) |
| md-editor | 5,301 | 5,643 | 5,665 | +364 (6.9%) |

- **試作のあとの増減** (§70.12): コアは、`portalTo` の入れ物 (+31)、`portalTo` が要素でないときのエラー、部品の notify が「発火忘れ」の保留を捨てる分で +98。ui は、足したもの (既定値を作った時に入れる、描かれたかの印) より、**製品用のビルドに残っていた開発用のコードを消した分のほうが大きく、−156**。md-editor は、共通の仕組みの増加分で +18。

- **md-editor の増え方が大きく見える理由**: md-editor の IIFE は、部品の共通の仕組み (`internal/component.ts`) を自分の中にも持っている (ui の IIFE とは別のファイルなので、共有できない)。共通の仕組みが「指定を持つ・関数を描くときに呼ぶ・render の外での変更・`onXChange`」を受け持つようになった分が約 +213、2 つのアプリに置いたときの確認と文が約 +60、残りは引数の確認など。同じ増加が、小さいファイルでは大きい割合に見える (ui では、13 個の部品から消えたメソッドの分と相殺されて +2.1%)。md-editor だけの機能は足していない。
- コアの増加は、`host.rendering`、キーごとの登録と破棄、DOM のプロパティに関数が来たときの警告、`unmount()` で描いたものを消す分。天井 5,200B は、すでに alpha.44 で超えている (絶対ではない、という決め直しのあと)。
- テストは 1,429 本 (全部通る。§70.13 の前は 1,416 本、ui は 26,907、md-editor は 5,661)。試作の時点では 1,395 本で、`llmsDocs` の 1 本が、AI 向けの文書を新しい記法で書き直すまで赤だった。

### 70.12 develop への反映と、設計の原則 4 つ (2026-12-10、2.0.0-alpha.45、オーナー決定「今回の方式を採用し、developへの反映を進めてください」)

- **決定**: 採用する。`unmount()` の変更 (描いたものを消す) と、splitter の矢印キーの修正も、この版に入れる。未使用の課題の試験では、新旧の記法で成功率の差は出なかった。採用の理由は、API の数が減ること・記法がそろうこと・内部が整理されること・安全性が保たれること。main への反映と公開は、最終報告のあとでオーナーが決める。
- **これからの設計の原則 (オーナー)**:
    1. 覚える独立した規則の数を減らす。
    2. 知らない API でも、知っている API から名前と使い方を推論できるようにする。
    3. 例外をできるだけ作らない。
    4. 不正な指定や使い方を黙って無視しない。原因がわかるエラーか警告を出す。

  新しい部品・指定・関数を足すときは、この 4 つで確かめる。試験で 10 体の AI が全員 toast の `variant` を推論した (文書に書く前に) ことが、2 の実例。
- **残っていた例外 2 つの扱い** (§70.7 に詳細):
    - popup と dropdown の `open` に関数を渡せないこと → **残す**。理由のある制約 (メニューは自分から閉じる。開く場所も部品が持つ)。原則 4 に合わせて、型のエラーと開発用ビルドの警告で知らせる。
    - `portalTo` の要素に他の中身があると描けないこと → **直した**。要素の中に、アプリ専用の入れ物を 1 つ作って、その中に描く。
- **文書を直している間に見つけて、原則 4 で直したもの**:
    - **`createApp` の知らない options**: alpha.44 のアプリが `{ setup }` を渡したまま上げると、何も言わずに無視されていた (部品が登録されないので別のエラーは出るが、原因が `setup` だとは分からない)。開発用のビルドが `createApp の options に "setup" という指定はありません。使えるのは: portalTo` と知らせる。知らない名前を全部知らせる形にした (`setup` だけを特別に扱うと、消した API の名前がコードに残る)。
    - **`portalTo` が要素でないとき** (セレクタの文字列など): `appendChild` で例外になり、アプリが起動しなかった。`console.error` を出して、自動の置き場所を使う (ricdom の「エラーは console.error、throw しない」に合わせる)。製品用のビルドでも働く。
    - **部品が決める既定値が、最初の描画まで `props` に無かった** (サンプルを書き直した作業者が、実ブラウザで見つけた): `s.split.props.open ? '隠す' : '出す'` を、`s.split()` より前に書くと、最初の画面だけ逆になる。既定値は作る時点で分かっているので、`createPartValue` が作った時に `props` に入れるようにした (足したのは 1 行)。tabs の `value` だけは項目から決まるので、最初の描画のまま。
    - **tweakPanel のフォルダの中の値を変えると、「再描画が発火されませんでした」が出る** (2 人の作業者が別々に見つけた。alpha.44 でも同じに出ることを、npm の alpha.44 を実ブラウザで動かして確かめた): 部品が `data.border.width = v` と深い場所に書いてから、描き直しを頼む。頼む経路 (`host.notify`) は Proxy を通らないので、「発火忘れ」の保留が残っていた。画面は正しく変わるので、理由のない警告だった。`host.notify` が保留を捨てるようにした (`renderNow()` と同じ扱い。§29 の「実害が確定した時点で警告する」に合う。アプリが深い場所に書いただけのときは、今までどおり警告が出る)。
    - **開いたのに、render の中で描いていない dialog・popup・dropdown** (2 人の作業者が別々に見つけた): dialog は何も出ず、`openAt()` だけで使う popup は中身が空で出て、Escape でも外側のクリックでも閉じない。`{ open: true }` を渡した popup・dropdown は、描かれるのを待ち続ける。どれも何も言わなかった。開発用のビルドが、部品ごとに 1 回 `createDialog の部品が開いていますが、render の中で描かれていません。…` と知らせる。開いている間だけ描く書き方 (`s.show ? s.dlg() : null`) も同じ警告で分かる: 閉じる処理は描くときに始まるので、描くのをやめると dialog が画面に残り続ける (SPEC を書き直した作業者が見つけた)。閉じている部品を描いていないのは、警告しない (別の画面にある部品)。**「描かなくても出るようにする」(toast と同じ) は採らなかった**: 「描くのは `s.x()`」の規則に、dialog だけの例外が増える。関数で渡した中身を呼ぶ時点も変わる。再検討の条件: この警告を見たという報告が 2 件来たら、「trigger の無い dialog は、描かなくても出る」を検討する。
    - **`popup.openAt(ev.currentTarget)` が型エラー**: `currentTarget` の型は `EventTarget | null` なので、文書の例のとおりに書くとキャストが要った。引数の型に `EventTarget | null` を足した (実行時は変わらない。要素でも座標でもない値は、今までどおり `console.error` を出して何もしない)。
- **製品用のビルドに、開発用の検査のコードが残っていた** (大きさを測って気づいた): `if (開発用か) { const known = …; 検査 }` や `if (開発用か) for (const key in …) …` は、条件が `false` に畳まれても、**中に宣言 (`const`・`let`・`for` の変数) があると esbuild が中身を消さない** (`if(!1){let d=…}` の形で min に残る。実測)。別の関数に切り出しても、呼び出しは消えるが宣言が残る (§34 の教訓と同じ)。**決まり: 開発用の検査は、宣言を含まない形でその場に書く** (式の形 `(開発用か) && Object.keys(x).forEach(…)`、または宣言の無い `if`)。試作で入れた 2 か所 (toast の `show` の指定の検査、tweakPanel の `keys` の検査) と、今回足した 2 か所を直した。確かめ方: min の中の `if(!1)` が 0 個であること、警告の文が入っていないこと。
- **文書の統一**: README (英・日)、チュートリアル (英・日)、GUIDE、SPEC、サンプル 16 本、`llms.txt`・`llms-full.txt` と完全なページ 3 枚を、新しい記法だけにした。古い記法が残るのは、CHANGELOG の「これまで」の列、過去の記録 (この設計書の §68 以前、`V1_VS_V2.ja.md`、監査の 2 文書。どれも冒頭に「過去の記録」と書いてある)、それに「古い名前を渡すと警告が出る」ことを確かめるテストだけ。
- **確かめ方**: Markdown の中の例は、`createApp('#app'` を含むものを全部、開発用のビルドの実ブラウザで動かした (エラーと警告が出ないこと、ボタンを押しても出ないこと)。サンプルは 16 本とも、英語と日本語で、開発用と製品用のビルドで開いた。CDN から読む形は、`npm pack` した中身を jsDelivr の URL で返して確かめた (公開前の版は CDN に無いので)。
- **再検討の条件**: (a) 公開のあとの試験 (内部を知らない AI に、前と同じ依頼でリバーシ・数独などを作らせる) で、同じ間違いが 2 体以上に出たら、その名前か規則を直す。(b) popup・dropdown の `open` を state から決めたいという報告が 2 件来たら、§70.7 の案を検討する。(c) `createApp` の options が増えるときは、警告の「使えるのは」の一覧も増やす (テスト `createAppOptions` が、一覧に `portalTo` があることを見ている)。

### 70.13 通知の 2 番目の引数を 1 つの形に。tabs の value は作った時から (2026-12-10、2.0.0-alpha.45、オーナーの指摘)

- **オーナーの指摘**: 最終報告に書いた弱点のうち、「accordion の key と理由がぶつかる」「dialog の trigger で開くと理由が `'api'`」「popup の最初の通知に理由が無い」は、別々の問題ではなく、通知の設計が 1 つにそろっていないことから来ている。個別に直すのではなく、通知の設計をそろえて解けないか。例として `onValueChange(value, { reason: 'trigger', key: 'api' })`。簡潔に解けるなら alpha.45 に入れる。内部が複雑になるなら入れない。
- **それまでの形**: 2 番目の引数は文字列 1 つで、部品ごとに意味が違った。dialog は閉じ方、accordion は押した項目の key、tweakPanel は押したフォルダの path、tabs・splitter・popup・dropdown は無し。アプリが変えたときは、どれも `'api'`。「何が変えたか」と「どの項目か」が同じ場所に入るので、ぶつかる。原則 1 (規則を減らす) と 2 (推論できる) にも反していた: 部品ごとに覚えることが 4 通りある。
- **決めた形**: 2 番目の引数は、どの部品でもオブジェクト `detail`。
    - `detail.reason`: 何が変えたか。アプリのコードなら `'api'`、利用者の操作なら `'user'`。**必ず入る。**
    - dialog は、`'user'` の代わりに、使ったものの名前: `'trigger'` / `'close-button'` / `'escape'` / `'overlay'`。開き方・閉じ方でアプリの扱いが変わる部品だから (幕では閉じない、Escape では確認する、など)。
    - どの項目かは、名前の付いた欄: accordion は `detail.key`、tweakPanel は `detail.path`。利用者の操作のときだけ入る。
- **3 つの弱点は、個別の分岐なしで無くなった**:
    - key が `'api'` の項目 → 理由は `reason`、項目は `key` で、場所が別。
    - dialog の trigger → `{ reason: 'trigger' }`。それまで `'api'` だったのは、trigger のクリックを「アプリが変えた」と同じ経路で通していたため。
    - popup を `open: true` で作ったとき → 最初に描いたあとで開くときに `{ reason: 'api' }` で知らせる (開いたのはアプリのコードなので)。
- **内部は、共通の仕組みの 2 行だけ**: `createPartValue` の `change(next, detail?)` が `{ reason: 'user', ...detail }` を渡し、部品を呼んで変えたときの通知が `{ reason: 'api' }` を渡す。部品の側は、accordion が `{ key }`、tweakPanel が `{ path }`、dialog が `{ reason }` を渡すだけ。tabs・splitter は 1 文字も変えていない (型の宣言だけ)。popup・dropdown は、メニューの内部の通知に理由を 1 つ通した。ui は +95 バイト、コアは変わらない。新しい仕組みは足していない。
- **型は、props にそのまま書く** (`detail: { reason: 'user' | 'api'; key?: string }`)。名前の付いた型 (`ChangeDetail`) を一度作って、やめた: エディタで指定の上にカーソルを置いたとき、中身がそのまま見えるほうがよい。AI 向けの文書も、型の名前を別の場所で引かずに読める。`DialogCloseReason` の公開はやめた (覚える名前が 1 つ減る)。
- **決めなかったこと**:
    - **popup・dropdown の閉じ方を細かく分ける** (`'escape'` `'outside'` `'select'` `'scroll'` など) → しない。メニューが閉じた理由でアプリが動きを変える例を、16 アプリのどれにも見ていない。**再検討の条件**: 理由で分けたいという報告が 1 件来たとき (そのときは、dialog と同じに `'user'` の代わりに名前を入れる。形は変えずに足せる)。
    - **tabs にも `key` を付ける** → しない。`next` がその key なので、同じ値が 2 つになる。
    - **`reason` を dialog 以外では省く** → しない。「あるときと無いとき」がまた例外になる。
- **tabs の `value`**: 既定 (先頭の項目) を、項目が配列なら作った時に `props.value` に入れる (`createTabs` の最後の 1 行)。項目が関数のときは、state が無いと項目が決まらないので、最初の描画で決まる (これは残る。作るときに `value` を渡せば初めからある)。項目が空なら `undefined` のまま。
- **テスト**: `tests/ui/changeDetail.test.ts` (13 本。先に赤を確認: 10 本)。前の形を期待していた既存のテスト 17 本を新しい形に直した。全部で 1,429 本。
- **文書**: SPEC §6 の規則 4 (表を新しい形に)、GUIDE、llms-full、サンプル 05・07・10、CHANGELOG (対応表に dialog・accordion・tweakPanel の行)。

## 69. key 付きの兄弟: 残る要素は動かさない、タグが違えば作り直す (2026-12-10、2.0.0-alpha.44、App-C の報告 2 件)

- **報告 1**: 前の兄弟が消えると、後ろの key 付きの要素が一度 DOM から外されて、入れ直される。要素は同じでも、外れた瞬間にスクロール位置が 0 に戻り、`blur` が出て、IME の変換中の文字が確定する。アプリでは、本文の上のエラー表示が消えるたびに、本文がそうなっていた。
- **原因**: keyed の照合は、1 回のループで「相手を決める」と「置く」を同時にして、消える要素は最後に取り除いていた。消える要素が前に残っているあいだ、残る要素は 1 つずつその前へ移される。リストの行を 1 つ消すと、後ろの行が全部移っていた (テストで確認)。alpha.0 からある。
- **直し方**: 「決める」「消える要素を取り除く」「置く」の 3 つに分けた。先に取り除けば、残る要素は初めから正しい順に並んでいて、動かない。新しい仕組みは足していない (同じ照合を、順番を変えて行うだけ)。
- **並べ替えも同じ理由で直した**: 行が後ろへ移るとき、通り過ぎる行のほうを 1 つずつ前へ移していた (先頭の行を末尾へ移すと、ほかの行が全部移る)。alpha.38 でフォーカスは戻すようにしたが、スクロール位置と変換中の文字は戻らない。置きたい要素が今の位置の 1 つ後ろにあるときは、今の位置の要素を飛ばして、あとで自分の番に移す。1 行の移動なら、移るのはその 1 行だけになる。それ以外の並べ替え (ソートなど) は、最小の回数とは限らない (SPEC §2.2 に表)。
- **報告 2**: 同じ key でタグが違うと、前の要素が使い回される (`<div>` のまま class と中身だけ変わる)。文書は「key かタグを変えると新しい要素になる」と書いていて、key の無い兄弟は実際にそうなる。**仕様のほうを文書に合わせた**: タグは後から変えられないので、使い回した結果は誰の意図でもない。同じ key でタグが違えば、前の要素を取り除いて新しく作る。
- **調べ方**: jsdom のテストは、親の子リストの変化の記録 (MutationObserver) で「残る要素に、外した・入れたの記録が 1 件も無い」ことを見る。実ブラウザのテストは、スクロール位置・フォーカス・`blur` の回数を見る。並べ替えは、4 行の全 24 通りと行の出入りを組み合わせて、結果の順と「同じ要素のまま」を見る。どれも直す前に失敗することを確かめた。IME の変換は、テストにしていない (報告も CDP での確認)。
- **大きさ (gzip、min)**: コア 5,276 → 5,335 (+59)。ui と md-editor は変わらない。
- **再検討の条件**: ソートなどの並べ替えで、移る要素が多いことが実害になったという報告が来たとき (最小の回数で移すには、順が保たれている最長の並びを求める計算が要る。コアが大きくなるので、今は入れていない)。

## 68. 状態を持つ部品の名前をそろえる (2026-12-10、2.0.0-alpha.43、オーナー決定「はい。」)

- **何が問題だったか**: 呼び方は alpha.42 でそろったが、中の名前がばらばらだった。最初の値が作るときの引数だったり props だったり、開く状態が `open`・`visible`・`collapsed`、通知が `onClose`・`onToggle`・`onChange`・`onCollapseChange`、開くボタンの渡し方が 3 通り。1 つ覚えても次の部品で役に立たない。しかも JavaScript では、違う名前を書いても何も言わずに無視された。
- **物差し (オーナー)**: 「あるべき姿（利用者や、利用するAIからみて、使いやすいか、間違えにくいか、こうであってほしい）」。API の監査 §14.3 の B・C・D は「今の名前で凍結」をおすすめしていたが、後方互換を目的にしないと決め直した (§65) ので、その判断を取り消した。
- **規則**:
    1. 設定は全部、描くときに渡す。`create…()` は引数を取らない。
    2. 状態 `x` には `x` / `defaultX` / `onXChange(next, …)` / `isX()` か `getX()`。開く・畳む・見せるは、全部 `open`。
    3. 部品の中の部品は、そのまま渡す (`trigger: uiButton(…)`)。見た目の設定を作り直さない。
    4. 無視される指定を、黙って捨てない。
    5. 主な中身は子で渡す。一覧は `items: { key, label, children }`、置く側は `placement`。
- **推測テスト** (文書を読まない AI に、部品 2 つの例だけを見せて 14 問を書かせ、実ブラウザで採点。各 3 本、計 42 点)。`tabs` の `value` と、`splitter` の本文を子で渡す形は、AI がそろってそう書いたので、はじめの案から変えた。

    | | 今までの名前 | 新しい名前 |
    |---|---|---|
    | 1 回で書いたもの | 11 | 22 |
    | 警告を見て 1 回直したもの | 24 | 36 |

    **限界**: 本数が少なく、どれも同じ会社の AI。採点は実装前の試作で行った。今までの形では書けない問題が 2 問ある。
- **dialog は自分のボタンを描かない**。dialog だけが「その場に描く形」と「何も描かない形」の 2 つを持っていた。`open()` を自分のボタンから呼ぶ形は、状態で開く形とも並びがそろう。
- **古い名前は残さない**。両方を受け付けると、規則が 2 つになる。代わりに、開発用のビルドが使える名前の一覧を出し、CHANGELOG に直し方の表を載せた。
- **検査の表は型と突き合わせる**: 部品ごとに「名前と値の形」の表を 1 つ持ち、props の型に無い名前や書き忘れは型エラーになる。名前の規則そのものは、公開した型を読むテスト (`tests/ui/partNames.test.ts`) が見る。新しい部品を足しても、規則から外れると止まる。
- **`style` の文字列 (オーナー「受け付ける。けど、なるべくObjectで入れてねってインフォメーションが返せるとなおよいかと。」)**: 入口で object に直す。差分と DOM への書き込みは object しか知らないまま。開発用のビルドが、直した object を見せて 1 回だけ知らせる (`console.info`)。型は object だけにした: TypeScript では、書いた時点で良い形に導ける。
- **コアの内部関数 8 個を、公開から外した (オーナー「はい。外してください。」)**。API の監査 §14.3 の A。
- **大きさ (gzip、min)**: コア 5,241 → 5,276、ui 26,603 → 26,500、md-editor は 5,284 → 5,301。コアの増加は `style` の文字列の分。検査のコードは、製品用のビルドには入らない。
- **外部レビュー (alpha.42 を見てもらったもの) への対応**: README の上のほうに動くサンプルへのリンク / README の例を、文字コードなどを含む完全な HTML に (日本語の例は、文字コードの指定が無いと化けることがある) / 日本語チュートリアルの見出し / 版を固定した AI 向け文書からは、同じ版のサンプルと文書を指す / 「この文書に無い名前は存在しない」を「公開 API だけを使う」に (文書に無い内部の名前も、実際には存在するため)。
- **App-C の報告 2 件 (alpha.42 の取り込みで見つかったもの。どちらも alpha.39 より前からある)**:
    1. `createMdEditor` の欄が作り直されると、真っ白になる。ミラーを描き直すかどうかを本文の文字だけで決めていて、新しいミラーが空のまま残った。描いたミラーの要素も覚えて比べる。実ブラウザのテストで先に再現した (別の場所に描く・一度描かずにまた描く)。
    2. 開発用のビルドで、状態から読んだ物を Electron の IPC に渡せない。警告のための Proxy は複製できないため。**仕組みは変えず、文書を直した**: SPEC §3 は「spread で写せば足りる」「製品用のビルドでは必ず通る」と書いていたが、Chromium で測るとどちらも違った (開発用では spread の中身も Proxy、製品用でも 1 段目のオブジェクトは Proxy)。どちらのビルドでも通る方法は 2 つ: `createApp` に渡した元のオブジェクトから読む / JSON で写す。Electron で使うアプリが開発用のビルドを避ける理由になるので、ガイドと llms-full.txt にも書いた。**再検討の条件**: 同じ報告が別のアプリからも来たら、読んだ値を Proxy で包まない警告の方法 (描画のあとに状態の変化を比べるなど) を設計する。
- **再検討の条件**: 規則に合わない部品 (状態が 2 つ以上の値の組になるなど) が必要になったとき。`onXChange` を自分で状態を持つときにも呼ぶことで、二重に処理したという報告が来たとき。

## 67. AI 向けの文書: llms.txt と llms-full.txt (2026-12-10、2.0.0-alpha.42、オーナー指示「公開前にAI向けドキュメントとしてllms.txtとllms-full.txtを作成してください」)

- **目的**: RicDOM を知らない AI が、作りたいアプリの説明とこの文書だけで、動くアプリを書けること。`llms.txt` は短い入口 (書式は llmstxt.org の v2.1)、`llms-full.txt` は、ほかの文書を読まなくてよい 1 ファイル。
- **二重に管理しない**: 原稿は `docs/llms/` の 2 つの .md とサンプル 7 本。部品の props とメソッドの一覧 (名前・型・省略の可否) は TypeScript の型から作り、手で書くのは説明だけ。版と CDN の URL は package.json から、アイコンのデータはソースから入れる。`npm run build:llms` が直下の 2 ファイルを書き出す。
- **食い違いは止まる**:
    - 作るとき (`scripts/build-llms.mjs`): 説明の無い props、型に無い props、ソースと違う既定値、文書に出てこない公開関数と型、公開していない `ui…`・`create…`・`bind…` の名前。`npm test` が「作り直した結果と同じ」ことも見るので、版を上げて作り直し忘れても止まる。
    - `npm run check:llms` (CI でも動く): 載せたコードの断片の型検査と、完成したページ 9 枚の実ブラウザでの操作。警告の出る開発用のファイルに差し替えて、警告が出る書き方も誤りにする。リンク先のファイルがあることも見る。`--online` を付けると全部の URL に要求を送る (公開した後に使う)。
- **置く場所**: リポジトリの直下、サイトの直下、npm のパッケージ (版を固定した CDN の URL で読める)。リンクは全部絶対 URL なので、別のサイトに写しても切れない。サイトの各ページの `<link rel="describedby">` と README から案内する。
- **言語は英語だけ**。日本語版は作らない: AI は英語の文書から日本語のアプリを書け、2 つ持つと片方が古くなる。**再検討の条件**: 日本語で頼んだときに、英語の文書が原因の誤りが報告されたら。
- **試した結果**: ricdom を知らない AI に、同じ注文 (かんばん・家計簿・15 パズル) と文書だけを渡し、動作確認なしで 1 回で書かせて、実ブラウザで 1 本 10 項目を採点した。

    | 渡した文書 | 合格した項目 | 3 本のうち画面が出たもの |
    |---|---|---|
    | README だけ (リンク先は読ませない) | 7 / 30 | 1 |
    | llms.txt と llms-full.txt (最初の版) | 29 / 30 | 3 |
    | 直した版 (同じモデルで 1 本、小さいモデルで 3 本) | 40 / 40 | 4 本中 4 |

    使ったトークンは、作業全体で README だけが約 73,000、llms が約 115,000 (どちらも、AI の道具の説明などの共通分を含む)。差の約 4 万が、文書を読む分と、書いたコードが増えた分。落ちた 1 項目は「`bindSelect` に渡した `onchange` は使われない」と書いていなかったことが原因で、ほかの不明点と一緒に足した。README だけの AI は、`ricdom/ui` の CDN の URL も部品の props も推測するしかなかったので、README にも `ricdom/ui` を CDN から読む例を足した。
    **限界**: 1 条件 1〜3 本の小さな試しで、どれも同じ会社の AI。README の条件は、リンク先の GUIDE や SPEC を読めば良くなるはずだが、それは測っていない。
- **書いていて分かったこと** (部品は変えていない): `uiRange` と `uiColor` に渡した `aria-label` は外側の `<div>` に付き、中の入力欄の名前にならない。文書では `label('Volume', bindRange(…))` と包む書き方を案内した。**再検討の条件**: 名前の無いスライダーの報告が来たら、`aria-label` を中の入力欄に移す。

## 66. SVG の属性の型 (2026-12-10、2.0.0-alpha.42、オーナー指示「RicDOMの重要な機能に関わるため、独立した改善課題として検討してください」)

- **何が起きていたか**: SVG の属性のほとんどが型に無かった。属性の型は「DOM の型のうち、文字列・数値・真偽値のメンバー」から作っていたが、SVG の DOM では `cx` も `viewBox` も `SVGAnimatedLength` のようなオブジェクトなので、全部落ちていた。`fill` や `stroke-width` (見た目の属性) と、`d`・`points`・フィルター・アニメーションの属性は、DOM の型にそもそも無い。描画そのものは前から正しく、**型だけの問題**。
- **直し方**: 要素ごとの属性は、DOM の型のうち `baseVal` を持つメンバーから作る (SVG の「アニメーションできる属性」の印。TypeScript 付属の型が更新されれば、こちらも追従する)。DOM の型に無いものだけ、名前の一覧 (`SvgAttrName`) を 1 つ持つ。値は `string | number | null`。
- **名前は大文字と小文字を区別する** (`viewBox` だけで、`viewbox` は型エラー)。HTML の属性は区別しない (`readOnly` と `readonly` のどちらも書ける)。実際のブラウザの動きに合わせた。
- **見た目の属性は、どの SVG 要素にも書ける**ことにした (要素ごとに絞らない)。仕様でもどの要素にも書けて、`<g>` に書いて子に継承させるのが普通の使い方なので。
- **実行時のコードは 0 バイト** (型だけ)。
- **再検討の条件**: 一覧に無い属性の報告が来たら足す。3 件を超えて続くなら、一覧を仕様から作る仕組みを検討する。

## 65. タグの関数と部品の呼び方を 1 つに: `f(props?, ...children)` (2026-12-10、2.0.0-alpha.42、オーナー決定「RicDOM Coreへの標準搭載と、ricdom/uiの呼び出し規約の統一を進めてください」)

- **前提の決め直し (オーナー、2026-12-09)**: canon は「UI の正規のデータ構造は plain object」という意味で、「書き方は 1 つだけ」ではない。コアの 5,200 バイトは絶対の天井ではない。後方互換は目的ではない。設計全体のシンプルさで判断する。
- **価値はどこか (オーナー)**: 「コード量や配布サイズの削減以上に、HTMLタグ、ricdom/ui、自作コンポーネントの呼び出し規約が統一されることに価値がある」。
- **決めたこと**:
    1. **呼び方は `f(props?, ...children)` の 1 つ**。HTML / SVG のタグ (`tags.div`)、状態を持たない部品 (`uiButton`)、状態を持つ部品 (`dlg = app.use(createDialog())` の `dlg`)、自作の部品 (`component()` で作る) のどれも同じ。
    2. **引数を分けるのは `component()` の 1 か所だけ**。タグの関数も `component()` で作る。部品ごとに「最初の引数は props か」を判定しない。
    3. **戻り値は今までと同じ plain object**。描画と差分のコードは、この変更を知らない。オブジェクトを直接書いても、まったく同じ木になる。
    4. **主役の中身は子、2 つ目以降の置き場所は名前のある props**。dialog の `actions`・`triggerChildren`、splitter の `side`・`main`、progress の `label`・`action`。データの並び (tabs と accordion の `items`、select の `options`) も props。
    5. **先に要るデータがある関数は、それを前に置く**: `uiIcon(descriptor, props?)`、`bindCheckbox(s, key, props?, ...children)`。
- **props と子の見分け方**: 最初の引数が「配列でなく、文字列の `tag` を持たないオブジェクト」なら props。ノードは必ず文字列の `tag` を持つので、取り違えは起きない。
- **無言で消えるものを無くす**:
    - `children` を props の中に書くと、型エラー。JavaScript や変数から来たときは、捨てずに先頭の子にする。**このため、alpha.41 までの書き方の JavaScript はそのまま動く** (alpha.41 のサンプル 16 本を、直さずに新しいビルドで動かして、画面とクリック後の状態が同じことを実ブラウザで確認)。
    - コアは配列を 1 段しか平らにしておらず、2 段目より深い要素が無言で消えていた。子を受け取って渡し直す書き方 (`div(children)`) では起きやすいので、何段でも平らにした。
    - ui の props の型にあった「何でも通る」`[key: string]: unknown` を 21 か所すべて無くした。`uiButton({ varient: 'primary' })` や `disabeld` が型エラーになる。API の監査 §14.4 で「承知のうえ」としていた点の解消。
- **型の定義は 1 か所 (`AttrsOf<K>`)**: ノードの型、タグの関数、ui の props (土台のタグの属性 + 自分の props) を、全部ここから作る。まとめる途中で、前からの型の誤りが見つかったので直した: `htmlFor` と書くと意味のない `htmlfor` 属性になる (正しくは `for`) / `aria-*` に真偽値が書けた (`aria-expanded=""` になり無効) / `draggable`・`spellcheck` も同じ / `list`・`form` などが書けなかった / `min`・`max`・`step` に数値が書けなかった。
- **Proxy について (オーナー「よりシンプルで安全な実装がないか引き続き検討する」)**: 4 つを比べた。

    | 案 | コアの gzip の増加 | 判断 |
    |---|---|---|
    | `tag('div')` を公開し、利用者が作る | +103 | `const div = tag('div')` を毎回書くことになる |
    | **`tags` だけ Proxy (採用)** | **+150** | 使う分を取り出すだけ。custom element も書ける |
    | 171 個のタグ名の一覧を持つ | +807 | 一覧の手入れが要る。custom element は別の入口になる |
    | 最初に聞かれたときにブラウザに実在を確かめる | 未計測 | jsdom や古いブラウザで結果が変わる |

    - 採用した形は、state の Proxy とは別物で、状態も追跡も持たない「最初に聞かれた名前の関数を作って覚える」だけのもの。JavaScript 自身が聞いてくる名前 (`then`・`toJSON`・`toString` など、記号) はタグにしない (`await tags` が止まる、`JSON.stringify` が壊れる、を防ぐ)。
    - ricdom/ui と md-editor の中では Proxy を使わない (`createTag` の定数、`src/ui/internal/tags.ts`)。
    - 打ち間違い (`tags.dvi`) は実行時には止まらず、`<dvi>` になる。これは `{ tag: 'dvi' }` と書いたときと同じで、TypeScript では型エラーになる。
    - **再検討の条件**: Proxy が原因の不具合が 1 件でも出たら、一覧を持つ案に替える (公開する形は変わらない)。
- **使わない部品が落ちること**: 部品が `component()` の戻り値になったので、そのままでは、`uiButton` だけを import したアプリにも全部品が入った (gzip で約 3.4KB の増加。実装の途中の計測で発見)。呼び出しの前に `/* @__PURE__ */` を付けて直した。定義の側に付ける `@__NO_SIDE_EFFECTS__` は、esbuild が別のファイルの呼び出しに効かせないので使えない。付け忘れは `tests/ui/treeShaking.test.ts` が見つける。
- **大きさ (`.iife.min.js`、Node.js の gzip の level 9。既定の強さだと ui は約 100 バイト大きく出る)**:

    | | alpha.41 | alpha.42 | 差 |
    |---|---|---|---|
    | コア | 5,044 | 5,241 | +197 |
    | ui | 26,581 | 26,603 | +22 |
    | コア + ui | 31,625 | 31,844 | **+219 (+0.7%)** |
    | md-editor | 4,916 | 5,057 | +141 |
    | `uiButton` だけを import (ESM、コアなし) | 6,438 | 1,333 | **−5,105** |

    ui の中のノード 209 個もタグの関数で書き直し、型の言い張り (`as unknown as` など) は 95 行から 17 行に減った。サンプルとサイトは 2,252 行が 1,993 行に。型検査の時間は 11.3 秒から約 13.5 秒に増えた。
- **オブジェクトで書き続ける場所**: UI そのものがデータのとき。サンプル 16 (SVG エディタ) の図形は、状態の中のオブジェクトがそのまま描かれるのが要点なので、変えていない。
- **確認**: サンプル 16 本、サイトの 3 ページを実ブラウザで開き、ボタンを順に押しながら、alpha.41 と DOM を比べた。違いは、意図して直した説明の文だけ。チュートリアルの実行例 14 個 × 2 言語も同じ (`component()` の例を 1 つ追加)。
- **公開の前の独立したレビュー (別のエージェントが、新旧の ui に 1,652 通りの呼び方をして HTML を比べた)**: 普通の呼び方での違いは無し。見つかったもののうち、次を直した。
    1. **`items.map(li)` と書くと、番号と配列まで子になる**。`map` が 3 つの引数を渡すため。どれも子にできる値なので、型では止められない。番号と配列を黙って捨てる案は採らなかった (`li(x, 0, [x])` と本当に書いた人の子が消える)。開発用のビルドで、関数ごとに 1 回警告する。SPEC §1.1 に FACT。
    2. **見えない子 (null / undefined / false) だけのとき、uiProgress と uiCheckbox に空の要素が付いた** (`false` は alpha.41 でも)。`component()` が見えない子を除くことにした。部品は `children.length` だけで判断できる。描画の側も前から除いているので、DOM の差分の取り方は変わらない。
    3. 型: 省略できる props をそのまま渡せる / `tag` と `children` という名前の props を断る / `translate`・`autocorrect`・`popovertarget` / SVG の `type`・`rotate`・`href` など / `component()` の部品を export して型定義を作るとエラー (TS4023) になる。直す途中で、`<form>` の属性が何でも通る穴 (DOM の型の「どんな名前でも any」を写していた) も見つかって直した。
    4. `uiButton` だけを import したときのサイズを測り直すと 6,907 バイトで、ほとんどが使わない部品の CSS の文字列だった (alpha.41 でも同じ)。変数を埋め込んだテンプレート文字列は、束ねる道具が「消してよい」と判断できない。`cssTemplates.ts` の 34 個を、文字列ではなく関数にした。出来上がる CSS は 1 バイトも変わらない。`uiButton` だけの問題ではなく、`ricdom/ui` の公開関数はどれを 1 つ import しても (`version` だけでも) 227 個の規則が入っていた。tree shaking のテストは、全部の公開関数を、配布物と同じく 1 ファイルに束ねた後の物で確かめる形に直した (ソースを直接束ねると、使わないファイルが丸ごと落ちて見逃す)。`ricdom-ui.css` の中に、どの部品も使わないクラスや、2 度書かれた選択子は無かった。残る重なりは 1 つ: `<script>` 用の `ricdom-ui.iife.min.js` は `injectStyles()` のために CSS の文字列 (gzip 約 5.7KB) を持つので、`<link>` で CSS を読むページは同じ内容を 2 度受け取る。1 本の `<script>` だけで見た目まで揃う使い方を残すため、分けない。再検討の条件: `<script>` 版の大きさが困るという報告が来たとき。
    5. 状態に置いた `Map` / `Set` / `Date` のメソッドが例外になる (Proxy 越しの this を受け付けない)。AI 向けの文書を書くために「何が追跡されるか」を実物で測っていて見つけた。包むのは普通の object・クラスのインスタンス・関数だけにした (コア +21 バイト)。
    6. 直さなかったもの: 子を取らない部品 (`uiSelect` など) に JavaScript から `children` を渡すと、前は無視され、いまは先頭に入る。型では書けず、「無言で消さない」の側に倒れているため。
- **この版で変えなかった名前**: 開くボタンの渡し方 (dialog の `triggerChildren`、popup の `trigger`、dropdown の `label`) と、tabs と accordion の語彙は、部品によって違うまま (API の監査 §14.3 の B と C)。呼び方ではなく props の名前の話なので、別に決める。

## 64. サイトの公開前のレビュー: 入口・リンク・言語・言い回し、npm に出る手元のパス (2026-12-08、2.0.0-alpha.41、オーナー承認「はい。修正してください」)

- **きっかけ**: サイトを GitHub Pages で公開する前に、オーナーが確認用の AI に全 22 ページ (トップ、チュートリアル、ガイド、仕様、アイコン、サンプル一覧と 16 本) を読ませた。「リンクは切れていないが、開いても目的を果たせない箇所がある」という報告。統括が 1 件ずつ実物と突き合わせて、下の 8 件と言い回し 5 件を確認した。
- **直したもの (どれも、先に検査を足して落ちることを確かめてから)**:
    1. **トップに導入の手順が無かった**。カウンターとリンク集だけで、α 版であることも書いていなかった。→ α 版の注意書き (版は読み込んだ bundle の `ricdom.version`) と、「まず動かす」の節 (版を固定した HTML 1 枚の例、`npm install ricdom@alpha`、ガイドの「読み込み方の選び方」へのリンク) を足した。
    2. **トップの npm の案内に入れ方が無かった**。npm の `latest` は `0.0.0-stage` を指している。これは最初の公開のときに npm 自身が作った仮の版 (`"stub": true`、中身は README と package.json だけ) で、`latest` が指していた alpha.39 を取り下げたときに、ここへ戻った。`@alpha` を付けずに入れると、この空の版が入る (実際に入れて確認した)。→ カードの説明を `npm install ricdom@alpha` に。**根本は `latest` が α を指していないこと**で、これは npm の側の設定 (オーナーの作業)。下の「決まっていないこと」に書く。
    3. **`npx ricdom-icon <name>` は、ricdom を入れていない場所では別のパッケージを探す**。npm は `ricdom-icon` という名前のパッケージを取りに行く。その名前は ricdom のものではなく、いまは空いている (他人が取れば、別の物が実行される)。→ アイコンのページと SPEC §12 に、どこでも動く `npx --package=ricdom@alpha ricdom-icon <name>` を併記した。SPEC には FACT として理由も書いた。実行して動くことを確認済み。
    4. **チュートリアルの「英語版は TUTORIAL.md」(逆も) を押しても、言語が変わらなかった**。リンクを同じ `tutorial.html` に書き換えるだけで、言語は保存した設定のままだった。→ `?lang=en` / `?lang=ja` で言語を URL から指定できるようにした (`examples/_i18n.js`。サンプルのページでも効く)。順番は URL → 前に選んだ言語 → ブラウザの言語。URL で指定した言語は保存もする (次のページも同じ言語で開くように)。ナビで言語を切り替えたら、URL の `lang` も書き換える (再読み込みで戻らないように)。知らない値は無視する。
    5. **本文の「サンプル」のリンクが、動くデモではなく GitHub のソースへ行った**。→ `../examples/…` はサイトの中のページへ。ソースは、各サンプルのナビの「Source」ボタンで読める。
    6. **ガイドの `CHANGELOG.md` のリンクが、サイトの中の生の Markdown へ行った** (整形されずに出る)。→ トップと同じく GitHub へ。
    7. **ガイドと仕様は英語だけなのに、日本語表示のとき本文が `lang="ja"` の下にあった**。→ 本文と目次に `lang="en"` を付けた (`ricdomDoc.mount` の `docLang`)。
    8. **JavaScript を動かさない読み手 (HTML を取得するだけの AI、検索) には、どのページも中身が空だった**。→ 5 ページ (トップ、チュートリアル、ガイド、仕様、アイコン) の HTML に、静的な入口 (`.site-static`) をそのまま書いた。トップは概要・いまの版・最小の例・Markdown への直リンク、ほかは「このページの本文はこの Markdown」。全ページに `<meta name="description">` も足した。
- **静的な入口の作り (なぜこの形か)**: `<head>` の 1 行のインラインスクリプトが `<html>` に `js` クラスを付け、CSS の `.js .site-static { display: none }` で隠す。スクリプトは描画の前に走るので、JavaScript が動く読み手に静的な入口が一瞬見えることは無い。`<noscript>` にしなかったのは、HTML から本文を取り出す道具の中に `<noscript>` を捨てるものがあるため。トップの「まず動かす」の例は、静的な入口の `<pre>` を JavaScript が読んで表示する (例を 2 か所に書かない)。
- **「デモを開く」と「ソースを見る」を分ける案は採らなかった**: 文書の中のリンクは GitHub で読む人のためにも働く必要がある (そこでは `../examples/index.html` がソースの一覧になる)。サイトの側だけで行き先を変えれば足りる。
- **ガイドからチュートリアルへのリンク**: `TUTORIAL.ja.md` は「日本語版」と名指ししているので `?lang=ja` を付ける。`TUTORIAL.md` は言語を付けない (日本語で読んでいる人を、英語に切り替えさせない)。チュートリアル自身の中の「英語版は TUTORIAL.md」だけは、そのページのもう一方の言語なので `?lang=en` (`ricdomDoc.mount` の `langFiles`)。
- **言い回し (日英とも)**: 「儀式のいらない Proxy state」→「代入するだけで画面が更新される」/「最初から最後まで型が付きます」→「TypeScript で書けば型チェックと補完が効き、素の JavaScript でもそのまま動きます」(直後の「TypeScript は必須ではない」と食い違って見えた) /「すべての規則と FACT」→「API と動作ルールの詳しい仕様」/ サンプル 11 の題「複数のアプリと島」→「既存のページにアプリを埋め込む」(「島」は本文の見出しで説明している。ファイル名は変えていない) / サンプル 10「パネルを弄ると」→「パネルの値を変えると」。
- **検査 (`scripts/examplesSmoke.mjs` と `tests/docsCdnVersion.test.ts` に足した)**: トップに版を固定した例と `npm install ricdom@alpha` と α 版の注意書きがある / JavaScript なしで 5 ページの静的な入口が見え、指している Markdown が配信されている / JavaScript ありでは静的な入口が見えない / チュートリアルのもう一方の言語へのリンクが `?lang=` を指す / サンプルへのリンクが GitHub のソースを指していない / `?lang=en` が保存した言語より優先され、切り替えると URL が追従し、知らない値は無視される / ガイドと仕様の本文と目次が `lang="en"` / ガイドの CHANGELOG が GitHub を指す / アイコンの案内に `--package=ricdom@alpha` がある / `@alpha` も版も付けない `npm install ricdom` を利用者向けの文書に書いていない / トップの版が package.json と同じ。
- **実ブラウザで確かめたこと**: トップの日本語表示と「まず動かす」、チュートリアルの言語リンクを押して英語に切り替わること、ガイドの日本語表示での `lang` とリンク先。幅 375px で全 22 ページ × 2 言語を開いて、横のはみ出しは 0 件。アイコンは、キーボードだけ (絞り込み → Tab → Enter) でコピーできた。AI チャットのデモは、外への通信 0 件で応答が出た。
- **指摘のうち、直さなかったもの**: AI チャットの「API キーと入力内容の送信先を入力欄の近くに」は、接続設定の入力欄のすぐ下に「この Endpoint にだけ送る、保存しない」の文がすでにある。CDN の到達性は、こちらから jsDelivr と unpkg の alpha.40 を取得できた。
- **npm に手元のパスが出ていた**: alpha.40 の公開情報 (レジストリのメタデータ) の `_from` と `_resolved` に、公開した PC のフォルダの場所 (OS のユーザー名を含む) が入っていた。配布物の中身には入っていない。**原因**: `.tgz` を場所で指定して `npm publish` したこと。npm は、`.tgz` を指定するとその場所を公開情報に書き、フォルダを指定すると `package.json` だけを読むので書かない (npm 11.19 の `lib/commands/publish.js` で確認)。**対応 (オーナー決定)**: alpha.41 からはフォルダから公開する。検査済みの `.tgz` を展開したフォルダを公開するので、「検査した物をそのまま出す」は変わらない。公開のあとの確認に、`_from`・`_resolved` が無いことを足した。alpha.40 は、alpha.41 の公開のあとに取り下げる (公開情報は書き換えられないため)。
- **GitHub のリポジトリのレビュー (同じ日、公開中の main = alpha.40 の時点を対象に、Markdown 13 本とサンプル 8 本、リンクとコードの参照先 155 件)**: Quick start は通る (CDN、`npm install ricdom@alpha`、ソースからのビルドとも)。リンク切れは無し。指摘のうち、develop の取り込みですでに無くなっていたもの (チュートリアルの「どのスニペットも貼れば動く」、サンプル一覧が英語でデモの一部が日本語) を除いて、次を直した (オーナー承認「はい。入れてください」)。
    1. **ソースからのビルドに要る Node.js の版**: README は「18 以上」と書いていたが、開発用の Vite 7 は `^20.19.0 || >=22.12.0`。→ README 英日と CONTRIBUTING を「22.12 以上 (CI は 22)」に。パッケージを使う側の要件 (`engines: >=18`、`ricdom-icon` コマンド) とは分けて書いた。
    2. **CONTRIBUTING**: Node の版、初回の `npx playwright install chromium`、PR の前に走らせる一覧に `test:examples` と `check:package` (CI が走らせているのに、一覧に無かった)。
    3. **README の「API は確定」**: すぐ後ろの「alpha で名前を変えたり削ったりすることがある」と食い違って見えた。→「主な機能は揃っている。2.0.0 までは API が変わることがある」。
    4. **README の冒頭の 3 項目**を、サイトのトップで直した言い回しに揃えた。日本語版の比較表の「一級」は「型定義を同梱 (TS 製)」、「本物のアクセシビリティ」は「WAI-ARIA APG のパターンに沿って作り、実ブラウザのテストで確かめている」に。
    5. **README の上部に 3 つの入口** (自分の HTML で試す / 既存のアプリに組み込む / v1 から移行する) と、**「最初に知っておく 2 つの規則」の節** (state を追いかけるのは 2 段目まで、それより深いところは親を差し替える / 状態を持つ部品は `use()` で登録する。短い例つき)。レビューの文面は「ネストした状態は直接変更せず」だったが、v2 は 1 段下までは追いかける (SPEC §3) ので、規則はそのとおりに書いた。
    6. **ガイドの冒頭の「どのコードも .html に貼れば動く」は事実と違った** (32 個の枠のうち、そのまま動くのは 3 個。9 個は `import` で書いた断片)。→ 冒頭に「コードの読み方」(完全なページと断片の 2 種類、断片を HTML で動かすときの直し方) を置いた。チュートリアルも、`<div id="app">` で始まる例は「(1) の読み込みの 1 行を上に足すと動く」ことを、最初の例の直後に書いた (サイトでは枠の下で動いているが、GitHub で読む人には読み込みの行が無いことが分からなかった)。**枠の 1 つ 1 つに「完全」「断片」の札を付ける案は採らなかった** (60 個以上ある。規則を 1 か所に書けば読み分けられる)。
    7. **README に書いたコードが動くことを CI で確かめる** (`scripts/examplesSmoke.mjs` の `checkReadmeExamples`): Quick start が `0 → 1` になる / 規則 1 の 4 行を 1 行ずつ実行して、再描画される・されないが書いたとおり / 規則 2 のトーストが出る / README 英日とサイトのトップの Quick start が同じコード。CDN の URL は、その場でビルドした `dist/` に読み替える (公開前の版でも確かめられるように)。
    8. **内部記録の 4 本** (この設計書、API の監査、v1 との比較 2 本) の冒頭に「過去の記録です。現在の使い方は README と SPEC を参照」を揃えた。
- **決まったこと (オーナー)**: npm の `latest` を alpha.41 に向ける (オーナーが公開のあとに `npm dist-tag add ricdom@2.0.0-alpha.41 latest`)。向けたあとは `npm install ricdom` で α が入るが、文書は `ricdom@alpha` のままにする (版を上げるたびに `latest` を付け替える必要があり、付け替え忘れても `@alpha` は正しいため)。公開のあとの確認で `latest` を表示する。
- **Pages に載せる文書は 4 本に絞る (オーナー決定「絞ってください」、2026-12-08、npm に alpha.41 を公開したあと)**: それまでは `docs/*.md` を全部コピーしていたので、サイトが使わない 4 本 (設計書、API の監査、v1 との比較 2 本) も載る作りだった。
    - 漏れる心配からではない (4 本は GitHub ですでに公開していて、新しく見えるものは無い)。理由は 2 つ: 丸ごと写すと、`docs/` に新しく置いたファイルが誰も決めないままサイトに出る。サイトのどこからもリンクしていないのに URL の直接指定で読めて、過去の記録が「今の使い方」として読まれる。
    - `scripts/build-site.mjs` が `SITE_DOCS` (TUTORIAL 英日・GUIDE・SPEC) だけを写す。1 本でも無ければビルドを止める。
    - 文書の中から、サイトに無い `docs/` の `.md` へのリンクは GitHub へ向ける (`site/_doc.js` の `rewriteHref`。それまでは `docs/…` を指していたので、絞ると 404 になる。いまの 4 本にそういうリンクは無い)。
    - 検査 (`test:examples` の「サイトに出す文書」): `_site/docs/` がちょうど 4 本、サイトのページが指す `docs/*.md` がその中にある、リンクの向き先。先に検査を足して落ちることを見てから直した。
    - **npm の配布物には関係しない** (サイトと検査のスクリプトと、この設計書だけの変更)。コミットのあとに詰め直して、公開した物と shasum が同じことを確かめた。
- **再検討の条件**: 文書のページ (チュートリアル・ガイド・仕様) の本文そのものを静的な HTML にする案は見送った (ビルドで Markdown を HTML にする仕組みが要る。いまは Markdown への直リンクで足りる)。「HTML だけを読む道具が Markdown へのリンクをたどらず、本文に届かない」という報告が来たら再検討する。

## 63. 履歴の書き換え: アプリの名前を仮の名前に、コミットのアドレスを 1 つに (2026-12-07、オーナー指示「消してください」「アプリ名は出したくないです。可能なら消してください」)

- **きっかけ**: オーナーの依頼で、公開している物に個人の情報や社内の情報が入っていないかを調べた。npm の配布物と、ファイル・履歴の中に、PC のパス・PC の名前・IP・トークンは無かった。見つかったのは 2 つ: (1) 公開済みのコミットの作者アドレスに、個人のアドレス (11 コミット) と個人名入りの会社のアドレス (241 コミット、tag 39 個) があった (2) 報告をくれた社内のアプリの名前が、ソースのコメント・文書・テストの題・コミットと tag のメッセージに入っていた (main のいまのファイルだけで 467 か所)
- **オーナーの決定**: アドレスは両方とも GitHub の noreply に置き換える。作者の名前はそのまま。アプリの名前は、過去の履歴も含めて全部、仮の名前にする。npm の `2.0.0-alpha.39` (配布ファイルのコメントに名前が入っている) は、alpha.40 の公開のあとでオーナーが取り下げる。2026-12-05 の指示「過去のコミット履歴は変更しない」は、この決定で上書きされた
- **変えたもの**: コミット 260 個と tag 40 個の全部。アドレスは 543 か所 (作者・コミッター・tag を打った人)。名前は、ファイルの全版 1,270 個のうち 500 個、コミットのメッセージ 75 個 (うち 4 個は番号だけ)、tag のメッセージ 18 個。仮の名前は `App-A`〜`App-O` の 15 個 (アプリ 1 つに 1 つ。書かれ方の違いは同じ名前にまとめた)。手元のプロジェクトを並べた 1 行 (develop の §42 の集計) は、並びごと「名前は省略」にした。文書の中のアドレスは `support@` にした
- **変えていないもの**: 日時、作者の名前、コミットの順番とつながり、ファイルの名前と並び、名前の無い行。変わった 10,108 行は、どれも元の行に名前・アドレス・コミットの番号のどれかがあった行
- **コミットの番号**: 全部変わった。文書・テスト・メッセージの中に書いてあった番号 (11 種類) は、新しい履歴の同じコミットを指すように置き換えた。番号を置き換えると、その先のコミットの番号がまた変わるので、番号が動かなくなるまで繰り返した (11 回)。古い番号を文書に残すと、GitHub に残る古い履歴への手がかりになる、というのが理由
- **方法**: 元のリポジトリには触らず、別の場所の写しで行った。`git fast-export` で全部を書き出す → 置き換える → `git fast-import` で読み込む。先に、何も置き換えずに往復させて、branch と tag 42 個の番号が元と 1 つも違わないことを確かめた (読み書きの部分が中身を壊さないことの証明)。書き換える前の全部は、手元に bundle で残してある (公開しない)
- **検査 (全部通ってから GitHub に反映)**: コミットの数・つながり・日時・名前が同じ / アドレスが全部 noreply / メッセージとファイルの中身が「元に規則を当てたもの」と一致 / 全コミットでファイルの並びとモードが同じ / 変わった行は名前のあった行だけ / 広めの語の一覧 (名前の書かれ方、アプリを言い換えた英語、アドレス) で、ファイルの全版とメッセージを探して残りが 0 / 書き換えた main と develop で、型検査・ビルド・テスト (main 1,039 件、develop 1,035 件)・サンプルの検査・パッケージの検査が通る / alpha.40 のパッケージは、30 ファイルのうち 29 個が byte まで同じ (違うのは `CHANGELOG.md` の名前と番号だけ。動くコードと型定義は変わらない)
- **機械の検査で見つからなかったもの (目で読んで直した)**: 仮の名前が `App A` だと、11 番のサンプルの中の語とぶつかる → `App-A` の形にした / 同じアプリの 2 つの書かれ方が並んだところが「App-F/App-F」になる、冠詞が「a App-B」になる → 規則を足した
- **これからの決まり**: 公開する物 (ソースのコメント、文書、テストの題、CHANGELOG、コミットと tag のメッセージ) に、アプリの名前を書かない。仮の名前で書く。新しいアプリには、次の文字 (`App-P` から) を割り当てる。対応表は公開しない (統括の手元にだけ置く)。アプリを言い当てられる説明 (何を設計する道具か、など) も書かない
- **再発を止める検査**: 名前の一覧そのものが公開できないので、リポジトリの中の検査 (`check:package` など) には入れられない。統括の手元のスクリプトで、公開の前 (push と .tgz を作る前) に、ファイルとメッセージを同じ語の一覧で探す。公開の手順の確認項目に足した
- **残っているもの (オーナーの判断・作業)**: (1) GitHub は、書き換える前のコミットを、番号を直接指定すれば、しばらく見せ続ける。完全に消すには、GitHub のサポートへの依頼か、リポジトリの作り直しが要る (2) npm の `2.0.0-alpha.39` の配布ファイルのコメント。取り下げるまで残る (3) v1 のリポジトリ (`RicDOM-v1`) と `ricdom-lz` は、まだ同じ対応をしていない (4) すでに誰かが取得した写しや、CDN の控えは消せない
- **アプリの側への影響**: npm から入れているアプリには影響が無い。git の tag や番号で取り込んでいた手順は、`git fetch --tags --force` が要る。古い番号での指定は使えない。お知らせに書く

## 62. 閉じている途中の popup と dropdown がキーを拾う、配布物から開発用のコメントを除く (2026-12-07、2.0.0-alpha.40、App-B の報告、オーナー決定「40に入れてください」「他のコードも不要なコメントが無いか確認して削除してください」)

- **きっかけ**: App-B の alpha.39 への切り替えの報告 (切り替えの報告として 10 件目、コピーする形、`--save-dev`、unit 960 / e2e 144、問題なし)。その中の「気づいた点」: 行の「…」メニューで「名前変更」を選び、入力欄にフォーカスが来た直後 (閉じるアニメーションの間、約 0.2 秒) に End を押すと、フォーカスが入力欄から閉じかけのメニューへ移り、入力欄が blur する。alpha.36 でも同じ
- **再現 (修正の前に赤を確認)**: `tests/browser/uiFloatingClosingKeys.test.ts` の 5 件。popup: End・Home・↓↑ は閉じかけの項目へフォーカスが移る / Escape は「…」へフォーカスが移る。dropdown: 外から `close()` したあと別の入力欄で Escape を押すと、トリガーへフォーカスが移る。App-B が書いていない Escape と dropdown も、同じ原因で起きていた
- **原因**: `internal/floatingMenu.ts`。本体は閉じるアニメーションが終わるまで DOM に残り (`isOpen` は true のまま、`isClosing` が true)、document の keydown も付いたまま。外側の pointerdown と scroll は先頭で `isClosing` を見ていたが、keydown だけ見ていなかった。矢印・Home・End は `preventDefault()` もするので、入力欄のカーソルも動かない。Escape は `close()` が何もせずに戻ったあと、「開いた元へフォーカスを戻す」だけが走る
- **修正**: `handleKeydown` の先頭に `if (isClosing) return;` の 1 行。開いている間の動きは変えていない。コアは変えていない (5,049 バイトのまま)。ui は +6 バイト (このあとのコメントの除去で、全体では小さくなる)
- **確認 (修正とコメントの除去を合わせた最終の形で)**: 型検査、ユニット 761、実ブラウザ 278 (新しい 6 件を含む)、サンプルの検査、check:package (8 項目)。作り直した .tgz を空のフォルダに入れて 11 項目、追加で 7 項目 (配布物そのものに開発用のコメントが無い / 型定義の説明は残っている / 報告元の名前が入っていない / node から ESM で読める / CLI が動く / 配布した min 版で、閉じている途中の End と Escape がフォーカスを動かさない = npm の alpha.39 の実物では動く、を並べて確認)。SPEC §10.3 に FACT を 1 つ追加
- **同じ種類の見落としが他に無いか (確認した)**: ①閉じている途中のクリック: 本体は `.ric-popup__body--out { pointer-events: none }` で受けない (項目の onclick が 2 回走ることは無い) ②dialog: Escape は `requestClose` が `isClosing` を見て何もしない。フォーカスを戻すのは閉じ終わったときで、閉じている途中は Tab の閉じ込めを続けるのが仕様 ③トリガーのクリックは `menu.isClosing()` を見ている
- **見つけたが、直していないこと**:
    - **開くアニメーションの終了イベントより前に閉じると、閉じるアニメーションを経ずに消える**。片付けは「閉じている途中に届いたアニメーションの終了」で行い、どのアニメーションの終了かは見ていないため。開いてから約 0.2 秒以内に閉じたときだけ起き、見た目が少し違うだけで害は無い。**再検討の条件**: 害のある報告が来たとき (そのときは `animationName` を見る)
- **配布物から開発用のコメントを除いた** (きっかけ: App-B の「`ricdom-ui.iife.min.js` に `2.0.0-alpha.8` などの別の版の文字列がある」。調べると CSS のコメントだった。オーナーの指示で、配布する全ファイルを調べた)
    - **調べた結果 (配布する .js・.cjs・.css の 16 個すべて)**: ①`src/ui/cssTemplates.ts` のテンプレートの中の CSS コメント 12 個 (うち 1 個は目印の `/*! ricdom-ui */`) が、`ricdom-ui.css` と、CSS を含む .js の全部に入っていた。minify は文字列の中身に触らないので、`.min.js` にも残る ②minify していないファイル (ESM・CJS・開発用の `.iife.js`) には、esbuild がソースのコメントの一部を残す (オブジェクト・配列・引数の中のものだけ。ui で 121 個、md-editor で 14 個)。報告元の名前や経緯を書いた開発用のメモで、利用者には要らない ③minify した 3 本の JS のコメントは、ライセンスの 1 行だけだった
    - **消し方**: ①CSS: コメントをテンプレートの外 (TypeScript のコメント、その定数の直前) へ移した。11 個。目印の `/*! ricdom-ui */` は外した (検知には使っておらず、`ricdom-ui.css` の 1 行目のライセンス表記と、注入した `<style>` の `data-ricdom-role="styles"` が同じ役をする) ②JS: ビルドの後に `scripts/strip-dist-comments.mjs` が除く (`npm run build` = tsup → これ → build-css)。esbuild には「minify せずにコメントだけ消す」設定が無い。コメントの位置は TypeScript の構文解析で求める (正規表現だと、文字列や正規表現の中の `//` を取り違える)
    - **残すもの**: ライセンスの 1 行 / `@__PURE__` の印 (bundler が使わないコードを落とすのに要る) / bundler が付ける元のファイルの印 (`// src/…`。開発用のファイルを読むときの手がかり) / **型定義 (`.d.ts`) のコメント** (エディタに出る利用者向けの説明。App-J は「型定義のコメントが設計の決め手」と報告している)
    - **動くコードを変えていないことの確かめ**: ①JS: 消す前と消した後を、それぞれ esbuild で minify して比べる。違えばビルドが止まる (ビルドのたびに走る) ②CSS: alpha.40 の準備版 (コメントあり) と比べ、コメントと空白を除くと 32,517 文字が 1 文字も違わない、規則の数も同じ 278 ③`tests/cssNoComments.test.ts` (ソースの段階で、CSS にコメントが無い) ④`check:package` の 8 番 (配布する全ファイルに、残してよいもの以外のコメントが無い。直す前の dist で 14 件の指摘が出て止まることを確認)
    - **大きさ (gzip -9、alpha.39 → alpha.40)**: ui の `<script>` 用 28,436 → 26,434 バイト (−2,002。ライセンスの 1 行 +53、修正 +6、コメント −2,061)、`ricdom-ui.css` 7,700 → 5,630 バイト (−2,070)、コア 4,998 → 5,049 バイト、md-editor 4,869 → 4,925 バイト。minify していない `ui.js` は 171 → 151 kB
- **minify について (オーナーの質問「minify は入ってますか？」「npm に公開するのに普通は minify するものなのではないの？」)**: `<script>` で直接読む 3 本 (`*.iife.min.js`) は minify している。`import`・`require` で読むファイル (ESM・CJS) と、開発用の `.iife.js` は minify していない。これは一般的な出し方: `import` で使う人は自分の bundler が最後に minify するので、元は読める形のほうが、エラーの場所を追いやすく、使わない部分も落としやすい。開発用は警告を出すための版で、読めることに意味がある。**CSS は minify していない** (`ricdom-ui.css` と、.js の中の CSS の文字列)。試すと gzip で 5,616 → 5,190 バイト (−430 ほど)。効果が小さく、minify していない CSS は、アプリの担当が規則を読んで上書きを書くときに読みやすい (統括の判断) ので、今回は入れない。**再検討の条件**: 大きさを理由にした要望が来たとき、または v2.0.0 の前の棚卸し
- **App-B の報告で分かった事実 (ricdom の作業ツリーが勝手に detached HEAD になった件)**: App-B は 2026-09〜11 に v2 を 6 回取り込み、6 回とも `RICDOM_V2_DIR` で元の作業ツリー (`2026-09-02--ricdom`) を指して、その場で `git checkout <pin>` とビルドをしていた (checkout は alpha.20・27・28・36 の 4 回、うち 28 と 36 は戻し先が commit の hash)。2026-09-17 の件 (`main` から `248dc87` へ) は、App-B の alpha.20 の取り込みと hash が一致する。npm への切り替えで、App-B のスクリプトから git の操作は無くなった
- **App-B の他の指摘**: ①コピーする形での `--save-dev` の案内が無い → alpha.39 のお知らせと、チュートリアルの「どの読み込み方を選ぶか」に追記済み (§61) ②配布物の改行がそろっていない (`LICENSE` が CRLF) → alpha.40 で LF に固定済み (§61) ③npm が `package.json` を整形する → 既知 (お知らせに記載済み)
- **alpha.38 の確認 (App-B)**: 並べ替えで行が移されても、フォーカスが残る (e2e で固定)。名前変更の入力欄は blur で確定していたため、編集中に行が移されると打ちかけの名前で確定していた (alpha.36 でも同じ)。alpha.38 で blur のあとに同じ入力欄へ focus が戻るので、App-B 側で「blur での確定を 1 tick 遅らせ、フォーカスが戻っていれば無視する」に直せた。「…」のフォーカスが `<body>` に落ちる件は、App-B 側の key の付け忘れ (作り直される要素は対象外、SPEC のとおり) で、App-B が直した

## 61. 配布ファイルにライセンスの 1 行、読み込み方の選び方を文書に (2026-12-07、2.0.0-alpha.40、オーナー指示「他にも修正したい項目があるなら入れちゃいましょう」)

- **きっかけ (alpha.39 への切り替えの報告 8 件、2026-12-05〜07)**: App-G v3・App-H・App-K・App-L・App-J v8・App-C・App-D・App-F。どれも問題なく切り替わった。7 件が「npm から入れて、`<script>` 用のファイルをアプリの中にコピーする」形、1 件 (App-C、bundler のない Electron) が `node_modules/ricdom/dist/` を直接指す形。CDN を選んだアプリは無い。alpha.37 (md-editor の警告) と alpha.38 (並べ替えでフォーカスが外れない) は、App-C と App-D が実アプリで確認した (App-D は alpha.36 と比べて: 上の順位へ移る 4 通りで body に落ちていたのが、6 通りとも残る)
- **ここまでの準備では、ライブラリの動くコードは変えていない** (alpha.39 と同じ)。このあと、公開の前に §62 の修正 1 行 (閉じている途中のメニューがキーを拾わない) と、配布物からのコメントの除去が加わった。変えたのは、配布ファイルの先頭の 1 行・パッケージの改行・文書・公開前の検査
- **決めたこと**:
  - **配布する JS と CSS の先頭に、1 行のライセンス表記を置く**: `/*! ricdom <版> | MIT License | (c) 2026 Miyoshi Seisakusyo */`。コピーする形の 7 件すべてで「`LICENSE` も写してください」と頼むことになった (App-L の担当の指摘: 配布ファイルにライセンスの表記が無い)。写し忘れても、名前・版・ライセンス・著作権者がファイルと一緒に動くようにする。`/*!` は、利用側の bundler や圧縮の道具が残すコメントの形
  - **この 1 行は、ライセンスの全文の代わりではない**。MIT は「著作権の表記と許諾の文」を写しに含めることを求める。全文は `LICENSE` にあるので、文書は引き続き「`LICENSE` も写す」と案内する (jQuery などと同じ、広く行われている形)
  - **書式は 1 か所だけに書く**: `tsup.config.ts` の `licenseBanner`。CSS (`scripts/build-css.mjs`) は、ビルド済みの `dist/ui.js` の 1 行目から読み取る。`check:package` は、`package.json` の版と `LICENSE` の著作権者の行から期待する 1 行を作り、配布する `.js`・`.cjs`・`.css` の全部と比べる (CLI は shebang の次の行)。年や名前を片方だけ直すと、公開の前に止まる
  - **実行時に注入する CSS (`injectStyles()`) には付けない**。表記は「配るファイル」に付けるもの。`<style>` の中身は `buildStylesheet()` のまま (`<link>` で読む CSS と、規則は同じ)
  - **配布ファイルの大きさ**: コア 4,998 → 5,049 B (+51、天井 5,200 B まで 151 B)。ui 28,436 → 28,489 B、md-editor 4,869 → 4,925 B、CSS 7,745 B (gzip -9)。見積もり (90 B ほど) より小さく済んだ。URL は入れなかった (名前で npm と GitHub が引けるので、バイトを使わない)
  - **パッケージに入る文書の改行を LF に固定する** (App-D の指摘、npm の実物で確認): alpha.39 は `LICENSE`・`README.md`・`README.ja.md`・`THIRD_PARTY_NOTICES.md` が CRLF、`dist/` と `package.json` が LF だった。原因は、Windows の作業フォルダ (`core.autocrlf=true`) から作ったこと。害は無いが、作る PC によって中身が変わる。`.gitattributes` でこの 4 つと `package.json` を `eol=lf` にし (`package.json` も作業フォルダの改行のまま入る: alpha.40 の最初の .tgz で CRLF になり、空のフォルダに入れる確認で見つけた)、`check:package` で CRLF が混ざっていないことも確かめる (二重に止める: `.gitattributes` は checkout のとき、検査は公開の前)
  - **「どの読み込み方を選ぶか」を文書に書く (オーナーの指摘「どう使うのがよいのかを書いておくべきではないか」)**: 公開後の文書は読み込み方を並べるだけで、選び方が無かった。TUTORIAL には「ネットワークなしで使うなら、ソースを取得してビルドする」が残っていた (アプリに「やめてください」と頼んだ手順そのもの)。TUTORIAL §1 に節「Which way to load ricdom」を足した: 試す・人に見せる = CDN / 人が頼るアプリ (Electron・展示用の端末・社内ツール・厳しい CSP のサイト) = npm から入れてコピー / bundler のある所 = `import`。README (英・日) からその節を指す
  - **コピーする形の注意は、報告で出たものをそのまま書いた**: スクリプトで写し、npm の物と byte で同じことを確かめるテストを持つ (版だけ上げてコピーを忘れても、アプリは古いファイルで動き続けて気づけない) / `core.autocrlf=true` の PC では、写したファイルを `.gitattributes` で `-text` にする / `LICENSE` も写す / `--save-dev` でよい (Electron の梱包で `node_modules/ricdom` が二重に入らない、App-F の指摘) / 直接指す形は `dependencies` (App-C の指摘)
  - **README に npm のバッジ** (英・日)。npm のページに出る README は公開した版ごとに固定されるので、alpha.39 には入れられなかった
- **`THIRD_PARTY_NOTICES.md` が要るのは `ricdom/icons` を使うアプリだけ** (App-J の質問、npm の実物で確認): 他者由来のアイコン `contrast` の図形のデータは `dist/icons.js` と `dist/icons.cjs` にだけあり、ui の IIFE 2 本と `ui.js` には無い
- **確認した範囲**: `import` と bundler の形は、オーナーのアプリに 1 つも無いので報告は来ない。統括が npm の実物 (alpha.39) を esbuild で 1 本にまとめて (`ricdom`・`ricdom/ui`・`ricdom/icons`・`ricdom/ui.css`)、実ブラウザで動かした (警告 0 件)。**Vite・webpack と、Electron の梱包の道具で作った配布物は、まだ確かめていない** (App-C と App-F に確認を頼んでいる)
- **CHANGELOG.md を npm のパッケージに入れる (いったん見送り → 2 件目の要望で入れた)**:
  - 1 件目 (App-L の担当、2026-12-05) では見送った。理由は大きさ: 191 kB (圧縮して 68 kB) で、パッケージが 278 kB → 約 346 kB と 2 割ほど大きくなる。再検討の条件は「ネットワークの無い場所で変更点を読めずに困った、という報告」とした
  - 2 件目 (App-N、2026-12-07): alpha.15 から 39 へ上げるのに、alpha.16〜39 の変更点を読む必要があった。`node_modules/ricdom/` に無く、GitHub を見に行った。「社内の閉じた環境では取りに行けない場合がある」
  - **入れることにした理由**: 条件そのもの (取りに行けなかった) ではないが、別々の 2 つのアプリが同じ場所 (`node_modules/ricdom/`) で探して、無かった。ricdom を使うのは主に AI の開発担当で、作業している場所にある文書を読む。alpha の間は版ごとに名前が変わりうるので、「何が変わったか」は README と同じく、入れた場所で読める必要がある。大きさの理由は弱かった: 増えるのは 1 回のインストールあたり 68 kB で、アプリが配るファイル (`dist/`) の大きさは変わらない
  - **見送りの理由を「大きさ」だけで決めたのが甘かった**: 誰がどこで読むかを先に考えるべきだった (v1 のメモの原則「AI の利用者には、AI が居る場所に届く形で出す」と同じ)
  - `check:package` に検査を足した: `files` に `CHANGELOG.md` がある / いちばん上の見出しが公開する版と同じ (版を上げて、変更点を書かずに公開することも止まる)
- **入れなかったもの**: 公開口の整理 (内部関数 8 個を外す、`docs/API_AUDIT.ja.md` §14 の A)。名前が変わる修正なので、この版 (配布物と文書だけ) には混ぜない。オーナーの判断を別に取る
- **未確定のまま記録すること**: App-D は npm 11.19 で `npm install` のあと electron の実行ファイルが入っていなかった。統括の PC の npm 11.19.1 では、install スクリプトを持つ試験用のパッケージは「allowScripts に入っていない」という警告つきでスクリプトが走り、同じにはならなかった。原因は分かっていない (ricdom は install スクリプトを持たないので、関係しない)
- **教訓 (オーナーの指摘「公開時になにを確認すべきか、わかって作業しているか」)**: 公開前の検査は、「前に起きた間違い」を 1 つずつ足して作ってきた。そのため「パッケージに入る物を全部調べる」形になっていなかった。改行の検査は名前を並べた 4 つのファイルだけを見ていて、同じ理由で CRLF になる `package.json` を見落とした (.tgz を空のフォルダに入れる確認で見つかった)。**検査は「起きた間違いの一覧」からではなく、「公開する物の一覧」から作る**。`check:package` の 6 番を、`npm pack --dry-run` が返す一覧を 1 つ残らず調べる形に変えた (入ってよい場所と名前だけか / 改行が LF か / `dist/` の数がビルドの結果と同じか)。わざと壊して、止まることを確かめた (`package.json` を CRLF に、`dist/` に余計なファイル)
- **公開のときに確かめること (この版から、この一覧に沿って進める)**:
  1. **中身が意図どおりか (公開の前、機械で)**: 型の検査 / ユニット / 実ブラウザ / サンプルの動作 / `check:package` の 7 項目 (①`package.json` が指すファイルがある ②ソースマップが無い ③焼き込んだ版が同じ ④版と配布タグの組み合わせ ⑤ライセンスの 1 行 ⑥パッケージに入る全ファイルの場所・名前・改行 ⑦CHANGELOG のいちばん上が公開する版)
  2. **利用者の手元で動くか (公開の前、.tgz を空のフォルダに入れて)**: ファイルの数 / `require` した版 / `<script>` で読む形 (本番用と開発用) が実ブラウザで動く / `import` と esbuild でまとめた形が動く / まとめたあともライセンスの表記が残る
  3. **文書が公開する版と合っているか (公開の前、テストで)**: CDN の URL と `npm install` の行の版 / 古い案内が残っていない。README は .tgz に入り、npm のページに出る。公開後は直せないので、ここで読み直す
  4. **公開されたか (公開の後、5 分ほど待ってから 1 回)**: レジストリの版・配布タグ・照合値 (.tgz の値と同じ) / jsDelivr の 5 つの URL / README の最初の例を本物の CDN から読んで実ブラウザで動かす / esm.sh からの `import`
  5. **人が見ること**: npm のページに README が出ているか (自動のアクセスは 403 になるので、オーナーがブラウザで見る) / CHANGELOG の文が、アプリの担当が読んで「何をすればよいか」分かるものか
  6. **そのあとで**: main を push、tag、develop に取り込み、アプリへの告知

## 60. npm への最初の公開の準備 (2026-12-05、2.0.0-alpha.39、オーナー指示「おすすめの内容で、公開の準備を進めてください」)

- **きっかけ**: §59 の指摘 (npm に無いのに CDN を案内していた) の根本は、npm に公開していないこと。名前 `ricdom` は npm で空いている (2026-12-04 に確認)。統括のおすすめ 3 点をオーナーが採用した: ①いまの alpha を公開する ②CDN の URL には版を全部書く ③ソースマップは外す
- **この版でライブラリのコードは変えていない** (alpha.38 と同じ)。変えたのは、配布物の中身・文書・連絡先・公開前の検査
- **決めたこと**:
  - **alpha は `alpha` タグで公開する**。`package.json` に `publishConfig.tag: "alpha"` を書いた。`npm publish` に `--tag alpha` を付け忘れても、alpha が「最新の安定版」(latest) にならない
  - **CDN の URL は版を全部書く** (`ricdom@2.0.0-alpha.39`)。`ricdom@2` のような範囲は pre-release に一致しない。版を上げるたびに文書の URL も変わるので、`tests/docsCdnVersion.test.ts` が「文書の URL の版 = package.json の版」を確かめる (直し忘れるとテストが落ちる)
  - **ソースマップは作らない** (`tsup.config.ts`)。パッケージは 43 ファイル・展開後 4.1MB → 29 ファイル・1.1MB (圧縮後 277kB)。末尾の `sourceMappingURL` の行も消えるので、コア 5,028 → 4,998B、ui 28,470 → 28,436B、md-editor 4,900 → 4,869B (gzip -9)。再検討の条件: 「minify 版のスタックトレースを元のソースに対応づけたい」という要望が来たとき
  - **公開前の検査 `npm run check:package`** (`scripts/checkPackage.mjs`、`prepublishOnly` と CI から): exports などが指すファイルがある / .map が混ざっていない / 焼き込んだ版が package.json と同じ / 版と配布タグの組み合わせ。公開した版は同じ番号で出し直せないので、公開してからでは直せない間違いだけを見る
  - **問い合わせ先は `support@miyoshi-seisakusyo.jp` に揃える** (オーナー指示)。SECURITY.md・CODE_OF_CONDUCT.md・package.json の author・README の「作者と連絡先」(新設、英・日)。作者・運営元は三好製作所 (Miyoshi Seisakusyo)
  - **コミットのアドレスは GitHub の noreply** (オーナー指示、このリポジトリだけの設定。グローバル設定と過去の履歴は変えない)。この版のコミットから
- **README を「公開後の形」で先に書く、という順番の問題**: npm のページに出る README は、公開するパッケージの中身で決まる。だから公開する版の README は、公開後に正しい内容 (CDN が先頭) でなければならない。一方、それを公開の前に GitHub に push すると、公開までの間は §59 と同じ「案内どおりにやると 404」になる。**順番: 手元で alpha.39 を作る → オーナーが npm に公開する → CDN と npm の URL が開けることを確かめる → main を push して tag を打つ**。公開するのは、手元で検査を通した .tgz そのもの (公開するものと検査したものを同じにする)
- **公開の前に手元で確かめたこと**: .tgz を空のフォルダに入れて、ESM の import と CJS の require (4 つの入口)、型、CSS、`ricdom-icon` コマンド。README とチュートリアルの例は、CDN の URL への要求を .tgz の中身に差し替えて、実ブラウザで動かした (公開前は本物の URL が 404 なので)
- **手元のにせレジストリで分かった npm (11.19.1) の挙動 2 件** (`127.0.0.1` で PUT を受けて中身を表示するだけのサーバーに `npm publish --registry` した。本物には何も送っていない):
  - **表示は「with tag latest」でも、実際に送る配布タグは `alpha`**。フォルダから公開しても、.tgz を公開しても、`publishConfig.tag` が効く (送られた `dist-tags` は 3 通りとも `{"alpha": "2.0.0-alpha.39"}`)。表示のほうが古い値を出している。`--tag alpha` を付ければ表示も `alpha` になるので、**公開のコマンドには `--tag alpha` を付ける** (見た目で不安にならないように)
  - **`bin` の指す先に `./` を付けると、「script name … was invalid and removed」と警告が出る**。実際は `./` を外して残すだけで、消されない (npm の `normalize.js` を読んで確認)。警告の文が誤解を招くので、`./` を外した。`check:package` にも足した
- **公開した直後に確かめること** (まだ確かめられない): jsDelivr と esm.sh の URL が 200 を返す / `npm view ricdom dist-tags` / npm のページの README。**`latest` タグがどうなるかは未確認** (最初の公開が `alpha` タグだけのとき、npm が `latest` も同じ版に向けるかどうか。公開後に `dist-tags` を見て、README の `npm install ricdom@alpha` の説明が合っているかを確かめる)
- **develop 側で残っていること** (公開と push の後、main を取り込むときに): GUIDE.md・新しいチュートリアル (英・日)・SPEC の読み込み例を CDN の形に、サンプル一覧の「まだ npm に公開していません」、サイトのフッターに作者と連絡先
- **2.0.0 を出すときにやること (忘れない)**: `publishConfig.tag` を外す (残っていると `check:package` が止める)。文書の URL は `ricdom@2` の形に戻せる (テストの条件も変える)。`npm dist-tag` で `alpha` タグをどうするかを決める
- **教訓**: `package-lock.json` の自分自身の版が `2.0.0-alpha.0` のまま 39 回置き去りだった。`npm ci` は依存だけを見るので、誰も気づかない。版を上げる手順に入れる (README・TUTORIAL・SPEC の URL と同じく、機械で確かめられるものは確かめる)
- **公開した結果 (2026-12-05、オーナーが手元で実行)**: `ricdom@2.0.0-alpha.39` を npm に公開した。公開した .tgz の照合値はレジストリの値と同じ。確認 (`after_publish_check`) は 15 項目すべて通過: レジストリの版・配布タグ・`bin`・作者・ライセンス、jsDelivr の 5 つの URL、README (英・日) の最初の例を本物の CDN から読んで実ブラウザで動かす、esm.sh からの `import`。そのあとで main を push し、tag `v2.0.0-alpha.39` を打った (決めた順番どおり)
  - **未確認だった点の答え: 最初の公開は、`alpha` タグだけを指定しても `latest` が付く** (`dist-tags` は `{"latest": "2.0.0-alpha.39", "alpha": "2.0.0-alpha.39"}`)。以後の alpha を `alpha` タグで出すと、`latest` は alpha.39 に残る。文書は `ricdom@alpha` を案内しているので記述は正しいまま。alpha を出すたびに `latest` も動かすかは、次の alpha のときに決める
  - **npm は、2 段階認証を設定したアカウントからの公開しか受け付けない** (未設定だと E403)。選べる方法は Security key だけだった (Windows Hello を登録できる)。`npm login` が出すリンクは数分で切れる
  - **公開直後の数分は、確認を走らせない。** レジストリは仮の状態 (`dist-tags: {"latest": "0.0.0-stage"}`、版の一覧に新しい版が無い) を返し、jsDelivr も 404 を返した。その間に esm.sh を見に行ったため、esm.sh が「見つからない」を覚えて (`Cache-Control: max-age=600`)、ほかが直ったあとも 10 分以上 404 のままだった。**次回は公開から 5 分ほど待ってから 1 回だけ走らせる**
  - **確認のスクリプトは、公開した版と同じ文書を読む。** 作業ツリーが develop (README が公開前の形) のまま走らせて、「README の例が動かない」という偽の失敗を出した。`git show main:README.md` から読むように直した
  - **develop 側の文書も公開後の形にした** (main を取り込み): README (英・日)・新チュートリアル (英・日)・GUIDE・サンプル一覧。版をそろえるテスト (`docsCdnVersion`) の対象に、新チュートリアル (日) と GUIDE を足した
- **切り替えの報告 8 件から分かったこと (2026-12-05〜07)**: App-G v3・App-H・App-K・App-L・App-J v8・App-C・App-D・App-F。どれも問題なく切り替わった。7 件が「npm から入れて、`<script>` 用のファイルをアプリの中にコピーする」形、1 件 (App-C、bundler のない Electron) が `node_modules/ricdom/dist/` を直接指す形。CDN を選んだアプリは無い。alpha.37 (md-editor の警告) と alpha.38 (並べ替えでフォーカスが外れない) は、App-C と App-D が実アプリで確認した (App-D は alpha.36 と比べて: 上の順位へ移る 4 通りで body に落ちていたのが、6 通りとも残る)
  - **「どの読み込み方を選ぶか」を文書に書いた (2026-12-07、オーナーの指摘「どう使うのがよいのかを書いておくべきではないか」)**: 公開後の文書は読み込み方を並べるだけで、選び方が無かった。GUIDE には「ネットワークなしで使うなら、ソースを取得してビルドする」が残っていた (アプリに「やめてください」と頼んだ手順そのもの)。GUIDE §1 に節「Which way to load ricdom」を足した: 試す・人に見せる = CDN / 人が頼るアプリ (Electron・展示用の端末・社内ツール・厳しい CSP のサイト) = npm から入れてコピー / bundler のある所 = `import`。README (英・日)・チュートリアル (英・日)・サンプル一覧から、その節を指す
  - **コピーする形の注意は、報告で出たものをそのまま書いた**: スクリプトで写し、npm の物と byte で同じことを確かめるテストを持つ (版だけ上げてコピーを忘れても、アプリは古いファイルで動き続けて気づけない) / `core.autocrlf=true` の PC では、写したファイルを `.gitattributes` で `-text` にする / `LICENSE` も写す (**配布ファイルの `.js` と `.css` には、ライセンスの表記が入っていない**) / `--save-dev` でよい (Electron の梱包で `node_modules/ricdom` が二重に入らない) / 直接指す形は `dependencies`
  - **`THIRD_PARTY_NOTICES.md` が要るのは `ricdom/icons` を使うアプリだけ** (npm の実物で確認: 他者由来のアイコン `contrast` の図形のデータは `dist/icons.js` と `dist/icons.cjs` にだけあり、ui の IIFE 2 本と `ui.js` には無い)
  - **確認した範囲**: `import` と bundler の形は、オーナーのアプリに 1 つも無いので報告は来ない。統括が npm の実物を esbuild で 1 本にまとめて (`ricdom`・`ricdom/ui`・`ricdom/icons`・`ricdom/ui.css`)、実ブラウザで動かした (警告 0 件)。**Vite・webpack と、Electron の梱包の道具で作った配布物は、まだ確かめていない**
  - **テスト (`docsCdnVersion`)**: 選び方の節があること、README とチュートリアルがそこを指すこと、古い案内が戻ってこないこと、`npm install` の行の版も `package.json` と同じこと
  - **見送り: CHANGELOG を npm のパッケージに入れる (App-L の担当の指摘、オーナー確認待ち)**: 188 kB (圧縮して 68 kB) で、パッケージが 2 割ほど大きくなる。全部のアプリの `node_modules` に入る物なので入れない。**再検討の条件**: ネットワークの無い場所で版を上げる必要があり、変更点を読めずに困った、という報告
  - **次の alpha の候補 (オーナー判断待ち)**: ①配布ファイルの先頭に 1 行のライセンス表記を入れる (コピーする形の 7 件すべてで「`LICENSE` も写す」対応が要った。コアが 90 B ほど増える見込み、いま 4,998 B、天井 5,200 B) ②パッケージの `LICENSE`・`README`・`THIRD_PARTY_NOTICES.md` の改行が CRLF (Windows の作業ツリーから作ったため。`dist/` と `package.json` は LF、リポジトリの中は LF。App-D の指摘) → LF に固定し、`check:package` で確かめる

## 59. 初めての人が Quick start で止まる: npm 公開前なのに CDN を案内していた (2026-12-04、外部レビューの指摘、main `6f1cc15`)

- **指摘 (ChatGPT による GitHub のレビュー、オーナー経由「確認して、修正してください」)**: ①日英 README とチュートリアルの導入が、npm 未公開なのに jsDelivr / esm.sh の `ricdom@2` を案内している (どちらも 404)。SPEC にも同じ参照。比較表の `npm/jsDelivr` も現状と予定が区別されていない ②チュートリアルの目次に 10 章 (Markdown) が無く、Next steps が 10 章のまま。README の「10 章」も古い ③GitHub 上の `examples/index.html` は実行画面ではなくソース表示。「1 回ビルドすれば、各デモは追加のビルドなしで開ける」が見える位置に無い。Markdown の例文の `ricdom.dev` が開けない
- **確認**: 3 点とも事実。`cdn.jsdelivr.net/npm/ricdom@2/…`・`esm.sh/ricdom@2`・`registry.npmjs.org/ricdom` はどれも 404、`ricdom.dev` は接続できない。目次は 9 章の次が「10. Next steps」で、本文は「10. Markdown-colored textarea」「11. Next steps」。ほかに「Ten short chapters」「six build-free demo pages」(実際は 7 本) も古かった
- **なぜ起きたか**: README と TUTORIAL は「npm 公開後の姿」で書いてあり、「いまは tag を取得してビルドする」は README の下のほうの Status にしか無かった。統括もアプリの AI も、いつも clone → build の手順で使うので、**先頭の Quick start を上から順に実行する読み手の目で見たことが無かった**。テスト (examplesSmoke) はビルド済みの `dist/` を前提にするので、この穴は検査に出ない
- **修正 (main、文書とサンプルだけ。ライブラリは変えていない)**:
  - README (英・日): Quick start の先頭を「取得 → `npm ci` → `npm run build` → `examples/hello.html` を開く → + で 0 が 1 になる」に。CDN と import は「npm 公開後 (まだ使えません)」の節へ移し、「いまは 404」と明記。比較表の導線は「いまは git のタグ。npm/jsDelivr は予定」
  - **取得は既定ブランチ (`git clone --depth 1 …`)、タグの指定は「固定したいとき」の補足に**: タグを先頭に書くと、そのタグより後に直した案内とサンプル (まさに今回の修正) が、初めての人に届かない。main は「最新のリリース + 文書の修正」しか入らない運用なので、既定ブランチで足りる
  - TUTORIAL: 1 章を同じ手順に。`<script>` / `<link>` の例を、取得したフォルダの `dist/` への相対パスに (CDN の URL を読む例は無くした)。目次に 10 章を足し、Next steps を 11 章に。章と本数の数え間違いも直した
  - SPEC: CSS の読み込み例を `dist/` への相対パスにし、CDN は npm 公開後と注記
  - `examples/index.html`: 「ricdom を 1 回ビルドすれば、どのデモも開ける」を枠つきで見える位置に。真っ白なら `dist/` が無い、GitHub でソースとして読んでいる人は取得して開く、も書いた。`examples/hello.html` のコメントにも `dist/` の作り方
  - Markdown の例文の `ricdom.dev` → `example.com` (予約された、必ず開ける見本用のドメイン)
- **develop への取り込み (同じ修正を、公開準備中のサイト側の対応する場所に)**: GUIDE.md (main の TUTORIAL.md の改名先) に同じ修正、新しいチュートリアル (英・日) の「読み込み」を取得 → ビルド → `dist/` の相対パスに、`examples/09-markdown.html` の URL、README の入口は `examples/01-hello.html`。**サンプル一覧は ricdom 自身が描くので、`dist/` が無いと真っ白になる** → `#app` の中に「まだビルドされていません」の文 (英・日) を置いた (`createApp` は最初の描画で中身を置き換えるので、読み込めたときは消える)
- **確認 (修正後)**:
  - main: 手元のコミットを別フォルダに取得 → README のとおり `npm ci` → `npm run build` → 23 項目 (hello のカウンター 0 → 1、TUTORIAL 1 章の try.html、4 章と 10 章の読み込み例、デモ 7 本がエラーなしで開く、一覧の注意書き、README・TUTORIAL・SPEC の相対リンクとページ内リンク、目次 11 項目と章の見出しの一致)。push 後、**GitHub から README のコマンドそのままで取得し直して同じ 23 項目**
  - develop: 22 項目 (01-hello のカウンター、一覧の注意書き (英・日)、`dist/` の読み込みを止めると「未ビルド」の文が見える、文書 6 本のリンク、CDN を読む例が「npm 公開後」の節の外に残っていない)
  - 文書に残る外部 URL のうち 404 は、「npm 公開後」として載せた CDN の 3 つだけ
- **npm に公開するときにやること (忘れない)**: README の Quick start を CDN 先頭に戻す (「npm 公開後」の節を本文に上げる)、TUTORIAL / GUIDE / SPEC の `dist/` の例に CDN の形を併記、比較表の導線、サンプル一覧の「まだ npm に公開していません」。公開の直後に、CDN の URL が 200 になったことを確かめてから直す
- **教訓**: 文書の導入は、「何も持っていない読み手が、上から順にそのまま実行する」形で確かめる。今回の確認スクリプト (別フォルダに取得して README どおりに進める) を、リリース前の確認に入れる

## 58. CSS の読み込み順を 2 件目のアプリが踏んだ → `@layer` の再検討 (2026-11-18、結論は見送り継続、オーナー確認待ち)

- **きっかけ (App-E の alpha.36 取り込み報告)**: App-E は v1 → v2 の移行のとき、`ricdom-ui.css` の `<link>` を既存の並びの末尾に足したので、アプリ → ライブラリの順になっていた。alpha.22 までは衝突が少なく気づかなかったが、alpha.36 で `.ric-textarea--auto` が `min-height` / `max-height` を持ち、`.lcp-textarea` の px 指定が完全に負けた (同じ詳細度は後勝ち)。回避策を外す前に computed style を測って、「上書きの大半が効いていなかった」ことに気づいた。壊れてはいない (見た目が ricdom の既定になっていただけ)。App-E は `<link>` を並べ替えて是正
- **§34 の再検討条件が成立**: §34 (App-C、1 件目) で `@layer ricdom { }` を見送ったときの条件は「CSS の読み込み順の衝突を 2 件目のアプリが踏んだとき、または beta 前の破壊的変更の棚卸し」。App-E が 2 件目
- **再検討 (2026-11-17 の実測 = §54 の App-D の件で測ったもの)**:
  - `@layer ricdom { }` で包むと、**層の外のアプリの規則は、読み込み順にも詳細度にも関係なく、ricdom の普通の規則に勝つ**。読み込み順の問題は消える (App-E も App-C も、順番を気にせずに済んだ)
  - 同じ理由で、**アプリの要素名の規則 (`button { padding: … }` など) が、ricdom の部品が宣言しているプロパティにも勝つ**。実測: `button { background: … }` が `.ric-button` に勝った。これは alpha.32 (§51) と alpha.35 (§54) で止めた「ページの要素名の規則が部品の中に入ってくる」の逆戻りになる。実例: App-C は全体の `button { padding: 6px 12px }` を持ち、alpha.32 でトーストの ✕ への漏れが止まった (長いトーストが 4 行 → 3 行) と今回報告している。包むと、✕ だけでなく全部の `.ric-button`・タブ・メニューの項目にその padding が入る。App-F (`.header button`) と App-D (`[…] button { … !important }`) も要素名の規則を持つ
  - ricdom 側で守るには `!important` を付けるしかなく、層の中の `!important` は層の外のどの規則にも勝つので、今度はアプリから上書きできなくなる
  - `:where()` で ricdom の詳細度を 0 にする案 (alpha.8 で `[data-ricdom-theme]` の既定の塗りに使った) も、要素名の規則に負ける点は同じ
- **結論 (統括のおすすめ): 包まない。見送り継続**。「読み込み順を気にしなくてよい」と「アプリの要素名の規則から部品を守る」は両立しない。後者は 2 回の修正で積み上げた性質で、実際に 3 アプリが要素名の規則を持つ。前者は `<link>` 1 行の順番で解決し、壊れ方も「見た目が ricdom の既定になる」止まり
- **代わりにやったこと (docs)**: App-E の指摘は「罠の一覧 (29 番) にはあるが、**`<link>` を足す場所**に書いていない」。移行プロンプトの `<link>` を案内する 2 か所と、TUTORIAL (英・日) の「CSS は 1 枚」の行、GUIDE の md-editor の読み込み例に「自分の CSS より前」を足した (GUIDE §4、SPEC §10.1、V1_VS_V2 には既にある)。App-E が移行したのは alpha.8 で、罠 29 を足した alpha.15 より前だった = 後から足した罠は、移行済みのアプリには届かない。全アプリ向けの告知 (alpha.37〜38) にも 1 行入れる
- **自動で気づかせる方法は見送り**: 開発用ビルドで「`ricdom-ui.css` より前に別のスタイルシートがある」と警告する案は、リセット CSS やフォントの CSS (前に置くのが正しい) でも鳴る。App-E の上書きは自分のクラス (`.lcp-textarea`) なので、「`.ric-*` を指す規則が前にある」という絞り込みでも拾えない
- **再検討の条件 (次)**: ①読み込み順で「壊れた」(見た目が既定になる以上の実害) という報告 ②アプリの要素名の規則を持たないことを前提にできる配布形態の要望 (別ファイル `ricdom-ui.layered.css` を足す形なら、既存のアプリを変えずに選べる)

## 57. keyed の並べ替えで、フォーカスのある要素がフォーカスを失う (2026-11-17、2.0.0-alpha.38、App-B の alpha.36 取り込み報告から。オーナー決定「おすすめの 1 で直してください」)

- **報告 (App-B、alpha.28 → 36 の取り込み、ほかは問題なし)**: 行の「…」メニュー (`createPopup` の `openAt`) で、その行の中身が変わる項目 (「コピー」「ピン留め」など) を選ぶと、閉じたあとのフォーカスが `<body>` に落ちることがある。App-B は「項目の処理で行が描き直され、『…』のボタン自体が別の要素になるため = App-B の行の VDOM の組み方の問題」と見立てた。テーマメニューと Escape では開いたボタンに戻る
- **統括の実測 (Chromium 140、コアだけのページ、5 行の keyed リストの c のボタンにフォーカス)**:
  - A) フォーカスのある行 c を先頭へ → **`<body>` に落ちる**
  - B) 先頭の行 a を末尾へ (c は論理的には動かない) → **`<body>` に落ちる**
  - C) 行 c の文字だけ変える → フォーカスは残る
  - D) 末尾の行 e を先頭へ → フォーカスは残る
- **原因 (コア、`src/dom.ts` の keyed の子の照合)**: 新しい並びの順に、要素がカーソルの位置に無ければ `insertBefore` で移す。ブラウザは、フォーカスのある要素 (またはその祖先) が `insertBefore` で移されるとフォーカスを外す (移動 = 取り外して入れ直し)。さらにこの方式は、**B のように 1 行が末尾へ移るだけでも、ほかの全行を 1 つずつ移す** (カーソルが末尾へ行く行に止まったまま、後続の行を全部その前へ入れ直す) ので、動いていない行のフォーカスまで外れる。D のように 1 行が先頭へ来る場合はその 1 行だけ移る
- **ポップアップとの関係**: 項目の onclick (状態を変える) → popup が閉じて「…」へフォーカスを戻す (この時点では描き直し前なので、戻す先は生きている) → 次のフレームの描き直しで並べ替え → フォーカスが外れる。だから「…」の要素が作り直されていなくても起きうる。**App-B の行が実際に作り直されているのか、並べ替えで移されているだけなのかは、まだ分からない** (返信で、その項目がどんな状態の変化をするかを尋ねる)
- **直し方の候補 (コアの変更なので、オーナー判断 → 1 に決定)**:
  1. **描き直しの前後でフォーカスを保つ**: 描き直しの前に `document.activeElement` を覚え、後でフォーカスが `<body>` に落ちていて、覚えた要素がまだ文書の中にあれば `focus({ preventScroll: true })` で戻す。A と B の両方が直り、どのブラウザでも効く。小さい。入力欄の中の文字の選択位置は要素が覚えているので、戻せば残る見込み (要確認)
  2. **移す数を最小にする** (並びの中で動かさなくてよい最長の部分を残す、いわゆる LIS): B が直る (A は直らない)。大きな並べ替え (App-D の 800 行の並べ替えなど) で DOM の操作も減る。コードは大きい
  3. **`moveBefore()` を使う** (要素の状態を保ったまま移す新しい DOM の API、Chromium 133 以降。Playwright の Chromium 140 にはあり、移してもフォーカスが残ることを確認): 対応ブラウザでは A と B が直り、フォーカス以外の状態 (iframe、再生中の動画、CSS アニメーション) も保たれる。**Electron 32 (App-B) は Chromium 128 なので無い** → 1 と組み合わせる前提
  - 統括のおすすめ: **1 を入れる** (小さく、全ブラウザで a11y の実害を止める)。3 は 1 に足すかどうかを、要素の状態が移動で失われる別の報告が出たときに検討。2 は性能の報告が出たとき
- **実装 (候補 1、オーナー決定)**: `app.ts` の `doRender` で、patch の前に `document.activeElement` を覚え、target と portal の patch が済んだ後で、次の 3 つがすべて成り立つときだけ `focus({ preventScroll: true })` で戻す
  - いまフォーカスが `<body>` に落ちている (描き直しの中でアプリや部品が意図して別の要素へ移した場合は、そちらを尊重。`createFocusWhen` や dialog の初期フォーカスとぶつからない)
  - 描き直しの前は `<body>` 以外にあった
  - その要素がまだ文書の中にある (`isConnected`。描き直しで消えた要素には戻さない = 従来どおり `<body>`)
- **編集中ガードも合わせた (テストで見つかった穴)**: 行が移った瞬間、中の入力欄は `document.activeElement` ではなくなる。その直後に属性を patch するので、**state が打鍵に追いついていない入力欄では、打ちかけの文字が state の値で上書きされた** (`value: ''` を渡して oninput を持たない入力欄に hello と打ち、行を移すと空になる。並びが変わらない描き直しでは守られていた)。フォーカスだけ戻しても文字が消えては意味が無いので、`dom.ts` に `holdFocus(el)` を足し、`shouldSkipValueReapply` が「描き直しの前にフォーカスがあった要素」も編集中として扱うようにした。`doRender` が patch の前に渡し、後で null に戻す。`holdFocus` は公開口 (`src/index.ts`) には出していない
- **テスト (実ブラウザ、`tests/browser/focusOnReorder.test.ts`、11 件)**: jsdom は「移すとフォーカスが外れる」を再現しないので、ブラウザテストで書いた。直す前に 6 件が失敗することを確認 (フォーカスのある行が先頭へ / 別の行が末尾へ / 逆順 / 入力欄の文字とカーソル位置 / スクロールしない / App-B の経路 = 行の「…」メニューで並びを変える項目)。「戻してはいけない」3 件 (行が消えた / アプリの外にフォーカス / 描き直しの中で意図して別の要素へ) は直す前から通り、直した後も通る。編集中ガードの 2 件は実装の途中で足した
- **届くイベント (Chromium 140 で実測、SPEC に FACT)**: 移された入力欄には `change` (打った文字が未確定のとき) → `blur` → `focusout` が届き (ブラウザが移動で出す。これは従来から)、戻すときに `focus` → `focusin` が届く (これが新しい)。「blur で確定する」処理は、行が並べ替わると走る。フォーカス以外でブラウザが移動のたびに初期化するもの (iframe の再読み込み、CSS アニメーションのやり直し) は、この修正では保たれない
- **入れなかった候補と再検討の条件**: 2 (移す数を最小に) = 大きな並べ替えの性能の報告が出たとき。3 (`moveBefore()`) = 要素の状態 (iframe、アニメーション、再生中の動画) が並べ替えで失われるという報告が出たとき (1 と併用する形。Electron 32 には無いので 1 は外せない)
- **数**: コア gzip 4,958 → 5,028B (+70B、天井 5,200B)。ui IIFE 28,469B・md-editor IIFE 4,900B は不変。unit 747 (不変) / browser 261 → 272

## 56. md-editor の色付けが、highlight.js の知らない言語名でエラーを出す (2026-11-17、2.0.0-alpha.37、App-C の alpha.36 取り込み報告)

- **報告 (App-C、alpha.29 → 36 の取り込み、ほかは問題なし)**: Markdown のコードブロックに highlight.js が知らない言語名 (` ```unknownlang `) があると、alpha.36 でもエラーが 1 件出る (プレビュー側の 4 件は alpha.36 で消えて 5 → 1)。残りは `createMdEditor` の色付け (ミラー) から、`hljs.getLanguage` を確かめずに `hljs.highlight` を呼んでいるようだ、と原因の見当まで正確
- **原因**: alpha.36 (§55) で `uiMdPre` / `uiCodePre` に入れた確認 (`hljsKnows`) を、md-editor のミラーは通っていなかった。ミラーは自分で `hljs.highlight()` を呼び、例外を catch してプレーンに落とすだけ。本物の highlight.js は投げる前に console.error を出すので、出力は止まらない。ミラーは打鍵のたびに作り直すので、**描画で 1 件、打鍵ごとに 1 件**出ていた (App-C の「1 件」は描画の分)
- **なぜ alpha.36 で漏れたか**: §55 の修正は「hljs を呼んでいる部品」を ui の中で探したが、md-editor は別のサブパス (`src/mdEditor/`) で、検索の範囲から外れていた。`hljs.highlight` の呼び出しはリポジトリ全体で 3 か所 (mdPre / codePre / mdEditor) で、これで全部同じ確認を通る
- **修正**: ミラーの条件に `hljsKnows(tok.lang)` を足す (共有のヘルパーをそのまま使う)。テストを先に書き (jsdom、本物と同じく「知らない言語なら console.error を出してから投げる」代役)、直す前に「2 回呼ばれる」で失敗することを確認。知っている言語は従来どおり色が付く、`getLanguage` の無い差し替え実装は従来どおり試す、も固定
- **本物での確認**: highlight.js 11.11.1 (cdnjs、サンプルと同じ) で、` ```unknownlang ` と ` ```js ` のフェンスを持つ本文を描いて 3 文字打つ。直す前 (alpha.36 の dist) = 描画で 1 件、打った後の合計 4 件。直した後 = 0 件。打った文字はミラーに出る、js のフェンスは色付き
- **ついでの FACT (同じ報告の「参考」)**: `<selectedcontent>` に選んだ option の中身が写されるので、`select.textContent` に選んだ文字が 2 回入る (alpha.30 から)。App-C の e2e は見ていないので影響なし。SPEC §10.1 に「選択は `select.value` か `selectedOptions[0]` で読む」と追記 (仕様どおりの動きなので ricdom は変えない)
- **数**: md-editor IIFE 4,858 → 4,900B (+42B)。コア 4,958B・ui IIFE 28,469B は不変。unit 744 → 747

## 55. v2.0.0 準備: 公開 API の点検 (名前を変えない修正) + サンプル作成で見つかった浮遊部品の不具合 (2026-11-14、2.0.0-alpha.36、オーナー指示「おすすめの順番で進めてください」の 1 番)

- **位置づけ**: v2.0.0 までの計画 (API の最終点検 → サンプル → 英語チュートリアル → Pages → 候補版 → リリース) の 1 番。2.0.0 を出すと名前や引数を変えるのに 3.0 が要るので、凍結前に公開 API を横断で見直した。点検は読み取り専用のエージェント (前回の監査 `docs/API_AUDIT.ja.md` は 9 月 2 日 = alpha.0 時点で、その後の追加は未点検だった)。結果の全体は API_AUDIT §14
- **名前を変える修正はこの版に入れていない (オーナー判断待ち)**: 候補は A. コアの内部関数 8 個 (`buildDomNode` / `patchChildren` / `createRenderScheduler` / `createReactiveState` / `normalize*` / `isJsonEqual`) を公開口から外す、B. 開くボタンの渡し方の統一 (dialog `triggerChildren` / popup `trigger` / dropdown `label`・`icon`)、C. tabs と accordion の語彙 (`key`・`id`、`label`・`title`、初期値の置き場)、D. そのほか (`tabs.active()`、tooltip `dir`、collapse box `'v'`・`'h'`、splitter `side`)。**手元の全プロジェクトを検索して使用状況を数えた**: A を使うアプリは 0 (当たったのは vendor した ricdom の写しだけ)、B は 5〜6、C は 9〜10 アプリ。統括のおすすめは「A だけ入れ、B〜D は今の名前で凍結」(B〜D は 2.x の途中でも新しい名前を足して直せる。今やると 5〜10 アプリの書き換えと、リリース直前の不具合の危険がある)。揃えて凍結するなら今がいちばん安い、とも伝えた
- **名前を変えない修正 (この版)**:
  - 型の公開漏れ: `UiButtonSize` / `PopupTriggerObject` (公開 props の型なのに index から export されておらず、利用者が名前で使えなかった)、`CreateMdEditorOptions` (引数の型が無名だった)。前回監査の「export 漏れなし」は `XxxProps` だけを数えた結果だった
  - `"sideEffects": false` → `["**/*.css"]`。`./ui.css` を export しているので、バンドラが `import 'ricdom/ui.css'` を副作用なしとみなして落としうる (本番ビルドだけ無装飾になる型。実バンドラでの再現は未確認、予防)
  - **公開 JSDoc から制作過程の語を除いた**: `.d.ts` に出て利用者のエディタに表示される `/** */` に、アルファ番号・設計書の節番号・アプリ名 (「App-E の指摘、2.0.0-alpha.9」が 10 部品の `style?` に同文) が残っていた。29 ファイル 81 ブロック。経緯は直前の `//` コメントに移した (保守には要る、`.d.ts` には出ない)。エージェントに任せ、統括が「コードは 1 トークンも変わっていない」を構文木の印字の比較で別に確認
  - JSDoc の置き場所の誤り 2 件 (説明が関数ではなく直前の変数・型に付いていて、関数のツールチップに何も出なかった)
- **仕様書の誤り (点検とサンプル作成の両方から)**: 「`'link'` は `size` を無視する (v1 と同じ)」→ 実測では size が効き、v1 の CSS も同じ並び。**SPEC のほうを実際の動きに合わせ、テストで固定** (見た目を変えない側を選んだ。link + size を使っているアプリがあれば、実装を SPEC に合わせると高さが変わる)。「uiCodePre は常にダーク」→ テーマの `--ric-code-bg` に従う (light は `#f6f8fa`)。相互参照 2 件、冒頭と目次に md-editor が無い
- **書かれていなかった動き (FACT として追記、動きは変えていない)**: `bindRadiobutton` / `bindColor`、`uiRange` のホイールと `uiColor` の rgba モードは `oninput` に `{ target: { value } }` だけの物を渡す、`uiRow` は縦中央寄せで折り返さない、`toast()` を render で呼ぶ必要は無い、**`uiTextarea` の `autoResize` は input イベントのときだけ高さを計算する** (長い初期値や、状態から変えた値では伸びない。v1 からの動き)
- **サンプル 13 を書く過程で見つかった不具合 (エージェントの報告を統括が再現、red first)**:
  - **ツールチップがキーボードのフォーカスで出ない**: 包む側の span に `onfocus` / `onblur` を付けていたが、focus / blur はバブリングしない (フォーカスを受けるのは中のボタン)。対になる focusin / focusout には `on*` のプロパティが無いので VDOM には書けない → 登録中は document の focusin / focusout を聞き、マーカー属性 (`data-ricdom-tooltip-id`) で「この tooltip の中か」を判定。**jsdom のテストは span に直接 `new Event('focus')` を dispatch していた = ブラウザでは起きない経路を通して緑だった** (v1 の移植時から)
  - 同じ原因の a11y 2 件: `aria-describedby` が span に付いていた (読み上げはフォーカスのある要素の分しか読まない) → 子の先頭の要素ノードに足す (利用者の値は残して後ろに足す、文字だけの子なら従来どおり span)。Escape が span の keydown だった (ホバーだけで出すと消せない。ポインタを動かさずに消せることは WCAG 1.4.13) → 出ている間だけ document の keydown を聞く。**イベントは止めない** (ダイアログの中のツールチップで Escape を押すと、従来どおりダイアログも閉じる。順に閉じる形にするかは、報告が出たら検討)
  - **メニューの矢印キーが native の `disabled` な項目の手前で止まる**: `focus()` が何も起こさず「いまの位置」が進まない → 巡る対象を `:disabled` でない項目に絞る。`aria-disabled` の項目はフォーカスを受けるので残す
  - **`dd.close()` を本体の中のボタンから呼ぶとフォーカスが `<body>` に落ちる** → 公開メソッドの `close()` は「フォーカスが本体の中にあれば、開いた元へ戻す。外にあれば触らない」(`floatingMenu.closeFromApi`、popup も同じ)
  - **ドロップダウンのラベル形で文字と「⌄」がくっつく**: 幅が中身で決まるとき `space-between` はすき間を作らない → `gap`
- **見つかったが、この版では直していないもの (再検討の条件つき)**:
  - **読み上げ用の名前が英語固定** (ダイアログとトーストの ✕ が `Close`、スプリッターが `Expand` / `Collapse`、変える props が無い)。props の追加は後からでも非破壊。利用アプリがすべて日本語なので実害はあるが、名前の決め方 (部品ごとの props か、まとめて設定するか) を決めてから入れる → **オーナーに相談**
  - `uiTextarea` の `autoResize` が入力時だけ: CSS の `field-sizing: content` (Chromium 123+) で初期値や外からの変更にも追従できる見込み。非破壊で直せるので 2.0.0 の後でもよい。再検討の条件: 「初期値で伸びない」という報告
  - 1 つの `createTooltip()` を複数の場所で呼ぶと、内容は最後に描いたものになる (`contentLast` が 1 つ)。部品の作りがそうなっているだけで SPEC に記載なし。報告なし、今回は触らない
  - ダイアログの `isOpen()` が controlled では常に false、`onToggle` / `onCollapseChange` は controlled でしか呼ばれない (`onChange` は両方) — 名前を変える候補 D と一緒に判断
  - スプリッターの折りたたみボタンはホバーのときだけ見える、ドラッグは mouse イベントだけ (タッチ未確認)
  - 「スクロール + 別の開くボタンのクリック」が同じフレームで起きると、開いた直後のメニューが閉じる (人の操作では起きない、E2E の自動スクロールで踏む)
  - **開発用ビルドの警告と JSDoc が日本語**: 英語圏に出すときの方針はオーナー判断
- **実践のサンプル 2 本 (14 JSON エディタ、15 AI チャット) を書く過程で見つかった 5 件 (同じ alpha.36 に追加、すべて red first)**:
  - **`createScrollPane`: 内容が増え続けている間、ゆっくり上へスクロールすると末尾に引き戻される** (チャットで応答が流れている間、ホイール 1 目盛りでは 0/6、↑キー 3 回でも 0/6 しか離れられなかった。エージェントの実測)。原因は 2 つ: ①render の時点で「端にいるか」を測り、scrollTop を書くのは 1 フレーム後 = その間のスクロールが上書きされる ②1 回の移動が threshold (50px) より小さい操作 (↑キーは 40px) は、何度やっても「まだ端の近く」と測られる。**修正: 自分の scroll イベントで「端から離れる向きに動いた」ことを見て、その時点で追従をやめる** (`userAway`)。端から threshold 以内まで戻ると再開。書き込みの直前にも見る (scroll イベントは rAF のコールバックより先に配られる)。自分の書き込みで起きる scroll は「端へ向かう動き」なので特別扱いは要らない。内容が減って押し戻された場合は行き先が端そのものなので、先に「端にいるか」を見て区別。render の時点の位置の判定は残した (jsdom など scroll イベントの無い環境と、従来のテストはそのまま通る)
  - **`uiTextarea` の `autoResize` が、状態からの値の変化に追従しない** (送信して欄を空にしても 81px のまま、次の 1 文字で 39px)。純粋関数の部品は描画の後に動けないので、JS では直せない → **CSS の `field-sizing: content`** (Chromium 123 以降) でブラウザに決めさせる。`minRows` / `maxRows` は inline の CSS 変数にして `min-height` / `max-height` を `lh` 単位で計算。対応していないブラウザは従来の input イベントでの計算のまま (FACT として明記)。手動リサイズのつまみは外した (高さは中身で決まる)。**テーマを当てていないと余白の変数が無く calc 全体が無効になって上限が効かなくなる** ことを既存のテストが検出 → 余白の変数に 0px の代替値。md-editor (uiTextarea を内蔵) の既存テストもそのまま通過
  - **`uiMdPre` / `uiCodePre` + highlight.js: 知らない言語名で描画のたびに console.error** (highlight.js は投げる前にエラーを出力する。流れてくる途中の ```j でも出る) → 先に `hljs.getLanguage()` で確かめる。`getLanguage` を持たない実装 (window.hljs を自前で差し替えた場合) は従来どおり試す。highlight.js は devDependency に無いので、テストは「知らない言語なら出力してから投げる」代役で書いた
  - **`createCollapseBox` を中身が空のまま開くと、700ms 以内に足した中身が見えない**: 測った大きさが 0 だと `0px → 0px` で transition が起きず transitionend が来ない → 測って 0 なら、その場で「開いている途中」を終える
  - **タブが入りきらないとき親からはみ出す** (ダイアログの中では切れて押せない) → 帯を折り返す (default と pill の両方。入りきるときは変わらない。折り返した見た目は画像で確認)
- **サンプル側の回避を外す (develop に取り込んだ後)**: 15 のデモのコードブロックに言語名を付ける、タブの `flex-wrap` と textarea の `resize: none` の CSS を消す。14 の空フォルダの「(空)」の行は UI として残す
- **数**: コア gzip 4,958B (不変)、ui IIFE 27,749 → 28,469B (+720B: ツールチップの書き直し、スクロールペイン、textarea)、md-editor IIFE 4,729 → 4,858B (uiTextarea を内蔵)。unit 740 → 744 / browser 229 → 261
- **実際のサンプルでの確認 (develop に取り込んで 15 AI チャットを開き、本物のホイール入力と ↑キーで)**: 応答が流れている間に端から離れられた回数は、ホイール 1 目盛り 6/6 (修正前 0/6)、3 目盛り 6/6 (4/6)、↑キー 3 回 6/6 (0/6)。入力欄の高さは 空 39px → 3 行 81px → 送信直後 39px (修正前は 81px のまま)。デモのコードブロックに言語名 `js` を付けて色が付き、console のエラーは 0。サンプル側の回避 (タブの `flex-wrap`、textarea の `resize: none`、言語名なしのフェンス) は外した
- **オーナーの「リリース前にチェックするので、見せて」(作業中の指示) → 承認**: 手元で組み立てたサイトをブラウザのパネルに出し、この版は main にコミットするところまでにとどめて待った。2026-11-14、オーナーが「alpha.36 を push して tag を打ってよいか → はい」と承認 → push と tag
- **App-D が alpha.29 → alpha.36 を確認 (2026-11-17、Electron 42.2.0、DPI 1.5)**: 問題なし。unit 205 / e2e 16 (既存 13 は無変更で通過、3 回連続 + 統括 1 回)。回避策 3 つを撤去: ①浮くメニューの本体の `box-sizing: border-box` (alpha.29 での App-D の報告 = §50 の件。撤去後も高さ 500px のウィンドウで dropdown の bottom 493 / innerHeight 501、高さ = max-height = 447px で回避策ありと同値) ②タブの帯の `flex-wrap` ③チャットでかけらが届くたびの `scrollToBottom()` (告知 6 節の案内どおり送信時の 1 回に。**残すと上流の修正があっても引き戻されることを対照実験で確認** = 告知に「外せる回避策」を書いておく意味の実例)。追加 e2e 3 つ: 受信中に 100px 上へ戻すと 2.5 秒後も同じ位置 / 入力欄 空 39px → 5 行 122.3px → 送信後 39px / 約 250 文字のモデル名が 1 行で「…」(selectedcontent の scrollWidth 1744 / clientWidth 640、高さ 36px。alpha.29 では折り返して枠の上下で切れていた)。見た目の変化は告知 3 節のとおり (ダイアログ `width: 720` の外形 721.33 → 720px、DPI 1.5 なので差は 1.33px)。alpha.34 で書き直した popup / dropdown も既存の e2e (画面内に収める・アイコンの位置・選択で閉じる・スクロールで閉じる・低いウィンドウ) が無変更で通過。`close()` 直後にダイアログを開く経路で、フォーカスはダイアログの中 (後から呼んだほうが勝つ)。**指摘 1 件 = uiSelect の中のボタンの固定が、アプリの `!important` 規則に破られる条件** → §54 に記録、SPEC に FACT、ricdom 側は変えない
- **App-E が alpha.22 → alpha.36 を確認 (2026-11-17、Electron 35.7.5 = Chromium 134。alpha.24〜29 の告知分も同時)**: 問題なし。vendor 3 点を入れ替えただけで unit 69 / e2e 33 が緑、回避策を外して e2e を 2 本足し 35、console の警告・エラー 0。Chromium 134 は `field-sizing: content` に対応・`appearance: base-select` に非対応 (select は OS の見た目のまま、`select.options` を見る e2e は無修正で通過)。見た目の変化: ボタン・タブ・見出しの英数字が Arial → ページの書体 (alpha.24・29。`#app` に等幅を指定しているので全体が等幅に揃い、意図どおり)、接続設定ダイアログの幅 642 → 640px、チャット入力欄 1 行 36 → 31px・5 行で 115px 頭打ち (自前の px 指定をやめて `autoResize: { minRows: 1, maxRows: 5 }` に一本化)。alpha.26 の top layer は portal が `popover="manual"`、alpha.9 で足した「仕切り線がダイアログを貫通しない」ピクセル判定も緑。外した回避策 2 (送信後に入力欄の高さを手で戻す rAF / `.lcp-textarea` の px 指定一式)。追加 e2e: 入力欄 31 → 93 → 115 → 31px、スクロール追従 (20px 上へ戻すと止まり、末尾へ戻すと再開)。**是正 1 件 = CSS の読み込み順** → §58
- **App-F が alpha.29 → alpha.36 を確認 (2026-11-17、Electron 32、dev IIFE)**: 問題なし。unit 305 / Electron e2e 64、console の warn / error 0、外した回避策なし (持っていなかった)。使う部品は uiButton などの純粋部品と createDropdown ×2 / createDialog ×1 / createSplitter ×2 だけで、修正の大半は対象外。alpha.29 と alpha.36 で同じ操作を通して測った差は 1 つ: **テーマ dropdown のトリガー (ラベル形) で、文字と ⌄ の間が 0 → 1px、幅 75 → 76px** (alpha.36 の「文字と ⌄ がくっつく」の修正)。dropdown の本体 2 つと未保存 dialog の外形、Escape 後のフォーカスは同じ。alpha.34 の書き直しも、dropdown の中のチェックとラジオを操作する e2e・dialog の e2e・外側クリックで閉じる、がそのまま通過。**統括の補足: すき間が 1px なのは、App-F の密度が tight (`--ric-gap: 1px`) だからと推測** (App-F の設定は見ていない。1px は tight の値。返信で確かめる。すき間は `gap: var(--ric-gap)` = 密度に従う。comfortable 6px / compact 4px / tight 1px)。tight では見た目はほぼ密着のまま = 「くっつく」の修正が tight では効いていないとも言える。App-F からの不満は無いので変えない。**再検討の条件: tight でラベルと ⌄ が読みにくいという指摘が来たとき (すき間に下限を持たせる)**
- **App-B が alpha.28 → alpha.36 を確認 (2026-11-17、Electron 32.3.3、150% DPI)**: 問題なし。unit 937 / e2e 135 (既存 133 は版上げ直後から全緑 + 追加 2: 無効な項目を ArrowDown が飛ばす / 知らない言語のコードブロックで console error 0。追加分は alpha.28 の vendor に戻すと落ちることを確認)、dev 警告 0、`home.png` 不変 (maxDiffPixels 0)。`.ric-*` と `--ric-*` は削除なし・追加だけ、テーマ名 7 種も同じ。見た目の変化 2 つ: popup の外形が最小幅 160px に (alpha.32 の外形基準)、Markdown のコードブロックの書体 (日本語 Windows で UA 既定の monospace = BIZ UDGothic → Consolas、alpha.32)。後者を機に、App-B は等幅の表示を全部 Consolas 系にそろえた (`uiCodePre` は自前の書体指定を外して ricdom の既定に任せた)。外した回避策 1 (コードの `<code>` に直接当てていた書体指定)。空の折りたたみの件は該当なし、開くときヘッダーは最初の計測フレームから見える。**気づき: 行の「…」メニューの項目選択でフォーカスが `<body>` に落ちることがある** → 統括が実測し、コアの keyed の並べ替えが原因の一つと判明 → §57 (オーナー判断待ち)
- **App-H (kiosk / embed) が alpha.29 → alpha.36 を確認 (2026-11-17)**: 問題なし、アプリのコード変更ゼロ (vendor 3 点の入れ替えだけ)。取り込み前後で同じ probe (書体・太さ・字間・文字サイズ・外形・背景・文字色) の数値がすべて一致 (テーマの select 70.7×40、セグメント 40×40、ボタン 47.3×40、操作パネル 454.7)。select の先頭の子が button になったこと、7 テーマの名前が枠に収まること、開いた一覧が画面下端のパネルから上向きに開いて画面内に収まることを確認。unit 46、実機で embed (2D) / kiosk (3D)。**指摘 (注意喚起) 1 件**: アプリが自前の「パネルの外をタップしたら隠す」処理を持っていて、一覧が OS 描画から DOM 描画に変わったことで誤判定しないかを実クリックで確かめた (選択肢は select の子孫なので `contains` が真 = 誤判定なし)。→ **ricdom 自身の部品でも統括が実クリックで確認**: dropdown と dialog の中の uiSelect で、本体の箱の外に描かれた選択肢を選んでも、値が変わり、本体は開いたまま (dropdown の light dismiss も dialog の幕のクリックも、座標ではなく要素の包含で判定しているため)。SPEC §10.1 に FACT (「一覧のクリックは select の中で起きる。座標で外側を判定する処理は外と見なす」) を追記
- **作業ツリーの取り合い (2026-11-17)**: App-H の取り込みの最中 (16:01) に、別セッションがこの作業ツリーで `v2.0.0-alpha.36` を checkout していた (reflog)。統括の編集が古い版に当たって失敗し、気づいた。何も壊れていない (alpha.36 と develop でライブラリの中身は同じ)。§13 の教訓「他セッションの tag checkout は止められない前提で運用する」の再発。**対策 (オーナー指示「worktree に切り替えてください」、同日)**: 統括の作業は `git worktree` で別の作業ツリー (`../2026-09-02--ricdom-lead`、develop) に移した。元の作業ツリーは HEAD を切り離して (detached) 置き、取り込み側のセッションが tag を checkout しても統括の作業とぶつからない。手元の確認用サイト (preview サーバ) も新しい作業ツリーを配る
- **App-J 設計ツール v8 が alpha.29 → alpha.36 を確認 (2026-11-17、clone で組み立て)**: 問題なし、アプリのコード変更 0 行 (vendor と VERSION.txt だけ)。テーマの select は Chrome 156 で先頭の子が button、`light` 63px / `glass-dark` 93px で省略なし、高さ 36px (入力欄も alpha.29 と同じ)。要素名でボタンを指す CSS も `select.children[0]` を option と見るコードも 0 件。unit 1,718 (通過 1,717・スキップ 1、alpha.29 と同じ)、実機で 7 テーマの一巡と探索 1,060 件、console の warn / error 0。**`uiProgress` を候補として確認**: 自前の進捗表示 (`.v8-progress` 系の CSS 4 規則、経過・残り時間の文、[中止] ボタン) と `{ value, label, children, action }` の形が一致し、置き換えは別作業。経過・残り時間はアプリが数えて `children` に渡す形 (§52 の見送り「部品の中で数える `createProgress`」のとおり)。置き換えたときの不便は §52 の再検討条件の材料になる

## 54. uiSelect の枠の中の文字 2 件: ページの `button` 規則が届く + フォーカス中の追従をコアで直す (2026-11-14、2.0.0-alpha.35、オーナー報告とオーナー決定)

- **報告 (オーナー、サンプルサイト)**: `01-hello.html` だけ、ナビのセレクト (テーマ・言語) の文字が大きい
- **原因**: alpha.30 で入れた中の `<button>` (§49) に、そのページの `button { font-size: 1.2rem; }` が当たっていた。ボタン自体は `display: contents` で箱を持たないが、**継承されるプロパティはボタンを経由して `<selectedcontent>` に届く**。実測: select 12.8px に対し枠の中 19.2px。書体・太さ・色・字間・text-transform・cursor も同じ。開いた一覧 (option) には届かないので、枠の中だけ見た目が変わる
- **なぜ今まで出なかったか**: ブラウザの既定スタイルも同じ `all: unset; display: contents` をこのボタンに当てているが、ページ (author) の規則は既定より強い。要素名で `button` を装飾しているページでだけ起きる。alpha.30 の検証 (§49) と App-K の確認は、そういう規則の無いページだった。**alpha.32 の監査 (§51) は「ブラウザの既定に頼っている箇所」を探したが、これは逆向き = 「ページの規則が部品の中に入ってくる箇所」で、監査の対象外だった**
- **修正**: `.ric-select > button { all: unset !important; display: contents !important; }`。`!important` にした理由: 詳細度だけなら `button { … }` には勝てるが、`.toolbar button { … }` や `#app button { … }` には読み込み順や詳細度で負ける (実測、テストの 2 件目)。このボタンは HTML が要求する入れ物で、装飾する場所ではない (枠の中の文字は `.ric-select` に従い、個別に変えるなら `.ric-select selectedcontent` を指す) ので、競争にせず固定する。ブラウザ既定の `interactivity: inert !important` は UA の !important なので `all: unset !important` より強く、Tab で止まらない性質は変わらない (既存のテストで確認)
- **同じ型がほかに無いか**: 「箱を持たない入れ物」(`display: contents`) は ui の中でここだけ (cssTemplates.ts を検索)。見える部品 (`.ric-button` / `.ric-tabs__tab` など) にページの `button { … }` が当たるのは通常のカスケードで、部品が宣言しているプロパティは部品が勝ち、宣言していないものはページに従う — これは今回変えていない。**再検討の条件: 見える部品で「ページの要素名の規則のせいで崩れた」という報告が出たとき (そのプロパティを部品側で宣言する)**
- **固定が破られる条件 (App-D の alpha.36 取り込み報告で指摘、2026-11-17、統括が実測)**: ページの規則が「自分も `!important`」「詳細度が `.ric-select > button` (0,1,1) 以上」「`ricdom-ui.css` より後に読み込まれる」の 3 つを満たすと、枠の中の文字に届く。App-D のアプリには `[data-ricdom-role="dialog-footer"] button { font-size: 1.05em !important; }` があり (詳細度 0,1,1 で同じ、後から読む)、フッターに uiSelect を置けば負ける。App-D はダイアログの本文にしか置いていないので実害なし。実測: 1.5em の同型の規則で枠の中 24px (select は 16px)。ページの規則を `button:not(.ric-select > button)` で絞れば 16px に戻る → SPEC §10.1 に FACT として追記 (ricdom 側は変えない)
  - **`@layer` との関係 (§34 の見送り案の材料)**: `ricdom-ui.css` を `@layer ricdom { }` で包むと、この件は ricdom 側で防げる (層の中の `!important` は、層の外の `!important` に勝つ。実測で 16px のまま)。ただし普通の規則では逆になり、**層の外のページの `button { background: … }` が `.ric-button` に勝つ** (実測: 包まないと部品の背景、包むとページの緑)。部品が宣言しているプロパティにページの要素名の規則が入ってくるので、全アプリの見た目が変わりうる破壊的変更。**この件だけのために包むのは割に合わない**。§34 の再検討条件 (読み込み順の衝突を 2 件目のアプリが踏んだとき、または beta 前の破壊的変更の棚卸し) は据え置き、棚卸しのときはこの両面を材料にする
- **既知の制限 (§49) をコアで直す (オーナー決定「直してください」)**: フォーカス中のセレクトで、選んでいる option の文字が render で変わっても枠の中が古いまま、という制限。§49 で挙げた懸念への答え:
  - (a) 「コアに機能を足さない」: オーナーの指示。`<selectedcontent>` は ui の都合の名前ではなく HTML 標準の要素で、「select の子を patch したら、選択の表示を合わせる」は既にコアが持っている責務 (`reapplySelectValue`) の続き。ui 側には手段が無い (純粋関数の部品で、patch 後に動けない。key で作り直す案は §49 で失敗)
  - (b) multiple: 除外した (テストあり。selectedIndex の代入回数 0、複数の選択が残る)
  - (c) 一覧を開いて選んでいる最中に引き戻す恐れ: **条件を「写した中身 (`selectedcontent.innerHTML`) が、選ばれている option の中身 (`innerHTML`) と違うときだけ」に絞った**。中身が変わらない render では何も代入しない (代入回数を数えるテストで固定)。`<selectedcontent>` を知らないブラウザ (`HTMLUnknownElement` になる: Chromium 134 以前 = Electron 32 など、Firefox、Safari、jsdom) では一切動かないので、§49 で心配した「base-select 非対応の古い Chromium のネイティブの一覧」には触らない。base-select の一覧をキーボードで選んでいる最中は、フォーカスが option に移るので編集中ガードの対象外で、従来から `value` を入れ直している経路 (今回の変更の外)。その状態で文字を変える render を走らせても、一覧は開いたまま・選んでいる位置も確定済みの選択も動かない (テストあり)
- **実装 (`src/dom.ts` の `reapplySelectValue`)**: `value` を入れ直した場合はそこで終わり (その代入でブラウザが写し直す)。入れ直さなかった場合 (フォーカス中、または `value` キーが無い) に上の比較をして `select.selectedIndex = select.selectedIndex`。`value` の再代入ではなく selectedIndex にしたのは、同じ value の option が複数あっても選択が動かないため (§49 の実測)。**`value` キーの無い素の `<select>` + `<selectedcontent>` は、フォーカスに関係なく追従していなかった** (同じ原因の別の入口、テストで再現) ので、同じ分岐で直る
- **編集中ガードとの関係**: ガードが守るのは「利用者がいま選んだ (state にはまだ入っていない) 選択を render が巻き戻さない」こと。テスト: フォーカス中に利用者が別の option を選び、state が古いまま文字を変える render を走らせる → 選択は利用者のまま、枠の中は「利用者が選んだ option の新しい文字」
- **数**: コア gzip 4,877 → 4,958B (+81B、天井 5,200B まで残り 242B)。ui IIFE 27,737 → 27,749B。browser 220 → 229、unit 740
- **テスト同士の干渉を 1 件見つけて直した**: 全体実行で `uiButtonVariant` の「link ボタンの背景は透明」が 4 回に 1〜2 回落ちた (単独では通る)。落ちたときの値は `rgba(229, 231, 235, 0.576)` = hover の背景色へ変わる途中。前提の assert (`:hover` でない) を足して確かめたところ、**前のテストファイルがクリックしたあとのポインタ位置に、次のファイルのボタンが描かれて `:hover` になっていた** (実ブラウザのポインタ位置はファイルをまたいで残る)。今回テストが増えてファイルの実行順が変わり、表に出た。`tests/_helpers/pointer.ts` の `parkPointer()` (右下の隅へ退避) を描画の前に呼ぶ形にして 6 回連続で全通過。**何も操作していないときの見た目を assert するテストは、先にポインタを退避する**。ほかのテストへの一括適用はしていない (落ちた実績が無い。同じ値で落ちたらこの関数を足す)
- **実ページでの確認 (develop に取り込んで 01-hello を表示)**: テーマ・言語のセレクトとも、select 12.8px = 枠の中 12.8px、外形の高さ 36px。ページ自身のカウンターのボタンは 19.2px のまま (ページの規則は、ページのボタンには効き続ける)。01-hello は develop だけにあるので、main のコミット後に手元で develop へ取り込んで確かめた。develop でも unit 740 / browser 229 / サンプルの smoke が通過

## 53. popup と dropdown の開閉処理を 1 つにまとめる (2026-11-14、2.0.0-alpha.34、ユーザー承認の順番の 3 番目、動作は不変)

- **動機**: 2 つの部品は位置の計算 (`popupPosition.ts`) と排他 (`exclusiveRegistry.ts`) を共有していたが、開閉の状態と後始末を **同じ名前の関数 10 個** (`getBodyEl` / `getTriggerEl` / `handleAnimEnd` / `doClose` / `closeAndRestoreFocus` / `handleKeydown` / `bindKeydownIfNeeded` / `handleOutsidePointerDown` / `handleScroll` / `bindLightDismissIfNeeded`) でそれぞれ持っていた。alpha.12 (外側クリックで閉じる) と alpha.28 (スクロールで閉じる、高さの制限) は同じ変更を 2 か所に入れた。alpha.31 の box-sizing も 2 つの本体にそれぞれ入れている
- **切り出したもの (`src/ui/internal/floatingMenu.ts` の `createFloatingMenu`)**: 状態 (開いている・閉じアニメーション中・実測中・向き・位置・フォーカスの戻し先・基準要素)、閉じ方 (animationend と 700ms のタイマーの早いほう)、Escape、外側の pointerdown と scroll で閉じる処理、document のリスナーの付け外しと dispose、「非表示で仮置き → 次のフレームで実測 → 向きと位置を決め直す」の手順 (要素の矩形基準と点基準の 2 つの入口)
- **部品に残したもの**: 何を描くか (トリガーと本体の VDOM、role、マーカー属性)、popup の矢印・Home・End (`onKey` で渡す)、popup の `openAt` の入口 (要素か点かの振り分け、同じ要素で toggle、引数の検査)、dropdown のラベル形の最小幅 (`minWidthFromElement`)
- **2 つの部品で違っていた点は、オプションで元のまま残した** (動作を変えないため):
  - スクロールで閉じる判定の基準: popup は「本体を置く基準にした要素」(点で開いたら null)、dropdown は「今のトリガー要素を毎回問い合わせる」。既定を前者にし、dropdown は `scrollAnchor: getTriggerEl` を渡す
  - `openAt(element)` の基準要素 (この上の pointerdown では閉じない): popup だけの概念。`openFromElement(el, { asAnchor: true })` で覚え、トリガー経路では null に戻す
- **検証**: テストは 1 本も変えていない。unit 740 / browser 220 がそのまま通る (popup / dropdown を動かす browser テストは 13 ファイル: 位置・反転・外側クリック・スクロール・高さ制限・行メニュー・フォーカス復帰・排他・top layer・z-index)。純粋なリファクタリングなので red first は無い (既存のテストが安全網)
- **数**: popup.ts 513 → 326 行、dropdown.ts 284 → 158 行、共有部 283 行 (大半はコメント)。ui IIFE gzip 27,864 → 27,737B (−127B)。コア不変
- **見送り**: tooltip と dialog は載せていない。tooltip は hover / focus で出て外側クリックや実測の手順を持たず、dialog は幕・フォーカストラップ・背景の inert と性質が違う。共通化すると分岐が増えるだけ。再検討の条件: tooltip に「実測して画面内に収める」が必要になったとき (幅 200px で端に近いと画面外に出うる、未報告)
- **作業メモ**: 長い書き換えスクリプトを Bash の heredoc で渡すとシェルの構文解析で失敗した (`unexpected EOF while looking for matching`)。何も実行されず実害は無かったが、**長いスクリプトは Write でファイルに書いてから node で実行する**

## 52. App-O の依頼: 進捗棒 `uiProgress` を追加、カルーセルは見送り (2026-11-14、2.0.0-alpha.33、オーナー決定)

- **依頼 (App-O v1 = 15 番目の consumer、依頼者はオーナー自身)**: ①`createCarousel` (複数の画面を横一列に並べて 1 枚ずつ見せ、選ぶと横に動く。両どなりをすりガラス越しに少し見せて押せる。アプリ側に 104 行の実装あり) ②`createProgress` (進捗棒 + 経過秒 + 残りのめやす + やめるボタン。アプリ側に 37 行の実装あり) ③createTabs への小さなお願い 2 つ (帯の中の寄せ方、タブ間の「→」)
- **オーナー決定 (統括の検討結果どおり)**: 進捗棒は状態を持たない `uiProgress` として入れる / カルーセルは今は入れない / タブの帯の寄せ方は API を足さず CSS で (alpha.32 の SPEC §10.3.1b とテスト) / 「→」は見送り
- **`uiProgress` の設計**:
  - **状態なしの純粋関数** (`value` 0〜1、省略で不定 / `label` / `children` = 補足の行 / `action` / `showPercent` / `barLabel`)。`app.use()` は要らない
  - **`<progress>` を使わず div + `role="progressbar"`**: `<progress>` の見た目・不定のときの動き・`prefers-reduced-motion` の扱いは UA 任せ。§51 の「見た目をブラウザ既定に預けない」に従い、幅・色・動きを ricdom-ui の CSS で決める。checkbox / select がネイティブ要素なのは操作 (キーボード・フォーム・モバイル) をブラウザに任せる利点があるからで、進捗棒は表示だけなのでその利点が無い
  - **読み上げ**: 値は `aria-valuenow` (不定なら属性なし)。`label` は `role="status"` で、文が変わったときだけ読まれる。**% は status の外で `aria-hidden`** (依頼元の実装は「文 (N%)」を status に入れていて、進むたびに読み上げが割り込む)。補足の行は role なし = 毎秒書き換えても読まれない (依頼の「経過秒は読み上げない」)
  - **色**: 既定は既存トークン (塗り `--ric-color-accent`、地 `--ric-color-border`)。依頼の「テーマ変数に」は `--ric-progress-bar` / `--ric-progress-track` を `var(…, 既定)` の形で受ける。**パレットのキーには足さない** (全パレットが同じキー集合を持つ契約 (alpha.21 でテスト固定) を増やさない) (alpha.55 で `--ric-progress-bar` / `--ric-progress-track` は無くした。§87)
  - **不定**: 塗り (幅 40%) が左から右へ流れる。reduced-motion では止めて、棒全体を半透明で塗る (止まっていても「値が無い」と分かるように)。幅の transition も切る
  - **配置**: 見出しの行 (文 + %)・棒・下の行 (補足 + ボタン) の縦 3 段。文の箱は `flex: 1 1 0; min-width: 0` で折り返し、% とボタンは縮まない。枠や背景は持たない (囲みたければ `uiPanel` に入れる)
- **入れなかったもの (再検討条件つき)**:
  - **経過秒・残り時間を部品の中で数える `createProgress`**: ricdom には部品単位の再描画が無い。部品が毎秒 `notify` してもアプリ全体の再描画になり、アプリが 1 秒ごとに state を書くのと負荷は同じ = 省けるのは `setInterval` の数行だけ。残り時間の見積もり規則 (30% を越えてから、5% 進むごと) はアプリ固有。文はアプリが作って `children` に渡す。**再検討の条件: `uiProgress` を使った上での不便の報告、または 2 件目のアプリの要望**
  - **`createCarousel`**: 利用 1 件。依頼書 5 章の 2 点 (createTabs との関係、見えていない画面の描き方) が依頼側でも未決。すでにアプリ側で部品契約 (`app.use()`、`Component` / `Host` 型は ricdom/ui が export 済み) に沿って動いている = 拡張の仕組みが機能している。**入れるなら別部品ではなく createTabs のパネル表示の選択肢が筋** (同じ items と active を 2 つの部品に渡して連動させる重複が消え、キー操作と aria が最初から揃う)。ただし tabs への大きめの追加で、すりガラスの「のぞき」は App-O の意匠。見えていない画面の「写し」(id の重複や WebGL の同時数への対処) はアプリが children に何を渡すかで決められるので、部品の選択肢にしない。**再検討の条件: 2 件目のアプリが「横に動いて切り替わるパネル」を必要としたとき**
  - **タブ間の区切り記号**: アプリの CSS (`::after`) で足りていて、依頼側も急いでいない
- **タブの帯の寄せ方 (依頼 7 章)**: 依頼側は外側の `nav` に `justify-content: center` を足していたが、`.ric-tabs` が `width: 100%` なので効かない。`.ric-tabs__bar { justify-content: center; }` で中央に寄る (統括が実機で左右の余白 263px ずつを確認)。pill は帯が中身の幅に縮むので `align-self: center`。SPEC に FACT、両 variant をテストで固定 (alpha.32 に同梱)
- **テスト**: unit 8 件 + browser 4 件 (reduced-motion は CDP の `Emulation.setEmulatedMedia` で切り替え)。browser 220 / unit 740
- **数**: コア gzip 4,877B 不変、ui IIFE 27,864B (alpha.32 の 27,307B から +557B)

## 51. UA 既定スタイルへの依存を一括で監査する (2026-11-14、2.0.0-alpha.32、ユーザー承認の順番の 2 番目)

- **動機**: alpha.24 (書体) / 25 (box-sizing) / 29 (書体の取りこぼし) / 30 (select の折り返し) / 31 (max-height) は、どれも「ブラウザ既定 (UA スタイルシート) に見た目を預けていた箇所」が、利用側の報告か偶然で 1 つずつ見つかったもの。報告を待たずに全数を洗う
- **監査の道具 (コミットしない)**: 全部品を 1 画面に描き (状態を持つ部品は開いた状態で)、テーマの根に「ありえない継承値」(Courier New / 19px / 300 / italic / 行間 31px / 字間 1.5px / uppercase …) を立てる。各要素について、同じ親の下に **同じタグの素の要素** と **中立の div** を一時的に挿し、computed style を 3 者で比べる。「部品の値 = 素のタグの値 ≠ 中立の値」なら UA 既定がそのまま出ている。198 要素、候補 46 グループ
- **道具の偽陽性 (覚え書き)**: ①部品が明示した値が UA 既定とたまたま同じ (入力欄の白背景、枠線 1px、見出しの 700) ②子孫セレクタの規則が挿した素の要素にも当たる (`.ric-md-pre__list li`) ③修飾クラス違いを同じ署名にまとめるので、`--link` の padding が `.ric-button` の漏れに見える。候補は人が読んで仕分ける前提で、常設のテストにはしない
- **仕分けの結果と判断**:
  - **フォーム部品の太さ・斜体・字間 (ユーザー決定「ページの指定に従わせる」)**: UA は button / input / textarea に `font-weight: 400` / `font-style: normal` / `letter-spacing: normal` を当てる。base-select の select は字間を継承するので、同じ行の入力欄とセレクトで字間が違っていた。書体 (§43) と同じ理由で inherit に揃える。**揃えないもの**: `line-height` (§48 の判断を維持。継承させるとページの行間でタブや見出しの高さが変わる)、`text-transform` / `text-indent` / `text-align` / `text-shadow` / `word-spacing` (段落向けの指定が入力欄やボタンに及ぶのを UA の既定が防いでいて、そのほうが望ましい。normalize.css や Bootstrap も `text-transform: none` は残す)
  - **共通の規則に一本化 (リファクタリング)**: 11 個のセレクタ (button / input / textarea / select / accordion・tweak の見出し / tab / dropdown トリガー / splitter の折りたたみ / dialog・toast の ✕) を 1 つの規則 `CONTROL_BASE_CSS` にまとめ、`buildStylesheet` の先頭に置く。各規則にあった `font-family: inherit` 11 個と `box-sizing` 6 個は削除。詳細度は従来と同じ (0,1,0) のまま = 部品の規則が後勝ちで自分の太さを保ち、アプリの `button { … }` のような要素セレクタには従来どおり勝つ。**`:where()` で詳細度 0 にする案は採らない** (アプリの要素セレクタに負けるようになり、既存アプリの見た目が変わる)
  - **コードのフォント (実バグ)**: `<pre>` の中の `<code>` が UA の `font-family: monospace` のまま。`.ric-code-pre` に書いたフォントの並びも、アプリの上書きも届いていなかった。Windows の Chromium では既定の monospace が Consolas なので見た目が同じで気づけない
  - **range の margin 2px・固定サイズのボタンの padding**: UA 既定を 0 に
  - **box-sizing の残り**: 静的な走査 (規則の中に「寸法 + padding か枠線」があり box-sizing が無い) で 5 件。dialog / toast / tooltip を border-box に。`uiCodePre` の `maxHeight` はインラインで付くので静的走査には出ないが、同じ型 (100px 指定で 126px) なので `.ric-code-pre` も border-box に。v1 は全称リセットで全部 border-box だった = §44・§50 と同じ v1→v2 の取りこぼし
- **監査の途中で見つかった別件 2 つ (どちらも tooltip)**:
  - 長い文が枠からはみ出す: `white-space: nowrap` + `max-width: 200px` で、200px を超えた文字が暗い枠の外に明るい文字のまま出て読めない (v1 も同じ)。`width: max-content` + `max-width` + `overflow-wrap: anywhere` で、短い文は 1 行・長い文は折り返し
  - ボタンに 2px 重なる: 上の修正のテストで「下端がトリガーの上端より下」と出て発覚。包む側の `<span class="ric-tooltip">` が inline で、矩形が行の箱になっていた。**v1 にあった `.ric-tooltip { display: inline-flex }` が v2 に無い = 移植漏れ**。監査の道具は「span.ric-tooltip の display が inline」を出していたのに、統括は雑音として読み飛ばしていた
- **v1 との突き合わせ (上の移植漏れを受けて)**: v1 の `.ric-*` クラス 127 個のうち v2 の CSS に無いのは 11 個で、すべて意図した廃止・改名 (`.ric-page`、`.ric-inline-menu`、dropdown に移った popup のトリガー系、`.ric-button--md`、`.ric-collapse-box--entering`、包む側の `.ric-popup`)。popup / dropdown は包む要素を持たずトリガー自身を基準にするので、tooltip と同じ問題は無い。§32 のパリティ監査は部品の props と inline style を比べたもので、**クラス単位の CSS の有無は見ていなかった**
- **テスト (常設)**: `tests/ui/cssBoxSizing.test.ts` (unit、スタイルシート全体の静的走査)、`tests/browser/uiBrowserDefaults.test.ts` 5 件、`uiControlFont.test.ts` に字間・斜体・太さの全数走査、`uiTabs.test.ts` に帯の中央寄せ (SPEC に書いた CSS が効くことの固定、App-O の問い合わせ)。すべて red first。browser 216 / unit 732
- **作業中の事故 (2026-11-14)**: PC が落ち、編集中だった `src/ui/cssTemplates.ts` の作業コピーが全バイト NUL になった (git の版は無事、テスト 3 本も無事)。CSS は書き直し、テストを赤から確かめ直した。以後は区切りごとに `git add` する (index に入れておけば、作業コピーが壊れても `git checkout -- <file>` で戻せる)
- **教訓**: ①「同じ宣言を規則ごとに書く」形は、書き忘れが検出されない。共通の規則 + 全数走査のテストにする ②監査の出力を「雑音」と読み飛ばす前に、v1 に同じ指定があったかを確かめる (v1 にあって v2 に無いなら移植漏れ) ③UA 既定と同じ値になる環境 (Windows の Consolas) では、UA 依存のバグは見た目で見つからない

## 50. 「CI の単発失敗」は本物のバグだった = 高さ制限つきメニューが画面をはみ出す + ラベルなし選択肢の undefined (2026-11-14、2.0.0-alpha.31、ユーザー指示「おすすめの順番で」の 1 番目)

- **着手の位置づけ**: 残件整理 (alpha.30 の後) でユーザーが承認した順番 = ①小修正 2 つ ②UA 既定依存の一括監査 ③popup / dropdown の重複解消 ④v2.0.0 準備。本節は ①
- **ラベルなし選択肢**: `uiSelect({ options: [{ value: 'x' }] })` が「undefined」と表示 (`label` は型で省略可なのに `String(undefined)`)。alpha.30 の作業中に統括が発見、ビルド済みファイルで確認。`uiRadiobutton` も同じ (`labelChildren` の `String(l)`)。v1 も同じ実装。→ 両方の `normalizeOption` で `label ?? value` (HTML の `<option value="x">` と同じ見え方)。`0` と空文字は指定どおり
- **「flake」の正体**: 10-16 の develop の CI で 1 回だけ落ちた `uiPopupAlpha28` の 3 番 (`expected 898 to be ≤ 896`) を、統括は残件整理で「遅いランナーでの待ち時間不足」と報告した。**誤り**。条件待ちに書き換える前に時間軸で実測したら、最終状態が 898 だった:
  - 79ms: 実測用の非表示 render (下端 1264) → 95ms: `max-height: 420px` が付いて表示 (下端 764) → `scaleY(0.6→1)` で伸びる → 262ms: **下端 898 で静止** (innerHeight 896)
  - テストは `setTimeout(150)` の後に測っていたので、ローカルでは **アニメーションの途中 (下端 847 前後)** を測って緑。遅い CI だけが静止後を測って赤 = CI のほうが正しかった
  - 原因: `.ric-popup__body` / `.ric-dropdown__body` が content-box。`max-height` に padding と枠線が上乗せされ、残すはずの 8px を食い潰して画面外へ (popup +10px → 2px はみ出し、dropdown +26px → 18px はみ出し)。alpha.28 (§47) で入れた `fitHeight` は外形の高さで計算しているのに、当てる先が内容の高さだった
- **修正**: 2 つの本体に `box-sizing: border-box`。`min-width: 160px` も外形の意味になる (v1 は全称リセットで外形 160px だった = alpha.25 と同じ v1→v2 の取りこぼし。alpha.25 の走査は `width: 100%` を条件にしていたので、`max-height` / `min-width` を持つこの 2 規則は対象外だった)
- **テスト**: 最終状態を待つ `settled(get)` を `tests/_helpers/dom.ts` に新設 (要素がある・非表示の実測 render を抜けた・動いているアニメーションが無い)。3 番を書き換え、上向き (3a) と dropdown (3b) を追加、外形で 8px を assert。red first で 898 / 914 (上限 888.5)。accordion は `handle.nextRender()` で待つ形に (こちらは純粋な待ち不足だった。`flush(0)` にすると同じメッセージで落ちることを確認)
- **他に偽の緑が無いかの確認**: 全 keyframe アニメーションを 1ms に強制するスクラッチの setup を足して browser 全件を実行 → 207 件すべて通過 (= アニメーションの途中を測って通っているテストは他に無い)。transition まで 1ms にすると uiTheme の 3 件が落ちるが、これは診断側の副作用 (全プロパティに transition が付き、同期で読む computed が古い値になる) で実バグではない
- **教訓 (2 つ)**:
  - **固定時間待ちは「遅いと落ちる」だけでなく「速いと偽の緑になる」**。アニメーションする要素の位置・大きさは、必ず最終状態を待ってから測る。条件待ちへの書き換え (残件 C) は flake 対策ではなく検出力の問題
  - **CI の単発失敗を「flake」と呼ぶ前に、失敗時の値を説明できるか確かめる**。898 − 888 = 10 = padding 4×2 + 枠線 1×2 は、値を見た時点で計算できた。「同じコードの main は通った」は時間依存のバグでは反証にならない
- **数**: browser 208 (+2) / unit 730 (+2)。コア gzip 不変
- **追記 (同日、alpha.34 の後): 待ちの共通部品そのものを直した**。遅いランナー (準備に 550 秒以上) の実行で、10-16・alpha.31・alpha.34 と 3 回続けて、毎回別のテストが 1 件ずつ落ちた (popup の高さ = 本物のバグ、ダイアログの初期フォーカス = 300ms 待ち、IIFE の toast = 100ms 待ち)。後ろ 2 つは値から説明がつく純粋な待ち不足: ricdom の再描画は「次のフレーム、遅くとも 200ms 後」、アニメーションの終了イベントもフレームの更新の中で届くのに、テストは固定時間だけ待っていた。1 件ずつ条件待ちに直すのでは追いつかないので、`flush(ms)` を **「ms 待ち、実ブラウザではさらにフレームが実際に 3 回届くまで待つ」** (止まっていれば 2 秒で打ち切り) に変え、browser テストに残っていた生の `setTimeout` 待ち 104 か所 (19 ファイル) を `flush(N)` に置き換えた。時間ではなくフレームの進みを待つので、環境の速さに合わせて伸びる。jsdom の unit テストは従来どおり。**手元では遅いランナーを再現できない** (CDP の CPU スロットリングは CSS アニメーションを遅くしない) ので、効果は次に遅いランナーに当たったときの CI で分かる。それでも落ちるテストが出たら、そのテストを `settled()` / `until()` の条件待ちに直す

## 49. uiSelect の選んだ文字が枠からはみ出す → `<button><selectedcontent>` を先頭に置く (2026-11-13、2.0.0-alpha.30、App-K 報告)

- **報告**: 選んだ選択肢の文字がセレクトの幅より長いと 2〜3 行に折り返し、高さ固定 (`--ric-control-h`) の枠の上下にはみ出して前後の行と重なる。tweak パネルの行 (セレクト幅 100px 前後) では「S45C（炭素鋼）」程度で起きる。再現ページ・実測表・修正案 (先頭に `<button><selectedcontent>`、island) つき。「確かめていないこと」も明記されていた (ricdom に組み込んだ動作、フォーカス中の追従、base-select 非対応ブラウザ)
- **再現 (Playwright の Chromium 140)**: 幅 112px・compact 密度で、枠の内寸 26px に対して中身 42〜45px。報告どおり
- **原因**: `.ric-select` は `appearance: base-select`。この見た目では選んだ文字が普通の文字として流し込まれ、折り返す (OS 描画のセレクトは 1 行で切る)。v1 の `ric_ui/css_templates.js` も同じ構成 (base-select + flex + 高さ固定、nowrap なし) なので同じ問題を持つはず (v1 では未実測、v1 は保守モードで今回は触らない)
- **CSS だけでは直らない (統括も別形で実測)**: 報告の B (flex のまま nowrap + overflow + ellipsis) は「…が出ず矢印が枠外」。統括が試した block 配置 + `::picker-icon` の絶対配置も、文字は切れるが「…」も矢印も出ない。選んだ文字の箱に CSS を当てる手段が、`<selectedcontent>` を置く以外に無い
- **修正 (alpha.30)**: 報告の案を採用。`uiSelect` の子の先頭に `{ tag: 'button', children: [{ tag: 'selectedcontent', island: true }] }`、CSS は `.ric-select > button { display: contents }`・`selectedcontent` に `flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap`・`::picker-icon { flex: none }`。コアは無変更
- **報告が未確認としていた 3 点を統括が確認**:
  - ricdom 上の動作: island で足りる。build は「button → option → value の再適用」の順になり、ブラウザが写す。選択肢の入れ替え・placeholder・選択肢なしでも先頭の子はずれない
  - base-select 非対応: App-B に入っている Electron 32.3.3 (Chromium 128) の実機で、ネイティブ描画・ボタンは 0×0・value / change は従来どおり、を確認 (App-B のファイルには触らず、バイナリだけ借りてスクラッチのページを開いた)
  - a11y: Chromium 自身の AX ツリー (CDP `Accessibility.getFullAXTree`) は修正前後で同一 (combobox 1 つ、ボタンは出ない)。Tab も中のボタンに止まらない。Playwright の `ariaSnapshot` は自前実装でボタンを列挙するので、この確認には使えない
- **既知の制限 (報告の推測が当たっていた)**: フォーカス中のセレクトで、選んでいる選択肢の文字が render で変わると、枠の中は古い文字のまま。ブラウザが写し直す条件を実測した: 選択の変更 ○ / `select.value = 同じ値` ○ (ただし同じ value の option が複数あると先頭に選択が移る = 無害ではない) / `selectedIndex = selectedIndex` ○ (選択は不変) / `<selectedcontent>` の差し替え ○ / `option.selected = true` × / option の文字の変更 ×。フォーカスが無ければコアの `reapplySelectValue` が毎 render で value を入れ直すので追従する。フォーカス中は編集中ガード (§3.2) が入れ直しを止める
- **ui だけで塞ごうとして失敗した案**: `<selectedcontent>` に「選択肢の文字の並び」の key を付けて作り直させる → 先頭の子なので **option の文字が patch される前に** 挿入され、古い文字が写る (red のまま)。ボタンを option の後ろに置けば順序は合うが、HTML の content model (button は先頭) に反する
- **コアで塞ぐ案 (見送り、オーナー判断待ち → 2026-11-14 にオーナー決定、alpha.35 で実装。§54)**: 編集中ガードで value を入れ直さない分岐で `selectedIndex = selectedIndex` を実行すれば写し直される。ただし (a) 「コアに機能を足さない」(§13) に触れる (b) `multiple` では選択が 1 つに潰れるので除外が要る (c) base-select 非対応の古い Chromium で、一覧を開いてキーボードで選んでいる最中に render が走ると、ハイライトが確定済みの選択に引き戻される恐れがある (編集中ガードが守っている状況そのもの、未検証)。条件を「`<selectedcontent>` の文字と選択中の option の文字が違うときだけ」に絞れば安全だが、コアが ui の都合の要素名を知ることになる。**再検討の条件: この制限を踏んだ consumer の報告 (言語を選ぶセレクトが自分の選択肢を翻訳する構成など)、またはオーナーの指示**
- **互換性**: `select.children[0]` / `firstElementChild` が option でなくなる (`select.options` は不変)。ライブラリ内でこれに依存していたのは `tests/ui/select.test.ts` だけ。consumer の e2e が依存していれば直す必要がある → CHANGELOG と SPEC に明記
- **テスト**: `tests/browser/uiSelectOverflow.test.ts` 7 件 (全件 red first)。既知の制限は「フォーカス中は古いまま、外れた後の render で追従」を現状の挙動として固定 (直したら書き換える)。browser 206 (+7) / unit 728 (+1)。コア gzip 4,877B 不変、ui IIFE 27,206B (+49B)
- **作業ツリーの異常 (記録)**: 着手時、main の作業ツリーで CHANGELOG.md と DESIGN.ja.md が「変更あり」になっていた。中身は tag `v2.0.0-alpha.29` の版と完全一致 (= §48 の確認記録より前の内容)。10-18 に別セッションが tag を checkout した後の切り替えで取り残されたもので、新しい作業ではないと確かめてから HEAD に戻した
- **CI (2026-11-14)**: alpha.30 の push で main / tag / develop の CI が 3 本とも失敗。原因は `ubuntu-latest` が 26.04 になり Playwright 1.55.1 が chromium を入れられなかったこと (コードは無関係、型と unit は CI でも通過)。`runs-on: ubuntu-24.04` に固定して main・develop とも成功 (alpha.30 のコードで browser 206 + smoke が CI 上でも通過)。tag の CI は赤のまま (tag 時点の設定が ubuntu-latest)。上げる条件は ci.yml のコメントに記載
- **App-K の alpha.30 確認 (2026-11-14)**: tag を `git archive` で取り出してビルドし、dist 3 点を vendor に。Chrome 157 と Chromium 140 で同じ結果。tweak の行を試験の中だけ 1 行の配置 (セレクト幅 102〜141px) に戻すと、長い選択肢は「…」で省略・はみ出し 0・高さは `--ric-control-h` のまま。今の 2 段の配置 (256〜350px) では省略なし。5 個のセレクトで先頭の子は button・`options[0]` は option、一覧は省略されず、選ぶと value と枠の文字とアプリの値が変わる、コンソールのエラー 0。Node 145 / 設計 e2e 51・52・52 / かんたんモード 43 / 強度解析 71 + 7 すべて通過。先頭の子を option として見る箇所は無かった。既知の制限は踏まない (選択肢の文字が実行中に変わらない)。2 段の配置は続ける → 本件はクローズ
- **再現できるビルド**: 報告にあった dist 3 点の SHA-256 が、統括が main でビルドしたものと 3 つとも一致 (`54721bd5…` / `19193e83…` / `c94f3aef…`)。consumer が tag から自分でビルドしても同じバイト列になる
- **consumer の気づき → SPEC に追記**: 「選択肢が枠に入るか」を `select.scrollHeight > clientHeight` で見る試験は、alpha.30 以降は文字が入りきらなくても通ってしまう (はみ出しが起きないため)。省略は `<selectedcontent>` の `scrollWidth > clientWidth` で見る。同じ試験を持つ他のアプリも黙って緑になるので、SPEC §10.1 の FACT と告知に 1 項目足した

## 48. 部品内部の `<button>` も書体を継承する = alpha.24 の取りこぼし (2026-10-16、2.0.0-alpha.29、App-M 報告)

- **報告**: App-M が alpha.28 を取り込み (npm test 166 / e2e 7 合格)。body に `font-family: "Courier New"` を置くと、uiButton・uiInput・`.ric-tweak-row__label` は Courier New なのに、閉じた tweak フォルダの見出し・ラベル・要約は Arial (Chromium 140 / Chrome 155)。CSS を読んで `.ric-accordion__header`・`.ric-tabs__tab`・`.ric-dropdown__trigger--label` も同じと指摘
- **取りこぼしの理由**: alpha.24 (§43) は「4 部品 (button / input / textarea / select)」を対象にし、テストも 4 部品を名指しで見ていた。部品が自前のクラスで描く `<button>` (見出し・タブ・トリガー・✕) は `.ric-button` を持たないので、4 部品の修正が届かない。§44 の box-sizing は CSS 全体を走査して 7 規則を見つけたのに、§43 は走査しなかった
- **全数の確認**: `src/ui` で `tag: 'button' | 'input' | 'select' | 'textarea'` を描く箇所を全部洗い出し、指摘の 4 つに加えて `.ric-splitter__collapse-btn`・`.ric-dialog__close`・`.ric-toast__close` も UA 既定と判明 (計 7 規則、dropdown はアイコン形・ラベル形の両方が `.ric-dropdown__trigger`)。字形を描かない input (range / checkbox / radio / color) は対象外。popup の trigger と項目は `.ric-button`、md-editor の textarea は `uiTextarea` なので既に継承
- **修正 (alpha.29)**: 7 規則に `font-family: inherit` を 1 行ずつ (font-size は各部品の既存値のまま)。tweak フォルダのラベル・要約は見出しから継承するので指定不要
- **再発防止**: テストを「部品の一覧を手で持つ」形から、**全部品を描いてページ全体のフォーム要素を走査する** 形に変えた (アプリ内と portal 内の、文字を描く button / input / select / textarea すべてが body の書体と一致)。見落としやすい部品が実際に描かれていることも前提として assert する (描かれていなければ走査が空振りして偽の緑になる、§44 の教訓と同型)。red first で 8 要素が Arial と出ることを確認
- **文書の補足 (同じ報告)**: alpha.25 の CHANGELOG は幅の変化しか書いていなかったが、`.ric-input` は `height: var(--ric-control-h)` を持つので border-box 化で外形の高さも 2px 低くなっていた (38 → 36px、`.ric-select` と同じ)。実測で確認するテストを足し、CHANGELOG の alpha.25 と SPEC §10.1 に追記
- **統括の誤り (コミット前に訂正)**: SPEC に「portal は body 直下にあるので書体は body に」と書きかけたが、portal はマウント要素の中に入る (`src/app.ts` の `targetEl.appendChild(portalEl)`)。コードで確かめて削除
- **テスト**: browser 199 (+2) / unit 727。コア gzip 4,877B 不変、ui IIFE 27,157B (+22B)
- **教訓**: 「部品 X に性質 P を付けた」修正は、P が必要な要素を **型 (要素の種類) で全数走査** して確かめる。名前の付いた部品だけを見ると、部品の内部で同じ種類の要素を描いているものが漏れる
- **App-M の alpha.29 確認 (同日)**: 閉じたフォルダの見出し・ラベル・要約がページの書体 (Segoe UI) を継承。画面の差はその見出しだけで、行の高さが 31 → 32px。テスト全件合格、残る要望なし → 本件はクローズ
- **高さが 1px 変わる理由 (FACT として CHANGELOG に追記)**: 7 規則はどれも `line-height` を指定しておらず、UA 既定の `normal` = 書体のメトリクスで決まる。Arial から Segoe UI に変わると行の高さが変わるのは書体継承の帰結で、不具合ではない。行高を固定する案は採らない (固定値は書体ごとに最適が違い、`normal` のままのほうがページの書体に合う)。再検討の条件: 書体の差で見出しの高さが揃わずレイアウトが崩れるという報告が来たとき

## 47. App-B の移行報告 → uiInlineMenu 削除 + popup/dropdown の 5 件 (2026-10-09、2.0.0-alpha.28)

- **報告の要点**: App-B は `ui_inline_menu` 3 箇所 (一覧・ツリーの行、テーマメニュー) をすべて `createPopup` + `openAt` に移し、`_pick_menu_anchor`・`watch_outside_click`・document click リスナー・`.list-row { position: relative }` を削除。unit 902 / e2e 132 pass、dev 警告ゼロ。`uiInlineMenu` を消してよいと明言 → §46 の再検討条件を満たしたので **削除**
- **Electron の実機検証 (alpha.26 の未検証事項)**: SPEC §7 の「portal に no-drag の 1 行」は **効かない**。`-webkit-app-region` は継承されず (popup 本体・項目の computed は none)、alpha.26 から portal は 0×0 の箱なので面積ゼロ。OS の `SendInput` クリックで portal だけ = pointerdown 0 件、`portal *` まで付けると効く。CDP の `Input.dispatchMouseEvent` は OS のヒットテストを通らないので常に効いて見える (検証に使えない)。**SPEC の旧 FACT「inherited independently of the box model」は誤り** (v1 から引き継いだ記述を検証せずに書いていた)。→ 浮遊面はどこでも押せるのがあるべき姿なので、利用側の 1 行ではなく **ricdom-ui.css が portal の子孫すべてに no-drag** (`:where()` で詳細度 0)。Electron 以外では効果なし
- **スクロールで閉じる**: `position: fixed` のまま基準要素だけが動き、別の行に付いて見えるのに中身は元の行 = 「ごみ箱へ」で別のファイルが消えうる (App-B は onscroll で close を自前実装)。→ ページ、または基準要素を含む要素の scroll (document の capture) で閉じる。本体内のスクロールでは閉じない。点で開いた `openAt({x,y})` は基準要素が無いのでページのスクロールだけ (自動追従するログ欄などで閉じないため)。判定は `popupPosition.ts` の `shouldCloseOnScroll` に 1 つ、popup / dropdown で共有。「追従する」案は採らない (開いたまま対象が画面外へ流れる場合の扱いが増える、ネイティブのメニューも閉じる)
- **上下どちらにも入らない**: 高さ 100px のウィンドウで上に反転したテーマメニューが画面外へ。→ `fitHeight` で選んだ側の空き (余白 8px) に `max-height` + `overflow-y: auto`。実測 render は制限なしで測ってから制限する
- **区切り線**: `wrapMenuItem` が全子に popup-item role・tabIndex・`.ric-popup__item` を付けていた → 矢印キーが止まり、項目の枠・ホバー色が乗る。→ `menuitem`/`menuitemcheckbox`/`menuitemradio` 以外の role は素通し (ライブラリの `.ric-popup__sep` がそのまま効く)
- **trigger オブジェクトに title / aria-label**: アイコンだけのトリガーに名前を付けられず、App-B は自前ボタン + openAt にした。→ 予約外キーを素通し (§10.5 と同じく先に展開、契約属性が勝つ)
- **key の注意**: 1 つの popup を全行で使い回すと項目 DOM が位置で再利用され、閉じアニメ中に掴んだ要素への click が別の操作 (launcher 起動) に当たった。ライブラリでは防げない (consumer の children の同一性は consumer しか知らない) ので SPEC §10.3.1f に「行で中身が変わるなら key」を明記、コード例にも key
- **見送り**: 上に反転した popup がタイトルバーの最小化・最大化・閉じるに被さる → top layer の性質で、閉じれば戻る。実害小 (SPEC に事実として記載のみ)。App-B の Temp フォルダで CPU が張り付く件は App-B 側の不具合
- **main の旧サンプル `examples/composite.html`** も `uiInlineMenu` を使っていたので `createPopup` + `openAt` に書き換え (develop では番号付きサンプルに置換済みで、このファイルは削除済み)
- **テスト**: `tests/browser/uiPopupAlpha28.test.ts` 6 件 (全件 red first)。browser 197 / unit 727 (`uiInlineMenu` の 13 件を削除)。コア gzip 4,877B 不変、ui IIFE 27,135B
- **App-B の alpha.28 確認 (同日、App-B 0.1.6)**: 自前実装 3 つ (portal の no-drag 2 行、list / tree の onscroll close、区切り線の打ち消し CSS) を外し、ricdom 側の挙動だけで次を確認。**Electron 32.3.3 / Windows 11 / OS の `SendInput` クリック**で、タイトルバーのドラッグ領域に重なった行メニュー・テーマメニューの項目が押せる (対照: popup を閉じた同じ点は pointerdown 0 件)。CDP で読み込まれた CSS を調べ、portal と app-region を含む規則は ricdom-ui.css の 1 つだけ = **ricdom-ui.css の規則だけで足りる** ことを確認 (alpha.26 から残っていた Electron の未検証事項はこれで解消)。OS のホイールで list / tree をスクロールすると閉じ「…」の aria-expanded も false に戻る、popup の中のホイールは中だけスクロールして閉じない、高さ 240px で `max-height: 167.7px` (中身 247px)・通常サイズでは制限なし、区切り線は `.ric-popup__sep` だけで 1px の線・ArrowDown 11 回で menuitem 10 個を回り区切り線に止まらない。unit 902 / e2e 133 (区切り線の検査 +1) / dev 警告ゼロ。e2e の「list をスクロールすると閉じる」は ricdom の回帰検知として残すとのこと
- **報告のみ (見送り)**: 高さ 100px のウィンドウでは上下の空きがほぼ同じ (28px / 27px) で、テーマメニューが 1 項目ぶんの窓になる。中のスクロールで全項目に届くので実害なし。再検討の条件: 通常のウィンドウサイズで窓が狭すぎるという報告 (そのときは最小の高さを持たせて、空きの広い側にはみ出させるか検討)。開くアニメ (scale) の途中で `boundingBox()` を測ると区切り線が 0.88px になるのは不具合ではない (App-B は computed style で検査)

## 46. 行ごとの「…」メニューの canon を createPopup + openAt(element) に一本化、uiInlineMenu を非推奨 (2026-10-09、2.0.0-alpha.27、ユーザー決定)

- **発端**: docs サイト 06 の行メニュー (`uiInlineMenu`) が最下部の行で下に開いて切れる (オーナー報告)。`uiInlineMenu` は親の中に `position: absolute` で置くだけで、向きは `anchor` 固定 = 画面端を見ない。統括は最初「ライブラリで自動反転 (alpha.27 案)」を提案 → ユーザー「createDropdown は自動で上に出る、使っていないのか」→ 行メニュー用の正規手段 `createPopup().openAt` が既にあることを説明
- **集計の誤り**: 9 月の consumer 集計で「uiInlineMenu 利用 0 件」と報告し、ユーザーが「誰も使っていないなら削除」と指示。削除前の再集計で **App-B が使用中** と判明して中止 (App-B は v1 名 `ui_inline_menu` → v2 関数の橋渡し表を持ち、集計は v2 名の直接呼び出しだけ数えていた)。さらに App-B は `_pick_menu_anchor` で「下端近くは上に開く」を自前実測していた = 本件と同じ問題の回避策。教訓: 「使われていない」は v1 名・CSS クラス・role まで検索してから言う
- **決定 (ユーザー「App-B に openAt を使うよう依頼するのがあるべき姿」)**: 「やり方は 1 つ」に従い、行メニューは `createPopup` に一本化。3 点: ①App-B へ移行依頼 ②`uiInlineMenu` は移行完了まで残し非推奨 (実行時警告は出さない = App-B の e2e「dev 警告ゼロ」を壊さない、削除の再検討条件 = App-B の移行報告) ③06 のサンプルを `openAt` に書き換え
- **ライブラリの不足 2 点を埋めた (alpha.27)**: 正規手段として勧めるには、`openAt` 専用でもダミーのトリガーを描いて捨てる必要があった (`trigger` 必須) のと、点しか受け取れず上に反転するとメニューが「…」に重なった。→ `trigger` 省略可 (null を返す)、`openAt(element)` (トリガーと同じ矩形基準の配置、同じ要素で toggle、別要素なら 1 クリックで移動、閉じたら要素へフォーカス復帰)。light dismiss は基準要素上の pointerdown を外側とみなさない (みなすと「閉じて開き直す」になり閉じられない)。別要素は閉じアニメーション中でも受け付ける (pointerdown の light dismiss の直後に click が来るため)。トリガー経路と共通の `openFromElement` に切り出し (配置コードの重複解消)
- **テスト**: `tests/browser/uiPopupRowMenu.test.ts` 6 件 (red first 5 件)、unit 1 件。既存 popup の browser 20 件も通過

## 45. 浮遊面を top layer へ = アプリ専用 portal を Popover API で昇格 (2026-10-09、2.0.0-alpha.26、オーナー報告 + ユーザー決定)

- **報告**: docs サイトの「ソース」ダイアログの上半分が画面外に切れる。「テストしましたか?」→ smoke はダイアログの中身の文字数しか見ておらず、位置は未検証だった (統括の検証漏れ)
- **原因の層**: ナビバー (`#ricdom-nav`) の `backdrop-filter: blur(8px)` が、その中にマウントしたナビ用アプリの portal (target 末尾の自前 portal) に対して `position: fixed` の containing block になっていた。dialog の `top: 50%` が 52px 高のバー基準で 26px、カードの上端 -265px。幕 (`.ric-dialog__overlay`, `inset: 0`) もバーの中だけ。最初は「サイト側が `portalTo` を使えば直る」と説明したが、**ユーザーの指摘「ナビバーかどうか気にせずダイアログが表示できないのは ui の設計があるべき姿になっていないからでは」が正しい**。浮遊面は置き場所に依存せず画面の最前面に出るのがあるべき姿で、利用側に containing block の知識を要求するのは設計の穴
- **v1 から続く穴 (ユーザーの問い「v1 のころからあったのか」→ あった)**: v1 は portal を `.ric-page` 直下に出して `.ric-panel` の backdrop-filter (cyber/aqua) だけを回避し、popup/tooltip は `_get_portal_cb` で `.ric-page` の外側の祖先を探して座標を補正していた。**dialog はその補正を使っておらず** (`top:50%` + translate のみ) v2 と同じ壊れ方をする構造。v2 は §32 監査 #14 で補正を移植せず「報告があれば再検討」としていた → 今回の報告で再検討条件を満たした
- **リファクタリングの要否 (ユーザー指示「必要なら先に」)**: 浮遊 5 部品 (dialog/popup/dropdown/toast/tooltip) はすべて「アプリ専用 portal 1 つ」に描画し、登録ガード (`createAttachGuard`)・位置計算 (`popupPosition`)・排他 (`exclusiveRegistry`) は既に `internal/` で共有済み。**portal 1 か所を top layer に上げれば 5 部品が同時に直る** ので、事前の大規模リファクタは不要と判断。部品ごとの補正 (v1 の `_get_portal_cb` 方式) を足すより集約される方向の変更
- **方式の比較**: ①ネイティブ `<dialog>.showModal()` = 不採用。モーダル中は dialog の外がすべて inert になり、dialog 内から開いた dropdown/popup (同じ portal = dialog の外に描画) が見えるのに押せない。Chromium の close watcher (ユーザー操作なしの連続 Esc で cancel を飛ばして閉じる) とも状態がずれる ②portal を `document.body` へ = 不採用。DOM 位置が変わり、島ごとの applyTheme の CSS 変数が届かなくなる ③**portal を `popover="manual"` で top layer へ = 採用**。top layer は祖先の containing block / overflow / z-index を無視、DOM 位置は不変 (変数継承・inert 化・フォーカス順そのまま)、manual なので light dismiss も Escape も持たず既存の自前実装と衝突しない
- **実装 (alpha.26)**: `src/ui/internal/topLayer.ts` の `promotePortalToTopLayer()` (Popover API 有無・`data-ricdom-role="portal"` (= 自前 portal のみ、`portalTo` の外部要素は触らない)・isConnected・`:popover-open` を確認して showPopover)。`createAttachGuard(name, { topLayer: true })` で attach 時と毎 render の `ensure()` から呼ぶ (切断→再接続で popover が閉じても次の render で戻る)。5 部品が opt-in。`PORTAL_CSS` に `:where([data-ricdom-role="portal"][popover])` で popover の UA スタイル (inset:0 + fit-content + margin:auto の中央寄せ、枠線、padding、overflow:auto、color:CanvasText、background:Canvas) を打ち消し **0×0 の fixed 箱** に (子はすべて自前の fixed なので箱の大きさに依存しない、クリックを奪わない、pointer-events の細工不要)。**core は無変更** (portal 要素は core が作るが、core の属性 patch は前回 VDOM にあったキーしか消さないので ui が外から付けた `popover` 属性は残る)、コア gzip 不変
- **テスト**: `tests/browser/uiTopLayer.test.ts` 8 件 (red first 6 件: dialog の中心 146px vs 448px × backdrop-filter/transform/filter、popup がトリガーから 304px 下、`z-index: 2147483647` のページ要素に toast が負ける、portal が 0×0 でない)。残り 2 件は修正の見張り (popover の UA `color: CanvasText` に負けず色と変数を継承する、`portalTo` の要素に popover を付けない)。browser 185 / unit 739 pass
- **未検証のリスク**: Electron frameless の `-webkit-app-region: drag` 配下で portal に `no-drag` を当てる SPEC §7 の FACT。app-region は DOM 継承なので効くはずだが Electron 実機は未確認 → CHANGELOG で報告依頼。複数アプリが同時にモーダルを出すと「先に昇格した portal が下」になる (開いた順ではない) → 報告があれば「開くたびに再昇格」を検討 (hide→show で他の表示中の浮遊面のアニメーションが再始動する副作用があるため今は入れない)
- **教訓**: 「テストが緑」は「何を観測したか」次第。smoke はダイアログの存在と中身だけを見て、位置を見ていなかった。浮遊面は必ず「viewport 内に収まる・幕が viewport を覆う」まで assert する (docs サイトの smoke にも追加 = develop 側)

## 44. `width: 100%` の部品が親からはみ出す = box-sizing 未宣言 (2026-10-09、2.0.0-alpha.25、オーナー報告)

- **報告**: 03-forms サンプルで textarea が枠の右端をはみ出している (スクリーンショット)。「ui の問題かどうかの切り分けも」
- **切り分け = ricdom-ui のバグ (サンプル側ではない)**: 03-forms の CSS は見出しの font-size だけ。実測で `.ric-textarea` は `content-box`、親 `.ric-col` の content 幅 720px に対して外形 749.3px (+29.3px = 左右 padding 12px×2 + border 1px×2 + α)。`.ric-input` も `content-box` だが flex 行 (`.ric-row`) の中で縮むので見えていなかった。`.ric-select` / `.ric-button` は UA 既定が `border-box` なので無事。CSS 全体を走査 (`width: 100%` かつ padding/border ありで box-sizing 未宣言) すると 7 規則が該当: input / textarea / select / popup__item / accordion__header / tweak-folder__header (+ 同列に扱う button)
- **根因 = v1→v2 の移植漏れ**: v1 RicUI は `.ric-page { box-sizing: border-box } .ric-page *, *::before, *::after { box-sizing: inherit }` の全称リセットで全部品を border-box にしていた。v2 は `.ric-page` を廃止して「ライブラリが作っていない要素には触らない」方針にしたが、個々の規則に box-sizing を書き足していなかった。§32 のパリティ監査は「部品ごとの規則」を比べたので、**全称セレクタが暗黙に与えていた性質** は表に出なかった (§34 の「コード上に文字として無い暗黙挙動」と同型、§43 の font と同じく UA 既定依存)
- **修正 (alpha.25)**: 7 規則の先頭に `box-sizing: border-box;`。全称リセットは持ち込まない (ホストページの要素に影響するため)。select / button は UA 既定の明示化のみで見た目不変
- **連鎖で見つかった潜在バグ**: `uiTextarea` の `autoResize` が `scrollHeight` (= 中身 + padding) をそのまま `style.height` に書いていた。content-box では上下 padding 分 (light で 16px) 高すぎ、アプリが border-box リセットを持っていると border 分 (2px) 見切れる。computed `box-sizing` を見て換算するよう修正 (border-box: +border、content-box: −padding)。md-editor のミラーは元から box-sizing 非依存 (clientWidth + border を border-box で) なので無修正、コメントの「既定 content-box」だけ更新
- **テスト**: `tests/browser/uiControlBoxSizing.test.ts` 4 件 (red first: alpha.24 では input/textarea が content-box、アプリの `button { box-sizing: content-box }` で `.ric-button` が崩れる、autoResize 3 行が 97px ≠ 81px)。最初の版はテーマ未適用で padding/border が 0 になり autoResize のケースが偽の緑だった → `applyTheme` を当てて「padding > 0, border > 0」を前提アサーションに追加。教訓: **`var(--ric-*)` で書かれた寸法はテーマ無しでは 0 になる。レイアウトの契約テストは必ずテーマを当て、前提が成立していることも assert する**
- SPEC §10.1 に FACT「controls that stretch to width: 100% are border-box」、CHANGELOG に可視変更 (ブロック配置の input/textarea が padding + 2px 細くなる = 収まる、autoResize の下の余白が消える)

## 43. フォームコントロール 4 部品の書体を `font-family: inherit` に揃える (2026-10-08、2.0.0-alpha.24、ユーザー決定)

(§42 のサイト作業中に発見した穴。main で alpha.24 として閉じ、develop に取り込んだ)

- **発見の経緯**: docs サイトの書体を Qiita と同じ OS 標準フォント列に統一する作業 (§42) で、Windows の Chromium が `<button>` / `<input>` を **Arial 13.33px** で描いていることを実測。ricdom-ui の CSS を確認すると、`.ric-textarea` と `.ric-select` は `font-family: inherit`、`.ric-button` と `.ric-input` は **指定なし** (UA 既定のまま)。font-size は 4 部品とも `1em` で周囲に従っていたので、書体だけ 2 部品が漏れていた形。**v1 RicUI も同じ構成** (inherit は 2 箇所のみ) で、§32 のパリティ監査は「v1 と同じ」なので捕捉しない種類の穴
- **実害の大きさ**: 同じフォームの中でボタンと入力欄の **英数字だけ Arial**、隣の select / textarea はページの書体。日本語は Arial に字形が無く OS の日本語フォントに落ちるため日本語版 Windows ではほぼ同じ見た目 (ページが Noto Sans JP 等を明示している場合は日本語も別書体になる。英語版 OS では中国語フォントに落ちて漢字の字形が変わりうる)。リセット CSS (normalize.css / modern-normalize / Tailwind preflight / Bootstrap reboot) を入れているアプリでは差が出ない。14 consumer から報告はなし
- **どちらに揃えるか (ユーザーの問い「あるべき姿がわからない」への回答 → `inherit` を推奨、採用)**: ①UA 既定の Arial は 1990 年代のネイティブ部品の名残で、リセット CSS 各種が一律 `inherit` に潰している = Web 側では答えが出ている ②4 部品中 3 項目 (textarea / select の family、全部品の size) が既に「周囲に従う」 ③テーマは色・角丸・影・サイズのトークンだけで **書体はホストページが決める** のが契約 (applyTheme はフォントに触らない)。逆方向はライブラリがフォント列を選ぶか `--ric-font` を新設することになり、アプリから決定権を奪う ④別書体にしたいアプリは `.ric-button { font-family: ... }` 1 行で上書きできる (同特異度・後勝ち、§8 の base layer FACT)
- **実装 (alpha.24)**: `src/ui/cssTemplates.ts` の BUTTON_CSS / INPUT_CSS に `font-family: inherit;` を 1 行ずつ。コアは不変。契約テスト `tests/browser/uiControlFont.test.ts` (red first: alpha.23 の CSS で button の computed font-family が親の `"Courier New"` ではなく `Arial` = 失敗を確認 → 修正後 3/3 pass)。range / checkbox の `<input>` 自体は字形を描かないので対象外、ラベル側の継承だけ見る。SPEC §10.1 に FACT「every control inherits the page's font」、CHANGELOG に Windows での見た目の変化を明記、TUTORIAL の base layer 説明を更新。browser 173 (+3) / unit 739 pass
- **教訓**: 「v1 と同じ」はパリティ監査 (§32) の合格条件であって正しさの保証ではない。UA スタイルシートに依存している箇所は jsdom では見えない (fontFamily が常に空文字) ので、実ブラウザの computed style でしか検証できない
- **環境メモ**: Vitest browser API のポート除外範囲が移動 (51230–51329 も除外に) → スクラッチ設定を 47123 に変更。`netsh interface ipv4 show excludedportrange protocol=tcp` で空きを確認してから選ぶ

## 42. v2.0.0 リリースに向けたサンプル・チュートリアルの充実 (2026-10-06 開始、ユーザー指示、develop ブランチ)

- **ユーザー指示**: v1 のようにサンプルコードとチュートリアルを充実させる。**develop ブランチで開発し、動作確認できたら main に入れて v2.0.0 としてリリース**。alpha.23 まで来て、10 アプリ + テーマ 7 種で穴が出尽くした (alpha.14 以降コアは 1 バイトも変わっていない) のが背景
- **v1 の基準 (docs/ サイト、GitHub Pages)**: index.html + サンプル 20 本 (00 Hello 〜 19 css_for 埋め込み、共通ナビバー `_nav_bar.js` で設定メニュー + テーマを localStorage に保持) + tutorial.html / spec.html (TUTORIAL.md / SPEC.md を fetch して `ui_md_pre` で描画 = dogfooding) + icon_playground.html + lz_playground.html。v2 の現状は examples/ 8 ページ + docs/*.md のみ、Pages なし
- **設計判断**:
  - **配布物は git に入れない方針を維持** (`dist/` は gitignore のまま)。v1 は docs/ に min.js をコピーしていたが、v2 は **GitHub Actions で build → `_site/` を組み立てて Pages にデプロイ** (`scripts/build-site.mjs` が `site/` + `examples/` + `docs/*.md` + `dist/` を集める)。main への push で公開、develop は手元で `npm run build:site` + smoke で確認
  - **サンプルは番号付き 1 セットに統合** (`examples/NN-slug.html`、既存 8 ページも番号体系に取り込む)。v1 の 20 本を v2 に移植 (lz_playground は ricdom-lz に分離済みなので対象外、代わりに md-editor と glass が既に有る)。共通ナビ `examples/_nav.js` (7 テーマ切替を localStorage に保持 = 依頼文のセレクタと同じ canon、FOUC 対策、前後サンプルへの移動、ソース表示)。**言語は英語** (公開 docs の正は英語、README.ja で補う方針と一致)
  - tutorial.html / spec.html は v1 と同じく **`uiMdPre` で Markdown を描画する dogfooding**。icons.html は `ricdom/icons` の一覧 + descriptor コピー
  - TUTORIAL は 11 章に加えて、サンプルと対応する章 (icons / composite 部品 / controlled / 複数 app / key) を増補。各章末に「対応するサンプル」リンク
  - smoke テスト (`scripts/examplesSmoke.mjs`) は readdir ベースなので番号付きサンプルも自動で対象。site/ のページも対象に加える
  - **リリース手順**: CHANGELOG の alpha.0〜23 の「not yet published」を 2.0.0 の 1 節に集約 (alpha ごとの節は履歴として残す)、version 2.0.0、README の Status を更新、develop → main を `--no-ff` で merge、annotated tag `v2.0.0`、GitHub Release (ビルド済み dist の zip を添付)。**npm publish はアカウント未作成のため別途** (README の jsDelivr URL は npm 公開まで 404 のまま = Status に明記)
- **方針の見直し (2026-10-06、ユーザーの「ちょっと待って」)**: 第 1 波 (基盤 + 既存 8 ページの番号付け) を途中で停止し、作業ツリーを全部戻した (develop = main + この §42 のみ)。ユーザーの判断: ①サンプルは v1 のコードを参考にしてよいが**順番は v1 のままでよいか疑問** → 「一番使われている UI 部品から難易度順に自然に進む」のが理想。まず **サンプル × 使用部品の表** (v1 20 本分を作成済み: 土台 = `create_RicDOM` / `create_ui_page` / `ui_text` / `ui_panel` / `ui_button` / `ui_code_pre` / `ui_icon`、主役は 00 bind_input → 01 forms → 02 popup/select → 03 tooltip・popup → 04 dialog・toast → 05 accordion → 06 splitter・tabs → 07/08 tweak → 09 JSON editor → 10 theme studio → 11 panel 上書き → 12 md_pre → 13 controlled → 14 collapse_box → 15 chat (tabs/dialog/focus_when/scroll_pane) → 16 SVG → 17 複数インスタンス → 18 key → 19 css_for) と、**手元の consumer アプリ全体での部品使用頻度の集計** (実行中) を見てから、持ってくる / 持ってこない / 並び順を判断する ②言語: **テーマと同じようにリアルタイムで切り替えたい** → 統括の提案: UI 文字列と解説文は `lang` state + 辞書で `t('key')`、TUTORIAL は `.md` / `.ja.md` を `lang` で fetch 切替、**コードとコメントは英語 1 系統 + 解説パネルを 2 言語**。③配布: GitHub Actions の説明を求められた (v2 は alpha.0 から CI に使用済み。Pages に使うのは dist を git に入れないため。v1 は docs/ にビルド済みをコミットしていたので不要だった) — ① Actions か ② v1 式かは未決
- **部品使用の集計 (2026-10-06、手元の全プロジェクトを rg で走査、node_modules / vendor / dist / tests を除外、ある 1 つのプロジェクトの派生 20 ディレクトリは 1 プロジェクトに畳む)**: ricdom v2 の UI を使うプロジェクトは **17** (名前は省略)。**プロジェクト数順**: applyTheme 15 / uiButton 13 (253 箇所) / uiText 10 (437) / uiRow 10 / uiInput 10 / uiSelect 10 / createSplitter 9 / uiCol 8 / uiIcon 8 (99) / createDialog 8 / uiRadiobutton 8 / uiPanel 7 / uiCheckbox 7 / uiTextarea 7 / createTheme 6 / uiMdPre 6 / createToast 6 / uiSeparator 5 / createTabs 5 / createAccordion 5 / createScrollPane 5 / createFocusWhen 4 / uiCodePre 3 / uiRange 3 / createTweakPanel 3 / createDropdown 2 / createPopup 2 / uiGrid 1 / createMdEditor 1 / createDensity・createFontSize・createTooltip・bindInput・bindTextarea・injectStyles・uiColor・createCollapseBox 各 1 / **0 件: bindCheckbox・bindColor・bindRadiobutton・bindRange・bindSelect・exportTheme・exportSettings・uiInlineMenu**。読み: ①土台 (applyTheme / uiButton / uiText / uiRow / uiCol / uiPanel) は全員が使う ②フォーム系 (uiInput / uiSelect / uiRadiobutton / uiCheckbox / uiTextarea) が次に広い ③状態部品では dialog > splitter > toast > tabs ≒ accordion ≒ scrollPane > focusWhen > tweak > dropdown ≒ popup > tooltip ≒ collapseBox ④**bind* 系はほぼ使われていない** (consumer は oninput を直接書く — サンプルで bind* を主役にする必要は薄い) ⑤v1 で人気だった popup (03) / tooltip / collapseBox (14) は v2 では少数派 (App-A・App-G 系の限られた用途)
- **サンプルの並び順 (ユーザー確定、2026-10-06)**: 使用頻度 × 難易度で統括が案を出し、ユーザーが 2 点修正 (レイアウト Row/Col/Panel をフォームの後・ダイアログの前に独立、JSON エディタを AI チャットの前に復活)。**01 Hello と createApp (記事の RGB/HSLA の流れ) / 02 ボタン・テキスト・アイコン・applyTheme / 03 フォーム (oninput 直書きが正、bind* は脚注 = 集計で bind* がほぼ未使用) / 04 レイアウト (Row/Col/Panel/Grid/Separator) / 05 ダイアログとトースト (+focusWhen、a11y が見せ場) / 06 スプリッターとスクロールペイン / 07 タブとアコーディオン (controlled/uncontrolled) / 08 テーマ (7 種、glass、Electron 透過) / 09 Markdown ビューアと md-editor / 10 Tweak パネル / 11 複数 app と島 (portalTo、canvas、css_for の後継 = 既存ページへの埋め込み) / 12 key とリスト並べ替え (dev 警告の実演) / 13 実践: JSON エディタ / 14 実践: AI チャット / 15 実践: SVG エディタ / 16 popup・dropdown・tooltip・collapse box (少数派をまとめて)**。持ってこない: v1 19 css_for (概念消滅)、bind* 主役の構成、uiInlineMenu (0 件)。既存 8 ページの吸収先: hello → 01、controls → 02/03/04 に分割、ui → 05、composite → 06/07 に分割、glass → 08、md-editor → 09、tweak → 10
- **言語の仕組み (ユーザー案を採用、gettext 方式)**: `t('Open file')` は **英語の文字列そのものを key** にし、現在の言語の辞書にヒットすれば訳、無ければ key をそのまま返す (英語の辞書は持たない = 未翻訳でも壊れない)。`setLang()` が登録済み app を `renderNow()` → render 内の `t()` が描き直す (テーマと同じ作法、localStorage `ricdom-site.lang`、`<html lang>` 更新、既定は `navigator.language`)。統括の追加: タグ付きテンプレートで `{0}` プレースホルダ / **未翻訳チェック** (ソースの `t('...')` を全部拾い ja 辞書に無い key を smoke で落とす = 「英語の key を 1 文字直すと日本語が黙って外れる」対策) / 段落単位の解説は `t()` ではなく **サンプル内に `DOC = { en, ja }` の Markdown を置いて `uiMdPre` で描画** (ソース表示で両言語が並ぶ) / TUTORIAL・SPEC はファイル切替 (`.md` / `.ja.md`)。本格 i18n ライブラリは不採用 (依存ゼロ・ビルド不要の方針、複数形・性は対象外)。**TUTORIAL.ja.md 初稿はユーザー承認済み**
  - **その場の訳 (2026-10-09、ユーザー要望「addDict しなくても、何度も使い回さないなら t('…', { ja: '…' }) と書けるように」)**: `t(key, inline)` の 2 番目の引数に言語ごとの訳を渡せる。1 回しか使わない文字列は呼び出し箇所に訳を書き、何度も使う文字列は従来どおり `addDict`。両方あれば **その場の訳が優先** (コードの隣にある方が正)。タグ付きテンプレート (`t\`${n} …\``) は従来どおり辞書のみ。`check:i18n` は 2 番目の引数がオブジェクトリテラルで `ja` (引用符あり・なし) を文字列かテンプレートで持てば訳ありとみなし、`ja` が無い・変数渡しは未翻訳として落とす (一時ファイルで確認)。01-hello を新しい書き方に変更 (唯一の文字列が 1 回きり)。**同日、ユーザー指示「他のサンプルも 1 回きりの文字列はその場の訳に」で 03/05/06/08/09/10 も変換**: サンプル内の文字列はすべて 1 回きりだったので 82 件をその場の訳へ。辞書に残るのは、その場に書けないもの = 値を差し込む `t\`${n} clicks\`` (05) と実行時に決まる `t(row)` / `t(m)` (06 の行名・チャットの初期文) だけ。変換はスクリプトで行い「英語 → 日本語」の対応が前後で不変なことを検証、160 文字を超える行は英語と日本語を別の行に折り返した
- **チュートリアルの方針 (ユーザー指示)**: JAVIS.js (ricdom の前身、2020) の紹介記事を **ricdom に置き換えて作り直す**。流れは記事どおり: 背景 → 特徴 (API 1 つ、plain object = JSAN の後継) → Hello → 属性 → データバインディング → 標準的な書き方 → 複数タグ → RGB → HSLA → API → 振り返り (JAVIS のデメリット表が ricdom でどうなったか)。`docs/TUTORIAL.ja.md` として執筆 (日本語正、一人称の語り口を踏襲)。**記事中のコードは `html live` フェンス**で書き、tutorial.html がそのフェンスを「コード + その場で動く実行例」として描画する (JAVIS 記事の CodePen 埋め込みの代わり、dist を同じページで読むので外部サービス不要)。英語版 TUTORIAL.md は章立て形式のまま残し、記事の英訳は後続。差分で面白い点: `render()`+`bind()` → `createApp()` 1 つ / 「数字が動かない」例が不要 (最初からバインド済み) / style はオブジェクトのみ (差分更新のため) / ポーリング `_Hz` → Proxy + rAF / `bind()` が外せない → `unmount()`
- **JAVIS 記事「その 2」(書きかけ、2020) の取り込み (2026-10-08、ユーザー提供)**: 採用 = CSS transition のアコーディオン (9 章: state → style の高さ計算、`push` ではなく差し替え) / SVG アニメーション (10 章: 200 circle を 20fps、`app.points = [...app.points]` の作法 = 浅い監視の実例、rAF でフレームごとに 1 描画) / canvas (11 章: JAVIS は「相性よくない」と謝っていたが ricdom は `island: true` + `ref` + `nextRender()` で境界線を引ける) / Vue 比較 (12 章: ToDo 1 本だけ、標準属性のみで書けることを示す) / 「UI 部品はこうして生まれた」(13 章: `ui_range` / `ui_hover` / `create_ui(_d)` の「ライブラリ化テスト中」が RicUI → ricdom/ui と createTweakPanel の起源、バリデーションは render 内の式で足りる)。不採用 = React 比較 (class コンポーネント時代の比較で現状と合わない)、Remarkable / MathJax / Bootstrap 連携 (外部 CDN 依存を live に持ち込まない。島の章で概念は吸収)、SimpleValidator (別ライブラリは作らない方針)。API を 14 章、触れなかったことを 15 章に繰り下げ。**CodePen は WebFetch では 403 だが、Browser pane (実ブラウザ) なら公開 pen のコードが読める** (その 2 の splitter / hover / create_ui の実コードは必要なら参照可)
- 進行: 第 1 波 = サイト基盤 (Pages workflow / build-site / `_nav.js` / tutorial・spec・icons ページ / 番号体系への統合) → 第 2 波 = サンプル 20 本を 2 エージェント並列 (ファイル分割、index は第 3 波) → 第 3 波 = TUTORIAL 増補 + index + smoke 拡張 → 統括の実ブラウザ検証 → リリース
- **フォント (2026-10-08、ユーザー指示)**: サイト全ページ・サンプル・tutorial の live iframe の書体を **Qiita と同じ OS 標準フォント列** に統一 (`examples/_fonts.css` 1 枚、web フォントなし)。本文 `-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Noto Sans JP", "BIZ UDPGothic", Meiryo, sans-serif`、コード `Consolas, "Liberation Mono", Menlo, Courier` + 同じ和文フォールバック (Qiita の computed style から採取。先頭の YakuHanJPs は Qiita の CSS に @font-face が無く無効なので採らない)。旧 `system-ui` は Windows で Yu Gothic UI に落ちて和文が詰まっていた。button/input/select/textarea は `font-family: inherit` (Windows Chromium は `<button>` を Arial で描く)。**ricdom-ui 本体は不変** (コントロールは inherit でページに従う設計、consumer の見た目を変えない)。「どの OS でも同じ字形」が要るなら Noto Sans JP の web フォント配信を検討するが、数百 KB 増えるので現状は見送り
- **シンタックスハイライト (2026-10-08、ユーザー指示)**: tutorial / spec / 入口の 3 ページが highlight.js 11.11.1 を cdnjs から読む (v1 docs と同じ配信元・同じ版)。ライブラリ側は alpha.14 以来 `window.hljs` があれば uiMdPre / uiCodePre が自動で使う契約なので、**ページに `<script>` を 1 本足すだけ**。色シートは `_nav.js` がテーマの明暗 (`FOUC[theme].scheme`) で `github.min.css` / `github-dark.min.css` を差し替える (`.ric-md-pre__fence > code.hljs` の transparent / padding 0 は特異度で hljs 側の `pre code.hljs` に勝つ)。実測: ja tutorial で fence 34 本すべて `code.hljs`、トークン 754 個、light はキーワード `#d73a49` / 文字列 `#032f62` on `#f6f8fa`、dark は `#ff7b72` / `#a5d6ff` on `#374151`。言語タグ無しの fence (出力例など) はハイライト対象外のまま。~~サンプル (examples/) は hljs を読まない~~ → **2026-10-09 訂正**: サンプル全ページと examples/index も hljs を読む (ユーザー指摘「メインのページで一度読めばずっと効いているのでは」→ ページごとに読み直しは要るが、同じ cdnjs URL なので 2 ページ目以降はブラウザキャッシュから即時。「ソースを押したときだけ読む」遅延読み込み案は手間だけ増えるので不採用。09-markdown の「hljs が無ければ単色」はサンプル本文の題材であってページの前提ではなかった)
- **「ソース」ダイアログ (2026-10-09、オーナー報告「上半分が切れる、テストしましたか?」)**: 原因はライブラリ側 (ナビバーの backdrop-filter が portal の containing block になる) で alpha.26 (§45、portal を top layer へ) で修正、サイト側の `portalTo` 回避は入れない。中身は `uiCodePre({ lang: 'html', maxHeight: '60vh' })` に (html 文法は `<script>` 内を JavaScript として色分け)。**smoke の検査を強化**: 従来は中身の文字数だけ見ていた → 「ダイアログ本体が viewport 内」「幕が viewport 全体を覆う」「hljs のトークン 20 個以上」を全サンプルで assert。top layer 化を一時的に無効にした `_site` で回すと全サンプルが NG (上端 -264px、幕は高さ 52px) = 報告の症状を捕まえることを確認済み
- **サンプルのコメント方針 (2026-10-09、ユーザー指示「ユーザーに見せるべきか吟味」「解説は必要」「英日併記」)**: サンプルの HTML は「ソース」ボタンでそのまま読者に見せるので、コメントは読者向けの解説に限る。①削除: 作業メモ (TODO)、設計書番号 (design goal G1 / design section 3.4)、ビルド設定 (`tsup.config.ts`)、アルファ版の番号 ②区別: `_nav.js` / `_i18n.js` / `t()` / `ricdomNav` / highlight.js は「サイト専用の補助で ricdom の一部ではない」と毎ページ明記 (読者がこれも要ると誤解しないため) ③追加: 各デモの前に「何をしているか・なぜそう書くか」 ④併記: コメントの塊ごとに英語の行 → 日本語の行。7 ページ・104 塊。コードは 1 文字も変えていない (コメントを除いた比較で HEAD と同一を確認)。**`scripts/checkSampleComments.mjs` (`npm run check:comments`、pretest:examples に組込)** が英日の欠落と内部向け記述を検出 (旧 03 で 7 件指摘 = 検出できることを確認)。解説の事実は SPEC と実装で裏取り: 同値代入でも再描画される (トップレベル set trap は無条件に notify)、1 段目の配列への push も追跡される (SPEC §3、当初「push では再描画されない」と書きかけて削除)、コントロールにぼかしを掛けない理由は描画負荷 (SPEC §8)。日本語版チュートリアルは章立てが別物なので、英語版の章を指すときは「英語版チュートリアル」と書く
- **暫定状態 (第 2 波で解消)**: 03 が 02 (基本の入力) と 04 (レイアウト・テキスト) を兼ね、06 が 07 (タブ・アコーディオン・ドロップダウン) を兼ねている。以前はサンプル内の TODO コメントに書いていたが、読者に見せるものではないのでここへ移した
- **第 2 波の結果 (2026-11-14、オーナー指示「おすすめの順番で進めてください」= v2.0.0 準備の計画の 2〜4 番)**:
  - **サンプルは 13 本** (01〜13、計 3,528 行)。暫定状態を解消: 旧 03 → 02 (ボタン・テキスト・アイコン・applyTheme) / 03 (フォーム、`oninput` 直書きが主役で `bind*` は最後の 1 節) / 04 (レイアウト)、旧 03 の uiMdPre・uiCodePre は 09 へ。旧 05・06 → 05 (ダイアログ・トースト・createFocusWhen) / 06 (スプリッター・スクロールペイン) / 07 (タブ・アコーディオン、部品任せと controlled の両方) / 13 (popup・dropdown・tooltip・collapse box)。新規: 11 (複数のアプリ・canvas の島・portalTo)、12 (リストと key、開発用ビルドの警告を画面に出す)
  - **番号の変更**: 確定済みの並びでは popup 類は 16 だったが、実践の 3 本 (JSON エディタ / AI チャット / SVG エディタ) を 2.0.0 の後に回すと 12 の次が 16 になるので **13 に**。実践の 3 本は 14〜16 になる (オーナーに報告済み)
  - **分担**: 02〜04・09 と 05〜07・13 をエージェント 2 つに、11・12 と `_samples.js` は統括。エージェントにはビルドを禁じ (dist の書き換えが衝突するため)、`file://` + Playwright で検証させた。統括の検証: 11 と 12 は言語 2 × テーマ 2 × 幅 2 の 8 通りでエラー 0・横スクロールなし・操作の結果を assert、全 13 本は `npm run test:examples` (本物の `_site/` を配信) で通過
  - **12 の作り**: key の有無の違いは「`value` を渡さない素の `<input>` に打った文字が、並べ替えでどの項目に付いて行くか」で見せる (`uiInput` は `value` を必ず渡すので不向き、と本文に明記)。警告の表示は別の app にした (メインの app の state に書くと、描くたびに警告が出る間違いで再描画が止まらなくなる)。**開発用ビルドの警告文は日本語** なので、英語表示のページにも日本語の警告が出る → 公開時の言語の方針はオーナー判断待ち
  - **チュートリアルは 2 言語で同じ文書に**: `docs/TUTORIAL.md` は `TUTORIAL.ja.md` の英訳 (エージェント、809 行。フェンス 34・見出し 34・表 3 が 1 対 1、`html live` 14 個を両言語で実行してエラー 0)。訳の過程で見つかった原文の取り違え 6 か所 (章番号 2、行数 1、メソッド数 1、Vue の行数 1、「トップレベルの代入」の言い方 1) を両言語で訂正
  - **旧英語チュートリアルは `docs/GUIDE.md` に改名して残した** (計画では「英訳で置き換え」だったが、旧英語版は日本語版の訳ではなく、テーマと CSS・Electron の透過・v1 からの移行を扱う別の内容で、SPEC §8 と依頼文が節番号で参照している)。サイトに `guide.html` を追加、ナビと入口にリンク、SPEC / README / TUTORIAL.ja の参照を張り替え
  - **Pages**: `.github/workflows/pages.yml` (main への push と手動実行で build → `_site/` → deploy)。main に入るまで動かない。Settings → Pages → Source を「GitHub Actions」にするのはオーナーの操作。develop の確認は従来どおり CI の smoke
  - **smoke の拡張**: `guide.html` を追加、tutorial は英語でもライブデモの iframe 3 個以上と中身の描画を確かめる (実測 14 個ずつ)
  - **全サンプルに `<meta name="viewport">` を追加** (無いとスマートフォンで幅 980px 相当に縮んで描かれる。site/ のページには元からあった)
  - **サンプルを書く過程で見つかったライブラリ側の不具合**: ツールチップがキーボードのフォーカスで出ない / メニューの矢印キーが `disabled` の項目の手前で止まる → main で修正する (別の節)。ほかの気づき (dropdown の chevron の隙間、読み上げ用の名前が英語固定、`dd.close()` でフォーカスが body に落ちる、textarea の autoResize が入力時だけ) も同じ節に記録
- **実践の 2 本を追加 (2026-11-14、オーナー指示「v1 にあった JSON エディタと AI チャットも v2 で実装できないか検討してほしい」)**: 検討の結果、どちらも v2 の部品だけで実装できる (不足なし) ので、そのまま実装した。**14 JSON エディタ** (v1 の 09) と **15 AI チャット** (v1 の 15)。サンプルは計 15 本
  - **14 の v1 からの変更**: 開閉・編集・追加・削除をすべて `<button>` にしてキーボードだけで操作できるように (v1 は `<span onclick>`)。編集中はほかの行を無効に (v1 は編集中に別の行を消すと `editing.path` が古くなり別の場所に書き込んだ)、確定は検査を全部してから反映 (v1 は「キー変更 + 不正な値」で改名だけ適用された)、開閉の印を path の変化に追従、全複製をやめて path 上だけ複製。確定・キャンセル・削除のあとのフォーカスの行き先を決めた
  - **15 の v1 からの変更**: **「デモ (サーバー不要)」の接続先を足して既定に** (用意した Markdown の文章を、本物の応答と同じ `onChunk` と中断の経路で数文字ずつ流す。LLM を持たない訪問者にも流れる表示・追従・整形が見え、自動検査も通せる)、**「止める」ボタン** (`AbortController`)。メッセージは `app.ignore` ではなく state に置き `key` を付ける。失敗を HTTP・タイムアウト・通信失敗 (CORS かもしれない)・想定外に分類、途中で失敗しても届いた分は残す、IME の変換確定の Enter では送信しない。通信の検証は手元の偽サーバ (`127.0.0.1`) だけで行い、外部の AI サービスには接続していない
  - **検証**: 14 は操作の assert 154 個・8 通りでエラー 0・1,021 行の JSON で開閉 14ms / 1 文字 12ms。15 は 227 項目 (8 通り、デモ、偽サーバでの成功と失敗 4 種、保存、キーボード、開発用ビルドで警告 0、51 往復で 1 描画 1.7ms)。統括は画像の確認と `npm run test:examples` (15 本 + サイトの各ページ) の通過を確認
  - **この 2 本を書く過程で見つかったライブラリ側の問題 (main で対応する、別の節)**: ①`uiTextarea` の `autoResize` は送信して欄を空にしても高さが戻らない (実測 81px のまま。次の 1 文字で 39px) ②**`createScrollPane` の追従: 応答が流れている間にゆっくり上へスクロールすると末尾に引き戻される** (ホイール 1 目盛りで 0/6、↑キー 3 回で 0/6 しか離れられない。render の時点で「追従中か」を測り、1 フレーム後に scrollTop を書くため、その間のスクロールが上書きされる) ③`uiMdPre` + highlight.js: 知らない言語名のフェンスで描画のたびに console.error (流れてくる途中の ```` ```j ```` でも出る) ④`createCollapseBox` を中身が空のまま開くと、700ms のバックストップまで高さ 0 のまま ⑤pill のタブが折り返さずダイアログの中で切れる ⑥`autoResize` つきの textarea に手動リサイズのつまみが残る。サンプル側の回避は 3 か所 (15 のデモのコードブロックに言語名を付けていない、タブの `flex-wrap`、textarea の `resize: none`。14 の空フォルダの「(空)」の行は UI としても自然だが回避を兼ねる) → ライブラリを直したら外す
  - **16 SVG エディタを追加 (2026-11-14、オーナー指示「SVG ツリーエディタをお願いします。まずはシンプルさを優先して、一度完成させてから、機能追加を検討したい」)**: v1 の 16 (639 行、path で辿る木・属性の追加と削除・6 種類の図形・選択枠の位置計算・左右のスプリッター) を、**中心の考え「状態のオブジェクトがそのまま SVG になる」だけ残して** 小さく作り直した (300 行、うち半分は英日併記のコメント。統括が直接書いた)。図形は `{ key, tag: 'circle', cx, cy, r, fill }` の平らな配列で、`class` とハンドラを足すだけで描く。入れたもの: 図形のクリック選択、ドラッグでの移動、属性の欄 (オブジェクトの中身から自動で作る。数値は数値の欄、`fill` は色)、circle / rect / text の追加、削除、一覧 (1 行 = 図形 1 つのマークアップ、ボタンなのでキーボードでも選べる)
    - **v1 から変えた作り**: 選択枠は CSS の `outline` (図形を囲む箱に沿うので、種類ごとの大きさの計算が要らない。text も同じ)。ドラッグは mouse イベントではなく pointer イベント + `setPointerCapture` (指でも動く、絵の外へ出ても続く)。座標は `getScreenCTM().inverse()` で絵の座標へ (表示の大きさに依らない)。ドラッグの途中経過は state の外 (画面に出ないので再描画が要らない)。狭い画面では絵を先に置く
    - **入れなかったもの = 機能追加の候補 (オーナーと相談して決める)**: line / ellipse / polygon、入れ子 (`g`) と木の表示、属性の追加と削除、重なり順の入れ替え、矢印キーでの移動、SVG の書き出しと読み込み、取り消し (undo)、大きさを変えるつまみ、スナップ
    - **検証**: 220 項目 (言語 2 × テーマ 2 × 幅 2 でエラー 0・横スクロールなし、ドラッグの途中の追従と離した位置、絵の外へ出ても続くこと、属性の欄・色・文字、追加と削除、キーボードでの選択、CDP の合成タッチでのドラッグとページが動かないこと、開発用ビルドで警告 0)。サンプルは計 16 本
  - **16 SVG エディタに機能を 2 つ追加 (2026-11-16、オーナー指示「Undo/Redo」「選択時の枠を最前面に、角をつまんで変形、グリッドとノーマルの 2 モード」「なるべくシンプルに」)**:
    - **元に戻す・やり直す**: 変更はいつも新しい配列を代入するので、**前の配列を取っておくだけ**で足りる (差分や命令の記録は作らない)。状態に `undo` / `redo` の配列を足し、変更の直前に `remember(s, step)` で前の `shapes` を積む (20 段まで)。戻すのもやり直すのも `restore(s, from, to)` 1 つ (名前を入れ替えるだけ)。**まとめ方**: `step` が同じ変更が続く間は 1 段 = 1 回のドラッグ (ドラッグのオブジェクトそのものが `step`)、同じ図形の同じ欄への入力 (`"<key> <属性名>"`)。値が変わらない変更 (押しただけ) は記録しない (`change()` の中で判定)。ボタン 2 つと Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z (Mac は Cmd)。**文字を打てる欄にフォーカスがある間は、キーを欄に任せる** (`:read-write` で判定。欄自身の「元に戻す」が input イベントを出すので、図形と食い違わない)。選択は履歴に入れない (戻した先に無い図形が選ばれていたら「選択なし」になるだけ)
    - **最前面の枠とつまみ**: 図形の `outline` をやめ、svg の最後の子に `<g>` (破線の長方形 + 四隅のつまみ) を描く。枠は `pointer-events: none` で下の図形を押せる。箱は `BOX[tag](shape)` で求める。circle と rect は属性から計算、**text は属性から分からないので、見えない `<svg id="ruler">` に同じ文字を入れて `getBBox()` で測る** (描いている要素を測ると 1 回前の描画の値になる。render の中で同期に測れる場所が要る)。変形は `RESIZE[tag](s, shape, box, fx, fy, x, y)` = 反対の角と、つまんでいる角のいまの位置 (吸着は RESIZE の中で、書き込む値ごとに掛ける。下の「オーナー指摘」を参照)。rect は反対の角が動かず箱のとおり、circle は中心が動かず半径だけ、text は反対の角が動かず高さから `font-size` を決める。rect と text は反対の角を越えると裏返る。**移動と変形は「ポインターの位置 → 差し替える属性」の関数が違うだけ**にして、ドラッグの仕組み (`startDrag` / `moveDrag`) は 1 つ
    - **2 つのモード**: `snap(s, value)` 1 つ = グリッドが入なら 10 の倍数、切なら整数。**ドラッグが書き込む値は、すべて snap() を通す**。移動では位置の属性 (circle は中心、rect は左上、text は基準点)、変形では rect のつまんでいる角・circle の半径・text の font-size と基準点。グリッドの線は `<pattern>` で描く (絵の座標で書けるので、表示の大きさに依らずぴったり合う。CSS の背景だと 1px 未満のずれが積もる)
    - **オーナー指摘 2 件 (2026-11-16、当日)**:
      - **「circle で、cx・cy はグリッドに吸着するけど、r は 10px にならないのはなぜ？」**: 最初の作りは、どの図形も「反対の角を固定し、つまんでいる角をグリッドに乗せる」だった。circle はそこから半径 = 距離 ÷ 2、中心 = 角 ± 半径を出すので、半径は 5 刻み (反対の角がグリッドに乗っていなければ半端な値) になり、中心も動いてグリッドから外れた。**利用者が見ているのは角ではなく属性の値** (cx・cy・r) なので、circle は「中心を動かさず、半径だけを snap する」に変えた (コードも短くなった)。text も同じ理由で、font-size と基準点を snap に通す。rect は「つまんでいる角がグリッドに乗る」のまま (反対の角がグリッドから外れている rect では、幅が 10 の倍数にならないことがある。角が線に乗るほうが、線を表示しているグリッドとして自然なため)。グリッドでの下限は 10 (半径・幅・高さ・font-size が 0 や 1 にならない)
      - **「Hello SVG のテキストが選択されたようになる」**: ドラッグが、ブラウザの文字の選択を始めていた (SVG の `<text>` も、ページのほかの文字と同じように選択される。図形を文字の上まで引いても、文字をダブルクリックしても起きる)。`.canvas` に `user-select: none` (Safari 向けに `-webkit-user-select` も)。pointerdown の `preventDefault()` は使わない (欄のフォーカスが外れなくなり、ドラッグ中に欄の値が更新されなくなる)。**これは機能追加の前 (最初のシンプル版) からあった穴で、220 項目の検証に「選択が空であること」が無かった**
      - **「SVG text の x,y って中央なの？左下とかのほうが使いやすくない？」**: SVG の既定では、text の (x, y) は「文字が乗る線 (ベースライン) の左端」。中央になっていたのは、このサンプルが `text-anchor: 'middle'` を付けていたため (v1 のサンプルから引き継いだ指定)。**外して SVG の既定に戻した** = x は枠の左端と一致し、グリッドで左端が線に乗る。属性が 1 つ減り、一覧の行も短くなる。y はベースラインなので、枠の下端より少し上 (g や y の下に出る部分が線の下に来る)。枠の下端とぴったり合わせるには `dominant-baseline` を足す必要があり、属性が増えるので入れていない (**再検討の条件**: オーナーが「y は枠の下端がよい」と判断したとき)。初期の文字は x 150 → 110、y 36 → 40 (見た目の位置はほぼ同じ、グリッドに乗る値)
      - **教訓**: ①吸着は「ポインターの位置」ではなく「書き込む値」に掛ける (利用者は属性の欄を見て確かめる)。②ドラッグを自前で扱う面には、文字の選択を止める指定が要る。検証には `getSelection()` が空であることを入れる
      - 検証: 再現用の 26 項目 (直す前は 20 件が失敗) + 新機能 114 項目 + 以前の 220 項目
    - **指での操作**: つまみは絵の座標で 8 (幅 420px の画面で約 10px) なので、`@media (pointer: coarse)` のときだけ透けた太い縁取りで当たり判定を広げる (約 24px)
    - **検証**: 新機能 114 項目 (min と開発用ビルド、幅 2 通り。1 回のドラッグ = 1 段、押しただけは記録しない、新しい変更でやり直しが消える、20 段の上限、欄の入力のまとめ、欄の中の Ctrl+Z、rect・circle・text の変形と裏返り、text の枠と実物の `getBBox()` の一致、空の文字、隠れた図形のつまみが一番手前、グリッドの吸着、合成タッチでの変形、開発用ビルドで警告 0) + 以前の 220 項目の回帰。コードは 162 行 → 305 行 (コメントを除く)
    - **確かめていないこと**: Safari (macOS) はボタンをクリックしてもフォーカスが移らないので、欄にフォーカスを置いたまま「元に戻す」を押すと、その欄の表示だけ古い値のまま残る可能性がある (コアの編集中ガード = フォーカス中の欄には value を入れ直さない、という仕様どおりの動き)。Chromium では、クリックでフォーカスがボタンへ移るので起きない。**再検討の条件**: Safari での報告、または実機で確かめられたとき
    - **入れなかったもの (候補のまま)**: line / ellipse / polygon、入れ子 (`g`)、属性の追加と削除、重なり順、矢印キーでの移動、SVG の書き出しと読み込み、辺のつまみ (幅だけ・高さだけ)、Shift での比率固定、選択の履歴
  - **14 JSON エディタに「元に戻す・やり直す」を追加 (2026-11-16、オーナー指示「JSON エディタにも、SVG エディタと同様に、Undo/Redo の機能を入れてほしい」)**: 考え方はサンプル 16 と同じ = 変更はいつも新しい文書を代入するので、前の文書を取っておくだけ (20 段)。`remember(s, before)` / `restore(s, from, to)` も同じ形。16 と違う点は次の 4 つ:
    - **取っておくのは「文書 + 開いているフォルダ」の組** (`snapshot(s) = { json, expanded }`)。開いているフォルダは path で覚えているので、改名や配列の要素の削除で path がずれる。文書だけ戻すと、開いている印が別のフォルダを指す (配列) か、どこも指さなくなる (改名)。組で戻せば、改名を戻してもフォルダは開いたまま
    - **行の追加は、確定したときに 1 段**: オブジェクトへの追加は「行を足す → キーと値を打つ → OK」の 3 手で 1 つの操作。足した時点で覚えると、戻したときに「キーが `key`、値が空」の途中の状態が見える。そこで、足す前の状態 (`before`) を編集中の行 (`s.editing.added`、これまでの `isNew` の置き換え) に持たせ、OK のときにそれを覚える。キャンセルなら何も覚えない (やり直しの並びも残る)。配列への `{}` / `[]` の追加は編集に入らないので、その場で 1 段
    - **何も変えずに OK を押したときは覚えない** (改名なし、かつ値の文字列が元のまま)。押しても何も起きない「元に戻す」を作らないため
    - **フォーカス**: このサンプルは「操作のあと、フォーカスを残っている行に置く」を見せる題材なので、戻したあとも守る。フォーカスのあった行が消えたとき、押したボタンが無効になったとき (その向きに段が無くなった) は、もう一方のボタンへ移す (`ref` でボタンに `undo` / `redo` の名前を付け、`s.refs.get(to)`)。無効になったボタンは、その場では `document.activeElement` のままなので、`body` との比較だけでは足りず、`.disabled` も見る
    - **別の文書は空の履歴から**: ファイルを開く・ドロップ・リセットでは履歴を消す (リセットのダイアログの「編集した内容は失われます」は、そのまま正しい)。行を編集している間と、リセットのダイアログが開いている間は、ボタンも Ctrl+Z も効かない (編集は path を持っているので、下の文書が入れ替わると指す先が変わる)。入力欄の中の Ctrl+Z は欄に任せる (16 と同じ `:read-write`)
    - ツールバーにボタンが 2 つ増えたので、狭い幅では折り返す (`flex-wrap`)。アイコンだけのボタンで、名前は `aria-label` と `title`
    - **検証**: 新機能 80 項目 (開発用ビルドは 82、幅 2 通り。値の編集・改名・削除・配列の削除と開いている印・追加と確定で 1 段・追加してキャンセル・20 段の上限・リセットとファイルを開く・Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z・入力欄の中・ダイアログ表示中・フォーカスの行き先・ツールバーがはみ出さない) + 以前の 154 項目 (開発用ビルドは 156) の回帰。検証スクリプトを先に書き、実装前に失敗することを確かめた
  - **14 JSON エディタ: 狭い幅でキー名が 1 文字に切れる (2026-11-16、統括が画面で気づいて報告 → オーナー指示「『+{}』『+[]』は『{}』『[]』と短い表記に。キー名が 1 文字に切れてしまうときは、キー名とボタン列を 2 行にして、キー名の幅を少しでも長く」)**:
    - **ボタンの表記**: オブジェクトと配列の追加ボタンから + のアイコンを外し、`{}` と `[]` だけにした。読み上げ用の名前 (`aria-label`) と `title` は「○○ にオブジェクトを追加」のまま
    - **2 行に回す条件は CSS だけで決める**: 行を `flex-wrap: wrap` にし、行のメインのボタン (キーと値) に `flex: 1 1 10em` = 「少なくとも 10em ほしい」と言わせる。操作ボタンは 1 つの `<span class="je-acts">` にまとめ、`margin-left: auto` で右へ寄せる。メインのボタンに 10em を渡せない行だけ、操作ボタンのまとまりが 2 行目に回る。**幅の判定を JS でしない** (行ごとに、字下げとボタンの数に応じて自動で決まる。値だけの行はボタンが削除の 1 つなので、まず 2 行にならない)
    - 操作ボタンをまとまりにしないと、flex-wrap は入りきらないボタンを 1 つずつ次の行へ送るので、ボタンの列がばらける
    - **検証**: 186 項目 (言語 2 × 幅 310 / 360 / 420 / 720 / 1280。直す前は幅 310 と 360 でキー名が切れることを確かめた。直した後: 短いキーのフォルダは切れない、長いキーは切れても数文字ぶん見える、ボタンは 1 列で右端、値の行は 1 行のまま、広い幅では 1 行のまま、横スクロールなし、2 行になった行でも開閉と追加が動く) + 以前の 154 項目と元に戻す 80 項目の回帰
    - **残していること**: 幅が足りていても、長いキー (行の 55% を超えるもの) は「…」で切れる。**再検討の条件**: 長いキーが読めないという指摘が来たとき (キーの幅の上限を見直すか、行を押したときに全体を見せる)
  - **v1 のサンプルの見直し (オーナー「他に、v1 に見栄えのいいサンプルはありましたか？」)**: 20 本を画面で確認。v2 に無くて見栄えがするのは 16 SVG ツリーエディタ (図形をドラッグ、いちばん目を引く)、10 Theme Studio (CSS 変数を編集すると全部品の見本が変わる)、18 Key Reconciliation (色札の行がシャッフルでスライド。v2 の 12 は同じ題材の地味な版)、17 Multi-instance Memo (メモアプリ)。統括のおすすめは SVG エディタ → Theme Studio → 12 にアニメーションと色札を足す。**どれを進めるかはオーナーの返事待ち**
  - **教訓**: 依頼先の「コードが変わっていない」報告を別の方法で確かめようとして、統括の確認スクリプトのほうが間違っていた (TypeScript の scanner を構文なしで回すとテンプレート文字列を誤って切る。改行コードの違いも拾う)。構文木を印字し直して比べる方法に替えて一致を確認した。**確認が食い違ったら、まず自分の確認方法を疑う**

## 41. 14 番目の consumer App-M からの要望 2 + 不具合 1 = `createTweakPanel` のフォルダ (2026-10-06、2.0.0-alpha.23、ユーザー指示)

- **報告**: tweak パネルのフォルダ 5 つで入力パネルを組み、利用者要望「閉じたフォルダの見出し横に中身の要約」を `[aria-expanded="false"] .ric-tweak-folder__label::after { content: var(--folder-summary) / "" }` で実装 (公開 API に無い部分を文書化フック + CSS 変数で補った = 回り道の自己申告)。その過程で **不具合 (a11y、中): 閉じたフォルダの中の入力に Tab で入れる**。最小ページ + Chromium 140 / Chrome 154 の 2 系で AX ツリーまで観測、対策案 2 つを比較提示 — 報告の精度は App-A 級
- **不具合の原因 = ricdom 側の設計上の誤認、createAccordion も同罪**: SPEC §10.3.3 自身が「閉じたパネルは `hidden` で a11y ツリーから外れる。author の `display: grid` が UA の `[hidden]{display:none}` に勝つので閉じアニメーションは動く」と書いていたが、**後半が前半を無効化している**。`hidden` 属性に a11y 上の独自の意味は無く、UA の `display:none` 経由でレンダリングから外れることで結果的にツリーからも消えるだけ。`display` を上書きした時点で `hidden` は何もしていなかった (高さ 0 に畳まれた入力は描画・フォーカス・AX ツリーのすべてに残る)。tweak (`tweakPanel.ts` の `hidden: !isOpen`) と accordion (`accordion.ts` 同) の両方。**修正: `inert` 属性** (dialog が背景に使っているのと同じ。フォーカスと AX ツリーの両方を止め、`display: grid` のまま閉じアニメーションも残る)。効いていなかった `hidden` は外す (「効いていない属性を残す」は FACT に反する)。2 案目 (`[hidden]{display:none !important}`) は閉じアニメーションを殺すので不採用。**教訓: 「hidden を付けたから a11y ツリーから消える」は display を上書きしない場合にだけ成り立つ。属性の意味 (semantics) と UA スタイルの副作用を混同していた。consumer の AX ツリー観測で初めて露見 = こちらの browser テストは `hidden` 属性の有無しか見ていなかった (「テストが緑 ≠ 観測が正しい」の再発)**
- **要望 1 (採用)**: `keys[k].summary?: string | RicNode`。閉じているときだけ見出し内に `.ric-tweak-folder__summary` (`data-ricdom-role="tweak-folder-summary"`、`aria-hidden`、ellipsis)。label を RicNode に広げる案より専用 prop の方が canon が 1 つに保てる
- **要望 2 (採用)**: tweak フォルダに accordion と同じ controlled `open: Record<path, boolean>` + `onToggle(path, next, nextMap)` (alpha.7 の canon、§25 の App-J の要望と同系統で 2 部品目なので一貫させる)。フォルダのコンテナにも `data-ricdom-tweak-key` (leaf 行には既にあった)
- **実装・検証 (alpha.23)**: `inert: !isOpen` を tweak / accordion の両 body に (効いていなかった `hidden` は外す。`[hidden]` を見ていた consumer は `[inert]` か `aria-expanded` へ = CHANGELOG に Changed)。**red-first: 修正前は閉じた見出しから Tab で中の `<input>` にフォーカスが移り、`body.inert` が false** (両部品、6 件が赤) → 緑。`summary` は閉じているときだけ見出し内に、CSS はラベル `flex: 0 1 auto` / 要約 `flex: 1 1 0; min-width: 0` (要約が残り幅を引き受けて省略、ラベルと矢印は欠けない — 統括指示の `0 1 auto` だと `space-between` で要約が中央に浮くため agent が変更、browser テストで 240px 幅の実測で固定)。controlled は accordion と同じ (uncontrolled では `onToggle` を呼ばない = accordion に合わせた)。SPEC §10.3.3b に `inert` vs `hidden` の FACT (中の要素は高さ 0 の layout box を持ち続ける)。unit 739 / browser 170 / examples 8。ui IIFE 26,237 → 26,674B (+437B)、ui.css 6,848 → 7,153B、コア不変
- **取り込み報告 (同日) で 3 件クローズ、回避策ゼロ**: 5 フォルダの要約を `summary` に置き換え CSS 変数 / `:has()` / `::after` を削除、280px で要約だけが省略 (こちらの 240px より厳しい条件)、閉じた body が `inert` で Tab がパネル外へ・AX ツリーに入力が出ないことをアプリと最小ページで確認 (Chromium 140 / 154)。unit 166 / e2e 7、コンソール 0。**controlled モードは使わない判断** (開閉は初期値で足り、描き分けは `summary` が受け持つ) = `summary` が「開閉に応じた描き分け」の需要の大半を吸収する裏付け。**帰結: e2e で閉じたフォルダの入力に fill していた 3 本は「先に開いて inert が外れるのを待つ」に書き換えが必要だった** → SPEC §10.3.3b に FACT として追記 (a11y 的に正しい状態、ライブラリ対応不要)。14 番目の consumer は初回から回避策ゼロで着地
- **環境メモ**: この日から `npx vitest run --project browser` が `listen EACCES ::1:63315` で起動しない — Vitest の browser API 既定ポート 63315 が Windows (Hyper-V) の TCP 除外範囲 63299〜63398 に入った (`netsh interface ipv4 show excludedportrange protocol=tcp`、再起動で範囲が変わる)。`--browser.api.port` は projects 構成に効かないため、scratchpad の config (`api.port: 51234`) で実行。リポジトリの `vitest.config.ts` は変えていない (CI は Linux で無関係)。**再検討条件: 2 回目に踏んだら `vitest.config.ts` の browser project に `api.port` を明示する**

## 40. App-D 追報 2 = オーナーの数日実使用から: glass-dark の既定濃度は白背景で AA を割る (2026-09-19、2.0.0-alpha.22)

- **報告 (不具合ではなく既定値と docs の提案 3 件)**: ①glass-dark の面 `rgba(15,23,42,0.5)` は純白の背景に合成すると `#878b94` で、`--ric-color-fg: #f1f5f9` とのコントラスト **3.1:1 (AA の 4.5 未満)**。0.80 なら `#3f4555` で 8.7:1。App-D は createTheme で panel 0.80 / popup 0.85 / control 0.7 に上書き済み。**glass-dark は「暗い面 + 明るい文字」なので背景が明るいほど不利、glass (明) は逆に有利で同じアルファでも破綻しない**、という非対称の指摘 ②背景を持たないレイアウト用コンテナ (ヘッダ・フッター) は透過レシピでページ背景が消えると壁紙に文字が直接乗る = 「不透明背景を外す」の逆方向の注意が依頼文に無かった ③Acrylic はウィンドウ非アクティブで単色に落ちる (Windows 11 の仕様、`IsInputActive`。透明効果オフ・バッテリー節約・RDP・非力 GPU も同様。`win.blur()` では完全再現しない)
- **判断**: ①は**既定値を変える** (glass-dark のみ: control 0.45 → 0.65、panel-bg 0.5 → 0.72、popup-bg 0.5 → 0.80)。§36 で「文字コントラストは背景次第で保証できない」と正直に書いたが、**「純白 / 純黒の背景に合成しても本文が AA を満たす」までは既定値の責任**として引き受け、**unit の契約テスト (合成 + WCAG 比の純計算) で固定** — glass-dark は白背景、glass は黒背景の対称な最悪条件で ≥ 4.5:1。「もっと透けるように」とアルファを下げる変更をテストが止める。より透ける見た目が欲しい consumer は createTheme で下げる (SPEC にコントラストの表を FACT として提示)。オーナー = ユーザー本人の「明るすぎて読みづらい」が起点なので、映え優先の §36 の判断とは矛盾しない (映えは blur と壁紙の透けで残る)
- ②③は docs (依頼文 + TUTORIAL §6)。②は依頼文の「透けさせる」節に「逆に面を与える (`background: var(--ric-panel-bg)`)」を追記
- 第 2 号は 18 件クローズのまま。実装・検証の数値は agent 完了後に追記
- **テーマ 7 種対応の第 3 報 = App-K (第 1 号、2026-09-20、alpha.22)**: 7 種切替可、**壊れた点なし・撮り直しなし** (3 アプリ目で初めて ricdom 側の穴ゼロ = alpha.20〜22 で先行 2 アプリの穴を塞いだ後の版に、透過ウィンドウを持たない `file://` の静的ページで乗った)。**「プレーンブラウザでは組み込みグラデーションの上で glass が成立する」経路の実証**。アプリ側 CSS 10 箇所を固定色 → トークンに (フッターには最初から「文字だけの帯に面を与える」を適用 = 追報 2 の注意が先に効いた)。**知見: SVG のプレゼンテーション属性 (`stroke=` / `fill=`) には `var()` が効かない → クラス経由で CSS の `stroke: var(...)`** (TUTORIAL §6 に採録)。e2e で alpha.22 の値 (glass control 0.55、glass-dark control 0.65 / popup 0.80) が computed に出ること、テーマ往復で残留なし、既存 5 テーマ不変を第三者確認。テーマは アプリの保存対象 (`getParams()`) に含めない線引きをテストで固定。テーマ 7 種対応は 3 アプリ完了 (App-D / App-B / App-K)、スクショは Electron 2 + ブラウザ 1 の 3 系統
- **実装・検証完了 (2026-09-19)**: `src/ui/theme.ts` を alpha.22 の値に更新
  (glass-dark: control 0.45→0.65・panel-bg 0.5→0.72・popup-bg 0.5→0.80、glass:
  panel-bg 0.45→0.55・popup-bg 0.5→0.55、RGB 基底値は不変)。`tests/ui/theme.test.ts` に
  WCAG 契約テスト (sRGB 合成 + 相対輝度からのコントラスト比を純計算、`--ric-*` の
  リテラル値ではなく実測比率で assert) を追加、**旧値で実際に RED になることを手動確認**
  (glass-dark panel-bg 3.11:1 / popup-bg 3.11:1 / control 2.68:1 — 一時的に旧値へ戻して
  再実行→failed 3 件、報告どおりの数値と一致。直後に新値へ復元し 6 件 green を再確認)。
  glass (黒背景最悪ケース) は報告未言及だったが同じ契約テストで検算したところ
  panel-bg 3.73:1・popup-bg 4.46:1 (どちらも AA 未達、popup-bg はぎりぎり) だったため
  0.55 に引き上げ (5.29:1、control の既存値 0.55/5.29:1 と揃える形)。
  `npx tsc --noEmit` clean (テストのタプル分割代入で `l1`/`l2` possibly undefined の
  エラーが 1 件出たため min/max 方式に書き換えて解消)。`npx vitest run --project unit`
  60 files / 727 tests all green。`npm run build` 成功。
  `npx vitest run --project browser tests/browser/uiGlassTheme.test.ts
  tests/browser/uiTheme.test.ts` 2 files / 19 tests all green。`npm run test:examples`
  全 8 例 (glass.html 含む) green。gzip サイズは 3 つとも指示どおり据え置き
  (ricdom.iife.min.js 4,877B / ricdom-ui.iife.min.js 26,237B / ricdom-ui.css 6,848B、
  1 byte も変化なし — アルファ値の桁数変化が正味ゼロだったため)。docs は
  SPEC.md §8 に新 FACT (コントラスト表 + 「下げるなら自己責任」の案内)、
  TUTORIAL.md §6 に 2 節追加 (無背景コンテナへの注意・Acrylic 非アクティブ時フォール
  バック)、CHANGELOG.md に alpha.22 セクション。examples/glass.html はハードコード値
  なし (grep 確認済み、変更不要)。`package.json` は不変更 (2.0.0-alpha.21 のまま、
  CHANGELOG のみ alpha.22 セクションを追加)

## 39. テーマ 7 種対応の第 2 報 = App-B (第 6 号): applyTheme の残留変数、Chromium 121+ で死んでいたスクロールバー装飾、frameless + acrylic の最大化問題 (2026-09-17、2.0.0-alpha.21)

- **報告**: 7 種切替可 (path bar の半月アイコン → `uiInlineMenu` 7 項目、既存メニューと開閉挙動を揃える判断)、選択は `state.json` に保存、Electron 透過あり (Win11 / Electron 32 / acrylic + `backgroundColor: '#00000000'` / frameless、`transparent: true` は不使用 = ドラッグと Aero Snap を壊さない)。**透過可否は純粋関数 `glass_capable({platform, release})` + 同期 IPC で renderer に渡し、false なら `--ric-color-bg` を抜かない** (抜くと「ただの黒い窓」)。hljs のテーマ CSS は **`applyTheme` 後の computed `color-scheme` で決める** (テーマ名で分岐しないので 7 種に自動で効く — 他アプリに勧められる形)。アプリ側 CSS は不透明色 1 箇所 (App-I ダイアログ) + 自前浮遊面 6 種に `--ric-surface-blur` + 派生トークン `--app-*` + no-drag 脚注。unit 890 / e2e 128、スナップショット不変、alpha.15 → 20 で使用 API に破壊的変更ゼロ
- **実害 A (ricdom): `applyTheme` が前テーマの inline 変数を消さない**。`light` / `dark` / `teal` に `--ric-popup-bg` / `--ric-popup-blur` / `--ric-panel-shadow` が無く、`applyTheme` は新パレットのキーを `setProperty` するだけ → cyber → dark で popup / panel の面だけ cyber のまま (統括がキー集合を機械的に比較: LIGHT/DARK/TEAL 24 キー、GLASS 26、CYBER/AQUA 29)。**修正 (alpha.21、App-B 提案の 2 案を両方)**: ①全 7 パレットのキー集合を統一 (欠けを CSS フォールバックの解決値と同じリテラルで補完 = 見た目不変、「全パレット同一キー集合」をテストで固定) ②`applyTheme` は要素の inline `--ric-*` を自分の管理下として、新パレットに無いものを `removeProperty` (FACT: 残したい値は `createTheme(base, overrides)` で渡す。非 `--ric-` は触らない)。**教訓: alpha.18 の「全テーマに `none` を明示」は正しい規律だったが、テストで固定していなかったので既存の 3 キーが漏れたまま残っていた**
- **実害 B (ricdom、別件): スクロールバー装飾が Chromium 121+ で 1 行も描画に使われていない**。同じ要素に `scrollbar-width: thin` / `scrollbar-color` (標準) と `::-webkit-scrollbar*` (8px・角丸) を両方当てており、Chromium 121+ は標準プロパティが `auto` 以外なら webkit 疑似要素をまるごと無視する。App-B が device px で実測 (thumb 13 device px = thin の幅、角丸なし。`auto` に戻すと 12 device px = 8 CSS px + 角丸)。`getComputedStyle(el, '::-webkit-scrollbar-thumb')` は解決値を返すだけで描画に使われるかは返さない → テストで見抜けない。**v0.4.2 以来、Chromium 121+ の全 consumer は「thin の標準バー」を見ていた**。**ユーザー決定: 標準プロパティ 1 本に倒す (webkit ブロック削除)** — Chromium 121+ / Firefox では見た目が今と完全に同じ (変化ゼロ)、8px 角丸の復活案は全 Chromium consumer の見た目を変えるため不採用。古い Electron (<28) / Safari <18.2 はネイティブに戻る。`--ric-scrollbar-thumb-hover` は標準に相当が無いのでトークンは残し「未使用」と SPEC に明記。v1 は保守モードのため据え置き (同じ CSS を持つが、直すなら v0.4.7)
- **Electron 側の問題 (docs のみ)**: frameless + `backgroundMaterial` は**本物の最大化** (`win.maximize()` / Win+↑ / タイトルバー dblclick / 上端ドラッグ) で全面真っ黒になり acrylic は二度と復帰しない (`frame: true` では起きない = Chromium のカスタムフレーム実装の問題)。材質の掛け直し・bounds nudge・hide/show・minimize/restore・fullscreen 往復の 12 手すべて無効。**唯一の対策 = glass の間だけ `maximizable: false` + `setBounds(workArea)` の擬似最大化** (半分スナップ・最小化・ドラッグ・角丸・影は残る、擬似最大化中は bounds を保存しない)。TUTORIAL §6 に採録。他: 派生トークンは `:root` ではなく `applyTheme` した要素かその子孫に書く (inline 変数は祖先からしか継承されない) / glass-dark が明るい壁紙で沈む件は新トークンを作らず `--ric-color-bg: rgba(15,23,42,0.35)` の薄い膜を選択肢として docs に
- **実装・検証 (alpha.21)**: 統括の実ブラウザ実測で cyber → dark 後に `--ric-popup-bg` = `#111318` (dark の値)、`--ric-popup-blur` = `none`、非 `--ric-` の inline (`--app-x`、`width`) は保持、`data-ricdom-theme` = `dark`。scrollbar は computed `scrollbar-width: thin` + `scrollbar-color` にテーマ色。**エージェントの削除は `[data-ricdom-theme]` スコープだけで、`.ric-scroll-pane` にも同じ dead code (標準プロパティ + webkit 併記) が残っていた → 統括が同じ alpha で削除、テストは「stylesheet 全体に `::-webkit-scrollbar` が 1 つも無い」に強化** (エージェントは「スコープ外」として残す判断をしていた = 委任の範囲指定が狭かった)。unit 721 / browser 全 green / examples 8。ui IIFE 26,272 → 26,237B (キー統一 +98B、webkit 削除 −133B)、ui.css 6,973 → 6,848B、コア不変
- 第 6 号は完了、回避策は alpha.21 でゼロ。テーマ 7 種対応は App-D / App-B の 2 アプリで報告済み

## 38. テーマ 7 種対応の第 1 報 = App-D #16「`.ric-panel` が `--ric-color-bg` を見ていて透過レシピで面が消える」→ `--ric-panel-bg` (2026-09-17、2.0.0-alpha.20) (alpha.55 で `--ric-panel-bg` は無くなり、面は `--ric-color-control`。§87)

- **報告**: 依頼と同日に 7 種すべて切替可 (⚙ 設定のラジオ)、既存 5 テーマ不変、Electron 透過あり (Win11 / Electron 42 / DPI 150%、`backgroundMaterial: 'acrylic'`)、unit 148 / E2E 11、公開用スクリーンショット 2 枚 (合成 4 銘柄、アイコン列除去)。アプリ側 CSS の変更は回避策 1 箇所のみ — ヘッダ・フッター・判定色セルは元から `rgba()` / `color-mix(…, transparent)` だったので無変更で可読
- **#16 (実害確定)**: TUTORIAL §6 の透過レシピは `--ric-color-bg` を `transparent` にするが、`.ric-panel` の `background` が同じトークンを見ていたため**全パネルの面が一緒に消える** (computed `rgba(0,0,0,0)`、blur だけ残る)。glass は明るい壁紙なら偶然それらしく見えるが、**glass-dark は fg がほぼ白のまま面が暗くならず、明るい壁紙の上で文字が読めない** (最初のスクリーンショットがその状態)。§36 で「透明ウィンドウでもアプリが自分の背景の面倒を見る」と書いた一方で、ricdom 自身の面がページ背景トークンに依存していた = 自分の原則を自分が破っていた
- **修正**: **パネル専用トークン `--ric-panel-bg`** (App-D 提案の 2 案目)。既存 5 テーマは値を `--ric-color-bg` と同一にして見た目不変 (同値をテストで固定)、glass `rgba(255,255,255,0.45)` / glass-dark `rgba(15,23,42,0.5)`、reduced-transparency の override にも追加。`.ric-panel { background: var(--ric-panel-bg, var(--ric-color-bg)) }` で自前パレットは従来どおり。**1 案目 (`--ric-color-control` を見る) を採らなかった理由: light の panel `#f9fafb` と control `#ffffff` が違い、既存テーマの見た目が変わるため**
- **原則を FACT 化 (SPEC §8)**: 浮遊面・容器面は面のトークン (`--ric-color-control` / `--ric-popup-bg` / `--ric-panel-bg`) を見る、ページ背景トークン `--ric-color-bg` は見ない。透過レシピが消すのはページ背景だけで、面は残る。`${bg}` の他の使用箇所は棚卸しして「ページ的 (正しい) / 面 (直す)」を判定 → **結果 (9 箇所)**: 面として直したのは `.ric-panel` と **`.ric-tweak`** (tweak パネルも `backdrop-filter` を持つ浮遊面なのに `${bg}` を見ていた = 同じ穴、alpha.18 の時点で漏れていた) の 2 つ。ページ的で正しいもの: `[data-ricdom-theme]` の塗り (ページそのもの)、`.ric-splitter__collapse-btn` (周囲に溶ける意図)、`.ric-accordion__header` / `__body-inner`、`.ric-tabs--pill .ric-tabs__bar`、`.ric-tweak-folder__header` (いずれもフロー内の構造的な塗りで浮遊面ではない)。要検討 1: `.ric-tweak-row__json` (tweak 内の装飾ボックス、透過レシピでは tweak の面の上に乗るので実害なし、次に tweak の glass 表示で報告があれば `--ric-panel-bg` 系に寄せる)。浮遊面 8 種の面トークンの対応表: dialog / toast = `--ric-popup-bg` (fallback bg)、popup / dropdown / inline-menu = `--ric-color-control`、tooltip = `--ric-tooltip-bg`、panel / tweak = `--ric-panel-bg` (SPEC §8 FACT)。統括の実ブラウザ実測 (透過レシピ + glass-dark + `uiPanel`): root `rgba(0,0,0,0)`、panel `rgba(15,23,42,0.5)` + blur、fg `#f1f5f9` が明るい壁紙の上で可読。ui IIFE 26,204 → 26,272B (+68B)、コア不変。unit 712 / browser 158 / examples 8
- **TUTORIAL §6 に `backgroundColor: '#00000000'`**: App-D が `backgroundColor: '#ffffff'` を指定していて acrylic が完全に塞がれ glass が真っ白になった。既存アプリほど踏む穴 (新規アプリはそもそも指定しない)。App-D 提案の回帰テスト「透過レシピ適用後もパネルの computed background の alpha > 0」を browser に追加 (修正前に赤を確認)
- 脚注として依頼文に追加: DPI 150% では `BrowserWindow.getBounds()` (論理 px) と OS キャプチャ (物理 px) の変換を忘れるとウィンドウが切れる (ricdom 無関係、他 Electron consumer の撮影向け)。第 2 号は 18 件、回避策は alpha.20 でゼロに戻る
- **追報 (同日、alpha.20 取り込み) で #16 クローズ・回避策撤去**: 回避策 CSS 無しの同条件で alpha.19 / alpha.20 の vendor を差し替えて 7 テーマのパネル computed `background-color` を実測 → light / dark / cyber / aqua は前後同値、**glass `rgba(0,0,0,0)` → `rgba(255,255,255,0.45)`、glass-dark → `rgba(15,23,42,0.5)`**。「既存 5 テーマは 1px も変わらない」を consumer 実機でも裏取り。unit 148 / E2E 11。App-D の所感: パネル専用トークンを選んだ判断 (control に寄せると light の panel `#f9fafb` と control `#ffffff` がずれる) は提案時に見落としていた、実測で正しさを確認
- **テスト設計の注意 (App-D 指摘)**: teal のように `--ric-panel-bg` が `linear-gradient(...)` だけのテーマは `background-color` が透明で `background-image` 側に入る (cyber / aqua の radial-gradient は末尾に solid 色があるので `background-color` に出る)。**グラデーションのテーマで `background-color` だけを見る assert は意味を持たない** → 面の存在を見るテストは glass / glass-dark に絞るか `background-image` も見る。v2 の browser テストは glass / glass-dark (alpha > 0) と light / dark (solid の同値) に絞っており、この罠を踏んでいない — 今後 teal / aqua に広げるときの前提として記録

## 37. 全 consumer へのテーマ 7 種対応依頼と、依頼文の執筆で見つかった穴 → `--ric-theme` マーカー (2026-09-17、2.0.0-alpha.19) (alpha.55 で `--ric-theme` は無くなった。パレットの名前は属性 `data-ricdom-theme`。§87)

- **ユーザー指示**: v2 に移行済みの全アプリに「テーマセレクタを入れて 7 種類に対応、Electron はウィンドウも透過」を依頼する。依頼文 `_announce_v2_glass_theme_request.md` (v1 リポジトリ、gitignored): 取り込み手順 / そのまま貼れる `uiSelect` 版セレクタ (`localStorage` 保存、`applyTheme` は `onchange` の中で明示的に呼ぶ = render とは別軸の副作用) / Electron の main・renderer 手順 / **アプリ側 CSS を透けさせる指針** (コンテナの不透明背景を外すか `var(--ric-color-control)`、`backdrop-filter` は浮遊面だけ) / 報告フォーマット (スクリーンショットは業務データなし、README・告知に使う)
- **依頼文のサンプルを実 Chromium で検証して見つけた穴 2 件** (alpha.18 の状態): ①`data-ricdom-theme` 属性は常に空文字 (CSS が存在だけを見る設計) で、consumer が `[data-ricdom-theme="glass"]` で分岐できない。②Electron 手順の `createTheme('glass', {'--ric-color-bg':'transparent'})` は ThemeVars オブジェクトになるため、`prefers-reduced-transparency` の不透明フォールバックの対象外だった (文字列 `'glass'` のときだけ判定)。依頼文に「`[data-ricdom-theme="glass"]` で切替」「透明ウィンドウでも透明効果オフが効く」と書くには両方が要る
- **修正 (alpha.19)**: 全 7 パレットに **`--ric-theme` マーカー変数** (値 = テーマ名、CSS からは一切参照しないデータ専用。`createTheme` は base を spread するので自動的に引き継ぐ)。`applyTheme` は解決した vars の `--ric-theme` から属性値と reduced-transparency 判定を引く (merge 順: base → consumer overrides → reduced overrides、reduced セットは `--ric-color-bg` を含まないので `transparent` が生き残る)。自前パレットで `--ric-theme` が無ければ従来どおり空文字。`exportTheme` で往復。**教訓: docs の手順 (createTheme で上書き) と実装の判定 (文字列比較) が別々に書かれると、手順どおりの consumer だけが機能を失う。「手順に書いた形」でテストを書く**
- red-first 12 件 (マーカー ×7、属性値 ×4、createTheme 経由の reduced、往復)。unit 707 / browser 17 (glass + theme)。ui IIFE 26,164 → 26,204B (+40B)、コア不変

## 36. glass テーマ (曇りガラス / Windows 11 Acrylic / iOS 半透明) (2026-09-17、2.0.0-alpha.18、ユーザー指示) (alpha.55 で `--ric-surface-blur` は `--ric-blur` に。§87)

- **発端**: ユーザーの問い「iOS や Windows 11 の曇りガラスのように背景が透けるテーマは作れないか」→ 統括の見立て: **`aqua` が既にそれの半分** (コントロール `rgba(255,255,255,0.5)`、popup `--ric-popup-blur: blur(10px)`、panel も同じ blur トークン)。ただし blur が効くのは popup と panel だけで、dialog / toast / tooltip / dropdown / tweak は「半透明だがボケない」。**「何が透けるか」は 2 段階**: ①ricdom のページ背景 (CSS だけで完結) ②OS のデスクトップ・後ろのウィンドウ (Electron の `BrowserWindow` 側 `backgroundMaterial: 'mica' | 'acrylic'` / macOS `vibrancy` + body と `--ric-color-bg` を `transparent`。ブラウザ配布では原理的に不可)。**ユーザー決定: 作る。「実用になるかは置いておいて、Electron で背景が透けるアプリは映えるし話題になる」** = 採用の第一因 (発見性・話題性、adoption 監査) に効く投資として
- **設計**: `glass` (明るい霜、`color-scheme: light`) と `glass-dark` (暗い霜) の 2 テーマ (light/dark と同じ対). 既定の `--ric-color-bg` は壁紙風グラデーション (素のブラウザでも成立させる)、Electron では `createTheme('glass', { '--ric-color-bg': 'transparent' })` で上書き。**新トークン `--ric-surface-blur`** (filter 式全体を持つ、既存 5 テーマは `none`) を **浮遊面すべて** (dialog / popup / dropdown / toast / tooltip / panel / tweak / inline menu) に `backdrop-filter` として通す。既存の `--ric-popup-blur` は `var(--ric-popup-blur, var(--ric-surface-blur, none))` の fallback 連鎖で温存。**入力欄・ボタン・表には blur を掛けない** (半透明のみ。`backdrop-filter` の GPU 負荷は要素数に比例 — App-D の 800 行テーブルで各セルにガラスは成立しない)
- **`prefers-reduced-transparency`**: テーマ変数は `applyTheme` が inline style で当てるので、スタイルシートの `@media` では上書きできない → `applyTheme` が呼び出し時点で `matchMedia` を見て glass 系だけ不透明の override を merge する (一発判定、追従したい consumer は `change` で再 apply。TUTORIAL に snippet)。Windows 11 自身が「透明効果を切る」設定を持つので、揃えておくのが筋
- **正直に書くこと**: 文字コントラストは背景次第で保証できない (最低不透明度 + ガラス縁の inset ハイライトで補う)。透明ウィンドウは見栄えのためのもので、アプリが自分の背景の面倒を見る
- **実装・検証結果 (2026-09-17)**: `tsc --noEmit` 0 エラー、unit 694/694 pass (`tests/ui/theme.test.ts` を 40→58 テストに拡張: 7 テーマの token 網羅・`--ric-surface-blur`/`--ric-popup-blur` 一致・5 テーマは `none` のまま・`prefers-reduced-transparency` mock 5 件・`createTheme('glass', {'--ric-color-bg':'transparent'})`・exportTheme 往復)、実ブラウザ新規 `tests/browser/uiGlassTheme.test.ts` 4/4 pass (dialog/popup/toast/tooltip/dropdown/panel の computed `backdropFilter` が glass で `blur(` を含み light で `none`、`.ric-input` は `backdrop-filter: none` かつ `rgba()` 背景、`--ric-color-bg: transparent` で computed background-color が `rgba(0, 0, 0, 0)`)、既存 browser 33 ファイル 155/155 pass (回帰なし)、`examples/glass.html` 追加 (壁紙は CSS のみ、外部アセット無し) を含め `npm run test:examples` 8 ページ全 OK。サイズ実測 (gzip): core `ricdom.iife.min.js` 4,877B (不変)、`ricdom-md-editor.iife.min.js` 4,566B (不変)、`ricdom-ui.iife.min.js` 25,637→26,164B (+527B、2 テーマ分の palette + backdrop-filter 8 箇所 + reduced-transparency ロジック)、`ricdom-ui.css` 6,917 → 6,966B (+49B)。README.md/README.ja.md のバイト上限 (5,300 / 6,300) は文言を削って収めた

## 35. 第 5 号 (App-C) の要望「軽い色付き Markdown 編集部品」→ `ricdom/md-editor` (2026-09-17、2.0.0-alpha.16)

- **要望**: `uiTextarea` と同じ props / DOM 挙動 (value / oninput / selectionStart / setSelectionRange / onpaste / ondrop / onscroll / scrollTop / onkeydown / ref / class / placeholder / spellcheck) を保ったまま、Markdown ソース自体に VS Code 風の色が付く部品。自前実装を IME (変換中の見え方) の理由で断念し、**「IME を面倒見る層はアプリごとではなく部品層に 1 つ」** = ricdom に依頼 (山崎の 5 アプリが v2 に乗るため 1 回作れば全部に効く)。断る場合の代案として TUTORIAL 1 節 or `uiTextarea` に鏡フックの提示あり
- **判断 (ユーザー決定、2026-09-17)**: 作る。置き場所は **別サブパス `ricdom/md-editor`** (ESM / CJS / IIFE `ricdomMdEditor` + dev IIFE)。ui バンドルに JS を足さない (「コアに機能を足さない」と同じ発想、使うアプリだけが読む)。CSS は「1 枚」の canon を守って `ricdom-ui.css` に同梱 (色トークン `--ric-md-*` 8 つは 5 テーマの palette に入るため、CSS を分けても palette は分けられない)。**代案の鏡フックは採らない** (「公式 workaround API」= canon 2 系統目)
- **形**: App-C 提案どおり「本物の `<textarea>` を文字透明・最前面、後ろに `aria-hidden` の鏡 `<pre>`」。鏡は `island: true` で ricdom の diff から外し、部品が DOM を直接管理する。**状態を持つ部品 `app.use(createMdEditor())`** (`createScrollPane` と同型) — 鏡の同期 (入力 / スクロール / サイズ変化 / render 後) の主体に DOM を掴む口が要るため。consumer の差分は「import 1 行」ではなく「use() 1 行 + 呼び先の置換」になる (返信に明記)。全 props は textarea 本体に落ちる (`app.refs.get(ref)` = textarea、`createFocusWhen` 無変更)。`highlight: 'none'` と 200,000 文字超 (`maxHighlightLength`) は **`uiTextarea(props)` の戻り値そのもの**を返す退路
- **設計原則 (SPEC FACT 化)**: ①**鏡では字幅を変える CSS を使わない** (color / background / text-decoration / text-shadow / opacity のみ)。`font-weight: bold` はプロポーショナルフォントで字送りが変わり、鏡だけ先に折り返す → App-C の「太字」要望は意図的に不採用、`**強調**` は `text-shadow` の疑似太字。②鏡は textarea の **computed font 系 (family / size / line-height / letter-spacing / tab-size / padding / border) を実測してコピー**する → consumer が textarea に当てた CSS (等幅指定等) が鏡に乗る。③幅は `clientWidth + border` (textarea のスクロールバー溝を除く)。④IME は凍結しない — Chromium は変換中も `input` を発火するので鏡は自然に追随、`compositionend` で念押し同期。⑤字句解析は行単位の純粋関数 `tokenizeMarkdown`、不変条件 `tokens.map(t=>t.text).join('') === src` (1 文字でも足りない/多いとキャレットと表示がずれる)
- **統括の独立検証で見つけた実装の穴 2 件 (エージェント報告は全 green だった)**: (a) **鏡の幅計算が `box-sizing: border-box` 前提**で、textarea が既定の `content-box` (`.ric-textarea` は border-box を指定していない) だと鏡の内容幅が padding 分広くなり折り返しがずれる (デモで scrollHeight 814 vs 793、矩形幅差 19px)。browser テストは通っていた = テキストが偶然ずれない長さで、矩形幅を assert していなかった → 鏡を常に border-box に固定 + スクロールバー有り・content-box / border-box 両方で矩形幅と scrollHeight を assert する形に強化。(b) **`oncompositionend` を `on*` prop で渡していたが Chromium に IDL 属性 `oncompositionend` は無い** (`'oncompositionend' in textarea` === false) → ricdom のプロパティ代入は expando を作るだけで発火しない dead code。IME テストが通っていたのは `input` 経路が同期していたから → `addEventListener` に変更、テストは「`input` 無しで `compositionend` だけ」で鏡が更新されることを見る形に。**教訓: 「テストが緑」は「観測が正しい」を意味しない。実ブラウザで rect の実数を見る**。**コアの FACT として追記**: `on*` は `el.onxxx = fn` のプロパティ代入なので、IDL ハンドラ属性を持たないイベント (composition*、カスタムイベント) には効かない → render 後に `addEventListener` (`app.refs` or use() 部品から)
- **サイズ**: コア 4,877B 不変、**ui IIFE 24,994 → 25,637B (+643B、CSS 文字列の同梱分。JS は 0 件を grep で確認。テンプレートリテラル内の CSS コメント 1 つで +280B 増えていたのを JS コメントに移して削減)**、ui.css gzip 6,629 → 6,917B、md-editor IIFE 4,535B (新規)。unit 673 / browser 148 / examples 7 ページ
- 受け入れは App-C の 7 条件 (変換中の行高・折り返し・カーソル不変 / selectionStart 挿入 / Ctrl+V・D&D / スクロール同期 / 5,000 行で遅れなし / テーマ追従 / 'none' で見分け不可) で consumer 側が数字で返す。再検討条件: 行番号・行単位の差分再解析 (数千行で遅れの実測報告が来たとき)、`@layer` (§34 と同じ)
- **追報 4 (2026-09-17、要望と同日に採用) で 7 条件すべて合格**: 差し替えは `uiTextarea({...})` → `md({...同じ props})` の 1 箇所 + `use()` 1 行、既存 e2e 97 件は 1 文字も直さず全緑 + 新規 5 件 (e2e 全量 102/102、unit 853)。**実機 (Windows 11 / Microsoft IME) で開発者本人が日本語を打って、変換中も確定後も行高・折り返し・カーソルが動かない**ことを確認。**177,160 文字 (5,000 行) で 1 打鍵の中央値 12.5ms / 最悪 17.3ms** (鏡の再構築込み) = 「打鍵ごとに O(文書長)」の心配は杞憂、`maxHighlightLength` 200,000 の既定は妥当。鏡の背景は App-C の入力欄背景がもともと `--ric-color-control` のエイリアスだったので一致、consumer の素の `textarea { background }` は `.ric-md-editor .ric-md-editor__input` (クラス 2 個) に詳細度で負けるので鏡が隠れる事故は起きない (読み込み順ではなく詳細度で守られている点を評価)。`--ric-md-*` の複製 0 箇所
- **提案 4 件 → alpha.17**: ①ラッパ `div.ric-md-editor` に consumer の class を付ける手段 (`class` は textarea に落ちるのが仕様どおりだが、flex アイテムとしての位置が textarea からラッパへ移るため、親いっぱいに広げる consumer は必ずラッパに CSS を当てる) → **`wrapperClass` / `wrapperStyle` prop** を追加、安定セレクタは `[data-ricdom-role="md-editor"]`。②ラッパの既定を `display: block` → **`flex; flex-direction: column`** (block だと `height: 100%` の textarea がベースライン分はみ出す。alpha.16 の唯一の consumer が App-C なので Changed として明記)。③SPEC の `'none'` FACT に「ラッパ前提の CSS は `'none'` でラッパごと消える (退路として正しい挙動、両モードで生きる CSS は textarea の `class` へ)」。④hljs 未読込で md-editor が警告しない件は同意のうえ、`uiMdPre` と併用時に「Preview は色付き、本文のフェンスだけ素」が silent に起きうる → 読み込み順の注意を SPEC に 1 文

## 34. パイロット第 5 号 (App-C) の追報 1・2 (alpha.8 / alpha.14 を main へ取り込み) からの確定事項 (2026-09-10、2.0.0-alpha.15)

- **報告**: 追報 1 (alpha.8、2026-09-06) は変化なし (unit 223 / e2e 39 全緑)。追報 2 (2026-09-10) は評価用 worktree (alpha.8) をレシピとして **main 系 (16 コミット先、パネル分割済み) に変換を新規適用し alpha.14 を取り込み** (45 ファイル +702/−648、`ctx:`→`children:` 147 箇所、`renderNow` 84 箇所)。**v1 時代の非公開プロパティ `_om` 直読みによるアコーディオン永続化の回避策を全削除し、controlled モード (`open` / `onToggle(id,next,nextMap)`) へ置換** (59 行 → 38 行、フェイルセーフごと不要に)。alpha.9〜14 のうち当たったのは `createScrollPane` の 200ms バックストップ (Electron 非表示中の自動追従、consumer 側の変更なしで恩恵) と `createFocusWhen` の disabled ガード (挙動不変)。起動〜操作でコンソール 0 件
- **実害 1: `<select>` の value が、options が後から増える描画で反映されない (build 経路と patch 経路の非対称)**。起動列「provider を state に入れて初回描画 (options 1 件) → 設定読み込み完了で `renderNow()` して options が増える」で `.provider-select` が先頭 option に戻る。統括の再現 (alpha.14 dist、jsdom): options 増加直後の value が `'default'`、次の render で正しくなる。**v1 コアも同じ順序 (統括が v0.4.5 で同条件を再現、value が `'default'`) だが、v1 `ui_select` が各 option に `selected: 1/0` を付けていたため consumer からは見えなかった**。v2 `uiSelect` が「コアが構築順を解決済み」と単純化した際、コアの対策は build 経路 (`buildDomNode` の子 append 後の再適用) にしか無かった = **§32 の監査 (inline style / 暗黙挙動のカタログ 18 行) では捕捉できない種類の移植時消失** (「DOM プロパティ適用と子 patch の順序」というコード上に文字として無い挙動)。**修正 (alpha.15)**: 再適用を `reapplySelectValue(el, normalized)` に括り出し、build 経路に加えて **patch 経路の両 call site (keyed / positional) で `patchChildren` の後に呼ぶ**。編集中ガード (§3.2) は select にも同様に効く (activeElement の間は当てない)。App-C の `key: options.join('|')` による再生成回避策は不要になる (SPEC §2.6 に FACT)
- **実害 2: snake_case のまま渡した props (`transform_image_src`、`on_resize_end`) が無言で無効になる**。UI 部品は未知の prop を rest スプレッドで要素に素通しする契約 (SPEC §10.5) のため、コアの `applyPlainAttr` が `String(fn)` を setAttribute するだけで、`console.error` も型エラーも出ない。App-C では e2e 1 本 (画像相対リンクの解決) が落ちて発覚。**判断**: App-C 提案の「既知フック名の snake_case 別名を dev で warn」は alias 一覧 = speculative な個別対応で、canon は 1 つの方針に反する。§29 の原則「実害が確定した時点で警告する」で見ると、**関数値が HTML 属性として意味を持つことは絶対に無い = `applyPlainAttr` に関数が届いた瞬間が実害確定**なので、そこ 1 箇所で汎用的に検知する (`/^on[a-z]/` に一致しない `on_xxx` も同じ場所に落ちるので同時に拾える)。dev で key 単位に 1 回 `console.warn`、**dev/prod ともに関数を stringify して属性に入れない** (壊れた属性値が DOM に残る方が有害)。SPEC §2.1 に FACT
- **DCE の規律 (実測)**: 警告本体を別の top-level 関数に切り出すと、呼び出し側が `bakedDevMode ?? isDevMode()` で消えても**関数宣言そのものが min に残った** (esbuild の tree-shaking は dead-branch 畳み込みの結果を再フィードしない)。→ **dev 専用の警告は分岐の中にインラインで書く** (重複 key 警告 #13 が最初から踏んでいなかった形)。`grep -c "received a function"` で min 0 / dev 1 を確認。コア min gzip 4,831 → **4,877B (+46B、天井 5,200B)**
- **据え置き**: (a) 編集中ガードでプログラム書き込みが textarea に出ない件は alpha.8 の FACT (フォーカス中は DOM が正) どおりで、App-C は `el.value` 明示書き込みを維持 — 変更なし。(b) ダークテーマで `<button>`/`<textarea>` がスクリーンショット上薄く見える件は computed 色が正しく実害未確認 (v2 の `.ric-button` / `.ric-input` は `appearance: none` 設定済みで、App-C の推定「appearance 未設定」とは異なる。v1 vendoring 時のスクリーンショットとの比較で v2 固有かが確定する)。(c) `request_body_focus` の二重 `renderNow()`: v2 の `createFocusWhen` は「fw() を呼んだ render の完了 (`nextRender`) 後に ref を探して focus する」設計なので 1 回で足りる見込み、単純化は consumer 判断
- **docs**: `V1_VS_V2.ja.md` の機械変換節と移行打診文 (罠 27) に「識別子だけでなく **部品に渡す props 名の snake_case → camelCase** (`transformText` / `transformImageSrc` / `onResizeEnd` / `onCollapseChange` / `defaultOpen` / `strokeWidth`) も変換対象」を追記。rest スプレッド契約の裏返しとして、綴り違いの props は dev の関数値警告以外では検知できない
- **追報 3 (2026-09-10、alpha.15 取り込み) で第 5 号は完了**: unit 374 / e2e 全量 65/65 (21 ファイル)、コンソール 0 件。`key` 回避策の撤去を「旧 dist で赤 → alpha.15 で緑」の両方向で確認 (consumer 側の取り込み手順として定着 = 「回避策撤去は旧 dist で赤を先に見る」)。`request_body_focus` の二重 `renderNow()` も 1 回に (e2e 緑)。ダークテーマの薄灰色は **v1 vendoring 最終コミットの worktree で同じ台本のスクリーンショットを撮って v1 でも v2 でも出ない = v2 固有ではないと確定**、クローズ
- **同じ比較で見つかった新規 1 件: CSS の読み込み順**。v1 の `css_for(...)` は注入する系統を選べたため、textarea/input/button/select の部品 CSS を要求していない App-C ではアプリ CSS と衝突する相手が無かった。v2 の 1 枚は常にそれらの基底 (`.ric-textarea { font-family: inherit }`、`.ric-select { width: 100% }` 等、詳細度 (0,1,0)) を含み、`<link>` を `styles.css` の後に置いていたため同じ詳細度のアプリ規則が後勝ちで潰れていた (等幅フォント・削除ボタンの赤・小ボタンの font-size など 15 箇所、v1 との比較で発覚)。対処は `<link>` をアプリ CSS の前へ (基底 → 上書き) + `.ric-select` の width だけ明示上書き。**判断: docs のみ** (TUTORIAL §4、SPEC FACT、V1_VS_V2、移行打診文 罠 29)。`injectStyles()` は `<head>` 末尾に足すので同じ罠を持つことも FACT に。**構造的な選択肢 = `ricdom-ui.css` 全体を `@layer ricdom {}` で包む** (レイヤ無しのアプリ CSS が順序・詳細度によらず必ず勝つ、alpha.8 の `:where()` と同じ思想)。ただし「ricdom の CSS が自分の CSS より強い」前提で書かれた consumer CSS の見た目が変わり得るため、**再検討条件: 読み込み順の衝突を 2 件目の consumer が踏んだとき、または beta 前の破壊的変更の棚卸し時**
- 第 5 号は 3 通で完了 (追報 2 = 実装 2 + docs 1、追報 3 = docs 1)。**パイロット 10 アプリで計 59 件**

## 33. 第 2 号 追報 7 (#15: alpha.9 以前の production IIFE が dev モードだったことの性能面の実害) (2026-09-09)

- **報告**: App-D (alpha.5 のまま評価中) が「他の画面から戻った直後に長時間、以後 1 分おきにホバーが効かない」を CPU プロファイル (500µs サンプリング) と `process` ダミー注入の A/B で機構特定: `isDevMode()` が `process` 無しの Electron renderer (`contextIsolation: true`、推奨設定) で dev 判定 → 入れ子読み取りごとに Proxy `get` + WeakMap → 800 銘柄のソートで **1〜1.8 秒の long task** (最小化 3 分で 123 件、復帰後 25 秒で 19 件)。ダミー注入で復帰後 0 件、プロファイル上位から `get@ricdom` が消える
- **事実関係**: この穴は §28 (alpha.10) で修正済み (`__RICDOM_DEV__` のビルド時定数、min から警告コードを DCE)。App-A が「min に警告文字列が残っている」と見つけた同じ穴だが、**性能面の実害を定量化したのは今回が初めて**。統括の再現 (alpha.14 dist、jsdom、4 万回の入れ子読み取り): min 9.5ms / dev IIFE 24.3ms (App-D の 3.4 / 7.6ms と同じ比)。production min は `process` 無しでも dev 判定にならないことを確認
- **統括の反省**: alpha.10 の告知は「警告文字列が残っていた」と書いただけで、「alpha.9 以前の min を使う IIFE consumer は全員、本番で dev モード = 入れ子読み取りが数倍重い」という影響範囲を伝えていなかった。→ 全パイロット向けに改めて告知 (`_announce_v2_alpha10_perf.md`)。**教訓: バグの修正告知には「誰が・どの条件で・どの実害を受けていたか」を書く。「何を直したか」だけでは consumer は自分事にできない**
- **SPEC に FACT**: dev ビルド (`.iife.js`、バンドラなしの ESM) は state の入れ子読み取りに Proxy コストが乗る (ホットループで数倍)。production には一切乗らない。性能計測は必ず min で。App-D の提案 2 (render 中の読み取りはラップしない等の dev 最適化) は、dev で操作不能になる実害報告が来たときに再検討
- App-D は alpha.5 → alpha.14 への更新 (9 段分) と `process` ダミーの撤去を依頼。`tickScanner` の Map 化 (比較ごとの `.find` → tick ごとの Map、v1 にも適用) は Proxy の有無に関係なく正しい改善
- **追報 8 (2026-09-09) で #15 完了・第 2 号は 17 件すべてクローズ (回避策ゼロ)**: alpha.14 取り込み + `process` ダミー撤去で、`typeof process` が undefined のまま復帰後 30 秒の long task **0 件** (alpha.5 シム無しは 19 件 / 5,235ms)、最小化 60 秒は 27 件 / 4,846ms → 7 件 / 466ms。production min に `typeof process` 0 件を consumer 側でも確認。**alpha.6〜14 の 9 段分をまとめて取り込んでも追随のコード変更はゼロ** (`:where()` の詳細度 0 でアプリ CSS が勝つ / 初期フォーカス順は「既に内側にあれば尊重」が先に効く / light dismiss は明示 `close()` と非競合 / `triggerVariant` は自前トリガーのため影響なし) — 互換性の維持が実証された。E2E 10/10 × 3 連続、unit 145
- consumer 側の教訓: 固定 300ms 待ちの E2E がフェードアウトと競合して flake → 状態ポーリングに (「落ち着いた後で assert する」の consumer 側の実例)

## 32. v1 inline style / 暗黙挙動 / 正式 API の一括パリティ監査 (2026-09-07、ユーザー指示)

- **動機**: パイロット 10 アプリの実バグの半数以上 (dialog/popup の z-index、dropdown の `position: fixed`、page の bg/fg/font-size、`gap` prop、`variant: 'link'`、`create_density` / `create_font_size`) が「v1 の inline style・暗黙挙動・正式 API を v2 の CSS クラス・props に移植したときの取りこぼし」という同じ型だった。個別対応を重ねてきたが系統的な監査をしていなかった (統括の見落とし) → 残りを consumer に踏ませる前に洗う
- **方法**: 読み取り専用の Sonnet 3 系統を並列 (A: control / layout / text 約 1,300 行、B: popup / composite 約 2,300 行、C: テーマ・コア + 公開 export 突合 + `--ric-*` 24 トークン突合 + 5 テーマのパレット値突合、約 1,900 行)。各項目を v1 `file:line` → v2 `file:line` で突き合わせ、判定 (同等 / 意図的・docs あり / 意図的・docs なし / 欠落 / 要確認)。alpha.1〜13 で対応済みは除外。結果は `docs/V1_PARITY_AUDIT.ja.md` (内部記録) に集約
- **結果**: **欠落 6 / 意図的・docs なし 4 / 要確認 14**。**既知パターン (z-index / position / 塗り / prop 消失 / variant 消失) の再発はゼロ** — パイロット報告で塞いだものが全部だった。パレット 5 種・トークン 24 種は名前・値とも完全一致、コアの契約 (diff / スケジューラ / FORCE_REAPPLY / key / 編集中ガード) は FACT 化済みで挙動一致
- **統括の振り分け** (詳細は V1_PARITY_AUDIT の表 1〜18): **復活・修正 (alpha.14 候補、ユーザー確認後)** = `bindRadiobutton` / `bindColor` (実装ごと不在)、`exportSettings` (density / fontSize の読み戻し)、`version` export (core / ui)、`createDialog` の `triggerVariant`、`createFocusWhen` の `!el.disabled` ガード、`uiInput.maxlength` の型、hljs 未読込 warn の console ガード、`toast.ts` のコメント誤り。**現状維持 + docs 明記 (再検討条件つき)** = dropdown label トリガーの `width: auto` (v1 `100%`。3 パイロットが auto で確認済み)、`watch_outside_click` 廃止 (v1 でも 5 行、代替 1 行を明記)、`create_ui_panel` 廃止 (`uiPanel` + `applyTheme` の島)、`ric-theme-change` 非同期、`class` の Record 形、containing block 探索の簡略化、tweak folder の `<details>` → `hidden` (条件: find-in-page の要望 → `hidden="until-found"`)、`bind_tabs` 廃止
- **原則の再確認**: 「v1 で正式だった prop / API は復活が原則」(§20) は、rest スプレッドで黙って崩れるものに限らず、import で落ちるものにも適用する (気づけるからよいのではなく、移行コストの問題)。ただし v1 でも数行の汎用ヘルパー (`watch_outside_click`) は代替を明記して廃止でよい
- **次回同種の監査をする条件**: v2 の破壊的変更、または v1 に新 API が入ったとき
- **alpha.14 で実装 (2026-09-07、ユーザー決定「8 件すべて + docs 9 件」)**: `bindRadiobutton` / `bindColor` (v1 と同じ契約、`name` は key 既定で `options.name` で上書き可) / `exportSettings(el)` (`{ theme, density, fontSize }`、`exportTheme` と分類整合、round-trip テスト) / `version` (core・ui、tsup define で package.json から注入、IIFE からも読める。コア +28B → 4,831B) / `createDialog` の `triggerVariant` / `createFocusWhen` の `!el.disabled` / `uiInput.maxlength` 型 / hljs warn の console ガード / toast コメント修正。docs 9 件は V1_VS_V2 / SPEC に反映。unit 606 / browser 139
- **判断: `triggerVariant` の既定は v1 と同じ `primary`** にした。alpha.0〜13 の v2 は v1 由来の `trigger_variant` キーが dead code (API_AUDIT §1 で削除済み) で plain だったため、alpha 利用者には見た目が変わる Changed になる。それでも「v1 の正式挙動は復活が原則」(§20) を優先し、偶然の alpha の見た目を凍結しない。CHANGELOG と移行プロンプトに「plain に戻すには `triggerVariant: 'default'`」を明記
- `on*` の `null` / `undefined` (#16) は v1 と v2 で**完全一致** (build: undefined は無視・null は代入 / patch: 関数以外は前のハンドラを null に) — 差は無かった。SPEC に FACT 化

## 31. alpha.11 の regression (spread による dev Proxy の state 混入) と配布・ライセンスの確定事項 (2026-09-07、2.0.0-alpha.13)

- **regression の内容**: alpha.11 で 1 段目の配列も dev の deep-warn Proxy で包んだ結果、canon の `app.pages = [...app.pages]` が **Proxy 化された要素を新配列に写し、root の set で生 state に Proxy が混入**。以後 `pages[0]` は「Proxy の Proxy」(キャッシュが生 object キーなのでミス)、mutating メソッドの `apply` 先が内側 Proxy になり内部 set が pending に積まれて `push()` で 3 件、spread のたびに 1 枚増え、`structuredClone(state)` が **state 自体**で DataCloneError。production では起きない = dev/prod で state の中身が違う。canon を使う consumer 全員が踏む経路
- **発見の経緯 (統括の反省)**: App-A が「push で 3 件」を報告 → 統括は CJS+jsdom / dev IIFE+jsdom / dev IIFE+実 Chromium の 3 経路で「1 件」を確認し、方針 (再現できないものに対症療法を入れない) に従って再現条件の提示を依頼 → App-A が差分実験 (A: push のみ = 1 / B: 直前に canon の spread = 3) で真因を特定。**統括の 3 経路はすべて「spread を通さない」A で、条件の探索が狭かった**。方針自体は維持するが、「再現しない」と返す前に consumer の実コードパス (canon を含む) を 1 度は通す
- **修正 (App-A の案 1 + 2 を両方)**: (1) `Proxy → raw` の WeakMap で `wrapDeepWarn` / `wrapChild` を冪等に (キャッシュのキーは常に raw、mutating メソッドの `apply` も raw に) (2) root / 1 段目 / deep の set で代入値を**再帰的に unwrap** (plain object / 配列のみ再帰、Date/Map/DOM ノード/class instance は raw 化のみ、循環は WeakSet、変更が無ければ同じ参照 = 不要コピーなし)。**不変条件を FACT に: dev でも生 state に Proxy は入らない (dev と production で state の中身は同一)。読んだ値が dev で Proxy になるのは従来どおり、書き戻せば生に戻る**
- **サイズ規律の実務**: production 分岐を修正前とソース行単位で同一に保たないと、`let raw = val; if (dev) …` の残骸 (宣言) が DCE 後に残って gzip が増える → dev/production の小さな分岐を共有せず複製する形に。コア min 4,801 → 4,803B (+2B は minifier の識別子割当のノイズ、min に dev シンボル無し)、dev IIFE 8,668B。red-first: 3→1 / `isProxy` true→false / DataCloneError→ok を統括も独立に再現。unit 582 / browser 139
- **alpha ごとの annotated tag `v2.0.0-alpha.N` (ユーザー決定)**: alpha.0〜12 を「その alpha を閉じる § コミット = consumer に告知した hash」に遡って付与 (version bump 基準にしなかったのは、bump が各 alpha の最後の docs コミットで行われるため、bump 基準だと次の alpha の実装コミットが前の alpha 側に混ざるから)。alpha.1 は package.json の bump が漏れていた (tag メッセージに注記)。**以後は § コミット直後に tag、bump 確認を運用に追加**。README の Status 節と移行プロンプトに案内
- **ricdom-lz を MIT の別リポジトリに (ユーザー決定)**: App-A の「v2 (MIT) + app + v1 由来の展開 wrapper (PolyForm) の混在で、wrapper の数十行だけが PolyForm を引きずる」相談が起点。v1 `scripts/lz.js` は自作 LZSS (他者コードの派生ではない) なので再許諾に障害なし → `miyoshi-tec/ricdom-lz` (private、`e684895`)。アルゴリズム・出力形式は不変 (v1 v0.4.5 の `RicDOM.lz.min.js` と byte 一致の回帰テスト 48 件)、v1 側のコピーは PolyForm のまま。v2 本体に LZ を含めない方針 (§13) は維持し、README から「意図的に同梱しない、ricdom-lz を使う」でリンク。副産物: Windows の `core.autocrlf=true` では LZ 成果物内の意図的な生 LF が作業ツリー上で CRLF 化され壊れる (git blob は正しい) → ricdom-lz は fixtures を `.gitattributes -text` に
- **パイロット 10 アプリ・13 consumer で計 56 件** (alpha.13 = regression 1)
- **第 9 号 (App-A) 完全クローズ (2026-09-07)**: alpha.13 で再現 4 指標 (B 3→1 / structuredClone ok / isProxy false / spread 3 回で warn 0) すべて解消、906/906・warn 0・error 0。ricdom-lz も実入力 3 本 (core / ui / app.js) で v1 コピーと sha256 一致を確認し vendoring で差し替え。consumer 側の教訓「再現できないと返されたら環境差ではなく条件差を疑う」は統括側の教訓と対。次は beta で pin 固定

## 30. パイロット移行第 10 号 (App-F、App-B 派生 Electron) + 第 9 号の alpha.11 結果 からの確定事項 (2026-09-07、2.0.0-alpha.12)

- **第 10 号 (App-F)**: 打診一覧外から自発参加 (13 番目の consumer)。v1 v0.4.5 → alpha.9、「移行できた」(E2E 62/62、機械変換 253 箇所を 7 ファイル明示列挙)。**v2 で構造的に消えた自前コード 2 点**: number 入力の編集中ガード 40 行 + 回帰 e2e (コアの規則で代替できることをガードを外して実証) / CSP の `script-src 'unsafe-eval'` (LZ 版を本体から外した効果、Electron の Insecure CSP 警告も消滅)。「`children` 省略 = 空要素」は SVG の葉要素 (line/circle/path) にちょうどよく island 不要 — 罠 2 の設計判断が SVG 用途では利点になる実例
- **popup / dropdown の外側クリックを light dismiss に** (HTML `popover="auto"` と同じ: 外側の pointerdown で閉じ、そのクリックは下の要素に届く)。v1 も overlay で吸っていたので **v1 パリティではなく設計変更**。理由: 「dropdown を開いたまま別のボタンを押す」E2E が Playwright の actionability 待ちで 30 秒 timeout、実ユーザーも 1 回目のクリックが閉じるだけになる (App-F で実測、他アプリの E2E でも同型が出るはず)。overlay 要素は role 用に残し `pointer-events: none`、document の capture `pointerdown` で外側判定 (トリガー上は既存の toggle に任せ二重 close を防ぐ、`openAt` 経路も同じ)。外側 dismiss は `doClose()` (フォーカス復帰なし = popover の semantics)、Esc / トリガー / 項目活性化は従来どおり復帰あり。dialog の overlay はモーダル backdrop として据え置き。red-first: 9 件中 7 件が修正前に Playwright timeout (`subtree intercepts pointer events`) で赤
- **`DropdownProps.label` を `RicNode | RicNode[]` に** (実装は元から描けていた、型だけの穴。`PopupTriggerObject.label` と揃えた)。「popup は trigger の中、dropdown は top-level」の非対称は据え置きだが、型の幅の違いは解消
- **upstream から vendoring した vdom 生成器** (App-B の dxf-to-svg が v1 形 `{ tag, ctx }` を返す) は罠 13 の新しい実例 → 境界 1 箇所で `ctx`→`children` を再帰変換、upstream が v2 に移った時点で外す。App-B 派生アプリはすべて同型。置換スクリプトは件数を出力して確認 (heredoc で `\b` のエスケープが剥がれ無音で 0 件になった実例)
- **配布の穴 (ユーザー判断待ち)**: `dist/` が gitignore で、alpha 期間は fetch ベースの pin ができない (App-F は clone → `npm ci` → build の 1〜2 分の sync に書き換え)。選択肢: alpha ごとの annotated tag / release asset に dist を添付 / 早期 npm publish
- **リポジトリ改名の副作用**: 旧名 `miyoshi-tec/RicDOM` は v2 の `ricdom` に解決される (大文字小文字非区別) → v1 の sync が v2 リポジトリに v0.4.x を探しに行き**無音で 404**。v0.4.5 告知と移行プロンプトに明記。v0.4.4 の告知では「旧名が v2 に取られる」まで書いていなかった
- **第 9 号の alpha.11 結果**: dev IIFE で 906 check → **warn 2 件 = 本物 (テストハーネスの後始末の深い代入 2 path)、canon 由来 0 件** (`mutate()` 数百回で 0)。遅延判定方式が意図どおり働いた証拠。修正後 906/906・warn 0。App-A の canon 運用 (CLAUDE.md で規約化) が v1 時代から本体に発火忘れを作っていなかったことも判明
- **再現しない報告の扱い**: App-A の「`push()` 1 回で warn 3 件」は、統括が `7fcaf39` の dist で CJS+jsdom / dev IIFE+jsdom / dev IIFE+実 Chromium の 3 経路で試して**すべて 1 件**。方針どおり推測でガードを入れず、再現ページと取り込み commit の提示を依頼。文言の残り (「mutating メソッドは検知対象外です」= alpha.10 以前の残骸) と「どのトップレベル代入でも pending は破棄 (path は見ない)」の FACT は再現済みなので alpha.12 に含めた
- コア 4,801B (不変)、ui 25,049B (+574B、light dismiss)。unit 573 / browser 139。**パイロット 10 アプリ・13 consumer で計 55 件** (第 10 号 = 変更 1 + 型 1 + docs 3 + 配布/告知 1、第 9 号追報 = 文言 1 + FACT 1)
- **追検証 (2026-09-07、alpha.12) で第 10 号は完了**: Escape の回避策を外しても light dismiss 経路が 1 クリックで通る (E2E 62/62)、`label` に palette アイコンが型どおりに戻る、dev IIFE で ricdom 由来の警告 0。回避策ゼロ (`v1_to_v2()` は App-B が v2 に移るまで維持する upstream 依存の吸収)。提案の「TUTORIAL §1 に dev / min の使い分け」を反映 (移行プロンプト B-5 の 1 行では見落とされる位置だった)。App-F は shallow copy 差し替えの規律で書いていたため alpha.11 の警告も 0 — 「発火忘れだけを鳴らす」設計と整合

## 29. パイロット第 9 号の追報 (配列経由の深い代入 / 発火忘れ判定) からの確定事項 (2026-09-07、2.0.0-alpha.11)

- **第 9 号完了**: alpha.10 で回避策 3 つ (`globalize()` / CSS マーカー / `theme_vars_of()`) を撤去し 906/906・console 0、**v2 の非公開実装に依存する箇所ゼロ**。`spacious` は v1 時点のバグとして `tight` に (v1 本番にも)
- **配列経由の深い代入が dev 警告の死角だった**: `wrapDeepWarn` が配列を素通し (`if (Array.isArray(value)) return value`) するため、`app.pages[0].page.width = 1` のような**リスト状 state 経由の代入はどの深さでも warn 0**。SPEC の「Arrays are never wrapped … not warned about」は実装と一致していたが、「再描画の追跡対象外」と「警告もされない」を一文にまとめたことで、consumer が最も深い代入をやりがちな形が丸ごと死角に。App-A の 880 check を dev で通しても warn 0 だったのはこのため。**dev 限定で配列も警告 Proxy で包む** (要素 get で object を包む、要素代入・`length`・mutating メソッドを記録。mutating メソッドは 1 回で 1 件、target に直接 apply して set トラップの多重発火を避ける)。再描画の追跡 (`isTrackableObject` の配列除外、差し替え canon) は不変
- **push 前の設計指摘 (App-A 2 通目) で判定方式を変更**: v1 の canon「その場で深く書いてから `handle.pages = [...handle.pages]` / `handle.render_tick++` で発火」(v1 docs 自身が推奨、App-A は 22 + 29 箇所) では、代入時 warn は canon 準拠でも必ず鳴り本物が埋もれる。→ **深い代入は pending に記録するだけ、同じ同期タスク内にトップレベル代入 / 1 段目 tracked 代入 / `renderNow()` があれば破棄、microtask の時点で残っていたものだけ path ごとに 1 回 warn**。render は木全体を再読するので「深く書いてから発火」は正しく写る = 無警告が正しい。**深い代入 → `await` → 差し替え は鳴る** (await の間 UI が古い実害の検出、FACT)。`renderNow()` は Proxy を経由しないため `app.ts` から pending 破棄を呼ぶ (production min に `.pending` プロパティ名 1 語だけ残る = `isDevMode` 単体と同じ扱いの小さな例外)
- **red-first**: canon 4 パターン ((a) 深く書いて spread / (b) push + 無関係な `++` / (c) 複数書いて spread / (d) 深く書いて renderNow) は代入時 warn 版 (99dd2d7) で 1〜2 回鳴り、遅延版で 0。統括も dist の CJS で独立に再現
- **設計原則として記録**: dev 警告は「規則に反した瞬間」ではなく「**実害が確定した時点**」で出す。警告の目的は canon の強制ではなく silent failure の可視化なので、v1 の正当なスタイルを鳴らすのは目的に反する。production は `__RICDOM_DEV__=false` で全コード DCE (min に `microtask` 等の文字列なし)
- 前の実装者が途中で停止 (600 秒無応答) → 未コミット差分を別の実装者が引き継いで完成。「esbuild が畳めない三項演算子」は独立 repro では畳めていた (慣習統一のため if/else に変更、サイズ不変)
- コア min gzip 4,767 → **4,801B** (+34B、`renderNow()` からの破棄経路)、dev IIFE 8,275B。unit 572 / browser 130。**パイロット 9 アプリで計 49 件**。App-A に alpha.11 dev IIFE での warn 件数 (= v1 時代から潜んでいた発火忘れの数) の報告を依頼

## 28. パイロット移行第 9 号 (App-A = RicUI デザイナ、単一 HTML 配布) からの確定事項 (2026-09-06、2.0.0-alpha.10)

- **移行実績**: v1 v0.4.5 → v2 alpha.9、5,647 行 + 906 check、**v2 のバグ 0 件**。自作トークナイザで識別子のみ 166 箇所を機械変換 (コメント・文字列・正規表現リテラルを保護)。統括者による独立検収記録 (技術的主張 6 件を dist で裏取り) 付き — パイロット報告の品質基準として参照する
- **`spacious` は v1 でも無効値**: consumer は「v1→v2 の仕様差」と報告したが、v1 `ric_ui/context.js` の density も `comfortable / compact / tight`。v1 の頃から黙ってフォールバックしており、v2 の warn (alpha.7) が炙り出した (第 4 号の `density: 'md'` と同型、2 件目)。返信で訂正。**教訓: consumer の「v1 ではこうだった」も v1 ソースで裏取りする**
- **`createDensity` / `createFontSize` 復活** (v1 `create_density` / `create_font_size`、値を返す純粋関数。§20 の原則)。consumer は detached div に applyTheme して変数を読み戻す、非公開の変数命名に依存した回避策を書いていた (alpha.46 で削除、alpha.55 で density・fontSize の指定も削除。§87)
- **IIFE は末尾で `globalThis.ricdom` / `globalThis.ricdomUI` に明示代入**: esbuild の bare `var ricdom=` は、関数スコープで eval するローダ (v1 の LZ 自己展開) では global に立たない。footer で +13B
- **CSS 読込検知は `document.styleSheets` 走査に**: `<link href$=…>` と injectStyles のマーカーだけでは、生 CSS を `<style>` にインラインする単一ファイル配布で false positive。「規則が実在するか」を見る
- **dev / production の IIFE を 2 本に** (`.iife.js` = 警告あり・非 minify、`.iife.min.js` = production)。React の development/production と同じ形。README に 1 行
- **重大な副産物 (実装中に発見): production の `.iife.min.js` でも dev 警告が生きていた**。`isDevMode()` の `typeof process === 'undefined'` 節が define で畳めず、`process` の無いブラウザでは production でも true → 警告コード・文字列が出荷 min に残って実行されていた (SPEC の「DCE される」は事実に反していた)。App-A の「min では警告が出ない」という観察はむしろ逆で、**別の理由 (再確認を依頼)**。修正: `__RICDOM_DEV__` をビルド時定数 (`declare const` + tsup define: min=false / dev=true / ESM・CJS は未定義でバンドラの NODE_ENV に委ねる)、`bakedDevMode` をファイル先頭の top-level const にし、**呼び出し側で `(bakedDevMode ?? isDevMode()) && …` の左オペランド**に置く (esbuild は関数の定数戻り値を呼び出し境界を越えて畳まない / `&&` の右側の定数も畳まない / `bakedDevMode` をオブジェクトリテラルの後ろに置くとインライン化されない / 判定は warn を含む関数の先頭で早期 return しないと tree shaking で宣言が残る — いずれも esbuild 直叩きの二分探索で実測)。**コア gzip 5,182B → 4,768B (−414B)**、ui min 24,970B → 24,472B。**天井 5,200B に対し 432B の余裕が戻った** (「コアに機能を足さない」方針は継続)
- UI 側 `pureHelpers.ts` の `isDevMode` 複製も同じ穴 → 同じ方式で修正 (`83dd05d`)。**この修正は統括の Agent と、統括が spawn した提案タスクを起動した別セッションとが同一ツリーで並行して行い、別セッション側が採用された** (Agent 側の CHANGELOG 記述「ui 固有の変更は不要」は事実誤認で、別セッションが二分探索で反証)。教訓: 同一ツリーでの並行編集は避ける。提案タスクは Agent 委任と二重にしない
- **良かった点 (据え置き)**: `use()` の failure mode / `renderPortal()` を core が呼ぶ設計 (portal は消えないが内容は毎 render) / splitter の `side`/`main` ラッパー廃止 / dialog a11y / applyTheme の warn / クラス名・role 値の据え置き
- コア 4,768B、ui 24,472B、css 6,300B。unit 550 / browser 126。**パイロット 9 アプリで計 47 件** (第 9 号 = 復活 1 + 配布 3 + isDevMode 2 + docs 1、うち v2 の実バグは isDevMode の 2 件)

## 27. パイロット移行第 8 号 (App-E、Electron classic script + contextIsolation) からの確定事項 (2026-09-06、2.0.0-alpha.9)

- **移行実績**: v1 v0.4.2 → v2 alpha.8、「移行できた」。E2E 24/24、機械変換 220 箇所 + 手作業 10 点、約 2 時間 (うち移行 40 分、残りは切り分け)。IIFE グローバル (`ricdom` / `ricdomUI`) が classic script + contextIsolation 構成の唯一の導線 — **据え置き対象**。v1 と v2 のスクリーンショット並列比較、v1 develop を同条件で走らせる対照実験、`ricdom-ui.css` を grep しての原因特定 (5 分) — 外部 CSS 1 枚と role レジストリを選んだ理由がそのまま効いた
- **z-index が CSS クラス化で落ちていた**: v1 は dialog overlay/本体 `zIndex: 500/501`、popup `401` を inline で持っていたが、v2 の CSS 化で dialog / popup / dropdown の分だけ落ち (toast 600 / tooltip 401 は残っていた)、`.ric-splitter__divider { z-index: 1 }` がモーダルを貫通した。CSS クラスに v1 と同じ値を復元 (序列 toast 600 > dialog 501 > popup/dropdown/tooltip 401)。「portal に stacking context」案は `portalTo` で外部要素を使う consumer に効かないので不採用。**教訓: inline style → CSS クラスの移植は、値だけでなく「inline で持っていた理由 (stacking)」ごと移す。Phase 2 の移植レビューで見落とした**
- **テスト設計の罠 (実装中に発見)**: dialog は開くと portal の兄弟を `inert` にし、`inert` 要素は `elementFromPoint()` のヒットテストから外れる → splitter を兄弟に置いた素朴な構成では **z-index 未修正でも緑になる偽陽性**。`portalTo` で portal を splitter の main 内に置いて初めて赤/緑を正しく判定できた。「観測結果を assert する」テストでも、観測手段そのものが仕様 (inert) に影響される場合がある — テストが赤になることの確認 (red-first) を必須にしている理由
- **dialog の既定初期フォーカス順を「本文 → フッター → ✕ → root」に変更** (App-E #4、App-D も同じ経験で 2 件目)。DOM 順で最初 = ヘッダの ✕ にリングが付き、スクリーンリーダーが「閉じる」を最初に読んでいた。`[autofocus]` 最優先と「既に内側にあれば奪わない」ガードは維持。**`initialFocus` prop は引き続き作らない** (§21)。見た目が変わるので CHANGELOG は Changed
- **`createScrollPane` の追従に rAF + 200ms バックストップ** (コアのスケジューラと同じ二重化、UI 側にローカル実装 — 状態が pane ごと)。v1 と同じ rAF のみだった
- **純粋関数部品の Props 型に `style?: StyleValue` を明示** (10 部品)。rest 透過で動いてはいたが型に無かった
- **docs**: `createApp` の同期初回描画と TDZ (render が参照する `const` より後に書く、v1 の `handle.render = render` 後付けと同じ理由) / **Electron の隠れウィンドウは rAF 停止 + setTimeout ≈1s 間引き** (コアの backstop も間引かれる、v1 と同じ、E2E は `backgroundThrottling: false`) を SPEC §7 脚注に
- 出荷 CSS に長い説明コメントを入れると css gzip が肥大する (+850B) → 説明は TS 側の `//` に、出荷 CSS は 1 行コメントまで
- コア未変更 (gzip 5,169B)、ui 24,726B、css 6,288B。unit 540 / browser 113。**パイロット 8 アプリで計 41 件** (第 8 号 = バグ 1 + 変更 1 + 追加 2 + docs 2)
- **追検証 (2026-09-06、alpha.9) で第 8 号は完了**: z-index 回避策撤去で貫通なし、3 ダイアログの初期フォーカスが本文/フッターへ (E2E 30/30、alpha.8 の dist で 5 件赤 → alpha.9 で緑)。回避策ゼロ
- **App-E も同じ `elementFromPoint` の偽陽性を踏み `capturePage` のピクセル比較へ切り替えていた**。v2 側の `portalTo` 回避は「CSS 規則」は検証するが「App-E 型の構造 (splitter = portal の兄弟)」を検証しない、という指摘を受け、**兄弟構造のまま dialog を開き、判定直前にテスト側で兄弟の `inert` を外してから `elementFromPoint` する変種**を追加 (`inert` はヒットテストにだけ効き描画順には影響しない)。修正前 CSS で赤、`inert` を外さない素朴版は修正前でも緑 = 偽陽性、を両方固定。browser 114
- **初期フォーカス変更 × 編集中ガードの組み合わせ** (App-E B): 本文先頭が textarea/input の dialog は開いた直後からガードが効く。E2E の JS `.click()` はフォーカスを移さないので「state から本文を書き戻す」ボタンが無反映になる → `focus()` → `click()`。仕様どおりの帰結だが alpha.9 で新しく生まれた組み合わせなので SPEC / TUTORIAL / V1_VS_V2 / 移行プロンプトに FACT 化

## 26. パイロット移行第 5〜7 号 (App-C / App-B / App-I、Electron 3 アプリ同時) からの確定事項 (2026-09-06、2.0.0-alpha.8)

- **移行実績**: v1 v0.4.5 → v2 alpha.7、3 アプリとも「移行できた」。unit + e2e (スナップショット含む) が v1 と同数で全緑 (App-I 361+27 / App-B 392+116 / App-C 223+39)。推奨手順 0 (v1 依存を 1 ファイルに寄せる) は打診より前に自発的に完了しており、v2 化は「アダプタ 1 本 + 機械変換 1 種類」。**アダプタ先行の有効性を第 3〜7 号の 5 アプリで確認**
- **既定塗りの詳細度は 0 でなければならない**: `[data-ricdom-theme]` (0,1,0) は consumer の要素セレクタ `body { background }` (0,0,1) より高く、App-I のアプリテーマを黙って上書きしていた (theme e2e が `rgb(51,51,51)` vs `rgb(30,30,30)` で検出)。§21 で「属性セレクタ 1 つなので詳細度は低く上書きできる」と書いたのは**統括の事実誤認**。`THEME_PAINT_CSS` と `SCROLLBAR_CSS` のセレクタを `:where([data-ricdom-theme])` で包んで詳細度 0 に。**原則: ライブラリの「既定」は consumer のどんな規則にも負けることをコードで保証する** (`:where`)。`portal:empty` は既定塗りではないので対象外
- **二段階配線 (v1 の handle 生成 → 配線 → render 後付け)**: 「render 未指定なら初回描画をスキップする lenient モード」の提案は**見送り** — canon は既存の 2 つ: `options.setup`、または `createApp(target, state, () => null)` で作ってから `app.render = fn` を代入 (許可された再代入、同期描画。v1 の `shared_proxy.render` 踏襲、SPEC に一言しか無かった穴)。コアに 2 つ目の起動モードを足さない。再検討の条件: 上の 2 つでほどけない循環参照の実例
- **編集中ガード (コア規則) の帰結を FACT 化**: フォーカスを保ったままのプログラム的挿入 (貼り付けで Markdown 差し込み、DnD) は要素に対して行い (`setRangeText` / `value` + selection)、同じ値を state に写す。フォーカス中は DOM が正。ガードにより次の render は上書きしない。規則は変えない
- **`data-ricdom-role` の棚卸し**: `dialog-title` (報告) に加え `popup-trigger` / `tooltip-trigger` / `toast-msg` / `tweak-title`、dialog の自前トリガーに `button`。tweak の行ラベル等の反復装飾 span は付けない (行に `data-ricdom-tweak-key` / folder role の固有フックが既にある)。方針: **consumer が CSS / E2E で掴みたくなる構造要素にはすべて role、装飾 span には付けない**
- **`uiButton` の `variant: 'link'` 復活** (§20 の原則。v1 の正式 variant、テキスト風ボタン)。alpha.7 以前で `ghost` + 自前 class に逃げた consumer は撤去可
- docs: `children` 省略 = 空要素の grep 指針 (`ref` だけの要素、innerHTML 注入 host → `island: true`)、`tag` 必須 (v1 暗黙 div の機械変換パス) を V1_VS_V2 / TUTORIAL に
- **良かった点 (据え置き)**: page の 3 分解で App-I の css_for 島ハックが消滅 / `use()` 忘れの即時 error / descriptor と dialog クラスの 1:1 互換で見た目回帰ゼロ / `.d.ts` が prop 名ミスを事前に止めた / `createFocusWhen` の ref 名設計
- コア未変更 (gzip 5,169B)、ui 24,509B、css 6,230B。unit 538 / browser 107。**パイロット 7 アプリで計 35 件** (第 5〜7 号 = 実装 3 + docs 4)。次のパイロット指名は規模順 App-C → App-B → App-I で受けられる旨の申し出あり

## 25. パイロット移行第 4 号 (App-J 設計ツール v8、classic script) からの確定事項 (2026-09-05、2.0.0-alpha.7)

- **移行実績**: v1 v0.3.37 → v2 alpha.5、**部分的** (1 機能のみ不可 = accordion を外から閉じる)。ricdom は右ペイン 1 木 (アコーディオン 5 節 + 表 2 + 散布図 SVG、部品呼び出し 251 箇所、9 部品のみ、portal 系不使用)。**アダプタ 1 ファイルが先にあった**ため機械変換は `ctx`→`children` 1 種類 295 箇所、呼び出し側は 1 文字も変えず。差分全行を逆変換して突合 (不一致 0)。テスト 1,654 件・全スイート 277 秒
- **`createAccordion` に controlled モード** (`open: Record<id, bool>` + `onToggle(id, nextOpen, nextMap)`)。**`setOpen()` は作らない** — 外部制御の canon は controlled 1 つ、`createTabs` (`active` + `onChange`) と一貫。`nextMap` は「uncontrolled ならこうなっていた」次状態 (`multi: false` なら現在の items 全 id から作った他閉じ map) で、consumer は代入するだけ。controlled + `onToggle` 未指定はクリックで何も起きない (tabs と同規則)。`isOpen(id)` は両モードで有効。v1 の `_om` 私的プロパティ直接操作の公式代替
- **`applyTheme` の無効な theme / density / fontSize を dev で `console.warn`** (有効値一覧 + 使う既定値)。挙動 (既定へのフォールバック) は変えない。consumer が `density: 'md'` (無効) を v1 から気づかず持ち越していた実例。dev ゲートは UI 側の `isDevMode` (コアへの実行時依存ゼロは維持) (alpha.55 で density・fontSize は無くなり、渡すと知らない指定として知らせる。§87)
- **移行ガイドの穴 (docs)**: (1) 対応表の `app.use()` セルに `setup` が無く、表どおりに書くと初回 render で未登録 error を必ず 1 回踏む → setup を明記し、v1 の state キー ↔ setup 内 use の 1 対 1 例を追加。**仕組み (未登録 = error + 未描画) は consumer も「絶対に残して」と評価、変えない** (2) `applyTheme` が塗るのは bg / fg / font-size のみ、`padding` / `overflow` / `box-sizing` は塗らない (テーマ要素 = ページ全体とは限らない) → 補償 CSS のスニペット (3) スクロールバー: 既定値は v1 v0.4.2 以降と同一、変わったのはスコープ。ただし v0.3.x からの移行者には既定値も変わって見える (v0.3.x は常時透明・hover でアクセント) と両方書く (4) 機械変換の取りこぼし 2 形 (ES2015 短縮記法 `{ …, ctx }` と後付け代入 `node.ctx =`、壊れ方は静か) と「`ctx` を使うが ricdom の木ではない vnode 層」の併存 → リポジトリ全体に変換をかけない (5) **推奨手順「まず v1 依存を 1 ファイル (アダプタ) に寄せてから移る」** — 第 3 号・第 4 号がこれで手の量を 300 行台に抑えた
- 第 4 号の「良かった点」7 件 (未登録 error / CSS 1 枚 + warn / setup / data-ricdom-role 全部品 / gap 復活 / renderNow・nextRender の契約 / エラーの「✅ 例:」) は据え置き対象
- コア未変更 (gzip 5,169B)、ui gzip 23,649→23,949B。unit 537 / browser 104。パイロット 4 アプリで計 28 件 (第 4 号 = API 1 + warn 1 + docs 5)
- **追報 (2026-09-05、alpha.7 取り込み) で第 4 号は「移行できた」に**: controlled モードで「探索で①が閉じる」が v1 と同じ挙動、**共有 URL の開閉復元まで同じ道で通った** (consumer 評: 「要望どおり setOpen を作らなかったほうが良かった例」)。density warn が 1 回出て `comfortable` に直すと無音。font-size の補償 CSS 1 行を撤去 (padding/overflow/box-sizing は「色と文字サイズは vendor、余白とはみ出しは consumer」の切り分けとして残す方針に同意)。1,658 テスト、凍結ディレクトリ変更 0、DOM 直書き 0
- **FACT 追加 (docs のみ)**: `nextMap` は直近の描画時の `open` 由来。重い再描画 (実測 227ms) の完了前の連打は落ちる (150ms 間隔 3 回で 2 回反転) — controlled の一般的性質 (React と同じ)、バグではない。SPEC に「重い画面では live な state から作り直す (`{...s.x, [id]: next}`)」を明記、TUTORIAL の例もその形に。**関数形 `(current) => nextMap` の引数追加は見送り** (consumer 自身が「docs 1 行で十分」、API を増やさない)。再検討の条件: live 値から作るのが `multi: false` で煩雑だという実害報告

## 24. パイロット移行第 3 号 (App-H、kiosk/embed、file:// 直開き) からの確定事項 (2026-09-05、2.0.0-alpha.6)

- **移行実績**: v1 v0.4.2 → v2 alpha.5。RicDOM で描くのは再生パネル 1 枚 (3D/2D は three.js / 生 SVG で非依存) という**極小利用**。前段で v1 依存を `mount_ui()` 1 関数に隔離するリファクタを v1 のまま独立コミット → v2 化は「アダプタ 2 行 + 機械変換 40 行」、計約 35 分。**検証方法 (移行前後で同じ computed style probe を全要素・両テーマで採取して比較) は他 consumer への推奨手順として採用**
- **portal の空要素が flex/grid の gap に数えられる**: コアは `portalTo` 無指定で target 末尾に portal 要素を常に置く (§3.5、変更しない)。UI CSS に `[data-ricdom-role="portal"]:empty { display: none }` を追加 (consumer 提案 (a))。子が入れば `:empty` が外れる。`display: contents` は不採用 — Electron consumer が portal の box に `-webkit-app-region: no-drag` を当てる SPEC §7 脚注と衝突し、a11y ツリーの既知の癖もある。コアのみ (UI CSS なし) の利用者は同じ 1 行を自分で入れるか `portalTo` (SPEC §7 FACT)。再検討の条件: コアのみ利用者から同じ実害報告が来たら、コア側で `hidden` の切替を実測して検討 (残り 31B)
- **`applyTheme` は `font-size` も塗る**: `[data-ricdom-theme]` の規則に `font-size: var(--ric-font-size)` を追加。§21 の bg/fg と同じ v1 `.ric-page` パリティ。「`fontSize` オプションが panel/md-pre 以外では無効」は docs からも読めない穴だった。**既存 v2 consumer の見た目が変わりうる変更** (テーマ要素直下のテキストが 16px→14px) なので CHANGELOG は Changed、移行プロンプト B-13 に追記 (alpha.55 でやめた。テーマは文字の大きさを持たない。§87)
- **`.ric-button` の詳細度低下 (0,2,0 → 0,1,0) で consumer の CSS が初めて効くようになった**件は v2 が正しい (§9 単一クラス方針)。対応なし、注意点として記録
- 極小利用の consumer が「部品を 1 つも portal しない」「テーマ要素の直下にテキストを置く」という、フル利用の第 1・2 号では踏まない経路を通した。パイロットは用途の違うアプリで直列に回す意味の実証 (第 1 号: tweak / 第 2 号: portal 系フル / 第 3 号: 極小 + file://)
- コア未変更 (gzip 5,169B)、ricdom-ui.css 5,661→5,686B。unit 526 / browser 103。パイロット 3 アプリで計 23 件
- **追検証 (2026-09-05、alpha.6 取り込み) で第 3 号は完了**: consumer が保険 CSS と `portalTo` の回避策 2 つを撤去し、両テーマで mount / panel の幅が alpha.5 + 回避策時と完全一致 (gap 増加なし)、portal は `display: none` 幅 0、mount の font-size 16→14px (アプリ側 `0.85rem` 指定のボタンは予告どおり無変化)、機能・console 正常。回避策ゼロ

## 23. パイロット第 2 号の追報 5 (#14 実測フェーズの幅歪み) からの確定事項 (2026-09-05、2.0.0-alpha.5)

- **バグ**: popup / dropdown の「開く → `visibility: hidden` で実測 render → 幅・高さを測って再配置」フローで、実測 render の本体を `left = rect.left` (トリガー左端、`openAt` は `x`) に置いていた。本体は `position: fixed` で幅未指定 (shrink-to-fit) なので利用可能幅が `innerWidth − rect.left` に制限され、右端付近のトリガーでは中身が折り返されて `offsetWidth` が過小に測られる。その幅で右端揃えすると本体が本来より狭く、右端に余白なしで張り付く (実測: rect.left 1213.33 / 実測 224 / 本来 417 / 最終 right 1361.33)
- **修正**: 実測 render の間だけ本体を `left: margin` (8px) に置く (`measuringLeft()` を `popupPosition.ts` に新設、dropdown・popup トリガー経路・`openAt` の 3 箇所で共有)。測った幅が「viewport に収まる最大幅」と一致するので、既存の `computeAnchoredLeft` → `clampLeft` は無変更で正しく効く。`width: max-content` 方式は不採用 (viewport より広いコンテンツで clamp 後の折り返し幅と食い違う)
- **テスト (観測結果を assert)**: 右端密着トリガーから開いた本体の `offsetWidth` が、左端トリガーで開いた同内容の幅と一致 (±2px)、かつ right ≤ innerWidth − 8。dropdown / popup トリガー / `openAt` の 3 経路 + portalContract の横断版。**修正前に赤 (dropdown 132px 過小、popup 30px 過小) → 修正後に緑**を統括も独立に再現
- 判明した周辺事実: vitest browser の実 viewport は 414×896 (想定より狭い)。再現テキストは自然幅がそれに収まる長さにする。幅が viewport 幅とほぼ等しいコンテンツでは `clampLeft` の左右 margin を両立できない (別件、実害報告なし、記録のみ)
- consumer 側 E2E の「1px 許容」は端数ではなく本症状 (右端密着) を通していた → alpha.5 取り込み後に許容を外して `right ≤ innerWidth − 8` に戻してもらう
- コア未変更 (gzip 5,169B)。unit 526 / browser 96。第 2 号は初報 10 + 追報 6 = **16 件**

## 21. パイロット第 2 号の追報 (alpha.2 取り込み後の実機 4 件 + テスト戦略) からの確定事項 (2026-09-04、2.0.0-alpha.3)

- **alpha.2 の裏取り**: 回避策 4 つ (空振り renderNow / 構造セレクタ / align-items 上書き / focus_when 手動再現) を consumer が撤去し、公式 API だけで表現できたことを確認。`focus_when` の使用箇所は 4→1 の訂正あり (grep の出現数と呼び出し数の区別)。設計判断への影響なし
- **`.ric-dropdown__body` に `position: fixed`** (createDropdown 新設時からの欠落。alpha.2 の退行ではない)。popup 側にはあった — 同種の部品の CSS は**共通コントラクトテストで揃える** (下記)
- **popup は menuitem の活性化で閉じる** (既定、APG menu button)。`closeOnSelect: false` で opt-out (チェック型メニュー)。実装は項目の `onclick` を包む方式 — body の click 監視だと consumer の `stopPropagation()` で閉じなくなるため。`disabled` / `aria-disabled="true"` / `role` を menuitem 以外に上書きした項目は活性化とみなさない。v1 パリティでもある
- **`[data-ricdom-theme]` 自身に bg/fg を塗る** (v1 `.ric-page` パリティ)。子孫セレクタは付けない (consumer 要素の背景を勝手に上書きしない)。属性セレクタ 1 つで詳細度を低く保ち、上書きで opt-out できることを FACT 化
- **dialog の初期フォーカス**: 「既に dialog 内にフォーカスがあれば何もしない」→ `[autofocus]` 優先 → 最初の focusable → root。**`DialogProps.initialFocus` は新設しない** — `autofocus: true` と `createFocusWhen` で表現でき、3 つ目を足すと canon が割れる。再検討の条件: 「フォーカス先が開くたびに動的に変わり、createFocusWhen の条件式でも書けない」実例
- **テスト方針の転換 (consumer の診断を採用)**: alpha.2 までのテストは「部品内部の決定 (class 名・inline 値)」を assert しており、「利用者が観測する結果 (どこに出る・何にフォーカスがあるか・閉じたか)」を見ていなかった。#9〜#12 はすべてその隙間から出た。以後の実ブラウザテストは観測結果を assert する:
  - `portalContract.test.ts`: popup / dropdown / tooltip / toast / dialog をパラメタライズ (rect が viewport 内、computed `position: fixed`、flex 縦並び target で兄弟の rect が動かない、トリガーから 32px 以内)
  - 「落ち着いた後」で assert する: animationend / 700ms バックストップを持つ処理は、必ずその時刻より**後** (800ms) で判定する
  - `applyTheme` は computed `background-color` / `color` で判定 (変数値ではなく)
  - `scripts/examplesSmoke.mjs` (`npm run test:examples`、CI 追加): examples/*.html を実ブラウザで開き console/pageerror 0、`aria-haspopup` トリガーを順に開いて rect 確認・Esc で閉じる
- 「テストが実装と同じメンタルモデルで書かれる以上、盲点は共有される」— **パイロットの実機が最終審査**という運用は維持し、上記でその一部を CI へ前倒しする
- **既知の未対応 (テスト作成中に露出)**: `createTooltip` に横方向の viewport clamp が無い (トリガーが端に密着すると切れる)。今回の報告対象外なので手を入れず記録のみ。対応の条件: consumer からの実害報告、または次に tooltip に触る変更のとき `computeAnchoredLeft` を流用して揃える
- **docs の穴を解消**: SPEC §10.3.3 に `createTabs` / `createSplitter` / `createScrollPane` / `createCollapseBox` / `createAccordion` の部品表を追加 (§20 で記録した穴)
- コア未変更 (gzip 5,107B)。unit 516 / browser 91 / examples 6 ページ

## 20. パイロット移行第 2 号 (App-D、Electron) からの確定事項 (2026-09-04、2.0.0-alpha.2)

- **移行実績**: v1 v0.4.2 → v2 `f28510b`、Electron 42 / DPI 150%。20 ファイル +806/-711、機械変換 150〜200 行、部品の `setup`/parts 化 313 行、AI 1 セッション約 30 分。第 1 号で入れた `setup` が第 2 号の所要を直接短縮した (パイロットを直列に回す意味の実証)
- **popup/dropdown のトリガー経路の横位置**: `computeAnchoredLeft(rect, width)` = 「`rect.left` に収まればそのまま → 収まらなければトリガー右端揃え (`rect.right - width`) → それでも負なら clamp」を popup・dropdown・`openAt` で共有。§15 の再検討条件 (「右端トリガーで左に展開してほしい」実害) が来たので、v1 の論理コンテナ・ヒューリスティックではなく**右端揃えフォールバック**で解消 (viewport 基準は維持)
- **portal 内 `ref`**: `registerRefs` は portal patch の**後**、`target` と `portalTo` の両方から収集 (コア修正。gzip 5,107B、天井まで 13B — コアはこれで本当に打ち止め)
- **v1 で正式 prop だったものは復活が原則** (`uiRow`/`uiCol` の `gap`)。rest スプレッド契約は「未知 prop を属性に流す」ため、廃止した prop は黙って崩れる — 廃止するなら V1_VS_V2 に明記し、原則は復活
- 部品側の `class` 取り扱いはコアと同じ正規化 (`mergeClass`) を使う。string 判定の握りつぶしは禁止
- `.ric-popup__item` は `align-items:center; gap: var(--ric-gap)` (専用トークン `--ric-gap-sm` は作らない、既存トークンを使う)
- portal 系サブパーツにも `data-ricdom-role` (dialog-overlay/header/body/footer/close、popup-overlay、toast-item/close)。**クラス名は据え置き対象と明言しない** (role が公式フック)
- `createPopup` の `trigger` は `RicNode | { icon, label, ghost, size, class, style }` の 2 形 (`tag` キーの有無で判別)。`createDropdown` は既存の top-level `label/icon/ghost` があるため object 形を**追加しない** (canon 1 つ)
- `createTabs`: 全 item に `children` が無ければ tabpanel も `aria-controls` も描かない (セグメントコントロール用途)
- **`createFocusWhen`** (v1 `focus_when` 後継): `use()` 部品、`fw(refName, condition)` を render 内で呼ぶ、false→true の立ち上がりで当該 render 完了後に focus。「render 中に `nextRender()` を呼ぶとその render の完了で resolve する」契約を利用
- **Electron FACT**: portal 要素に `-webkit-app-region: no-drag` が要る (SPEC §7 脚注)
- **docs の穴 (要フォローアップ)**: SPEC に `createTabs` / `createSplitter` / `createScrollPane` / `createCollapseBox` / `createAccordion` の部品表が無い (Phase 3b の部品群)。alpha.3 の docs 整備で追加する

## 19. パイロット移行第 1 号 (App-K) からの確定事項 (2026-09-03、2.0.0-alpha.1)

- **移行実績**: v1 v0.4.2 → v2 `0c5c55e`、機能フル動作。機械変換 ~450 行 (ctx→children 73 箇所、関数名 11 種 40 箇所、handle→app 35 箇所)、手動 150〜180 行。歯形エンジン (変更禁止ゾーン) は無変更 = 「UI 層だけ差し替えられる」設計が実証された
- **API の穴 3 件を採用**: ① `TweakKeyOverride` に `get` / `set` (data に無い計算値の行を keys だけで宣言可、v1 `ui_tweak_row` 相当) + フォルダ単位 `rows` ②全 leaf row に `data-ricdom-role="tweak-row"` + `data-ricdom-tweak-key` (checkbox 行にラベル span が無いことは FACT) ③ `uiButton({ size })` (v1 parity)
- **dialog のフォーカス復帰**: 既定は APG (開く前の activeElement へ) を維持。`returnFocus: false | Element` で無効化/明示指定。「フォーカス不可能な起動元 → 直前の入力欄に着地 → アプリの document 直付け focusin 監視が誤発火」は consumer 側の相互作用として SPEC に FACT
- **`createApp(..., { setup(app) })`**: 初回同期描画の直前に 1 回呼ばれ、中で `app.use()` した部品を初回 render から使える (「プレースホルダ + renderNow の 2 段構え」を不要に)。TUTORIAL/examples はこのパターンに統一。**コア gzip 5,097B (天井まで 23B)** — setup 実装は 61B に圧縮した (naive 実装は天井超え)。**以後コアは完全凍結**: 追加が要る場合は同量以上の削減とセット
- **相互作用 FACT**: hidden タブでは rAF に加え setTimeout も ~1s に throttle されるためバックストップも遅れる (v1 と同じ)。即時反映が要るテストは `renderNow()`
- **良かった点として確認された v1 継承の性質**: `App<S>` の代入操作感、NOOP の壊れ方 (console.error だけで白画面にならない → 原因特定が速い)、tweak の `tw({...})` 毎 render 契約、クラス名 (`.ric-tweak-row__label` 等) の据え置き、`DialogProps.width`、MIT

## 18. Phase 4a (docs) での確定事項 (2026-09-02)

- 内部記録 (本設計書・API_AUDIT) は「内部記録」注記を付けて**公開リポジトリに残す** (OSS の ADR と同じ扱い。AI 統括の関与は Co-Authored-By で透明)。利用者向け docs (README / SPEC / TUTORIAL / CHANGELOG / CONTRIBUTING) には制作過程語を入れない
- README の部品数は実数を書く (FACT 方針)。CHANGELOG の未公開版は「not yet published」と明記し日付を捏造しない
- README の Quick start は render 内で引数 `s` を使う例に統一 (「元 state を直接変えても反応しない」FACT と一貫)

## 17. Phase 3d (API 整合レビュー) での確定事項 (2026-09-02)

- 監査結果は `docs/API_AUDIT.ja.md`。命名逸脱 1 (内部関数、許容)、型重複 1 (`IconDescriptor` に一本化済み、`ricdom/ui` → `ricdom/icons` は type-only import)、dead code 2 (削除済み)、公開関数 29 に JSDoc 補完済み。flake 3 連走ゼロ
- **ソース内の「Phase N」言及 (ファイルヘッダ約 75 箇所) は Phase 4a で全て除去する**。公開リポジトリのコメントは「このコードは何をするか・なぜそうなっているか」を語り、制作履歴は CHANGELOG と git log に置く (監査エージェントは「履歴として有用」と保留したが、v1 で確立した「コメントは次の読者のためのもの」原則を優先)
- **portal 系部品 (dialog/popup/toast/tooltip/dropdown) の portal ルート要素にも `data-ricdom-role` を付与する** (§14 の全部品方針との整合。DOM 出力の追加変更だが破壊的ではなく、E2E の安定セレクタとして価値がある)。Phase 4a で追補 + テスト
- `Host.app: App<any>` は §13 の判断を維持 (コード内に理由コメントあり)

## 16. Phase 3c 実装での確定事項 (2026-09-02)

- `createTweakPanel` は **1 部品** (v1 の create_ui_tweak_panel / ui_tweak_row / folder を統合)。Tier1 `data` / Tier2 `keys` / Tier3 `rows`。v1 の「keys を関数で渡す動的再評価」「keys[k] を vdom 丸ごと差し替え」は Tier3 `rows` で代替できるため持たない
- tweak の **radiobutton 行は `<fieldset><legend>`** (複数 input を `<label>` で包むのは HTML 的に不正。§3c 指示の「各行は label で結合」は単一 input 行に限る、と読み替える)
- **number 行の編集中ガードはコアの規則が肩代わり** (部品側の focus マーカーは無い)。v1 v0.3.37 の小数点ドロップが構造的に消えていることを browser テストで実証済み。blur 時の min/max clamp + `set()` は部品の責務
- `IconDescriptor` 型は `ricdom/icons` で独立宣言 (`ricdom/ui` の `UiIconDescriptor` と構造同一)。**`ricdom/icons` は `ricdom/ui` にも依存しない** (アイコンデータだけを使う consumer を想定)。両型の一本化は Phase 3d の API 整合レビューで検討
- 同梱 36 アイコンのうち Lucide 由来は `contrast` のみ (v1 ATTRIBUTION 継承)。`settings` 等は同梱せず CLI の Lucide 取得で対応 (「使う分だけ」哲学)
- CLI は lib (`ricdomIconLib.ts`、`lucideFetcher` 注入でネット無しテスト可) + entry の 2 層。v1 より testability を上げた追加であり機能パリティは維持

## 15. Phase 3b 実装での確定事項 (2026-09-02)

- `createCollapseBox` の完了検知は **`transitionend` + 700ms バックストップ** (高さは per-instance の動的値で `@keyframes` では表現できないため。§13 の「animationend」は「CSS のアニメ完了イベント + バックストップ」の総称として読む)。ヘッドレス部品なので `aria-expanded` は呼び出し側のトリガーが持ち、`idFor(key)` で `aria-controls` を結ぶ
- `createSplitter`: render props は `side` / `main` にノードを直接渡す (v1 の `{ctx}` ラッパーは廃止)。**矢印キーでのリサイズ (10px、`onResizeEnd` は押下ごと)** は v2 新規。`max` が null なら `aria-valuemax` を省略
- `createTabs`: **automatic activation** (矢印キー移動で即切替、APG の両方式のうち一般的な方)。v1 の `bind_tabs` は uncontrolled モードが代替するため復活させない
- `createDropdown`: トリガーは `aria-haspopup="dialog"` (汎用 Popover の APG 上の最近傍値)。v1 の `_get_expand_ref` (論理コンテナ基準の展開方向ヒューリスティック) は移植せず、viewport 基準の flip + clamp で統一 (Phase 2 と同じ簡素化)。再検討条件: 「広い行の右端トリガーで左に展開してほしい」類の実害報告
- 排他制御は **app 単位の 1 レジストリを popup と dropdown で共有** (v1 の単一 registry を app スコープにしたもの、dispose で解除)
- **accordion の閉じたパネルは `hidden` 属性を付けて a11y ツリーから除外する** (`role="region"` を全パネルに付ける実装のままだと閉じたパネルがランドマークノイズになる → Phase 3c で追補)
- CSS 微差 (dropdown trigger の `width:auto`、splitter ボタン hover の共通トークン化) は v2 の判断を正とする
- **FACT (docs へ)**: `createApp(target, state, render)` に渡した **元の `state` オブジェクトを直接変更しても再描画されない**。反応するのは戻り値の `app` と render の引数 `s` (= Proxy) だけ。Phase 3a のデモで実際に踏んだ罠 (v1 でも同じ)。TUTORIAL の最初の章と型ドキュメントに明記し、dev モードで検知できる方法があれば Phase 4 で検討 (元オブジェクトの参照を差し替えられないため現時点では docs で対処)

---

## 付録

### A. 競合比較 (2026-09 調査)

| ライブラリ | UI ツリー記法 | リアクティビティ | gzip | ビルド不要 | TS 型 | 導線 |
|---|---|---|---|---|---|---|
| VanJS | 関数呼び出し `tags.div(...)` | 独自 state (`.val`) | ~1KB | 可 | あり | npm/CDN |
| Alpine.js | HTML 属性 (`x-data`) | Proxy | 7〜15KB | 可 | 限定的 | CDN 中心 |
| petite-vue | HTML 属性 (`v-` / `@` / `:`) | Vue3 型 Proxy | ~6KB | 可 | あり | CDN |
| htmx | HTML 属性 (`hx-*`) | なし (サーバー主導) | ~14KB | 可 | 補助的 | CDN/npm |
| Lit | タグ付きテンプレート + Web Components | `@property` 宣言 | 5〜6KB | 概ね可 | 一級 | npm/CDN |
| Preact + htm | タグ付きテンプレート | VDOM 差分 (+Signals) | ~4KB | 可 | あり | npm/CDN |
| Solid.js | JSX | signal (VDOM なし) | ~7.6KB | **不可** | 一級 | npm |
| Mithril | `m(sel, attrs, children)` → vnode | VDOM 差分、手動 redraw | ~8.8KB | 可 | 同梱 | npm/CDN |
| **RicDOM 2** | **plain object 手書き** | **Proxy (浅い + dev 警告)** | 目標 ≤ 5KB (コア) | 可 | 一級 | npm/jsDelivr |

近縁: JsonML (静的表現のみ)、Mithril vnode (`m()` の戻り値)、json-render 系 (React 前提の Schema 生成)。「手書き JSON 木 + Proxy + ビルド不要」の組み合わせは不在。

### B. v1 から引き継ぐ契約・FACT (棚卸し §A、20 件)

| # | 契約 | 由来 | v2 での扱い |
|---|---|---|---|
| A1 | 2 rAF ルール (DOM commit ≠ layout/paint) | ブラウザ仕様 | FACT として継承 |
| A2 | `render_now` / `next_render` の対 | App-A の flaky E2E 決定論化 | `renderNow` / `nextRender` |
| A3 | FORCE_REAPPLY (value/checked/selected/scroll) | App-D、controlled drift | 継承 + §3.2 の編集中ガードで補完 |
| A4 | select の value/option 構築順対策 | App-N 第 2 信 | 継承 (DOM 制約) |
| A5 | key ベース reconciliation | App-D | 継承、key 型を絞る |
| A6 | rAF + setTimeout バックストップ | App-G kiosk (重大) | 継承 (Electron/kiosk 必須) |
| A7 | controlled input の編集中ガード | App-K | **コア規則に一般化** (§3.2) |
| A8 | 内部イベント → 再描画の仕組みの必要性 | 全部品 | 必要性は継承、方式は `use()` に (§3.4) |
| A9 | throw しない・NOOP | AI 協働前提 | **型付き NOOP** に再定義 (§3.6) |
| A10 | 浅い Proxy + shallow copy canon | 10KB コア | 継承 + dev 検知 (§3.3) |
| A11 | diff 対象外の島 | canvas 保護の転用 | **明示フラグ化を推奨** (§3.1) |
| A12 | css_for 3 点セット | App-H | `applyTheme` 1 関数 + CSS 1 枚に統合 (§4) |
| A13 | portal は最深 page 直下 | stacking context 回避 | 「自分の app の portal」に置換 (§3.5) |
| A14 | `data-*-role` 安定セレクタ | E2E/CSS カスタマイズ | 継承、列挙型化 |
| A15 | rest スプレッド契約 + 内部 input 隔離 | ui_button/ui_input 回帰 | 継承、型で「計算済み上書き不可」 |
| A16 | `:active` は translate | App-B の transform 衝突 | 継承 |
| A17 | アイコン手書き禁止 + CLI | App-E 中心円欠落 | 継承、名前を Union 型に |
| A18 | `on_close(reason)` | 誤クローズ防止 | 継承、portal 系全体へ展開 |
| A19 | 「DOM 直書き = API の穴のシグナル」 | App-D | 設計プロセスの原則として継承 |
| A20 | controlled / uncontrolled 二重モード | 11 consumer が使用 | 継承 |

### C. v1 設計負債と解消方針 (棚卸し §B、16 件 + 見送り再評価)

| # | 負債 | 根因 | v2 解消 |
|---|---|---|---|
| B1 | `__notify` 暗黙注入・state 配置制約 | set trap の副作用で実現、型で検出不能 | `app.use()` 明示登録 (§3.4) |
| B2 | portal と page の結合 | 単一グローバルバッファを page が drain | mount 単位 portal ホスト + `portalTo` (§3.5) |
| B3 | portal の SPEC と実装の乖離 | docs ドリフト | 型 + ブラウザテストを spec の単一ソース |
| B4 | per-instance CSS 収集の無装飾 silent failure | 収集漏れ = 即無装飾、テストは通る | CSS 1 枚配布 (§4) |
| B5 | 浅い Proxy の未追跡代入が無警告 | 検知機構なし | dev 警告 (§3.3) |
| B6 | DOM 直書きの上書き | 公式 API の穴 | 島の明示フラグ + `use()` で意図的 imperative 領域を型で区別 |
| B7 | a11y 不在 | 設計目標外 | §5 |
| B8 | jsdom のみ | 実ブラウザ CI なし | §7 |
| B9 | CJS のみ | — | ESM/CJS/IIFE (§6) |
| B10 | 命名 (snake_case / `ctx` / 例外 PascalCase) | — | camelCase / `children` (決定) |
| B11 | 日本語のみ | — | 英語正 (§8) |
| B12 | 型定義なし | JSDoc は日本語散文 | TS でゼロから (決定) |
| B13 | `_popup_registry` 無制限成長 | 削除 API なし | `use()` の dispose / WeakRef |
| B14 | NOOP_PROXY の型付け不能 | `any` 化 | 型付き NOOP (§3.6) |
| B15 | checked/selected の boolean/number 内部漏れ | 実装詳細が暗黙知 | 型で吸収 |
| B16 | 「ビルド不要 10KB」と TS 化の緊張 | 哲学の定義が制作側/利用側で未分離 | **利用側ビルド不要**として再定義 (G1) |

見送り案件の再評価: `portal_to` → §3.5 で最初から採用 / ESM → 自動解消 / watch・effect → 「宣言的 render + 明示的副作用」原則は維持、型安全な effect は Phase 3 以降で再検討 / audit_unstyled → CSS 1 枚配布で問題自体が消滅 / camelCase → 決定 / 同梱アイコン方針 → 維持 + Union 型 / 自前スクロールバー → 優先度低、標準スクロールバー API として再設計余地。

### D. 移行で壊れる点 (棚卸し §C)

| 領域 | 壊れ方 | 対応 |
|---|---|---|
| JSON 木の形 | `ctx`→`children`、style 3 形態 → object、snake_case → camelCase | **自動変換ツール** (機械的) |
| 部品の置き場所 | `s.x = create_ui_x()` → `app.use(createX())` | 手動 (最大の破壊点、移行ガイド) |
| テーマ API | `--ric-*` flat object の形、export_theme 系 | 対応表 + 手動 |
| アイコン descriptor | `{ v?, s?, p }` | **そのまま** (低コスト) |
| CLI | `ricdom-icon` / `ricdom-lz` | インターフェース維持、配置変更のみ確認 |
| portal 系 | popup/dialog/toast/tooltip の API 変更 | 手動 |
| ビルド有無 | App-A / App-H は「ビルド不要」が採用理由 | 「利用側は IIFE 1 本で不変」を個別説明 |

全 11 consumer が同一組織内のため、外部向け後方互換保証の優先度は低い。「純粋ノードの自動変換 + 個別移行ガイド」が現実的な着地。

### E. 配布・CI・a11y の標準形 (2026-09 調査)

**パッケージ**: `"type": "module"` + `exports` 条件分岐 (`import` → `.mjs` + `.d.mts`、`require` → `.cjs` + `.d.cts`)。ビルドは **tsup** (esbuild ベース、ESM/CJS/IIFE + 単一 d.ts を一括生成)。Electron 旧版 consumer のため当面は ESM/CJS 両方。

**CDN**: **jsDelivr** を正。README 冒頭に `<script src="https://cdn.jsdelivr.net/npm/<pkg>@1/dist/<pkg>.iife.min.js">` と `import … from 'https://esm.sh/<pkg>@1'` を並記。

**信頼シグナル**: Actions バッジ / CHANGELOG (Keep a Changelog) / Conventional Commits / CONTRIBUTING / CODE_OF_CONDUCT / SECURITY.md。

**実ブラウザテスト**: **Vitest browser mode (Playwright provider)**。Actions 最小構成: `setup-node` → `npm ci` → `npx playwright install --with-deps` → `vitest run --browser`。

**a11y 最低線 (WAI-ARIA APG)**: dialog (`role="dialog"` + `aria-modal` + labelledby/describedby、focus trap、Esc 復帰、背景 `inert`) / menu (`aria-haspopup` + `aria-expanded`、`role="menu"`/`menuitem`、矢印・Home/End・Esc、Tab 停止点 1 つ) / tabs (`tablist`/`tab`/`tabpanel`、roving tabindex) / toast (`role="status"` polite、緊急は `alert`、フォーカスを奪わない)。

**命名**: create / mount / render / bind / use。子要素キーは `children` (確定)。
