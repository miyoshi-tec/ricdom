// ricdom/ui — createUiTweakPanel (設計書 §3.4 部品契約 + 付録 E a11y)
//
// v1 (ric_ui/composite/ui_tweak.js: create_ui_tweak_panel / ui_tweak_panel / ui_tweak_row /
// ui_tweak_folder) の移植。dat.GUI / Tweakpane ライクなパラメータ調整パネル。
//
// v1 との相違点:
//   - 状態を持つので、state の 1 段目に置く (設計書 §70)。v1 は
//     `create_ui_tweak_panel` (自動生成、tier1/2) と `ui_tweak_panel` (stateless、tier3) の
//     2 factory に分かれていたが、v2 は 1 部品の props (`data`+`keys` / `rows` / `title` /
//     `width`) に統合した — 呼び出し側が毎 render 呼ぶ契約は同じなので tier3 の
//     「静的配列だと get が再評価されない」問題 (v1 の ctx 関数渡し要件) がそもそも起きない。
//   - folder は v1 のネイティブ `<details>` を廃止し、createUiAccordion と同じ
//     `<button aria-expanded aria-controls>` + `role="region"` パターンに変更 (a11y、
//     設計書付録 E)。開閉状態は v1 の DOM 自前管理 (`<details open>`) と違い、この部品が
//     `path` (データのキー鎖を `.` 区切りにしたもの) をキーに JS state として保持する。
//     閉じたパネルは createUiAccordion と同じく `inert` 属性でフォーカスと a11y ツリーから
//     除外する (role="region" は維持。2.0.0-alpha.23 で `hidden` から変更 — CSS の
//     `display: grid` が UA の `[hidden]` に勝つため hidden は無効だった)。
//     folder の行は、初めて開いたときに作り、閉じても文書に残す。閉じている間は行を作らず (`get` も呼ばない)、
//     本文の箱を島にして、閉じたときの行のまま止める (2.0.0-alpha.54、設計書 §85.5。dialog や accordion の閉じた中身と
//     同じ、§85.4)。v1 と alpha.53 までは、閉じていても行が文書にあり、毎回の描画で今の state を描いていた。
//   - 開いている folder は `openFolders` (path の配列)。`onOpenFoldersChange(next, { path })` に次の状態の全体を渡す。
//   - number 行の「編集中ガード」: v1 は `onfocus` でマーカーを付け、render 時に
//     `document.activeElement` と突き合わせて vdom から `value` キーを落としていた
//     (ローカルな局所対応)。v2 はコアの編集中ガード (`src/dom.ts` の
//     `shouldSkipValueReapply`: `document.activeElement` である input/textarea/select には
//     `value` の FORCE_REAPPLY を行わない) がこれを肩代わりするため、部品側は focus
//     マーカーを一切持たない — 素直に `value` を渡すだけで、小数点を打っている最中に
//     他の state 変更で再 render が走っても入力バッファは潰れない (設計書 §3.2 の
//     「コアの規則への一般化」の実証、ブラウザテストで回帰させる)。
//     欄を離れたときの min/max clamp と、欄の文字を値にそろえることは、部品固有の責務なので、この部品側に残す
//     (規則は number 行の onblur のコメント)。
//   - radiobutton 行の name: ブラウザは同じ `name` の radio input を 1 グループとして扱う。パネルの番号と path から
//     作るので、行ごとに別のグループになる (2.0.0-alpha.56。それまでは v1 と同じくラベルから作っていて、別の folder や
//     別のパネルに同じラベルの行があると、先の行の選択が画面から消えた)。
//
// 3 段階の使い方 (v1 継承):
//   ① data だけ渡す      … 全自動 GUI 化 (値の型から UI コントロールを推論、inferTweakType)
//   ② keys で部分上書き  … 一部の行だけ type/min/max/step/options を指定
//   ③ rows に自由 RicNode … 自前で組んだ行 (uiInput 等) をそのまま末尾に追加
//
// 使い方:
//   置く: createApp('#app', { tweak: createUiTweakPanel({ … 下の指定 … }) }, …)   描く: s.tweak()
//   指定:
//   ({
//     title: 'パラメータ',
//     data: (s) => s.params,                // { size: 10, color: '#ff0000', nested: {...} }
//     keys: { size: { min: 1, max: 100 }, mode: { type: 'select', options: ['a', 'b'] } },
//     rows: [uiButton({ onclick: () => {...} }, 'reset')],
//     width: 240,
//   })

