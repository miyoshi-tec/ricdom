// ricdom docs site i18n (plain script, no modules, no build step).
//
// gettext-style: the English string IS the key, and there is no English dictionary.
//   t('Open dialog')                  -> DICT.ja['Open dialog'] ?? 'Open dialog'
//   t('Open dialog', { ja: '開く' })   -> the inline translation for the current language, else as above
//   t`${n} items selected`            -> key '{0} items selected', placeholders filled after lookup
// A missing translation therefore falls back to the English text; the page is never broken
// and nobody has to maintain an `en` table. A string used once can carry its translation inline
// (second argument); a string used in several places goes into the page's dictionary once with
// ricdomI18n.addDict('ja', { 'English text': '日本語' }). When both exist, the inline one wins (it
// is the one next to the code). scripts/checkI18n.mjs fails CI when a t() key has neither.
// Re-render on language change: ricdomI18n.onLangChange(() => app.renderNow()).
// The language comes from `?lang=en` / `?lang=ja` in the URL when present, else from the last choice
// (localStorage), else from the browser.
(function () {
  var LANGS = ['en', 'ja'];
  var STORAGE_KEY = 'ricdom-site.lang';
  var dict = {};
  var listeners = [];

  // `?lang=en` / `?lang=ja` in the URL names the language, so a link can point at one language
  // of a page. An unknown value is ignored.
  var fromUrl = function () {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      return LANGS.indexOf(q) >= 0 ? q : null;
    } catch (e) { return null; }
  };

  // Order: the URL, then the language chosen last time, then the browser's language. A language
  // named in the URL is also remembered, so the next page opens in it too.
  var detect = function () {
    var q = fromUrl();
    if (q) {
      try { localStorage.setItem(STORAGE_KEY, q); } catch (e) { /* ignore */ }
      return q;
    }
    try {
      var stored = localStorage.getItem(STORAGE_KEY);
      if (LANGS.indexOf(stored) >= 0) return stored;
    } catch (e) { /* storage may be blocked (private window, file://) */ }
    return String(navigator.language || '').toLowerCase().indexOf('ja') === 0 ? 'ja' : 'en';
  };
  var lang = detect();
  if (typeof document !== 'undefined') document.documentElement.lang = lang;

  // Fill {0}, {1}... after lookup so a translation can reorder the placeholders.
  var fill = function (text, values) {
    return text.replace(/\{(\d+)\}/g, function (m, i) { return i in values ? String(values[i]) : m; });
  };

  var t = function (key, inline) {
    if (Array.isArray(key)) { // tagged template: t`${a} of ${b}`
      var values = Array.prototype.slice.call(arguments, 1);
      var tpl = key.reduce(function (acc, part, i) { return acc + '{' + (i - 1) + '}' + part; });
      var hit = dict[lang] && dict[lang][tpl];
      return fill(hit != null ? hit : tpl, values);
    }
    // t('English', { ja: '日本語' }): the inline translation for the current language comes first.
    if (inline && inline[lang] != null) return inline[lang];
    var found = dict[lang] && dict[lang][key];
    return found != null ? found : key;
  };

  window.ricdomI18n = {
    t: t,
    LANGS: LANGS,
    addDict: function (l, entries) { dict[l] = Object.assign(dict[l] || {}, entries); },
    getLang: function () { return lang; },
    setLang: function (next) {
      if (LANGS.indexOf(next) < 0 || next === lang) return;
      lang = next;
      try { localStorage.setItem(STORAGE_KEY, next); } catch (e) { /* ignore */ }
      document.documentElement.lang = next;
      // Keep `?lang=` in step, or a reload would bring the old language back. The hash stays.
      if (fromUrl()) {
        try {
          var url = new URL(location.href);
          url.searchParams.set('lang', next);
          history.replaceState(history.state, '', url);
        } catch (e) { /* ignore */ }
      }
      listeners.slice().forEach(function (fn) { fn(next); });
    },
    onLangChange: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    },
  };
})();
