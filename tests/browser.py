import sys, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--disable-webgl'])
    for width,height in [(320,740),(1440,900)]:
        p=browser.new_page(viewport=dict(width=width,height=height), reduced_motion='reduce')
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(3500)
        p.goto(base)
        if len(sys.argv)>1: p.screenshot(path=f'{sys.argv[1]}/{width}.png')
        def loc(s): return p.locator(s)
        def click(s): loc(s).first.evaluate('e=>e.click()')
        assert loc('.entry').count()==55 and loc('.m3d').count()==6
        assert loc('.rn__y').count()==36 and loc('.anchor').count()>0
        click('#tour-start'); assert loc('#tour').is_visible()
        click('#tour-play')
        for _ in range(10): click('#tour-next')
        assert loc('#tour').is_hidden() and p.evaluate('document.activeElement.id')=='tour-start'
        if width==320:
            p.click('.nav__toggle')
            assert loc('.nav__toggle').get_attribute('aria-expanded')=='true'
            p.keyboard.press('Escape')
            assert loc('.nav__toggle').get_attribute('aria-expanded')=='false'
        p.goto(base+'#e-1997-12-10')
        p.wait_for_selector('#e-1997-12-10 details[open]')
        p.fill('#q','акмола')
        assert loc('#e-1997-12-10').is_visible() and loc('.entry:visible').count()<55
        p.fill('#q','zzz')
        click('.src-item__used a[href="#e-1998-05-06"]')
        p.wait_for_selector('#e-1998-05-06 details[open]')
        assert not loc('#q').input_value()
        p.go_back()
        p.wait_for_url('**/#e-1997-12-10')
        p.go_forward()
        p.wait_for_url('**/#e-1998-05-06')
        click('.chip')
        assert 0<loc('.entry:visible').count()<55
        click('#reset')
        click('.bowl__bar button')
        loc('.ph img').scroll_into_view_if_needed()
        p.wait_for_function('document.querySelector(".ph img").naturalWidth > 0')
        click('.ph__open'); assert loc('#lb').is_visible()
        p.keyboard.press('Escape')
        for q in loc('.q').all():
            q.locator('input').nth(int(q.get_attribute('data-answer'))).evaluate('e=>e.click()')
            q.locator('button').evaluate('e=>e.click()')
            assert q.get_attribute('data-ok')=='1'
        click('#quiz-reset')
        assert loc('.q--done').count()==0
        assert loc('.ord__i').count()==6
        assert not loc('.ord__i[data-d^="2026"]').count()
        click('#ord-check'); click('#ord-new')
        p.fill('#yy-in','2002'); click('#yy-form button')
        assert loc('#yy-out').inner_text()
        p.select_option('#cmp-a','1997'); p.select_option('#cmp-b','1998'); click('#cmp-swap')
        assert loc('#cmp-a').input_value()=='1998'
        with p.expect_download() as dl: click('#cmp-ca .card-ctl__btn')
        assert dl.value.path().read_bytes().startswith(b'\x89PNG')
        assert not errors,errors
        assert p.evaluate("document.documentElement.scrollWidth") == width, p.evaluate("Array.from(document.querySelectorAll('*'),e=>[e.className,e.getBoundingClientRect().right]).filter(x=>x[1]>innerWidth).slice(-6)")
        print(width,'OK',p.evaluate('document.documentElement.scrollWidth'))
    p=browser.new_page(java_script_enabled=False,viewport=dict(width=320,height=740),reduced_motion='reduce')
    p.goto(base+'#e-1997-12-10')
    loc('#e-1997-12-10 summary').focus(); p.keyboard.press('Enter')
    assert loc('#e-1997-12-10 .entry__body').is_visible()
    for lang in ('en','ru'):
        p.goto(base+lang+'.html#e-1997-12-10')
        assert loc('#e-1997-12-10').is_visible() and loc('article').count()==55
        assert p.evaluate('document.documentElement.scrollWidth')==320
    p=browser.new_page()
    p.goto(base+'manifest.webmanifest')
    p.evaluate("""() => new Promise((resolve,reject)=>{
        const req=indexedDB.open('shezhire',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('attempts',{keyPath:'id'}).add({
          id:'old',question:'quiz-1',version:1,time:'2025-01-01T00:00:00.000Z',
          choice:'a1991',result:true,hints:0,next:null
        });
        req.onsuccess=()=>{req.result.close();resolve()};
        req.onerror=()=>reject(req.error);
    })""")
    p.goto(base+'#e-1997-12-10')
    assert loc('[lang=en]').get_attribute('href').endswith('#e-1997-12-10')
    import json
    def export():
        with p.expect_download() as dl: click('#backup')
        return dl.value.path()
    def attempts(): return json.loads(export().read_text())['attempts']
    assert attempts()[0]['profile']=='local'
    click('input[name=q3]'); click('.q:nth-child(3) button')
    p.wait_for_function("document.querySelector('#save-state').textContent.includes('сақталды')")
    p.reload()
    path=export()
    rows=json.loads(path.read_text())['attempts']
    assert len(rows)==2 and any(not r['result'] for r in rows)
    p=browser.new_page()
    p.goto(base)
    for _ in range(2):
        p.set_input_files('#restore',path)
        p.wait_for_function("document.querySelector('#save-state').textContent.includes('сақталды')")
        assert attempts()==rows
        p.reload()
    rows[0]['result']=not rows[0]['result']
    p.set_input_files('#restore',dict(name='bad.json',mimeType='application/json',buffer=json.dumps(dict(version=1,attempts=rows)).encode()))
    p.wait_for_function("document.querySelector('#save-state').textContent.includes('жарамсыз')")
    assert attempts()!=rows
    p=browser.new_page()
    p.add_init_script("Object.defineProperty(window,'indexedDB',{get(){throw Error('disabled')}})")
    p.goto(base)
    click('input[name=q1]'); click('.q__check')
    assert len(attempts())==1
    p.goto(base+'#e-2015-09-02')
    bowl = loc('.bowl canvas')
    assert loc('#archive-photo').is_hidden()
    p.emulate_media(reduced_motion='reduce')
    bowl.scroll_into_view_if_needed()
    bowl.focus()
    p.wait_for_function('(()=>{let c=document.querySelector(".bowl canvas");return c.getContext("2d").getImageData(c.width/2,c.height/2,1,1).data[3]})()')
    initial = bowl.screenshot()
    box = bowl.bounding_box()
    p.mouse.move(box['x'] + box['width']*.25,box['y'] + box['height']*.5)
    p.mouse.down()
    p.mouse.move(box['x'] + box['width']*.75,box['y'] + box['height']*.5,steps=4)
    p.mouse.up()
    assert bowl.screenshot() != initial
    bowl.press('Home')
    assert bowl.screenshot() == initial
    click('.bowl__bar button')
    photo = loc('.ph img')
    original = photo.get_attribute('src')
    # DevTools "Edit as HTML" replaces the entire node.
    photo.evaluate("""e=>e.outerHTML='<img src="assets/favicon.svg" alt="preview">'""")
    p.get_by_text('Осы браузерде сақтау',exact=True).click()
    p.reload()
    click('.bowl__bar button')
    photo.scroll_into_view_if_needed()
    p.wait_for_function('document.querySelector(".ph img").currentSrc.endsWith("favicon.svg")')
    click('.ph__open')
    assert loc('#lb img').evaluate('e=>e.src.endsWith("favicon.svg")')
    p.keyboard.press('Escape')
    p.get_by_text('Түпнұсқаға оралу',exact=True).click()
    assert photo.get_attribute('src') == original
    p.set_viewport_size(dict(width=632,height=729))
    p.emulate_media(reduced_motion='no-preference')
    p.locator('.ph__motion[aria-pressed=true]').wait_for()
    photo.evaluate('e=>e.scrollIntoView({block:"center",behavior:"instant"})')
    rect = loc('.ph__open').bounding_box()
    loc('.ph__open').hover(position=dict(x=rect['width']*.8,y=rect['height']*.25))
    p.wait_for_function('document.querySelector(".ph__open").style.transform.includes("rotateY")')
    p.mouse.move(3,3)
    p.wait_for_function('!document.querySelector(".ph__open").style.transform')
    loc('.ph__editor summary').click()
    field = loc('.ph__editor input[type=text]')
    field.fill(base+'assets/icon-192.png')
    field.press('Enter')
    loc('.ph__save').wait_for()
    assert photo.evaluate('e=>e.naturalWidth') == 192
    loc('.ph__editor summary').click()
    loc('.ph__editor input[type=file]').set_input_files('assets/icon-512.png')
    p.wait_for_function('document.querySelector(".ph img").naturalWidth === 512')
    loc('.ph__save').click()
    p.reload()
    click('.bowl__bar button')
    photo.scroll_into_view_if_needed()
    p.wait_for_function('document.querySelector(".ph img").naturalWidth === 512')
    loc('.ph__reset').click()
    assert photo.get_attribute('src') == original
    print('Photo tilt, HTML replacement, URL and file persistence OK')
    print('No JS, locales, migration, restore, deduplication, fallback OK')
    browser.close()
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    p=browser.new_page(viewport=dict(width=1920,height=1080),reduced_motion='reduce')
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base,timeout=90000)
    p.wait_for_function('window.Relief3D && Relief3D.active',timeout=60000)
    assert loc('.m3d.is-on').count()==6
    p.goto(base+'#e-1997-12-10')
    p.wait_for_selector('#minimap.is-on',timeout=20000)
    click('.minimap__x')
    loc('.m3d__stage').first.focus()
    p.keyboard.press('ArrowRight')
    assert loc('.m3d canvas').count()>0
    assert not errors,errors
    print('Software WebGL, minimap, models OK')
    browser.close()