import type { ClassValue, RicElementNode, RicNode, StyleValue } from '../types.js';
import { type AttachGuard, type Component, checkProps, type CreateArgs, createAttachGuard, createPartValue, type PartValue, type PropShapes } from './internal/component.js';
import { styleToObject } from '../normalize.js';
import { bakedDevMode, isDevMode, UI_ROLE, mergeClass } from './internal/pureHelpers.js';
import { uiIcon } from './icon.js';
import { uiInput } from './input.js';
import { uiRange } from './range.js';
import { uiCheckbox } from './checkbox.js';
import { uiSelect, type UiSelectOption } from './select.js';
import { uiRadiobutton, type UiRadiobuttonOption } from './radiobutton.js';
import { uiColor } from './color.js';
import { button, div, fieldset, label as labelTag, legend, pre, span } from './internal/tags.js';

// 開閉インジケータ (chevron-down)。閉=下向き、開=CSS で 180° 回転して上向き
// (accordion.ts と同じ descriptor、v1 継承。形は Feather の chevron-down、THIRD_PARTY_NOTICES.md)。
const CHEVRON_DOWN = { p: 'm6 9 6 6 6-6' };

// ─────────────────────────────────────────────────────────────
// 型推論 (v1 infer_type の camelCase 移植)
// ─────────────────────────────────────────────────────────────

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGBA_COLOR_RE = /^rgba?\s*\(/;

/** 値から推論されるコントロールの種別。 */
export type TweakInferredType = 'checkbox' | 'number' | 'color' | 'text' | 'folder' | 'json';

// v1 の infer_type に当たる。
/** 行の type 明示指定が無いとき、値から UI コントロール種別を推論する。 */
export const inferTweakType = (value: unknown): TweakInferredType => {
  if (typeof value === 'boolean') return 'checkbox';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string') {
    if (HEX_COLOR_RE.test(value)) return 'color';
    if (RGBA_COLOR_RE.test(value)) return 'color';
    return 'text';
  }
  if (isPlainObject(value)) return 'folder';
  return 'json';
};

// ─────────────────────────────────────────────────────────────
// 型・props
// ─────────────────────────────────────────────────────────────

// 明示指定でのみ到達する種別があるのは v1 と同じ設計。
/** 行の種別 (`keys[k].type` で明示指定できる範囲。'range'/'select'/'radiobutton' は
 *  値の型だけからは推論できないため、明示指定でのみ到達する)。 */
export type TweakRowType = 'number' | 'range' | 'checkbox' | 'text' | 'select' | 'radiobutton' | 'color';

// leaf 行と folder で同じ形を共用するのは v1 と同じ設計。
/** `keys` で 1 プロパティ (行 or folder) を部分上書きする指定。leaf 行用のフィールドと
 *  folder 用のフィールド (`summary`/`keys`/`rows`) を同じ形に持たせ、データの形 (plain object か否か)
 *  でどちらとして解釈するかが決まる。 */
