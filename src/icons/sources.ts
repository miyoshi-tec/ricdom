// 同梱アイコンの由来 (公開 API ではない。`ricdom-icon` CLI が帰属コメントを付けるのに使う)
//
// 2026-12-12 に、Feather 4.29.2 と Lucide (0.300.0 / 0.460.0) の全アイコンと、48px で描いた
// 画素の重なりで比べて決めた。結果の表と、Feather (MIT)・Lucide (ISC) の許諾文の全文は
// THIRD_PARTY_NOTICES.md にある。
//
// - 'feather': Feather のアイコンと同じ形 (数字の丸めだけの違い)、または Feather の形を元に
//   座標を変えたもの (loader)。Lucide は Feather から分かれたので、Lucide にも同じ形がある
//   ものは先にある Feather にした。
// - 'lucide': Feather に無く、Lucide と同じ形、または Lucide の形を元に変えたもの (eye)。
// - 'original': どちらのアイコンとも形が違う。
//
// アイコンを足したら、ここと THIRD_PARTY_NOTICES.md の表の両方に書く
// (tests/icons/sources.test.ts が食い違いを検査する)。

export type IconSource = 'feather' | 'lucide' | 'original';

/** 元のケバブケース名 (ICONS_BY_NAME のキー) → 由来。 */
export const ICON_SOURCES: Readonly<Record<string, IconSource>> = {
  'arrow-down': 'feather',
  'arrow-left': 'feather',
  'arrow-right': 'feather',
  'arrow-up': 'feather',
  'arrow-up-down': 'lucide',
  check: 'feather',
  'chevron-down': 'feather',
  'chevron-left': 'feather',
  'chevron-right': 'feather',
  'chevron-up': 'feather',
  'circle-check': 'lucide',
  'circle-dot': 'original',
  'circle-x': 'feather',
  contrast: 'lucide',
  download: 'feather',
  'external-link': 'feather',
  eye: 'lucide',
  info: 'feather',
  loader: 'feather',
  menu: 'lucide',
  minus: 'feather',
  'more-horizontal': 'original',
  'more-vertical': 'original',
  pencil: 'feather',
  play: 'original',
  plus: 'feather',
  search: 'original',
  send: 'feather',
  square: 'original',
  'trash-2': 'feather',
  'triangle-alert': 'feather',
  upload: 'feather',
  'window-maximize': 'original',
  'window-minimize': 'feather',
  'window-restore': 'original',
  x: 'feather',
};
