// unit (jsdom) の全テストファイルの前に読まれる設定 (vitest.config.ts の unit の setupFiles)。
// 実ブラウザのテスト (tests/browser/) には掛からない。
//
// 1. 受け取っていない console.warn / console.error が出たテストを落とす。
//    通っているのに警告やエラーが流れるテストは、「出るのが正しい」のか「直すべき」のかが出力から分からず、
//    新しく増えた警告も埋もれる。出るのが正しいテストは、captureConsole (tests/_helpers/console.ts) か
//    vi.spyOn(console, 'warn').mockImplementation(() => {}) で受け取って、内容を assert する。
//    受け取りは、ここで入れる記録用の関数の上に重なるので、受け取ったものは記録されない。
// 2. ricdom-ui.css を読み込んだページにする。
//    ricdom/ui の部品は、最初に登録されたときにスタイルシートが見当たらないと
//    「ricdom-ui.css does not seem to be loaded」と 1 回知らせる (src/ui/injectStyles.ts の warnIfStylesMissing)。
//    読み込みの判定の 1 つが <link href="…ricdom-ui.css"> なので、それを head に置く
//    (jsdom は外部のファイルを取りに行かないので、置くだけ)。
//    この警告そのもののテスト (tests/ui/injectStyles.test.ts) は、自分の beforeEach で head を空にしてから始める。
// 3. vi.stubEnv で変えた環境変数 (NODE_ENV など) を、テストごとに元に戻す。
import { afterEach, beforeEach, vi } from 'vitest';

const LEVELS = ['warn', 'error'] as const;
type Level = (typeof LEVELS)[number];

let recorded: string[] = [];
const originals: Partial<Record<Level, typeof console.warn>> = {};

beforeEach(() => {
  recorded = [];
  for (const level of LEVELS) {
    originals[level] = console[level];
    console[level] = (...args: unknown[]): void => {
      recorded.push(`console.${level}: ${args.map(String).join(' ')}`);
    };
  }
  if (typeof document !== 'undefined' && !document.head.querySelector('link[href$="ricdom-ui.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'ricdom-ui.css';
    document.head.appendChild(link);
  }
});

// afterEach は、あとに登録したものから先に走る (vitest の既定)。ここはどのテストファイルよりも先に登録されるので、
// テストファイルの afterEach (アプリの破棄や spy の片付け) がすべて終わったあとに走る。
afterEach(() => {
  for (const level of LEVELS) {
    const original = originals[level];
    if (original) console[level] = original;
  }
  vi.unstubAllEnvs();
  if (recorded.length > 0) {
    const messages = recorded;
    recorded = [];
    throw new Error(
      `このテストは、受け取っていない console 出力を ${messages.length} 件出した。\n` +
        '出るのが正しいなら captureConsole (tests/_helpers/console.ts) で受け取って assert する。そうでなければ、出る原因を直す。\n' +
        messages.map((m) => `  ${m}`).join('\n'),
    );
  }
});