export interface TweakKeyOverride {
  /** 表示ラベル (省略時はプロパティ名) */
  label?: string;
  /** leaf 行の種別を明示指定 (省略時は inferTweakType) */
  type?: TweakRowType;
  min?: number;
  max?: number;
  step?: number;
  /** select / radiobutton 行の選択肢 */
  options?: (string | UiSelectOption)[];
  disabled?: boolean;
  /** text 行の placeholder */
  placeholder?: string;
  /** text 行の maxlength */
  maxlength?: number;
  /**
   * **folder 専用** (leaf 行では無視される): folder が **閉じている間だけ** ヘッダのラベルと
   * 開閉矢印の間に出す要約 (例: 中身の現在値 `'M2.5 / 24T'`)。開くと消える。幅が足りなければ
   * ラベルは全文を保ち、要約が省略記号 (…) で切れる。装飾的な重複情報なので `aria-hidden="true"`
   * (スクリーンリーダー/ヘッダのアクセシブル名には含まれない)。文字列か RicNode。
   * `null`/`undefined`/空文字なら何も出さない。`data-ricdom-role="tweak-folder-summary"`。
   */
  summary?: string | RicNode;
  /** folder の子プロパティに対する再帰的な上書き */
  keys?: TweakKeys;
  // パイロット移行の報告 #1 で判明した不足への対応。
  /**
   * folder 本体の末尾に並べる自由 RicNode (Tier3 `rows` の folder 版)。パネル全体の
   * `rows` は末尾追記専用だが、これはこの folder の中の特定位置 (末尾) に置ける。
   * folder が開いている間だけ描く (閉じている間は閉じたときのまま、2.0.0-alpha.54)。
   */
  rows?: RicNode[];
  // 「中心距離 = module から逆算」は App-K の移行で出た例。
  /**
   * この行の読み取りを `data[k]` の代わりに委ねる (「中心距離 = module から
   * 逆算」のような、data に無い計算値の行を作るための指定)。`get` だけ指定して行を
   * 宣言でき、そのとき `data` 側に同名キーが存在する必要は無い (data 由来の行の後ろに
   * 追加される。宣言順は `keys` のキー順)。get が例外を投げても render は落とさない
   * (console.error + undefined 扱い、uiMdPre の transformText と同じ方針)。
   * folder の中の行の get は、その folder が閉じている間は呼ばない (2.0.0-alpha.54)。
   */
  get?: () => unknown;
  /**
   * この行の書き込みを `data[k] = v` の代わりに委ねる。`get`/`set` のどちらか一方だけの
   * 指定も可能 (get のみ = 読み取り専用の計算値行、set のみ = 表示は `undefined` 扱いだが
   * 書き込みだけ横取りする、通常は get と対で使う)。書き込み後は再描画が要求される。
   * set が例外を投げても render は落とさない (console.error のみ)。
   */
  set?: (v: unknown) => void;
}

// `false` で非表示にする指定は v1 継承。
/** `false` を指定すると、そのプロパティの行 (or folder) を非表示にする。 */
export type TweakKeys = Record<string, TweakKeyOverride | false>;

export interface TweakPanelProps {
  title?: RicNode;
  /** tier1/2: このオブジェクトの各プロパティから行を自動生成する */
  data?: Record<string, unknown>;
  /** tier2: `data` の一部プロパティを部分上書きする */
  keys?: TweakKeys;
  /** tier3: 自前で組んだ行 (RicNode) を自動生成行の後ろに並べる */
  rows?: RicNode[];
  width?: number | string;
  style?: StyleValue;
  class?: ClassValue;
  /** 開いている folder の path の配列 (`['shadow', 'outer.inner']`、path はキーを `.` でつないだもの) */
  openFolders?: string[];
  /** folder の開閉が変わったときに呼ばれる。next は開いている folder の全体。`detail.path` は押された folder (利用者の操作のときだけ入る) */
  onOpenFoldersChange?: (next: string[], detail: { reason: 'user' | 'api'; path?: string }) => void;
}

export interface TweakPanelInstance extends Component<TweakPanelProps> {
}

// ─────────────────────────────────────────────────────────────
// 内部: 1 行の描画
// ─────────────────────────────────────────────────────────────

interface RowArgs {
  label: string;
  value: unknown;
  /** いまの値を読む。value は描いた時点の値なので、描いたあとに走る処理 (onblur) はこちらを使う */
  read: () => unknown;
  set?: (v: unknown) => void;
  override?: TweakKeyOverride;
  // 安定フックはパイロット移行の報告 #2 で追加。
  /** dot 連結のキー鎖 (`data-ricdom-tweak-key` に出す安定フック) */
  path: string;
  /** パネルの番号 (radiobutton 行の name に使う) */
  fid: number;
}

