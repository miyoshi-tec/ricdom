// @vitest-environment node
// 状態を持つ部品の名前の規則。公開している型そのものを読んで確かめるので、
// 部品や props を足したときに規則から外れていれば、ここで落ちる。
//   - 作る・変える・描くが同じ形: createX(props?, ...children) は引数を取る
//     (createToast だけは、指定を持たないので引数を取らない。createFocusWhen は 2.0.0-alpha.48 で廃止)
//   - 指定は、部品のプロパティとして読み書きできる (part.open = true)。だから、メソッドと指定は同じ名前にしない (§72)
//   - 部品が持つ値 x の通知は onXChange(next, …)。x があれば onXChange もある (逆も)。
//     defaultX は無い (最初の値は createX に x で渡す)
//   - 値の名前は open (boolean) / value / size / openFolders だけ
//   - 値を読む・変えるメソッド (isOpen / open / close / getValue / getSize / toggle) は無い
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const config = ts.getParsedCommandLineOfConfigFile('tsconfig.json', {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!;
const entries = ['src/ui/index.ts', 'src/mdEditor/index.ts'].map((f) => resolve(f));
const program = ts.createProgram([...entries, resolve('src/env.d.ts')], config.options);
const checker = program.getTypeChecker();
const own = (p: ts.Symbol): boolean => /\/src\/(ui|mdEditor)\//.test(p.declarations?.[0]?.getSourceFile().fileName ?? '');

// props: XProps の指定。members: XInstance の公開の名前 (指定とメソッド)。methods: XInstance に書いたメソッド
interface Part { name: string; params: number; props: Map<string, ts.Symbol>; members: Map<string, ts.Symbol>; methods: Map<string, ts.Symbol> }
const parts: Part[] = [];
for (const file of entries) {
  const source = program.getSourceFile(file)!;
  const exported = new Map(checker.getExportsOfModule(checker.getSymbolAtLocation(source)!).map((s) => [s.name, s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s]));
  const members = (type: string): Map<string, ts.Symbol> => {
    const symbol = exported.get(type);
    return new Map(symbol ? checker.getDeclaredTypeOfSymbol(symbol).getProperties().filter(own).map((p) => [p.name, p]) : []);
  };
  for (const [name, symbol] of exported) {
    if (!/^create[A-Z]/.test(name)) continue;
    const signature = checker.getTypeOfSymbolAtLocation(symbol, source).getCallSignatures()[0]!;
    // 型の名前に Ui は付かない (createUiTabs の型は TabsProps / TabsInstance。2.0.0-alpha.48 の改名は関数の名前だけ)
    const base = name.replace(/^create(Ui)?/, '');
    const all = members(`${base}Instance`);
    // XInstance の interface の中に書いた名前 (= メソッド)。指定の型から来た名前は含まない
    const written = new Map([...all].filter(([, p]) => (p.declarations ?? []).some((d) => ts.isInterfaceDeclaration(d.parent) && d.parent.name.text === `${base}Instance`)));
    parts.push({ name, params: signature.parameters.length, props: members(`${base}Props`), members: all, methods: written });
  }
}
const typeText = (p: ts.Symbol): string => (p.declarations![0] as ts.PropertySignature).type!.getText().replace(/\s+/g, ' ');

const NO_ARGS = ['createToast']; // 指定を持たない部品
const STATES = ['open', 'value', 'size', 'openFolders'];
// 値はあるが、通知が無いもの。
//   collapseBox の open: 利用者の操作では変わらない (アプリが渡すだけ)
//   mdEditor の value: <textarea> の value そのもの。入力は、textarea と同じ oninput で受ける
const NO_NOTICE = ['createUiCollapseBox.open', 'createUiMdEditor.value'];

describe('状態を持つ部品の名前の規則', () => {
  it('前提: 全部の部品を読めている', () => {
    expect(parts.map((p) => p.name).sort()).toEqual([
      'createDialog', 'createMenu', 'createPopover', 'createTheme', 'createToast',
      'createUiAccordion', 'createUiCollapseBox', 'createUiMdEditor', 'createUiScrollPane', 'createUiSplitter', 'createUiTabs', 'createUiTooltip', 'createUiTweakPanel',
    ]);
    expect([...parts.find((p) => p.name === 'createUiSplitter')!.props.keys()]).toContain('onSizeChange');
    expect([...parts.find((p) => p.name === 'createMenu')!.methods.keys()]).toContain('openAt');
  });

  it.each(parts.map((p) => [p.name, p] as const))('%s', (name, { params, props, members, methods }) => {
    if (NO_ARGS.includes(name)) expect(params, 'create…() は引数を取らない').toBe(0);
    else expect(params, 'create…(props?, ...children) は引数を取る').toBeGreaterThan(0);
    expect(members.has('props'), 'props の入れ物は無い (指定は部品のプロパティ)').toBe(false);
    for (const prop of props.keys()) {
      expect(members.has(prop), `${prop} を部品のプロパティとして読める`).toBe(true);
      expect(methods.has(prop), `${prop} はメソッドと同じ名前ではない`).toBe(false);
    }
    for (const [prop, symbol] of props) {
      if (/^on[A-Z]/.test(prop)) {
        expect(prop, '通知は on○○Change').toMatch(/^on[A-Z]\w*Change$/);
        const state = prop[2]!.toLowerCase() + prop.slice(3, -'Change'.length);
        expect(STATES, `${state} は値の名前`).toContain(state);
        expect(props.has(state), `${prop} には ${state} がある`).toBe(true);
        expect(typeText(symbol), `${prop} の最初の引数は次の値`).toContain(`(next: ${typeText(props.get(state)!)}`);
      }
      expect(prop, 'defaultX は無い').not.toMatch(/^default[A-Z]/);
    }
    for (const state of STATES) {
      if (!props.has(state)) continue;
      const notice = `on${state[0]!.toUpperCase()}${state.slice(1)}Change`;
      expect(props.has(notice), `${state} には ${notice} がある`).toBe(!NO_NOTICE.includes(`${name}.${state}`));
    }
    if (props.has('open')) expect(typeText(props.get('open')!), 'open は boolean').toBe('boolean');
    // 以前の言い方が戻ってこないように
    for (const old of ['visible', 'collapsed', 'active', 'dir', 'onToggle', 'onClose', 'onChange']) expect(props.has(old), old).toBe(false);
    for (const old of ['open', 'close', 'isOpen', 'getValue', 'getSize', 'toggle']) expect(methods.has(old), `${old}() は無い`).toBe(false);
  });
});
