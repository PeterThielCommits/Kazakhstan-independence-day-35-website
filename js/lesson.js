(({ root, dlg, $, t, esc: h, button: b, options, register, state, save, msg, download, print, open }) => {
  const { questions, topics, records } = Course;
  const langs = ['kk', 'ru', 'en'];
  const models = Atlas.items.map((item) => item[1]);
  const modelNames = Atlas.items.map((item) => item[3]);
  const kinds = [
    'Диагностика|Диагностика|Diagnostic',
    'Шежіре|Хроника|Chronicle',
    'Карта|Карта|Map',
    'Зерттеу|Исследование|Research',
    'Тест|Тест|Quiz',
    'Талдау|Разбор|Review',
    'Үй жұмысы|Домашняя работа|Homework',
  ];
  const prompts = [
    'Сұраққа жауап беріңіз.|Ответьте на вопрос.|Answer the question.',
    'Оқиғаның күнін табыңыз.|Найдите дату события.|Find the event date.',
    'Картада екі жылды салыстырыңыз.|Сравните два года на карте.|Compare two years on the map.',
    'Құжаттан дәлел келтіріңіз.|Приведите доказательство из документа.|Cite evidence from the document.',
    'Дұрыс жауапты таңдаңыз.|Выберите верный ответ.|Choose the correct answer.',
    'Екі оқиғаның айырмасын түсіндіріңіз.|Объясните разницу между событиями.|Explain the difference between the events.',
    'Дереккөзге сүйеніп қорытынды жазыңыз.|Напишите вывод со ссылкой на источник.|Write a conclusion with a source.',
  ];
  const local = (s, l) => s.split('|')[langs.indexOf(l)] || s;
  const skill = (q) => topics[questions[q].skill];
  const choice = (q, j) =>
    typeof q.options[j] === 'number' ? t(records[q.options[j]].title) : q.options[j];
  const task = (q) => t(skill(q)) + ' · ' + t(questions[q].prompt);
  const back = 'Редактор|Редактор|Editor',
    start = 'Тікелей сабақ|Живой урок|Live lesson',
    independent =
      'Өзіндік жұмыс · файлды өзгертуге болады, авторы расталмаған.|Самостоятельная работа · файл можно изменить, авторство не подтверждено.|Independent work · editable file, identity unverified.',
    invalid =
      'Файл жарамсыз немесе басқа сабаққа тиесілі.|Неверный файл или другой урок.|Invalid file or different lesson.',
    offline =
      'Байланыс жоқ. live.py серверін тексеріңіз.|Нет связи. Проверьте сервер live.py.|No connection. Check the live.py server.',
    delivered = 'Қабылданды|Принято|Delivered',
    waiting = 'Кезекте · қайта жіберіледі|В очереди · повтор автоматически|Queued · retrying automatically',
    rejected =
      'Жауап қабылданбады. Кезеңді тексеріңіз.|Ответ не принят. Проверьте этап.|Answer rejected. Check the stage.',
    status = {
      active: 'Сабақ жүріп жатыр|Идёт урок|In progress',
      paused: 'Үзіліс|Пауза|Paused',
      closed: 'Аяқталды|Урок закрыт|Closed',
    };
  function template(minutes = 45, topic = 0, lang = Atlas.lang) {
    const times = { 15: [2, 3, 2, 3, 3, 2], 25: [3, 5, 4, 5, 5, 3], 45: [5, 10, 8, 10, 7, 5] }[minutes];
    return {
      version: 1,
      topic: local(topics[topic], lang),
      grade: '9',
      lang,
      minutes,
      goal: local(
        'Оқиғаларды дерекпен салыстыру|Сравнить события по источникам|Compare events using sources',
        lang,
      ),
      steps: times.map((min, kind) => ({
        kind,
        min,
        text: local(prompts[kind], lang),
        q: kind === 0 ? topic * 2 : kind === 4 ? topic * 2 + 1 : -1,
        doc: [1, 2, 3, 5].includes(kind) ? topic * 2 + Number(kind >= 3) : -1,
        model: -1,
      })),
    };
  }
  const array = (a) => a.map((v, i) => [i, t(v)]);
  const pick = (label, key, items, v) =>
    '<label>' + t(label) + '<select data-key="' + key + '">' + options(items, v) + '</select></label>';
  const field = (label, key, v) =>
    '<label>' +
    t(label) +
    '<input type="text" maxlength="200" data-key="' +
    key +
    '" value="' +
    h(v) +
    '"></label>';
  const sum = (p) => p.steps.reduce((n, s) => n + s.min, 0);
  const text = (s, n) => typeof s === 'string' && s.trim() && s.length <= n;
  const index = (x, max, min = 0) => Number.isInteger(x) && x >= min && x < max;
  const keys = (o, list) => o && Object.keys(o).sort().join(' ') === list;
  function valid(p) {
    return (
      keys(p, 'goal grade lang minutes steps topic version') &&
      p.version === 1 &&
      langs.includes(p.lang) &&
      [15, 25, 45].includes(p.minutes) &&
      [p.topic, p.grade, p.goal].every((v) => text(v, 200)) &&
      Array.isArray(p.steps) &&
      p.steps.length <= 45 &&
      p.steps.every(
        (s) =>
          keys(s, 'doc kind min model q text') &&
          text(s.text, 600) &&
          index(s.min, 46, 1) &&
          index(s.kind, 7) &&
          index(s.q, 10, -1) &&
          index(s.doc, 10, -1) &&
          index(s.model, 8, -1),
      ) &&
      sum(p) === p.minutes
    );
  }
  const file = (id, label) =>
    '<label>' + t(label) + '<input type="file" id="' + id + '" accept=".json"></label>';
  const joinForm = (code = '') =>
    '<section class="row">' +
    field('Код|Код|Code', 'code', code) +
    field('Бүркеншік ат|Псевдоним|Alias', 'alias', '') +
    b('join', 'Қосылу|Войти|Join', 'primary') +
    b('screen', 'Проектор|Проектор|Projector') +
    '</section><small>' +
    t(
      'Сервер код пен бүркеншік атты 24 сағат сақтайды. Нақты атыңызды жазбаңыз.|Сервер хранит код и псевдоним 24 часа. Не указывайте настоящее имя.|The server stores the code and alias for 24 hours. Avoid real names.',
    ) +
    '</small>';
  const stepsHtml = (p) =>
    p.steps
      .map(
        (s, i) =>
          '<article data-step="' +
          i +
          '"><div class="row"><strong>' +
          (i + 1) +
          '</strong>' +
          pick('Кезең|Этап|Stage', 'kind', array(kinds), s.kind) +
          '<label>' +
          t('Минут|Минуты|Minutes') +
          '<input type="number" min="1" max="45" data-key="min" value="' +
          s.min +
          '"></label>' +
          (i ? b('up' + i, '↑') : '') +
          (i + 1 < p.steps.length ? b('down' + i, '↓') : '') +
          (p.steps.length > 1 ? b('remove' + i, '×') : '') +
          '</div>' +
          '<label>' +
          t('Нұсқау|Инструкция|Instructions') +
          '<textarea maxlength="600" data-key="text">' +
          h(s.text) +
          '</textarea></label><div class="lesson-grid">' +
          pick(
            'Құжат|Документ|Document',
            'doc',
            [[-1, '—'], ...records.map((r) => [r.id, t(r.title)])],
            s.doc,
          ) +
          pick('3D', 'model', [[-1, '—'], ...array(modelNames)], s.model) +
          pick(
            'Тапсырма|Задание|Task',
            'q',
            [[-1, '—'], ...questions.map((q) => [q.id, task(q.id)])],
            s.q,
          ) +
          '</div></article>',
      )
      .join('');
  function totals(p) {
    const diff = sum(p) - p.minutes;
    $('#total').textContent =
      sum(p) +
      ' / ' +
      p.minutes +
      ' min ' +
      (diff > 0 ? '(+' + diff + ')' : diff < 0 ? '(' + diff + ')' : '✓');
    for (const el of root.querySelectorAll('[data-valid] button')) el.disabled = !valid(p);
  }
  const results = (p) => (state.independent?.plan === JSON.stringify(p) ? state.independent.rows : []);
  function editor(p) {
    root.innerHTML =
      joinForm() +
      (session() ? b('return', 'Сабаққа оралу|Вернуться в комнату|Return to room') : '') +
      '<article><div class="row">' +
      pick('Үлгі|Шаблон|Template', 'theme', array(topics), theme) +
      pick(
        'Тіл|Язык урока|Lesson language',
        'lang',
        langs.map((l) => [l, l]),
        p.lang,
      ) +
      pick(
        'Уақыт|Длительность|Duration',
        'minutes',
        [15, 25, 45].map((n) => [n, n + ' min']),
        p.minutes,
      ) +
      b('reset', 'Үлгіні қолдану|Применить шаблон|Apply template') +
      '</div>' +
      '<div class="lesson-grid">' +
      field('Тақырып|Тема|Topic', 'topic', p.topic) +
      field('Сынып|Класс|Class', 'grade', p.grade) +
      field('Мақсат|Цель|Goal', 'goal', p.goal) +
      '</div></article>' +
      '<div class="row lesson-bar"><output id="total"></output><div data-valid class="row">' +
      b('preview', 'Оқушы көзімен|Глазами ученика|Student view') +
      b('plan', 'JSON ↓') +
      b('live', start, 'primary') +
      '</div></div>' +
      file('importPlan', 'Сабақты ашу|Пройти урок из файла|Take lesson from file') +
      file('importAnswer', 'Нәтижені қосу|Добавить результат|Import result') +
      (results(p).length ? report(p, aggregate(p, results(p)), true) : '') +
      stepsHtml(p) +
      (p.steps.length < 45
        ? b('add', '+ Кезең|+ Этап|+ Stage') + b('home', '+ Үй жұмысы|+ Домашняя работа|+ Homework')
        : '') +
      '<section id="cases"></section>';
    Atlas.lessonCases($('#cases'));
    totals(p);
  }
  function aggregate(p, rows) {
    return {
      count: rows.length,
      counts: p.steps.map((s, i) =>
        s.q < 0 ? [] : questions[s.q].options.map((_, j) => rows.filter((r) => r.answers[i] === j).length),
      ),
    };
  }
  const count = (a) => a.reduce((x, y) => x + y, 0);
  function metrics(p, r) {
    const groups = new Map(),
      errors = [];
    let total = 0,
      right = 0,
      answered = 0;
    r.counts.forEach((bins, i) => {
      if (!bins.length) return;
      const q = questions[p.steps[i].q],
        name = t(skill(q.id)),
        n = count(bins),
        correct = bins[q.answer];
      total += r.count;
      right += correct;
      answered += n;
      const g = groups.get(name) || [0, 0, 0];
      groups.set(name, [g[0] + correct, g[1] + n - correct, g[2] + r.count - n]);
      bins.forEach((v, j) => {
        if (v && j !== q.answer) errors.push({ q: q.id, n: v, label: task(q.id) + ' → ' + choice(q, j) });
      });
    });
    errors.sort((a, b) => b.n - a.n);
    const ratio = (a, b) => a + ' / ' + b + (b ? ' (' + Math.round((100 * a) / b) + '%)' : ' —');
    return {
      errors,
      rows: [
        [t('Қатысушылар|Участники|Participants'), r.count],
        [t('Орындалды|Получено ответов|Completion'), ratio(answered, total)],
        [t('Дұрыс / жауаптар|Верно / получено|Correct / answered'), ratio(right, answered)],
        [
          'Дағды|Навык|Skill',
          'Дұрыс|Верно|Correct',
          'Қате|Ошибки|Wrong',
          'Жауап жоқ|Нет ответа|Missing',
        ].map(t),
        ...Array.from(groups, ([k, v]) => [k, ...v]),
        [t('Жиі қателер|Частые ошибки|Frequent errors')],
        ...errors.map((e) => [e.label, e.n]),
      ],
    };
  }
  function report(p, r, self = false, screen = false) {
    const { rows, errors } = metrics(p, r);
    return (
      '<article><section id="report"><h3>' +
      h(p.topic) +
      ' · ' +
      h(p.grade) +
      '</h3>' +
      (self ? '<p>' + t(independent) + '</p>' : '') +
      rows.map((a) => '<p>' + a.map(h).join(' · ') + '</p>').join('') +
      '</section>' +
      (screen
        ? ''
        : b('pdf', 'PDF') +
          b('csv', 'CSV') +
          (errors.length ? b('review', 'Қатемен жұмыс|Урок по ошибкам|Review mistakes') : '')) +
      '</article>'
    );
  }

  const session = () => {
    try { return JSON.parse(sessionStorage.getItem('classroom')); }
    catch { return null; }
  };
  function persist(x) {
    try { sessionStorage.setItem('classroom', JSON.stringify(x)); }
    catch { msg('Қойындыны жаппаңыз|Хранилище недоступно, не закрывайте вкладку|Storage unavailable, keep this tab open'); }
  }
  let theme = 0,
    mode = 'edit',
    pos = 0,
    localRun,
    room,
    auth,
    timer,
    epoch = 0,
    invite = '',
    busy = false;
  const active = () => dlg.open && !!$('nav [data-do="lesson"][aria-current]', dlg);
  const plan = () => (mode === 'edit' ? state.planner : mode === 'local' ? localRun.plan : room?.plan);
  function render() {
    if (!active()) return;
    const focus = document.activeElement?.dataset.do;
    const p = plan();
    if (mode === 'edit') return editor(p);
    if (mode === 'join') {
      root.innerHTML = joinForm(invite) + b('edit', back);
      return;
    }
    if (!p) {
      root.innerHTML = b('edit', back) + (auth?.pending ? t(waiting) + b('retry', 'Қайта жіберу|Отправить повторно|Retry sending') : '');
      return;
    }
    const online = mode === 'room',
      teacher = online && room.role === 'teacher',
      screen = online && room.role === 'screen',
      i = online ? room.step : pos,
      s = p.steps[i],
      answers = online ? room.answers : localRun.answers,
      canAnswer =
        !online || (!room.role && room.status === 'active' && answers[i] == null && !auth.pending);
    const nav =
      (i ? b('prev', '← ' + t(kinds[p.steps[i - 1].kind])) : '') +
      (i + 1 < p.steps.length ? b('next', t(kinds[p.steps[i + 1].kind]) + ' →') : '');
    const url = online ? location.origin + '/#join-' + room.code : '';
    let html =
      '<div class="row">' +
      b('edit', back) +
      (teacher ? b('project', 'Проектор ↗') : '') +
      (screen ? b('full', '⛶ ' + t('Толық экран|Полный экран|Fullscreen')) : '') +
      '</div>';
    if (online) {
      if (auth?.pending) html += b('retry', 'Қайта жіберу|Отправить повторно|Retry sending');
      html +=
        '<h3>' +
        room.code +
        ' · ' +
        t(status[room.status]) +
        '</h3><small>' +
        new Date(room.start * 1000).toLocaleString(Atlas.lang) +
        ' · ' +
        t('Жою уақыты|Удаление|Deletion') +
        ' ' +
        new Date(room.expires * 1000).toLocaleString(Atlas.lang) +
        '</small>';
      if (teacher) {
        html +=
          '<div class="row"><img width="150" alt="QR" src="' +
          auth.qr +
          '"><a target="_blank" rel="noopener" href="' +
          url +
          '">' +
          url +
          '</a></div><div class="row">' +
          (room.status === 'closed'
            ? ''
            : nav +
              (room.status === 'paused'
                ? b('resume', 'Жалғастыру|Продолжить|Resume')
                : b('pause', status.paused)) +
              b('closeRoom', 'Аяқтау|Завершить|Finish')) +
          b('delete', 'Бөлмені жою|Удалить комнату|Delete room') +
          '</div>';
      }
    }
    html +=
      '<article class="' +
      (screen ? 'projection' : '') +
      '" lang="' +
      p.lang +
      '"><h3>' +
      h(p.topic) +
      ' · ' +
      h(p.grade) +
      '</h3><p>' +
      h(p.goal) +
      '</p><strong>' +
      (i + 1) +
      ' / ' +
      p.steps.length +
      ' · ' +
      t(kinds[s.kind]) +
      ' · ' +
      s.min +
      ' min</strong>';
    if (!online || room.status !== 'paused') {
      html += '<p>' + h(s.text) + '</p>';
      if (s.doc >= 0) {
        const d = records[s.doc];
        html +=
          '<blockquote>' +
          h(local(d.text, p.lang)) +
          ' · ' +
          Atlas.link(d.url, d.source) +
          '</blockquote><div class="row">' +
          '<a href="#e-' +
          d.date +
          '">' +
          d.date +
          '</a>' +
          b('map', 'Карта|Карта|Map') +
          b('source', 'Дереккөз|Документ|Document') +
          '</div>';
      }
      if (s.model >= 0) html += b('model', '3D · ' + t(modelNames[s.model]));
      if (s.q >= 0) {
        const q = questions[s.q];
        html +=
          '<h3>' +
          h(local(q.prompt, p.lang)) +
          '</h3>' +
          q.options
            .map((v, j) => {
              const label = typeof v === 'number' ? local(records[v].title, p.lang) : v;
              return canAnswer
                ? b(
                    'answer' + j,
                    (answers?.[i] === j ? '✓ ' : '') + label,
                    answers?.[i] === j ? 'primary' : '',
                  )
                : '<p>' + (answers?.[i] === j ? '✓ ' : '') + h(label) + '</p>';
            })
            .join('');
        if (online && answers)
          html +=
            '<strong>' + (answers[i] != null ? t(delivered) : auth.pending ? t(waiting) : '') + '</strong>';
      }
    }
    html += '</article>';
    if (!online)
      html +=
        '<div class="row">' +
        nav +
        b('result', 'Нәтиже ↓|Сохранить результат ↓|Save result ↓') +
        '</div><small>' +
        t(independent) +
        '</small>';
    else if (room.counts) html += report(p, room, false, screen);
    root.innerHTML = html;
    if (focus)
      Array.from(root.querySelectorAll('button'))
        .find((el) => el.dataset.do === focus)
        ?.focus({ preventScroll: true });
  }
  async function request(body) {
    const res = await fetch('/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw res.status;
    return res.json();
  }
  function stop() {
    clearTimeout(timer);
    epoch++;
    busy = false;
  }
  function schedule() {
    clearTimeout(timer);
    if (mode === 'room' && active()) timer = setTimeout(() => sync(), 2000);
  }
  async function sync(op = 'read', step) {
    if (!active() || mode !== 'room') return;
    if (busy) {
      if (op !== 'read') {
        stop();
      } else return;
    }
    const ticket = epoch;
    busy = true;
    const pending = auth.pending;
    try {
      const next = await request({
        code: auth.code,
        token: auth.token,
        op: pending ? 'answer' : op,
        step,
        ...pending,
      });
      if (ticket !== epoch || !active()) return;
      if (pending) {
        delete auth.pending;
        persist(auth);
        msg(delivered);
      } else if (!auth.failed) msg('');
      if (pending || JSON.stringify(next) !== JSON.stringify(room)) {
        room = next;
        render();
      }
    } catch (error) {
      if (ticket !== epoch || !active()) return;
      if (error === 423 && pending) {
        msg(waiting);
      } else if (error === 409 && pending) {
        delete auth.pending;
        auth.failed = true;
        persist(auth);
        msg(rejected);
        render();
      } else if ([403, 404].includes(error)) {
        stop();
        mode = 'edit';
        room = null;
        persist(null);
        render();
        msg('Бөлме жоқ|Комната недоступна|Room unavailable');
      } else msg(pending ? waiting : offline);
    } finally {
      if (ticket === epoch) {
        busy = false;
        schedule();
      }
    }
  }
  window.addEventListener('online', () => sync());
  dlg.addEventListener('close', stop);
  async function enter(op) {
    const code = $('[data-key=code]', root)?.value.trim().toUpperCase(),
      alias = $('[data-key=alias]', root)?.value.trim();
    if (op !== 'create' && (!/^[A-F0-9]{8}$/.test(code) || (op === 'join' && !text(alias, 32))))
      return msg('Код пен атты тексеріңіз|Проверьте код и псевдоним|Check code and alias');
    if (busy) return;
    if (
      session()?.qr &&
      !confirm(
        t(
          'Алдыңғы бөлмеге кіру кілті ауысады. Жалғастыру керек пе?|Ключ предыдущей комнаты будет заменён. Продолжить?|Replace the previous room key?',
        ),
      )
    )
      return;
    busy = true;
    const ticket = epoch;
    try {
      const r = await request(op === 'create' ? { op, plan: plan() } : { op, code, alias });
      if (ticket !== epoch || !active()) return;
      auth = { token: r.token, code: r.code, qr: r.qr };
      delete r.token;
      delete r.qr;
      persist(auth);
      mode = 'room';
      room = r;
      history.replaceState(null, '', '#' + (op === 'read' ? 'screen' : 'join') + '-' + r.code);
      Atlas.chooseLanguage(r.plan.lang);
      msg('');
      render();
      schedule();
    } catch (e) {
      msg(
        e === 409
          ? 'Жабық|Вход закрыт|Entry closed'
          : e === 404
            ? 'Кодты тексеріңіз|Проверьте код|Check code'
            : offline,
      );
    } finally {
      if (ticket === epoch) busy = false;
    }
  }
  function localStart(p) {
    mode = 'local';
    pos = 0;
    localRun = {
      plan: structuredClone(p),
      answers: {},
      id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join(''),
    };
    Atlas.chooseLanguage(p.lang);
    render();
  }
  async function importFile(input) {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 150000) throw Error();
      const obj = JSON.parse(await file.text());
      if (input.id === 'importPlan' && valid(obj)) return localStart(obj);
      const p = plan(),
        rows = results(p);
      if (
        input.id !== 'importAnswer' ||
        !valid(obj.plan) ||
        JSON.stringify(p) !== JSON.stringify(obj.plan) ||
        !/^[a-f0-9]{32}$/.test(obj.id) ||
        !keys(obj, 'answers id plan') ||
        !obj.answers ||
        Array.isArray(obj.answers) ||
        typeof obj.answers !== 'object' ||
        !Object.entries(obj.answers).every(
          ([i, j]) =>
            String(+i) === i &&
            index(+i, p.steps.length) &&
            p.steps[i].q >= 0 &&
            index(j, questions[p.steps[i].q].options.length),
        )
      )
        throw Error();
      if (!rows.some((r) => r.id === obj.id))
        save('independent', {
          plan: JSON.stringify(p),
          rows: [...rows, { answers: obj.answers, id: obj.id }],
        });
      render();
      msg(independent);
    } catch {
      msg(invalid);
    }
  }
  function input(e) {
    const el = e.target,
      key = el.dataset.key;
    if (mode !== 'edit' || !key || ['code', 'alias'].includes(key)) return;
    if (key === 'theme') {
      theme = +el.value;
      return;
    }
    const p = plan(),
      i = el.closest('[data-step]')?.dataset.step;
    const target = i == null ? p : p.steps[i];
    target[key] = typeof target[key] === 'number' ? +el.value : el.value;
    save('planner', p);
    totals(p);
  }
  function click(e) {
    const k = e.target.closest('button')?.dataset.do;
    if (!k) return;
    const p = plan(),
      i = mode === 'room' ? room?.step : pos,
      s = p?.steps[i];
    const match = k.match(/^(answer|up|down|remove)(\d+)$/);
    if (k === 'edit') {
      stop();
      msg('');
      mode = 'edit';
      if (document.fullscreenElement) document.exitFullscreen();
      history.replaceState(null, '', location.pathname + location.search);
      return render();
    }
    if (k === 'retry') return sync();
    if (k === 'return') {
      mode = 'room';
      auth = session();
      room = null;
      history.replaceState(null, '', '#' + (auth.token ? 'join' : 'screen') + '-' + auth.code);
      render();
      return sync();
    }
    if (k === 'join' || k === 'screen' || k === 'live')
      return enter({ join: 'join', screen: 'read', live: 'create' }[k]);
    if (k === 'project') return window.open('/#screen-' + room.code, '_blank', 'noopener');
    if (k === 'full' && !document.fullscreenEnabled) return msg('F11');
    if (k === 'full')
      return (
        document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen()
      ).catch(() => msg('F11'));
    if (k === 'preview') return localStart(p);
    if (k === 'plan' || k === 'result')
      return download(k + '.json', JSON.stringify(k === 'plan' ? p : localRun));
    if (k === 'model') return open('museum', models[s.model]);
    if (k === 'source') return open('assistant', s.doc);
    if (k === 'map') {
      dlg.close();
      return window.studyEntry?.('mapEntry', s.doc, Atlas.lang);
    }
    if (k === 'prev' || k === 'next') {
      const next = i + (k === 'next' ? 1 : -1);
      if (mode === 'room') return sync('move', next);
      pos = next;
      return render();
    }
    if (['pause', 'resume', 'closeRoom'].includes(k)) return sync(k === 'closeRoom' ? 'close' : k);
    if (k === 'delete' && confirm(t('Жою керек пе?|Удалить комнату?|Delete room?'))) {
      return request({ op: k, code: auth.code, token: auth.token })
        .then(() => {
          stop();
          persist(null);
          room = null;
          mode = 'edit';
          history.replaceState(null, '', location.pathname);
          render();
        })
        .catch(() => msg(offline));
    }
    if (match && match[1] === 'answer') {
      if (mode === 'local') {
        localRun.answers[i] = +match[2];
        return render();
      }
      auth.pending = { step: i, choice: +match[2] };
      auth.failed = false;
      persist(auth);
      render();
      return sync();
    }
    if (k === 'pdf') return print($('#report').outerHTML);
    if (k === 'csv' || k === 'review') {
      const { rows, errors } = metrics(p, mode === 'room' ? room : aggregate(p, results(p)));
      if (k === 'csv') {
        if (mode === 'edit') rows.unshift([t(independent)]);
        const cell = (v) => {
          const s = String(v);
          return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
        };
        rows.unshift([p.topic, p.grade]);
        return download(
          'report.csv',
          '\uFEFF' + rows.map((a) => a.map(cell).join(',')).join('\r\n'),
          'text/csv;charset=utf-8',
        );
      }
      const ids = [...new Set(errors.map((e) => e.q))],
        next = template(15, questions[ids[0]].skill, p.lang);
      next.grade = p.grade;
      next.topic = local('Қатемен жұмыс|Разбор ошибок|Error review', p.lang);
      next.steps = ids.map((q, j) => ({
        kind: 5,
        min: Math.floor(15 / ids.length) + Number(j < 15 % ids.length),
        q,
        doc: q,
        model: -1,
        text: local(prompts[5], p.lang),
      }));
      stop();
      mode = 'edit';
      save('planner', next);
      return render();
    }
    if (mode !== 'edit') return;
    if (match) {
      const j = +match[2],
        step = p.steps.splice(j, 1)[0];
      if (match[1] !== 'remove') p.steps.splice(j + (match[1] === 'up' ? -1 : 1), 0, step);
    } else if (k === 'add' || k === 'home') {
      const kind = k === 'home' ? 6 : 3;
      p.steps.push({ kind, text: local(prompts[kind], p.lang), min: 1, q: -1, doc: -1, model: -1 });
    } else if (k === 'reset') {
      const next = template(p.minutes, theme, p.lang);
      Atlas.chooseLanguage(p.lang);
      next.grade = p.grade;
      Object.assign(p, next);
    } else return;
    save('planner', p);
    render();
  }
  register('lesson', (arg) => {
    stop();
    state.planner ??= template();
    root.onclick = click;
    root.oninput = input;
    root.onchange = (e) => {
      if (e.target.files) importFile(e.target);
    };
    if (arg) {
      invite = arg.code;
      auth = session();
      if (auth?.code === invite && (arg.screen ? !auth.token : auth.token)) {
        mode = 'room';
        room = null;
      } else {
        mode = 'join';
        render();
        if (arg.screen) enter('read');
        return;
      }
    }
    render();
    if (mode === 'room') sync();
  });
  function route() {
    if (location.hash === '#lesson') return open('lesson');
    const m = location.hash.match(/^#(join|screen)-([A-F0-9]{8})$/);
    if (m) open('lesson', { screen: m[1] === 'screen', code: m[2] });
  }
  window.addEventListener('hashchange', route);
  route();
})(Atlas);
