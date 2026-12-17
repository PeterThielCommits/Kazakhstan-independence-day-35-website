const Atlas = (() => {
  const $ = (q, el = document) => el.querySelector(q);
  const titles = JSON.parse($('#titles').textContent);
  const events = [...document.querySelectorAll('article.entry')].map((el) => ({
    id: el.id,
    date: el.id.slice(2),
    year: +el.id.slice(2, 6),
    get title() { return titles[el.id][lang]; },
    url: $('.entry__src a', el)?.href || '',
    el,
  }));
  const byId = (id) => events.find((e) => e.id === id);
  const names = {
    detective: 'Тарих детективі|Детектив|Detective',
    museum: 'Музей|Музей|Museum',
    family: 'Отбасым|Семья|Family',
    statistics: 'Статистика|Статистика|Statistics',
    research: 'Жас зерттеуші|Исследование|Research',
    lesson: 'Сабақ құру|Создать урок|Build lesson',
    assistant: 'Дереккөздер бойынша көмекші|Помощник по документам|Source assistant',
  };
  const languages = ['kk', 'ru', 'en'];
  const revisions = {};
  let lang = languages.find(code => code === new URLSearchParams(location.search).get('study-lang')) || 'kk',
    page = '',
    renderers = {},
    state = {},
    db,
    loading,
    seq = 0;
  const t = (s) => String(s).split('|')[languages.indexOf(lang)] ?? String(s).split('|')[0];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const dlg = document.createElement('dialog');
  dlg.className = 'atlas';
  dlg.setAttribute('aria-labelledby', 'atlas-title');
  dlg.innerHTML =
    '<header></header><nav></nav><main><h2 id="atlas-title" tabindex="-1"></h2><div id="work"></div><p role="status"></p></main>';
  document.body.append(dlg);
  const root = $('#work'),
    msg = (s) => ($('[role=status]', dlg).textContent = t(s));
  const button = (id, label, cls = '') => {
    const accessible = {
      in: 'Үлкейту|Приблизить|Zoom in',
      out: 'Кішірейту|Отдалить|Zoom out',
      stop: 'Тоқтату|Остановить|Stop',
      turn: 'Бұру|Повернуть|Rotate',
      swap: 'Жылдарды ауыстыру|Поменять годы|Swap years',
      up: 'Жоғары|Выше|Up',
      down: 'Төмен|Ниже|Down',
      remove: 'Өшіру|Удалить|Remove',
    };
    const aria = accessible[id.replace(/\d+$/, '')];
    return (
      '<button type="button" class="' +
      cls +
      '" data-do="' +
      esc(id) +
      '"' +
      (aria ? ' aria-label="' + t(aria) + '"' : '') +
      '>' +
      esc(t(label)) +
      '</button>'
    );
  };
  const options = (items, current) =>
    items
      .map(
        ([k, label]) =>
          '<option value="' + esc(k) + '" ' + (k == current ? 'selected' : '') + '>' + esc(label) + '</option>',
      )
      .join('');
  const link = (url, label) =>
    /^https:\/\//.test(url)
      ? '<a rel="noreferrer" target="_blank" href="' +
        esc(url) +
        '">' +
        esc(label || new URL(url).hostname) +
        '</a>'
      : '⚠';
  const eventLink = (e) => '<a href="' + (lang === 'kk' ? '' : lang+'.html') + '#' + e.id + '">' + e.date + ' · ' + esc(e.title) + '</a>';
  const addLabel = 'Зерттеуге|В исследование|Add to research';
  const download = (name, data, type = 'application/json') => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  function html(body, title = t(names[page]), language = lang) {
    return (
      '<!doctype html><html lang="' +
      language +
      '"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' +
      esc(title) +
      '</title><style>' +
      [...document.styleSheets]
        .filter((x) => x.href?.endsWith('atlas.css'))
        .flatMap((x) => [...x.cssRules].map((y) => y.cssText))
        .join('\n') +
      '</style><body class="atlas" style="max-width:190mm;margin:auto">' +
      body +
      '</body></html>'
    );
  }
  function print(body, title, language) {
    const f = document.createElement('iframe');
    f.style = 'position:fixed;width:1px;height:1px;bottom:0;border:0';
    f.onload = () => {
      f.contentWindow.onafterprint = () => setTimeout(() => f.remove(), 200);
      f.contentWindow.print();
    };
    f.srcdoc = html(body, title, language);
    document.body.append(f);
  }
  const failure = 'Сақталмады. Жадты тексеріңіз.|Не сохранено. Проверьте хранилище.|Not saved. Check storage.';
  function init() {
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const req = indexedDB.open('shezhire-atlas', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('work');
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject();
      req.onsuccess = () => {
        db = req.result;
        db.onversionchange = () => db.close();
        const store = db.transaction('work').objectStore('work');
        for (const key of ['research', 'family', 'museum', 'knowledge', 'lesson', 'planner', 'independent']) {
          const r = store.get(key);
          r.onsuccess = () => (state[key] = r.result);
          const revision = store.get(key + ':rev');
          revision.onsuccess = () => (revisions[key] = revision.result || 0);
        }
        store.transaction.oncomplete = resolve;
        store.transaction.onabort = reject;
      };
    }).catch(() => {
      loading = null;
      msg(failure);
    });
    return loading;
  }
  let pending = 0,
    failed = new Set();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('atlas') : null;
  const conflict =
    'Басқа қойындыда өзгерді. Көшірмені экспорттап, бетті жаңартыңыз.|Изменено в другой вкладке. Экспортируйте копию и обновите страницу.|Changed in another tab. Export a copy and reload.';
  const stale = new Set();
  if (channel)
    channel.onmessage = (e) => {
      if (e.data === 'family') {
        state.family = undefined;
        if (page === 'family' && dlg.open) dlg.close();
      }
      stale.add(e.data);
      msg(conflict);
    };
  function save(key, value) {
    state[key] = value;
    if (stale.has(key) && value != null) {
      failed.add(key);
      msg(conflict);
      return;
    }
    if (value == null) stale.delete(key);
    try {
      const tr = db.transaction('work', 'readwrite'),
        store = tr.objectStore('work');
      // Compare and update within a single transaction across tabs.
      const snapshot = structuredClone(value),
        version = key + ':rev',
        read = store.get(version);
      let next;
      read.onsuccess = () => {
        const actual = read.result || 0;
        if (snapshot != null && actual !== (revisions[key] || 0)) {
          stale.add(key);
          tr.abort();
          return;
        }
        if (snapshot == null) store.delete(key);
        else store.put(snapshot, key);
        next = actual + 1;
        store.put(next, version);
      };
      pending++;
      tr.oncomplete = () => {
        revisions[key] = next;
        pending--;
        failed.delete(key);
        channel?.postMessage(key);
      };
      tr.onabort = () => {
        pending--;
        failed.add(key);
        msg(stale.has(key) ? conflict : failure);
      };
    } catch {
      failed.add(key);
      msg(failure);
    }
  }
  window.addEventListener('beforeunload', (e) => {
    if (pending || failed.size) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  function chrome() {
    dlg.lang = lang;
    $('header', dlg).innerHTML =
      '<select style="width:auto" aria-label="Тіл / Язык / Language">' +
      options(
        [
          ['kk', 'Қазақша'],
          ['ru', 'Русский'],
          ['en', 'English'],
        ],
        lang,
      ) +
      '</select>' +
      button('close', 'Жабу ×|Закрыть ×|Close ×');
    $('nav', dlg).innerHTML = Object.keys(names)
      .map((k) => button(k, names[k]))
      .join('');
    $('[data-do="' + page + '"]', dlg).setAttribute('aria-current', 'true');
    $('#atlas-title').textContent = t(names[page]);
  }
  async function open(key, arg) {
    const ticket = ++seq;
    if (!dlg.open) dlg.showModal();
    page = key;
    chrome();
    root.textContent = t('Жүктелуде…|Загрузка…|Loading…');
    msg('');
    await init();
    if (seq !== ticket || !dlg.open) return;
    root.onclick = root.oninput = root.onchange = root.onsubmit = null;
    if (!db || failed.size) msg(failure);
    else if (stale.has(key)) msg(conflict);
    else if (!navigator.onLine)
      msg(
        'Желі жоқ. Сыртқы сілтемелер қолжетімсіз.|Нет сети. Внешние ссылки недоступны.|Offline. External links unavailable.',
      );
    if (renderers[key]) renderers[key](arg);
    else root.textContent = t('Пакетті жүктеп, бетті қайта ашыңыз.|Скачайте пакет и перезагрузите страницу.|Download the package and reload the page.');
    dlg.scrollTop = 0;
    $('#atlas-title').focus({ preventScroll: true });
  }
  dlg.addEventListener('click', (e) => {
    const k = e.target.closest('button')?.dataset.do;
    if (e.target.closest('a[href^="#"]') || k === 'close') dlg.close();
    if (Object.hasOwn(names, k) && !root.contains(e.target)) open(k);
  });
  dlg.addEventListener('close', () => {
    if (dlg.open) return;
    seq++;
    root.onclick = root.oninput = root.onchange = root.onsubmit = null;
    root.replaceChildren();
    window.speechSynthesis?.cancel();
  });
  $('header', dlg).onchange = (e) => {
    window.audioGuide?.stop();
    lang = e.target.value;
    open(page);
  };
  function launch(parent, key, label, arg) {
    const b = document.createElement('button');
    b.className = 'atlas-open';
    b.type = 'button';
    b.textContent = label;
    b.onclick = async () => {
      if (key === 'add') {
        await init();
        api.add(arg);
      } else open(key);
    };
    parent.append(b);
    return b;
  }
  document.querySelectorAll('[data-tool]').forEach((b) => (b.onclick = () => open(b.dataset.tool)));
  launch($('#yy-t').parentNode, 'family', 'Отбасылық кітап');
  launch($('#cmp-t').parentNode, 'statistics', 'Қазақстан: кеше және бүгін');
  launch($('#quiz-t').parentNode, 'detective', 'Тарих детективі');
  for (const e of events)
    launch($('.entry__body', e.el), 'add', 'Зерттеуге', {
      kind: 'event',
      id: e.id,
      title: e.date + ' · ' + e.title,
      url: e.url,
    });
  const api = {
    $,
    root,
    dlg,
    state,
    save,
    t,
    esc,
    button,
    options,
    link,
    eventLink,
    events,
    byId,
    open,
    download,
    print,
    html,
    msg,
    addLabel,
    chooseLanguage(code) { if (languages.includes(code)) { lang = code; chrome(); } },
    get lang() {
      return lang;
    },
    register: (k, r) => (renderers[k] = r),
  };
  return api;
})();

(({ events, $, options, byId }) => {
  const controls = document.createElement('div');
  controls.className = 'atlas';
  controls.innerHTML =
    '<label>Уақыт рельефі<select id="relief-event">' +
    options([['', 'Жалпы көрініс'], ...events.map((e) => [e.id, e.date + ' · ' + e.title])], '') +
    '</select></label><div class="row"><a hidden id="jump">Шежіреге өту →</a><label><input type="checkbox" id="eco"> Үнемді режим</label></div>';
  $('.hero__fig').append(controls);
  const marker = document.createElement('a');
  marker.className = 'selection';
  marker.hidden = true;
  $('.view').append(marker);
  const select = $('#relief-event'),
    jump = $('#jump');
  function sync(id) {
    const e = byId(id);
    select.value = e?.id || '';
    jump.hidden = !e;
    marker.hidden = !e;
    if (e) {
      marker.textContent = e.date + ' · ' + e.title;
      marker.href = jump.href = '#' + id;
    }
    window.Relief3D?.select?.(e?.year);
  }
  select.onchange = () => {
    history.pushState(null, '', select.value ? '#' + select.value : location.pathname + location.search);
    sync(select.value);
  };
  jump.onclick = marker.onclick = () => {
    if (location.hash === '#' + select.value) window.dispatchEvent(new Event('hashchange'));
  };
  window.addEventListener('hashchange', () => sync(location.hash.slice(1)));
  if (location.hash) sync(location.hash.slice(1));
  $('#eco').onchange = (e) => {
    document.body.classList.toggle('eco', e.target.checked);
    window.Relief3D?.economy?.(e.target.checked);
  };
})(Atlas);
