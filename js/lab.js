/* Тәуелсіздік шежіресі — «Шежіремен ойна»: сенің жылың, ретімен қой, екі жылды салыстыру,
   жыл карточкасы (PNG) және жылдам шолу. Барлық дерек беттегі шежіре жазбаларынан оқылады. */
(function () {
  'use strict';

  var doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var FIRST = 1991, LAST = +$$('.sheet').slice(-1)[0].dataset.end;

  /* ---------- Деректер: шежіре жазбалары ---------- */
  var periods = {};
  $$('.sheet[data-period]').forEach(function (s) {
    var t = $('.sheet__title', s);
    periods[s.getAttribute('data-period')] = { name: t ? t.lastChild.textContent.trim() : '', num: t ? $('.sheet__num', t).textContent.trim() : '' };
  });
  var entries = $$('.entry').map(function (e) {
    var time = $('time', e), d = time.getAttribute('datetime'), sheet = e.closest('.sheet');
    return {
      graded: e.dataset.status === "historical", id: e.id, d: d, y: +d.slice(0, 4), date: time.textContent.trim(),
      title: $('.entry__title', e).textContent.trim(),
      cat: e.getAttribute('data-cat'), catName: $('.entry__cat', e).textContent.trim(),
      period: sheet ? sheet.getAttribute('data-period') : ''
    };
  }).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  if (!entries.length) return;
  var byYear = {};
  entries.forEach(function (e) { (byYear[e.y] = byYear[e.y] || []).push(e); });
  var years = Object.keys(byYear).map(Number).sort(function (a, b) { return a - b; });
  function periodOf(y) {
    var s = $('#y' + y); s = s && s.closest('.sheet');
    if (s) return s.getAttribute('data-period');
    // Жазбасы жоқ жыл: кезең шекаралары бойынша
    var period = $$('.sheet').find(function (el) { return y >= +el.dataset.start && y <= +el.dataset.end; });
    return period && period.dataset.period;
  }
  // Ең жақын жазба (тең қашықтықта ертерегі)
  function nearest(y) {
    var best = null;
    years.forEach(function (x) { if (best === null || Math.abs(x - y) < Math.abs(best - y)) best = x; });
    return byYear[best][0];
  }

  /* ---------- Көмекші: элемент құру ---------- */
  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function link(e) {
    var a = el('a', null, e.title);
    a.href = '#' + e.id;
    return a;
  }
  // Қазақ тілінде зат есім саннан кейін көпше түрге түспейді
  function count(n, w) { return n + ' ' + w; }

  var lab = $('#lab');
  if (!lab) return;
  lab.hidden = false;

  /* =====================================================================
     Жыл карточкасы: <canvas> арқылы PNG, сервер мен желісіз
     ===================================================================== */
  var CARD_W = 1200, CARD_H = 630;
  function fontsReady() {
    if (!doc.fonts || !doc.fonts.load) return Promise.resolve();
    return Promise.all([
      doc.fonts.load('800 160px Geologica'), doc.fonts.load('600 40px Geologica'),
      doc.fonts.load('400 30px Literata'), doc.fonts.load('700 26px "PT Sans Narrow"')
    ]).catch(function () { /* жүйелік қаріппен салынады */ });
  }
  function fit(ctx, text, max) {
    if (ctx.measureText(text).width <= max) return text;
    var t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t.replace(/\s+$/, '') + '…';
  }
  // spec: {kicker, big, sub, rows: [[белгі, мәтін]], more, file}
  function drawCard(spec) {
    var c = el('canvas'), s = 2;
    c.width = CARD_W * s; c.height = CARD_H * s;
    var g = c.getContext('2d');
    g.scale(s, s);
    // Фон: түнгі көк және биіктік сызықтарына ұқсас жалпылама толқындар
    var bg = g.createLinearGradient(0, 0, CARD_W, CARD_H);
    bg.addColorStop(0, '#0a3d57'); bg.addColorStop(1, '#0a2a3d');
    g.fillStyle = bg; g.fillRect(0, 0, CARD_W, CARD_H);
    g.strokeStyle = 'rgba(0, 175, 202, .16)'; g.lineWidth = 1.5;
    for (var k = 0; k < 14; k++) {
      g.beginPath();
      for (var x = 0; x <= CARD_W; x += 12) {
        var y = 70 + k * 44 + Math.sin(x / 140 + k * 0.7) * 16 + Math.sin(x / 53 + k) * 5;
        if (x) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = '#fec50c'; g.fillRect(0, 0, 14, CARD_H);
    var L = 72, LABEL = 250;
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#7fd6e4'; g.font = '700 26px "PT Sans Narrow", "Arial Narrow", Arial, sans-serif';
    g.fillText(fit(g, spec.kicker.toUpperCase(), CARD_W - 2 * L), L, 84);
    g.fillStyle = '#fec50c'; g.font = '800 168px Geologica, "Segoe UI", Arial, sans-serif';
    g.fillText(spec.big, L - 6, 250);
    var bw = g.measureText(spec.big).width;
    if (spec.sub) {
      g.fillStyle = '#ffffff'; g.font = '600 38px Geologica, "Segoe UI", Arial, sans-serif';
      g.fillText(fit(g, spec.sub, CARD_W - 2 * L - bw - 36), L + bw + 36, 238);
    }
    var y0 = 330, rows = spec.rows.slice(0, 5);
    rows.forEach(function (r, i) {
      var yy = y0 + i * 52;
      g.fillStyle = '#fec50c'; g.font = '700 26px "PT Sans Narrow", "Arial Narrow", Arial, sans-serif';
      g.fillText(fit(g, r[0], LABEL - 20), L, yy);
      g.fillStyle = '#eaf4f7'; g.font = '400 30px Literata, Cambria, serif';
      g.fillText(fit(g, r[1], CARD_W - 2 * L - LABEL), L + LABEL, yy);
    });
    if (spec.more) {
      g.fillStyle = '#9fc3cf'; g.font = '400 24px Literata, Cambria, serif';
      g.fillText(spec.more, L + LABEL, y0 + rows.length * 52 - 12);
    }
    g.fillStyle = 'rgba(255, 255, 255, .18)'; g.fillRect(L, CARD_H - 74, CARD_W - 2 * L, 1);
    g.fillStyle = '#cfe3ea'; g.font = '700 24px "PT Sans Narrow", "Arial Narrow", Arial, sans-serif';
    g.fillText('ТӘУЕЛСІЗДІК ШЕЖІРЕСІ · 1991–2026', L, CARD_H - 36);
    g.textAlign = 'right';
    g.fillStyle = '#9fc3cf'; g.font = '400 22px "PT Sans Narrow", "Arial Narrow", Arial, sans-serif';
    g.fillText('Деректер шежіредегі дереккөздерден', CARD_W - L, CARD_H - 36);
    return c;
  }
  function saveCard(spec, btn, status) {
    btn.disabled = true;
    status.textContent = 'Карточка дайындалып жатыр…';
    fontsReady().then(function () {
      var c = drawCard(spec);
      function done(url, revoke) {
        var a = el('a'); a.href = url; a.download = spec.file;
        doc.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
        if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        status.textContent = 'Карточка сақталды: ' + spec.file;
        btn.disabled = false;
      }
      if (c.toBlob) c.toBlob(function (b) { if (b) done(URL.createObjectURL(b), true); else done(c.toDataURL('image/png')); }, 'image/png');
      else done(c.toDataURL('image/png'));
    }).catch(function () {
      status.textContent = 'Карточканы жасау мүмкін болмады.';
      btn.disabled = false;
    });
  }
  function cardControls(getSpec) {
    var wrap = el('div', 'card-ctl');
    var b = el('button', 'link-btn card-ctl__btn', 'Карточканы PNG ретінде сақтау');
    b.type = 'button';
    var st = el('span', 'card-ctl__st'); st.setAttribute('role', 'status');
    b.addEventListener('click', function () { saveCard(getSpec(), b, st); });
    wrap.appendChild(b); wrap.appendChild(st);
    return wrap;
  }

  /* =====================================================================
     01 · Сенің жылың
     ===================================================================== */
  var yyForm = $('#yy-form'), yyIn = $('#yy-in'), yyErr = $('#yy-err'), yyOut = $('#yy-out');
  var AGES = [[0, 'Туған жылың'], [5, '5 жас'], [10, '10 жас'], [18, '18 жас']];
  function yearList(y) {
    var box = el('div', 'yy__ev');
    if (y < FIRST) { box.appendChild(el('p', 'yy__none', 'Шежіре 1991 жылдан басталады.')); return box; }
    if (y > LAST) { box.appendChild(el('p', 'yy__none', 'Бұл жыл әлі алда.')); return box; }
    var list = byYear[y];
    if (!list) {
      var n = nearest(y), p = el('p', 'yy__none', 'Бұл жылы шежіреде жазба жоқ. Ең жақын жазба: ');
      p.appendChild(link(n));
      p.appendChild(doc.createTextNode(' (' + n.y + ').'));
      box.appendChild(p);
      return box;
    }
    var ul = el('ul', 'yy__list');
    list.forEach(function (e) {
      var li = el('li');
      li.appendChild(el('span', 'yy__date', e.date));
      li.appendChild(link(e));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    return box;
  }
  function showYear(by) {
    yyOut.textContent = '';
    var sum = el('p', 'yy__sum');
    if (by < FIRST) sum.textContent = 'Тәуелсіздік жарияланған 1991 жылы сен ' + (FIRST - by) + ' жасқа толдың.';
    else if (by === FIRST) sum.textContent = 'Сен Тәуелсіздік жарияланған жылы тудың.';
    else sum.textContent = 'Сен тәуелсіз Қазақстанда тудың: сол жылы тәуелсіздікке ' + (by - FIRST) + ' жыл толды.';
    var lived = entries.filter(function (e) { return e.y >= by; }).length;
    sum.appendChild(doc.createTextNode(lived === entries.length ? ' Шежіредегі ' + entries.length + ' жазбаның бәрі туған жылыңнан бергі кезеңге жатады.'
      : ' Шежіредегі ' + entries.length + ' оқиғаның ішінен ' + lived + ' жазба туған жылыңнан бергі кезеңге жатады.'));
    yyOut.appendChild(sum);
    var ol = el('ol', 'yy__steps');
    AGES.forEach(function (a) {
      var y = by + a[0], inside = y >= FIRST && y <= LAST, li = el('li', 'yy__step' + (inside ? '' : ' is-out'));
      var h = el('p', 'yy__h');
      h.appendChild(el('span', 'yy__age', a[1]));
      if (inside) {
        var ya = el('a', 'yy__y', String(y)); ya.href = '#y' + y;
        if (!byYear[y]) ya.href = '#' + nearest(y).id;
        ya.setAttribute('aria-label', y + ' жыл, шежіреде ашу');
        h.appendChild(ya);
      } else h.appendChild(el('span', 'yy__y', String(y)));
      li.appendChild(h);
      li.appendChild(yearList(y));
      ol.appendChild(li);
    });
    yyOut.appendChild(ol);
    yyOut.appendChild(cardControls(function () {
      var rows = [];
      AGES.forEach(function (a) {
        var y = by + a[0];
        if (y < FIRST || y > LAST) return;
        var list = byYear[y];
        rows.push([a[1] + ' · ' + y, list ? list[0].title + (list.length > 1 ? ' және тағы ' + (list.length - 1) : '') : 'шежіреде бұл жылы жазба жоқ']);
      });
      if (!rows.length) rows.push(['Шежіре', '1991–' + LAST + ' жылдардағы ' + entries.length + ' оқиға']);
      return { kicker: 'Менің жылым', big: String(by),
        sub: lived + ' оқиға менің өмірімде', rows: rows, file: 'shezhire-menin-zhylym-' + by + '.png' };
    }));
  }
  yyForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = yyIn.value.trim(), by = /^\d{4}$/.test(v) ? +v : NaN;
    if (!(by >= 1920 && by <= LAST)) {
      yyErr.textContent = 'Төрт таңбалы жылды жазыңыз: 1920 мен ' + LAST + ' аралығында.';
      yyIn.setAttribute('aria-invalid', 'true');
      yyIn.focus();
      return;
    }
    yyErr.textContent = '';
    yyIn.removeAttribute('aria-invalid');
    showYear(by);
  });
  yyIn.addEventListener('input', function () {
    // Тек цифрлар: басқа таңбалар бірден алынып тасталады
    var v = yyIn.value.replace(/\D/g, '').slice(0, 4);
    if (v !== yyIn.value) yyIn.value = v;
    if (yyErr.textContent) { yyErr.textContent = ''; yyIn.removeAttribute('aria-invalid'); }
  });

  /* =====================================================================
     02 · Ретімен қой: сүйреу, пернетақта, FLIP-анимация
     ===================================================================== */
  var ord = $('#ord'), ordRes = $('#ord-res'), ordCheck = $('#ord-check'), ordNew = $('#ord-new');
  var ordDone = false, N = 6;
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Орын ауыстыру анимациясы: элементтер ескі орнынан жаңасына жылжиды
  function flip(fn) {
    var items = $$('.ord__i', ord), before = items.map(function (x) { return x.getBoundingClientRect().top; });
    fn();
    if (reduce.matches) return;
    items.forEach(function (x, i) {
      if (x.classList.contains('is-drag')) return;
      var dy = before[i] - x.getBoundingClientRect().top;
      if (!dy) return;
      x.style.transition = 'none'; x.style.transform = 'translateY(' + dy + 'px)';
      x.getBoundingClientRect();
      x.style.transition = ''; x.style.transform = '';
    });
  }
  function renumber() {
    $$('.ord__i', ord).forEach(function (li, i) {
      $('.ord__n', li).textContent = i + 1;
      $('.ord__up', li).disabled = ordDone || i === 0;
      $('.ord__down', li).disabled = ordDone || i === N - 1;
    });
  }
  function say(t) { ordRes.textContent = t; }
  function posOf(li) { return $$('.ord__i', ord).indexOf(li) + 1; }
  function move(li, dir) {
    var sib = dir < 0 ? li.previousElementSibling : li.nextElementSibling;
    if (!sib || ordDone) return;
    flip(function () { ord.insertBefore(li, dir < 0 ? sib : sib.nextElementSibling); });
    renumber();
    say('«' + li.getAttribute('data-title') + '» енді ' + posOf(li) + '-орында.');
  }
  function arrowBtn(cls, label, path) {
    var b = el('button', 'ord__b ' + cls); b.type = 'button';
    b.setAttribute('aria-label', label);
    b.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="' + path + '"/></svg>';
    return b;
  }
  function newGame() {
    ordDone = false;
    ord.classList.remove('is-done');
    ordCheck.disabled = false;
    say('');
    // Әр жылдан бір жазба: дұрыс рет бір мәнді болады
    var pools = years.map(function (y) {
      return byYear[y].filter(function (e) { return e.graded; });
    }).filter(function (pool) { return pool.length; });
    var pick = shuffle(pools).slice(0, N).map(function (pool) {
      return pool[Math.floor(Math.random() * pool.length)];
    });
    var sorted = pick.slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    while (pick.every(function (e, i) { return e === sorted[i]; })) shuffle(pick);
    ord.textContent = '';
    pick.forEach(function (e) {
      var li = el('li', 'ord__i');
      li.setAttribute('data-d', e.d); li.setAttribute('data-id', e.id); li.setAttribute('data-title', e.title);
      li.setAttribute('data-date', e.date + ' ' + e.y);
      var grip = el('span', 'ord__grip'); grip.setAttribute('aria-hidden', 'true');
      grip.innerHTML = '<svg viewBox="0 0 12 20" focusable="false"><circle cx="3" cy="4" r="1.5"/><circle cx="9" cy="4" r="1.5"/><circle cx="3" cy="10" r="1.5"/><circle cx="9" cy="10" r="1.5"/><circle cx="3" cy="16" r="1.5"/><circle cx="9" cy="16" r="1.5"/></svg>';
      var num = el('span', 'ord__n'); num.setAttribute('aria-hidden', 'true');
      var body = el('span', 'ord__body');
      body.appendChild(el('span', 'ord__t', e.title));
      body.appendChild(el('span', 'ord__c', e.catName));
      var ctl = el('span', 'ord__ctl');
      var up = arrowBtn('ord__up', 'Жоғары жылжыту: ' + e.title, 'M5 12l5-5 5 5');
      var dn = arrowBtn('ord__down', 'Төмен жылжыту: ' + e.title, 'M5 8l5 5 5-5');
      up.addEventListener('click', function () { move(li, -1); (up.disabled ? dn : up).focus(); });
      dn.addEventListener('click', function () { move(li, 1); (dn.disabled ? up : dn).focus(); });
      ctl.appendChild(up); ctl.appendChild(dn);
      li.appendChild(grip); li.appendChild(num); li.appendChild(body); li.appendChild(ctl);
      ord.appendChild(li);
    });
    renumber();
  }
  // Тінтуір мен саусақпен сүйреу (Pointer Events)
  var drag = null;
  ord.addEventListener('pointerdown', function (e) {
    var li = e.target.closest('.ord__i');
    if (!li || ordDone || e.target.closest('button, a') || e.button > 0) return;
    e.preventDefault();
    drag = { li: li, y0: e.clientY, id: e.pointerId };
    li.classList.add('is-drag');
    ord.classList.add('is-sorting');
    try { li.setPointerCapture(e.pointerId); } catch (err) { /* міндетті емес */ }
  });
  ord.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var li = drag.li;
    li.style.transform = 'translateY(' + (e.clientY - drag.y0) + 'px)';
    var r = li.getBoundingClientRect(), mid = r.top + r.height / 2;
    var prev = li.previousElementSibling, next = li.nextElementSibling, top0 = li.offsetTop;
    if (prev && mid < prev.getBoundingClientRect().top + prev.offsetHeight / 2) flip(function () { ord.insertBefore(li, prev); });
    else if (next && mid > next.getBoundingClientRect().top + next.offsetHeight / 2) flip(function () { ord.insertBefore(li, next.nextElementSibling); });
    else return;
    // Элемент тізімде орын ауыстырды: экрандағы орны секірмеуі үшін бастапқы нүкте түзетіледі
    drag.y0 += li.offsetTop - top0;
    li.style.transform = 'translateY(' + (e.clientY - drag.y0) + 'px)';
    renumber();
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var li = drag.li; drag = null;
    li.classList.remove('is-drag');
    ord.classList.remove('is-sorting');
    li.style.transform = '';
    say('«' + li.getAttribute('data-title') + '» ' + posOf(li) + '-орында.');
  }
  ord.addEventListener('pointerup', endDrag);
  ord.addEventListener('pointercancel', endDrag);
  ordCheck.addEventListener('click', function () {
    if (ordDone) return;
    ordDone = true;
    ord.classList.add('is-done');
    var items = $$('.ord__i', ord);
    var sorted = items.slice().sort(function (a, b) { return a.getAttribute('data-d') < b.getAttribute('data-d') ? -1 : 1; });
    var ok = 0;
    items.forEach(function (li, i) {
      var right = sorted[i] === li;
      if (right) ok++;
      li.classList.add(right ? 'is-ok' : 'is-bad');
      var when = el('span', 'ord__when'), a = el('a', null, li.getAttribute('data-date'));
      a.href = '#' + li.getAttribute('data-id');
      when.appendChild(a);
      when.appendChild(el('span', 'vh', right ? ' (орны дұрыс болды)' : ' (орны қате болды)'));
      $('.ord__body', li).appendChild(when);
    });
    renumber();
    ordCheck.disabled = true;
    say(N + ' оқиғадан ' + ok + ' оқиға өз орнында. ' + (ok === N ? 'Тамаша, бәрі дұрыс!' : 'Төменде дұрыс рет көрсетілді.'));
    ordNew.focus();
    // Дұрыс рет: элементтер өз орындарына жылжиды
    setTimeout(function () {
      flip(function () { sorted.forEach(function (li) { ord.appendChild(li); }); });
      renumber();
    }, reduce.matches ? 0 : 650);
  });
  ordNew.addEventListener('click', function () { newGame(); say('Жаңа алты оқиға дайын.'); });
  newGame();

  /* =====================================================================
     03 · Екі жылды салыстыр
     ===================================================================== */
  var selA = $('#cmp-a'), selB = $('#cmp-b'), gap = $('#cmp-gap'), colA = $('#cmp-ca'), colB = $('#cmp-cb');
  years.forEach(function (y) {
    var t = y + ' (' + count(byYear[y].length, 'оқиға') + ')';
    selA.appendChild(new Option(t, y)); selB.appendChild(new Option(t, y));
  });
  selA.value = String(years[0]); selB.value = String(years[years.length - 1]);
  function column(box, y) {
    box.textContent = '';
    var list = byYear[y] || [], p = periodOf(y), per = periods[p] || { num: '', name: '' };
    box.className = 'cmp__col cmp__col--' + p;
    var head = el('div', 'cmp__head');
    var yl = el('a', 'cmp__y', String(y)); yl.href = '#y' + y; yl.setAttribute('aria-label', y + ' жыл, шежіреде ашу');
    head.appendChild(yl);
    head.appendChild(el('p', 'cmp__per', per.num + ' кезең · ' + per.name));
    box.appendChild(head);
    box.appendChild(el('p', 'cmp__n', count(list.length, 'оқиға')));
    var cats = {}, order = [];
    list.forEach(function (e) { if (!cats[e.catName]) { cats[e.catName] = 0; order.push(e.catName); } cats[e.catName]++; });
    var chips = el('ul', 'cmp__cats'); chips.setAttribute('aria-label', 'Бағыттар');
    order.forEach(function (c) { chips.appendChild(el('li', null, c + ' · ' + cats[c])); });
    box.appendChild(chips);
    var ul = el('ul', 'cmp__list');
    list.forEach(function (e) {
      var li = el('li');
      li.appendChild(el('span', 'cmp__d', e.date));
      li.appendChild(link(e));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    box.appendChild(cardControls(function () {
      return { kicker: 'Жыл карточкасы', big: String(y), sub: per.num + ' кезең · ' + per.name,
        rows: list.map(function (e) { return [e.date, e.title]; }),
        more: list.length > 5 ? 'және тағы ' + (list.length - 5) + ' оқиға' : '', file: 'shezhire-' + y + '.png' };
    }));
  }
  function compare() {
    var a = +selA.value, b = +selB.value, lo = Math.min(a, b), hi = Math.max(a, b);
    column(colA, a); column(colB, b);
    if (a === b) { gap.textContent = 'Екі бірдей жыл таңдалды: салыстыру үшін басқа жылды таңдаңыз.'; return; }
    var n = entries.filter(function (e) { return e.y >= lo && e.y <= hi; }).length;
    gap.textContent = 'Екі жылдың арасы — ' + (hi - lo) + ' жыл. ' + lo + '–' + hi + ' жылдары шежіреде ' + count(n, 'оқиға') + ' бар.';
  }
  selA.addEventListener('change', compare);
  selB.addEventListener('change', compare);
  $('#cmp-swap').addEventListener('click', function () { var t = selA.value; selA.value = selB.value; selB.value = t; compare(); });
  compare();

  /* =====================================================================
     Жылдам шолу: бір түймемен шамамен бір минуттық тур
     ===================================================================== */
  var STEPS = [
    ['#stage', 'Басты экран: 35 жылдық жол 3D-рельеф ретінде. Картаны айналдырып, жақындатуға болады, белгілер жазбаларға апарады.'],
    ['#algy-soz', 'Алғы сөз: шежіре неден тұрады және дереккөздер қалай таңдалды.'],
    ['.rn', 'Кезеңдер мен жылдар сызғышы: кез келген жылға бір басумен өтуге болады.'],
    ['#y1991', 'Шежіре 1991 жылдан басталады. Кең экранда оң жақтағы шағын карта оқылып жатқан жылға ұшады.'],
    ['#e-2015-09-02 .ph', 'Мұрағат суреттері айналдырғанда пайда болады, басса толық экранда ашылады. Авторы мен лицензиясы көрсетілген.'],
    ['#e-2017-06-10 .m3d', 'Шартты 3D-модельдер: сүйреп немесе көрсеткі пернелерімен айналдыруға болады.'],
    ['#y2026', '2026 жыл: тәуелсіздікке 35 жыл.'],
    ['#tekser', 'Өзіңді тексер: шежіре бойынша алты сұрақ.'],
    ['#oyna', 'Шежіремен ойна: сенің жылың, «Ретімен қой» ойыны және екі жылды салыстыру.'],
    ['#derekkozder', 'Дереккөздерден оқиғаларға қайта өтуге болады. Шолу аяқталды.']
  ];
  var tourLang = new URLSearchParams(location.search).get('study-lang');
  var tourLabels = {
    ru: ['Экскурсия', 'Назад', 'Далее', 'Завершить', 'Пауза', 'Продолжить',
      'На рельефе показаны 35 лет. Вращайте карту или выберите событие из списка.',
      'Во введении описаны хроника и отбор источников.',
      'Выберите год на шкале, чтобы перейти к событиям.',
      'Хроника начинается в 1991 году. На широком экране справа видна мини-карта.',
      'Откройте архивное фото, чтобы увидеть его целиком. Указаны автор и лицензия.',
      'Для поворота модели используйте мышь или клавиши со стрелками.',
      '2026 год. Казахстан отмечает 35-летие независимости.',
      'Проверьте знания в викторине из шести вопросов.',
      'Найдите свой год, расположите события по порядку или сравните два года.',
      'Ссылки из библиографии ведут к событиям. Экскурсия завершена.'],
    en: ['Guided tour', 'Back', 'Next', 'Finish', 'Pause', 'Resume',
      'The relief represents 35 years. Rotate the map or pick an event from the list.',
      'The introduction explains how the chronicle and its sources were compiled.',
      'Choose a year on the timeline to jump to the events.',
      'The chronicle begins in 1991. Wide screens also show a mini-map.',
      'Open the archive photo for a full view. Check its credit and licence.',
      'Rotate models by dragging or using the arrow keys.',
      'In 2026 Kazakhstan marks 35 years of independence.',
      'Check your knowledge with six questions.',
      'Find your year, put events in order or compare two years.',
      'Follow references back to the events. The tour ends here.']
  }[tourLang];
  var STEP_MS = 6500;
  var tour = $('#tour'), tStart = $('#tour-start'), tStep = $('#tour-step'), tText = $('#tour-text'), tFill = $('#tour-fill'),
    tPlay = $('#tour-play'), tPrev = $('#tour-prev'), tNext = $('#tour-next'), tX = $('#tour-x');
  if (!tour || !tStart) return;
  var ti = -1, tPaused = false, tElapsed = 0, tLast = 0, tRaf = 0, tTarget = null, tAuto = 0;
  function shown(sel) { var n = $(sel); return n && n.getClientRects().length ? n : null; }
  function tGo(i) {
    // Көрінбейтін нысана (мысалы, сүзгімен жасырылған жазба) өткізіліп жіберіледі
    var dir = i < ti ? -1 : 1;
    while (i >= 0 && i < STEPS.length && !shown(STEPS[i][0])) i += dir;
    if (i >= STEPS.length) { tEnd(); return; }
    if (i < 0) return;
    ti = i; tElapsed = 0; tLast = 0;
    if (tTarget) tTarget.classList.remove('is-tour');
    tTarget = $(STEPS[i][0]);
    tTarget.classList.add('is-tour');
    var h = tTarget.getBoundingClientRect().height;
    tAuto = Date.now();
    tTarget.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: h < innerHeight * 0.55 ? 'center' : 'start' });
    tStep.textContent = 'Шолу · ' + (i + 1) + ' / ' + STEPS.length;
    tText.textContent = STEPS[i][1];
    tPrev.disabled = i === 0;
    tNext.textContent = i === STEPS.length - 1 ? 'Аяқтау' : 'Алға';
    if (tourLabels) {
      tStep.textContent = tourLabels[0] + ' · ' + (i+1) + ' / ' + STEPS.length;
      tText.textContent = tourLabels[i+6];
      tNext.textContent = tourLabels[i===STEPS.length-1 ? 3 : 2];
    }
    tFill.style.transform = 'scaleX(0)';
  }
  function tTick(now) {
    tRaf = 0;
    if (tour.hidden) return;
    if (!tPaused) {
      tElapsed += tLast ? now - tLast : 0;
      tFill.style.transform = 'scaleX(' + Math.min(1, tElapsed / STEP_MS) + ')';
      if (tElapsed >= STEP_MS) {
        if (ti === STEPS.length - 1) { tEnd(); return; }
        tGo(ti + 1);
      }
    }
    tLast = tPaused ? 0 : now;
    tRaf = requestAnimationFrame(tTick);
  }
  function tPause(p) {
    tPaused = p;
    tPlay.textContent = p ? 'Жалғастыру' : 'Кідірту';
    if (tourLabels) tPlay.textContent = tourLabels[p ? 5 : 4];
    tPlay.setAttribute('aria-pressed', String(p));
    tour.classList.toggle('is-paused', p);
  }
  function tBegin() {
    tour.hidden = false;
    doc.documentElement.classList.add('is-touring');
    ti = -1; tPause(false);
    tGo(0);
    tPlay.focus({ preventScroll: true });
    if (!tRaf) tRaf = requestAnimationFrame(tTick);
  }
  function tEnd() {
    if (tour.hidden) return;
    tour.hidden = true;
    doc.documentElement.classList.remove('is-touring');
    if (tTarget) tTarget.classList.remove('is-tour');
    tTarget = null; ti = -1;
    if (tRaf) cancelAnimationFrame(tRaf);
    tRaf = 0;
    tStart.focus({ preventScroll: true });
  }
  tStart.hidden = false;
  if (tourLabels) {
    tour.lang = tStart.lang = tourLang;
    tour.setAttribute('aria-label', tourLabels[0]);
    tStart.textContent = tourLabels[0];
    tX.setAttribute('aria-label', tX.title = tourLabels[3]);
    tPrev.textContent = tourLabels[1];
    if (location.hash === '#tour-start') tBegin();
  }
  tStart.addEventListener('click', tBegin);
  tX.addEventListener('click', tEnd);
  tPlay.addEventListener('click', function () { tPause(!tPaused); });
  tPrev.addEventListener('click', function () { tGo(ti - 1); });
  tNext.addEventListener('click', function () { if (ti === STEPS.length - 1) tEnd(); else tGo(ti + 1); });
  doc.addEventListener('keydown', function (e) {
    if (tour.hidden) return;
    if (e.key === 'Escape') { tEnd(); return; }
    // Пайдаланушы беттің өзімен әрекеттессе, тур кідіреді
    if (!tour.contains(e.target) && !e.altKey && !e.ctrlKey && !e.metaKey) tPause(true);
  });
  ['wheel', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, function (e) {
      if (!tour.hidden && Date.now() - tAuto > 400 && !tour.contains(e.target)) tPause(true);
    }, { passive: true });
  });
  doc.addEventListener('visibilitychange', function () { if (doc.hidden && !tour.hidden) tPause(true); });
})();
