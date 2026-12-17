(function () {
  'use strict';

  var doc = document;
  var $ = function (sel, root) { return (root || doc).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); };
  var t = window.readerText;
  var key = 'chronicle-answers';
  function remember() {
    try {
      sessionStorage.setItem(key, JSON.stringify(qs.map(function(q) {
        var option = $('input:checked', q);
        return option && [q.dataset.id, q.dataset.version, option.dataset.choice, q.classList.contains('q--done')];
      })));
    } catch { /* Жеке режимде ағымдағы бетте ғана. */ }
  }

  var form = $('#quiz');
  var qs = $$('.q', form);
  var score = $('#score');
  var scoreT = $('#score-t');

  function titleOf(id) {
    var title = doc.getElementById(id + '-t');
    return (title || doc.querySelector('#'+id+' h3'))?.textContent || id;
  }
  function feedback(q, right) {
    var fb = $('.q__fb', q);
    var id = q.getAttribute('data-target');
    fb.textContent = '';
    var b = doc.createElement('b');
    b.textContent = right ? t('Дұрыс. |Верно. |Correct. ') : t('Қате. |Неверно. |Incorrect. ');
    fb.appendChild(b);
    if (!right) fb.appendChild(doc.createTextNode(t('Дұрыс жауап: |Правильный ответ: |Correct answer: ') + q.getAttribute('data-right') + '. '));
    fb.appendChild(doc.createTextNode(q.dataset.explanation + t(' Шежіреде: | В хронике: | Chronicle: ')));
    var a = doc.createElement('a');
    a.href = '#' + id;
    a.textContent = titleOf(id);
    fb.appendChild(a);
  }

  form.hidden = false;
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  // Жауап «Тексеру» түймесімен ғана қабылданады: радиотүймелерде көрсеткі пернесі таңдауды бірден өзгертеді
  form.addEventListener('change', remember);
  form.addEventListener('click', function (e) {
    var btn = e.target.closest('.q__check');
    if (!btn) return;
    var q = btn.closest('.q');
    if (q.classList.contains('q--done')) return;
    check(q, false);
  });
  function check(q, restoring) {
    var input = $('input:checked', q);
    if (!input) { $('.q__fb', q).textContent = t('Алдымен жауапты таңдаңыз.|Выберите ответ.|Choose an answer.'); return; }
    var answer = q.getAttribute('data-answer');
    var right = input.value === answer;
    q.classList.add('q--done');
    q.setAttribute('data-ok', right ? '1' : '0');
    if (!restoring && window.recordAnswer) window.recordAnswer(q, input, right);
    $$('input', q).forEach(function (r) {
      if (r === input) r.closest('.q__opt').classList.add(right ? 'is-right' : 'is-wrong');
      else if (r.value === answer) r.closest('.q__opt').classList.add('is-right');
      r.disabled = r !== input;
    });
    feedback(q, right);
    if (!restoring) {
      remember();
      q.dispatchEvent(new CustomEvent('quiz-answer', { detail: input.dataset.choice }));
      input.focus(); // түйме жасырылады, фокус сұрақтың ішінде қалады

    }
    var done = qs.filter(function (x) { return x.classList.contains('q--done'); });
    if (done.length === qs.length) {
      var ok = done.filter(function (x) { return x.getAttribute('data-ok') === '1'; }).length;
      scoreT.textContent = t('Нәтиже: |Результат: |Score: ') + ok + '/' + qs.length;
      score.hidden = false;
      $('.q__fb', q).appendChild(doc.createTextNode(t(' Барлық сұраққа жауап берілді: | Все ответы приняты: | All questions answered: ') + ok + '/' + qs.length + '.'));
    }
  }
  try {
    var saved = JSON.parse(sessionStorage.getItem(key) || '[]');
    qs.forEach(function(q, i) {
      var entry = saved[i];
      if (!entry || entry[0] !== q.dataset.id || entry[1] !== q.dataset.version) return;
      var option = $$('input', q).find(function(el) { return el.dataset.choice === entry[2]; });
      if (!option) return;
      option.checked = true;
      if (entry[3]) check(q, true);
    });
  } catch { /* Сақталған таңдау жоқ. */ }
  $('#quiz-reset').addEventListener('click', function () {
    form.reset();
    qs.forEach(function (q) {
      q.classList.remove('q--done');
      q.removeAttribute('data-ok');
      $('.q__fb', q).textContent = '';
      $$('.q__opt', q).forEach(function (l) { l.classList.remove('is-right', 'is-wrong'); });
      $$('input', q).forEach(function (r) { r.disabled = false; });
    });
    remember();
    score.hidden = true;
    $('input', qs[0]).focus();
  });
})();
