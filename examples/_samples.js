// Single source of truth for the sample list: examples/index.html renders it and _nav.js builds
// the prev/next links from it. Titles and blurbs carry both languages inline ({ en, ja }) so
// this file needs no ricdomI18n dictionary.
//
// scripts/examplesSmoke.mjs checks that every examples/NN-*.html file has an entry here and
// vice versa, so adding a sample means: create the page, add one line below.
//
// The order is "most used first, then by difficulty": the basics (01-04), components that keep
// state (05-07), themes and the larger components (08-10), then how ricdom fits into a page and
// how lists are reconciled (11-12), the less common floating components (13), three small but
// complete tools built from all of the above (14-16), a board game animated with CSS (17), and
// small animation examples, one per use (18).
window.RICDOM_SAMPLES = [
  {
    file: '01-hello.html',
    title: { en: 'Hello', ja: 'Hello' },
    blurb: {
      en: 'The smallest app: one <script> tag and a counter (core only).',
      ja: '最小のアプリ: <script> 1 本とカウンター (コアのみ)。',
    },
  },
  {
    file: '02-button-text-icon.html',
    title: { en: 'Buttons, text, icons and themes', ja: 'ボタン・テキスト・アイコン・テーマ' },
    blurb: {
      en: 'The first UI components: uiButton, uiText, uiIcon, and createTheme to give one box its own theme, density and font size.',
      ja: '最初の UI 部品: uiButton・uiText・uiIcon と、箱 1 つに別のテーマ・密度・文字サイズを当てる createTheme。',
    },
  },
  {
    file: '03-forms.html',
    title: { en: 'Forms', ja: 'フォーム' },
    blurb: {
      en: 'Input, textarea, checkbox, radio, select, range, colour and progress, wired to state with oninput / onchange (and the bind* shorthand).',
      ja: '入力欄・テキストエリア・チェックボックス・ラジオ・セレクト・スライダー・色・進捗棒を、oninput / onchange で状態につなぐ (短く書く bind* も)。',
    },
  },
  {
    file: '04-layout.html',
    title: { en: 'Layout', ja: 'レイアウト' },
    blurb: {
      en: 'uiRow, uiCol, uiGrid, uiPanel and uiSeparator: boxes that line things up.',
      ja: 'uiRow・uiCol・uiGrid・uiPanel・uiSeparator: 並べるための箱。',
    },
  },
  {
    file: '05-dialog-toast.html',
    title: { en: 'Dialog and toast', ja: 'ダイアログとトースト' },
    blurb: {
      en: 'Components that keep state, placed in the app\'s state: a modal dialog that traps and returns the focus, toasts, and moving the focus to a field that has just appeared.',
      ja: '状態を持つ部品を、アプリの state に置く: フォーカスを閉じ込めて元に戻すモーダルダイアログ、トースト、いま現れた入力欄へのフォーカスの移動。',
    },
  },
  {
    file: '06-splitter-scroll-pane.html',
    title: { en: 'Splitter and scroll pane', ja: 'スプリッターとスクロールペイン' },
    blurb: {
      en: 'Resizable panels, a splitter inside a splitter, and panes that follow their newest line.',
      ja: '大きさを変えられるパネル、スプリッターの入れ子、最新の行を追いかけるペイン。',
    },
  },
  {
    file: '07-tabs-accordion.html',
    title: { en: 'Tabs and accordion', ja: 'タブとアコーディオン' },
    blurb: {
      en: 'createUiTabs and createUiAccordion: the component keeps what is selected, or follows your own state.',
      ja: 'createUiTabs と createUiAccordion。選択を部品が持つ書き方と、自分の状態に従わせる書き方。',
    },
  },
  {
    file: '08-themes.html',
    title: { en: 'Themes and frosted glass', ja: 'テーマとフロストガラス' },
    blurb: {
      en: 'All 7 bundled themes, including glass / glass-dark over a CSS wallpaper.',
      ja: '同梱の 7 テーマ。壁紙の上の glass / glass-dark (フロストガラス) を含む。',
    },
  },
  {
    file: '09-markdown.html',
    title: { en: 'Markdown', ja: 'Markdown' },
    blurb: {
      en: 'uiMdPre and uiCodePre to show Markdown and code, ricdom/md-editor to edit it.',
      ja: 'Markdown とコードを表示する uiMdPre・uiCodePre と、編集する ricdom/md-editor。',
    },
  },
  {
    file: '10-tweak-panel.html',
    title: { en: 'Tweak panel', ja: 'Tweak パネル' },
    blurb: {
      en: 'createUiTweakPanel: a dat.GUI-style parameter panel with live output.',
      ja: 'createUiTweakPanel: dat.GUI 風のパラメータ調整パネル。即時に出力へ反映。',
    },
  },
  {
    file: '11-multiple-apps-islands.html',
    title: { en: 'Apps inside an existing page', ja: '既存のページにアプリを埋め込む' },
    blurb: {
      en: 'Small apps inside a hand-written page, a canvas that ricdom leaves alone, and portalTo.',
      ja: '手書きのページに差し込む小さなアプリ、ricdom が触らない canvas、portalTo。',
    },
  },
  {
    file: '12-keys-lists.html',
    title: { en: 'Lists and key', ja: 'リストと key' },
    blurb: {
      en: 'Adding, removing and reordering list items: what key changes, shown with live DOM elements.',
      ja: 'リストの追加・削除・並べ替え: key で何が変わるかを、実際の DOM 要素で確かめる。',
    },
  },
  {
    file: '13-menu-popover-tooltip.html',
    title: { en: 'Menu, popover, tooltip, collapse box', ja: 'メニュー・ポップオーバー・ツールチップ・折りたたみ' },
    blurb: {
      en: 'Menus (on every row and on right-click too), popover panels, tooltips and a collapsing box.',
      ja: 'メニュー (行ごと・右クリックも)、ポップオーバーのパネル、ツールチップ、折りたたむ箱。',
    },
  },
  {
    file: '14-json-editor.html',
    title: { en: 'JSON editor', ja: 'JSON エディタ' },
    blurb: {
      en: 'A small complete tool: a JSON tree edited in place, with a path model, state that is replaced instead of changed, undo and redo, and full keyboard use.',
      ja: '小さいけれど一通り動く道具: JSON の木をその場で編集。path モデル、書き換えずに差し替える状態、元に戻す・やり直す、キーボードだけでの操作。',
    },
  },
  {
    file: '15-ai-chat.html',
    title: { en: 'AI chat', ja: 'AI チャット' },
    blurb: {
      en: 'A chat that draws a streamed reply as Markdown while it arrives: a demo mode that needs no server, and a settings dialog for OpenAI-compatible servers.',
      ja: '届いている途中の応答を Markdown で描くチャット。サーバー不要のデモと、OpenAI 互換サーバーの接続設定ダイアログつき。',
    },
  },
  {
    file: '16-svg-editor.html',
    title: { en: 'SVG editor', ja: 'SVG エディタ' },
    blurb: {
      en: 'The objects in the state are the SVG: drag and resize shapes, edit their attributes, undo and redo.',
      ja: '状態のオブジェクトがそのまま SVG になる: 図形を動かして変形し、属性を編集し、元に戻す・やり直す。',
    },
  },
  {
    file: '17-board-game.html',
    title: { en: 'Board game', ja: 'ボードゲーム' },
    blurb: {
      en: 'Reversi with stones that turn over: CSS transitions on elements that stay, and a next move that waits until the animations have ended.',
      ja: '石が裏返るリバーシ: ページに残る要素に CSS の transition を掛け、アニメーションが終わるのを待ってから次の手に進む。',
    },
  },
  {
    file: '18-animation.html',
    title: { en: 'Animation', ja: 'アニメーション' },
    blurb: {
      en: 'Twelve small apps, one per use: appear, hide, leave, reorder, open to the height of the content, follow the pointer, and with the components. CSS and the theme\'s --ric-duration, code that can be copied on its own.',
      ja: '用途ごとの小さなアプリ 12 個: 登場・隠す・消える・並べ替え・中身の高さまで開く・ポインタに付いていく・標準の部品と一緒に。CSS とテーマの --ric-duration で書き、見本ごとにコードをコピーできる。',
    },
  },
];
