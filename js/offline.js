(() => {
  'use strict';
  const trigger = document.getElementById('offline');
  const lang = document.documentElement.lang;
  const t = s => s.split('|')[['kk', 'ru', 'en'].indexOf(lang)];
  const names = {
    base: 'Қолданба|Приложение|Application',
    chronicle: 'Шежіре · Қазақша|Хроника · Қазақша|Chronicle · Қазақша',
    ru: 'Русский|Русский|Русский',
    en: 'English|English|English',
    maps: 'Карта және бедер|Карта и рельеф|Map and relief',
    documents: 'Дереккөздер · жергілікті үзінділер|Источники · местные выдержки|Sources · local passages',
    audio: 'Аудиогид · құрылғы дауысы|Аудиогид · голос устройства|Audio guide · device voice',
    museum: 'Музей · AR|Музей · AR|Museum · AR',
  };
  const labels = {
    download: 'Жүктеу|Скачать|Download', resume: 'Жалғастыру|Продолжить|Resume',
    cancel: 'Тоқтату|Отменить|Cancel', remove: 'Жою|Удалить|Remove',
    ready: 'Құрылғыда бар|На устройстве|On device',
    network: 'Желі қажет|Нужна сеть|Network required',
    wait: 'Тексеру…|Проверка…|Checking…',
    denied: 'Сақтау бұғатталған|Хранилище недоступно|Storage unavailable',
    quota: 'Бос орын жеткіліксіз|Мало места|Insufficient space',
    integrity: 'Файл тексерілмеді|Файл не прошёл проверку|File verification failed',
    update: 'Жаңарту дайын. Сабақ соңында жұмысты сақтап, барлық қойындыны жабыңыз.|Обновление готово. После урока сохраните работу и закройте все вкладки сайта.|Update ready. Save your work and close all site tabs after class.',
  };
  const dialog = document.createElement('dialog');
  dialog.id = 'packages';
  dialog.setAttribute('aria-labelledby', 'packages-title');
  dialog.innerHTML = `<form method="dialog"><button autofocus>${t('Жабу|Закрыть|Close')} ×</button></form>
    <h2 id="packages-title">${trigger.textContent}</h2>
    <p>${t('Браузер мәзірінен «Орнату» немесе «Басты экранға қосу» пәрменін таңдаңыз. Орнатусыз да жұмыс істейді.|В меню браузера выберите «Установить» или «На экран Домой». Можно работать без установки.|Choose Install or Add to Home Screen in the browser menu. Installation is optional.')}</p>
    <p id="capacity"></p><p role="status"></p><div></div>
    <button type="button" id="refresh-packages">${t('Жаңартуды тексеру|Проверить обновления|Check for updates')}</button>`;
  document.body.append(dialog);
  const status = dialog.querySelector('[role=status]');
  const list = dialog.querySelector('div');
  const refresh = dialog.querySelector('#refresh-packages');
  const format = bytes => new Intl.NumberFormat(lang, {
    style: 'unit', unit: bytes >= 1e6 ? 'megabyte' : 'kilobyte', maximumFractionDigits: 1,
  }).format(bytes / (bytes >= 1e6 ? 1e6 : 1e3));
  let registration, free, failure;
  async function space() {
    try {
      const {quota, usage} = await navigator.storage.estimate();
      free = Math.max(0, quota - usage);
      dialog.querySelector('#capacity').textContent = t('Бос орын ≈ |Свободно ≈ |Free ≈ ') + format(free);
    } catch { free = undefined; }
  }
  function render({key, bytes, total, busy, required}) {
    const row = list.querySelector('#pack-' + key) || document.createElement('section');
    const title = t(names[key]);
    const ready = bytes === total && !busy;
    const action = (id, label = id) => `<button type="button" data-action="${id}" data-key="${key}"
      aria-label="${t(labels[label])} · ${title}">${t(labels[label])}</button>`;
    const focus = row.contains(document.activeElement) && document.activeElement.dataset.action;
    row.id = 'pack-' + key;
    row.innerHTML = `<h3>${title}</h3><small>${format(bytes)} / ${format(total)} ·
      ${t(busy ? labels.wait : ready ? labels.ready : labels.network)}</small>
      <progress aria-label="${title}" value="${bytes}" max="${total}"></progress>
      ${busy ? action('cancel') : (ready ? '' : action('download', bytes ? 'resume' : 'download')) +
      (bytes && !required ? action('remove') : '')}`;
    if (!row.isConnected) list.append(row);
    if (focus) (row.querySelector('[data-action="'+focus+'"]') || row.querySelector('button') || refresh).focus({preventScroll:true});
  }
  function error(name) {
    if (name === 'AbortError') return;
    status.textContent = t(name === 'QuotaExceededError' ? labels.quota :
      name === 'integrity' ? labels.integrity : name === 'TypeError' ? labels.network : labels.denied);
  }
  function request(action = 'status', key) {
    const worker = registration?.active;
    if (!worker) {
      status.textContent = failure || t(labels.wait);
      return;
    }
    if (registration.waiting) status.textContent = t(labels.update);
    const channel = new MessageChannel();
    channel.port1.onmessage = ({data}) => {
      if (data.progress) return render(data.progress);
      channel.port1.close();
      if (data.error) {
        error(data.error);
        if (action !== 'status') request();
        return;
      }
      data.rows.forEach(render);
      space();
      if (registration.waiting) status.textContent = t(labels.update);
      else if (status.textContent === t(labels.wait)) status.textContent = '';
    };
    worker.postMessage({action, key}, [channel.port2]);
  }
  list.onclick = async e => {
    const {action, key} = e.target.dataset;
    if (!action) return;
    if (action === 'download') {
      await space();
      const bar = document.querySelector('#pack-' + key + ' progress');
      if (free < bar.max - bar.value) return error('QuotaExceededError');
      if (!navigator.onLine) return error('TypeError');
    }
    status.textContent = t(labels.wait);
    request(action, key);
  };
  trigger.hidden = false;
  trigger.onclick = () => {
    dialog.showModal();
    space();
    request();
  };
  refresh.onclick = async () => {
    status.textContent = t(labels.wait);
    try {
      if (registration) await registration.update();
      else await start();
      request();
    } catch (e) { error(e.name); }
  };
  async function start() {
    if (!navigator.serviceWorker || !isSecureContext) {
      failure = t('HTTPS немесе localhost қажет|Нужны HTTPS или localhost|Requires HTTPS or localhost');
      refresh.hidden = true;
      return;
    }
    try { await caches.keys(); }
    catch { failure = t(labels.denied); status.textContent = failure; return; }
    registration = await navigator.serviceWorker.register('./study-worker.js', {updateViaCache: 'none'});
    function watch() {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && registration.active) {
          status.textContent = t('Жаңарту сәтсіз. Алдыңғы нұсқа сақталды.|Обновление не удалось. Сохранена предыдущая версия.|Update failed. The previous version is still available.');
        }
        if (worker.state === 'redundant' && !registration.active) {
          failure = t(free < 1e6 ? labels.quota : labels.network);
          status.textContent = failure;
        }
        if (worker.state === 'installed' && registration.active) status.textContent = t(labels.update);
        if (worker.state === 'activated' && dialog.open) request();
      });
    }
    registration.onupdatefound = watch;
    watch();
    if (dialog.open) request();
  }
  start().catch(e => { error(e.name); failure = status.textContent; });
})();
