// `<script>` で読む `ricdom-md-editor.iife.js`・`.min.js` の入口 (形の決まりは ricdom.ts)。
import * as api from '../mdEditor/index.js';

Object.assign(globalThis, { ricdomMdEditor: Object.freeze({ ...api }) });
