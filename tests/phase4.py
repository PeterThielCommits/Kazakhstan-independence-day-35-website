"""Exercise the built classroom server and offline sources with isolated profiles."""
from pathlib import Path
from tempfile import TemporaryDirectory
import shutil
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv('BASE_URL','http://127.0.0.1:8000/')
errors = []


def page(width=1024, path=''):
    ctx = browser.new_context(viewport={'width':width,'height':740}, reduced_motion='reduce')
    p = ctx.new_page()
    p.set_default_timeout(8000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(url+path)
    p.wait_for_selector('#study-start',state='attached')
    return p


def click(p, k):
    p.locator('#work [data-do="'+k+'"]').click()


def export(p, k):
    with p.expect_download() as event:
        click(p,k)
    path = Path(tmp,event.value.suggested_filename)
    event.value.save_as(path)
    return path


def report(s):
    expect(teacher.locator('#report')).to_contain_text(s,timeout=10000)


def join(code, alias, width):
    p = page(width,'#join-'+code)
    p.fill('[data-key=alias]',alias)
    click(p,'join')
    p.wait_for_selector('[data-do=answer2]')
    return p


with TemporaryDirectory() as tmp, sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl'])
    teacher=page(1366)
    teacher.click('[data-tool=lesson]')
    expect(teacher.locator('#total')).to_contain_text('45 / 45')
    teacher.fill('[data-step="0"] input','6')
    expect(teacher.locator('[data-do=live]')).to_be_disabled()
    teacher.fill('[data-step="0"] input','5')
    teacher.fill('[data-key=topic]','Тәуелсіздік · Ақмола')
    teacher.select_option('[data-step="1"] [data-key=model]','2')
    lesson=export(teacher,'plan')
    click(teacher,'live')
    report('0 / 0')
    code=teacher.evaluate('JSON.parse(sessionStorage.classroom).code')
    assert teacher.locator('#work img').evaluate('el=>el.naturalWidth>100')
    a=join(code,'Бір',320)
    b=join(code,'Екі',390)
    screen=page(1440,'#screen-'+code)
    report('0 / 4')
    b.context.set_offline(True)
    click(b,'answer1')
    click(b,'retry')
    expect(b.locator('#work')).to_contain_text('Кезекте')
    click(a,'answer2')
    expect(a.locator('#work')).to_contain_text('Қабылданды')
    report('1 / 4')
    click(teacher,'next')
    expect(teacher.locator('[data-do=model]')).to_be_visible()
    b.context.set_offline(False)
    b.wait_for_function('!JSON.parse(sessionStorage.classroom).pending')
    click(teacher,'prev')
    report('2 / 4 (50%)')
    report('1 / 2 (50%)')
    report('Елорда · 1 · 1 · 2')
    expect(screen.locator('#report')).to_contain_text('1 / 2 (50%)')
    assert 'Бір' not in screen.inner_text('#report') and 'Екі' not in screen.inner_text('#report')
    replay="""async choice=>{const {token,code}=JSON.parse(sessionStorage.classroom);
    return (await fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({op:'answer',step:0,choice,token,code})})).status}"""
    assert a.evaluate(replay,2)==200 and a.evaluate(replay,1)==409
    b.reload()
    expect(b.locator('#work')).to_contain_text('Қабылданды')
    click(teacher,'pause')
    expect(b.locator('#work')).to_contain_text('Үзіліс')
    click(teacher,'resume')
    click(teacher,'next')
    expect(b.locator('[data-do=model]')).to_be_visible()
    click(teacher,'closeRoom')
    expect(teacher.locator('#work')).to_contain_text('Аяқталды')
    assert a.evaluate(replay.replace('step:0','step:4'),1)==409
    csv=export(teacher,'csv').read_text()
    assert 'Елорда' in csv and '1998' in csv
    teacher.evaluate("HTMLIFrameElement.prototype.__defineSetter__('onload',function(){})")
    click(teacher,'pdf')
    teacher.wait_for_selector('iframe')
    doc=teacher.frames[-1].content()
    pdf=browser.new_page()
    pdf.set_content(doc)
    assert 'Ақмола' in pdf.inner_text('body')
    pdf.pdf(path='/tmp/classroom.pdf',format='A4')
    print('Live, reconnect, report OK',flush=True)
    teacher.on('dialog',lambda d:d.accept())
    click(teacher,'delete')
    teacher.wait_for_selector('#importAnswer')
    a=page(320)
    a.click('[data-tool=lesson]')
    a.context.set_offline(True)
    a.set_input_files('#importPlan',lesson)
    click(a,'answer2')
    result=export(a,'result')
    teacher.set_input_files('#importAnswer',result)
    report('Өзіндік жұмыс')
    report('1 / 2 (50%)')
    click(teacher,'review')
    expect(teacher.locator('#total')).to_contain_text('15 / 15')
    print('File exchange OK',flush=True)
    for w,height in [(320,740),(390,844),(768,1024),(1366,768),(1440,900),(1920,1080)]:
        teacher.set_viewport_size({'width':w,'height':height})
        for name in ['lesson','assistant']:
            teacher.click('dialog nav [data-do='+name+']')
            if w==320:
                teacher.screenshot(path='/tmp/'+name+'-320.png')
            assert teacher.eval_on_selector('dialog.atlas','el=>el.scrollWidth<=el.clientWidth+1'),(w,name)
    teacher.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    teacher.context.set_offline(True)
    teacher.reload()
    teacher.click('[data-tool=assistant]')
    for lang,terms in {
        'kk':['Тенге қашан енгізілді?', 'Елорда 1998 жылы көшті ме?', 'Ақмола','Марс','теңге бағамы'],
        'ru':['Когда ввели тенге?', 'Столицу перенесли в 1998 году?', 'Астана','Марс','курс тенге'],
        'en':['When was the tenge introduced?', 'Did the capital move in 1998?', 'Akmola','Mars','tenge rate'],
    }.items():
        teacher.select_option('dialog header select',lang)
        for j,q in enumerate(terms):
            teacher.fill('#query',q)
            click(teacher,'ask3')
            content=teacher.inner_text('#evidence')
            if j==0: assert all(k in content for k in ['1993-11-15','1393','1399']),content
            if j==1: assert '1997-12-10' in content and '1998-05-06' in content,content
            if j==2: assert '?' in content,content
            if j in (3,4): assert ['жеткіліксіз','недостаточно','Insufficient'][['kk','ru','en'].index(lang)] in content,content
    teacher.fill('#query','Akmola')
    for i in range(6): click(teacher,'ask'+str(i))
    teacher.check('#extended')
    click(teacher,'cite0')
    assert teacher.evaluate('document.activeElement.id')=='fragment0'
    teacher.evaluate('SourceAssistant.useLocal(()=>({ids:[999]}))')
    click(teacher,'ask1')
    expect(teacher.locator('#extended')).not_to_be_checked()
    click(teacher,'highlight0')
    assert teacher.input_value('#relief-event')=='e-1997-12-10'
    teacher.click('[data-tool=assistant]')
    teacher.fill('#query','Akmola')
    click(teacher,'ask1')
    click(teacher,'compare')
    assert {teacher.input_value('#cmp-a'),teacher.input_value('#cmp-b')}=={'1997','1998'}
    teacher.click('[data-tool=assistant]')
    teacher.fill('#query','tenge')
    click(teacher,'ask0')
    click(teacher,'test3')
    expect(teacher.locator('#study')).to_contain_text('What happened after')
    teacher.goto(url+'index.html?study-lang=ru#assistant')
    expect(teacher.locator('#atlas-title')).to_have_text('Помощник по документам')
    teacher.fill('#query','1997')
    click(teacher,'ask2')
    click(teacher,'keep0')
    expect(teacher.locator('#atlas-title')).to_have_text('Исследование')
    assert not errors,errors
    print('Offline sources, KB, citations OK')
    browser.close()
