// `<script>` で読む `ricdom-ui.iife.js`・`.min.js` の入口 (形の決まりは ricdom.ts)。
import * as api from '../ui/index.js';

Object.assign(globalThis, { ricdomUI: Object.freeze({ ...api }) });
