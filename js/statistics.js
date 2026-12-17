(({ register, root, $, t, button: b, link, options, download, addLabel, esc }) => {
  const meta = [
    [
      'Халық саны|Население|Population',
      'адам|чел.|people',
      'Жыл ортасындағы баға|Оценка на середину года|Midyear estimate',
      'SP.POP.TOTL',
    ],
    [
      'Әйелдердің өмір сүру ұзақтығы|Продолжительность жизни женщин|Female life expectancy',
      'жыл|лет|years',
      'Туған кездегі күтілетін жас, БҰҰ бағасы|Ожидаемая при рождении, оценка ООН|At birth, UN estimate',
      'UN WPP',
    ],
    [
      'Қала халқы|Городское население|Urban population',
      '%',
      'Ұлттық анықтама бойынша қала тұрғындарының үлесі|Доля горожан по национальному определению|Share classified as urban nationally',
      'SP.URB.TOTL.IN.ZS',
    ],
    [
      'Интернет|Интернет|Internet',
      '%',
      'Соңғы үш айдағы пайдаланушылар үлесі|Доля пользователей за последние три месяца|Share using the internet in the last three months',
      'IT.NET.USER.ZS',
    ],
    [
      'Мектептен тыс балалар|Дети вне школы|Out of school',
      'бала|детей|children',
      'Бастауыш жастағы, бастауыш не орта мектепке тіркелмегендер|Дети младшего школьного возраста вне начальной и средней школы|Primary age children outside primary and secondary education',
      'UNESCO',
    ],
    [
      'Жан басына ЖІӨ|ВВП на душу|GDP per capita',
      'PPP $',
      'Сатып алу қабілеті бойынша тұрақты халықаралық доллар, Gapminder метадерегі (2015)|Постоянные международные доллары по ППС, метаданные Gapminder (2015)|Constant international dollars at PPP, Gapminder metadata (2015)',
      'NY.GDP.PCAP.PP.KD',
    ],
    [
      'Қатты жабынды жолдар|Дороги с покрытием|Paved roads',
      '%',
      'Жол желісінің жалпы ұзындығындағы үлес|Доля общей длины дорожной сети|Share of total road length',
      'IS.ROD.PAVE.ZS',
    ],
    [
      'Электр тұтыну|Электропотребление|Electricity use',
      'кВт·сағ|кВт·ч|kWh',
      'Шығындар мен станция қажеті шегерілген өндіріс, адамға|Выработка за вычетом потерь и нужд станций на человека|Output net of losses and plant use, per capita',
      'EG.USE.ELEC.KH.PC',
    ],
  ];
  let i = 0,
    a = 1991,
    z = 2024;
  function diff(x, y, compatible = true) {
    if (!compatible || ![x, y].every(Number.isFinite)) return null;
    return { absolute: y - x, relative: x > 0 ? ((y - x) / x) * 100 : null };
  }
  Atlas.diff = diff;
  function chart(i, a, z) {
    const s = series[i],
      v = s.values,
      [name, unit] = meta[i].map(t);
    const c = document.createElement('canvas');
    c.width = 1100;
    c.height = 550;
    const g = c.getContext('2d'),
      max = Math.max(...Object.values(v)),
      X = (y) => 90 + (y - 1991) * 27,
      Y = (n) => 370 - (n / max) * 245;
    g.fillStyle = '#fffaf0';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#0a3d57';
    g.font = 'bold 31px sans-serif';
    g.fillText('KAZ · ' + name + ' · ' + unit, 32, 48, 1030);
    g.font = '24px sans-serif';
    g.fillText('A   ' + a + '   ' + (v[a] ?? '—') + '      B   ' + z + '   ' + (v[z] ?? '—'), 32, 90);
    g.lineWidth = 1;
    g.strokeStyle = '#9cb4bd';
    g.font = '18px sans-serif';
    for (let j = 0; j <= 4; j++) {
      const value = (max * j) / 4;
      g.beginPath();
      g.moveTo(88, Y(value));
      g.lineTo(1035, Y(value));
      g.stroke();
      g.fillText(Number(value.toPrecision(4)).toString(), 3, Y(value) + 4, 80);
    }
    g.lineWidth = 4;
    g.font = '24px sans-serif';
    for (let y = 1991; y <= 2026; y++) {
      const x = X(y),
        h = Y(v[y]);
      g.strokeStyle = '#00738b';
      g.fillStyle = '#0a3d57';
      if ((y - 1991) % 5 === 0) g.fillText(y, x - 30, 409);
      if (v[y] != null) {
        if (v[y - 1] != null) {
          g.beginPath();
          g.moveTo(X(y - 1), Y(v[y - 1]));
          g.lineTo(x, h);
          g.stroke();
        }
        g.beginPath();
        g.arc(x, h, 5, 0, 7);
        g.fill();
      }
      if (y == a || y == z) {
        g.strokeStyle = y == a ? '#965100' : '#76265a';
        g.strokeRect(x - 7, 112, 14, 265);
      }
    }
    g.fillText('max · ' + max, 30, 450);
    g.fillText(
      (i ? 'Gapminder · ' : 'World Bank · ') + meta[i][3] + ' · ' + s.version.slice(0, 10),
      30,
      500,
      1030,
    );
    return c;
  }
  Atlas.chart = (id, a, z) =>
    chart(
      series.findIndex((s) => s.id === id),
      a,
      z,
    ).toDataURL();
  register('statistics', () => {
    function show() {
      const s = series[i],
        v = s.values,
        [name, unit, method, code] = meta[i].map(t),
        d = diff(v[a], v[z]);
      const years = Array.from({ length: 36 }, (_, j) => [
        1991 + j,
        String(1991 + j) + (v[1991 + j] == null ? ' —' : ''),
      ]);
      const signed = (n) =>
        new Intl.NumberFormat(Atlas.lang, { maximumFractionDigits: 7, signDisplay: 'exceptZero' }).format(n);
      const changes = d
        ? signed(d.absolute) +
          ' ' +
          (unit === '%' ? t('п.т.|п.п.|pp') : unit) +
          ' · ' +
          (d.relative == null
            ? t('База оң емес|База не положительна|Non-positive base')
            : signed(d.relative) + '%')
        : t('Дерек жоқ|Нет значения|Missing value');
      const caption = name + ' · ' + a + ' → ' + z + ' · ' + changes;
      root.innerHTML =
        '<select aria-label="' +
        t('Көрсеткіш|Показатель|Indicator') +
        '">' +
        options(
          meta.map((m, j) => [j, t(m[0])]),
          i,
        ) +
        '</select><p>KAZ · ' +
        method +
        ' (' +
        unit +
        ')</p><div class="row"><label>A<select id="a">' +
        options(years, a) +
        '</select></label>' +
        b('swap', 'A ⇄ B') +
        '<label>B<select id="z">' +
        options(years, z) +
        '</select></label></div><div id="plot"></div><table><thead><tr><th>A · ' +
        a +
        '</th><th>B · ' +
        z +
        '</th><th>B − A</th></tr></thead><tbody><tr><td>' +
        (v[a] ?? '—') +
        '</td><td>' +
        (v[z] ?? '—') +
        '</td><td>' +
        changes +
        '</td></tr></tbody></table><p>' +
        link(s.url, (i ? 'Gapminder · ' : '') + (code.includes('.') ? 'World Bank · ' : '') + code) +
        ' · ' +
        s.version.slice(0, 10) +
        ' · ' +
        (i ? '2026-05-07' : '2026-12-12') +
        '</p><small>' +
        t(
          '— Жинақта жоқ. Алдын ала мәртебе, әдіс пен шекара өзгерістері көрсетілмеген. Деректер қайта қаралуы мүмкін.|— В выгрузке нет значения. Предварительный статус, изменения методики и границ не указаны. Возможны пересмотры.|— Absent in snapshot. Preliminary status and changes in boundaries or methods unspecified. Subject to revision.',
        ) +
        '</small><div class="row">' +
        b('csv', 'CSV') +
        b('png', 'PNG') +
        b('add', addLabel) +
        '</div><details><summary>' +
        t('Барлық жылдар|Все годы|All years') +
        '</summary><table>' +
        years.map(([y]) => '<tr><th>' + y + '</th><td>' + (v[y] ?? '—') + ' ' + unit + '</td></tr>').join('') +
        '</table></details>';
      const c = chart(i, a, z);
      if (code.includes('.')) {
        const a = document.createElement('a');
        a.href = 'https://data.worldbank.org/indicator/' + code + '?locations=KZ';
        a.textContent = ' World Bank · ' + code;
        a.target = '_blank';
        a.rel = 'noreferrer';
        $('small', root).before(a);
      }
      c.setAttribute('aria-label', caption);
      $('#plot').append(c);
      root.onchange = (e) => {
        if (e.target.id === 'a') a = +e.target.value;
        else if (e.target.id === 'z') z = +e.target.value;
        else {
          i = +e.target.value;
          const ys = Object.keys(series[i].values);
          a = +ys[0];
          z = +ys.at(-1);
        }
        show();
        $(e.target.id ? '#' + e.target.id : 'select', root).focus();
      };
      root.onclick = (e) => {
        switch (e.target.dataset.do) {
          case 'swap':
            [a, z] = [z, a];
            show();
            break;
          case 'csv':
            download(
              s.id + '.csv',
              '\ufeffyear,value,unit,indicator,version,source,A,B,difference,relative_percent\r\n' +
                years
                  .map(([y]) =>
                    [y, v[y], unit, s.id, s.version, s.url, a, z, d?.absolute, d?.relative].join(','),
                  )
                  .join('\r\n'),
              'text/csv;charset=utf-8',
            );
            break;
          case 'png':
            c.toBlob((blob) => download(s.id + '.png', blob, 'image/png'));
            break;
          case 'add':
            Atlas.add({
              id: s.id,
              kind: 'chart',
              title: caption,
              url: s.url,
              version: s.version,
              a,
              z,
              image: c.toDataURL(),
            });
        }
      };
    }
    show();
  });
})(Atlas);