// leaf row の安定フック (設計書「tweak の leaf row に安定フック」)。number/range/checkbox/
// text/select/radiobutton/color/計算値、全ての行コンテナに付与する。checkbox 行だけは
// uiCheckbox 自体が <label> を内蔵するため row 側にラベル span が無い (JSDoc/SPEC 明記)。
//
// **role 棚卸しでの見送り (#2、2.0.0-alpha.8)**: `.ric-tweak-row__label` / `.ric-tweak-folder__label` /
// `.ric-tweak-row__json` / 出所不明にならない `<legend>` は role を追加しなかった。
// dialog/toast/tweak パネルのタイトルと違い、これらは「行/folder ごとに繰り返される
// 装飾的サブパーツ」で、親の行/folder 自体が既に一意なフック (`[data-ricdom-tweak-key="..."]`
// または `data-ricdom-role="tweak-folder"`) を持つため、`[data-ricdom-tweak-key="x"]
// .ric-tweak-row__label` のようにクラスセレクタと組み合わせれば十分掴める。全 leaf row に
// role を増やすと粒度が細かすぎて一貫性の割に得るものが小さいと判断した。
//
// 行の key (2.0.0-alpha.56): 打っている途中に、前の行が増減することがある (打った数で `keys` の行を出し分けるなど)。
// 行を位置で照合すると、フォーカスのある欄がとなりの行の欄に変わり、続けて打った数が別の値に入った。
// key があれば、欄は自分の行と一緒に動く。利用者の `rows` の key と重ならないよう、頭に印を付ける。
const rowKey = (path: string): string => `ricdom-tweak:${path}`;
const rowHookAttrs = (path: string): Record<string, string> => ({
  key: rowKey(path),
  'data-ricdom-role': UI_ROLE.tweakRow,
  'data-ricdom-tweak-key': path,
});

const buildLabelRow = (labelText: string, control: RicNode, path: string): RicElementNode =>
  labelTag(
    { class: 'ric-tweak-row', ...rowHookAttrs(path) },
    span({ class: 'ric-tweak-row__label' }, labelText),
    control,
  );

// 数の行の値を数にする。数として読めない値 (undefined・null・空の文字列・数でない文字列) は NaN にする
// (Number(null) と Number('') は 0 なので、そのまま使うと、値の無い行が 0 に見える)。
const toNumber = (v: unknown): number => (v == null || v === '' ? NaN : Number(v));
// 数の行の欄に出す文字。NaN と Infinity は空の欄 (type=number に入れられない)。
const numberText = (v: unknown): string => {
  const n = toNumber(v);
  return Number.isFinite(n) ? String(n) : '';
};
// 利用者が打ち込んで、まだ離れていない数の欄。行はほかの値の変化でも描き直されるので、描き直しをまたいで覚える。
const edited = /* @__PURE__ */ new WeakSet<EventTarget>();

