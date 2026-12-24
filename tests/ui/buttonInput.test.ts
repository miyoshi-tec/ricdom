// uiButton / uiInput (設計書 E: 検証用の純粋関数部品、v1 A15 の rest スプレッド契約継承)
//
// テスト内では戻り値を `RicElementNode` (全既知タグの判別可能ユニオン) と交差させると
// EventProps のマップ型が `this` を `never` に潰してしまう (実際に個別タグへ絞り込んだ
// 場合には起きない、テストの書き方に起因する型上の制約)。ここでは戻り値の形を
// 直接言い表すシンプルなローカル型にキャストして回避する。

import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { uiButton } from '../../src/ui/button.js';
import { uiInput } from '../../src/ui/input.js';
import type { UiInputProps } from '../../src/ui/input.js';
import { captureConsole } from '../_helpers/console.js';

interface TestButtonNode {
  tag: string;
  class: string;
  id?: string;
  disabled?: boolean;
  children: unknown;
  onclick?: (ev?: unknown) => void;
  [key: string]: unknown;
}

interface TestInputNode {
  tag: string;
  class: string;
  type: string;
  value: string;
  disabled?: boolean;
  oninput?: (ev: unknown) => void;
}

describe('uiButton', () => {
  it('既定は tag:button, class:ric-button', () => {
    const node = uiButton('OK') as unknown as TestButtonNode;
    expect(node.tag).toBe('button');
    expect(node.class).toBe('ric-button');
    expect(node.children).toEqual(['OK']);
  });

  it('variant がクラスに反映される', () => {
    const node = uiButton({ variant: 'primary' }, 'x') as unknown as TestButtonNode;
    expect(node.class).toBe('ric-button ric-button--primary');
  });

  it('disabled: true で disabled 属性が付く', () => {
    const node = uiButton({ disabled: true }, 'x') as unknown as TestButtonNode;
    expect(node.disabled).toBe(true);
  });


  // 'link' variant の復活 (App-B からの報告、2.0.0-alpha.8、設計書 §20「v1 で正式 prop
  // だったものは復活が原則」)。他 variant と同じ `.ric-button--${variant}` 命名規則。
  it('variant: "link" がクラスに反映される', () => {
    const node = uiButton({ variant: 'link' }, 'x') as unknown as TestButtonNode;
    expect(node.class).toBe('ric-button ric-button--link');
  });

  // size は 2.0.0-alpha.55 で廃止した (CSS の B 案、オーナー決定。互換の処理は持たない)。大きさは文字に付いてくるので、
  // 小さくするなら fontSize を書く (行ごとなら行の style に fontSize と --ric-space)。黙って無視しないよう、開発用のビルドで知らせる。
  // 知らせは 1 回だけ (描くたびに 1 つずつ出ると、ボタンの多い画面で流れてしまう)。製品用のビルドには知らせのコードを入れない。
  describe('size (2.0.0-alpha.55 で廃止)', () => {
    it('寸法のクラスは付かない', () => {
      const warn = captureConsole('warn');
      const node = uiButton({ size: 'sm' } as never, 'x') as unknown as TestButtonNode;
      warn.restore();
      expect(node.class).toBe('ric-button');
    });

    it('開発用のビルドでは、size を渡すと代わりの書き方を知らせる (1 回だけ)', async () => {
      vi.resetModules();
      const fresh = (await import('../../src/ui/button.js')).uiButton;
      const warn = captureConsole('warn');
      fresh({ size: 'sm' } as never, 'x');
      fresh({ size: 'lg' } as never, 'y');
      fresh('z');
      warn.restore();
      expect(warn.messages()).toHaveLength(1);
      const [message] = warn.messages();
      expect(message).toMatch(/^ricdom: /);
      expect(message).toContain('ricdom: uiButton has no prop "size". A button follows its font size:');
      expect(message).toContain("fontSize: '.85em'");
      expect(message).toContain("'--ric-space': '.25em'");
    });

    it('製品用 (NODE_ENV=production) では知らせない', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.resetModules();
      const fresh = (await import('../../src/ui/button.js')).uiButton;
      const warn = captureConsole('warn');
      fresh({ size: 'sm' } as never, 'x');
      warn.restore();
      expect(warn.messages()).toEqual([]);
    });
  });

  it('rest スプレッドで onclick/id/data-* 等の任意属性を透過する (基底クラスは保たれる)', () => {
    let clicked = false;
    const node = uiButton(
      {
        onclick: () => {
          clicked = true;
        },
        id: 'my-btn',
        'data-testid': 'save',
        class: 'extra',
      },
      'x',
    ) as unknown as TestButtonNode;
    expect(node.id).toBe('my-btn');
    expect(node['data-testid']).toBe('save');
    expect(node.class).toBe('ric-button extra'); // rest から class を渡しても基底クラスは失われない
    node.onclick?.();
    expect(clicked).toBe(true);
  });
});

describe('uiInput', () => {
  it('既定は tag:input, class:ric-input, type:text, value:""', () => {
    const node = uiInput() as unknown as TestInputNode;
    expect(node.tag).toBe('input');
    expect(node.class).toBe('ric-input');
    expect(node.type).toBe('text');
    expect(node.value).toBe('');
  });

  it('value は空文字でも常に含まれる (FORCE_REAPPLY 対象キーとして反映されるよう)', () => {
    const node = uiInput({ value: '' }) as unknown as TestInputNode;
    expect('value' in node).toBe(true);
    expect(node.value).toBe('');
  });

  it('rest スプレッドで oninput/id 等を透過しつつ、基底の class/type/value は内部で確定する', () => {
    let seen = '';
    const node = uiInput({
      value: 'hello',
      oninput: (ev: Event) => {
        seen = (ev.target as HTMLInputElement).value;
      },
      class: 'extra',
      type: 'password',
    }) as unknown as TestInputNode;
    expect(node.class).toBe('ric-input extra');
    expect(node.type).toBe('password');
    expect(node.value).toBe('hello');
    node.oninput?.({ target: { value: 'typed' } });
    expect(seen).toBe('typed');
  });

  it('disabled: true で disabled 属性が付く', () => {
    const node = uiInput({ disabled: true }) as unknown as TestInputNode;
    expect(node.disabled).toBe(true);
  });

  // v1 ui_input.js 継承の maxlength (v1→v2 パリティ一括監査 #6)。当初 UiInputProps に
  // 型が無く、rest 経由で通ってはいたが discoverable ではなかった。
  it('maxlength を指定すると属性が出る', () => {
    const node = uiInput({ maxlength: 10 }) as unknown as TestInputNode & { maxlength?: number };
    expect(node.maxlength).toBe(10);
  });

  it('maxlength 省略時は属性を持たない', () => {
    const node = uiInput() as unknown as TestInputNode & { maxlength?: number };
    expect('maxlength' in node).toBe(false);
  });

  it('型テスト: UiInputProps.maxlength は number (null は「付けない」) (v1→v2 パリティ一括監査 #6)', () => {
    expectTypeOf<UiInputProps['maxlength']>().toEqualTypeOf<number | null | undefined>();
    expect(true).toBe(true);
  });
});
