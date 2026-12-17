"""Generate the public chronicle from validated UTF-8 datasets."""
import json
from hashlib import sha256
from pathlib import Path
from shutil import copyfile
from html import escape as esc
from contracts import validate, groups, topics

def read(name):
    return Path('templates',name+'.html').read_text()

def load():
    return {p.stem:json.loads(p.read_text()) for p in sorted(Path('data').glob('*.json'))}

def langs(lang):
    return ' · '.join(f'<a lang="{k}" hreflang="{k}" href="{path}" data-language>{label}</a>'
        for k,path,label in [('kk','index.html','Қазақша'),('ru','ru.html','Русский'),('en','en.html','English')] if k!=lang)

months='қаңтар ақпан наурыз сәуір мамыр маусым шілде тамыз қыркүйек қазан қараша желтоқсан'.split()
def display(d):
    parts=d.split('-')
    return ((str(int(parts[2]))+' ') if len(parts)==3 else '')+months[int(parts[1])-1] if len(parts)>1 else d

external='<svg class="ico ico--ext" aria-hidden="true" focusable="false"><use href="#i-ext"></use></svg><span class="vh"> (жаңа бетте ашылады)</span>'
def reference_label(s,lang):
    label=f'<span lang="{s["language"]}">{esc(s["title"])}</span>' if s['id'].startswith('adilet-') else esc(s['title'])
    if s['id'].startswith('adilet-'):
        if s['language']!=lang:
            label={'kk':'Түпнұсқа','ru':'Оригинал','en':'Original'}[lang]+' ('+s['language'].upper()+') · '+label
        status={'kk':'Тексеруге арналған құжат','ru':'Документ для сверки','en':'Document for review'}[lang]
        if not s['checked']:
            label=status+' · '+label
        label+=' ('+esc(s['locator'])+')'
    return label

def citation(s,inline):
    host=esc(s['host'])
    suffix=f'<span class="src__host">{host}</span>' if inline else ''
    return f"""<a href="{esc(s["url"])}" target="_blank" rel="noopener">{reference_label(s,'kk')}{suffix}{external}</a>"""

def article(e,sources):
    i,d,cat=e['id'],e['date'],e['topics'][0]
    title=esc(e['title']['kk'])
    cls='entry entry--key' if e['key'] else 'entry'
    media=''.join(map(read,e['media']))
    links=''.join(f'<li>{citation(sources[k],True)}</li>' for k in e['sources'])
    return f'''<article class="{cls}" id="{i}" data-cat="{cat}" data-status="{e['status']}">
<p class="entry__date"><time datetime="{d}">{display(d)}</time></p><p class="entry__cat"><svg class="ico" aria-hidden="true" focusable="false"><use href="#i-{cat}"></use></svg>{topics[cat]}</p>
<h4 class="entry__title" id="{i}-t">{title}</h4><p class="entry__sum">{esc(e['text']['kk'])}</p>{media}
<details class="entry__more"><summary>Толығырақ<span class="vh">: {title}</span></summary><div class="entry__body"><p>{esc(e['detail'])}</p><p class="entry__src-label">Дереккөз</p><ul class="entry__src">{links}</ul></div></details></article>'''

def chronology(data,sources):
    out={k:[] for k in ['sheets','periods','rn__bands','rn__years']}
    for n,p in enumerate(data['periods'],1):
        i=p['id']
        num=['I','II','III','IV','V'][n-1] if n<=5 else n
        name,intro=esc(p['name']['kk']),esc(p['intro'])
        start,end=p['start'],p['end']
        span=f'{start}–{end}'
        items=[e for e in data['events'] if e['period']==i]
        out['periods'].append(f'<li class="pl pl--{i}"><a href="#{i}"><span class="pl__num">{num}</span><span class="pl__name">{name}</span><span class="pl__years">{span}</span></a><p>{intro}</p></li>')
        out['rn__bands'].append(f'<li class="rn__band rn__band--{i}" style="--span:{end-start+1}"><a href="#{i}"><span class="rn__num">{num}</span><span class="rn__name">{name}</span><span class="rn__span">{span}</span></a></li>')
        out['sheets'].append(f'''<section class="sheet sheet--{i}" id="{i}" aria-labelledby="{i}-t" data-period="{i}" data-start="{start}" data-end="{end}">
<header class="sheet__head"><div class="sheet__inner"><svg class="sheet__corner" aria-hidden="true" focusable="false"><use href="#orn"></use></svg><h3 class="sheet__title" id="{i}-t"><span class="sheet__num">{num}</span> {name}</h3><p class="sheet__meta"><span>{span}</span><span>{len(items)} оқиға</span></p><p class="sheet__lede">{intro}</p></div></header><div class="sheet__body">''')
        for y in range(start,end+1):
            rows=[e for e in items if int(e['date'][:4])==y]
            if not rows:
                out['rn__years'].append('<li class="rn__y rn__y--none" aria-hidden="true"><span class="rn__dot"></span></li>')
                continue
            yy=str(y)[-2:]
            out['rn__years'].append(f'<li class="rn__y"><a href="#y{y}" data-year="{y}" aria-label="{yy} — {y} жыл, {len(rows)} оқиға"><span class="rn__dot" aria-hidden="true"></span><span class="rn__yl">{yy}</span></a></li>')
            out['sheets'].append(f'<div class="yr" id="y{y}" data-year="{y}"><p class="yr__label" aria-hidden="true"><svg class="yr__orn" aria-hidden="true" focusable="false"><use href="#orn"></use></svg>{y}</p><div class="yr__entries">')
            out['sheets'].extend(article(e,sources) for e in rows)
            out['sheets'].append('</div></div>')
        out['sheets'].append('</div></section>')
    return {k:'\n'.join(v) for k,v in out.items()}

