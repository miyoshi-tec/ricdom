// @vitest-environment node
// 状態を持つ部品の名前の規則 (2.0.0-alpha.43、設計書 §68)。公開している型そのものを読んで確かめるので、
// 部品や props を足したときに規則から外れていれば、ここで落ちる。
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const config = ts.getParsedCommandLineOfConfigFile('tsconfig.json', {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })!;
const entries = ['src/ui/index.ts', 'src/mdEditor/index.ts'].map((f) => resolve(f));
const program = ts.createProgram([...entries, resolve('src/env.d.ts')], config.options);
const checker = program.getTypeChecker();
const own = (p: ts.Symbol): boolean => /\/src\/(ui|mdEditor)\//.test(p.declarations?.[0]?.getSourceFile().fileName ?? '');

interface Part { name: string; params: number; props: Map<string, ts.Symbol>; methods: Map<string, ts.Symbol> }
const parts: Part[] = [];
for (const file of entries) {
  const source = program.getSourceFile(file)!;
  const exported = new Map(checker.getExportsOfModule(checker.getSymbolAtLocation(source)!).map((s) => [s.name, s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s]));
  const members = (type: string): Map<string, ts.Symbol> => {
    const symbol = exported.get(type);
    return new Map(symbol ? checker.getDeclaredTypeOfSymbol(symbol).getProperties().filter(own).map((p) => [p.name, p]) : []);
  };
  for (const [name, symbol] of exported) {
    if (!/^create[A-Z]/.test(name) || /^create(Theme|Density|FontSize)$/.test(name)) continue;
    const signature = checker.getTypeOfSymbolAtLocation(symbol, source).getCallSignatures()[0]!;
    const base = name.slice('create'.length);
    parts.push({ name, params: signature.parameters.length, props: members(`${base}Props`), methods: members(`${base}Instance`) });
  }
}
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
const typeText = (p: ts.Symbol): string => (p.declarations![0] as ts.PropertySignature).type!.getText().replace(/\s+/g, ' ');

describe('状態を持つ部品の名前の規則', () => {
  it('前提: 全部の部品を読めている', () => {
    expect(parts.map((p) => p.name).sort()).toEqual([
      'createAccordion', 'createCollapseBox', 'createDialog', 'createDropdown', 'createFocusWhen', 'createMdEditor', 'createPopup',
      'createScrollPane', 'createSplitter', 'createTabs', 'createToast', 'createTooltip', 'createTweakPanel',
    ]);
    expect([...parts.find((p) => p.name === 'createSplitter')!.props.keys()]).toContain('onSizeChange');
  });

  it.each(parts.map((p) => [p.name, p] as const))('%s', (_name, { params, props, methods }) => {
    expect(params, 'create…() は引数を取らない').toBe(0);
    for (const [name, symbol] of props) {
      if (/^on[A-Z]/.test(name)) {
        expect(name, '通知は on○○Change').toMatch(/^on[A-Z]\w*Change$/);
        const state = name[2]!.toLowerCase() + name.slice(3, -'Change'.length);
        expect([...props.keys()], `${name} には ${state} と default${cap(state)} がある`).toEqual(expect.arrayContaining([state, `default${cap(state)}`]));
        expect(typeText(props.get(`default${cap(state)}`)!), `${state} と default${cap(state)} は同じ形`).toBe(typeText(props.get(state)!));
        expect(typeText(symbol), `${name} の最初の引数は次の値`).toContain(`(next: ${typeText(props.get(state)!)}`);
        expect(methods.has(`is${cap(state)}`) || methods.has(`get${cap(state)}`), `${state} を読むメソッドがある`).toBe(true);
      }
      if (/^default[A-Z]/.test(name)) expect(props.has(`on${name.slice('default'.length)}Change`), `${name} には通知がある`).toBe(true);
    }
    // 以前の言い方が戻ってこないように
    for (const old of ['visible', 'collapsed', 'active', 'dir', 'onToggle', 'onClose', 'onChange']) expect(props.has(old), old).toBe(false);
  });
});
