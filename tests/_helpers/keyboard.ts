// 実ブラウザのテスト専用: キーを押している間の :active を、ブラウザの機能で調べる (2.0.0-alpha.55、押している間だけ 1px 沈む決まり)。
//
// 押す部品は :active の間だけ沈む (src/ui/cssTemplates.ts の PRESS_CSS)。キーボードの Space を押している間に :active に
// なるかは、ブラウザと要素の種類で違う (公開されている資料による。この PC では Firefox が起動しないので確かめていない):
//   - Chromium・WebKit: ボタン・チェックボックス・ラジオのどれも :active になる (Chromium 140・WebKit 26 で確かめた)。
//   - Firefox: ボタンは :active にならない (Mozilla bug 68851、2026-12 時点で NEW。2026-12-20 の CI の Firefox 141 で、
//     Space を押している間のボタンは沈まなかった)。チェックボックスとラジオは Firefox 108 から :active になる
//     (Mozilla bug 1795620、FIXED)。
// テストはブラウザの名前ではなく、この結果で分ける。:active にならない側では、沈まないが押したことにはなる、を確かめる。

import { commands } from '@vitest/browser/context';

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    keyDown: (key: string) => Promise<void>;
    keyUp: (key: string) => Promise<void>;
  }
}

/** Space を押している間の :active を調べる要素の種類 */
export type SpaceKind = 'button' | 'checkbox' | 'radio';

const known = new Map<SpaceKind, boolean>();

/**
 * この種類の要素が、Space を押している間 :active になるか。一時的な要素にフォーカスを置いて Space を押し、
 * :active を見て離す (離すと押したことになるが、要素はすぐ外す)。種類ごとに 1 回だけ調べる。
 * 部品の CSS を読まない素の要素で調べるので、ricdom の規則の結果ではなく、ブラウザの機能を見る。
 * キーが要素に届いた (keydown が来た) ときの結果だけを使う: Firefox では、並んで走るほかのファイルがマウスを使うと、
 * キーがこのページに届かないことがある。2026-12-22 の CI で、届かなかった 1 回を「:active にならない」と覚えて、
 * ラジオのテストが逆の側を確かめて落ちた。
 */
export const spaceMakesActive = async (kind: SpaceKind): Promise<boolean> => {
  const hit = known.get(kind);
  if (hit !== undefined) return hit;
  const el = document.createElement(kind === 'button' ? 'button' : 'input');
  if (el instanceof HTMLInputElement) el.type = kind;
  el.style.cssText = 'position: fixed; top: 0; left: 0;';
  document.body.appendChild(el);
  let arrived = false;
  let active = false;
  el.addEventListener('keydown', () => {
    arrived = true;
  });
  try {
    for (let i = 0; i < 5 && !arrived; i++) {
      el.focus();
      await commands.keyDown(' ');
      try {
        active = el.matches(':active');
      } finally {
        await commands.keyUp(' ');
      }
    }
  } finally {
    el.remove();
  }
  if (!arrived) throw new Error('spaceMakesActive: Space が 5 回とも要素に届かなかった');
  known.set(kind, active);
  return active;
};
