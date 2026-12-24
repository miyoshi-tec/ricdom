// ricdom/md-editor — createUiMdEditor (設計書 §3.4 部品契約、opt-in サブパス)
//
// App-C (パイロット第 5 号) からの要望: 「uiTextarea と同じ props/DOM 挙動を持つ
// "Markdown ソースを色分け表示する textarea"」。consumer が実際に触る DOM は本物の
// `<textarea>` のまま — value/oninput/selectionStart/setSelectionRange/onpaste/ondrop/
// onscroll/scrollTop/scrollHeight/onkeydown/ref/placeholder/spellcheck が
// 一切変わらず動く。値 (value) は部品が持ち、打つと変わって onValueChange で知らせる (2.0.0-alpha.57)。
// 属性とイベントは textarea に、class・style・key・title は外の箱に付く (../ui/checkbox.ts のファイル先頭と同じ規則)。
// 色分けしないとき (highlight: 'none' と、上限を超えた本文) も箱と textarea は同じで、違いはミラーを置かないことだけ
// (文字を透明にするのは、ミラーがあるときだけ効く CSS)。textarea はいつも箱の先頭の子なので、切り替わっても作り直されず、
// フォーカス・カーソル・日本語入力の変換が続く (2.0.0-alpha.57)。仕組みは「本物の textarea を文字を透明にして最前面に置き、その後ろに
// `<pre aria-hidden>` の「ミラー」が同じテキストを色分けして描画する」— キャレット/IME/
// undo/スクリーンリーダー/スペルチェックは全部本物の textarea が担う (ミラーは
// `aria-hidden="true"` + `island: true` で ricdom の diff から完全に外れる、この部品自身が
// DOM を直接書き換えて管理する)。
//
// state の 1 段目に置いて登録する、状態を持つ部品 (createUiScrollPane と同じ形、
// src/ui/scrollPane.ts のヘッダコメント参照)。ただし portal は使わない (scrollPane 同様、
// render が返すツリーの中に直接混ざる)。
//
// **文字幅不変の原則 (SPEC 参照)**: ミラーの色分け CSS (cssTemplates.ts の MD_EDITOR_CSS) は
// color/background-color/text-decoration/text-shadow/opacity/border-radius **だけ**を使う。
// font-weight/font-style/font-family/font-size/letter-spacing/padding をトークンの span に
// 使うと、ミラーの折返し位置が textarea の折返し位置とずれてしまう (実際のグリフ幅が変わる
// ため)。`**strong**` が実際には太字にならず text-shadow の縁取りで「それっぽく」見せている
// のはこのため。
//
// **同期のタイミング**: (1) `input` イベント (composedInput) で同期的にミラーを再構築、
// (2) `compositionend` でも安全のため再同期 (IME 確定後の取りこぼし対策)、(3) `scroll`
// イベントで scrollTop/scrollLeft をミラーへコピー、(4) render のたびに rAF + 200ms
// バックストップの二重化 (createUiScrollPane と同じアルゴリズム) でレイアウト
// (フォント計測・幅/高さ) を再同期 — ResizeObserver で textarea 自身のサイズ変化
// (splitter ドラッグ・`resize:vertical` ハンドル) も追う。
//
// **日本語入力 (IME) の変換中**: 打つたびに値が変わって描き直しが走るが、フォーカスのある欄の value はコアが書かない
// (src/dom.ts の編集中ガード) ので、変換中の文字は壊れない。ミラーは island なので、描き直しは触らない。

import { bakedDevMode, isDevMode } from '../devMode.js';
import type { RicElementNode } from '../types.js';
import { checkProps, type Choices } from '../ui/internal/checkProps.js';
import { type AttachGuard, type Component, type CreateArgs, createAttachGuard, createPartValue } from '../ui/internal/component.js';
// `HljsLike`/`declare global { interface Window { hljs?: HljsLike } }` は uiMdPre/uiCodePre と
// 共有する定義 (src/ui/internal/hljs.ts)。ここでは warnHljsMissing は使わない (hljs が無い
// 場合にプレーン色になるのが既定の想定挙動であり、md-editor では警告を出さない設計指示)。
import type { HljsLike } from '../ui/internal/hljs.js';
import { hljsKnows } from '../ui/internal/hljs.js';
import { mergeClass } from '../ui/internal/pureHelpers.js';
import { uiTextarea, type UiTextareaProps } from '../ui/textarea.js';
import { tokenizeMarkdown } from './tokenizer.js';
import { div, pre } from '../ui/internal/tags.js';