const buildRow = ({ label, value, read, set, override, path, fid }: RowArgs): RicNode => {
  const type: TweakInferredType | TweakRowType = override?.type ?? inferTweakType(value);
  const disabled = override?.disabled ?? false;
  const hasSet = typeof set === 'function';

  if (type === 'checkbox') {
    // checkbox は uiCheckbox 自体が <label> を内蔵するため、row 側では別途ラベルを出さない
    // (v1 継承。FACT: この行だけ .ric-tweak-row__label span が存在しない)。
    return div(
      { class: 'ric-tweak-row ric-tweak-row--checkbox', ...rowHookAttrs(path) },
      uiCheckbox(
        {
          checked: !!value,
          disabled,
          ...(hasSet ? { onchange: (ev: Event) => set!((ev.target as HTMLInputElement).checked) } : {}),
        },
        label,
      ),
    );
  }

  if (type === 'number') {
    const min = override?.min;
    const max = override?.max;
    const step = override?.step;
    return buildLabelRow(
      label,
      uiInput({
        type: 'number',
        value: numberText(value),
        disabled,
        ...(min != null ? { min: String(min) } : {}),
        ...(max != null ? { max: String(max) } : {}),
        ...(step != null ? { step: String(step) } : {}),
        // 欄を離れたとき (2.0.0-alpha.56 で書き直した)。打った数は oninput がもう値に入れているので、ここでは
        //   1. 利用者が打ったときだけ、いまの値を min / max に収める (触っただけの欄の値は変えない)
        //   2. 欄の文字を、いまの値にそろえる (「-」や空の欄、set の無い計算値の行に打った字は、ここで値に戻る)
        // 欄の文字から値を作り直さないこと。alpha.55 まではそうしていて、触っただけで undefined が min になったり、
        // 打っている間にアプリが入れた値を古い数で上書きしたりした。比べる相手も、描いた時点の値ではなく、いまの値を読む
        // (打ってすぐ、描き直しの前に離れると、描いた時点の値は古い)。
        onblur: (ev: Event) => {
          const target = ev.target as HTMLInputElement;
          // ウィンドウ (や iframe) ごと離れたときも blur は起きるが、activeElement はこの欄のまま。戻って続きを打つので、
          // 何もしない (「1.」を「1」に直すと、続けて打った 5 が 15 になる)。shadow root の中では、document の
          // activeElement は外の host なので、その root に聞く。
          if ((target.getRootNode() as Document).activeElement === target) return;
          if (edited.delete(target)) {
            const n = toNumber(read());
            if (max != null && n > max) set!(max);
            else if (min != null && n < min) set!(min);
          }
          target.value = numberText(read());
        },
        ...(hasSet
          ? {
              oninput: (ev: Event) => {
                const target = ev.target as HTMLInputElement;
                edited.add(target);
                const n = toNumber(target.value);
                if (Number.isFinite(n)) set!(n + 0); // + 0: 「-0」は 0 にする (欄には 0 と出るのに、1 / 値 が -Infinity になる)
              },
            }
          : {}),
      }),
      path,
    );
  }

  if (type === 'range') {
    const min = override?.min ?? 0;
    const max = override?.max ?? 100;
    const step = override?.step ?? 1;
    const numValue = typeof value === 'number' && Number.isFinite(value) ? value : min;
    return buildLabelRow(
      label,
      uiRange({
        value: numValue,
        min,
        max,
        step,
        disabled,
        ...(hasSet ? { oninput: (ev: Event) => set!(parseFloat((ev.target as HTMLInputElement).value)) } : {}),
      }),
      path,
    );
  }

  if (type === 'select') {
    return buildLabelRow(
      label,
      uiSelect({
        value: String(value ?? ''),
        options: override?.options ?? [],
        disabled,
        style: { flex: 1 },
        ...(hasSet ? { onchange: (ev: Event) => set!((ev.target as HTMLSelectElement).value) } : {}),
      }),
      path,
    );
  }

  if (type === 'radiobutton') {
    return fieldset(
      { class: 'ric-tweak-row ric-tweak-row--radiobutton', ...rowHookAttrs(path) },
      legend({ class: 'ric-tweak-row__label' }, label),
      uiRadiobutton({
        role: 'none', // まとまりの名前は、外の <fieldset> と <legend> が付ける
        name: `ricdom-tweak-${fid}-${path}`,
        value: String(value ?? ''),
        // select と radiobutton で options の label 型 (string|number vs RicNode) が
        // 異なるため、tweak 側は共通の緩い型 (UiSelectOption) で受けて radiobutton には
        // ここで橋渡しする (実運用では文字列ラベルの options を渡すのが大半)。
        options: (override?.options ?? []) as unknown as UiRadiobuttonOption[],
        disabled,
        ...(hasSet
          ? {
              onchange: (ev: Event) => {
                const v = (ev.target as HTMLInputElement).value;
                set!(v === 'true' ? true : v === 'false' ? false : v);
              },
            }
          : {}),
      }),
    );
  }

  if (type === 'color') {
    return buildLabelRow(
      label,
      uiColor({
        value: String(value ?? '#000000'),
        disabled,
        ...(hasSet ? { oninput: (ev: Event) => set!((ev.target as HTMLInputElement).value) } : {}),
      }),
      path,
    );
  }

  if (type === 'text') {
    return buildLabelRow(
      label,
      uiInput({
        type: 'text',
        value: String(value ?? ''),
        placeholder: override?.placeholder ?? '',
        disabled,
        ...(override?.maxlength != null ? { maxlength: override.maxlength } : {}),
        ...(hasSet ? { oninput: (ev: Event) => set!((ev.target as HTMLInputElement).value) } : {}),
      }),
      path,
    );
  }

  // ── json (フォールバック、v1 の json_preview。data に無い計算値の get が非プリミティブを
  //   返した場合もここに落ちる) ──
  let display: string;
  try {
    display = JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    display = String(value);
  }
  return div(
    { class: 'ric-tweak-row', ...rowHookAttrs(path) },
    span({ class: 'ric-tweak-row__label' }, label),
    pre({ class: 'ric-tweak-row__json' }, display),
  );
};

