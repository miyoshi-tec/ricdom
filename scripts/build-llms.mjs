// AI 向けの文書 (llms.txt と llms-full.txt) を作る。設計書 §67。
//
//   node scripts/build-llms.mjs           リポジトリの直下に書き出す
//   node scripts/build-llms.mjs --check   作り直した結果と、いま置いてある物が同じか確かめる (CI)
//
// 原本は docs/llms/ の 2 つの .md と examples/*.html。手で書くのは説明と例だけで、次の物は元から作る:
//   {{version}} {{cdn}}         package.json の版と、その版の CDN の URL
//   {{union ThemeName}}         型の選択肢 ('light' | 'dark' | …)
//   {{names createUi}}          ricdom/ui が公開している、その頭の名前の一覧 (ui / bind / create / createUi)
//   {{include examples/x.html}} ファイルの中身
//   :::type UiButtonProps       部品の props やメソッドの一覧。名前・型・省略の可否は TypeScript の型から取る
//   variant [='default']: 説明
//   :::
//
// 食い違いは、ここで止まる (直すまで書き出さない):
//   - 型にある名前の説明が無い / 説明にある名前が型に無い
//   - 公開しているのに、文書に出てこない関数や型がある
//   - 公開していない ui… / create… / bind… を、文書が使っている (古い名前、打ち間違い)

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import ts from 'typescript';

const read = (path) => readFileSync(path, 'utf-8').replaceAll('\r\n', '\n');
const { version } = JSON.parse(read('package.json'));
const cdn = `https://cdn.jsdelivr.net/npm/ricdom@${version}/dist`;
const errors = [];

// --- 公開している物を、入口のソースから集める
const ENTRIES = { ricdom: 'src/index.ts', 'ricdom/ui': 'src/ui/index.ts', 'ricdom/md-editor': 'src/mdEditor/index.ts', 'ricdom/icons': 'src/icons/index.ts' };
const config = ts.getParsedCommandLineOfConfigFile('tsconfig.json', {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
const program = ts.createProgram([...Object.values(ENTRIES), 'src/env.d.ts'].map((f) => resolve(f)), config.options);
const checker = program.getTypeChecker();
const srcRoot = resolve('src').split(sep).join('/');

const values = new Map(); // 名前 → 入口
const types = new Map(); // 名前 → symbol
for (const [entry, file] of Object.entries(ENTRIES)) {
  for (const exported of checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(resolve(file))))) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    if (symbol.flags & ts.SymbolFlags.Value) values.set(exported.name, entry);
    else types.set(exported.name, symbol);
  }
}

// --- 型の書き方: 文字列の選択肢に付けた名前 (UiButtonVariant など) は、中身に開く
const declaredText = (symbol) => symbol.declarations[0].type.getText().replace(/\s+/g, ' ').replace(/^\| /, '');
const isUnionAlias = (symbol) => symbol && ts.isTypeAliasDeclaration(symbol.declarations[0]) && /^(\| )?'/.test(declaredText(symbol));
const expand = (text) => text.replace(/\b[A-Z]\w+\b/g, (name) => (isUnionAlias(types.get(name)) ? declaredText(types.get(name)) : name));

// アプリが呼ぶ物 (attach / dispose / renderPortal) は、一覧に入れない
const LIFECYCLE = new Set(['attach', 'dispose', 'renderPortal']);

// 部品の型 (…Instance) は props をプロパティとしても持つ (読み書きできる、§6)。props は …Props の一覧で
// 説明するので、…Instance の一覧には、部品が自分で持つメソッドなどだけを入れる。children も §6 で 1 回だけ説明する
const declaredIn = (p) => p.declarations[0].parent?.name?.text ?? '';
const fromProps = (symbol, p) =>
  /Instance$/.test(symbol.name) && (/Props$/.test(declaredIn(p)) || p.declarations[0].getSourceFile().fileName.endsWith('/src/ui/internal/component.ts'));

