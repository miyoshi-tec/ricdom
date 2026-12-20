// AI 向けの文書 (llms.txt / llms-full.txt) に載せたコードとリンクの検査 (`npm run check:llms`)。設計書 §67。
// 文書と型の食い違いは build-llms.mjs が見る。ここは「載せたコードが本当に動くか」を見る。
//
//   1. コードの断片 (```js と ```ts) を、いまのソースの型で検査する。```js wrong は誤りの例なので飛ばす
//   2. ```html のうち、<!doctype で始まる完成したページを、実ブラウザで開いて操作する。CDN の URL は、
//      手元の dist/ に差し替える (公開前の版は CDN に無いため)。それ以外の外部への要求は失敗にする。
//      ページは開発用のファイル (.iife.js) を読み込む (2.0.0-alpha.51、設計書 §80)。書いたとおりに動かして
//      警告が 0 件であることと、公開するときの形 (.iife.min.js に替えた形) でも同じ操作が通ることを見る
//   3. CDN の URL が指すファイルと、リポジトリの中を指すリンクの先が、実際にある
//   --online を付けると、外のリンクも含めて、すべての URL が 200 を返すか確かめる (公開した後に使う)

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import ts from 'typescript';

const read = (path) => readFileSync(path, 'utf-8').replaceAll('\r\n', '\n');
const { version } = JSON.parse(read('package.json'));
const CDN = `https://cdn.jsdelivr.net/npm/ricdom@${version}/`;
const errors = [];

// 断片は原稿から取る (誤りの例の印が残っているため)。完成したページは、書き出した物から取る
const full = read('llms-full.txt');
const source = read('docs/llms/llms-full.md').replace('{{icons}}', () => full.split('const ICONS = {')[1].split('};')[0]).replaceAll('{{version}}', version).replaceAll('{{cdn}}', `${CDN}dist`);
const snippets = [...source.matchAll(/^```(js|ts)\n([\s\S]*?)^```$/gm)].map((m) => ({ lang: m[1], code: m[2], line: source.slice(0, m.index).split('\n').length }));
const pages = [...`${read('llms.txt')}
${full}`.matchAll(/^```html\n(<!doctype[\s\S]*?)^```$/gm)].map((m) => m[1]);

// --- 1. 断片の型検査
const dir = resolve('node_modules/.cache/llms');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const srcDir = resolve('src').replaceAll('\\', '/');
const paths = { ricdom: [`${srcDir}/index.ts`], 'ricdom/ui': [`${srcDir}/ui/index.ts`], 'ricdom/md-editor': [`${srcDir}/mdEditor/index.ts`], 'ricdom/icons': [`${srcDir}/icons/index.ts`] };
const exportsOf = (file) => [...read(file).matchAll(/^export \{([^}]*)\}/gm)].flatMap((m) => m[1].split(',').map((n) => n.trim()).filter(Boolean));
const TAGS = 'a aside button canvas circle details div form g h1 h2 h3 header input label li line main nav option output p path rect section select small span strong summary svg table tbody td text th thead tr ul';
const prelude = `import * as ricdom from 'ricdom';
import * as ricdomUI from 'ricdom/ui';
import * as ricdomMdEditor from 'ricdom/md-editor';
const { ${exportsOf('src/index.ts').join(', ')} } = ricdom;
const { ${exportsOf('src/ui/index.ts').join(', ')} } = ricdomUI;
const { ${TAGS.replaceAll(' ', ', ')} } = tags;
const { createUiMdEditor } = ricdomMdEditor;
declare const s: any, app: any, it: any, rows: any[], save: () => void, id: any, node: any, window: any, globalThis: any;
`;
const files = snippets.map(({ lang, code, line }, i) => {
  const file = join(dir, `snippet-${i}-line-${line}.ts`);
  const own = /^import /m.test(code); // import から書いてある断片は、それだけで完結している
  writeFileSync(file, own ? code : `${prelude}export const run = async () => {\n${code}\n};\n`);
  return { file, lang, line };
});
pages.forEach((html, i) => {
  const file = join(dir, `page-${i}.ts`);
  writeFileSync(file, `import * as ricdom from 'ricdom';\nimport * as ricdomUI from 'ricdom/ui';\nexport const run = () => {\n${[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n')}\n};\n`);
  files.push({ file, lang: 'js', line: `page ${i}` });
});
for (const lang of ['js', 'ts']) {
  const group = files.filter((f) => f.lang === lang);
  const strict = lang === 'ts';
  const program = ts.createProgram([...group.map((f) => f.file), `${srcDir}/env.d.ts`], {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], strict, noImplicitAny: strict, noEmit: true, skipLibCheck: true, types: [], paths,
  });
  for (const { file, line } of group) {
    const sf = program.getSourceFile(file.replaceAll('\\', '/')) ?? program.getSourceFile(file);
    for (const d of [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)]) {
      const message = ts.flattenDiagnosticMessageText(d.messageText, '\n');
      // JavaScript の例は、JavaScript として正しければよい: DOM の要素の絞り込みと、後から足すキーは見ない
      if (!strict && /on type '(EventTarget|Element|HTMLElement|Node|\{\}|unknown|\{ [^']*\})( & [^']*)?'/.test(message) && /^Property/.test(message)) continue;
      if (!strict && message.startsWith("Argument of type 'any[]'")) continue; // 分割代入の引数から作られる組の型
      // state に書いた名前 ({ theme: 'light' }) は、型の指定が無いと string に広がる。JavaScript では正しい
      // (名前の打ち間違いは、別の文 Type '"…"' is not assignable になるので、ここでは隠れない)
      if (!strict && message.startsWith("Type 'string' is not assignable to type")) continue;
      errors.push(`型: 原稿 ${line} 行目の断片: ${message.split('\n').slice(0, 3).join(' / ').slice(0, 400)}`);
    }
  }
}

