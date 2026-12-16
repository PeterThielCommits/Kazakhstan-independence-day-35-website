"""JSON Schema 2020-12 contracts and cross-record checks."""
from datetime import date
from urllib.parse import urlsplit
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker

def obj(**fields):
    return dict(type='object', properties=fields, required=list(fields), additionalProperties=False)

def many(item, minimum=1):
    return dict(type='array', items=item, minItems=minimum, uniqueItems=True)

def enum(*options):
    return dict(enum=list(options))

def optional(schema):
    return dict(anyOf=[schema, dict(type='null')])

text=dict(type='string', pattern=r'\S')
identifier=dict(type='string', pattern='^[A-Za-z0-9_-]+$')
local=obj(kk=text,ru=text,en=text)
day=dict(type='string',format='date')
instant=dict(type='string',format='date-time')
year=dict(type='integer',minimum=1,maximum=9999)
version=dict(type='integer',minimum=1)
number=dict(type='number')
ids=many(identifier)
topics=dict(memleket='Мемлекет',alem='Әлем',ekonomika='Экономика',qauipsizdik='Қауіпсіздік',madeniet='Мәдениет пен білім')
groups=dict(law='Ресми құжаттар мен мемлекеттік сайттар',gov='Мемлекеттік порталдар',
            intl='Халықаралық ұйымдар',media='Ақпарат агенттіктері мен басылымдар',
            wiki='Анықтамалық энциклопедия (Wikipedia, ағылшын және орыс тілдерінде)')
document=obj(id=identifier,version=version,steps=many(obj(id=identifier,materials=ids,notes=dict(type='string'))),
             access=enum('private','shared','public'),exports=many(enum('pdf','html','json','csv')))
schemas=dict(
    periods=obj(id=identifier,start=year,end=year,name=local,intro=text),
    events=obj(id=identifier,date=text,precision=enum('day','month','year','approximate'),period=identifier,
               topics=many(enum(*topics)),title=local,text=local,detail=text,key=dict(type='boolean'),
               status=enum('historical','review','scheduled','anniversary'),places=many(identifier,0),
               sources=ids,media=many(identifier,0)),
    sources=obj(id=identifier,publisher=text,host=text,title=text,url=dict(type='string',format='uri'),
                language=enum('kk','ru','en'),published=optional(day),type=enum(*groups),
                locator=optional(text),checked=optional(day),rights=text),
    questions=obj(id=identifier,version=version,events=ids,skill=identifier,difficulty=version,prompt=local,
                  choices=many(obj(id=identifier,label=local),2),correct=identifier,explanation=local),
    attempts=obj(id=identifier,profile=identifier,question=identifier,version=version,time=instant,
                 choice=identifier,result=dict(type='boolean'),hints=dict(type='integer',minimum=0),next=optional(day)),
    claims=obj(id=identifier,text=local,event=identifier,source=identifier,locator=text,status=enum('pending','verified','disputed')),
    links=obj(id=identifier,start=identifier,end=identifier,type=identifier,direction=enum('forward','both'),explanation=local,claims=ids),
    regions=obj(id=identifier,names=many(obj(name=local,start=day,end=optional(day))),
                geometry=obj(type=enum('Polygon','MultiPolygon'),coordinates=many(dict(type='array',minItems=1))),
                start=day,end=optional(day),source=identifier),
    indicators=obj(id=identifier,series=identifier,value=optional(number),year=year,unit=local,coverage=local,
                   method=local,version=version,source=identifier,revised=dict(type='boolean')),
    exhibits=obj(id=identifier,events=ids,model=text,poster=text,author=text,license=text,
                 scale=dict(type='number',exclusiveMinimum=0),accuracy=local,points=many(obj(name=local,position=dict(type='array',items=number,minItems=3,maxItems=3)))),
    lessons=document,research=document)

def require(condition, message):
    if not condition:
        raise ValueError(message)

def keyed(rows):
    result={row['id']:row for row in rows}
    require(len(result)==len(rows),'duplicate ID')
    return result

def validate(data):
    require({'periods','events','sources','questions'} <= data.keys(),'missing dataset')
    tables={}
    for name,rows in data.items():
        Draft202012Validator(many(schemas[name],0),format_checker=FormatChecker()).validate(rows)
        tables[name]=keyed(rows)
    keyed([row for rows in data.values() for row in rows])
    previous=1990
    for p in data['periods']:
        require(p['start']==previous+1 and p['end']>=p['start'],p['id'])
        previous=p['end']
    require(previous>=2026,'incomplete anniversary')
    for s in data['sources']:
        url=urlsplit(s['url'])
        require(url.scheme=='https' and url.hostname and (url.hostname==s['host'] or url.hostname.endswith('.'+s['host'])) and url.username is None,s['id'])
        if s['checked']:
            require(date.fromisoformat(s['checked'])<=date.today() and (not s['published'] or s['published']<=s['checked']),s['id'])
    require(len({s['url'] for s in data['sources']})==len(data['sources']),'duplicate source URL')
    for e in data['events']:
        p=tables['periods'][e['period']]
        d=e['date']
        require(len(d)==dict(year=4,month=7,day=10,approximate=len(d))[e['precision']],d)
        require(len(d) in (4,7,10) and date.fromisoformat(d+{4:'-01-01',7:'-01',10:''}[len(d)]).isoformat().startswith(d),d)
        require(p['start']<=int(d[:4])<=p['end'],d)
        for m in e['media']:
            require(m in {'book','coin','tower','sphere','rig','ballot','photo'} and Path(f'templates/{m}.html').is_file(),m)
    for name,rows in data.items():
        for row in rows:
            for field,target in [('source','sources'),('sources','sources'),('events','events'),('event','events'),('claims','claims'),('question','questions')]:
                if field in row:
                    values=row[field] if isinstance(row[field],list) else [row[field]]
                    require(set(values)<=tables[target].keys(),row['id'])
            if name=='links':
                require({row['start'],row['end']}<=tables['events'].keys(),row['id'])
            if name=='claims' and row['status']=='verified':
                require(tables['sources'][row['source']]['checked'],row['id'])
            if name=='regions':
                for span in [row,*row['names']]:
                    require(not span['end'] or span['start']<=span['end'],row['id'])
            if name in ('lessons','research'):
                for step in keyed(row['steps']).values():
                    require(set(step['materials'])<=set().union(*(t.keys() for t in tables.values())),step['id'])
    for q in data['questions']:
        require(q['correct'] in keyed(q['choices']),q['id'])
        for lang in ('kk','ru','en'):
            require(len({c['label'][lang].strip().casefold() for c in q['choices']})==len(q['choices']),q['id'])
        require(all(tables['events'][i]['status']=='historical' for i in q['events']),q['id'])
    for a in data.get('attempts',[]):
        q=tables['questions'][a['question']]
        require(a['version']==q['version'] and a['choice'] in keyed(q['choices']) and a['result']==(q['correct']==a['choice']),a['id'])
    return tables
