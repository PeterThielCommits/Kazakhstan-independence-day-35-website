(function () {
  'use strict';
  function updateLinks() {
    var hash = /^#e-[\w-]+$/.test(location.hash) ? location.hash : '';
    document.querySelectorAll('[data-language]').forEach(function (link) { link.hash = hash; });
  }
  updateLinks();
  window.addEventListener('hashchange', updateLinks);
})();
