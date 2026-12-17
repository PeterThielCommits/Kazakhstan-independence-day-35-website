"""Run from the site root with Python Playwright and system Chromium."""
import os, threading, shutil
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%server.server_port
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'] if os.getenv('GL') else ['--disable-webgl'])
    for lang,w in enumerate(([390,1366,1920] if os.getenv("GL") else [320,768,1440])):
        ctx=b.new_context(viewport=dict(width=w,height={390:844,768:1024,1366:768,1440:900,1920:1080}.get(w,740)),reduced_motion='reduce')
        a=ctx.new_page()
        a.set_default_timeout(45000 if os.getenv('GL') else 9000)
        errors=[]
        a.on('response',lambda response:errors.append(f'{response.status} {response.url}')
             if response.url.startswith(url) and response.status>=400 else None)
        a.on('pageerror',lambda e:errors.append(str(e)))
        a.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)
        language=['kk','ru','en'][lang]
        a.goto(url+(language+'.html' if lang else ''))
        if lang:
            a.locator('a[href*="study-lang"][href$="#study"]').click()
        else:
            a.locator('#study-start').click()
        a.wait_for_selector(f'#study[lang="{language}"]')
        a.evaluate('navigator.serviceWorker.ready.then(()=>true)')
        a.wait_for_function('navigator.serviceWorker.controller !== null')
        ctx.set_offline(True)
        def click(key,v=None):
            s='#study [data-do="'+key+'"]'
            if v is not None:s+='[data-value="%s"]'%v
            a.locator(s).first.click()
        def page(n):
            a.wait_for_selector('#study [aria-current=step][data-value="%d"]'%n)
            assert a.evaluate('document.body.scrollWidth<=innerWidth'),(lang,n)
        page(0)
        click('answer',2)
        a.wait_for_selector('#study .result')
        assert '1997-12-10' in a.locator('#study').inner_text()
        click('page',1);page(1)
        assert a.locator('.skill .level1').count()==1
        click('page',2);page(2)
        assert a.locator('.study-terrain .pin').count()==2
        click('page',3);page(3)
        assert a.locator('.geo').count()==2
        if os.getenv("CAPTURE"):a.locator("#study").screenshot(path="/tmp/map%d.png"%w)
        assert a.locator('.maps article:first-child .geo path').count()==2
        assert a.locator('.maps article:last-child .geo path').count()==1
        assert ['Ақмола','Акмола','Akmola'][lang] in a.locator('.maps article:first-child').inner_text()
        click('swap')
        a.wait_for_selector('.maps article:first-child h3:text("1998")')
        assert ['Астана','Астана','Astana'][lang] in a.locator('.maps article:first-child').inner_text()
        click('swap')
        a.wait_for_selector('.maps article:first-child h3:text("1997")')
        click('plus')
        a.wait_for_selector('.geo g[transform*="scale(1.5)"]')
        assert a.locator('.geo g[transform*="scale(1.5)"]').count()==2
        yr=a.locator('#study input[type=number]').first
        yr.fill('2000')
        yr.press('Enter')
        yr.blur()
        a.wait_for_selector('.maps article:first-child h3:text("2000")')
        assert a.locator('.maps article:first-child details').count()==0
        click('home')
        a.wait_for_selector('.maps article:first-child h3:text("1997")')
        click('page',4);page(4)
        assert a.locator('.cards a[href*="adilet"]').count()==2
        click('page',5);page(5)
        click('doc',0);page(4)
        click('page',6);page(6)
        a.locator('[name=verdict][value="1"]').check()
        for i in [0,1]:a.locator('[name=ref][value="%d"]'%i).check()
        a.locator('#case textarea').fill('1997 → 1998')
        a.locator('#case .primary').click()
        a.wait_for_selector('#study blockquote')
        assert '2/2' in a.locator('#study').inner_text()
        click('review');page(7)
        click('answer',0)
        a.wait_for_selector('#study .result')
        assert a.evaluate('Course.day(new Date(),1)') in a.locator('#study').inner_text()
        a.reload();page(7)
        assert a.locator('#study .result').count()==1
        assert a.locator('.entry').count()==55
        if os.getenv('GL'):
            # Direct links defer WebGL until the stage comes into view.
            a.locator('#stage').scroll_into_view_if_needed()
            a.wait_for_function('Relief3D.active')
        webgl=a.evaluate('Relief3D.active')
        assert not errors,errors
        assert webgl==bool(os.getenv('GL'))
        print(lang,w,'offline OK, WebGL',webgl,flush=True)
        ctx.close()
    b.close()
server.shutdown()
