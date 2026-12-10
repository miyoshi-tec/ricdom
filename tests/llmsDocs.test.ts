// AI 向けの文書 (llms.txt / llms-full.txt) が、原稿・型・版と食い違っていないこと (設計書 §67)。
// 部品の props を足したのに説明を書いていない、版を上げたのに作り直していない、などがここで止まる。
// 載せたコードが動くかは `npm run check:llms` (実ブラウザ) が見る。

import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('llms.txt / llms-full.txt', () => {
  it('作り直した結果と同じ (違ったら npm run build:llms)', () => {
    expect(() => execFileSync(process.execPath, ['scripts/build-llms.mjs', '--check'], { encoding: 'utf-8', stdio: 'pipe' })).not.toThrow();
  }, 60_000);
});
