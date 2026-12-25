// 実ブラウザ: `<script>` で読む 6 本が作るグローバル (`ricdom`・`ricdomUI`・`ricdomMdEditor`) の形。
//
// 決まりは `import * as ricdom from 'ricdom'` と同じ: 中の名前は、公開 API の全部で、変えられない・消せない・足せない。
// 黙って上書きできると、アプリの別の所の `ricdom.createApp = …` が、離れた所の描画を変える。
// 開発用と本番用で形が違うと、開発中に気づかない。グローバルそのものは差し替えられる (アプリのテストが偽物を入れるため)。
//
// dist は事前にビルドされている必要がある (package.json の `pretest:browser`)。
import { describe, expect, it } from 'vitest';
import { commands } from '@vitest/browser/context';
import * as core from '../../src/index.js';
import * as mdEditor from '../../src/mdEditor/index.js';
import * as ui from '../../src/ui/index.js';

const files: [name: string, file: string, api: object][] = [
  ['ricdom', 'ricdom', core],
  ['ricdomUI', 'ricdom-ui', ui],
  ['ricdomMdEditor', 'ricdom-md-editor', mdEditor],
];

describe.each(files.flatMap(([name, file, api]) => ['.iife.js', '.iife.min.js'].map((end) => [`${file}${end}`, name, api] as const)))('%s のグローバル', (file, name, api) => {
  const load = async (): Promise<Record<string, unknown>> => {
    const script = document.createElement('script');
    script.textContent = await commands.readFile(`dist/${file}`);
    document.head.appendChild(script);
    script.remove();
    return (window as unknown as Record<string, Record<string, unknown>>)[name]!;
  };

  it('名前は、公開 API の全部', async () => {
    expect(Object.keys(await load()).sort()).toEqual(Object.keys(api).sort());
  });

  it('名前を変えられない・消せない・足せない (strict のコードでは TypeError、そうでなければ何も起きない)', async () => {
    const it = await load();
    for (const key of Object.keys(api)) {
      const before = it[key];
      expect(() => { it[key] = 1; }).toThrow(TypeError);
      expect(() => { delete it[key]; }).toThrow(TypeError);
      expect(() => Object.defineProperty(it, key, { value: 1 })).toThrow(TypeError);
      new Function('it', 'key', 'it[key] = 1; delete it[key];')(it, key);
      expect(it[key]).toBe(before);
    }
    expect(() => { it.added = 1; }).toThrow(TypeError);
    expect('added' in it).toBe(false);
  });

  it('グローバルそのものは、差し替えられる', async () => {
    await load();
    const fake = {};
    const globals = window as unknown as Record<string, unknown>;
    globals[name] = fake;
    expect(globals[name]).toBe(fake);
    expect(await load()).not.toBe(fake); // 読み直すと本物に戻る
  });
});
