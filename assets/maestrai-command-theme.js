/* Presentation-only theme preference; no API calls, no account or portfolio data. */
(function () {
  'use strict';
  var KEY = 'maestrai.command-center.theme';
  var root = document.documentElement;
  function valid(value) { return value === 'light' || value === 'dark'; }
  function read() {
    try { var value = window.localStorage.getItem(KEY); return valid(value) ? value : 'light'; }
    catch (error) { return 'light'; }
  }
  function syncButtons(theme) {
    document.querySelectorAll('[data-cc-set-theme]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-cc-set-theme') === theme));
    });
  }
  function setTheme(theme, remember) {
    if (!valid(theme)) return;
    root.setAttribute('data-cc-theme', theme);
    syncButtons(theme);
    if (remember) { try { window.localStorage.setItem(KEY, theme); } catch (error) { /* Theme still works for this visit. */ } }
  }
  setTheme(read(), false);
  function init() {
    syncButtons(root.getAttribute('data-cc-theme'));
    document.querySelectorAll('[data-cc-set-theme]').forEach(function (button) {
      button.addEventListener('click', function () { setTheme(button.getAttribute('data-cc-set-theme'), true); });
    });
    window.addEventListener('storage', function (event) {
      if (event.key === KEY) setTheme(valid(event.newValue) ? event.newValue : 'light', false);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