// --- 2. 完成したページを操作する (題名ごとに、見て分かる結果を確かめる)
const byRole = (page, role, name) => page.getByRole(role, { name, exact: true });
const settle = (page, ms = 120) => page.waitForTimeout(ms);
const expect = (ok, what) => { if (!ok) throw new Error(what); };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const SCENARIOS = {
  // llms.txt の短い例 (<title> が無い)
  '(題名なし)': async (page) => {
    await page.getByLabel('New item').fill('Milk');
    await byRole(page, 'button', 'Add').click();
    await settle(page);
    expect((await page.locator('li').innerText()) === 'Milk' && (await page.getByLabel('New item').inputValue()) === '', '項目が足されない');
  },
  // llms.txt の 2 つ目の例 (state に置く部品: タブ、フォームのある dialog、行ごとのメニュー、テーマ)
  Members: async (page) => {
    await byRole(page, 'button', 'Actions for Ren').click();
    await byRole(page, 'menuitem', 'Edit…').click();
    await settle(page, 400);
    await page.getByRole('dialog').getByLabel('Name').fill('Rei');
    await page.getByRole('dialog').getByLabel('Active').check();
    await byRole(page, 'button', 'Save').click();
    await settle(page, 500);
    expect((await page.getByRole('dialog').count()) === 0 && (await page.locator('li').nth(1).innerText()).startsWith('Rei'), '保存が一覧に出ない');
    await byRole(page, 'button', 'Actions for Aoi').click();
    await byRole(page, 'menuitem', 'Delete').click();
    await settle(page);
    expect((await page.locator('li').count()) === 1, '削除が効かない');
    await byRole(page, 'tab', 'Active').click();
    await settle(page);
    expect((await page.locator('li').count()) === 1, 'タブの絞り込みが効かない');
    await page.getByLabel('Theme').selectOption('dark');
    await settle(page);
    expect((await page.locator('#app').getAttribute('data-ricdom-theme')) === 'dark', 'テーマが変わらない');
  },
  Starter: async (page) => {
    await page.getByLabel('Your name').fill('Rin');
    await settle(page);
    expect(await page.getByText('Hello, Rin').isVisible(), '入力が見出しに出ない');
    await byRole(page, 'button', 'Save').click();
    await page.getByText('Saved Rin').waitFor({ timeout: 2000 });
  },
  Counter: async (page) => {
    await byRole(page, 'button', '+').click();
    await settle(page);
    expect((await page.locator('output').innerText()) === '1', '+ を押しても 1 にならない');
  },
  'To-do list': async (page) => {
    const input = page.getByLabel('New item');
    for (const text of ['Milk', 'Bread']) { await input.fill(text); await input.press('Enter'); await settle(page); expect((await input.inputValue()) === '', '足した後、入力欄が空にならない'); }
    await page.getByLabel('Milk', { exact: true }).check();
    await settle(page);
    expect(await page.getByText('1 of 2 done').isVisible(), '進み具合が出ない');
    await byRole(page, 'tab', 'Open').click();
    await settle(page);
    expect((await page.getByRole('checkbox').count()) === 1, '絞り込みが効かない');
    await byRole(page, 'tab', 'All').click();
    await settle(page);
    await byRole(page, 'button', 'Delete Bread').click();
    await settle(page);
    await page.reload();
    expect((await page.getByRole('checkbox').count()) === 1 && (await page.getByRole('checkbox').isChecked()), '再読み込みで残らない');
  },
  'Form with a confirmation dialog': async (page) => {
    await byRole(page, 'button', 'Review and send').click();
    await settle(page);
    expect(await page.getByText('Enter your name.').isVisible(), '誤りが出ない');
    await page.locator('#name').fill('Rin');
    await page.locator('#email').fill('rin@example.com');
    await page.getByRole('slider', { name: 'Urgency' }).fill('5');
    await page.locator('#topic').selectOption('support');
    await page.getByLabel('I agree to the privacy policy').check();
    await byRole(page, 'button', 'Review and send').click();
    await settle(page, 400);
    expect(await page.getByRole('dialog').getByText('rin@example.com').isVisible(), '確認のダイアログに内容が出ない');
    await byRole(page, 'button', 'Send').click();
    await page.getByText('Sent. Thank you!').waitFor({ timeout: 3000 });
    await settle(page, 500);
    expect((await page.getByRole('dialog').count()) === 0 && (await page.locator('#name').inputValue()) === '', '送った後に元へ戻らない');
  },
  'Themes and a responsive layout': async (page) => {
    // テーマは state の部品で、アプリのマウント先 (#app) に当たる。body には触らない
    const accent = () => page.evaluate(() => document.getElementById('app').style.getPropertyValue('--ric-color-accent'));
    for (const palette of ['dark', 'glass', 'light']) {
      await page.locator('#palette').selectOption(palette);
      await settle(page);
      expect((await page.locator('#app').getAttribute('data-ricdom-theme')) === palette, `テーマ ${palette} にならない`);
    }
    expect((await page.locator('body').getAttribute('data-ricdom-theme')) === null, 'body にテーマが当たった');
    await page.getByLabel('Our accent color').check();
    await settle(page);
    expect((await accent()) === '#be185d', '自分のアクセント色にならない');
    await page.getByLabel('Our accent color').uncheck();
    await settle(page);
    expect((await accent()) !== '#be185d', '自分のアクセント色が外れない');
    await page.locator('#fontSize').selectOption('18px');
    await settle(page);
    expect((await page.evaluate(() => getComputedStyle(document.getElementById('app')).fontSize)) === '18px', '文字の大きさが変わらない');
    const columns = () => page.evaluate(() => getComputedStyle(document.querySelector('.ric-grid')).gridTemplateColumns.split(' ').length);
    expect((await columns()) > 1, '広い画面で 1 列');
    await page.setViewportSize({ width: 360, height: 700 });
    await settle(page);
    expect((await columns()) === 1, '狭い画面で 1 列にならない');
  },
  Animation: async (page) => {
    const bar = page.locator('.bar').first();
    const before = await bar.elementHandle();
    await byRole(page, 'button', 'Shuffle').click();
    await settle(page);
    expect(await bar.evaluate((el, old) => el === old, before), '棒の要素が作り直された');
    const angle = () => page.locator('.hand').getAttribute('transform');
    const start = await angle();
    await byRole(page, 'button', 'Run').click();
    await settle(page, 300);
    await byRole(page, 'button', 'Pause').click();
    await settle(page);
    const paused = await angle();
    await settle(page, 200);
    expect(start !== paused && paused === (await angle()), '動かない、または止まらない');
  },
  'JSON editor': async (page) => {
    const text = page.getByLabel('JSON text');
    await page.getByLabel('size.module', { exact: true }).fill('3');
    await settle(page);
    expect(JSON.parse(await text.inputValue()).size.module === 3, '木の変更が文字に出ない');
    await byRole(page, 'button', 'Delete tags.0').click();
    await settle(page);
    expect(JSON.parse(await text.inputValue()).tags.join() === 'spur', '要素が消えない');
    await text.fill('{"a": [1, {"b": true}]');
    await settle(page);
    expect((await page.locator('.error').innerText()) !== '', '誤った JSON の知らせが出ない');
    await text.fill('{"a": [1, {"b": true}]}');
    await settle(page);
    expect((await page.locator('.error').innerText()) === '' && (await page.getByLabel('a.0', { exact: true }).inputValue()) === '1', '文字の変更が木に出ない');
  },
  'SVG editor': async (page) => {
    await byRole(page, 'button', '+ rect').click();
    await settle(page);
    const shape = page.locator('svg.canvas rect');
    const x = Number(await shape.getAttribute('x'));
    const box = await shape.boundingBox();
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 10, { steps: 5 });
    await page.mouse.up();
    await settle(page);
    expect(Number(await shape.getAttribute('x')) > x, 'ドラッグで動かない');
    await page.locator('[data-ricdom-tweak-key="width"] input').fill('120');
    await page.locator('[data-ricdom-tweak-key="width"] input').blur();
    await settle(page);
    expect((await shape.getAttribute('width')) === '120', '欄の値が図形に出ない');
    for (let i = 0; i < 20 && (await byRole(page, 'button', 'Undo').isEnabled()); i++) { await byRole(page, 'button', 'Undo').click(); await settle(page, 60); }
    expect((await shape.count()) === 0 && (await page.locator('svg.canvas circle').count()) === 1, '元に戻らない');
  },
};

