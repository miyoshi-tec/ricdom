// docs サイト + examples のスモークテスト (2.0.0-alpha.3 の examples 版を、サイト化に合わせて拡張)。
//
// `examples/` はビルド不要を証明する生 HTML デモ、`site/` はそのデモ集を束ねるドキュメントサイト
// (どちらも ricdom 自身で描画する)。本物のビルド成果物を本物のブラウザで開いて初めて分かる種類の
// 壊れ方 (dist/ のパス間違い、IIFE のグローバル名食い違い、CSS の読み込み漏れ、Markdown の fetch
// 失敗 等) を確認する。
//
// 対象は `npm run build:site` が作る `_site/` (package.json の `pretest:examples` が
// build → build-site → check:i18n を先に回す)。Node 組み込みの http で `_site/` を配信し、
// Playwright (devDependency) で各ページを開いて確認する:
//   - 全ページ: console error / pageerror が 0 件
//   - examples/*.html (アンダースコア始まり以外): `button[aria-haspopup]` を順にクリックして
//     開いた menu/dialog (ボタンに付いていれば popover も) の本体 rect が viewport 内、Escape で閉じる
//   - サンプル (NN-*.html): #ricdom-nav にテーマ <select> (7 択) と言語 <select> (2 択)、
//     Source ボタンでソースのダイアログが開く、言語/テーマの切替が反映される
//   - _samples.js の一覧と NN-*.html が 1 対 1 で一致する
//   - tutorial.html: en / ja の両方で h2 が 5 個以上、ライブデモの iframe が 3 個以上で中身が動いている
//     (en は ja の訳で、同じ `html live` フェンスを持つ)
//   - spec.html / guide.html: h2 が 5 個以上、icons.html: アイコンのセルが 30 個以上
//   - 2026-12-08 の外部レビューで足したもの (設計書 §64):
//     - index.html: JavaScript なしで読める入口 (概要・版・最小の例・Markdown への直リンク) が HTML に
//       そのまま書いてあり、JavaScript が動くと隠れる。「まず動かす」の節に、版を固定した例と
//       `npm install ricdom@alpha` がある
//     - tutorial.html: 「英語版は TUTORIAL.md」(逆も) を押すと言語が切り替わる (`?lang=`)。本文の
//       サンプルへのリンクは、GitHub のソースではなくサイトの中のサンプル一覧へ行く
//     - `?lang=en` / `?lang=ja` で言語を URL から指定できる (保存した言語より優先)
//     - guide.html / spec.html: 日本語表示でも本文は英語なので、本文に lang="en" が付く。
//       guide の CHANGELOG へのリンクは GitHub へ行く (サイトの中の生の .md ではなく)
//     - icons.html: ricdom を入れていない場所で動く `npx --package=ricdom@alpha ricdom-icon` を案内する

import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { chromium } from 'playwright';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const siteDir = join(repoRoot, '_site');
const examplesDir = join(siteDir, 'examples');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

