(({ root, dlg, $, register, esc: h, t, button: b, link, addLabel, msg }) => {
  const entries = JSON.parse($('#passages').textContent);
  const actions = [
    'Түсіндір|Объясни|Explain',
    'Салыстыр|Сравни|Compare',
    'Дәлелде|Докажи|Prove',
    'Тексер|Проверь|Check',
    'Зертте|Исследуй|Explore',
    'Қысқаша|Кратко|Brief',
  ];
  const aliases = [
    'елорда астана ақмола алматы көш ауыс столиц перенос перенес акмол астан алма ата capital move relocation akmola almaty astana aqmola',
    'елорда столиц capital атау аталды ақмола астана переименован название акмол астан rename name akmola astana aqmola',
    'тәуелсіздік независим independence',
    'теңге валюта ақша тенге денежн валют tenge currency money',
    'бұұ оон united nations un',
    'дсұ вто wto trade сауда торгов',
    'конституция алғашқы первая first constitution',
    'конституция референдум referendum constitution',
    'ту елтаңба флаг герб flag emblem',
    'әнұран гимн anthem',
    'елорда астана атау астан столиц название astana capital нұрсұлтан нурсултан nursultan',
  ];
  const normalize = (s) =>
    s
      .toLowerCase()
      .normalize('NFC')
      .replace(/ё/g, 'е')
      .replace(/(н[ұу]р|nur)[ -](с[ұу]лтан|sultan)/g, '$1$2')
      .replace(/[әғқңөұүіһ]/g, (c) => 'агкноууих'['әғқңөұүіһ'.indexOf(c)]);
  const words = (s) => normalize(s).match(/[\p{L}\d]+/gu) || [];
  const index = entries.flatMap((e, id) => {
    const record = Course.records[id];
    if (record && e.date !== record.date) throw Error(e.date);
    const source = e.locator ? e.source : record.url;
    const url = e.locator ? e.url : record.url;
    const date = (e.locator || record?.source || '').match(/^(\d{2})\.(\d{2})\.(\d{4})/);
    const documentDate = date ? [date[3], date[2], date[1]].join('-') : null;
    const terms = new Set(
      words(
        [
          aliases[id],
          e.date,
          e.locator,
          ...Object.values(e.title),
          ...Object.values(e.text),
          record?.source,
        ].join(' '),
      ),
    );
    return ['kk', 'ru', 'en'].map((lang) => ({
      id,
      lang,
      event: e.event,
      date: e.date,
      title: e.title[lang],
      text: e.text[lang],
      source,
      documentDate,
      page: null,
      section: e.locator || record.source,
      url,
      rights: 'local-editorial-excerpt',
      primary: !!e.locator || url.includes('adilet.zan.kz') || url.includes('docs.un.org'),
      terms,
      keywords: new Set(words(aliases[id])),
    }));
  });
  const year = (d) => d.date.slice(0, 4);
  const insufficient =
    'Сенімді дерек жеткіліксіз. Құжаттағы оқиға мен күнді нақтылаңыз.|Надёжных данных недостаточно. Уточните событие и дату.|Insufficient evidence. Specify the event and date.';
  function retrievePassages(question, lang) {
    const terms = [...new Set(words(question))];
    const matches = (x, k) => x === k || (k.length >= 4 && x.startsWith(k));
    const ranked = index
      .filter((d) => d.lang === lang)
      .map((d) => {
        let score = 0,
          subject = false;
        for (const term of terms) {
          if ([...d.keywords].some((k) => matches(term, k))) {
            score += 6;
            subject = true;
          } else if (term.length >= 4 && d.terms.has(term)) score += term === year(d) ? 5 : 2;
        }
        return { d, score, subject };
      });
    const named = ranked.some((x) => x.subject);
    return ranked
      .filter((x) =>
        named ? x.subject : x.score >= 4 || terms.some((v) => /^\d{4}$/.test(v) && x.d.terms.has(v)),
      )
      .sort((a, b) => b.score - a.score || Number(b.d.primary) - Number(a.d.primary) || a.d.id - b.d.id)
      .map((x) => x.d)
      .filter((d, i, a) => a.findIndex((v) => v.text === d.text) === i)
      .slice(0, 5);
  }
  // Generators select and order evidence. Free-form factual text is never accepted.
  function composeAnswer({ question, passages, action }) {
    const order = [...passages];
    if ([1, 4].includes(action)) order.sort((a, b) => a.date.localeCompare(b.date));
    const years = words(question).filter((x) => /^\d{4}$/.test(x));
    const relocation = /перен|к[оө]ш|ауыс|mov|relocat/i.test(question);
    const rename = /переимен|атау|атал|renam/i.test(question);
    const focus = relocation
      ? order.find((d) => d.id === 0)
      : rename
        ? order.find((d) => d.id === 1)
        : order[0];
    const mismatch =
      years.length > 0 &&
      focus &&
      !years.includes(year(focus)) &&
      (relocation || rename || order.length === 1);
    if (focus && action !== 1 && action !== 4) order.unshift(...order.splice(order.indexOf(focus), 1));
    return {
      mismatch: mismatch ? focus.id : null,
      ids: order.slice(0, action === 5 ? 1 : action === 4 ? 5 : 3).map((d) => d.id),
    };
  }
  function validateCitations(answer, found) {
    return (
      Array.isArray(answer?.ids) &&
      answer.ids.length > 0 &&
      answer.ids.length === new Set(answer.ids).size &&
      answer.ids.every((id) => found.some((d) => d.id === id))
    );
  }
  let generator = composeAnswer;
  window.SourceAssistant = {
    retrievePassages,
    composeAnswer,
    validateCitations,
    useLocal(fn) {
      generator = fn;
    },
  };
  const notice =
    'Жергілікті шежіреден үзінділер. Түпнұсқамен мағыналық сәйкестігін тексеріңіз.|Цитаты из местной хроники. Сверьте смысл с оригиналом документа.|Excerpts from the local chronicle. Check the meaning against the original document.';
  const conflict =
    'Реквизиттер сәйкес емес. Түпнұсқаны тексеріңіз.|Реквизиты расходятся. Проверьте оригинал.|Document references disagree. Check the original.';
  function fragment(d) {
    const ref =
      d.id === 3
        ? '<p>' +
          t(conflict) +
          ' ' +
          link(d.url, d.section) +
          ' ↔ ' +
          link(Course.records[3].url, Course.records[3].source) +
          '</p>'
        : link(d.url, d.section);
    return (
      '<article tabindex="-1" id="fragment' +
      d.id +
      '"><h3>[' +
      (d.id + 1) +
      '] ' +
      h(d.title) +
      '</h3><blockquote>«' +
      h(d.text) +
      '»</blockquote>' +
      '<small>' +
      d.lang +
      ' · ' +
      h(d.source) +
      ' · ' +
      ref +
      '</small><div class="row"><a href="#' +
      d.event +
      '">' +
      d.date +
      '</a>' +
      b('highlight' + d.id, 'Рельеф|Рельеф|Relief') +
      b('keep' + d.id, addLabel) +
      (d.id < 10 ? b('test' + d.id, 'Тапсырма|Задание|Practice') : '') +
      '</div></article>'
    );
  }
  const guides = [
    'Оқиға мен құжат күнін ажыратыңыз.|Различайте дату документа и дату события.|Distinguish the document date from the event date.',
    'Не өзгерді? Күндерді салыстырыңыз.|Что изменилось? Сопоставьте даты.|What changed? Compare the dates.',
    'Дәлел ретінде мына үзіндіні тексеріңіз.|Сверьте тезис с доказательством.|Check the claim against this evidence.',
    'Сұрақтағы дерек үзіндіге сәйкес келе ме?|Подтверждает ли фрагмент предпосылку вопроса?|Does the passage support the question’s premise?',
    'Түпнұсқаны ашып, қорытындыға дәлел таңдаңыз.|Откройте первоисточник и выберите доказательство для вывода.|Open the original and select evidence for your conclusion.',
    'Негізгі оқиға|Главное событие|Key event',
  ];
  let query = '',
    action = 0,
    expanded = false,
    found = [],
    ticket = 0;
  async function search() {
    const current = ++ticket;
    const out = $('#evidence');
    found = retrievePassages(query, Atlas.lang);
    if (!found.length) {
      out.textContent = t(insufficient);
      return;
    }
    const input = {
      question: query,
      passages: found.map(({ id, date, title, text }) => ({ id, date, title, text })),
      action,
    };
    let answer = composeAnswer(input);
    if (expanded) {
      try {
        const result = await generator(structuredClone(input));
        if (!validateCitations(result, found)) throw Error();
        answer = result;
      } catch {
        expanded = false;
        $('#extended').checked = false;
        msg('Жергілікті үзінділер|Показаны автономные выдержки|Showing offline excerpts');
      }
    }
    if (ticket !== current || !out.isConnected) return;
    const selected = answer.ids.map((id) => found.find((d) => d.id === id));
    const unknown =
      /population|price|rate|cost|designer|населени|курс|цен[аыу]|стоимост|дизайн|халык|багам|канша|сколько|how many|how much|why|почему|неге/.test(
        normalize(query),
      );
    const ambiguous = /^(астана|акмола|astana|akmola|aqmola)$/.test(words(query).join(' '));
    const cite = (d) => b('cite' + d.id, '[' + (d.id + 1) + ']');
    let body = unknown || (action === 1 && found.length < 2) ? '<p>' + t(insufficient) + '</p>' : '';
    if (ambiguous)
      body +=
        '<p>' + t('Қай жыл немесе атау?|Какой год или название города?|Which year or city name?') + '</p>';
    if (answer.mismatch != null && found.some((d) => d.id === answer.mismatch))
      body +=
        '<p>' +
        t(
          'Сұрақтағы жыл расталмады.|Указанный год для этого события не подтверждается.|The stated year is unsupported for this event.',
        ) +
        cite(found.find((d) => d.id === answer.mismatch)) +
        '</p>';
    body += '<h3>' + t(guides[action]) + '</h3>';
    body += selected
      .map(
        (d) =>
          '<p>' +
          (expanded && d.documentDate && d.documentDate !== d.date
            ? t('Құжат|Документ|Document') + ' ' + d.documentDate + ' → ' + t('Оқиға|Событие|Event') + ' '
            : '') +
          d.date +
          ' · ' +
          h(expanded || action === 2 ? d.text : d.title) +
          ' ' +
          cite(d) +
          '</p>',
      )
      .join('');
    if (selected.length > 1 && (expanded || action === 1)) {
      const list = [...selected].sort((a, b) => a.date.localeCompare(b.date)),
        a = list[0],
        z = list.at(-1);
      body +=
        '<p>' +
        h(a.title) +
        ' ' +
        cite(a) +
        ' → ' +
        h(z.title) +
        ' ' +
        cite(z) +
        ' · ' +
        t('Күнтізбелік жылдар айырмасы|Разница календарных лет|Calendar year difference') +
        ' ' +
        (year(z) - year(a)) +
        '</p>';
    }
    if (found.length > 1) body += b('compare', actions[1] + ' ↗');
    out.innerHTML = body + '<small>' + t(notice) + '</small>' + found.map(fragment).join('');
  }
  register('assistant', (id) => {
    if (Number.isInteger(id)) {
      query = entries[id].date;
      action = 0;
    }
    root.innerHTML =
      '<form><label>' +
      t('Сұрақ|Вопрос|Question') +
      '<input id="query" type="text" autocomplete="off" maxlength="400" placeholder="Теңге · Ақмола · 1997" value="' +
      h(query) +
      '"></label>' +
      '<label><input id="extended" type="checkbox" ' +
      (expanded ? 'checked' : '') +
      '> ' +
      t('Толық жергілікті жауап|Развёрнутый локальный ответ|Extended local answer') +
      '</label>' +
      '<small>' +
      t(
        'Әдепкі режим — автономды үзінділер. Сұрақ сақталмайды, желіге жіберілмейді.|По умолчанию автономные выдержки. Вопрос не сохраняется и не отправляется по сети.|Offline excerpts by default. Questions stay on this device and are not logged.',
      ) +
      '</small>' +
      '<div class="row">' +
      actions.map((a, i) => b('ask' + i, a, i === action ? 'primary' : '')).join('') +
      '</div></form><section id="evidence" aria-live="polite"></section>';
    root.oninput = (e) => {
      if (e.target.id === 'query') query = e.target.value;
    };
    root.onchange = (e) => {
      if (e.target.id === 'extended') {
        expanded = e.target.checked;
        if (query) search();
      }
    };
    root.onsubmit = (e) => {
      e.preventDefault();
      search();
    };
    root.onclick = (e) => {
      const key = e.target.closest('button')?.dataset.do;
      if (!key) return;
      if (key === 'compare') {
        dlg.close();
        $('#cmp-a').value = year(found[0]);
        $('#cmp-b').value = year(found[1]);
        $('#cmp-b').dispatchEvent(new Event('change'));
        $('#cmp-t').scrollIntoView();
        $('#cmp-a').focus({ preventScroll: true });
        return;
      }
      const [, op, n] = key.match(/^(\D+)(\d+)$/) || [];
      if (op === 'ask') {
        action = +n;
        for (const el of root.querySelectorAll('form button'))
          el.classList.toggle('primary', el.dataset.do === key);
        return search();
      }
      const d = found.find((v) => v.id === +n);
      if (!d) return;
      if (op === 'cite') return $('#fragment' + n).focus();
      if (op === 'keep')
        return Atlas.add({ id: d.event, kind: 'source', title: d.text, url: d.url, section: d.section });
      if (op === 'highlight') {
        dlg.close();
        $('#relief-event').value = d.event;
        $('#relief-event').dispatchEvent(new Event('change'));
        $('.hero__fig').scrollIntoView();
      }
      if (op === 'test') {
        dlg.close();
        window.studyEntry('sourceTask', d.id, Atlas.lang);
      }
    };
    if (query) search();
  });
  function route() {
    if (['#lesson', '#assistant'].includes(location.hash)) Atlas.open(location.hash.slice(1));
  }
  window.addEventListener('hashchange', route);
  route();
  dlg.addEventListener('close', () => {
    query = '';
    found = [];
    ticket++;
  });
})(Atlas);