def bibliography(data):
    n=0
    for key,title in groups.items():
        yield f'<section class="src-group" aria-labelledby="sg-{key}"><h3 id="sg-{key}">{title}</h3><ol>'
        for s in data['sources']:
            if s['type']!=key:
                continue
            n+=1
            refs=[f'<a href="#{e["id"]}">{".".join(reversed(e["date"].split("-")))}</a>' for e in data['events'] if s['id'] in e['sources']]
            if s['id'] in ('s19','s20'):
                refs.append('<a href="#algy-soz">Алғы сөз</a>')
            yield f'<li class="src-item" value="{n}">{citation(s,False)}<span class="src-item__host">{esc(s["host"])}</span><span class="src-item__used">Шежіреде: {", ".join(refs)}</span></li>'
        yield '</ol></section>'

def quiz(q,n,lang='kk'):
    check={'kk':'Тексеру','ru':'Проверить','en':'Check'}[lang]
    opts=[esc(c['label'][lang]) for c in q['choices']]
    answer=next(j for j,c in enumerate(q['choices']) if c['id']==q['correct'])
    labels=''.join(f'<label class="q__opt"><input type="radio" name="q{n}" value="{j}" data-choice="{c["id"]}"><span>{opts[j]}</span></label>' for j,c in enumerate(q['choices']))
    return f'''<fieldset class="q" data-id="{q['id']}" data-version="{q['version']}" data-answer="{answer}" data-target="{q['events'][0]}" data-right="{opts[answer]}" data-explanation="{esc(q['explanation'][lang])}"><legend><span class="q__n">{n}</span>{esc(q['prompt'][lang])}</legend><div class="q__opts">{labels}</div><button type="button" class="btn btn--ghost q__check">{check}</button><p class="q__fb" role="status"></p></fieldset>'''

def reader(data,sources,lang):
    title,source,skip,quiztitle=('Хроника независимости','Источники','К событиям','Самопроверка') if lang=='ru' else ('Chronicle of Independence','Sources','Skip to events','Self-check')
    yield f'''<!doctype html><html lang="{lang}" class="no-js"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0a3d57"><link rel="manifest" href="manifest.webmanifest"><script defer src="js/offline.js"></script><title>{title}</title><link rel="icon" href="assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="css/style.css"><script defer src="js/language.js"></script><script defer src="js/storage.js"></script><script defer src="js/quiz.js"></script><body class="reader"><a class="skip" href="#main">{skip}</a><nav>{langs(lang)} <button hidden id="offline" type="button">{"Офлайн" if lang=="ru" else "Offline"}</button></nav><h1>{title}</h1><main id="main">'''
    study_label='Начать исследование' if lang=='ru' else 'Start exploring'
    yield f'<p><a href="index.html?study-lang={lang}#study">{study_label}</a></p>'
    labels = ('Создать урок','Помощник по документам') if lang=='ru' else ('Build lesson','Source assistant')
    yield '<p>'+' · '.join(f'<a href="index.html?study-lang={lang}#{key}">{label}</a>'
                           for key,label in zip(('lesson','assistant'),labels))+'</p>'
    tour,search=('Экскурсия','Поиск') if lang=='ru' else ('Guided tour','Search')
    yield f'<p><a href="index.html?study-lang={lang}#tour-start">{tour}</a></p>'
    yield f'<div hidden class="search"><label for="q">{search}</label><input type="search" id="q"><p id="status" role="status"></p></div>'
    for p in data['periods']:
        yield f'<h2 id="{p["id"]}">{esc(p["name"][lang])} · {p["start"]}–{p["end"]}</h2>'
        for e in data['events']:
            if e['period']!=p['id']:
                continue
            refs=' · '.join(f'<a href="{esc(sources[k]["url"])}">{reference_label(sources[k],lang)}</a>' for k in e['sources'])
            yield f'<article id="{e["id"]}"><time datetime="{e["date"]}">{e["date"]}</time><h3>{esc(e["title"][lang])}</h3><p>{esc(e["text"][lang])}</p><details><summary>{source}</summary>{refs}</details></article>'
    yield f'<h2>{quiztitle}</h2>'
    backup,restore,reset=('Сохранить ответы','Восстановить ответы','Сначала') if lang=='ru' else ('Save answers','Restore answers','Restart')
    yield f'<p id="save-state" role="status"></p><button hidden id="backup">{backup} (JSON)</button><label hidden>{restore}<input id="restore" type="file" accept=".json"></label>'
    yield f'<div hidden id="score"><h3 id="score-t"></h3></div><form class="quiz__form" id="quiz" hidden>'
    for n,q in enumerate(data['questions'],1):
        yield quiz(q,n,lang)
    yield f'<button type="button" id="quiz-reset">{reset}</button></form><noscript>'
    for q in data['questions']:
        labels=' · '.join(esc(c['label'][lang]) for c in q['choices'])
        yield f'<details><summary>{esc(q["prompt"][lang])} {labels}</summary><a href="#{q["events"][0]}">{esc(q["explanation"][lang])}</a></details>'
    yield '</noscript></main></body></html>'

