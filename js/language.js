(function () {
  'use strict';
  var lang = document.documentElement.lang;
  window.readerText = function (text) { return text.split('|')[['kk', 'ru', 'en'].indexOf(lang)]; };
  function updateLinks() {
    var hash = /^#e-[\w-]+$/.test(location.hash) ? location.hash : '';
    document.querySelectorAll('[data-language]').forEach(function (link) { link.hash = hash; });
  }
  updateLinks();
  window.addEventListener('hashchange', updateLinks);
})();

(() => {
  const letters = 'әғқңөұүіһёй';
  const plain = s => s.normalize('NFC').toLocaleLowerCase('kk').replace(/\s+/g, ' ').trim();
  window.foldSearch = s => plain(s).replace(/[әғқңөұүіһёй]/g, c => 'агкноууихеи'[letters.indexOf(c)]);
  const input = document.querySelector('#q');
  if (!input) return;
  const links = document.createElement('nav');
  links.className = 'search-links';
  links.setAttribute('aria-label', readerText('Іздеу нәтижелері|Результаты поиска|Search results'));
  input.closest('.search').after(links);
  window.searchLinks = (field, rows) => {
    const q = plain(field.value);
    links.replaceChildren();
    links.hidden = !q;
    if (!q) return;
    const rank = row => Number(!plain(row.original).includes(q));
    for (const {el} of rows.sort((a,b) => rank(a)-rank(b)).slice(0,5)) {
      const a = document.createElement('a');
      a.href = '#' + el.id;
      a.textContent = el.id.slice(2) + ' · ' + el.querySelector('.entry__title,h3').textContent;
      links.append(a);
    }
  };
  links.hidden = true;
  if (!document.body.classList.contains('reader')) return;
  input.closest('.search').hidden = false;
  const rows = Array.from(document.querySelectorAll('article'), el => {
    const original = el.querySelector('h3').textContent + ' ' + el.querySelector('p').textContent;
    return {el, original, text: foldSearch(el.id.slice(2)+' '+original)};
  });
  input.oninput = () => {
    const q = foldSearch(input.value);
    rows.forEach(row => row.el.hidden = !row.text.includes(q));
    const visible = rows.filter(row => !row.el.hidden);
    searchLinks(input, visible);
    document.querySelector('#status').textContent = visible.length + ' / ' + rows.length;
  };
  window.addEventListener('hashchange', () => {
    if (document.getElementById(location.hash.slice(1))?.hidden) {
      input.value = '';
      input.oninput();
      document.getElementById(location.hash.slice(1)).scrollIntoView();
    }
  });
})();