// _site/ を素朴に配信する静的サーバ (examples は `../dist/`、site は `dist/` を相対パスで参照する)。
const startServer = () =>
  new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const relPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
        const filePath = join(siteDir, relPath || 'index.html');
        const body = await readFile(filePath);
        res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end('not found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

// Playwright の boundingBox() は {x, y, width, height} を返す — left/top/right/bottom に揃えて判定する。
const rectWithinViewport = (box, vw, vh, margin = 2) => {
  const left = box.x;
  const top = box.y;
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  return left >= -margin && top >= -margin && right <= vw + margin && bottom <= vh + margin;
};

// ページを開き、console error / pageerror / 失敗したリクエストを集める。
// lang を渡すと ricdom-site.lang を先に localStorage へ入れて、その言語で開く。
const openPage = async (browser, baseUrl, path, { lang, javaScriptEnabled = true } = {}) => {
  const context = await browser.newContext({ locale: 'en-US', javaScriptEnabled });
  if (lang) {
    // init script は sandbox 付き iframe (localStorage 不可) でも走るので try で囲む
    await context.addInitScript((l) => {
      try { localStorage.setItem('ricdom-site.lang', l); } catch { /* sandboxed frame */ }
    }, lang);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(5000); // 要素が無いとき、既定の 30 秒を待たずに「無い」と報告する
  const problems = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${String(err)}`));
  page.on('requestfailed', (req) => {
    // 読み込みの途中でページを移ると、ブラウザが取り消す (失敗ではない。ファイルが無ければ下の 404 で分かる)
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`request failed: ${req.url()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url()}`);
  });
  await page.goto(`${baseUrl}/${path}`, { waitUntil: 'load' });
  await page.waitForTimeout(150); // createApp の初回同期描画 + 初期 rAF が落ち着くのを待つ
  return { page, context, problems };
};

// 共通ナビ (#ricdom-nav) の確認: テーマ 7 択 + 言語 2 択。
const checkNav = async (page, issues) => {
  const nav = page.locator('#ricdom-nav');
  if ((await nav.count()) === 0) {
    issues.push('#ricdom-nav がない');
    return false;
  }
  const selects = nav.locator('select');
  const n = await selects.count();
  if (n !== 2) {
    issues.push(`#ricdom-nav の <select> が ${n} 個 (期待: 2)`);
    return false;
  }
  const themeOptions = await selects.nth(0).locator('option').count();
  const langOptions = await selects.nth(1).locator('option').count();
  // パレット 7 個と、OS の明暗に合わせる 'auto' (2.0.0-alpha.55) の 8 個
  if (themeOptions !== 8) issues.push(`テーマ <select> の選択肢が ${themeOptions} 個 (期待: 8)`);
  if (langOptions !== 2) issues.push(`言語 <select> の選択肢が ${langOptions} 個 (期待: 2)`);
  return true;
};

// aria-haspopup の付いたボタン (サンプルではメニューを開くボタンと、05 のダイアログを開くボタン) を順に押して、
// 開いた本体の rect と Escape を確認する。
// 2.0.0-alpha.48 で開くボタン (trigger) を廃止し、ボタンはアプリが書く。サンプルはメニューのボタンに
// aria-haspopup="menu" を、05-dialog-toast.html のダイアログのボタンに aria-haspopup="dialog" を付ける
// (ポップオーバーのボタンには付けないので、ここでは押さない。tests/browser で確かめる)。
const checkPopups = async (page, issues) => {
  const openers = await page.locator('button[aria-haspopup]').all();
  const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
  // 閉じた本体も文書に残る (inert、2.0.0-alpha.53) ので、開いているのは inert でない物
  const bodySelector = ':is([data-ricdom-role="popup"], [data-ricdom-role="dropdown"], [data-ricdom-role="dialog"]):not([inert])';
  for (let i = 0; i < openers.length; i++) {
    await openers[i].click();
    await page.waitForTimeout(150); // rAF 実測フェーズ + アニメーション開始を待つ
    const body = page.locator(bodySelector).first();
    if ((await body.count()) === 0) {
      issues.push(`ボタン #${i} (aria-haspopup) をクリックしても本体が現れなかった`);
      continue;
    }
    const role = await body.getAttribute('data-ricdom-role');
    const rect = await body.boundingBox();
    if (!rect || !rectWithinViewport(rect, viewport.width, viewport.height)) {
      issues.push(`ボタン #${i} (${role}) の本体 rect が viewport 外: ${JSON.stringify(rect)} (viewport ${viewport.width}x${viewport.height})`);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350); // exit アニメーション終了を待つ
    if ((await body.count()) > 0) issues.push(`ボタン #${i} (${role}) が Escape で閉じなかった`);
    else if ((await page.locator('[data-ricdom-role="popup"], [data-ricdom-role="dropdown"], [data-ricdom-role="dialog"]').evaluateAll((els) => els.filter((el) => el.getClientRects().length > 0).length)) > 0) {
      issues.push(`ボタン #${i} (${role}) が閉じたあとも見えている`);
    }
  }
  return openers.length;
};

// サンプル 1 ページ分の確認。
const checkExample = async (browser, baseUrl, file, isSample) => {
  const { page, context, problems } = await openPage(browser, baseUrl, `examples/${file}`);
  const issues = [];
  const openerCount = await checkPopups(page, issues);

  if (file === 'index.html') await checkNav(page, issues);
  if (isSample) {
    if (await checkNav(page, issues)) {
      const nav = page.locator('#ricdom-nav');

      // Source ボタン: ページ自身の HTML がダイアログに出る
      await nav.getByRole('button', { name: 'Source' }).click();
      // highlight.js は初回クリック時に cdnjs から読むので、ハイライト済みの <code> が出るまで待つ
      await page.locator('[data-ricdom-role="dialog"]:not([inert]) code.hljs').first().waitFor({ timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(250); // 開くアニメーションが落ち着くのを待つ
      const pre = page.locator('[data-ricdom-role="dialog"]:not([inert]) pre');
      const sourceLength = (await pre.count()) > 0 ? (await pre.first().textContent())?.length ?? 0 : 0;
      if (sourceLength < 200) issues.push(`Source ダイアログにページのソースが出ていない (長さ ${sourceLength})`);
      // 位置: ダイアログ本体が viewport 内、オーバーレイが viewport 全体を覆う。
      // 2026-10-09 まではナビバー (backdrop-filter = position:fixed の containing block になる) の中に
      // 描画され、top:50% がバーの高さ基準で解決されて上半分が画面外に出ていた (オーナー報告)。
      const geometry = await page.evaluate(() => {
        const dlg = document.querySelector('[data-ricdom-role="dialog"]:not([inert])');
        const ovl = document.querySelector('.ric-dialog__overlay--open');
        const r = (el) => (el ? el.getBoundingClientRect().toJSON() : null);
        return {
          dialog: r(dlg),
          overlay: r(ovl),
          vw: innerWidth,
          vh: innerHeight,
          tokens: dlg ? dlg.querySelectorAll('[class^="hljs-"]').length : 0,
        };
      });
      const d = geometry.dialog;
      if (!d || d.top < 0 || d.left < 0 || d.bottom > geometry.vh || d.right > geometry.vw) {
        issues.push(`Source ダイアログが viewport からはみ出している: ${JSON.stringify(d)} (viewport ${geometry.vw}x${geometry.vh})`);
      }
      const o = geometry.overlay;
      if (!o || o.top > 0 || o.left > 0 || o.width < geometry.vw || o.height < geometry.vh) {
        issues.push(`Source ダイアログのオーバーレイが viewport 全体を覆っていない: ${JSON.stringify(o)}`);
      }
      if (geometry.tokens < 20) issues.push(`Source ダイアログのコードがシンタックスハイライトされていない (トークン ${geometry.tokens})`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);

      // テーマ切替: body 全体に反映され、localStorage に保存される
      await nav.locator('select').nth(0).selectOption('dark');
      await page.waitForTimeout(100);
      const themed = await page.evaluate(() => ({
        attr: document.body.getAttribute('data-ricdom-theme'),
        stored: localStorage.getItem('ricdom-site.theme'),
      }));
      if (themed.attr !== 'dark' || themed.stored !== 'dark') issues.push(`テーマ切替が反映されない: ${JSON.stringify(themed)}`);

      // 08-themes: ページ内の 7 ボタンもナビと同じテーマを指す
      if (file === '08-themes.html') {
        const primary = await page.locator('button.ric-button--primary', { hasText: /^dark$/ }).count();
        if (primary === 0) issues.push('08-themes のテーマボタンがナビのテーマ (dark) に追従していない');
      }

      // 言語切替: <html lang> と localStorage が更新され、エラーが出ない
      await nav.locator('select').nth(1).selectOption('ja');
      await page.waitForTimeout(150);
      const langState = await page.evaluate(() => ({ lang: document.documentElement.lang, stored: localStorage.getItem('ricdom-site.lang') }));
      if (langState.lang !== 'ja' || langState.stored !== 'ja') issues.push(`言語切替が反映されない: ${JSON.stringify(langState)}`);
    }
  }

  if (problems.length > 0) issues.push(...problems);
  await context.close();
  return { label: `examples/${file}`, issues, note: `aria-haspopup ${openerCount} 件` };
};

// 見出し数 (.doc-body 内の h2) を数える。
const countH2 = (page) => page.locator('.doc-body h2').count();

const checkTutorial = async (browser, baseUrl, lang) => {
  const { page, context, problems } = await openPage(browser, baseUrl, 'tutorial.html', { lang });
  const issues = [];
  await page.waitForSelector('.doc-body h2', { timeout: 5000 }).catch(() => issues.push('h2 が描画されなかった (Markdown の fetch に失敗?)'));
  const h2 = await countH2(page);
  if (h2 < 5) issues.push(`h2 が ${h2} 個 (期待: 5 以上)`);
  const htmlLang = await page.evaluate(() => document.documentElement.lang);
  if (htmlLang !== lang) issues.push(`<html lang> が ${htmlLang} (期待: ${lang})`);
  const toc = await page.locator('.doc-toc a').count();
  if (toc < 5) issues.push(`目次のリンクが ${toc} 個 (期待: 5 以上)`);
  const idsOk = await page.evaluate(() => [...document.querySelectorAll('.doc-body h2')].every((h) => h.id));
  if (!idsOk) issues.push('h2 に id が付いていない (目次のリンク先がない)');

  // 本文の lang は、表示している言語と同じ。
  const bodyLang = await page.locator('.doc-body').getAttribute('lang');
  if (bodyLang !== lang) issues.push(`.doc-body の lang が ${bodyLang} (期待: ${lang})`);
  // 「英語版は TUTORIAL.md」(英語版では TUTORIAL.ja.md) のリンクは、もう一方の言語を URL で指す。
  const other = lang === 'ja' ? { file: 'TUTORIAL.md', lang: 'en' } : { file: 'TUTORIAL.ja.md', lang: 'ja' };
  const otherHref = await page.locator('.doc-body a', { hasText: new RegExp(`^${other.file.replace(/\./g, '\\.')}$`) }).first().getAttribute('href').catch(() => null);
  if (otherHref !== `tutorial.html?lang=${other.lang}`) issues.push(`もう一方の言語へのリンクが ${otherHref} (期待: tutorial.html?lang=${other.lang})`);
  // サンプルへのリンクは、サイトの中のサンプル一覧 (動くデモ) へ行く。GitHub のソースへは行かない。
  const sampleLinks = await page.locator('.doc-body a[href="examples/index.html"]').count();
  if (sampleLinks < 2) issues.push(`サンプル一覧へのリンクが ${sampleLinks} 個 (期待: 2 以上)`);
  const sourceLinks = await page.locator('.doc-body a[href*="/blob/main/examples"]').count();
  if (sourceLinks > 0) issues.push(`サンプルへのリンクが GitHub のソースを指している (${sourceLinks} 個)`);

  let frames = 0;
  {
    frames = await page.locator('iframe.doc-demo__frame').count();
    if (frames < 3) issues.push(`ライブデモの iframe が ${frames} 個 (期待: 3 以上)`);
    await page.waitForTimeout(500); // iframe 内の ricdom が描画されるのを待つ
    // 少なくとも 1 つの iframe の中に、実際に描画された要素がある
    const rendered = await Promise.all(
      page.frames().filter((f) => f !== page.mainFrame()).map((f) => f.evaluate(() => document.querySelector('#app')?.children.length ?? 0).catch(() => 0)),
    );
    if (!rendered.some((n) => n > 0)) issues.push('iframe の中で ricdom が描画されていない');
    // 高さが postMessage で調整されている (初期値 120px 以外のものがある)
    const heights = await page.locator('iframe.doc-demo__frame').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    if (heights.length > 0 && heights.every((h) => Math.round(h) === 120)) issues.push('iframe の高さが自動調整されていない');
  }
  issues.push(...problems);
  await context.close();
  return { label: `tutorial.html (${lang})`, issues, note: `h2 ${h2}, toc ${toc}, live iframe ${frames}` };
};

// SPEC.md / GUIDE.md を描くページ (どちらも英語のみ、作りは同じ)
const checkDocPage = async (browser, baseUrl, file, lang) => {
  const { page, context, problems } = await openPage(browser, baseUrl, file, { lang });
  const issues = [];
  await page.waitForSelector('.doc-body h2', { timeout: 5000 }).catch(() => issues.push('h2 が描画されなかった'));
  const h2 = await countH2(page);
  if (h2 < 5) issues.push(`h2 が ${h2} 個 (期待: 5 以上)`);
  await checkNav(page, issues);
  // 文書は英語だけなので、ページを日本語で見ていても、本文と目次には lang="en" が付く
  // (読み上げソフトと翻訳の道具が、英語として扱えるように)。
  const langs = await page.evaluate(() => ({
    html: document.documentElement.lang,
    body: document.querySelector('.doc-body')?.getAttribute('lang') ?? null,
    toc: document.querySelector('.doc-toc')?.getAttribute('lang') ?? null,
  }));
  if (langs.html !== lang) issues.push(`<html lang> が ${langs.html} (期待: ${lang})`);
  if (langs.body !== 'en' || langs.toc !== 'en') issues.push(`本文と目次の lang が ${JSON.stringify(langs)} (期待: どちらも en)`);
  if (file === 'guide.html') {
    // 変更履歴はトップと同じく GitHub へ。サイトの中の生の CHANGELOG.md には行かない。
    const changelog = await page.locator('.doc-body a', { hasText: /^CHANGELOG\.md$/ }).first().getAttribute('href').catch(() => null);
    if (changelog !== 'https://github.com/miyoshi-tec/ricdom/blob/main/CHANGELOG.md') issues.push(`CHANGELOG.md へのリンクが ${changelog}`);
    // サンプルはサイトの中の一覧へ。
    const samples = await page.locator('.doc-body a[href="examples/index.html"]').count();
    if (samples < 1) issues.push('サンプル一覧へのリンクがない');
    // チュートリアルへのリンク: 日本語版は日本語を URL で指す。英語版のファイル名のほうは、いまの言語のまま開く。
    const jaLink = await page.locator('.doc-body a[href="tutorial.html?lang=ja"]').count();
    if (jaLink < 1) issues.push('日本語のチュートリアルへのリンク (tutorial.html?lang=ja) がない');
    const enForced = await page.locator('.doc-body a[href^="tutorial.html?lang=en"]').count();
    if (enForced > 0) issues.push('ガイドからチュートリアルへのリンクが、英語を押し付けている (?lang=en)');
  }
  issues.push(...problems);
  await context.close();
  return { label: `${file} (${lang})`, issues, note: `h2 ${h2}` };
};

// `?lang=` で言語を指定できる。保存してある言語より URL が優先で、ナビで切り替えると URL も追従する。
const checkLangParam = async (browser, baseUrl) => {
  const issues = [];
  // 保存は ja、URL は en → 英語で開く
  const { page, context, problems } = await openPage(browser, baseUrl, 'tutorial.html?lang=en#0-background', { lang: 'ja' });
  await page.waitForSelector('.doc-body h2', { timeout: 5000 }).catch(() => issues.push('h2 が描画されなかった'));
  const first = await page.evaluate(() => ({ lang: document.documentElement.lang, h1: document.querySelector('.doc-body h1')?.textContent ?? '' }));
  if (first.lang !== 'en' || !/^What is ricdom/.test(first.h1)) issues.push(`?lang=en で英語にならない: ${JSON.stringify(first)}`);
  // ナビで日本語に切り替えると、URL の lang も ja になる (再読み込みで英語に戻らない)。ハッシュは残る。
  await page.locator('#ricdom-nav select').nth(1).selectOption('ja');
  await page.waitForTimeout(300);
  const url = new URL(page.url());
  if (url.searchParams.get('lang') !== 'ja' || url.hash !== '#0-background') issues.push(`言語を切り替えたあとの URL が ${url.search}${url.hash} (期待: ?lang=ja#0-background)`);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.doc-body h2', { timeout: 5000 }).catch(() => {});
  const after = await page.evaluate(() => document.documentElement.lang);
  if (after !== 'ja') issues.push(`切り替えて再読み込みすると ${after} に戻る (期待: ja)`);
  await context.close();
  // 知らない値は無視する (保存した言語のまま)
  const bad = await openPage(browser, baseUrl, 'index.html?lang=xx', { lang: 'ja' });
  const badLang = await bad.page.evaluate(() => document.documentElement.lang);
  if (badLang !== 'ja') issues.push(`?lang=xx で ${badLang} になった (期待: 保存した ja のまま)`);
  issues.push(...problems, ...bad.problems);
  await bad.context.close();
  return { label: '?lang= (URL で言語を指定)', issues, note: 'tutorial.html, index.html' };
};

const checkIcons = async (browser, baseUrl) => {
  const { page, context, problems } = await openPage(browser, baseUrl, 'icons.html');
  const issues = [];
  await page.waitForSelector('.icon-cell', { timeout: 5000 }).catch(() => issues.push('アイコンのセルが描画されなかった'));
  const cells = await page.locator('.icon-cell').count();
  if (cells < 30) issues.push(`アイコンのセルが ${cells} 個 (期待: 30 以上)`);
  // ricdom を入れていない場所で `npx ricdom-icon` と打つと、npm の別のパッケージを探しに行く。
  // パッケージの名前を付けた形を案内していること。
  const hint = (await page.locator('.site-footer').textContent()) ?? '';
  if (!hint.includes('npx --package=ricdom@alpha ricdom-icon')) issues.push('npx --package=ricdom@alpha ricdom-icon の案内がない');
  if (hint.includes('`')) issues.push('案内の文にバッククォートがそのまま出ている');
  await checkNav(page, issues);
  issues.push(...problems);
  await context.close();
  return { label: 'icons.html', issues, note: `${cells} icons` };
};

const checkLanding = async (browser, baseUrl) => {
  const { page, context, problems } = await openPage(browser, baseUrl, 'index.html');
  const issues = [];
  await checkNav(page, issues);
  const links = await page.locator('.site-links a').count();
  if (links < 6) issues.push(`リンクカードが ${links} 個 (期待: 6)`);
  // 「まず動かす」: α 版であること、版を固定した例、npm の入れ方が、トップで読める。
  const version = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8')).version;
  const start = (await page.locator('.site-start:not(#ai)').textContent().catch(() => '')) ?? '';
  // AI への指示文を写すボタン 2 つ (2.0.0-alpha.56)
  const copies = await page.locator('#ai button').count();
  if (copies !== 2) issues.push(`AI への指示文を写すボタンが ${copies} 個 (期待: 2)`);
  // 例は開発用のファイルを読み込む (2.0.0-alpha.51、tests/docsDevBuild.test.ts)
  if (!start.includes(`cdn.jsdelivr.net/npm/ricdom@${version}/dist/ricdom.iife.js`)) issues.push(`「まず動かす」に、版 ${version} を固定した例がない`);
  if (!start.includes('npm install ricdom@alpha')) issues.push('「まず動かす」に npm install ricdom@alpha がない');
  const alpha = (await page.locator('.site-alpha').textContent().catch(() => '')) ?? '';
  if (!alpha.includes(version)) issues.push(`α 版の注意書きに、いまの版 ${version} がない`);
  // JavaScript が動いているときは、静的な入口は見えない (同じ内容が 2 回出ない)。
  const staticVisible = await page.locator('.site-static').isVisible().catch(() => null);
  if (staticVisible !== false) issues.push(`JavaScript が動いているのに、静的な入口が見えている (${staticVisible})`);
  issues.push(...problems);
  await context.close();
  return { label: 'index.html', issues, note: `${links} links` };
};

// JavaScript を動かさない読み手 (HTML を取得するだけの AI や検索) のための入口。
// 配信する HTML そのものに、概要・版・最小の例・Markdown への直リンクが書いてあること。
const STATIC_LINKS = {
  'index.html': ['docs/TUTORIAL.md', 'docs/TUTORIAL.ja.md', 'docs/GUIDE.md', 'docs/SPEC.md', 'examples/index.html'],
  'tutorial.html': ['docs/TUTORIAL.md', 'docs/TUTORIAL.ja.md'],
  'guide.html': ['docs/GUIDE.md'],
  'spec.html': ['docs/SPEC.md'],
  'icons.html': ['docs/SPEC.md'],
};
const checkStaticEntry = async (browser, baseUrl) => {
  const issues = [];
  const version = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8')).version;
  for (const [file, hrefs] of Object.entries(STATIC_LINKS)) {
    const html = await readFile(join(siteDir, file), 'utf8');
    if (!/<meta name="description" content="[^"]{40,}">/.test(html)) issues.push(`${file}: <meta name="description"> がない`);
    const { page, context } = await openPage(browser, baseUrl, file, { javaScriptEnabled: false });
    const box = page.locator('.site-static');
    if (!(await box.isVisible().catch(() => false))) {
      issues.push(`${file}: JavaScript なしで、静的な入口が見えない`);
      await context.close();
      continue;
    }
    for (const href of hrefs) {
      if ((await box.locator(`a[href="${href}"]`).count()) === 0) issues.push(`${file}: 静的な入口に ${href} へのリンクがない`);
    }
    if (file === 'index.html') {
      const text = (await box.textContent()) ?? '';
      if (!text.includes(`cdn.jsdelivr.net/npm/ricdom@${version}/dist/ricdom.iife.js`)) issues.push(`index.html: 静的な入口に、版 ${version} を固定した例がない`);
      if (!text.includes('npm install ricdom@alpha')) issues.push('index.html: 静的な入口に npm install ricdom@alpha がない');
      if (!text.includes(version)) issues.push(`index.html: 静的な入口に、いまの版 ${version} がない`);
    }
    await context.close();
  }
  // 静的な入口が指す Markdown が、実際に配信されている。
  for (const md of ['docs/TUTORIAL.md', 'docs/TUTORIAL.ja.md', 'docs/GUIDE.md', 'docs/SPEC.md']) {
    await stat(join(siteDir, md)).catch(() => issues.push(`${md} が _site/ にない`));
  }
  return { label: 'JavaScript なしの入口', issues, note: `${Object.keys(STATIC_LINKS).length} pages` };
};

// サイトに出す文書は、サイトのページが描く 4 本だけ (2026-12-08、設計書 §64)。
// docs/ には設計の記録や調査の記録も入っている。それらは GitHub で読める物で、サイトには置かない
// (置いた覚えのない文書が自動で公開されないように、また、過去の記録が「今の使い方」として読まれないように)。
//   - _site/docs/ にあるのは、ちょうどこの 4 本
//   - サイトのページが指す docs/*.md は、どれもこの 4 本の中にある
//   - 文書の中から、サイトに無い .md へのリンクは GitHub へ向く (サイトの中で 404 にならない)
const SITE_DOCS = ['GUIDE.md', 'SPEC.md', 'TUTORIAL.ja.md', 'TUTORIAL.md'];
const checkSiteDocs = async (browser, baseUrl) => {
  const issues = [];
  const served = (await readdir(join(siteDir, 'docs'))).sort();
  if (JSON.stringify(served) !== JSON.stringify(SITE_DOCS)) issues.push(`_site/docs/ の中身が 4 本ではない: ${served.join(', ')}`);
  for (const file of (await readdir(siteDir)).filter((n) => /\.(html|js)$/.test(n))) {
    const text = await readFile(join(siteDir, file), 'utf8');
    for (const m of text.matchAll(/docs\/([\w.-]+\.md)/g)) {
      if (!SITE_DOCS.includes(m[1])) issues.push(`${file}: サイトに置いていない docs/${m[1]} を指している`);
    }
  }
  const { page, context } = await openPage(browser, baseUrl, 'guide.html', { lang: 'en' });
  const hrefs = await page.evaluate(() => ['DESIGN.ja.md', 'DESIGN.ja.md#64', 'SPEC.md#3'].map((h) => window.ricdomDoc.rewriteHref(h)));
  const want = ['https://github.com/miyoshi-tec/ricdom/blob/main/docs/DESIGN.ja.md', 'https://github.com/miyoshi-tec/ricdom/blob/main/docs/DESIGN.ja.md#64', 'spec.html#3'];
  if (JSON.stringify(hrefs) !== JSON.stringify(want)) issues.push(`文書の中のリンクの向き先が違う: ${JSON.stringify(hrefs)}`);
  await context.close();
  return { label: 'サイトに出す文書', issues, note: `${served.length} files` };
};

// README (英・日) に書いたコードが、書いたとおりに動くこと。初めての人が最初に貼るコードなので、
// 版を上げたり文を直したりしたときに壊れていないかを、毎回ここで確かめる (2026-12-08、設計書 §64)。
//   - Quick start: 保存して開くと数が出て、+ を押すと 0 が 1 になる
//   - 「最初に知っておく 2 つの規則」の 1: 2 段目までの代入は再描画され、3 段目は再描画されず、親の差し替えで再描画される
//   - 同 2: state に置いたトーストが、ボタンを押すと出る
// CDN の URL は、いまビルドした dist/ に読み替える (ネットワークに頼らず、公開前の版でも確かめられるように)。
const fences = (markdown, lang) => {
  const out = [];
  const re = new RegExp('^```' + lang + '\\n([\\s\\S]*?)\\n```[ \\t]*$', 'gm');
  let m;
  while ((m = re.exec(markdown.replace(/\r\n/g, '\n'))) !== null) out.push(m[1]);
  return out;
};
const checkReadmeExamples = async (browser, baseUrl) => {
  const issues = [];
  const context = await browser.newContext({ locale: 'en-US' });
  const run = async (html) => {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${String(e)}`));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console error: ${msg.text()}`); });
    await page.route(`${baseUrl}/__readme.html`, (route) => route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }));
    await page.goto(`${baseUrl}/__readme.html`, { waitUntil: 'load' });
    await page.waitForTimeout(150);
    return { page, errors };
  };
  const local = (code) => code.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/ricdom@[^/]+\/dist\//g, `${baseUrl}/dist/`);
  const quick = {};
  for (const doc of ['README.md', 'README.ja.md']) {
    const text = await readFile(join(repoRoot, doc), 'utf8');

    // Quick start = 最初の html の枠
    const html = fences(text, 'html')[0] ?? '';
    quick[doc] = html;
    if (!/cdn\.jsdelivr\.net\/npm\/ricdom@/.test(html)) issues.push(`${doc}: 最初の html の枠が、CDN から ricdom を読み込む Quick start ではない`);
    {
      const { page, errors } = await run(local(html));
      const before = await page.locator('#app output').innerText().catch(() => '(描かれない)');
      await page.getByRole('button', { name: '+' }).click().catch(() => {});
      await page.waitForTimeout(300);
      const after = await page.locator('#app output').innerText().catch(() => '(描かれない)');
      if (before !== '0' || after !== '1' || errors.length > 0) issues.push(`${doc} の Quick start: ${before} → ${after} (期待: 0 → 1)、${errors.join(' / ') || 'エラーなし'}`);
      await page.close();
    }

    // 2 つの規則 = js の枠のうち、app.user.address を書いているものと、createToast( を書いているもの
    const js = fences(text, 'js');
    const deep = js.find((code) => code.includes('app.user.address.city'));
    const part = js.find((code) => code.includes('createToast('));
    if (!deep || !part) {
      issues.push(`${doc}: 「2 つの規則」の例が見つからない (深い代入: ${Boolean(deep)}、state に置く部品: ${Boolean(part)})`);
      continue;
    }
    {
      // 例の行を 1 つずつ実行して、そのたびに画面が変わったかを見る
      const lines = deep.split('\n').map((l) => l.replace(/\/\/.*$/, '').trim()).filter(Boolean);
      const { page, errors } = await run(
        `<div id="app"></div><script src="${baseUrl}/dist/ricdom.iife.min.js"></script><script>
          window.app = ricdom.createApp('#app', { count: 0, user: { name: '', address: { city: '' } }, todos: [] },
            (s) => ({ tag: 'output', children: [s.count + '/' + s.user.name + '/' + s.user.address.city + '/' + s.todos.map((t) => (t.done ? 'x' : 'o')).join('')] }));
        </script>`,
      );
      const seen = [];
      for (const line of lines) {
        await page.evaluate((code) => { new Function('app', code)(window.app); }, line);
        await page.waitForTimeout(350); // rAF、または 200ms の予備のタイマーで描かれるのを待つ
        seen.push(await page.locator('#app output').innerText());
      }
      // 配列の 1 段下 (push) は描き直す。2 段下 (todos[0].done) は描き直さず、最後の親の差し替えで一緒に出る (2.0.0-alpha.47)
      const expected = ['1///', '1/Rin//', '1/Rin//o', '1/Rin//o', '1/Rin//o', '1/Rin/Kyoto/x'];
      if (JSON.stringify(seen) !== JSON.stringify(expected) || errors.length > 0) {
        issues.push(`${doc} の規則 1 (深い代入): 行ごとの画面 ${JSON.stringify(seen)} (期待: ${JSON.stringify(expected)})、${errors.join(' / ') || 'エラーなし'}`);
      }
      await page.close();
    }
    {
      const { page, errors } = await run(
        `<link rel="stylesheet" href="${baseUrl}/dist/ricdom-ui.css"><div id="app"></div>
        <script src="${baseUrl}/dist/ricdom.iife.min.js"></script><script src="${baseUrl}/dist/ricdom-ui.iife.min.js"></script>
        <script>${part}</script>`,
      );
      await page.getByRole('button', { name: 'Save' }).click().catch(() => {});
      await page.waitForTimeout(300);
      const toast = (await page.locator('[data-ricdom-role="toast"], .ric-toast').first().textContent().catch(() => '')) ?? '';
      if (!toast.includes('Saved!') || errors.length > 0) issues.push(`${doc} の規則 2 (state に置く部品): トーストが「${toast}」(期待: Saved! を含む)、${errors.join(' / ') || 'エラーなし'}`);
      await page.close();
    }
  }
  // README (英・日) とサイトのトップは、同じ Quick start を載せている (3 か所で食い違わないように)。
  const top = await readFile(join(repoRoot, 'site', 'index.html'), 'utf8');
  const pre = /<pre><code>([\s\S]*?)<\/code><\/pre>/.exec(top.replace(/\r\n/g, '\n'));
  const unescaped = pre ? pre[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : '';
  if (quick['README.md'] !== quick['README.ja.md']) issues.push('README.md と README.ja.md の Quick start のコードが違う');
  if (quick['README.md'] !== unescaped) issues.push('README.md の Quick start と、サイトのトップ (site/index.html) の例が違う');
  await context.close();
  return { label: 'README のコード (Quick start、2 つの規則)', issues, note: 'README.md, README.ja.md, site/index.html' };
};