// ─────────────────────────────────────────────────────────────
// 内部: folder (再帰) + 自動行生成
// ─────────────────────────────────────────────────────────────

const encodePathSegment = (s: string): string => encodeURIComponent(s);

interface FolderCtx {
  fid: number;
  open: PartValue<string[]>;
  notify: () => void;
  /** 検査で知らせ済みの名前 (path ごと) */
  told: Map<string, Set<string>>;
}

const buildFolder = (path: string, label: string, obj: Record<string, unknown>, override: TweakKeyOverride | undefined, ctx: FolderCtx): RicNode => {
  const isOpen = ctx.open.get().includes(path);
  const summary = override?.summary;
  // 要約は「閉じている間だけ」「中身がある場合だけ」出す。
  const showSummary = !isOpen && summary != null && summary !== '';

  const headerId = `ricdom-tweak-${ctx.fid}-${encodePathSegment(path)}-header`;
  const bodyId = `ricdom-tweak-${ctx.fid}-${encodePathSegment(path)}-body`;

  // folder 本体の子行 + この folder 専用の Tier3 rows (末尾追記、パイロット移行の報告 #1)。
  // 行は、開いているときだけ作る。閉じている間は本文の箱を島にして、最後に開いていたときの行のまま止める
  // (2.0.0-alpha.54、設計書 §85.5。6 部品の閉じた中身と同じ、§85.4)。閉じている間は `keys` の get も呼ばない。
  // 一度も開いていない folder の行は文書に無い。入れ子の folder は、親が閉じていれば作られないので、まとめて止まる。
  const childRows = isOpen ? [...buildRows(obj, override?.keys ?? {}, path, ctx), ...(override?.rows ?? [])] : [];

  return div(
    {
      key: rowKey(path),
      class: 'ric-tweak-folder',
      'data-ricdom-role': UI_ROLE.tweakFolder,
      // leaf 行と同じ安定フック (dot 連結のキー鎖。alpha.23 で folder にも付与)。
      'data-ricdom-tweak-key': path,
    },
    button(
      {
        type: 'button',
        class: `ric-tweak-folder__header${isOpen ? ' ric-tweak-folder__header--open' : ''}`,
        'data-ricdom-role': UI_ROLE.tweakFolderHeader,
        id: headerId,
        'aria-expanded': isOpen ? 'true' : 'false',
        'aria-controls': bodyId,
        onclick: () => {
          const now = ctx.open.get();
          ctx.open.change(now.includes(path) ? now.filter((p) => p !== path) : [...now, path], { path });
        },
      },
      span({ class: 'ric-tweak-folder__label' }, label),
      // 閉じている間だけ出す要約 (装飾的な重複情報なので aria-hidden)。
      ...(showSummary
        ? [span({ class: 'ric-tweak-folder__summary', 'data-ricdom-role': UI_ROLE.tweakFolderSummary, 'aria-hidden': 'true' }, summary)]
        : []),
      uiIcon(CHEVRON_DOWN, { size: '1em', class: 'ric-tweak-folder__arrow' }),
    ),
    div(
      {
        class: `ric-tweak-folder__body${isOpen ? ' ric-tweak-folder__body--open' : ''}`,
        'data-ricdom-role': UI_ROLE.tweakFolderBody,
        id: bodyId,
        role: 'region',
        'aria-labelledby': headerId,
        // 閉じた folder は inert でフォーカス (Tab) と a11y ツリーから除外する (createUiAccordion
        // と同じ、2.0.0-alpha.23 App-M 報告)。以前の `hidden` は、CSS の
        // `.ric-tweak-folder__body { display: grid }` (grid-template-rows のクローズ
        // アニメーション用) が UA の `[hidden] { display: none }` に勝つため無効で、閉じていても
        // 中の input が Tab でフォーカスされ AX ツリーにも残っていた。inert は描画に影響しない
        // ので、アニメーションは従来どおり動く。role="region" 自体は維持される。中の要素は高さ 0 の
        // レイアウトボックスを持ち続けるが、inert なので操作できない。
        inert: !isOpen,
      },
      div({ class: 'ric-tweak-folder__body-inner', ...(isOpen ? {} : { island: true as const }) }, childRows),
    ),
  );
};

