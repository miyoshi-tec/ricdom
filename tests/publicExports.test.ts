// コアの公開口に出している物 (2.0.0-alpha.43 で内部の関数 8 個を外した、設計書 §68)。増やすときは、ここも変える。
import { expect, it } from 'vitest';
import * as core from '../src/index.js';

it('ricdom が公開する値は 5 個だけ', () => {
  expect(Object.keys(core).sort()).toEqual(['component', 'createApp', 'createNoopApp', 'tags', 'version']);
});
