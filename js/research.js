(({
  register,
  root,
  $,
  t,
  esc: h,
  button: b,
  options,
  link,
  events,
  byId,
  state,
  save,
  open,
  print,
  html,
  download,
  msg,
  docs,
  addLabel,
}) => {
  const types = {
    question: 'Сұрақ|Вопрос|Question',
    hypothesis: 'Болжам|Гипотеза|Hypothesis',
    event: 'Оқиға|Событие|Event',
    source: 'Құжатты талдау|Анализ документа|Document analysis',
    quote: 'Дәйексөз|Цитата|Quotation',
    summary: 'Мазмұндау|Пересказ|Paraphrase',
    testimony: 'Куәлік|Свидетельство|Testimony',
    chart: 'График|График|Chart',
    model: 'Экспонат|Экспонат|Exhibit',
    graph: 'Байланыстар|Связи|Relationships',
    map: 'Карта|Карта|Map',
    comparison: 'Салыстыру|Сравнение|Comparison',
    argument: 'Дәлел|Аргумент|Argument',
    limits: 'Шектеулер|Ограничения|Limitations',
    conclusion: 'Менің қорытындым|Мой вывод|My conclusion',
  };
  const title = 'Зерттеу атауы|Название исследования|Research title';
  const international =
    'Халықаралық ұйымдардағы Қазақстанның рөлі қалай өзгерді?|Как менялась роль Казахстана в международных организациях?|How did Kazakhstan’s role in international organizations change?';
  const capital =
    'Астана мәртебесі мен атауы қалай өзгерді?|Как менялись статус и название столицы?|How did the capital’s status and name change?';
  const uid = () => crypto.getRandomValues(new Uint32Array(3)).join('-');
  const make = (data) => ({
    id: uid(),
    version: '1',
    access: new Date().toISOString().slice(0, 10),
    title: '',
    url: '',
    note: '',
    section: '',
    ...data,
  });
  const blank = () => ({ schema: 1, id: uid(), title: '', blocks: [] });
  const undo = [],
    redo = [];
  let preview = false;
  const current = () => state.research?.projects.find((x) => x.id === state.research.active);
  function ensure() {
    if (!state.research) {
      const p = blank();
      state.research = { active: p.id, projects: [p] };
    }
  }
  function persist() {
    save('research', state.research);
  }
  function push(p) {
    ensure();
    state.research.projects.push(p);
    state.research.active = p.id;
    undo.length = redo.length = 0;
    preview = false;
    persist();
  }
  function checkpoint() {
    undo.push(structuredClone(current()));
    if (undo.length > 30) undo.shift();
    redo.length = 0;
  }
  function change(fn) {
    checkpoint();
    fn(current());
    persist();
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push(structuredClone(current()));
    Object.assign(current(), from.pop());
    persist();
  }
  Atlas.add = (data) => {
    ensure();
    preview = false;
    change((p) => p.blocks.push(make(data)));
    open('research');
  };
  const source = (d) => make({ kind: 'source', id: d.id, title: t(d.text), section: d.section, url: d.url });
  const event = (e) => make({ kind: 'event', id: e.id, title: e.date + ' · ' + e.title, url: e.url });
  const validUrl = (s) => {
    try {
      return new URL(s).protocol === 'https:' && s.startsWith('https://');
    } catch {
      return false;
    }
  };
  function validate(p) {
    if (
      !p ||
      p.schema !== 1 ||
      typeof p.title !== 'string' ||
      !Array.isArray(p.blocks) ||
      p.blocks.length > 500
    )
      throw Error();
    for (const x of p.blocks) {
      if (
        !x ||
        !Object.hasOwn(types, x.kind) ||
        !['title', 'url', 'id', 'note', 'section', 'access', 'version'].every(
          (k) => typeof x[k] === 'string',
        ) ||
        !/^\d{4}-\d\d-\d\d$/.test(x.access) ||
        (x.url && !validUrl(x.url)) ||
        (x.image != null &&
          (typeof x.image !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(x.image)))
      )
        throw Error();
    }
    return { schema: 1, id: uid(), title: p.title, blocks: p.blocks };
  }
  Atlas.validateProject = validate;
  function bibliography(p) {
    const refs = new Map();
    p.blocks
      .filter((x) => validUrl(x.url))
      .forEach((x) => {
        const u = new URL(x.url);
        u.hash = '';
        const key = u.href;
        if (!refs.has(key)) refs.set(key, new Set());
        refs.get(key).add([x.section, x.title, x.access].filter(Boolean).join(' · '));
      });
    return [...refs]
      .map(
        ([url, entries]) =>
          '<li>' +
          link(url, url) +
          '<ul>' +
          [...entries].map((x) => '<li>' + h(x) + '</li>').join('') +
          '</ul></li>',
      )
      .join('');
  }
  Atlas.bibliography = bibliography;
  const refs = (p) =>
    '<h3>' + t('Дереккөздер|Библиография|Bibliography') + '</h3><ol>' + bibliography(p) + '</ol>';
  function issue(x, p) {
    if (['argument', 'conclusion'].includes(x.kind) && !x.section.trim() && !validUrl(x.url))
      return t('Негізді көрсетіңіз|Укажите основание тезиса|Identify supporting evidence');
    if (
      ['source', 'quote', 'summary', 'event', 'model', 'chart'].includes(x.kind) &&
      (!validUrl(x.url) || !navigator.onLine)
    )
      return t('Сілтемені тексеріңіз|Проверьте доступность ссылки|Check link availability');
    if (x.kind === 'chart' && !series.some((s) => s.id === x.id && s.version === x.version))
      return t('Қатар өзгерді|Ряд пересмотрен|Series revised');
    return '';
  }
  function paper(p) {
    return (
      '<section class="cover"><p>' +
      t('Жас зерттеуші|Юный исследователь|Young researcher') +
      '</p><h2>' +
      h(p.title) +
      '</h2></section>' +
      p.blocks
        .map(
          (x, i) =>
            '<section><h3>' +
            (i + 1) +
            ' · ' +
            t(types[x.kind]) +
            '</h3><figure>' +
            (x.image ? '<img alt="' + h(x.title) + '" src="' + x.image + '">' : '') +
            '<figcaption>' +
            h(x.title) +
            '</figcaption><small>' +
            h(x.section) +
            ' ' +
            (x.url ? link(x.url) : '') +
            '</small></figure><p class="prose">' +
            h(x.note) +
            '</p></section>',
        )
        .join('') +
      refs(p)
    );
  }
  function diagram(map) {
    const c = document.createElement('canvas');
    c.width = 980;
    c.height = 440;
    const g = c.getContext('2d');
    g.fillStyle = '#eef5f6';
    g.fillRect(0, 0, 980, 440);
    const points = map
      ? [
          [71.43, 51.13, 'Ақмола · 1997'],
          [76.89, 43.24, 'Алматы'],
        ].map(([lon, lat, name]) => [270 + (lon - 71) * 30, 70 + (52 - lat) * 34, name])
      : [
          [115, 215, '1992 · UN'],
          [472, 115, '2015 · WTO'],
          [830, 215, '2016 · UN SC'],
        ];
    g.strokeStyle = '#0a6580';
    g.lineWidth = 5;
    if (map) {
      g.font = '20px sans-serif';
      g.fillStyle = '#345566';
      for (let n = 44; n <= 52; n += 2) {
        let y = 70 + (52 - n) * 34;
        g.fillText(n + '° N', 18, y);
        g.fillRect(90, y, 800, 1);
      }
      points.reverse();
    }
    points.forEach(([x, y, label], j) => {
      if (j) {
        const [a, b] = points[j - 1];
        g.beginPath();
        g.moveTo(a, b);
        g.lineTo(x, y);
        g.stroke();
        g.save();
        g.translate(x, y);
        g.rotate(Math.atan2(y - b, x - a));
        g.beginPath();
        g.moveTo(-35, -12);
        g.lineTo(-12, 0);
        g.lineTo(-35, 12);
        g.stroke();
        g.restore();
      }
      g.fillStyle = '#ffc527';
      g.beginPath();
      g.arc(x, y, 11, 0, 7);
      g.fill();
      g.stroke();
      g.fillStyle = '#0a3d57';
      g.font = 'bold 25px sans-serif';
      g.fillText(label, x - 75, y + 50);
    });
    g.fillText(
      map ? 'Алматы → Ақмола · 10.12.1997' : t('Уақыт реті|Хронология|Chronology'),
      470,
      map ? 60 : 360,
    );
    return make({
      kind: map ? 'map' : 'graph',
      id: map ? 'capital-route' : 'un-wto',
      title: t(
        map
          ? 'Астананың көшу сызбасы|Схема переноса столицы|Capital relocation diagram'
          : 'Мүшелік → мүшелік → сайлау. Уақыт реті себепті білдірмейді.|Членство → членство → избрание. Порядок не устанавливает причину.|Membership → membership → election. Order does not establish cause.',
      ),
      image: c.toDataURL(),
      url: docs[map ? 0 : 2].url,
    });
  }
  function template(isCapital) {
    const p = blank(),
      ids = isCapital ? [0, 1] : [2, 3, 4];
    p.title = t(isCapital ? capital : international);
    p.blocks = [
      make({ kind: 'question', title: p.title }),
      make({ kind: 'hypothesis' }),
      ...ids.map((i) => event(byId('e-' + docs[i].date))),
      ...ids.map((i) => source(docs[i])),
      diagram(isCapital),
      ...['argument', 'limits', 'conclusion'].map((kind) => make({ kind })),
    ];
    if (!isCapital)
      p.blocks.find((x) => x.kind === 'argument').title = t(
        'БҰҰ мүшелігі мен Кеңеске сайлануды салыстырыңыз. Екі құжатқа сүйеніп, ДСҰ мысалымен тексеріңіз.|Сравните членство в ООН и избрание в Совет. Обоснуйте вывод двумя документами и проверьте его на примере ВТО.|Contrast UN membership with election to the Council. Use two documents and test your claim against the WTO example.',
      );
    return p;
  }
  function field(key, value, label, long = false) {
    return (
      '<label>' +
      t(label) +
      (long
        ? '<textarea data-field="' + key + '">' + h(value) + '</textarea>'
        : '<input type="text" data-field="' + key + '" value="' + h(value) + '">') +
      '</label>'
    );
  }
  const support =
    'Бет, бөлім немесе дәлел нөмірі|Страница, раздел или номер доказательства|Page, section or supporting block';
  function block(x, j, p) {
    return (
      '<article data-block="' +
      j +
      '"><div class="row"><strong>' +
      (j + 1) +
      ' · ' +
      t(types[x.kind]) +
      '</strong>' +
      (j ? b('up', '↑ ' + t('Жоғары|Выше|Up')) : '') +
      (j < p.blocks.length - 1 ? b('down', '↓ ' + t('Төмен|Ниже|Down')) : '') +
      b('copy', 'Көшіру|Копировать|Copy') +
      b('remove', 'Өшіру|Удалить|Delete') +
      '</div>' +
      (x.image ? '<img src="' + x.image + '" alt="' + h(x.title) + '">' : '') +
      field('title', x.title, 'Тақырып не жазу|Заголовок или подпись|Heading or caption') +
      field('note', x.note, 'Мәтін|Текст|Text', true) +
      field('section', x.section, support) +
      field('url', x.url, 'URL') +
      '<small>' +
      h(x.access) +
      ' · ' +
      h(x.id) +
      ' · ' +
      h(x.version) +
      ' ' +
      (x.url ? link(x.url) : '') +
      '</small><p class="warn">' +
      issue(x, p) +
      '</p></article>'
    );
  }
  register('research', () => {
    ensure();
    const map = diagram(true),
      graph = diagram(false);
    function show() {
      const p = current(),
        projects = state.research.projects;
      const exports =
        b('preview', preview ? '← ' + t('Түзету|Редактор|Edit') : 'Қарау|Просмотр|Preview') +
        b('print', 'PDF · A4') +
        b('html', 'HTML') +
        b('json', 'JSON');
      if (preview) {
        root.innerHTML = '<div class="row">' + exports + '</div>' + paper(p);
        return;
      }
      root.innerHTML =
        '<label>' +
        t('Жұмыстар|Работы|Projects') +
        '<select id="projects">' +
        options(
          projects.map((x, j) => [x.id, x.title || '№ ' + (j + 1)]),
          p.id,
        ) +
        '</select></label><div class="row">' +
        b('new', '+ ' + t('Бос жұмыс|Пустая работа|Blank project')) +
        b('duplicate', 'Көшірме|Дубликат|Duplicate') +
        (undo.length ? b('undo', '↶ ' + t('Болдырмау|Отмена|Undo')) : '') +
        (redo.length ? b('redo', '↷ ' + t('Қайтару|Вернуть|Redo')) : '') +
        exports +
        '</div><label>' +
        t('Жобаны ашу|Импорт проекта|Import project') +
        '<input type="file" id="import" accept=".json"></label><div class="row">' +
        b('international', international) +
        b('capital', capital) +
        '</div>' +
        field('title', p.title, title) +
        '<details><summary>' +
        t('Карта мен байланыстар|Карта и связи|Map and relationships') +
        '</summary>' +
        [map, graph]
          .map(
            (x) =>
              '<figure><img src="' +
              x.image +
              '" alt="' +
              h(x.title) +
              '"><figcaption>' +
              x.title +
              '</figcaption>' +
              b(x.kind, addLabel) +
              '</figure>',
          )
          .join('') +
        '</details><div class="row"><select id="kind" aria-label="' +
        t('Блок|Блок|Block') +
        '">' +
        options(
          ['question', 'hypothesis', 'quote', 'summary', 'testimony', 'argument', 'limits', 'conclusion'].map(
            (k) => [k, t(types[k])],
          ),
        ) +
        '</select>' +
        b('insert', '+ ' + t('Блок|Блок|Block'), 'primary') +
        b('statistics', t(types.chart)) +
        b('museum', t(types.model)) +
        b('detective', t(types.source)) +
        '</div><div class="row"><select id="entry" aria-label="' +
        t(types.event) +
        '">' +
        options(events.map((x) => [x.id, x.date + ' · ' + x.title])) +
        '</select>' +
        b('event', '+ ' + t(types.event)) +
        '</div>' +
        '<details><summary>' +
        t('Мұғалім рубрикасы|Рубрика учителя|Teacher rubric') +
        '</summary><p>' +
        t(
          'Әр өлшем 0–2: жоқ, ішінара, толық. Күндер дәл ме? Дерек тексеріле ме? Дәлел қорытындыны негіздей ме? Сурет пен сілтемелер жазылған ба?|По каждому критерию 0–2 — нет, частично, полностью. Точны ли даты? Проверяемы ли источники? Следует ли вывод из аргументов? Подписаны ли иллюстрации и ссылки?|Score each 0–2 for absent, partial, complete. Accurate dates? Verifiable evidence? Conclusions supported by reasoning? Figures and citations labelled?',
        ) +
        '</p></details>' +
        p.blocks.map((x, j) => block(x, j, p)).join('') +
        refs(p);
    }
    root.oninput = (e) => {
      const f = e.target,
        k = f.dataset.field;
      if (!k) return;
      if (!f.dataset.edited) {
        checkpoint();
        $('[data-do=redo]', root)?.remove();
        f.dataset.edited = '1';
        if (!$('[data-do=undo]', root))
          $('[data-do=duplicate]', root).insertAdjacentHTML(
            'afterend',
            b('undo', '↶ ' + t('Болдырмау|Отмена|Undo')),
          );
      }
      const p = current(),
        el = f.closest('article'),
        x = el ? p.blocks[+el.dataset.block] : p;
      x[k] = f.value;
      if (k === 'url') x.access = new Date().toISOString().slice(0, 10);
      if (el) {
        $('.warn', el).textContent = issue(x, p);
        if (k === 'url')
          $('small', el).innerHTML =
            h(x.access) + ' · ' + h(x.id) + ' · ' + h(x.version) + ' ' + (x.url ? link(x.url) : '');
        $('ol', root).innerHTML = bibliography(p);
      } else $('#projects').selectedOptions[0].textContent = x.title;
      persist();
    };
    root.onchange = async (e) => {
      const f = e.target;
      delete f.dataset.edited;
      if (f.id === 'projects') {
        state.research.active = f.value;
        undo.length = redo.length = 0;
        persist();
        show();
      }
      if (f.id === 'import' && f.files[0]) {
        try {
          if (f.files[0].size > 30000000) throw Error();
          const p = validate(JSON.parse(await f.files[0].text()));
          if (!f.isConnected) return;
          push(p);
          show();
        } catch {
          msg('Жоба жарамсыз|Некорректный проект|Invalid project');
        }
      }
    };
    root.onclick = (e) => {
      const k = e.target.dataset.do;
      if (!k) return;
      const p = current(),
        j = +e.target.closest('article')?.dataset.block;
      if (k === 'print') return print(paper(p));
      if (k === 'html') return download('study.html', html(paper(p)), 'text/html');
      if (k === 'json') return download('study.json', JSON.stringify(p));
      if (['statistics', 'museum', 'detective'].includes(k)) return open(k);
      let focus;
      if (k === 'preview') preview = !preview;
      else if (k === 'new') push(blank());
      else if (k === 'duplicate') push({ ...structuredClone(p), id: uid(), title: p.title + ' (2)' });
      else if (['international', 'capital'].includes(k)) push(template(k === 'capital'));
      else if (k === 'undo') restore(undo, redo);
      else if (k === 'redo') restore(redo, undo);
      else
        change(({ blocks }) => {
          if (k === 'up' || k === 'down') {
            focus = j + (k === 'up' ? -1 : 1);
            blocks.splice(focus, 0, blocks.splice(j, 1)[0]);
          }
          if (k === 'copy') {
            focus = j + 1;
            blocks.splice(focus, 0, structuredClone(blocks[j]));
          }
          if (k === 'remove') blocks.splice(j, 1);
          if (k === 'insert' || k === 'event' || k === 'map' || k === 'graph') {
            focus = blocks.length;
            blocks.push(
              k === 'event'
                ? event(byId($('#entry').value))
                : k === 'map'
                  ? structuredClone(map)
                  : k === 'graph'
                    ? structuredClone(graph)
                    : make({ kind: $('#kind').value }),
            );
          }
        });
      show();
      if (focus != null) {
        const el = $('[data-block="' + focus + '"]', root);
        ($('[data-do="' + k + '"]', el) || $('input', el)).focus();
      }
    };
    show();
  });
  const btn = document.createElement('button');
  btn.className = 'atlas-open';
  btn.textContent = 'Салыстыруды зерттеуге қосу';
  btn.onclick = async () => {
    const a = $('#cmp-a').value,
      z = $('#cmp-b').value;
    await open('research');
    const rows = events.filter((e) => [a, z].includes(String(e.year)));
    change((p) =>
      p.blocks.push(
        make({ kind: 'comparison', title: a + ' ↔ ' + z, note: $('#cmp-gap').textContent }),
        ...rows.map(event),
      ),
    );
    open('research');
  };
  $('#cmp-t').parentNode.append(btn);
})(Atlas);