// get/set 行 (data に無い計算値、パイロット移行の報告 #1) は consumer 提供のコールバックを
// render 中に同期実行するため、uiMdPre の transformText/transformImageSrc と同じ方針で
// 例外を握りつぶす (throw しない・グルーコードを連鎖破壊しない、v1 A9 継承)。
const safeGetOverrideValue = (label: string, get: () => unknown): unknown => {
  try {
    return get();
  } catch (e) {
    console.error(`ricdom: keys.get ('${label}') of createUiTweakPanel threw.`, e);
    return undefined;
  }
};

const safeSetOverrideValue = (label: string, set: (v: unknown) => void, val: unknown): void => {
  try {
    set(val);
  } catch (e) {
    console.error(`ricdom: keys.set ('${label}') of createUiTweakPanel threw.`, e);
  }
};

// 1 プロパティ分の行を組み立てる。`override.get`/`set` が指定されていれば data[k] を
// 一切読み書きせず (folder としての解釈もしない = 常に leaf 行)、それ以外は従来どおり
// data[k] を読み書きする (パイロット移行の報告 #1)。
const buildDataDrivenRow = (k: string, data: Record<string, unknown>, ov: TweakKeyOverride | undefined, pathPrefix: string, ctx: FolderCtx): RicNode => {
  const path = pathPrefix ? `${pathPrefix}.${k}` : k;
  // 宣言 (const) を含まない形で書く: `if (定数) { const … }` は、条件が false に畳まれても min に残る (実測)
  if ((bakedDevMode ?? isDevMode()) && ov) {
    checkProps(
      `createUiTweakPanel keys (${path})`,
      ov,
      {
        label: 'any', type: 'string', min: 'number', max: 'number', step: 'number', options: 'array', disabled: 'boolean', placeholder: 'string', maxlength: 'number',
        summary: 'any', keys: 'any', rows: 'array', get: 'function', set: 'function',
      } satisfies PropShapes<TweakKeyOverride>,
      ctx.told.get(path) ?? ctx.told.set(path, new Set()).get(path)!,
    );
  }
  const label = (ov && ov.label) || k;
  const hasGetOverride = typeof ov?.get === 'function';
  const hasSetOverride = typeof ov?.set === 'function';

  if (hasGetOverride || hasSetOverride) {
    const read = (): unknown => (hasGetOverride ? safeGetOverrideValue(label, ov!.get!) : undefined);
    return buildRow({
      label,
      value: read(),
      read,
      set: hasSetOverride ? (val: unknown) => { safeSetOverrideValue(label, ov!.set!, val); ctx.notify(); } : undefined,
      override: ov,
      path,
      fid: ctx.fid,
    });
  }

  const v = data[k];
  if (isPlainObject(v)) return buildFolder(path, label, v, ov, ctx);
  return buildRow({
    label,
    value: v,
    read: () => data[k],
    set: (val: unknown) => {
      data[k] = val;
      ctx.notify();
    },
    override: ov,
    path,
    fid: ctx.fid,
  });
};

