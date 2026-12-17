(({ root, $, register, t, esc: h, button: b, link, byId, state, save, options, open, msg, addLabel }) => {
  const docs = [
    [
      '1997-12-10',
      '№3700 §1',
      '10.12.1997 бастап Ақмола — астана.|С 10.12.1997 столица — Акмола.|Akmola is the capital from 10 Dec 1997.',
      'https://adilet.zan.kz/rus/docs/U970003700_',
    ],
    [
      '1998-05-06',
      '№3941 §1',
      'Ақмола атауы Астана болып өзгертілді.|Акмола переименована в Астану.|Akmola was renamed Astana.',
      'https://adilet.zan.kz/rus/docs/U980003941_',
    ],
    [
      '1992-03-02',
      'UN · Kazakhstan',
      'Қазақстан БҰҰ-ға қабылданды.|Казахстан принят в ООН.|Kazakhstan joined the UN.',
    ],
    [
      '2015-11-30',
      'WTO · Kazakhstan',
      'Қазақстан ДСҰ мүшесі болды.|Казахстан стал членом ВТО.|Kazakhstan became a WTO member.',
    ],
    [
      '2016-06-28',
      'UN News',
      'Қазақстан БҰҰ Қауіпсіздік Кеңесіне сайланды.|Казахстан избрали в Совет Безопасности ООН.|Kazakhstan was elected to the UN Security Council.',
    ],
    [
      '1991-12-16',
      '№1007-XII · 1',
      'Мемлекеттік тәуелсіздік жарияланды.|Провозглашена государственная независимость.|State independence was declared.',
    ],
    [
      '1995-08-30',
      'Конституция',
      'Конституция референдумда қабылданды.|Конституция принята на референдуме.|The Constitution was adopted by referendum.',
    ],
  ].map(([date, section, text, url], i) => ({
    id: 'doc' + i,
    date,
    section,
    text,
    url: url || byId('e-' + date).url,
  }));
  Atlas.docs = docs;
  const verdicts = [
    'Дұрыс|Верно|True',
    'Қате|Неверно|False',
    'Жартылай дұрыс|Частично верно|Partly true',
    'Дерек жеткіліксіз|Недостаточно данных|Insufficient evidence',
  ];
  const cases = [
    [
      '1998 жылы астананы Алматыдан Астанаға көшірді.|В 1998 году столицу перенесли из Алматы в Астану.|In 1998 the capital moved from Almaty to Astana.',
      1,
      [[0, 1]],
      [0, 1, 3],
      '1997 — Ақмола астана болды. 1998 — атауы өзгерді.|В декабре 1997 столицей стала Акмола. В мае 1998 изменилось название.|Akmola became capital in December 1997. Its name changed in May 1998.',
    ],
    [
      'БҰҰ-ға 1992 жылы кірдік.|В ООН вступили в 1992 году.|Kazakhstan joined the UN in 1992.',
      0,
      [[2]],
      [2, 4],
      'Қабылдау күнін қараңыз: 02.03.1992.|Смотрите дату приёма 02.03.1992.|Admission was on 2 March 1992.',
    ],
    [
      'Атау өзгерісі барлық тұрғынға ұнады.|Переименование понравилось всем жителям.|Every resident liked the new name.',
      3,
      [[1]],
      [1, 6],
      'Жарлық пікірді өлшемейді. Сауалнама қажет.|Указ устанавливает имя, но не измеряет мнения. Нужен опрос.|A decree establishes a name. Public opinion needs survey evidence.',
    ],
    [
      '1991 жылы Қазақстан ДСҰ мүшесі еді.|В 1991 Казахстан уже состоял в ВТО.|Kazakhstan was already in the WTO in 1991.',
      1,
      [[3]],
      [3, 5],
      'Мүшелік тек 2015 жылдан.|Членство началось только в 2015 году.|Membership began only in 2015.',
    ],
    [
      '① Тәуелсіздік 1991 жылы жарияланды. ② 1995 жылғы Конституция одан бұрын қабылданды.|① Независимость провозгласили в 1991. ② Конституцию 1995 года приняли ещё раньше.|① Independence was declared in 1991. ② The 1995 Constitution was adopted earlier.',
      2,
      [[5, 6]],
      [5, 0, 6],
      '① Иә. ② Жоқ, 1991 → 1995.|① Да. ② Нет, 1991 → 1995.|① Yes. ② No, 1991 → 1995.',
    ],
    [
      'Қазақстан 2010 жылдан кейін халықаралық ұйым жұмысына жаңа мәртебеде қосылды.|После 2010 Казахстан получил новую роль в международной организации.|After 2010 Kazakhstan gained a new role in an international organization.',
      0,
      [[3], [4], [3, 4]],
      [2, 3, 4],
      '2015 — ДСҰ мүшесі немесе 2016 — Кеңеске сайлау.|Подходит вступление в ВТО в 2015 или избрание в Совет в 2016.|Either WTO accession in 2015 or Council election in 2016 suffices.',
    ],
    [
      'Қауіпсіздік Кеңесіне сайлау ДСҰ-ға кіруден бұрын өтті.|Избрание в Совет Безопасности предшествовало вступлению в ВТО.|Council election preceded WTO membership.',
      1,
      [[3, 4]],
      [2, 4, 3],
      '2015 → 2016. Мүшелік бұрын басталды.|2015 → 2016. Сначала было вступление.|2015 → 2016. Membership came first.',
    ],
  ];
  Atlas.cases = cases;
  const score = (i, v, ids) => ({
    verdict: cases[i][1] === v,
    evidence: cases[i][2].some((set) => ids.length === set.length && set.every((n) => ids.includes(n))),
  });
  Atlas.score = score;
  let i = 0,
    answer = {},
    result = null;
  const lesson = () => state.lesson || [];
  Atlas.lessonCases = (target) => {
    const ids = lesson();
    target.innerHTML =
      '<p>' +
      t(
        'Осы құрылғыдағы сабақ. Істерді ретімен таңдаңыз.|Локальный урок. Выберите дела в порядке прохождения.|Local lesson. Select cases in teaching order.',
      ) +
      '</p>' +
      cases
        .map(
          ([q], j) =>
            '<article>' +
            h(t(q)) +
            ' ' +
            b('toggle' + j, ids.includes(j) ? '− ' + (ids.indexOf(j) + 1) : '+ ' + (j + 1)) +
            '</article>',
        )
        .join('') +
      ids.map((id, j) => b('run' + id, j + 1 + ' → ' + (id + 1))).join(' ');
    target.onclick = (e) => {
      e.stopPropagation();
      const k = e.target.dataset.do;
      if (!k) return;
      if (k.startsWith('run')) open('detective', +k.slice(3));
      else {
        const id = +k.slice(6);
        save('lesson', ids.includes(id) ? ids.filter((n) => n !== id) : [...ids, id]);
        open('lesson');
      }
    };
  };
  register('detective', (arg) => {
    if (Number.isInteger(arg)) {
      i = arg;
      answer = {};
      result = null;
    }
    function show() {
      const [q, v, sets, available, reason] = cases[i],
        history = state.knowledge || [];
      const doc = (n) => {
        const d = docs[n];
        return (
          '<article><label><input type="checkbox" value="' +
          n +
          '" name="proof" ' +
          (answer[n] ? 'checked' : '') +
          ' ' +
          (result ? 'disabled' : '') +
          '> ' +
          d.date +
          ' · ' +
          h(t(d.text)) +
          '</label>' +
          link(d.url, d.section) +
          ' ' +
          b('doc' + n, addLabel) +
          '</article>'
        );
      };
      root.innerHTML =
        '<div class="row">' +
        cases.map((_, j) => b('case' + j, String(j + 1), i === j ? 'primary' : '')).join(' ') +
        '</div><h3>' +
        h(t(q)) +
        '</h3><small>' +
        t('Құжаттардың қысқаша мазмұны|Пересказы документов|Document summaries') +
        '</small>' +
        available.map(doc).join('') +
        (result
          ? '<section class="panel" role="status"><p>' +
            t('Үкім|Вердикт|Verdict') +
            ' ' +
            (result.verdict ? '✓' : '×') +
            ' · ' +
            t('Дәлелдер|Фрагменты|Evidence') +
            ' ' +
            (result.evidence ? '✓' : '×') +
            '</p><p>' +
            t(verdicts[v]) +
            ' · ' +
            t(reason) +
            '</p>' +
            sets.map((s) => s.map((n) => link(docs[n].url, docs[n].section)).join(' + ')).join(' / ') +
            '<p class="prose">' +
            h(answer.note) +
            '</p><label>' +
            t(
              'Өзін бағалау: дәлелді қорытындымен байланыстырдым ба?|Самооценка связи доказательства с выводом|Self-assessment of evidence and reasoning',
            ) +
            '<select id="rubric">' +
            options(
              [
                '—',
                'Тек жауап|Только ответ|Claim alone',
                'Дерек аталды|Источник указан|Source identified',
                'Дерек қалай дәлелдейтінін түсіндірдім|Объяснил, как источник доказывает вывод|Explained how evidence supports the conclusion',
              ].map((x, j) => [j, t(x)]),
              result.rubric,
            ) +
            '</select></label>' +
            b('again', 'Қайталау|Повторить|Retry') +
            '</section>'
          : '<fieldset><legend>' +
            t('Үкім|Вердикт|Verdict') +
            '</legend>' +
            verdicts
              .map(
                (x, j) =>
                  '<label><input type="radio" name="verdict" value="' +
                  j +
                  '" ' +
                  (answer.v === j ? 'checked' : '') +
                  '> ' +
                  t(x) +
                  '</label>',
              )
              .join('') +
            '</fieldset><label>' +
            t(
              i
                ? 'Дәлел мен қорытындыны байланыстыр|Обоснуйте вывод по документам|Explain how the evidence supports your conclusion'
                : 'Сөйлемді түзетіп, екі күнді түсіндір|Перепишите утверждение верно и объясните обе даты|Correct the statement and explain both dates',
            ) +
            '<textarea>' +
            h(answer.note) +
            '</textarea></label>' +
            b('check', 'Тексеру|Проверить|Check', 'primary') +
            ' ' +
            b('skip', 'Өткізу|Пропустить|Skip')) +
        '<div class="row">' +
        b('lessonAdd', 'Сабаққа|В урок|Add to lesson') +
        '</div><details><summary>' +
        t('Білім картасы|Карта знаний|Knowledge map') +
        ' · ' +
        history.length +
        '</summary>' +
        history
          .slice()
          .reverse()
          .map(
            (r) =>
              '<p>№' +
              (r.case + 1) +
              ' · ' +
              r.time.slice(0, 10) +
              ' · ' +
              (r.skip
                ? '—'
                : (r.verdict ? '✓' : '×') +
                  ' / ' +
                  (r.evidence ? '✓' : '×') +
                  ' · ' +
                  r.rubric +
                  '/3 → ' +
                  r.review.slice(0, 10)) +
              '</p>',
          )
          .join('') +
        '</details>';
      root.oninput = (e) => {
        const f = e.target;
        if (f.name === 'proof') answer[f.value] = f.checked;
        if (f.name === 'verdict') answer.v = +f.value;
        if (f.tagName === 'TEXTAREA') answer.note = f.value;
        if (f.id === 'rubric') {
          result.rubric = +f.value;
          save('knowledge', history);
          show();
        }
      };
      root.onclick = (e) => {
        const k = e.target.dataset.do;
        if (!k) return;
        if (k.startsWith('doc')) {
          const d = docs[+k.slice(3)];
          return Atlas.add({ kind: 'source', id: d.id, title: t(d.text), url: d.url, section: d.section });
        }
        if (k === 'lessonAdd') {
          if (!lesson().includes(i)) save('lesson', [...lesson(), i]);
          return open('lesson');
        }
        if (k === 'skip' || k === 'check') {
          const ids = available.filter((n) => answer[n]);
          if (k === 'check' && (answer.v == null || !ids.length || !answer.note?.trim()))
            return msg(
              'Үкім, дәлел және түсініктеме қажет|Нужны вердикт, доказательство и объяснение|Provide a verdict, evidence and reasoning',
            );
          const s = score(i, answer.v, ids),
            days =
              s.verdict && s.evidence
                ? history.some((r) => r.case === i && r.verdict && r.evidence)
                  ? 7
                  : 3
                : 1;
          result = {
            case: i,
            version: 1,
            profile: 'local',
            time: new Date().toISOString(),
            review: new Date(Date.now() + days * 86400000).toISOString(),
            skip: k === 'skip',
            ...s,
            ids,
            choice: answer.v,
            note: answer.note,
            rubric: 0,
          };
          save('knowledge', [...history, result]);
        }
        if (k === 'skip' || k === 'again' || k.startsWith('case')) {
          i = k === 'again' ? i : k === 'skip' ? (i + 1) % cases.length : +k.slice(4);
          answer = {};
          result = null;
        }
        msg('');
        show();
        if (result) $('[role=status]', root).scrollIntoView({ block: 'nearest' });
      };
    }
    show();
  });
})(Atlas);