// _samples.js の一覧と NN-*.html の 1 対 1 対応 (どちらかだけ増やし忘れるのを防ぐ)。
const checkSamplesConsistency = async (files) => {
  const issues = [];
  const sandbox = { window: {} };
  vm.runInNewContext(await readFile(join(examplesDir, '_samples.js'), 'utf8'), sandbox);
  const listed = (sandbox.window.RICDOM_SAMPLES ?? []).map((s) => s.file);
  const numbered = files.filter((f) => /^\d\d-.+\.html$/.test(f));
  for (const f of numbered) if (!listed.includes(f)) issues.push(`${f} が _samples.js に載っていない`);
  for (const f of listed) if (!numbered.includes(f)) issues.push(`_samples.js の ${f} に対応する NN-*.html がない`);
  for (const s of sandbox.window.RICDOM_SAMPLES ?? []) {
    if (!s.title?.en || !s.title?.ja || !s.blurb?.en || !s.blurb?.ja) issues.push(`${s.file} の title/blurb に en/ja のどちらかがない`);
  }
  return { label: '_samples.js <-> NN-*.html', issues, note: `${numbered.length} samples` };
};

const main = async () => {
  try {
    await stat(join(siteDir, 'index.html'));
  } catch {
    console.error('[examplesSmoke] _site/ がありません。`npm run build:site` を先に実行してください (npm run test:examples は自動で行います)。');
    process.exitCode = 1;
    return;
  }

  const files = (await readdir(examplesDir)).filter((f) => f.endsWith('.html') && !f.startsWith('_')).sort();
  if (files.length === 0) {
    console.error('[examplesSmoke] _site/examples/*.html が見つかりません。');
    process.exitCode = 1;
    return;
  }

  const server = await startServer();
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  // 既存の vitest browser (Playwright provider) は headless chromium で動いている実績がある。
  const browser = await chromium.launch({ headless: true });

  let failed = false;
  const report = (result) => {
    if (result.issues.length === 0) {
      console.log(`[examplesSmoke] OK   ${result.label} (${result.note})`);
    } else {
      failed = true;
      console.error(`[examplesSmoke] NG   ${result.label}`);
      for (const issue of result.issues) console.error(`  - ${issue}`);
    }
  };

  try {
    report(await checkSamplesConsistency(files));
    for (const file of files) report(await checkExample(browser, baseUrl, file, /^\d\d-/.test(file)));
    report(await checkLanding(browser, baseUrl));
    report(await checkTutorial(browser, baseUrl, 'en'));
    report(await checkTutorial(browser, baseUrl, 'ja'));
    report(await checkDocPage(browser, baseUrl, 'spec.html', 'en'));
    report(await checkDocPage(browser, baseUrl, 'spec.html', 'ja'));
    report(await checkDocPage(browser, baseUrl, 'guide.html', 'en'));
    report(await checkDocPage(browser, baseUrl, 'guide.html', 'ja'));
    report(await checkLangParam(browser, baseUrl));
    report(await checkStaticEntry(browser, baseUrl));
    report(await checkSiteDocs(browser, baseUrl));
    report(await checkReadmeExamples(browser, baseUrl));
    report(await checkIcons(browser, baseUrl));
  } finally {
    await browser.close();
    server.close();
  }

  if (failed) {
    console.error('[examplesSmoke] failed');
    process.exitCode = 1;
  } else {
    console.log('[examplesSmoke] all pages passed');
  }
};

await main();
