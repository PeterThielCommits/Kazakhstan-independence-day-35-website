(({
  register,
  root,
  $,
  state,
  save,
  t,
  esc: h,
  button: b,
  events,
  eventLink,
  link,
  html,
  download,
  print,
  msg,
}) => {
  let temp = [],
    permanent = false,
    preview = false,
    busy = false,
    draft = {};
  const age = (year, birth) =>
    birth && year >= birth
      ? t(
          'Осы жылы ' +
            (year - birth) +
            ' жасқа толды|В этом году исполнилось ' +
            (year - birth) +
            ' лет|Turned ' +
            (year - birth) +
            ' this year',
        )
      : '';
  Atlas.age = age;
  async function photo(file) {
    if (!file?.size) return '';
    if (file.size > 15000000 || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error();
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const c = document.createElement('canvas'),
      k = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    c.width = Math.max(1, bitmap.width * k);
    c.height = Math.max(1, bitmap.height * k);
    const g = c.getContext('2d');
    g.fillStyle = 'white';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    bitmap.close();
    return c.toDataURL('image/jpeg', 0.84);
  }
  register('family', () => {
    const family = t('Отбасы|Семья|Family'),
      country = t('Қазақстан|Казахстан|Kazakhstan'),
      title = t(
        'Менің отбасым — Қазақстан тарихында|Моя семья в истории Казахстана|My family in Kazakhstan’s history',
      );
    const countryEvents = events.filter((e) => e.year < 2026 && !e.url.includes('wikipedia.org'));
    const list = () => (permanent ? state.family || [] : temp);
    function update(rows) {
      if (permanent) save('family', rows);
      else temp = rows;
      show();
    }
    function pages(book) {
      const rows = list(),
        years = [...new Set([...countryEvents.map((e) => e.year), ...rows.map((r) => r.year)])].sort(
          (a, b) => a - b,
        );
      return years
        .map((year) => {
          const entries = rows.filter((r) => year === r.year && (!book || r.include));
          if (book && !entries.length) return '';
          const history = countryEvents.filter((e) => e.year === year);
          return (
            '<article><h3>' +
            year +
            '</h3><div class="pair"><div><strong>' +
            country +
            '</strong>' +
            history
              .map(
                (e) =>
                  '<p>' + (book ? h(e.date + ' · ' + e.title) : eventLink(e)) + ' · ' + link(e.url) + '</p>',
              )
              .join('') +
            (!history.length
              ? '<p>' +
                t(
                  'Жинақ: 1991–2026. Таңдауда жазба жоқ.|Коллекция 1991–2026. Нет записи в подборке.|Collection 1991–2026. No entry in selection.',
                ) +
                '</p>'
              : '') +
            '</div><div><strong>' +
            family +
            '</strong>' +
            entries
              .map(
                (r) =>
                  '<section><p>' +
                  h(r.name) +
                  ' · ' +
                  h(r.date || year) +
                  ' · ' +
                  age(year, r.birth) +
                  '</p>' +
                  (r.witness
                    ? '<small>' + t('Жеке куәлік|Личное свидетельство|Personal testimony') + '</small>'
                    : '') +
                  '<p class="prose">' +
                  h(r.note) +
                  '</p>' +
                  (r.image
                    ? '<img class="photo" alt="' + h(r.name || family) + '" src="' + r.image + '">'
                    : '') +
                  (!book
                    ? '<label><input type="checkbox" data-row="' +
                      rows.indexOf(r) +
                      '" ' +
                      (r.include ? 'checked' : '') +
                      '> ' +
                      t('Кітапқа|В книгу|Include') +
                      '</label>' +
                      b('remove' + rows.indexOf(r), 'Өшіру|Удалить|Delete')
                    : '') +
                  '</section>',
              )
              .join('') +
            '</div></div></article>'
          );
        })
        .join('');
    }
    const book = () =>
      '<section class="cover"><h2>' +
      title +
      '</h2><p>' +
      [
        ...new Set(
          list()
            .filter((x) => x.include)
            .map((x) => x.year),
        ),
      ]
        .sort()
        .join(' · ') +
      '</p></section>' +
      pages(true);
    function show() {
      if (preview) {
        root.innerHTML =
          '<div class="row">' +
          b('back', '← ' + family) +
          b('html', 'HTML') +
          b('print', 'PDF / ' + t('Басу|Печать|Print')) +
          '</div>' +
          book();
        return;
      }
      const input = (k, label, type = 'text', attr = '') =>
        '<label>' +
        t(label) +
        '<input name="' +
        k +
        '" type="' +
        type +
        '" ' +
        attr +
        ' value="' +
        h(draft[k] || '') +
        '"></label>';
      root.innerHTML =
        '<h3>' +
        title +
        '</h3><p>' +
        t(
          'Ортақ құрылғыда уақытша режимді таңдаңыз. Дерек тек осы бет жабылғанша сақталады.|На общем устройстве выберите временный режим. Данные исчезнут при закрытии страницы.|On a shared device use temporary mode. Data clears when this page closes.',
        ) +
        '</p>' +
        b(
          'mode',
          permanent ? '✓ Осы құрылғыда|✓ На устройстве|✓ On device' : '✓ Уақытша|✓ Временно|✓ Temporary',
        ) +
        ' ⇄ ' +
        t(permanent ? 'Уақытша|Временно|Temporary' : 'Осы құрылғыда|На устройстве|On device') +
        '<form autocomplete="off"><div class="pair">' +
        input('name', 'Рөл не бүркеншік ат|Роль или псевдоним|Role or alias') +
        input(
          'birth',
          'Туған жылы|Год рождения|Birth year',
          'number',
          'min="1" max="' + new Date().getFullYear() + '"',
        ) +
        input('year', 'Жыл|Год|Year', 'number', 'min="1" max="9999"') +
        input('date', 'Немесе нақты күн|Или точная дата|Or full date', 'date', 'max="9999-12-31"') +
        '</div><p>' +
        t(
          'Күнделікті өміріңізде не өзгерді? Оқиға туралы қалай білдіңіз?|Что изменилось в вашей повседневной жизни? Как вы узнали об этом событии?|What changed in daily life? How did you learn about this event?',
        ) +
        '</p><label>' +
        t('Естелік|Воспоминание|Memory') +
        '<textarea name="note">' +
        h(draft.note) +
        '</textarea></label><label><input type="checkbox" name="witness" ' +
        (draft.witness ? 'checked' : '') +
        '>' +
        t('Жеке куәлік|Личное свидетельство|Personal testimony') +
        '</label><label>' +
        t('Фото|Фото|Photo') +
        ' ≤ 15 MB<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label><button class="primary" ' +
        (busy ? 'disabled' : '') +
        '>' +
        t('Қосу|Добавить|Add') +
        '</button></form><div class="row">' +
        (list().some((x) => x.include) ? b('preview', 'Кітапты қарау|Просмотр книги|Preview book') : '') +
        b('clear', 'Барлығын өшіру|Удалить все данные семьи|Delete all family data') +
        '</div>' +
        pages(false);
    }
    if (!permanent && !draft.birth && /^\d{4}$/.test($('#yy-in').value)) draft.birth = $('#yy-in').value;
    root.oninput = (e) => {
      const f = e.target;
      if (f.name && f.type !== 'file') draft[f.name] = f.type === 'checkbox' ? f.checked : f.value;
    };
    root.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const r = { ...draft, include: true },
        y = +r.date?.slice(0, 4) || +r.year || +r.birth;
      if (!y || (r.date && r.year && +r.year !== y))
        return msg(
          'Жылды не күнді тексеріңіз|Укажите год или дату без противоречия|Choose a year or matching date',
        );
      const form = e.target;
      busy = true;
      $('button', form).disabled = true;
      try {
        r.year = y;
        r.image = await photo(form.elements.photo.files[0]);
        if (!form.isConnected) return;
        draft = { birth: r.birth, name: r.name };
        busy = false;
        update([...list(), r]);
        msg('Қосылды|Добавлено|Added');
      } catch {
        msg('Фото оқылмады|Не удалось прочесть фото|Cannot process photo');
      } finally {
        busy = false;
        $('button', form).disabled = false;
      }
    };
    root.onchange = (e) => {
      const i = e.target.dataset.row;
      if (i != null) {
        const rows = list();
        rows[i].include = e.target.checked;
        update(rows);
      }
    };
    root.onclick = (e) => {
      const k = e.target.dataset.do;
      if (!k || busy) return;
      if (k === 'mode') {
        permanent = !permanent;
        draft = {};
        show();
      }
      if (k === 'preview' || k === 'back') {
        preview = k === 'preview';
        show();
      }
      if (k === 'print') print(book());
      if (k === 'html') download('family.html', html(book()), 'text/html');
      if (k.startsWith('remove')) update(list().filter((_, j) => j !== +k.slice(6)));
      if (
        k === 'clear' &&
        confirm(
          t(
            'Барлық естеліктерді өшіру керек пе?|Удалить все семейные записи и фото?|Delete all family memories and photos?',
          ),
        )
      ) {
        temp = [];
        draft = {};
        $('#yy-in').value = '';
        $('#yy-out').replaceChildren();
        save('family', null);
        show();
      }
    };
    show();
  });
})(Atlas);