def render(data):
    table=validate(data)
    data['events'].sort(key=lambda e:e['date'])
    fields=chronology(data,table['sources'])
    fields.update(years=data['periods'][-1]['end']-1990,last=data['periods'][-1]['end'],count=len(data['events']),sources=len(data['sources']),questions=len(data['questions']),
                  periodCount=len(data['periods']),languages=langs('kk'),
                  quiz='\n'.join(quiz(q,n) for n,q in enumerate(data['questions'],1)))
    fields['src-groups']='\n'.join(bibliography(data))
    # Only short local chronicle entries, never third-party page bodies.
    dates = ('1997-12-10','1998-05-06','1991-12-16','1993-11-15','1992-03-02',
             '2015-11-30','1993-01-28','1995-08-30','1992-06-04','2006-01-07','2022-09-17')
    entries = {e['date']: e for e in data['events']}
    passages = []
    for date in dates:
        entry = entries[date]
        source = table['sources'][entry['sources'][0]]
        passages.append(dict(event=entry['id'], date=date, title=entry['title'], text=entry['text'],
                             source=source['id'], url=source['url'], locator=source.get('locator')))
    fields['titles'] = json.dumps({e['id']:e['title'] for e in data['events']},ensure_ascii=False).replace('<',r'\u003c')
    fields['passages'] = json.dumps(passages, ensure_ascii=False).replace('<', r'\u003c')
    page=read('index')
    for key,value in fields.items():
        page=page.replace('@@'+key+'@@',str(value))
    return {'index.html':page,**{l+'.html':'\n'.join(reader(data,table['sources'],l)) for l in ('ru','en')}}

def offline_index(paths):
    # Тек жария жинаққа енгізілген файлдарды тіркеу.
    groups = {
        'chronicle': ['index.html'], 'ru': ['ru.html'], 'en': ['en.html'],
        'maps': ['js/kazakhstan.js', 'js/relief3d.js'],
        'documents': ['js/assistant.js'], 'audio': ['js/guide.js'],
        'museum': sorted(p for p in paths if p.startswith('assets/museum/') and p.endswith(('.glb','.usdz'))),
    }
    groups = {'base': sorted(paths.difference(*groups.values())), **groups}
    catalogue = {}
    for key, files in groups.items():
        catalogue[key] = []
        for name in files:
            content = Path(name).read_bytes()
            catalogue[key].append([name, len(content), sha256(content).hexdigest()])
    body = json.dumps(catalogue, indent=2)
    version = sha256(Path('study-worker.js').read_bytes() + body.encode()).hexdigest()[:20]
    return f'const release = "{version}";\nconst packages = {body};\n'

if __name__=='__main__':
    public=Path('dist')
    public.mkdir(exist_ok=True)
    pages=render(load())
    paths=set(pages) | {'manifest.webmanifest'}
    for name,content in pages.items():
        Path(name).write_text(content)
        (public/name).write_text(content)
    copyfile('manifest.webmanifest',public/'manifest.webmanifest')
    copyfile('study-worker.js',public/'study-worker.js')
    for folder in ('assets','css','js'):
        for asset in Path(folder).rglob('*'):
            if asset.suffix.lower() in {'.js','.css','.woff2','.svg','.jpg','.webp','.png','.glb','.usdz'} and asset.is_file():
                (public/asset).parent.mkdir(parents=True,exist_ok=True)
                copyfile(asset,public/asset)
                paths.add(asset.as_posix())
    Path('offline-index.js').write_text(offline_index(paths))
    copyfile('offline-index.js',public/'offline-index.js')
