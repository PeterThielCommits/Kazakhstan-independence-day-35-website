"""Exercise local study state, legacy entry points and calendar scheduling."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import threading,shutil
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%server.server_port
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--disable-webgl'])
    ctx=b.new_context(reduced_motion='reduce',timezone_id='Asia/Almaty')
    ctx.set_default_timeout(6000)
    a=ctx.new_page()
    a.clock.set_fixed_time("2026-02-28T23:59:50+05:00")
    a.goto(url+'#study')
    a.wait_for_selector('#study-start')
    second=ctx.new_page()
    second.goto(url+'#study')
    second.wait_for_selector('#study-start')
    def click(action,v=None,page=a):
        page.locator('#study [data-do="%s"]'%action+('' if v is None else '[data-value="%s"]'%v)).first.click()
    def log():
        return a.evaluate("""async()=>new Promise(resolve=>{
          let r=indexedDB.open('shezhire-study');
          r.onsuccess=()=>{let q=r.result.transaction('profiles').objectStore('profiles').get(1);
          q.onsuccess=()=>resolve(q.result.log)};
        })""")
    def result():
        a.wait_for_selector('#study .result')
    click('answer',1);result()
    click('answer',2,second)
    second.wait_for_selector('#study .result')
    assert len(log())==1 and log()[0]['next']=='2026-03-01'
    second.close()
    click('continue')
    click('hint')
    a.wait_for_selector('#study .study-content b')
    click('answer',0);result()
    assert log()[1]['hint'] and log()[1]['next']=='2026-03-01'
    a.clock.set_fixed_time("2026-03-01T00:00:05+05:00")
    click('page',1)
    click('today')
    click('answer',1);result()
    assert log()[-1]['next']=='2026-03-04'
    click('page',7)
    click('answer',0);result()
    click('page',1)
    a.wait_for_selector('.skill .level3')
    a.clock.set_fixed_time("2026-03-04T05:00:05+05:00")
    click('today')
    click('answer',1);result()
    assert log()[-1]['next']=='2026-03-11'
    print('Concurrent tabs, midnight, 1/3/7 days and hints OK',flush=True)
    a.locator('#study header summary').click()
    with a.expect_download() as d:click('save')
    a.locator('#study [data-field=profile]').select_option('2')
    a.wait_for_selector('#study [data-do=skip]')
    click('skip')
    a.wait_for_selector('#study .study-content p:text("1/10")')
    click('page',1)
    a.wait_for_selector("#study .skill .level0")
    assert a.locator('#study .level0').count()==5
    a.locator('#study header summary').click()
    with a.expect_file_chooser() as file:click('load')
    a.on('dialog',lambda dialog:dialog.accept())
    file.value.set_files(d.value.path())
    a.wait_for_selector('.skill .level3')
    a.locator('#study header summary').click()
    click('reset')
    a.wait_for_selector('#study [data-do=skip]')
    assert len(log())==5
    click('page',6)
    a.locator('#case textarea').fill('test <b>draft</b>')
    a.locator('[name=verdict][value="1"]').check()
    a.locator('[name=ref][value="3"]').check()
    a.reload()
    a.wait_for_selector("#case textarea")
    assert a.locator("#case textarea").input_value()=="test <b>draft</b>"
    a.locator('#study [data-field=lang]').select_option('1')
    a.wait_for_selector('#study[lang=ru]')
    assert a.locator('#case textarea').input_value()=='test <b>draft</b>'
    a.locator('#case .primary').click()
    a.wait_for_selector('#study blockquote')
    assert '0/2' in a.locator('#study').inner_text() and not a.locator('#study blockquote b').count()
    print('Profiles, skip, backup/restore, reset, draft and wrong evidence OK',flush=True)
    a.goto(url+'#e-1997-12-10')
    a.wait_for_selector('#e-1997-12-10 details[open]')
    a.locator('#q').fill('акмола')
    a.wait_for_timeout(350)
    assert a.locator('#e-1997-12-10').is_visible()
    a.locator('#q').fill('')
    a.locator('[name=q3][value="2"]').check()
    a.locator('#quiz [data-target=e-1997-12-10] .q__check').click()
    a.locator('#quiz a[href="#study"]').click()
    result()
    assert '1998' in a.locator('#study .result').inner_text()
    print('Chronicle, search and quiz bridge OK',flush=True)
    for k in range(1,5):
        click('page',1)
        a.wait_for_selector('.skill')
        click('skill',k)
        a.wait_for_selector('[data-do=skill][aria-pressed=true][data-value="%d"]'%k)
        click('page',6)
        a.wait_for_selector('#case')
        a.locator('[name=verdict][value="%d"]'%[1,1,0,1,3][k]).check()
        for r in [2*k,2*k+1]:
            a.locator('[name=ref][value="%d"]'%r).check()
        a.locator('#case textarea').fill('test')
        a.locator('#case .primary').click()
        a.wait_for_selector('#study blockquote')
        assert '2/2' in a.locator('#study').inner_text()
        click('review')
        a.wait_for_selector('[aria-current=step][data-value="7"]')
        click('answer',[0,1,1,0,1][k])
        result()
        assert 'Верно' in a.locator('#study .result').inner_text()
    print('Four additional themes OK',flush=True)
    a.locator('[name=q6][value="2"]').check()
    a.locator('#quiz [data-id=quiz-6] .q__check').click()
    assert a.locator('#quiz [data-id=quiz-6]').get_attribute('data-ok')=='1'
    a.locator('#cmp-a').select_option('1997')
    a.locator('#cmp-b').select_option('1998')
    assert 'Ақмола' in a.locator('#cmp-ca').inner_text()
    assert 'Астана' in a.locator('#cmp-cb').inner_text()
    a.locator('#cmp-swap').click()
    assert a.locator('#cmp-a').input_value()=='1998'
    a.locator('#ord-check').click()
    assert a.locator('#ord-res').inner_text()
    a.locator('#tour-start').click()
    a.wait_for_selector('#tour')
    a.locator('#tour-x').click()
    a.wait_for_selector('#tour',state='hidden')
    a.locator('#yy-in').fill('1997')
    a.locator('#yy-in').press('Enter')
    with a.expect_download() as png:
        a.locator('#yy-out .card-ctl__btn').click()
    with open(png.value.path(),'rb') as image:
        assert image.read(8)==bytes.fromhex('89504e470d0a1a0a')
    static=b.new_page(java_script_enabled=False)
    static.goto(url+'#e-1997-12-10')
    assert static.locator('#e-1997-12-10').is_visible()
    assert static.locator('article.entry').count()==55
    print('Legacy quiz, compare, game, tour, PNG and static chronicle OK',flush=True)
    b.close()
server.shutdown()