/** `<textarea>` の属性とイベント + 次の props (class・style・key・title だけは、外側の `<div>` に付く) */
export interface MdEditorProps extends UiTextareaProps {
  /** 本文 (文字列だけ。既定は '') */
  value?: string;
  /** 本文が変わったときに呼ばれる。`detail.reason` は `'user'`、アプリが変えたときは `'api'` */
  onValueChange?: (next: string, detail: { reason: 'user' | 'api' }) => void;
  /** 'none' で色分けしない (既定 'markdown') */
  highlight?: 'markdown' | 'none';
  /** この文字数を超える本文は色分けしない (既定 200,000) */
  maxHighlightLength?: number;
}

export interface MdEditorInstance extends Component<MdEditorProps> {}

// ミラーへコピーする、文字の折返し位置に影響する computed style のプロパティ一覧
// (SPEC の FACT: ミラーは textarea の computed font metrics をコピーするので、
// consumer が textarea に当てた CSS — フォント指定・パディング・枠線幅 等 — がそのまま
// 尊重される)。
//
// **`boxSizing` は意図的にこの一覧から除外する** (統括の独立検証で発見した実装の穴、
// 2026-09-17)。textarea の box-sizing (当時の既定は `content-box` — `.ric-textarea` の CSS が
// border-box を宣言したのは 2.0.0-alpha.25、アプリが content-box に戻すこともできる) をそのまま
// ミラーにコピーすると、`content-box` の場合に
// `mirror.style.width = clientWidth + 横 border` という宣言値がそのまま「文字の収まる幅」
// として使われてしまい、padding 分だけ textarea の実際の content 幅より広くなって
// 折返しがずれる (実測: textarea content 233px に対しミラー content 262px、scrollHeight
// 814 vs 793、矩形幅差 19px 超)。ミラーは常に `mirror.style.boxSizing = 'border-box'`
// に固定する (applyLayout 内、下記) — border-box なら `width - padding - border`
// = `(clientWidth + border) - padding - border` = `clientWidth - padding` となり、
// textarea 自身の box-sizing に関わらず「textarea の content 幅」と一致する
// (clientWidth は IDL 上つねに「content + padding」を返すため)。
const COPIED_LAYOUT_PROPS = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'tabSize',
  'textIndent',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'textAlign',
  'direction',
  'overflowWrap',
] as const;

const SYNC_BACKSTOP_MS = 200;

// 文字コード経由で組み立てる (ソース上に生の不可視文字を残さない — エディタ/差分表示で
// 見えない文字が紛れ込むと事故の元になるため)。textarea の「末尾の空行」を <pre> でも
// 同じ見た目の行数にするための埋め草 (rebuildMirror 参照)。
const ZERO_WIDTH_SPACE = String.fromCharCode(0x200b);

let nextMdEditorId = 0;

/**
 * Markdown ソースを VS Code 風に色分け表示する textarea を作る。DOM の動きは uiTextarea と同じ。状態を持つため、state の 1 段目に置く。
 *   置く: createApp('#app', { md: createUiMdEditor({ value: '# title' }) }, (s) => s.md())
 *   変える: s.md.value = ''   読む: s.md.value
 *   アプリが値を持つ: createUiMdEditor({ value: (s) => s.body, onValueChange: (next) => { app.body = next; } })
 */
