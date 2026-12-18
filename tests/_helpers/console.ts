// console.warn / console.error に出たものを受け取るヘルパー (jsdom の unit でも、実ブラウザのテストでも使える)。
//
// unit では、受け取っていない console.warn / console.error が 1 件でも出たテストは落ちる
// (tests/_helpers/setupUnit.ts)。警告やエラーが出るのが正しいテストは、ここの captureConsole で受け取って、
// 出た内容を assert する。受け取ったものは画面にも出ないし、「受け取っていない出力」にも数えない。
import { vi } from 'vitest';
import type { MockInstance } from 'vitest';

export type ConsoleLevel = 'warn' | 'error';

/** 廃止予定の書き方「render の外で部品を呼んで変える」(`s.dlg({ open: true })`) の知らせに入っている文 */
export const CALL_TO_CHANGE = 'outside render to change it';

/**
 * 廃止予定の書き方の動きを確かめるテストで、その知らせだけを受け取る (2.0.0-alpha.51)。
 * ほかの console.warn は今までどおりで、受け取らなければテストが落ちる。知らせそのものは
 * tests/ui/callToChangeDeprecated.test.ts が見る。2.0.0 で書き方を削除するときに、これを使っているテストごと消す。
 */
export const allowCallToChange = (): void => {
  const pass = console.warn; // unit では tests/_helpers/setupUnit.ts の記録係
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (!String(args[0]).includes(CALL_TO_CHANGE)) pass(...args);
  });
};

export type CapturedConsole = {
  /** 出たメッセージを、出た順に返す。1 回の呼び出しが 1 件で、引数は文字列にして空白でつなぐ (画面に出る形と同じ) */
  messages: () => string[];
  /** `text` を含むメッセージだけを返す */
  matching: (text: string) => string[];
  /** `text` を含むメッセージが 1 件でも出たか */
  said: (text: string) => boolean;
  /** ここまでに受け取ったものを捨てる (受け取りは続ける) */
  clear: () => void;
  /** 受け取るのをやめて、console を元に戻す。`vi.restoreAllMocks()` でも戻る。受け取ったメッセージは、戻したあとも読める */
  restore: () => void;
  /** vitest の spy そのもの (`toHaveBeenCalledTimes` や `mock.calls` を使うとき。こちらの記録は、元に戻すと消える) */
  spy: MockInstance;
};

/**
 * `console.warn` か `console.error` を受け取りはじめる。テストの中か beforeEach で呼ぶ
 * (ファイルの先頭や beforeAll で呼ぶと、setupUnit.ts がテストごとに console を入れ替えるので受け取れない)。
 *
 * ```ts
 * const warn = captureConsole('warn');
 * createApp('#app', state, render, { portalto: el });
 * expect(warn.said('createApp has no option "portalto"')).toBe(true);
 * warn.restore();
 * ```
 */
export const captureConsole = (level: ConsoleLevel): CapturedConsole => {
  // spy の mock.calls は mockRestore で消えるので、メッセージは自分で持つ (try/finally で元に戻してから assert する書き方でも読める)
  let seen: string[] = [];
  const spy = vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
    seen.push(args.map(String).join(' '));
  });
  const messages = (): string[] => [...seen];
  const matching = (text: string): string[] => messages().filter((m) => m.includes(text));
  return {
    messages,
    matching,
    said: (text) => matching(text).length > 0,
    clear: () => {
      seen = [];
      spy.mockClear();
    },
    restore: () => {
      spy.mockRestore();
    },
    spy,
  };
};
