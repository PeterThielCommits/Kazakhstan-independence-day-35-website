/* Тәуелсіздік шежіресі: 1991–2026 — интерактив */
(function () {
  'use strict';

  var doc = document;
  var $ = function (sel, root) { return (root || doc).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 768px)');

  /* ---------- Мәзір ---------- */
  var nav = $('.nav');
  var toggle = $('.nav__toggle');
  var hdr = $('#hdr');
  var main = $('#main');
  var ftr = $('.ftr');

  function setMenu(open, returnFocus) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    [main, ftr].forEach(function (el) { el.inert = open; });
    if (!open && returnFocus) toggle.focus();
  }
  toggle.addEventListener('click', function () {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('.nav__list a')) setMenu(false);
  });
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) setMenu(false, true);
  });
  window.matchMedia('(min-width: 900px)').addEventListener('change', function (m) {
    if (m.matches) setMenu(false);
  });

  /* ---------- Басты экран: реперлер мен қону ---------- */
  var stage = $('#stage');
  var plane = $('.plane', stage);
  var bmItems = $$('.bms li', stage);
  var R = window.Relief3D; // үш өлшемді рельеф (relief3d.js); WebGL2 болмаса — SVG көрінісі

  // Реперлердің экрандағы нүктелері (stage координатасында): 3D проекциясынан немесе SVG-нүктелерден
  function anchorPoints(s) {
    var o = {};
    if (R && R.active) {
      var v = $('.view', stage).getBoundingClientRect(), p = R.points();
      var dx = v.left - s.left, dy = v.top - s.top;
      Object.keys(p).forEach(function (k) { o[k] = { x: p[k].x + dx, y: p[k].y + dy, bx: p[k].bx + dx, by: p[k].by + dy, vis: p[k].vis }; });
      return o;
    }
    $$('.anchor', plane).forEach(function (el) {
      var r = el.getBoundingClientRect();
      o[el.getAttribute('data-y')] = { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top };
    });
    return o;
  }

  // force — толық қайта орналастыру (өлшем мен жақты қайта таңдау); әйтпесе камера қозғалғанда жақ тұрақты қалады
  function placeBenchmarks(force) {
    if (!wide.matches) {
      if (stage.classList.contains('is-placed')) {
        stage.classList.remove('is-placed');
        bmItems.forEach(function (li) { li.style.left = li.style.top = ''; li.removeAttribute('data-side'); li.classList.remove('is-hidden'); li._w = 0; });
      }
      return;
    }
    stage.classList.add('is-placed');
    var s = stage.getBoundingClientRect();
    var pts = anchorPoints(s);
    // Реперлердің өз нүктелері де жазудың астында қалмауы керек
    var placed = Object.keys(pts).filter(function (k) { return pts[k].vis !== false; }).map(function (k) {
      var q = pts[k], bx = q.bx == null ? q.x : q.bx, by = q.by == null ? q.y : q.by;
      // репердің басы мен тірегі (басынан жердегі негізіне дейін)
      return { l: Math.min(q.x, bx) - 9, r: Math.max(q.x, bx) + 9, t: Math.min(q.y, by) - 9, b: Math.max(q.y, by) + 9 };
    });
    // Басқару түймелерінің үстіне жазу шықпасын
    var ctl = $('.r3d-ctl', stage);
    if (ctl && ctl.offsetWidth) {
      var c = ctl.getBoundingClientRect();
      placed.push({ l: c.left - s.left - 6, r: c.right - s.left + 6, t: c.top - s.top - 6, b: c.bottom - s.top + 6 });
    }
    // Қай жақта басқа жазумен қабаттасу аз болса, жазу сол жаққа қойылады
    function cost(b, order, others) {
      var sum = 0;
      placed.concat(others).forEach(function (p) {
        var w = Math.min(b.r, p.r) - Math.max(b.l, p.l) + 6;
        var h = Math.min(b.b, p.b) - Math.max(b.t, p.t) + 6;
        if (w > 0 && h > 0) sum += w * h;
      });
      var outside = Math.max(0, -b.l) + Math.max(0, b.r - s.width) + Math.max(0, -b.t) + Math.max(0, b.b - s.height);
      return sum + outside * 100 + order; // тең жағдайда үсті, сосын асты
    }
    var labels = [];
    bmItems.forEach(function (li) {
      var a = $('.bm', li);
      var p = pts[a.getAttribute('data-y')];
      if (!p) return;
      // Рельефтің артында қалған не кадрдан шыққан репердің жазуы уақытша жасырылады
      li.classList.toggle('is-hidden', p.vis === false);
      if (p.vis === false) return;
      li.style.left = p.x + 'px';
      li.style.top = p.y + 'px';
      if (force || !li._w) { li._w = a.offsetWidth; li._h = a.offsetHeight; }
      var w = li._w, h = li._h, gap = 14, x = p.x, y = p.y;
      labels.push({ li: li, prev: li.getAttribute('data-side'), sides: {
        above: { l: x - w / 2, r: x + w / 2, t: y - gap - h, b: y - gap },
        below: { l: x - w / 2, r: x + w / 2, t: y + gap, b: y + gap + h },
        right: { l: x + gap, r: x + gap + w, t: y - h / 2, b: y + h / 2 },
        left: { l: x - gap - w, r: x - gap, t: y - h / 2, b: y + h / 2 },
        ne: { l: x - 14, r: x - 14 + w, t: y - gap - h, b: y - gap },
        nw: { l: x + 14 - w, r: x + 14, t: y - gap - h, b: y - gap }
      } });
    });
    // Алдымен кезекпен, сосын екі рет қайта қарау: әр жазу қалғандарының соңғы орнына қарап жақ таңдайды
    for (var pass = 0; pass < 3; pass++) {
      labels.forEach(function (L, n) {
        var others = labels.filter(function (o, m) { return m !== n && o.side && (pass || m < n); })
          .map(function (o) { return o.sides[o.side]; });
        var best = 'above', bestCost = Infinity, costs = {};
        Object.keys(L.sides).forEach(function (k, i) {
          costs[k] = cost(L.sides[k], i, others);
          if (costs[k] < bestCost) { bestCost = costs[k]; best = k; }
        });
        // Камера айналғанда жазу секіріп жүрмеуі үшін: бұрынғы жақ айтарлықтай нашар болмаса, сол қалады
        if (!force && L.prev && costs[L.prev] <= bestCost + 60) best = L.prev;
        L.side = best;
      });
    }
    labels.forEach(function (L) { if (L.side !== L.prev) L.li.setAttribute('data-side', L.side); });
  }

  placeBenchmarks(true);
  if (!reduceMotion.matches) {
    stage.classList.add('is-landing');
    setTimeout(function () { stage.classList.remove('is-landing'); }, R && R.active ? 2900 : 1450);
  }
  if (R) {
    R.onMove = function () { if (R.active) placeBenchmarks(false); };
    R.onReady = function () { placeBenchmarks(true); };
    R.onFail = function () { placeBenchmarks(true); };
  }
  var placeQueued = false;
  function queuePlace() {
    if (placeQueued) return;
    placeQueued = true;
    requestAnimationFrame(function () {
      placeQueued = false;
      // Қону кезінде жазықтық әлі айналып жатыр: өлшемді анимация біткен соң аламыз
      if (plane.getAnimations && plane.getAnimations().some(function (an) { return an.playState === 'running'; })) {
        plane.addEventListener('animationend', queuePlace, { once: true });
        return;
      }
      placeBenchmarks(true);
    });
  }
  if ('ResizeObserver' in window) new ResizeObserver(queuePlace).observe(stage.parentNode);
  window.addEventListener('resize', queuePlace);
  wide.addEventListener('change', queuePlace);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(queuePlace);

  /* ---------- Шежіре: сүзгі және іздеу ---------- */
  var controls = $('#controls');
  var input = $('#q');
  var chips = $$('.chip');
  var status = $('#status');
  var resetBtn = $('#reset');
  var empty = $('#empty');
  var entries = $$('.entry');
  var years = $$('.yr');
  var sheets = $$('.sheet');
  var total = entries.length;

  // Қазақ әріптерін іздеу үшін жалпылау: «Қазақстан» = «казакстан»
  var fold = window.foldSearch;
  // Тек мазмұн: «Толығырақ», «Дереккөз» сияқты қызметтік сөздер әр жазбада бар, іздеуге кірмеуі керек
  var index = entries.map(function (el) {
    var yr = el.closest('.yr').getAttribute('data-year');
    var text = $$('.entry__date, .entry__cat, .entry__title, .entry__sum, .entry__body > p:not(.entry__src-label)', el)
      .map(function (n) { return n.textContent; }).join(' ');
    return { el: el, cat: el.getAttribute('data-cat'), original: text.toLocaleLowerCase('kk'), text: fold(yr + ' ' + text) };
  });

  chips.forEach(function (chip) {
    var cat = chip.getAttribute('data-cat');
    $('.chip__n', chip).textContent = index.filter(function (i) { return i.cat === cat; }).length;
  });

  var state = { cats: [], q: '' };
  var statusTimer = 0;

  function apply(debounceStatus) {
    var q = fold(state.q);
    var shown = 0;
    index.forEach(function (i) {
      var ok = (state.cats.length === 0 || state.cats.indexOf(i.cat) !== -1) && (!q || i.text.indexOf(q) !== -1);
      i.el.hidden = !ok;
      if (ok) shown++;
    });
    window.searchLinks(input, index.filter(function(i){ return !i.el.hidden; }));
    years.forEach(function (y) {
      var off = !$('.entry:not([hidden])', y);
      y.hidden = off;
      var link = $('.rn__y a[data-year="' + y.getAttribute('data-year') + '"]');
      if (link) link.parentNode.classList.toggle('is-off', off);
    });
    sheets.forEach(function (s) { s.hidden = !$('.entry:not([hidden])', s); });
    empty.hidden = shown !== 0;
    var active = state.cats.length > 0 || !!q;
    resetBtn.hidden = !active;
    var msg = !active ? 'Барлығы ' + total + ' оқиға' :
      shown === 0 ? 'Ешқандай оқиға табылмады' : total + ' оқиғаның ' + shown + ' көрсетілді';
    clearTimeout(statusTimer);
    if (debounceStatus) statusTimer = setTimeout(function () { status.textContent = msg; }, 400);
    else status.textContent = msg;
    queueSpy();
  }

  function clearFilters() {
    state.cats = [];
    state.q = '';
    input.value = '';
    chips.forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
    apply(false);
  }

  controls.hidden = false;
  status.textContent = 'Барлығы ' + total + ' оқиға';
  input.addEventListener('input', function () { state.q = input.value; apply(true); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; state.q = ''; apply(false); }
  });
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var cat = chip.getAttribute('data-cat');
      var on = chip.getAttribute('aria-pressed') !== 'true';
      chip.setAttribute('aria-pressed', String(on));
      state.cats = on ? state.cats.concat(cat) : state.cats.filter(function (c) { return c !== cat; });
      apply(false);
    });
  });
  resetBtn.addEventListener('click', function () { clearFilters(); input.focus(); });
  $('#empty-reset').addEventListener('click', function () { clearFilters(); input.focus(); });

  /* ---------- Ішкі сілтемелер: жасырын нысанаға өту, жазбаны ашу ---------- */
  function openEntry(id) {
    var el = id && doc.getElementById(id);
    if (!el) return;
    if (el.closest('[hidden]') && el.closest('#shezhire')) clearFilters();
    var det = el.classList.contains('entry') ? $('.entry__more', el) : null;
    if (det) det.open = true;
    return el;
  }
  // Барлық id латынша, сондықтан мекенжайды декодтаудың қажеті жоқ (бұзылған %-код қате тудырмайды)
  doc.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (a) openEntry(a.getAttribute('href').slice(1));
  });
  // «Артқа» батырмасында браузер сүзгі тазаланбай тұрып айналдырады, сондықтан қайта айналдырамыз
  function openFromHash() {
    var el = openEntry(location.hash.slice(1));
    if (el) el.scrollIntoView();
  }
  window.addEventListener('hashchange', openFromHash);
  if (location.hash) openFromHash();

  /* ---------- Белсенді жыл, кезең және бөлім ---------- */
  var yearLinks = {};
  $$('.rn__y a').forEach(function (a) { yearLinks[a.getAttribute('data-year')] = a; });
  var bandLinks = {};
  $$('.rn__band a').forEach(function (a) { bandLinks[a.getAttribute('href').slice(1)] = a; });
  var navLinks = $$('.nav__list a');
  var navTargets = navLinks.map(function (a) { return doc.getElementById(a.getAttribute('href').slice(1)); });
  var curYear = null;
  var curNav = null;
  var spyQueued = false;

  function setCurrent(el, on) { if (el) { if (on) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current'); } }

  var rnWrap = $('.rn-wrap'), chronEl = $('#shezhire'), stopEl = $('#biz-osyndamyz');
  // Айналдыру кезінде алдымен бәрі өлшенеді, содан кейін ғана жазылады: кадр сайын мәжбүрлі қайта есептеу болмайды
  function spy() {
    spyQueued = false;
    var hh = hdr.offsetHeight, line = hh + (rnWrap ? rnWrap.offsetHeight : 0) + 48;
    var vh = window.innerHeight;

    var active = null;
    for (var i = 0; i < years.length; i++) {
      if (years[i].hidden) continue;
      if (years[i].getBoundingClientRect().top <= line) active = years[i]; else break;
    }
    var chron = chronEl.getBoundingClientRect();
    if (chron.bottom < line || chron.top > vh) active = null;
    var plan = measureMap(active, line, vh);
    var sy = window.scrollY, prog = Math.max(0, Math.min(1, sy / Math.max(1, doc.documentElement.scrollHeight - vh)));

    var navActive = null;
    navTargets.forEach(function (sec, i) {
      if (sec && sec.getBoundingClientRect().top <= hh + 96) navActive = navLinks[i];
    });
    if (stopEl.getBoundingClientRect().top <= hh + 96) navActive = null;

    // --- жазу ---
    hdr.classList.toggle('is-stuck', window.scrollY > 4);
    if (active !== curYear) {
      if (curYear) {
        curYear.classList.remove('is-current');
        setCurrent(yearLinks[curYear.getAttribute('data-year')], false);
        setCurrent(bandLinks[curYear.closest('.sheet').id], false);
      }
      if (active) {
        active.classList.add('is-current');
        setCurrent(yearLinks[active.getAttribute('data-year')], true);
        setCurrent(bandLinks[active.closest('.sheet').id], true);
      }
      curYear = active;
    }
    applyMap(plan);
    goUpdate(sy > vh * 0.6, prog);
    if (navActive !== curNav) { setCurrent(curNav, false); setCurrent(navActive, true); curNav = navActive; }
  }
  // Айналдыру көмекшісі: басына оралу (оқу үлесі сақинамен) және шежіреде алдыңғы/келесі жылға өту
  var go = $('#go'), goPrev = $('#go-prev'), goNext = $('#go-next'), goRing = $('#go circle'), goP = -1, goAim = null, goAt = 0;
  function visYears() { return years.filter(function (y) { return !y.hidden; }); }
  function goUpdate(showTop, prog) {
    if (!go) return;
    go.classList.toggle('is-top', showTop);
    go.classList.toggle('is-yr', !!curYear);
    // Сақина тек өз шеңберінде жаңарады: ата-ана элементтегі CSS айнымалысы әр кадрда стильді қайта есептетер еді
    var p = Math.round(prog * 200) / 2;
    if (showTop && p !== goP) { goP = p; goRing.style.strokeDashoffset = 100 - p; }
    if (curYear) {
      var v = visYears(), i = v.indexOf(curYear);
      goPrev.disabled = i <= 0; goNext.disabled = i < 0 || i >= v.length - 1;
    }
  }
  function goStep(dir) {
    var v = visYears(), base = goAim && performance.now() - goAt < 1200 ? goAim : curYear, i = v.indexOf(base);
    var t = v[i + dir];
    if (i < 0 || !t) return;
    goAim = t; goAt = performance.now();
    t.scrollIntoView({ block: 'start' });
  }
  if (go) {
    go.hidden = false;
    goPrev.addEventListener('click', function () { goStep(-1); });
    goNext.addEventListener('click', function () { goStep(1); });
  }
  // Шағын карта: шежіре оқылып жатқанда камера рельефтегі жолмен ағымдағы жылға ұшады
  var mm = $('#minimap'), mmOff = false, mmYear = null, mmH = 0, mmPos = '';
  var heads = $$('.sheet__head');
  if (mm && 'ResizeObserver' in window) new ResizeObserver(function () { mmH = mm.offsetHeight; }).observe(mm);
  function measureMap(active, line, vh) {
    if (!mm || !R || !R.active || !R.follow) return null;
    // Карта үшін оқу сызығы экранның 40%-ында: оқырман қарап отырған жыл
    var read = vh * 0.4;
    if (active) {
      active = null;
      for (var i = 0; i < years.length; i++) {
        if (years[i].hidden) continue;
        if (years[i].getBoundingClientRect().top <= read) active = years[i]; else break;
      }
    }
    var card = active && $('.entry', active);
    if (!card || mmOff) return { off: true };
    var cr = card.getBoundingClientRect(), left = Math.round(cr.left + Math.min(cr.width, 768) + 32);
    var w = Math.min(340, window.innerWidth - left - 24);
    if (w < 220) return { off: true };
    var top = line - 24, r = active.getBoundingClientRect();
    // Кезең тақырыбының мәтіні карта астынан өтіп бара жатса, карта сәл уақытқа жасырылады
    var mb = top + (mmH || w), covers = heads.some(function (h) {
      var hr = h.getBoundingClientRect();
      return hr.bottom > top && hr.top < mb;
    });
    return { left: left, top: top, w: w, covers: covers, active: active,
      f: Math.max(0, Math.min(1, (read - r.top) / Math.max(1, r.height))) };
  }
  function applyMap(p) {
    if (!p) return;
    if (p.off) {
      if (!mm.hidden) { R.follow(null); mm.classList.remove('is-on'); mm.hidden = true; mmYear = null; }
      return;
    }
    var pos = p.left + ',' + p.top + ',' + p.w;
    if (pos !== mmPos) {
      mmPos = pos;
      mm.style.left = p.left + 'px';
      mm.style.top = p.top + 'px';
      mm.style.width = p.w + 'px';
    }
    if (mm.hidden) mm.hidden = false;
    mm.classList.toggle('is-on', !p.covers);
    var y = +p.active.getAttribute('data-year');
    R.follow(Math.min(1, (y - 1991 + p.f) / 35));
    if (y !== mmYear) {
      mmYear = y;
      $('.minimap__yv', mm).textContent = y;
      $('.minimap__yn', mm).textContent = $('.sheet__title', p.active.closest('.sheet')).lastChild.textContent.trim();
    }
  }
  if (mm) $('.minimap__x', mm).addEventListener('click', function () {
    mmOff = true; R.follow(null); mm.classList.remove('is-on'); mm.hidden = true;
  });

  function queueSpy() {
    if (spyQueued) return;
    spyQueued = true;
    requestAnimationFrame(spy);
  }
  window.addEventListener('scroll', queueSpy, { passive: true });
  window.addEventListener('resize', queueSpy);
  queueSpy();

  /* ---------- Мұрағат суреттері ---------- */
  var phs = $$('.ph');
  if (phs.length) {
    if ('IntersectionObserver' in window) {
      var phIo = new IntersectionObserver(function (en) {
        en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); phIo.unobserve(e.target); } });
      }, { rootMargin: '0px 0px -12% 0px' });
      phs.forEach(function (f) { phIo.observe(f); });
    } else phs.forEach(function (f) { f.classList.add('is-in'); });

    // Тереңдік: сурет айналдыру кезінде жақтауының ішінде баяу жылжиды, меңзерге қарай сәл еңкейеді
    var phQueued = false;
    function phParallax() {
      phQueued = false;
      if (reduceMotion.matches) return;
      var vh = window.innerHeight;
      phs.forEach(function (f) {
        var r = f.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        var k = (r.top + r.height / 2 - vh / 2) / vh;
        f.firstElementChild.style.setProperty('--py', (k * -6).toFixed(2) + '%');
      });
    }
    window.addEventListener('scroll', function () { if (!phQueued) { phQueued = true; requestAnimationFrame(phParallax); } }, { passive: true });
    phParallax();
    phs.forEach(function (f) {
      const tools = $('.ph__tools', f);
      if (!tools) return;
      tools.hidden = false;
      const button = $('.ph__open', f);
      const motion = $('.ph__motion', f);
      let x = 0, y = 0, targetX = 0, targetY = 0, frame = 0, last = 0;
      // Measure the untransformed figure so the moving edges never retrigger hover.
      function animate(now) {
        const mix = 1 - Math.exp(-Math.min(64, last ? now - last : 16) / 95);
        last = now;
        x += (targetX - x) * mix;
        y += (targetY - y) * mix;
        const settled = Math.max(Math.abs(x - targetX), Math.abs(y - targetY)) < .001;
        if (settled) { x = targetX; y = targetY; }
        button.style.transform = x || y ? 'rotateX(' + (-y * 8) + 'deg) rotateY(' + (x * 10) + 'deg)' : '';
        button.style.setProperty('--gx', (50 + x * 50) + '%');
        button.style.setProperty('--gy', (50 + y * 50) + '%');
        frame = settled ? 0 : requestAnimationFrame(animate);
        if (settled) last = 0;
      }
      function aim(a, b) {
        targetX = a; targetY = b;
        if (!frame) frame = requestAnimationFrame(animate);
      }
      function center() { aim(0, 0); }
      function enable(active) {
        motion.setAttribute('aria-pressed', String(active));
        if (!active) {
          x = y = 0;
          center();
        }
      }
      enable(!reduceMotion.matches);
      motion.onclick = () => enable(motion.getAttribute('aria-pressed') !== 'true');
      reduceMotion.addEventListener('change', () => enable(!reduceMotion.matches));
      f.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse' || motion.getAttribute('aria-pressed') !== 'true') return;
        const rect = f.getBoundingClientRect();
        const dy = (e.clientY - rect.top) / button.offsetHeight;
        const dx = (e.clientX - rect.left) / rect.width;
        if (dy < 0 || dy > 1 || dx < 0 || dx > 1) return center();
        aim(dx * 2 - 1, dy * 2 - 1);
      });
      f.addEventListener('pointerleave', center);
      f.addEventListener('pointercancel', center);
      window.addEventListener('blur', center);
      window.addEventListener('scroll', () => {
        if (targetX || targetY) center();
      }, { passive: true });

      const cap = $('.ph__cap', f), editor = $('.ph__editor', f);
      const field = $('input[type=text]', editor), file = $('input[type=file]', editor);
      const save = $('.ph__save', f), reset = $('.ph__reset', f), status = $('[role=status]', f);
      const original = $('img', button).getAttribute('src'), alt = $('img', button).alt;
      const label = button.getAttribute('aria-label');
      const key = 'photo-preview:' + original;
      const valid = url => /^(https?:\/\/|data:image\/)/i.test(url);
      let saved = null, revision = 0;
      function refresh() {
        const img = $('img', button);
        if (!img) return;
        const changed = img.getAttribute('src') !== original;
        cap.hidden = changed;
        img.alt = changed ? 'Жергілікті сурет' : alt;
        button.setAttribute('aria-label', changed ? 'Суретті үлкейту' : label);
        reset.hidden = !changed && !saved;
        save.hidden = !changed || img.src === saved || !img.complete || !img.naturalWidth || !valid(img.src);
        status.textContent = !changed ? '' : !img.complete ? 'Жүктелуде…' :
          !img.naturalWidth ? 'Сурет ашылмады. Тікелей сілтемені немесе файлды таңдаңыз.' :
          img.src === saved ? 'Осы браузерде сақталды.' : 'Жергілікті нұсқа';
      }
      // Chrome's Edit as HTML replaces the node. Delegate load/error to its stable parent.
      button.addEventListener('load', refresh, true);
      button.addEventListener('error', refresh, true);
      new MutationObserver(() => { revision++; refresh(); }).observe(button, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['src']
      });
      function preview(url) {
        const id = ++revision;
        const probe = new Image();
        probe.referrerPolicy = 'no-referrer';
        status.textContent = 'Жүктелуде…';
        probe.onload = () => {
          if (id !== revision) return;
          const img = $('img', button);
          img.referrerPolicy = 'no-referrer';
          img.src = url;
          editor.open = false;
        };
        probe.onerror = () => {
          if (id === revision) status.textContent = 'Сурет ашылмады. Суреттің өзіне сілтеме беріңіз немесе файл таңдаңыз.';
        };
        probe.src = url;
      }
      $('form', editor).onsubmit = e => {
        e.preventDefault();
        const url = field.value.trim();
        if (valid(url)) preview(url);
        else { revision++; status.textContent = 'Суреттің тікелей сілтемесін енгізіңіз.'; }
      };
      function readFile(blob) {
        if (!blob) return;
        const id = ++revision;
        const reader = new FileReader();
        reader.onload = () => { if (id === revision) preview(reader.result); };
        reader.onerror = () => { if (id === revision) status.textContent = 'Файл ашылмады.'; };
        reader.readAsDataURL(blob);
      }
      file.onchange = () => { readFile(file.files[0]); file.value = ''; };
      field.onpaste = e => {
        const blob = e.clipboardData.files[0];
        if (blob) { e.preventDefault(); readFile(blob); }
      };
      save.onclick = () => {
        const url = $('img', button).src;
        if (!valid(url)) return;
        try { localStorage.setItem(key, url); }
        catch (err) { status.textContent = 'Сақтау мүмкін болмады. Кішірек файлды таңдаңыз немесе браузер жадын тексеріңіз.'; return; }
        saved = url;
        refresh();
      };
      reset.onclick = () => {
        revision++;
        try { if (saved) localStorage.removeItem(key); }
        catch (err) { status.textContent = 'Сақтау қолжетімсіз.'; return; }
        field.value = '';
        saved = null;
        $('img', button).src = original;
        refresh();
      };
      try { saved = localStorage.getItem(key); } catch (err) { saved = null; }
      if (saved && valid(saved)) $('img', button).src = saved;
      refresh();
    });

    // Толық экран: <dialog> фокусты ұстайды, Esc жабады; суретті басу — жақындату
    var lb = $('#lb'), lbImg = lb && $('img', lb), lbCap = lb && $('.lb__cap', lb), lbStage = lb && $('.lb__stage', lb), opener = null;
    if (lb && lb.showModal) {
      phs.forEach(function (f) {
        f.firstElementChild.addEventListener('click', function () {
          var img = $('img', f);
          if (!img || !img.naturalWidth) return;
          opener = this;
          lbImg.src = img.getAttribute('data-full') || img.currentSrc || img.src;
          lbImg.alt = img.alt;
          lbCap.innerHTML = $('.ph__cap', f).hidden ? '' : $('.ph__cap', f).innerHTML;
          lbStage.classList.remove('is-zoom'); lbImg.style.transform = '';
          lb.showModal();
        });
      });
      lbStage.addEventListener('click', function (e) {
        var z = lbStage.classList.toggle('is-zoom');
        if (z) {
          var r = lbImg.getBoundingClientRect();
          lbImg.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%';
          lbImg.style.transform = 'scale(2.2)';
        } else lbImg.style.transform = '';
      });
      $('.lb__x', lb).addEventListener('click', function () { lb.close(); });
      lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
      lb.addEventListener('close', function () { lbImg.removeAttribute('src'); if (opener) opener.focus(); });
    }
  }
})();
