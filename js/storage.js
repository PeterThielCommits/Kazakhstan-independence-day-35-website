/* Бір құрылғыдағы жауаптар. Транзакция аяқталған соң ғана сақталғанын хабарлаймыз. */
(function () {
  'use strict';
  var t = window.readerText;
  var state = document.getElementById('save-state');
  var backup = document.getElementById('backup');
  var restore = document.getElementById('restore');
  var questions = Array.from(document.querySelectorAll('#quiz .q'));
  var temporary = new Map();
  var unavailable = t('Тұрақты сақтау қолжетімсіз. Жауаптарды бет жабылғанша JSON ретінде сақтаңыз.|Хранилище недоступно. Сохраните JSON до закрытия страницы.|Storage unavailable. Save JSON before closing.');

  function open() {
    return new Promise(function (resolve, reject) {
      var request = indexedDB.open('shezhire', 2);
      var blocked = false;
      request.onblocked = function () { blocked = true; reject(new Error('blocked')); };
      request.onerror = function () { reject(request.error); };
      request.onupgradeneeded = function (event) {
        var db = request.result;
        if (event.oldVersion < 1) db.createObjectStore('attempts', { keyPath: 'id' });
        if (event.oldVersion < 2) {
          var store = request.transaction.objectStore('attempts');
          store.createIndex('profileTime', ['profile', 'time']);
          var rows = store.openCursor();
          rows.onsuccess = function () {
            var cursor = rows.result;
            if (!cursor) return;
            var row = cursor.value;
            if (!row.profile) {
              row.profile = 'local';
              cursor.update(row);
            }
            cursor.continue();
          };
        }
      };
      request.onsuccess = function () {
        var db = request.result;
        db.onversionchange = function () { db.close(); };
        if (blocked) db.close();
        else resolve(db);
      };
    });
  }

  var ready = open().catch(function () { state.textContent = unavailable; return null; });

  function transact(db, mode, start) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('attempts', mode);
      tx.onabort = function () { reject(tx.error); };
      var request = start(tx.objectStore('attempts'));
      tx.oncomplete = function () { resolve(request && request.result); };
    });
  }

  async function save(rows) {
    var db = await ready;
    if (db) {
      try {
        await transact(db, 'readwrite', function (store) {
          rows.forEach(function (row) {
            var check = store.getKey(row.id);
            check.onsuccess = function () {
              if (check.result === undefined) store.add(row);
            };
          });
        });
        state.textContent = t('Жауаптар осы браузерде сақталды.|Ответы сохранены в браузере.|Answers saved in this browser.');
        return;
      } catch (error) { /* Квота таусылса, көшірмені жүктеуге болады. */ }
    }
    rows.forEach(function (row) { if (!temporary.has(row.id)) temporary.set(row.id, row); });
    state.textContent = unavailable;
  }

  function valid(row) {
    if (!row || typeof row.id !== 'string' || !/^[\w-]{1,80}$/.test(row.id) ||
        row.profile !== 'local' || row.hints !== 0 || row.next !== null ||
        typeof row.time !== 'string' || !Number.isFinite(Date.parse(row.time)) ||
        new Date(row.time).toISOString() !== row.time || Object.keys(row).length !== 9) return false;
    var q = questions.find(function (item) { return item.dataset.id === row.question; });
    if (!q || row.version !== Number(q.dataset.version)) return false;
    var option = Array.from(q.querySelectorAll('input')).find(function (el) { return el.dataset.choice === row.choice; });
    return option && row.result === (option.value === q.dataset.answer);
  }

  window.recordAnswer = function (q, input, result) {
    var id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    return save([{ id: id, profile: 'local', question: q.dataset.id, version: Number(q.dataset.version),
      time: new Date().toISOString(), choice: input.dataset.choice, result: result, hints: 0, next: null }]);
  };

  backup.hidden = false;
  restore.parentElement.hidden = false;
  backup.addEventListener('click', async function () {
    var db = await ready;
    var rows = new Map(temporary);
    try {
      if (db) {
        var saved = await transact(db, 'readonly', function (store) { return store.getAll(); });
        saved.forEach(function (row) { if (row.profile === 'local') rows.set(row.id, row); });
      }
    } catch (error) {
      state.textContent = t('Сақталған жауаптар оқылмады. Бетті қайта ашыңыз.|Ответы недоступны. Откройте страницу снова.|Unable to read answers. Reopen the page.');
      return;
    }
    var data = JSON.stringify({ version: 1, attempts: Array.from(rows.values()) });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    link.download = 'shezhire.json';
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
  });

  restore.addEventListener('change', async function () {
    var file = restore.files[0];
    if (!file) return;
    restore.value = '';
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('size');
      var data = JSON.parse(await file.text());
      if (data.version !== 1 || !Array.isArray(data.attempts) || !data.attempts.every(valid)) throw new Error('format');
      await save(data.attempts);
    } catch (error) {
      state.textContent = t('Файл жарамсыз. Осы нұсқаның 5 МБ дейінгі JSON көшірмесін таңдаңыз.|Нужен JSON этой версии до 5 МБ.|Choose a JSON backup of this version up to 5 MB.');
    }
  });
})();
