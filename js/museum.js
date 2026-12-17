(({
  register,
  root,
  dlg,
  $,
  state,
  save,
  t,
  esc: h,
  button: b,
  options,
  byId,
  eventLink,
  link,
  download,
  html,
  msg,
  addLabel,
}) => {
  const halls = [
    [
      'Мемлекеттілік|Государственность|Statehood',
      'Халық шешімі қалай заңға айналады?|Как решение граждан становится законом?|How do citizens make law?',
    ],
    [
      'Экономика|Экономика|Economy',
      'Ақша айналымы мен өндіріс қалай байланысты?|Как связаны денежное обращение и производство?|How are money and production linked?',
    ],
    [
      'Ғылым және ғарыш|Наука и космос|Science and space',
      'Технология мен қоғамдық шешімді ажыратыңыз.|Различите технологию и общественное решение.|Distinguish technology from public decisions.',
    ],
    [
      'Мәдениет|Культура|Culture',
      'Көшпелі мұра қазіргі мәдениетте қалай көрінеді?|Как кочевое наследие проявляется сегодня?|How does nomadic heritage appear today?',
    ],
    [
      'Қазақстан әлемде|Казахстан в мире|Kazakhstan in the world',
      'Көрме арқылы ел қандай идея ұсынды?|Какую идею представила страна на выставке?|What idea did the country present at the exhibition?',
    ],
  ];
  const items = [
    [
      0,
      'book',
      '1995-08-30',
      'Конституция|Конституция|Constitution',
      'Мұқаба|Обложка|Cover',
      'Беттер|Страницы|Pages',
      'Кітап заң мәтінін бейнелейді. Құжаттан қабылдау тәсілін табыңыз.|Книга обозначает текст закона. Найдите в документе способ принятия.|The book represents the text of law. Find how it was adopted.',
    ],
    [
      0,
      'ballot',
      '2022-06-05',
      'Дауыс жәшігі|Урна|Ballot box',
      'Қабырға|Стенка|Panel',
      'Саңылау|Прорезь|Slot',
      'Жәшік дауысты жинайды. Екі референдумның нысанын салыстырыңыз.|Урна собирает голоса. Сравните предметы двух референдумов.|The box collects votes. Compare the two referendum questions.',
    ],
    [
      1,
      'coin',
      '1993-11-15',
      'Теңге|Тенге|Tenge',
      '₸',
      'Жиек|Гурт|Edge',
      '₸ — қазіргі белгі. Бұл 1993 жылғы нақты тиын емес. Валюта енгізілген күнді табыңыз.|₸ — современный знак. Это не монета выпуска 1993 года. Найдите дату введения валюты.|₸ is a modern symbol. This is not a 1993 issue. Find the date the currency entered circulation.',
    ],
    [
      1,
      'rig',
      '2013-09-11',
      'Қашаған|Кашаган|Kashagan',
      'Тірек|Опора|Support',
      'Палуба|Палуба|Deck',
      'Тіректер палубаны су үстінде ұстайды. Өндірудің басталуы үздіксіз жұмысты дәлелдей ме?|Опоры держат палубу над водой. Доказывает ли начало добычи непрерывность работы?|Supports hold the deck above water. Does first oil prove continuous operation?',
    ],
    [
      2,
      'rocket',
      '2015-09-02',
      'Зымыран|Ракета|Rocket',
      'Үдеткіш|Ускоритель|Booster',
      'Бас бөлік|Обтекатель|Fairing',
      'Үдеткіштер ұшуға көмектеседі. Ұшу туралы жазбадан ғарышкерді атаңыз.|Ускорители помогают взлёту. Назовите космонавта по записи о полёте.|Boosters aid liftoff. Identify the astronaut from the flight record.',
    ],
    [
      2,
      'tower',
      '2024-10-06',
      'Салқындату мұнарасы|Градирня|Cooling tower',
      'Табан|Основание|Base',
      'Ауыз|Устье|Outlet',
      'Мұнара суды салқындатады. Референдум неліктен станцияның іске қосылғанын дәлелдемейді?|Башня охлаждает воду. Почему референдум не доказывает запуск станции?|The tower cools water. Why does a referendum fail to prove plant commissioning?',
    ],
    [
      3,
      'yurt',
      '2024-09-08',
      'Киіз үй|Юрта|Yurt',
      'Есік|Дверь|Door',
      'Шаңырақ|Шанырак|Crown',
      'Шаңырақ уықтарды біріктіреді. Ойындар дәстүрді қалай танытады?|Шанырак соединяет жерди крыши. Как игры знакомят с традициями?|The crown joins the roof poles. How do the games introduce traditions?',
    ],
    [
      4,
      'sphere',
      '2017-06-10',
      'Нұр Әлем|Нур Алем|Nur Alem',
      'Шыны қабық|Стеклянная оболочка|Glass shell',
      'Қаңқа|Каркас|Frame',
      'Қаңқа шарды тірейді. ЭКСПО тақырыбын сәулетпен байланыстырыңыз.|Каркас поддерживает сферу. Свяжите тему ЭКСПО с архитектурой.|A frame supports the sphere. Connect the EXPO theme to its architecture.',
    ],
  ];
  Atlas.items = items;
  let i = 0,
    tour = false;
  function stop() {
    window.speechSynthesis?.cancel();
  }
  function cleanup() {
    stop();
    window.showModel?.(null);
  }
  dlg.addEventListener('close', cleanup);
  new MutationObserver(() => {
    if (!$('.model', root)) cleanup();
  }).observe(root, { childList: true });
  register('museum', (id) => {
    if (id) i = items.findIndex((x) => x[1] === id);
    const exhibition = () => state.museum || [];
    const poster = (name) => 'assets/museum/' + name + '.png';
    const object = (name) => items.find((x) => x[1] === name);
    const description = t(
      'Шартты модель · масштаб белгісіз|Условная модель · масштаб неизвестен|Interpretive model · scale unknown',
    );
    function ar() {
      if (!isSecureContext) return '';
      const a = document.createElement('a');
      if (a.relList.supports?.('ar'))
        return (
          '<a rel="ar" href="assets/museum/yurt.usdz"><img width="90" alt="AR" src="' +
          poster('yurt') +
          '"></a>'
        );
      if (/Android/.test(navigator.userAgent) && location.protocol === 'https:')
        return (
          '<a href="intent://arvr.google.com/scene-viewer/1.0?file=' +
          encodeURIComponent(new URL('assets/museum/yurt.glb', location.href)) +
          '&amp;mode=ar_preferred#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=' +
          encodeURIComponent(location.href) +
          ';end">AR · Scene Viewer</a>'
        );
      return '';
    }
    function show() {
      stop();
      const [hall, name, date, title, p, q, text] = items[i],
        e = byId('e-' + date),
        rows = exhibition(),
        guide = t(title) + '. ' + date + '. ' + t(text);
      const arLink = name === 'yurt' ? ar() : '';
      root.innerHTML =
        '<div class="row">' +
        halls.map(([x], j) => b('hall' + j, x, j === hall ? 'primary' : '')).join(' ') +
        '</div><p>' +
        t(halls[hall][1]) +
        '</p><label>' +
        t('Экспонат|Экспонат|Exhibit') +
        '<select id="object">' +
        options(
          items.map((x, j) => [j, t(x[3])]),
          i,
        ) +
        '</select></label><div class="row gallery">' +
        items
          .map((item, index) =>
            item[0] !== hall
              ? ''
              : '<button type="button" data-do="viewObject' +
                index +
                '" aria-current="' +
                (index === i) +
                '"><img width="92" height="64" src="' +
                poster(item[1]) +
                '" alt="">' +
                t(item[3]) +
                '</button>',
          )
          .join('') +
        '</div><div class="pair"><div><figure class="m3d model" data-model="' +
        name +
        '"><div class="m3d__stage" tabindex="0" aria-label="' +
        t(title) +
        ' ← ↑ → ↓"><img class="m3d__poster" alt="' +
        t(title) +
        '" src="' +
        poster(name) +
        '"></div></figure><div class="row" id="camera">' +
        b('turn', '↻ 45°') +
        b('in', '＋') +
        b('out', '−') +
        b('reset', 'Шолу|Обзор|Overview') +
        b('front', p) +
        b('back', q) +
        '</div><small>' +
        description +
        '</small></div><div><h3>' +
        t(title) +
        '</h3><p>' +
        guide +
        '</p><p>' +
        eventLink(e) +
        ' · ' +
        link(e.url) +
        '</p><div class="row">' +
        (window.speechSynthesis ? b('listen', '▶ Аудио|▶ Аудио|▶ Audio') + b('stop', '■') : '') +
        b('add', addLabel) +
        b(
          'include',
          rows.some((r) => r.id === name)
            ? '− ' + t('Көрме|Выставка|Exhibition')
            : '+ ' + t('Көрме|Выставка|Exhibition'),
        ) +
        '</div>' +
        b(
          'tour',
          tour
            ? i === items.length - 1
              ? 'Аяқтау|Завершить|Finish'
              : 'Келесі →|Далее →|Next →'
            : 'Экскурсия|Экскурсия|Tour',
        ) +
        ' ' +
        (tour ? i + 1 + ' / ' + items.length : '') +
        (name === 'yurt'
          ? '<p>' +
            (arLink
              ? arLink +
                ' ' +
                t(
                  'Бетті таңдап, екі саусақпен бұрып, үлкейтіңіз. Қайта қою үшін жабыңыз да қайта ашыңыз.|Выберите поверхность, поворачивайте и масштабируйте двумя пальцами. Для повторной установки закройте и откройте снова.|Select a surface, rotate and pinch to scale. Close and reopen to place again.',
                )
              : 'AR · ' + t('Қолжетімсіз|Недоступно|Unavailable')) +
            '</p>'
          : '') +
        '</div></div><h3>' +
        t('Менің көрмем|Моя выставка|My exhibition') +
        '</h3>' +
        rows
          .map(
            (r, j) =>
              '<article>' +
              b('view' + j, object(r.id)[3]) +
              ' ' +
              (j ? b('up' + j, '↑') : '') +
              (j < rows.length - 1 ? b('down' + j, '↓') : '') +
              ' ' +
              b('remove' + j, '×') +
              '<label>' +
              t('Жазу|Подпись|Caption') +
              '<textarea data-index="' +
              j +
              '">' +
              h(r.caption) +
              '</textarea></label></article>',
          )
          .join('') +
        (rows.length
          ? b('catalog', 'Каталог HTML|Каталог HTML|Catalogue HTML')
          : t('Экспонатты таңдаңыз.|Добавьте экспонат.|Add an exhibit.'));
      const figure = $('.model', root);
      async function snapshot() {
        const live = window.showModel?.(figure);
        if (live) return live.toDataURL();
        const img = $('img', figure);
        try {
          await img.decode();
        } catch {
          return '';
        }
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL();
      }
      const canvas = window.showModel?.(figure, 'reset');
      if (!canvas) $('#camera').replaceChildren(document.createTextNode(t('Сурет|Постер|Poster')));
      root.onchange = (ev) => {
        if (ev.target.id === 'object') {
          i = +ev.target.value;
          show();
          $('#object').focus();
        }
      };
      root.oninput = (ev) => {
        const j = ev.target.dataset.index;
        if (j != null) {
          rows[j].caption = ev.target.value;
          save('museum', rows);
        }
      };
      root.onclick = async (ev) => {
        const k = ev.target.closest('button')?.dataset.do;
        if (!k) return;
        const j = +k.match(/\d+$/)?.[0];
        if (ev.target.closest('#camera')) {
          window.showModel(figure, k);
          return;
        }
        if (k === 'listen') {
          stop();
          const utter = new SpeechSynthesisUtterance(guide);
          utter.lang = { kk: 'kk-KZ', ru: 'ru-RU', en: 'en-US' }[Atlas.lang];
          utter.onerror = () => msg('Мәтінді оқыңыз|Озвучка недоступна, см. текст|Read the transcript');
          speechSynthesis.speak(utter);
          return;
        }
        if (k === 'stop') return stop();
        if (k === 'add') {
          const image = await snapshot();
          if (!figure.isConnected) return;
          return Atlas.add({
            id: name,
            kind: 'model',
            title: t(title) + ' · ' + description,
            url: e.url,
            image,
          });
        }
        if (k === 'catalog')
          return download(
            'museum.html',
            html(
              '<h2>' +
                t('Көрме|Выставка|Exhibition') +
                '</h2>' +
                rows
                  .map((r) => {
                    const x = object(r.id),
                      evt = byId('e-' + x[2]);
                    return (
                      '<article><h3>' +
                      t(x[3]) +
                      '</h3>' +
                      (r.image ? '<img width="300" src="' + r.image + '" alt="' + t(x[3]) + '">' : '') +
                      '<small>' +
                      description +
                      '</small><p class="prose">' +
                      h(r.caption) +
                      '</p>' +
                      link(evt.url, evt.title) +
                      '</article>'
                    );
                  })
                  .join(''),
            ),
            'text/html',
          );
        if (k === 'tour') {
          if (!tour) {
            tour = true;
            i = 0;
          } else if (i === items.length - 1) tour = false;
          else i++;
        } else if (k.startsWith('hall')) i = items.findIndex((x) => x[0] === j);
        else if (k.startsWith('viewObject')) i = j;
        else if (k.startsWith('view')) i = items.indexOf(object(rows[j].id));
        else {
          if (k === 'include') {
            const index = rows.findIndex((r) => r.id === name);
            if (index >= 0) rows.splice(index, 1);
            else {
              const image = await snapshot();
              if (!figure.isConnected) return;
              rows.push({ id: name, caption: '', image });
            }
          } else if (k.startsWith('remove')) rows.splice(j, 1);
          else rows.splice(j + (k.startsWith('up') ? -1 : 1), 0, rows.splice(j, 1)[0]);
          save('museum', rows);
        }
        show();
      };
    }
    show();
  });
  document.querySelectorAll('.entry .m3d').forEach((f) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'atlas-open';
    btn.textContent = 'Музейде ашу';
    btn.onclick = () => Atlas.open('museum', f.dataset.model);
    f.after(btn);
  });
})(Atlas);
