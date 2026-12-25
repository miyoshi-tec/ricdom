// 部品が自分で描くボタン (アコーディオンの見出し・タブ・✕ など) は、<form> の中に置いても、押したときに送信しない。
// <button> は type を書かないと送信ボタンになるので、部品の側で type="button" を書く。
import { expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createUiAccordion } from '../../src/ui/accordion.js';
import { createDialog } from '../../src/ui/dialog.js';
import { createUiSplitter } from '../../src/ui/splitter.js';
import { createUiTabs } from '../../src/ui/tabs.js';
import { createToast } from '../../src/ui/toast.js';
import { createUiTweakPanel } from '../../src/ui/tweakPanel.js';
import { createUiCollapseBox } from '../../src/ui/collapseBox.js';
import { flush, setupApp } from '../_helpers/dom.js';

it('部品のボタンは、どれも <form> を送信しない', async () => {
  const root = setupApp();
  const outer = document.createElement('form'); // dialog と toast は portal に出るので、アプリごと <form> に入れる
  root.replaceWith(outer);
  outer.append(root);
  let sent = 0;
  outer.addEventListener('submit', (ev) => {
    ev.preventDefault();
    sent += 1;
  });
  const items = [{ key: 'a', label: 'A', children: 'a' }, { key: 'b', label: 'B', children: 'b' }];
  const app = createApp(
    root,
    {
      acc: createUiAccordion({ items }),
      tabs: createUiTabs({ items }),
      split: createUiSplitter({ side: 'side' }, 'main'),
      panel: createUiTweakPanel({ data: { box: { on: true } } }),
      dlg: createDialog({ title: 'T', open: true }, 'text'),
      toast: createToast(),
      box: createUiCollapseBox({ open: true }, 'x'),
    },
    (s) => [s.acc(), s.tabs(), s.split(), s.panel(), s.box()],
  );
  app.toast.show('hello', { duration: 0 });
  await flush();
  const buttons = [...outer.querySelectorAll('button')];
  expect(buttons.length).toBeGreaterThanOrEqual(8);
  expect(buttons.filter((b) => b.type !== 'button').map((b) => b.className)).toEqual([]);
  for (const b of buttons) b.click();
  expect(sent).toBe(0);
  app.unmount();
});