const MIME = { js: 'text/javascript', css: 'text/css' };
const browser = await chromium.launch();
const seen = new Set();
for (const html of pages) {
  const title = /<title>(.*?)<\/title>/.exec(html)?.[1] ?? '(題名なし)';
  seen.add(title);
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((src) => src.startsWith(CDN));
  if (!scripts.length || scripts.some((src) => !src.endsWith('.iife.js'))) errors.push(`ページ「${title}」: 例は開発用のファイル (.iife.js) を読み込む: ${scripts.join(', ')}`);
  // '開発用' は書いたとおり。'本番用' は、公開するときの形 (ファイル名に .min を足した形)
  for (const build of ['開発用', '本番用']) {
    const context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(`例外: ${e.message}`));
    // 開発用の警告が出る書き方も誤りとする
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('window.hljs')) problems.push(`console: ${m.text()}`); });
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url === 'http://llms.test/') return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
      if (url === 'http://llms.test/favicon.ico') return route.fulfill({ status: 204 });
      const written = url.startsWith(CDN) && url.slice(CDN.length);
      const file = written && build === '本番用' ? written.replace('.iife.js', '.iife.min.js') : written;
      if (file && existsSync(file)) return route.fulfill({ body: readFileSync(file), contentType: MIME[file.split('.').pop()] });
      problems.push(`読めない URL: ${url}`);
      return route.abort();
    });
    try {
      await page.goto('http://llms.test/');
      if (!SCENARIOS[title]) throw new Error('操作の手順が SCENARIOS に無い');
      await SCENARIOS[title](page);
      await page.setViewportSize({ width: 360, height: 700 });
      await settle(page);
      expect(await noOverflow(page), '幅 360px で横にはみ出す');
    } catch (e) {
      problems.push(e.message.split('\n')[0]);
    }
    errors.push(...problems.map((p) => `ページ「${title}」(${build}): ${p}`));
    await context.close();
  }
}
await browser.close();
for (const title of Object.keys(SCENARIOS)) if (!seen.has(title)) errors.push(`SCENARIOS の「${title}」が、文書に無い`);

