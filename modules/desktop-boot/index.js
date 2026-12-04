// Run before the shell is parsed so the legacy grid cannot flash on slow loads.
(() => {
  'use strict';
  if (new URLSearchParams(location.search).has('preview')) return;
  const root = document.documentElement;
  root.classList.add('snow-boot');
  const timer = setTimeout(() => root.classList.add('snow-boot-slow'), 20000);
  document.addEventListener('DOMContentLoaded', () => {
    clearTimeout(timer);
    root.classList.remove('snow-boot', 'snow-boot-slow');
  }, { once: true });
})();