const ownMembers = (symbol) =>
  checker
    .getDeclaredTypeOfSymbol(symbol)
    .getProperties()
    .filter((p) => !LIFECYCLE.has(p.name) && p.declarations?.[0].getSourceFile().fileName.startsWith(srcRoot))
    .filter((p) => !fromProps(symbol, p))
    // 土台のタグの属性 (class・style など) は一覧に入れない。部品が自分で宣言し直した物は入れる
    .filter((p) => !p.declarations[0].getSourceFile().fileName.endsWith('/src/types.ts') || symbol.declarations[0].getSourceFile().fileName.endsWith('/src/types.ts'))
    .map((p) => {
      const d = p.declarations[0];
      const optional = Boolean(p.flags & ts.SymbolFlags.Optional);
      const signature = ts.isMethodSignature(d)
        ? `(${d.parameters.map((x) => x.getText()).join(', ')}): ${d.type.getText()}`
        : `${optional ? '?' : ''}: ${d.type.getText()}`;
      return { name: p.name, text: p.name + expand(signature.replace(/\s+/g, ' ')) };
    });

const documentedTypes = new Set();
const typeBlock = (name, body) => {
  const symbol = types.get(name);
  if (!symbol) return errors.push(`:::type ${name}: 公開している型ではない`) && '';
  documentedTypes.add(name);
  const notes = new Map(
    body.split('\n').filter((l) => l.trim()).map((line) => {
      const m = /^(\w+)(?: \[=(.+?)\])?:(?: (.*))?$/.exec(line);
      if (!m) errors.push(`:::type ${name}: 読めない行: ${line}`);
      return m ? [m[1], { fallback: m[2], note: m[3] }] : ['', {}];
    }),
  );
  const members = ownMembers(symbol);
  for (const { name: member } of members) if (!notes.has(member)) errors.push(`${name}.${member}: 説明が無い`);
  for (const member of notes.keys()) if (!members.some((m) => m.name === member)) errors.push(`${name}.${member}: 型に無い`);
  // 既定値は、部品のソースの分割代入 (`{ variant = 'default', … }`) にあれば、それと同じでなければならない
  const source = symbol.declarations[0].getSourceFile().text;
  for (const { name: member } of members) {
    const inSource = new Set([...source.matchAll(new RegExp('[{,] *' + member + ' = ([^,}]+?) *[,}]', 'g'))].map((m) => m[1].replaceAll('_', '')));
    const fallback = notes.get(member)?.fallback;
    if (fallback && inSource.size && !inSource.has(fallback)) errors.push(`${name}.${member}: 既定値が食い違う (文書 ${fallback}、ソース ${[...inSource].join(' / ')})`);
  }
  const base = /AttrsOf<'(\w+)'>/.exec(symbol.declarations[0].getText())?.[1];
  return [
    '`' + name + '`:',
    ...members.map((m) => {
      const { fallback, note } = notes.get(m.name) ?? {};
      return `- \`${m.text}\`${fallback ? ` (default \`${fallback}\`)` : ''}${note ? ` — ${note}` : ''}`;
    }),
    ...(base ? [`- plus every attribute and event of \`<${base}>\``] : []),
  ].join('\n');
};

// CDN だけで使う人のために、よく使うアイコンのデータを本文に載せる (ricdom/icons に <script> 版は無い)
const ICON_SAMPLE = ['plus', 'minus', 'check', 'x', 'search', 'menu', 'moreHorizontal', 'trash2', 'pencil', 'download', 'upload', 'chevronDown', 'chevronRight', 'arrowLeft', 'arrowRight', 'play', 'loader', 'info', 'triangleAlert'];
const iconSource = (name) => read(ENTRIES['ricdom/icons']).split(`export const ${name}: IconDescriptor = `)[1].split(';')[0].replace(/\s+/g, ' ');