// --- 3. リンク
const REPO = 'https://github.com/miyoshi-tec/ricdom/blob/main/';
// サンプルと文書は、この版のタグのものを指す (版を固定した文書から、別の版のサンプルに飛ばないように)
const RAW = `https://raw.githubusercontent.com/miyoshi-tec/ricdom/v${version}/`;
const SITE = 'https://miyoshi-tec.github.io/ricdom/';
const urls = new Set();
for (const file of ['llms.txt', 'llms-full.txt']) for (const [url] of read(file).matchAll(/https:\/\/[^\s"'`<>)\]]+/g)) urls.add(url.replace(/[.,;:]$/, '').replace(/#.*$/, ''));
for (const url of urls) {
  const local = url.startsWith(CDN) ? url.slice(CDN.length) : url.startsWith(REPO) ? url.slice(REPO.length) : url.startsWith(RAW) ? url.slice(RAW.length) : url.startsWith(SITE) ? `_site/${url.slice(SITE.length)}` : null;
  if (local && !existsSync(local)) errors.push(`リンク先が無い: ${url}`);
  // npmjs.com は、プログラムからの要求にいつも 403 を返すので除く
  if (process.argv.includes('--online') && !/example\.com|npmjs\.com/.test(url)) {
    const status = await fetch(url, { redirect: 'follow' }).then((r) => r.status, (e) => e.message);
    if (status !== 200) errors.push(`${status}: ${url}`);
  }
}

if (errors.length) {
  console.error(`[check-llms] ${errors.length} 件:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`[check-llms] OK: 断片 ${snippets.length} 個を型検査、ページ ${pages.length} 枚を実ブラウザで操作 (開発用と本番用)、URL ${urls.size} 個`);