const buildRows = (data: Record<string, unknown>, keys: TweakKeys, pathPrefix: string, ctx: FolderCtx): RicNode[] => {
  const rows: RicNode[] = [];
  const dataKeys = new Set(Object.keys(data));

  for (const k of Object.keys(data)) {
    const ov = keys[k];
    if (ov === false) continue;
    rows.push(buildDataDrivenRow(k, data, ov, pathPrefix, ctx));
  }

  // keys だけで宣言された計算値行 (data に同名キーが無く、get が指定されているものだけ)。
  // 宣言順は keys の Object.keys 順、data 由来の行の後ろに置く (パイロット移行の報告 #1)。
  for (const k of Object.keys(keys)) {
    if (dataKeys.has(k)) continue;
    const ov = keys[k];
    if (!ov || typeof ov.get !== 'function') continue;
    rows.push(buildDataDrivenRow(k, data, ov, pathPrefix, ctx));
  }

  return rows;
};

// ─────────────────────────────────────────────────────────────
// createUiTweakPanel
// ─────────────────────────────────────────────────────────────

let nextFactoryId = 0;

/**
 * dat.GUI 風のパラメータ調整パネルを作る。状態を持つため、state の 1 段目に置く。
 *   createApp('#app', { tweak: createUiTweakPanel({ title: 'パラメータ', data: (s) => s.params }) }, (s) => s.tweak())
 */
export const createUiTweakPanel: (...args: CreateArgs<TweakPanelProps>) => TweakPanelInstance = (...args: unknown[]) => {
  const fid = ++nextFactoryId;
  const guard: AttachGuard = createAttachGuard('createUiTweakPanel', { args });
  const none: string[] = []; // 既定。部品ごとに 1 つ (読むたびに同じ配列を返す)
  const openFoldersAt = createPartValue<string[]>(guard, 'openFolders', () => none);
  const told = new Map<string, Set<string>>();

  const known: PropShapes<TweakPanelProps> | false = (bakedDevMode ?? isDevMode()) && {
    title: 'any', data: 'any', keys: 'any', rows: 'array', width: 'any', style: 'any', class: 'any', openFolders: 'array', onOpenFoldersChange: 'function',
  };
  const inst = guard.part<TweakPanelInstance, TweakPanelProps>(known, (props, _children, _host, given) => {
    const { title, data, keys = {}, rows = [], width, style, class: extraClass } = props;
    const ctx: FolderCtx = { fid, open: openFoldersAt(given), notify: () => guard.host?.notify(), told };

    // data 省略でも keys だけで get 行を宣言できる (パイロット移行の報告 #1)。
    const autoRows = data || Object.keys(keys).length > 0 ? buildRows(data ?? {}, keys, '', ctx) : [];

    const mergedStyle: StyleValue = {
      ...(width != null ? { width: typeof width === 'number' ? `${width}px` : width } : {}),
      ...styleToObject(style),
    };

    return div(
      {
        class: mergeClass('ric-tweak', extraClass),
        'data-ricdom-role': UI_ROLE.tweakPanel,
        // range のドラッグ中にネイティブ DnD が始まるのを抑止 (v1 継承)
        ondragstart: (ev: DragEvent) => {
          ev.preventDefault();
        },
        ...(Object.keys(mergedStyle).length ? { style: mergedStyle } : {}),
      },
      ...(title != null ? [div({ key: 'ricdom-tweak', class: 'ric-tweak__title', 'data-ricdom-role': UI_ROLE.tweakTitle }, title)] : []),
      ...autoRows,
      ...rows,
    );
  });

  return guard.expose(inst);
};