const build = (file) =>
  read(`docs/llms/${file}`)
    .replace(/^<!--[\s\S]*?-->\n+/, '') // 原稿の先頭の、書く人へのメモ
    .replace(/^\{\{include (\S+)\}\}$/gm, (_, path) => read(`docs/llms/${path}`).trimEnd())
    .replace(/^:::type (\w+)\n([\s\S]*?)^:::$/gm, (_, name, body) => typeBlock(name, body))
    .replace(/\{\{union (\w+)\}\}/g, (_, name) => {
      if (!isUnionAlias(types.get(name))) return errors.push(`{{union ${name}}}: 公開している選択肢の型ではない`) && '';
      documentedTypes.add(name);
      return declaredText(types.get(name));
    })
    .replace(/\{\{names (\w+)\}\}/g, (_, prefix) => {
      // create は createUi… を含めない (名前の頭で使い方が違う)
      const found = [...values].filter(([name, entry]) => entry === 'ricdom/ui' && new RegExp(`^${prefix}(?!Ui)[A-Z]`).test(name)).map(([name]) => `\`${name}\``).sort();
      if (!found.length) errors.push(`{{names ${prefix}}}: その頭の名前が ricdom/ui に無い`);
      return found.join(', ');
    })
    .replace('{{icons}}', () => ICON_SAMPLE.map((name) => `  ${name}: ${iconSource(name)},`).join('\n'))
    .replace('{{iconNames}}', () => [...values].filter(([name, entry]) => entry === 'ricdom/icons' && !/^(ICON|svg)/.test(name)).map(([name]) => `\`${name}\``).join(', '))
    .replaceAll('{{version}}', version)
    .replaceAll('{{cdn}}', cdn)
    // ```js wrong は「誤りの例」の印 (検査で飛ばすため)。書き出すときは外す
    .replace(/^```(js|ts|html) wrong$/gm, '```$1');

const outputs = { 'llms.txt': build('llms.md'), 'llms-full.txt': build('llms-full.md') };

// --- 漏れと、古い名前
const full = outputs['llms-full.txt'];
const mentions = (name) => new RegExp(`\\b${name}\\b`).test(full);
for (const [name, entry] of values) if (!mentions(name)) errors.push(`${entry} の ${name} が、文書に出てこない`);
for (const name of types.keys()) if (!mentions(name) && !isUnionAlias(types.get(name))) errors.push(`型 ${name} が、文書に出てこない`);
for (const name of types.keys()) {
  if (/(Props|Options|Instance)$/.test(name) && !documentedTypes.has(name) && ownMembers(types.get(name)).length) errors.push(`型 ${name} の中身の一覧 (:::type) が無い`);
}
for (const [file, text] of Object.entries(outputs)) {
  // 原稿で「誤りの例」「旧版の名前」と断った場所は除いて調べる
  // {{names createUi}} の中の頭も、名前ではない
  const rest = read(`docs/llms/${file.replace('.txt', '.md')}`).replace(/^```\w+ wrong\n[\s\S]*?^```$/gm, '').replace(/\{\{names \w+\}\}/g, '');
  // 名前の頭を「createUi…」のように … 付きで書いたもの (名前の決まりの説明) は、名前ではないので飛ばす
  for (const [name] of rest.matchAll(/\b(?:ui|create|bind)[A-Z]\w*\b(?!…)/g)) {
    if (!values.has(name) && name !== 'createElementNS') errors.push(`${file}: ${name} は公開していない`);
  }
  if (/\{\{|^:::/m.test(text)) errors.push(`${file}: 置き換わっていない印が残っている`);
}

// llms.txt は、AI の道具が 1 回で読み切れる長さに保つ。約 12,300 字の llms.txt は読めて、llms-full.txt は約 11,000〜15,000 字の
// 所で切れた (2026-12、設計書 §88)。足すときは、ほかを削るか llms-full.md に書く
const LLMS_LIMIT = 12_000;
if (outputs['llms.txt'].length > LLMS_LIMIT) errors.push(`llms.txt が ${outputs['llms.txt'].length} 字。${LLMS_LIMIT} 字までにする`);

if (errors.length) {
  console.error(`[build-llms] ${errors.length} 件の食い違い。書き出さない:\n  ${[...new Set(errors)].join('\n  ')}`);
  process.exit(1);
}

const check = process.argv.includes('--check');
for (const [file, text] of Object.entries(outputs)) {
  if (check && (!existsSync(file) || read(file) !== text)) {
    console.error(`[build-llms] ${file} が古い。npm run build:llms で作り直す`);
    process.exitCode = 1;
  } else if (!check) writeFileSync(file, text);
}
const size = (file) => `${file} ${(Buffer.byteLength(outputs[file]) / 1024).toFixed(1)}KB`;
if (!process.exitCode) console.log(`[build-llms] ${check ? '最新' : '作成'}: ${size('llms.txt')}、${size('llms-full.txt')} (関数 ${values.size}、型 ${types.size})`);
