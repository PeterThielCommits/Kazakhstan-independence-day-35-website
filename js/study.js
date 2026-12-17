(function(){
  'use strict';
  const {records,topics,questions,day,progress,pick,intervals}=Course;
  const $=s=>document.querySelector(s);
  const root=$('#study'), start=$('#study-start');
  const languages=['kk','ru','en'];
  let lang=0, profile=1, db, busy=false, state, timer;
  const t=x=>x.split('|')[lang] ?? x;
  const escapeText=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const button=(action,label,value='',cls='')=>`<button type="button" class="${cls}" data-do="${action}" data-value="${value}">${t(label)}</button>`;
  const go=(page,label,cls='')=>button('page',label,page,cls);
  const next=label=>go(state.page+1,label,'primary');
  const pair=()=>records.slice(state.skill*2,state.skill*2+2);
  const initial=()=>({version:1,rev:0,log:[],page:0,skill:0,q:0,hint:false,year:1997,other:1998,region:0,tilt:false,layer:true,compare:true,caseDraft:{refs:[],note:'',verdict:-1},zoom:1,x:0,y:0});
  const pages=['Диагностика|Диагностика|Diagnostic','Білім картасы|Карта знаний|Knowledge','Жер бедері|Рельеф|Relief','Уақыт картасы|Карта времени|Time map','Құжаттар|Документы|Documents','Байланыстар|Связи|Connections','Тарих детективі|Детектив|Detective','Қайталау|Повторение|Review'];
  const skip='Өткізу|Пропустить|Skip',check='Тексеру|Проверить|Check',reset='Қалпына келтіру|Сбросить|Reset';
  const due='Келесі қайталау|Следующее повторение|Next review';
  const right='Дұрыс|Верно|Correct',wrong='Қате|Неверно|Incorrect';
  const names=['Алматы|Алматы|Almaty','Ақмола|Акмола|Akmola','Астана|Астана|Astana','Нұр-Сұлтан|Нур-Султан|Nur-Sultan'];
  // The year slider displays names as of 31 December.
  const city=y=>t(y===1991?'Целиноград|Целиноград|Tselinograd':names[y<1998?1:y>=2019&&y<2022?3:2]);
  const labels=['○ Дерек жоқ|○ Нет наблюдений|○ No observations','? Қате|? Ошибка|? Error','◠ Бекіту|◠ Закрепление|◠ Practising','✓ Меңгерілді|✓ Освоено|✓ Mastered'];
  const status=s=>s.master?3:s.error?1:s.seen?2:0;
  const describe=r=>`<b>${r.date} · ${t(r.title)}</b><p>${t(r.text)}</p>`;
  const explain=()=>pair().map(describe).join('');
  function selectSkill(k){
    delete state.from;delete state.to;
    state.skill=k;
    [state.year,state.other]=pair().map(r=>r.year);
    state.region=0;
    state.compare=true;
    state.caseDraft=initial().caseDraft;
  }
  function attempt(id,choice,extra={}){
    const now=new Date(),today=day(now),s=progress(state.log).skills[state.skill];
    const hint=id<10 && state.hint,ok=id>=10?extra.ok:questions[id].answer===choice;
    const a={id,skill:state.skill,version:1,time:now.toISOString(),day:today,choice,hint,ok,skip:choice<0,...extra};
    a.next=a.skip||hint?s.due:ok&&s.stage&&today<s.due?s.due:day(now,intervals[ok?Math.min(s.stage,2):0]);
    state.log.push(a);
    state.hint=false;
    return state.log.length-1;
  }
  function ask(id){
    state.q=id;
    state.hint=false;
    state.feedback=null;
    selectSkill(id>>1);
  }
  function question(){
    const q=questions[state.q],a=state.log[state.feedback];
    const label=o=>typeof o==='number'?t(records[o].title):o;
    if(a) return `<h3>${t(q.prompt)}</h3><p class="result" role="status">${t(a.skip?skip:a.ok?right:wrong)} ${a.skip?'':label(q.options[a.choice])}</p>
      ${a.skip?'':explain()}${a.next?`<p><strong>${t(due)} · ${a.next}</strong></p>`:''}
      ${a.hint?t('Көмекпен жауап сатыны көтермейді.|Подсказка не повышает ступень.|Hints do not increase your level.') : ''}
      <div class="row">${!a.ok&&!a.skip?go(1,pages[1]):''}${button('continue',state.page===7?pages[1]:'Жалғастыру|Продолжить|Continue','','primary')}</div>`;
    const s=progress(state.log).skills[q.skill];
    const reason=s.due<=day()?'Мерзімі келді|Пора повторить|Due today':s.error?'Қатені түзету|Работа над ошибкой|Correct a mistake':!s.seen?'Жаңа тақырып|Новая тема|New topic':'Жаттығу|Практика|Practice';
    return `<p>${t(reason)} · ${t(topics[q.skill])}</p><h3>${t(q.prompt)}</h3>
      <div class="row">${q.options.map((o,i)=>button('answer',label(o),i,'answer')).join('')}</div>
      ${state.hint?describe(records[q.skill*2+(q.id%2)]):button('hint','Көмек|Подсказка|Hint')} ${button('skip',skip)}`;
  }
  function knowledge(){
    const {skills,latest}=progress(state.log);
    const count=skills.filter(s=>s.seen).length;
    const score=[...latest.values()].filter(Boolean).length;
    const q=pick(state.log);
    const errors=skills.filter(s=>s.error).length;
    return `<p>${t('Қамту|Охват|Coverage')} <b>${count||'—'}/5</b> · ${t('Соңғы дербес жауаптар|Последние самостоятельные ответы|Latest unaided answers')} <b>${latest.size?score:'—'}/${latest.size}</b></p>
      ${skills.map((s,i)=>`<div class="skill"><button data-do="skill" data-value="${i}" aria-pressed="${i===state.skill}">${t(topics[i])}</button><span class="level${status(s)}">${t(labels[status(s)])}</span> ${s.due||''}</div>`).join('')}
      <p>${t('Меңгеру үшін екі түрлі сұраққа және кейінгі тексеруге дұрыс жауап бер. Аралықтар: 1, 3, 7 күн.|Для освоения нужны две разные формулировки и успешная отложенная проверка. Интервалы в днях — 1, 3, 7.|Mastery requires two different questions and a successful delayed review. Intervals in days are 1, 3, 7.')}</p>
      ${next(pages[2]+'')} ${button('today','Бүгін|Сегодня|Today')} · ${t(topics[q.skill])}
      <details><summary>${t('Мұғалімге · жергілікті нәтиже|Учителю · локальный результат|Teacher · local result')}</summary>
      <p>${score}/${latest.size} · ${t('Қате бар тақырыптар|Темы с ошибками|Topics with errors')} — ${errors}</p>
      ${skills.map((s,i)=>s.error?t(topics[i]):'').filter(Boolean).join(', ')}</details>`;
  }
  function relief(){
    const s=progress(state.log).skills[state.skill];
    const points=pair().map((r,i)=>{
      const c=$('.relief__stations').children[r.year-1991];
      return `<span style="left:${c.cx.baseVal.value/8}%;top:${c.cy.baseVal.value/5}%" class="pin level${status(s)}"><b>${state.layer?t(labels[status(s)])[0]:''} ${r.year}</b></span>`;
    });
    return `<div class="study-terrain"><img src="assets/relief.svg" alt="">${points.join('')}</div>
      <label><input type="checkbox" data-field="layer" ${state.layer?'checked':''}> ${t(pages[1])}</label> · <a href="#stage">3D ↑</a>
      <p>${labels.map(t).join(' · ')} · ★ ${t('Кезең аяқталды|Период завершён|Period completed')}</p>
      ${explain()}${next(pages[3])}`;
  }
  const geo=window.kzGeometry || {coordinates:[]};
  const project=([lon,lat])=>[+(20+(lon-46)*12).toFixed(2),+(24+(56-lat)*18).toFixed(2)];
  const outline=(geo.type==='Polygon'?[geo.coordinates]:geo.coordinates).flat().map(r=>'M'+r.map(project).join('L')+'Z').join('');
  function map(y){
    const isLocal=r=>r.id<2;
    const events=records.filter(r=>r.year===y && (!state.region||isLocal(r)&&(state.region===2||r.id===0)));
    const al=project([76.89,43.24]),ak=project([71.43,51.13]);
    const marker=(p,label)=>`<g transform="translate(${p})"><circle r="6" fill="#fec50c" stroke="#10273c"/><text y="-12" x="${p===al?6:0}" text-anchor="${p===al?'start':'middle'}">${label}</text></g>`;
    return `<article><h3>${y}</h3>${outline?'':t('Карта пакетін жүктеңіз|Загрузите пакет карты|Download the map package')}<svg class="geo ${state.tilt?'tilt':''}" viewBox="0 0 560 344" aria-hidden="true">
      <g transform="translate(${280+state.x} ${172+state.y}) scale(${state.zoom}) translate(-280 -172)">
      <path fill-rule="evenodd" d="${outline}" stroke="#00667f" fill="${events.some(r=>!isLocal(r))?'#fed96a':'#cdeede'}"/>
      ${events.includes(records[0])?`<path d="M${al} L${ak} l-4 17 14 -5 -10 -12" stroke="#0a3d57" stroke-width="4" fill="#0a3d57"/>`:''}
      ${marker(al,t(names[0]))}${marker(ak,city(y))}</g></svg>
      <p class="map-caption">${events.includes(records[0])?t(names[0])+' → ':''}${city(y)} · ${events.length}</p>
      ${events.length?events.map(r=>`<details><summary>${r.date} · ${t(r.title)}</summary>${describe(r)}${button('doc',pages[4],r.id)}</details>`).join(''):t('Курста жазба жоқ|В курсе нет записей|No course entries')}
      </article>`;
  }
  function timeMap(){
    const regionEvents=records.filter(r=>state.region===1?r.id===0:r.id<2);
    const yearInput=(key)=>`<input type="number" aria-label="${key==='year'?'A':'B'}" min="1991" max="2026" data-field="${key}" value="${state[key]}">`;
    return `<div class="row"><select data-field="region" aria-label="${t(pages[3])}">${['Қазақстан|Казахстан|Kazakhstan',names[0],city(state.year)].map((n,i)=>`<option value="${i}" ${state.region===i?'selected':''}>${t(n)}</option>`).join('')}</select>
      <label><input type="checkbox" data-field="compare" ${state.compare?'checked':''}> ${t('Екі жыл|Два года|Two years')}</label>
      <label><input type="checkbox" data-field="tilt" ${state.tilt?'checked':''}> 3D</label></div>
      <input type="range" min="1991" max="2026" value="${state.year}" aria-label="1991–2026" data-field="year">
      <div class="row">${yearInput('year')}${state.compare?yearInput('other')+button('swap','⇄'):''}
      ${button('play',timer?'Ⅱ':'▶')} ${button('minus','−')} ${button('plus','+')} ${button('home',reset)}</div>
      ${state.zoom>1?`<div class="row">${button('left','←')}${button('right','→')}${button('up','↑')}${button('down','↓')}</div>`:''}
      <div class="maps ${state.compare?'double':''}">${map(state.year)}${state.compare?map(state.other):''}</div>
      ${state.region?`<details><summary>${state.region===1?t(names[0]):city(state.year)} · ${t('Курстағы оқиғалар|События курса|Course events')} (${regionEvents.length})</summary>
        ${regionEvents.map(r=>`<p>${button('year',r.date,r.year)} ${t(r.title)} · ${source(r)}</p>`).join('')}</details>`:''}
      <small>Natural Earth 5.1.2 · 1:110m · WGS84 · ${t('Қазіргі сұлба (2022), тарихи шекара емес. Жыл соңындағы атаулар.|Современный контур (2022), исторические границы недоступны. Названия на конец года.|Modern outline (2022), historical borders unavailable. Year-end names.')}</small>
      <p>${next(pages[4])}</p>`;
  }
  const source=r=>{
    const url=lang===0?r.url.replace('/rus/docs/','/kaz/docs/'):r.url;
    const documentLanguage=url.includes('/rus/docs/')?' (RU)':'';
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${r.source}${documentLanguage} ↗</a>`;
  };
  function documents(){
    const reader=lang===0?'':languages[lang]+'.html';
    return `<p>${t('Қысқаша мазмұн · түпнұсқаға өту үшін желі қажет|Краткое изложение · для перехода к оригиналу нужна сеть|Local summaries · opening originals requires a connection')}</p>
      <div class="cards">${pair().map(r=>`<article>${describe(r)}${r.documentTitle?`<p>${t(r.documentTitle)}</p>`:''}${source(r)}<p><a href="${reader}#e-${r.date}">${t('Шежіре|Хроника|Chronicle')}</a></p></article>`).join('')}</div>
      ${next(pages[5])}`;
  }
  function graph(){
    const [a,b]=pair();
    const from=state.from??a.id,to=state.to??b.id;
    const path=Course.route(from,to);
    const selector=(field,value,label)=>`<label>${t(label)} <select data-field="${field}">
      ${Course.order.map(r=>`<option value="${r.id}" ${r.id===value?'selected':''}>${r.date} · ${t(r.title)}</option>`).join('')}</select></label>`;
    return `<div class="row">${selector('from',from,'Басы|Начало|Start')}${selector('to',to,'Соңы|Конец|End')}${button('clearPath',reset)}</div>
      <div class="graph">${path.map(i=>button('doc',records[i].title,i)).join(' <span>→</span> ')||t('Бағытталған жол жоқ|Нет направленного пути|No directed path')}</div>
      <p>${t('Жебе уақыт ретін көрсетеді, себепті дәлелдемейді.|Стрелка показывает порядок во времени. Причинность не установлена.|The arrow indicates chronology. It does not establish causation.')}</p>
      ${path.slice(1).map((id,i)=>`<details open><summary>${records[path[i]].date} → ${records[id].date} · ${t('бұрын|раньше|before')}</summary>
        ${[records[path[i]],records[id]].map(r=>`<p>${t(r.text)} ${source(r)}</p>`).join('')}</details>`).join('')}
      ${next(pages[6])}`;
  }
  const verdicts=[right,wrong,'Жартылай дұрыс|Частично верно|Partly true','Дерек жеткіліксіз|Недостаточно данных|Insufficient evidence'];
  const cases=[
    '1998 жылы астана Алматыдан Астанаға көшірілді.|В 1998 году столицу перенесли из Алматы в Астану.|In 1998 the capital moved from Almaty to Astana.',
    'Теңге тәуелсіздік жарияланған күні енгізілді.|Тенге ввели в день провозглашения независимости.|The tenge was introduced on independence day.',
    'Қазақстан ДСҰ-ға БҰҰ-дан кейін кірді.|Казахстан вступил в ВТО после ООН.|Kazakhstan joined the WTO after the UN.',
    'Екі Конституция да референдумда қабылданды.|Обе Конституции приняли на референдуме.|Both constitutions were adopted by referendum.',
    'Туды бекіту жаңа Әнұранды қабылдауға тікелей себеп болды.|Утверждение флага стало непосредственной причиной принятия нового гимна.|Approval of the flag directly caused the adoption of the new anthem.'
  ];
  const keys=[1,1,0,1,3];
  const rubric='Екі күнді, өзгерістерді және қорытындының дәлелін көрсеттім.|Я указал обе даты, различил изменения и связал вывод с документами.|I identified both dates, distinguished the changes and supported my conclusion with evidence.';
  function detective(){
    restoreDraft();
    const d=state.caseDraft,k=state.skill;
    const a=state.log[d.index];
    const evidence=[...pair(),records[(k*2+3)%records.length]].sort((a,b)=>a.date.localeCompare(b.date));
    return `<h3>${t(cases[k])}</h3>${a?`
      <p>${t('Үкім|Вердикт|Verdict')} · ${t(verdicts[a.choice])} → <strong>${t(verdicts[keys[k]])}</strong></p>
      <p>${t('Дәлелдер|Доказательства|Evidence')} · ${a.refs.filter(i=>i>>1===k).length}/2 · ${t('Артық|Лишних|Irrelevant')} ${a.refs.filter(i=>i>>1!==k).length}</p>
      ${pair().map(r=>describe(r)+source(r)).join('')}
      ${k===4?t('Уақыт реті себепті дәлелдемейді.|Последовательность не доказывает причину.|Chronology does not prove causation.') : ''}
      <blockquote>${escapeText(a.note)}</blockquote>
      <label><input type="checkbox" data-field="self" ${a.self?'checked':''}> ${t('Өзіндік бағалау|Самооценка|Self-assessment')} · ${t(rubric)}</label>
      <p>${button('review',pages[7],'','primary')} ${button('retry','Қайтадан|Заново|Retry')}</p>`:`
      <form id="case"><fieldset><legend>${t('Үкім|Вердикт|Verdict')}</legend>
      ${verdicts.map((v,i)=>`<label><input required name="verdict" type="radio" value="${i}" ${d.verdict===i?'checked':''}> ${t(v)}</label>`).join('')}</fieldset>
      ${evidence.map(r=>`<label><input type="checkbox" name="ref" value="${r.id}" ${d.refs.includes(r.id)?'checked':''}> ${r.date} · ${t(r.text)}</label> ${source(r)}`).join('')}
      <label>${t('Тұжырымды түзет немесе дәлелде. Екі күнді салыстыр.|Исправь или обоснуй утверждение. Сопоставь обе даты.|Correct or justify the claim. Compare both dates.')}
      <textarea required maxlength="900" rows="3">${escapeText(d.note)}</textarea></label>
      <button class="primary">${t(check)}</button> ${button('review',skip)}</form>`}`;
  }
  const draftKey=()=>`study-draft-${profile}-${state.skill}`;
  const clearDraft=()=>localStorage.removeItem(draftKey());
  function restoreDraft(){
    if(state.caseDraft.index!==undefined)return;
    const raw=localStorage.getItem(draftKey());
    if(raw) state.caseDraft=JSON.parse(raw);
  }
  function draft(){
    if(!$('#case')) return;
    const data=new FormData($('#case'));
    state.caseDraft={note:$('#case textarea').value,refs:data.getAll('ref').map(Number),verdict:+(data.get('verdict')??-1)};
    localStorage.setItem(draftKey(),JSON.stringify(state.caseDraft));
  }
  function render(scroll=false){
    root.lang=languages[lang];
    start.lang=root.lang;
    start.textContent=t('Зерттеуді бастау|Начать исследование|Start exploring');
    const pos=state.page;
    const ui=[question,knowledge,relief,timeMap,documents,graph,detective,question];
    const user='Профиль|Профиль|Profile';
    root.innerHTML=`<header><select data-field="lang" aria-label="Қазақша / Русский / English">
      ${['Қазақша','Русский','English'].map((v,i)=>`<option value="${i}" ${lang===i?'selected':''}>${v}</option>`).join('')}</select>
      <select data-field="profile" aria-label="${t(user)}">${[1,2,3,4].map(i=>`<option value="${i}" ${profile===i?'selected':''}>${t(user)} ${i}</option>`).join('')}</select>
      <details><summary>${t('Деректер|Данные|Data')}</summary>${button('save','Экспорт|Экспорт|Export')} ${button('csv','CSV')} ${button('pdf','PDF · A4')} ${button('load','Импорт|Импорт|Import')} ${button('reset',reset)}</details></header>
      <nav aria-label="${t(pages[0])}">${pages.map((p,i)=>`<button data-do="page" data-value="${i}" aria-current="${pos===i?'step':'false'}">${t(p)}</button>`).join('')}</nav>
      <div class="study-content"><h2 tabindex="-1" id="study-heading">${t(pages[pos])}</h2>
      ${pos===0?`<p>${new Set(state.log.filter(a=>a.id<10).map(a=>a.id)).size}/10 · ${state.log.some(a=>!a.skip)?t(topics[state.skill]):t(labels[0])}</p>`:''}
      ${ui[pos]()}</div>`;
    const controls={left:'Солға|Влево|Left',right:'Оңға|Вправо|Right',up:'Жоғары|Вверх|Up',down:'Төмен|Вниз|Down',swap:'Жылдарды ауыстыру|Поменять годы|Swap years',plus:'Үлкейту|Приблизить|Zoom in',minus:'Кішірейту|Отдалить|Zoom out',play:timer?'Кідірту|Пауза|Pause':'Ойнату|Воспроизвести|Play'};
    for(const [action,label] of Object.entries(controls))root.querySelector('[data-do="'+action+'"]')?.setAttribute('aria-label',t(label));
    paintLayer();
    if(scroll){
      $('#study-heading').focus({preventScroll:true});
      root.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  const layer=document.createElement('div');
  layer.className='study-layer';
  layer.setAttribute('aria-hidden','true');
  $('#stage .view').append(layer);
  const reliefAPI=window.Relief3D;
  function place(){
    for(const el of layer.children){
      const y=+el.dataset.year,p=reliefAPI.active&&reliefAPI.points()[y+'-study'];
      const c=$('.relief__stations').children[y-1991];
      if(p){el.style.left=p.x+'px';el.style.top=p.y+'px';}
      else {
        const b=c.getBoundingClientRect(),v=layer.getBoundingClientRect();
        el.style.left=b.x+b.width/2-v.x+'px';
        el.style.top=b.y+b.height/2-v.y+'px';
      }
    }
  }
  const move=reliefAPI.onMove;
  reliefAPI.onMove=()=>{if(move)move();place();};
  window.addEventListener('resize',place);
  window.addEventListener('load',place);
  function paintLayer(){
    const {skills}=progress(state.log);
    const list=state.layer&&(state.page===2||state.log.length)?pair():[];
    reliefAPI.studyYears=list.map(r=>r.year);
    layer.innerHTML=list.map(r=>{
      const level=status(skills[state.skill]);
      const period=y=>[1996,2006,2016,2022].findIndex(b=>y<b);
      const done=records.every(e=>period(e.year)!==period(r.year)||skills[e.id>>1].master);
      return `<span class="pin level${level}" data-year="${r.year}"><b>${done?'★':t(labels[level])[0]} ${r.year}</b></span>`;
    }).join('');
    place();
  }
  function read(){
    return new Promise((resolve,reject)=>{
      const req=db.transaction('profiles').objectStore('profiles').get(profile);
      req.onsuccess=()=>resolve(req.result||initial());
      req.onerror=()=>reject(req.error);
    });
  }
  // Бір тапсырманы екі қойындыда қатар тапсырса, алғашқы жазба сақталады.
  function write(){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('profiles','readwrite');
      const store=tx.objectStore('profiles'), req=store.get(profile);
      let accepted=false;
      req.onsuccess=()=>{
        const saved=req.result||initial();
        if(saved.rev!==state.rev) {state=saved;return;}
        state.rev++;
        store.put(state,profile);
        accepted=true;
      };
      tx.oncomplete=()=>resolve(accepted);
      tx.onabort=()=>reject(tx.error);
    });
  }
  function stop(){clearInterval(timer);timer=null;}
  function changePage(n){
    stop();
    if(n===7 && state.page!==7){
      const first=state.skill*2;
      const last=state.log.findLast(a=>a.skill===state.skill&&a.id<10);
      ask(last?.id===first+1?first:first+1);
    }
    if(n===0 && state.page!==0){
      const remaining=questions.find(q=>!state.log.some(a=>a.id===q.id));
      if(state.log[state.feedback]||state.q>>1!==state.skill) ask(remaining?.id??pick(state.log).id);
    }
    state.page=n;
  }
  function proceed(){
    const answered=new Set(state.log.map(a=>a.id));
    const q=questions.find(q=>!answered.has(q.id));
    if(!q||state.page===7) changePage(1);
    else ask(q.id);
  }
  function report(format){
    const columns=['Күн|Дата|Date','Тақырып|Тема|Topic','Тапсырма|Задание|Task',
      'Нәтиже|Результат|Result','Көмек|Подсказка|Hint',due].map(t);
    const rows=state.log.map(a=>[a.day,t(topics[a.skill]),a.id+1,
      t(a.skip?skip:a.ok?right:wrong),t(a.hint?'Иә|Да|Yes':'Жоқ|Нет|No'),a.next||'']);
    if(format==='csv'){
      const cell=v=>'"'+String(v).replaceAll('"','""')+'"';
      return Atlas.download('study-'+profile+'.csv','\uFEFF'+[columns,...rows].map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
    }
    const cells=(row,tag)=>row.map(v=>`<${tag}>${escapeText(v)}</${tag}>`).join('');
    const title=t(pages[1]);
    Atlas.print(`<h1>${title}</h1><table><thead><tr>${cells(columns,'th')}</tr></thead><tbody>${rows.map(r=>'<tr>'+cells(r,'td')+'</tr>').join('')}</tbody></table>`,title,languages[lang]);
  }
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,log:state.log})],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;link.download='study-'+profile+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const confirmReset=()=>confirm(t('Профильді ауыстыру керек пе? Бұрынғы деректер жойылады.|Заменить данные профиля? Прежние данные будут удалены.|Replace profile data? Existing progress will be lost.'));
  function load(){
    const file=document.createElement('input');
    file.type='file';file.accept='.json';
    const current=profile;
    file.onchange=async()=>{
      try{
        const f=file.files[0];
        if(!f||f.size>4000000) throw Error();
        const data=JSON.parse(await f.text());
        if(data.version!==1||!Array.isArray(data.log)) throw Error();
        const validDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&new Date(s).toISOString().slice(0,10)===s;
        for(const a of data.log){
          if(!Number.isInteger(a.id)||a.id<0||a.id>14||a.version!==1||
            a.skill!==(a.id<10?a.id>>1:a.id-10)||!Number.isInteger(a.choice)||a.choice< -1||
            a.choice>=(questions[a.id]?.options.length||4)||a.skip!==(a.choice===-1)||
            ![a.ok,a.hint].every(x=>typeof x==='boolean')||
            !validDay(a.day)||!Number.isFinite(Date.parse(a.time))||
            (a.next!==undefined&&!validDay(a.next))) throw Error();
          if(a.id<10 ? a.ok!==(a.choice===questions[a.id].answer) :
            !Array.isArray(a.refs)||!a.refs.every(i=>Number.isInteger(i)&&records[i])||typeof a.note!=='string') throw Error();
        }
        if(current===profile&&confirmReset()) update('restore',data.log);
      }catch{alert(t('Файл жарамсыз|Некорректный файл|Invalid file'));}
    };
    file.click();
  }
  async function update(action,v){
    if(busy||!state)return;
    busy=true;
    const focus=document.activeElement;
    const field=focus.dataset.field;
    const buttonAction=focus.dataset.do;
    let scroll=true;
    try{
      draft();
      switch(action){
        case 'lang': lang=v;localStorage.setItem('study-language',lang);scroll=false;break;
        case 'profile': stop();profile=v;localStorage.setItem('study-profile',v);state=await read();render(true);return;
        case 'save':return download();
        case 'csv':case 'pdf':return report(action);
        case 'load':return load();
        case 'reset':if(!confirmReset())return;
        case 'restore':
          stop();
          topics.forEach((_,i)=>localStorage.removeItem(`study-draft-${profile}-${i}`));state={...initial(),rev:state.rev,log:v||[]};if(v)state.page=1;break;
        case 'page':if(state.page!==v)changePage(v);break;
        case 'skill':selectSkill(v);break;
        case 'hint':state.hint=true;break;
        case 'legacy':stop();ask(0);state.page=0;state.feedback=attempt(0,v);scroll=false;break;
        case 'answer':case 'skip':
          if(state.log[state.feedback])return;
          state.feedback=attempt(state.q,action==='skip'?-1:v);
          if(action==='skip')proceed();
          break;
        case 'continue':proceed();break;
        case 'today':ask(pick(state.log).id);state.page=0;break;
        case 'sourceTask':stop();ask(v);state.page=0;break;
        case 'mapEntry':selectSkill(v>>1);state.year=records[v].year;state.other=records[v^1].year;changePage(3);break;
        case 'doc':{
          const k=v>>1;
          if(k!==state.skill){
            const {year,other,region,compare,from,to}=state;
            selectSkill(k);
            Object.assign(state,{year,other,region,compare,from,to});
          }
          changePage(4);break;
        }
        case 'self':state.log[state.caseDraft.index].self=v;scroll=false;break;
        case 'retry':clearDraft();state.caseDraft=initial().caseDraft;break;
        case 'case':{
          const d=state.caseDraft,k=state.skill;
          if(!d.note.trim()){$('#case textarea').value='';$('#case textarea').reportValidity();return;}
          const ok=d.verdict===keys[k]&&d.refs.length===2&&pair().every(r=>d.refs.includes(r.id));
          d.index=attempt(10+k,d.verdict,{ok,note:d.note,refs:d.refs});
          break;
        }
        case 'review':changePage(7);break;
        case 'play':if(timer)stop();else timer=setInterval(()=>update('tick'),1600);scroll=false;break;
        case 'tick':state.year=state.year===2026?1991:state.year+1;scroll=false;break;
        case 'swap':[state.year,state.other]=[state.other,state.year];scroll=false;break;
        case 'plus':case 'minus':state.zoom=Math.min(4,Math.max(1,state.zoom+(action==='plus'?.5:-.5)));scroll=false;break;
        case 'left':case 'right':case 'up':case 'down': {
          const axis=['left','right'].includes(action)?'x':'y';
          state[axis]=Math.min(220,Math.max(-220,state[axis]+(['up','left'].includes(action)?-40:40)));
          scroll=false;
          break;
        }
        case 'pan':Object.assign(state,v);scroll=false;break;
        case 'home':stop();Object.assign(state,{zoom:1,x:0,y:0,region:0,tilt:false,compare:true,year:pair()[0].year,other:pair()[1].year});scroll=false;break;
        case 'year':case 'other':state[action]=Math.min(2026,Math.max(1991,Math.round(v)||1997));scroll=false;break;
        case 'clearPath':delete state.from;delete state.to;scroll=false;break;
        case 'from':case 'to':
        case 'layer':case 'tilt':case 'compare':case 'region':state[action]=v;scroll=false;break;
        default:return;
      }
      const saved=await write();
      if(action==='case'&&saved)clearDraft();
      render(scroll);
      if(!scroll&&buttonAction&&action!=='legacy'){
        root.querySelector('[data-do="'+buttonAction+'"]')?.focus({preventScroll:true});
      }else if(!scroll&&root.contains(focus)===false&&field){
        root.querySelector(`[data-field="${field}"]${focus.type==='range'?'[type=range]':''}`)?.focus({preventScroll:true});
      }
    }catch(err){console.error(err);stop();state=await read();render();alert(t('Сақталмады|Не удалось сохранить|Could not save'));}
    finally{busy=false;}
  }
  root.onclick=e=>{
    const btn=e.target.closest('[data-do]');
    if(btn)update(btn.dataset.do,+btn.dataset.value||0);
  };
  root.oninput=e=>{if(e.target.closest('#case'))draft();};
  root.onchange=e=>{
    const f=e.target;
    if(f.dataset.field)update(f.dataset.field,f.type==='checkbox'?f.checked:+f.value);
  };
  root.onsubmit=e=>{e.preventDefault();update('case');};
  const fingers=new Map();
  let origin;
  function gesture(){
    const [a,b]=[...fingers.values()];
    return {x:a.clientX,y:a.clientY,d:b?Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY):0};
  }
  root.onpointerdown=e=>{
    if(!e.target.closest('.geo'))return;
    stop();
    root.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e);
    origin=gesture();
  };
  root.onpointermove=e=>{if(fingers.has(e.pointerId))fingers.set(e.pointerId,e);};
  root.onpointerup=e=>{
    if(!fingers.has(e.pointerId))return;
    const end=gesture();
    fingers.clear();
    const clamp=n=>Math.max(-220,Math.min(220,n));
    const scale=560/root.querySelector('.geo').clientWidth;
    update('pan',{zoom:origin.d?Math.min(4,Math.max(1,state.zoom*end.d/origin.d)):state.zoom,
      x:clamp(state.x+(end.x-origin.x)*scale),y:clamp(state.y+(end.y-origin.y)*scale)});
  };
  root.onpointercancel=()=>fingers.clear();
  async function init(){
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('shezhire-study',2);
      req.onupgradeneeded=e=>{
        if(!e.oldVersion)req.result.createObjectStore('profiles');
        else {
          const rows=req.transaction.objectStore('profiles').openCursor();
          rows.onsuccess=()=>{
            const row=rows.result;
            if(!row)return;
            row.update({...initial(),...row.value});
            row.continue();
          };
        }
      };
      req.onblocked=()=>reject(new Error('blocked'));
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    db.onversionchange=()=>db.close();
    const requestedLanguage=new URLSearchParams(location.search).get('study-lang');
    const savedLanguage=requestedLanguage && languages.includes(requestedLanguage)
      ? languages.indexOf(requestedLanguage) : Number(localStorage.getItem('study-language'));
    if(languages[savedLanguage])lang=savedLanguage;
    if(requestedLanguage && languages.includes(requestedLanguage)){
      localStorage.setItem('study-language',lang);
      history.replaceState(history.state,'',location.pathname+location.hash);
    }
    const savedProfile=Number(localStorage.getItem('study-profile'));
    if([1,2,3,4].includes(savedProfile))profile=savedProfile;
    state=await read();
    window.studyEntry=(action,id,code)=>{
      lang=languages.indexOf(code);
      update(action,id);
    };
    render();
    root.hidden=start.hidden=false;
    if(location.hash==='#study')root.scrollIntoView();
    for(const r of records){
      const a=document.createElement('a');
      a.href='#study';a.textContent='Уақыт картасы ↗';
      a.onclick=()=>update('mapEntry',r.id);
      $('#e-'+r.date+' .entry__body')?.append(a);
    }
    const legacy=$('#quiz [data-id="quiz-3"]');
    legacy?.addEventListener('quiz-answer',e=>{
      const choice=questions[0].options.indexOf(e.detail.slice(1));
      if(choice<0)return;
      update('legacy',choice);
      const link=start.cloneNode(true);
      link.removeAttribute('id');
      legacy.querySelector('.q__fb').append(link);
    });
  }
  init().catch(()=>{
    root.hidden=false;
    root.textContent=t('Сабақ үшін жадқа рұқсат беріп, ескі қойындыларды жабыңыз.|Для урока разрешите хранение и закройте старые вкладки.|Enable storage and close older tabs to start the lesson.');
  });
})();