export const createUiMdEditor: (...args: CreateArgs<MdEditorProps>) => MdEditorInstance = (...args: unknown[]) => {
  const id = ++nextMdEditorId;
  const guard: AttachGuard = createAttachGuard('createUiMdEditor', { args });
  const valueAt = createPartValue(guard, 'value', () => '');
  const told = new Set<string>(); // 知らせた指定の名前 (開発用)

  // ミラーの要素ごとの、反映済みのテキスト (再構築が必要かどうかの比較用)。要素ごとに覚えるのは、
  //   - 欄が作り直されると新しいミラーは空なので、本文が同じでも描き直す必要がある (2.0.0-alpha.43、App-C の報告。
  //     文字だけを比べていて、作り直した欄が真っ白のまま残った)
  //   - 1 つの部品を何か所にも描ける (2.0.0-alpha.57。それまでは最初の場所のミラーだけを描いていて、2 か所目が真っ白だった)
  const mirrored = new WeakMap<Element, string>();
  let resizeObserver: ResizeObserver | null = null;
  const observed = new Set<HTMLTextAreaElement>(); // 大きさと compositionend を見ている欄

  // rAF + setTimeout(200ms) バックストップの二重化 (createUiScrollPane と同じアルゴリズムの
  // 複製 — インスタンスごとに閉じた状態であるべきで、かつこの部品はコアの一部ではないため)。
  let syncScheduled = false;
  let syncRafId: number | null = null;
  let syncBackstopId: ReturnType<typeof setTimeout> | null = null;

  // ミラーは textarea のすぐ後ろ (下の描く関数)。色分けしないときは無い
  const mirrorOf = (textarea: HTMLTextAreaElement): HTMLElement | null => textarea.nextElementSibling as HTMLElement | null;

  // compositionend の安全網 (Chromium の `input` 経由の同期で足りない場合の保険)。
  //
  // **`oncompositionend` を uiTextarea の props (ricdom の on* 機構、`el.oncompositionend =
  // fn`) として渡すのは統括の独立検証で発見した実装の穴 (2026-09-17) だった** — ブラウザは
  // `compositionend`/`compositionstart`/`compositionupdate` に対応する IDL イベントハンドラ
  // 属性を持たない (`'oncompositionend' in document.createElement('textarea')` は
  // Chromium で false)。ricdom のコア (src/dom.ts) は on* キーをプロパティ代入
  // (`el[key] = fn`) で結線するだけなので、これらのイベントでは何もしない expando を
  // 作るだけで発火しない dead code になっていた (SPEC.md §2.1 の新規 FACT 参照)。
  // 代わりに `addEventListener` で直接結線する — 対象の textarea 要素が変わったとき
  // (ResizeObserver の張り替えと同じタイミング、syncNow 参照) に張り替える。
  const handleCompositionEnd = (ev: Event): void => {
    rebuildMirror(ev.target as HTMLTextAreaElement);
  };

  // トークン列 → ミラー <pre> の子ノードを作る (innerHTML を使わず createTextNode/
  // createElement で組み立てる — 唯一の例外は hljs 適用時の 1 span だけ、uiCodePre と同じ
  // ルール)。フェンスコード本文 (fenceBody) は「言語あり + window.hljs あり」の場合だけ
  // hljs を通す。hljs が無い場合は警告を出さない (プレーン色が既定の想定挙動であり、
  // uiMdPre/uiCodePre の「hljs 未読込 warn」とは違う扱い — 設計指示どおり)。
  const rebuildMirror = (textarea: HTMLTextAreaElement): void => {
    const mirror = mirrorOf(textarea);
    if (!mirror) return;
    const text = textarea.value;
    const doc = mirror.ownerDocument;
    const frag = doc.createDocumentFragment();
    for (const tok of tokenizeMarkdown(text)) {
      if (tok.cls === null) {
        if (tok.text) frag.appendChild(doc.createTextNode(tok.text));
        continue;
      }
      const span = doc.createElement('span');
      span.className = tok.cls;
      const hljs: HljsLike | undefined = typeof window !== 'undefined' ? window.hljs : undefined;
      // 知らない言語名では highlight() を呼ばない (2.0.0-alpha.37、App-C の報告)。
      // 本物の highlight.js は投げる前に console.error を出すので、catch だけでは出力が止まらず、
      // 打鍵ごとのミラーの作り直しのたびにエラーが出ていた。uiMdPre / uiCodePre と同じ確認 (hljsKnows)。
      if (tok.fenceBody && tok.lang && hljs && hljsKnows(tok.lang)) {
        try {
          span.innerHTML = hljs.highlight(tok.text, { language: tok.lang }).value;
        } catch {
          span.textContent = tok.text;
        }
      } else {
        span.textContent = tok.text;
      }
      frag.appendChild(span);
    }
    // 末尾が改行 (または空文字列) の場合、textarea は「最後の空行」を持つ見た目になるが
    // <pre> はテキストノード末尾の改行だけでは高さを持たない — ゼロ幅スペースを足して
    // textarea と同じ見た目の行数にする (mirror.textContent は「ゼロ幅を除けば」value と一致)。
    if (text.length === 0 || text.endsWith('\n')) frag.appendChild(doc.createTextNode(ZERO_WIDTH_SPACE));
    mirror.replaceChildren(frag);
    mirrored.set(mirror, text);
  };

  // textarea の computed style をミラーへコピーし、折返し幅がスクロールバーの分だけ
  // ずれないよう clientWidth/clientHeight (スクロールバー分を除いた内寸) を使う。
  const applyLayout = (textarea: HTMLTextAreaElement, mirror: HTMLElement): void => {
    if (typeof window === 'undefined') return;
    const cs = window.getComputedStyle(textarea);
    const mirrorStyle = mirror.style as unknown as Record<string, string>;
    const csIndexable = cs as unknown as Record<string, string>;
    for (const prop of COPIED_LAYOUT_PROPS) mirrorStyle[prop] = csIndexable[prop]!;
    // white-space/overflow-wrap は textarea の指定に関わらず必ずこの値に固定する
    // (textarea は本質的に white-space:pre-wrap 相当の折返しをするため)。
    mirror.style.whiteSpace = 'pre-wrap';
    mirror.style.overflowWrap = cs.overflowWrap || 'break-word';
    mirror.style.borderStyle = 'solid';
    mirror.style.borderColor = 'transparent';
    // ミラー自身は常に border-box に固定する (COPIED_LAYOUT_PROPS のコメント参照 —
    // textarea の box-sizing (alpha.24 以前の既定 content-box) をそのままコピーしていたのがバグだった)。
    mirror.style.boxSizing = 'border-box';
    // 内寸 (スクロールバー幅を除く) を使い、textarea 側の縦スクロールバー分だけ折返し幅が
    // 広くならないようにする (仕様: textarea.clientWidth + 横 border 幅)。ミラーを
    // border-box に固定したので、`width - padding - border` = `(clientWidth + border) -
    // padding - border` = `clientWidth - padding` = textarea の実際の content 幅
    // (textarea 自身が content-box でも border-box でも、clientWidth は常に
    // 「content + padding」を返すため式が成立する)。
    const bw = (cs.borderLeftWidth ? parseFloat(cs.borderLeftWidth) : 0) + (cs.borderRightWidth ? parseFloat(cs.borderRightWidth) : 0);
    const bh = (cs.borderTopWidth ? parseFloat(cs.borderTopWidth) : 0) + (cs.borderBottomWidth ? parseFloat(cs.borderBottomWidth) : 0);
    mirror.style.width = `${textarea.clientWidth + bw}px`;
    mirror.style.height = `${textarea.clientHeight + bh}px`;
    mirror.style.overflow = 'hidden';
  };

  const copyScroll = (textarea: HTMLTextAreaElement): void => {
    const mirror = mirrorOf(textarea);
    if (!mirror) return;
    mirror.scrollTop = textarea.scrollTop;
    mirror.scrollLeft = textarea.scrollLeft;
  };

  const watch = (textarea: HTMLTextAreaElement, on: boolean): void => {
    textarea[on ? 'addEventListener' : 'removeEventListener']('compositionend', handleCompositionEnd);
    resizeObserver?.[on ? 'observe' : 'unobserve'](textarea);
    observed[on ? 'add' : 'delete'](textarea);
  };

  const syncNow = (): void => {
    if (typeof document === 'undefined') return;
    if (!resizeObserver && typeof ResizeObserver !== 'undefined') resizeObserver = new ResizeObserver(() => scheduleSync());
    // 作り直されて、文書から消えた欄は見るのをやめる
    for (const textarea of observed) if (!textarea.isConnected) watch(textarea, false);
    for (const textarea of document.querySelectorAll<HTMLTextAreaElement>(`[data-ricdom-md-editor-id="${id}"] > textarea`)) {
      const mirror = mirrorOf(textarea);
      if (mirror) {
        applyLayout(textarea, mirror);
        if (mirrored.get(mirror) !== textarea.value) rebuildMirror(textarea);
        copyScroll(textarea);
      }
      if (!observed.has(textarea)) watch(textarea, true);
    }
  };

  const scheduleSync = (): void => {
    if (syncScheduled) return; // 同一フレーム内の重複予約を防ぐ
    syncScheduled = true;
    const run = (): void => {
      if (!syncScheduled) return; // 相方が既に処理済み
      syncScheduled = false;
      syncRafId = null;
      if (syncBackstopId !== null) {
        clearTimeout(syncBackstopId);
        syncBackstopId = null;
      }
      syncNow();
    };
    if (typeof requestAnimationFrame !== 'undefined') syncRafId = requestAnimationFrame(run);
    if (typeof setTimeout !== 'undefined') syncBackstopId = setTimeout(run, SYNC_BACKSTOP_MS);
  };

  // 知らない指定は <textarea> の属性になるので、検査の表は渡さない
  const inst = guard.part<MdEditorInstance, MdEditorProps>(false, (props, _children, _host, given) => {
    // 2.0.0-alpha.57 で無くした指定 (class と style が外の箱に付くので、要らなくなった) と、値の決まった highlight だけは、
    // ほかの部品と同じ文で知らせる
    if (bakedDevMode ?? isDevMode()) {
      checkProps(
        'createUiMdEditor',
        Object.fromEntries(Object.entries(props).filter(([k]) => /^(highlight|wrapper(Class|Style))$/.test(k))),
        { value: 'any', onValueChange: 'any', highlight: { markdown: true, none: true } satisfies Choices<NonNullable<MdEditorProps['highlight']>>, maxHighlightLength: 'any', autoResize: 'any', class: 'any', style: 'any' },
        told,
      );
    }
    const { highlight = 'markdown', maxHighlightLength = 200_000, onValueChange: _onValueChange, class: extraClass, style, key, title, oninput, onscroll, ...rest } = props;
    const value = typeof props.value === 'string' ? props.value : '';
    // `oncompositionend` はここで合成しない — compositionend の同期は handleCompositionEnd の addEventListener が担う
    // (on* プロパティ代入では効かない、上のコメント参照)。利用者が渡した `oncompositionend` は、ほかの指定と同じく
    // そのまま textarea に渡る。
    scheduleSync();

    const textareaNode = uiTextarea({
      ...rest,
      value,
      class: 'ric-md-editor__input',
      // 部品の値を変えてから、渡された oninput を呼ぶ (bind… と同じ順)
      oninput: (ev) => {
        const textarea = ev.target as HTMLTextAreaElement;
        rebuildMirror(textarea);
        valueAt(given).change(textarea.value);
        oninput?.(ev);
      },
      onscroll: (ev) => {
        copyScroll(ev.target as HTMLTextAreaElement);
        onscroll?.(ev);
      },
    });

    const colored = highlight !== 'none' && value.length <= maxHighlightLength;
    const mirrorNode: RicElementNode | null = !colored ? null : pre({ class: 'ric-md-editor__mirror', 'aria-hidden': 'true', island: true });

    return div(
      { key, style, title, class: mergeClass('ric-md-editor', extraClass), 'data-ricdom-md-editor-id': String(id) },
      textareaNode,
      mirrorNode,
    );
  });

  inst.dispose = (): void => {
    if (syncScheduled) {
      syncScheduled = false;
      if (syncRafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(syncRafId);
      syncRafId = null;
      if (syncBackstopId !== null) {
        clearTimeout(syncBackstopId);
        syncBackstopId = null;
      }
    }
    for (const textarea of observed) watch(textarea, false);
    resizeObserver = null;
    guard.dispose();
  };

  return guard.expose(inst);
};
