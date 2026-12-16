(function () {
  'use strict';
  const decree = id => 'https://adilet.zan.kz/rus/docs/' + id;
  // Күні, оқиға, дереккөз, сілтеме, редакциялық мазмұндама.
  const records = [
    ['1997-12-10','Елорданың көшуі|Перенос столицы|Capital relocation','20.10.1997 · № 3700 § 1',decree('U970003700_'),
      '10 желтоқсаннан бастап Ақмола Алматының орнына астана болды.|С 10 декабря Акмола стала столицей вместо Алматы.|On 10 December Akmola replaced Almaty as capital.'],
    ['1998-05-06','Ақмоланың атауы өзгерді|Переименование Акмолы|Renaming of Akmola','06.05.1998 · № 3941 § 1',decree('U980003941_'),
      'Ақмола қаласының жаңа атауы — Астана. Елорда сол қалада қалды.|Город Акмола получил имя Астана. Столица осталась в том же городе.|Akmola was renamed Astana. The capital stayed in the same city.'],
    ['1991-12-16','Тәуелсіздік|Независимость|Independence','16.12.1991 · № 1007-XII § 1',decree('Z910004400_'),
      'Конституциялық заң Қазақстанның тәуелсіздігін бекітті.|Конституционный закон закрепил независимость Казахстана.|A constitutional law established Kazakhstan’s independence.'],
    ['1993-11-15','Теңге|Тенге|Tenge','12.11.1993 · № 1399 § 1',decree('U930001399_'),
      '15 қарашада ұлттық валюта теңге айналымға енгізілді.|15 ноября в обращение ввели национальную валюту тенге.|The national currency, the tenge, entered circulation on 15 November.'],
    ['1992-03-02','БҰҰ|ООН|UN','UN · A/RES/46/224','https://docs.un.org/en/A/RES/46/224',
      'Бас Ассамблея Қазақстанды БҰҰ құрамына қабылдады.|Генеральная Ассамблея приняла Казахстан в ООН.|The General Assembly admitted Kazakhstan to the UN.'],
    ['2015-11-30','ДСҰ|ВТО|WTO','WTO · Kazakhstan','https://www.wto.org/english/thewto_e/countries_e/kazakhstan_e.htm',
      'Қазақстан Дүниежүзілік сауда ұйымының мүшесі болды.|Казахстан стал членом Всемирной торговой организации.|Kazakhstan joined the World Trade Organization.'],
    ['1993-01-28','1993 жылғы Конституция|Конституция 1993 года|1993 Constitution','28.01.1993 · Конституция',decree('K930001000_'),
      'Тәуелсіз Қазақстанның алғашқы Конституциясын Жоғарғы Кеңес қабылдады.|Верховный Совет принял первую Конституцию независимого Казахстана.|The Supreme Council adopted independent Kazakhstan’s first Constitution.'],
    ['1995-08-30','Референдум|Референдум|Referendum','30.08.1995 · Конституция',decree('K950001000_'),
      'Жаңа Конституция республикалық референдумда қабылданды.|Новую Конституцию приняли на республиканском референдуме.|A new Constitution was adopted by national referendum.'],
    ['1992-06-04','Ту мен Елтаңба|Флаг и герб|Flag and emblem','Ақорда · 04.06.1992','https://www.akorda.kz/en/state_symbols/about_state_symbols',
      'Мемлекеттік Ту мен Елтаңба бекітілді.|Утвердили государственные флаг и герб.|The national flag and emblem were approved.'],
    ['2006-01-07','Жаңа Әнұран|Новый гимн|New anthem','07.01.2006 · № 112',decree('Z060000112_'),
      '«Менің Қазақстаным» мемлекеттік Әнұран болды.|«Менің Қазақстаным» стал государственным гимном.|“Менің Қазақстаным” became the national anthem.']
  ].map(([date,title,source,url,text],id)=>({id,date,year:+date.slice(0,4),title,source,url,text}));
  records[0].documentTitle='Ақмола қаласын Қазақстан Республикасының астанасы деп жариялау туралы|Об объявлении города Акмолы столицей Республики Казахстан|Declaring Akmola the capital of the Republic of Kazakhstan';
  records[1].documentTitle='Қазақстан Республикасының астанасы — Ақмола қаласын Астана қаласы деп қайта атау туралы|О переименовании города Акмолы — столицы Республики Казахстан в город Астану|Renaming Akmola, capital of the Republic of Kazakhstan, to Astana';
  const topics = ['Елорда|Столица|Capital','Теңге|Валюта|Currency','Халықаралық ұйымдар|Международные организации|International organisations','Конституция|Конституция|Constitution','Рәміздер|Символы|Symbols'];
  const later='Қай оқиға кейін болды?|Какое из этих событий произошло позже?|Which of these events happened later?';
  const questions = [
    ['Алматыдан Ақмолаға елорда қай жылы көшті?|В каком году столицу перенесли из Алматы в Акмолу?|When did the capital move from Almaty to Akmola?', ['1994','1997','1998','2001'],1],
    [later,[1,0],0],
    ['Теңге қашан айналымға енді?|Когда ввели тенге?|When was the tenge introduced?', ['1991','1992','1993'],2],
    ['Тәуелсіздік жарияланған соң қайсысы болды?|Что произошло после провозглашения независимости?|What happened after independence?', [2,3],1],
    ['Қазақстан БҰҰ-ға қашан кірді?|Когда Казахстан вступил в ООН?|When did Kazakhstan join the UN?', ['1992','1995','2015'],0],
    ['2015 жылы Қазақстан қай ұйымға кірді?|В какую организацию Казахстан вступил в 2015 году?|Which organisation did Kazakhstan join in 2015?', [4,5],1],
    ['Тәуелсіз Қазақстанның алғашқы Конституциясы қай жылы қабылданды?|Когда приняли первую Конституцию независимого Казахстана?|When was independent Kazakhstan’s first Constitution adopted?', ['1991','1993','1995'],1],
    ['Конституция референдумда қай жылы қабылданды?|В каком году Конституцию приняли на референдуме?|In which year was a Constitution adopted by referendum?', ['1995','1993','1991'],0],
    ['Ту мен Елтаңба қашан бекітілді?|Когда утвердили флаг и герб?|When were the flag and emblem approved?', ['1991','1992','2006'],1],
    [later,[8,9],1]
  ].map(([prompt,options,answer],id)=>({prompt,options,answer,id,skill:id>>1}));
  const intervals=[1,3,7];
  function day(d=new Date(),offset=0) {
    const local=new Date(d);
    local.setDate(local.getDate()+offset);
    return [local.getFullYear(),local.getMonth()+1,local.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
  }
  function progress(log) {
    const skills=topics.map(()=>({stage:0,passed:new Set(),seen:false}));
    const latest=new Map();
    for (const a of log) {
      if(a.skip) continue;
      const s=skills[a.skill];
      s.seen=true;
      if(a.hint) continue;
      latest.set(a.id,a.ok);
      if(!a.ok) {
        s.stage=0;
        s.passed.clear();
      } else {
        s.passed.add(a.id);
        if(!s.stage || a.day>=s.due) s.stage=Math.min(intervals.length,s.stage+1);
      }
      s.error=!a.ok;
      s.master=s.stage>=2 && s.passed.size>=2;
      s.due=a.next;
    }
    return {skills,latest};
  }
  function pick(log,today=day()) {
    const {skills}=progress(log);
    const last=log.findLast(a=>a.id<questions.length)?.id;
    const rank=q=>{
      const s=skills[q.skill];
      return s.due<=today ? 0 : s.error ? 1 : !s.seen ? 2 : 3;
    };
    const positions=new Map();
    log.forEach((attempt,index)=>positions.set(attempt.id,index));
    const index=q=>positions.get(q.id)??-1;
    return questions.filter(q=>q.id!==last).sort((a,b)=>rank(a)-rank(b) ||
      (rank(a)===0 ? skills[a.skill].due.localeCompare(skills[b.skill].due):0) || index(a)-index(b))[0];
  }
  // Даталар ретімен және бір тақырып ішіндегі доғалар ғана.
  const order=[...records].sort((a,b)=>a.date.localeCompare(b.date));
  const edges=order.slice(1).map((r,i)=>[order[i].id,r.id]);
  for(const r of records) if(r.id%2&&!edges.some(([a,b])=>a===r.id-1&&b===r.id))edges.push([r.id-1,r.id]);
  function route(start,end,links=edges){
    const seen=new Set([start]),queue=[[start]];
    for(const path of queue){
      const node=path.at(-1);
      if(node===end)return path;
      for(const [a,b] of links)if(a===node&&!seen.has(b)){
        seen.add(b);
        queue.push([...path,b]);
      }
    }
    return [];
  }
  window.Course={order,route,records,topics,questions,day,progress,pick,intervals};
})();
