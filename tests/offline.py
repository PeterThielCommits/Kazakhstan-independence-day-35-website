"""Run after build.py. Serve a disposable copy below a repository path."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import json
import shutil
import time
from playwright.sync_api import sync_playwright, expect, Error


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path.endswith('yurt.usdz'):
            time.sleep(0.8)
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            pass  # Cancelled by the download test.


with TemporaryDirectory() as tmp, sync_playwright() as api:
    root = Path(tmp, 'school')
    shutil.copytree('dist', root)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=tmp))
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/school/'
    browser = api.chromium.launch(executable_path=shutil.which('chromium'), args=['--disable-webgl'])
    ctx = browser.new_context(viewport=dict(width=320, height=740), reduced_motion='reduce')
    ctx.set_default_timeout(10000)
    ctx.set_offline(True)
    p = ctx.new_page()
    try:
        p.goto(url)
        raise AssertionError('Unexpected offline first visit')
    except Error as error:
        assert 'ERR_INTERNET_DISCONNECTED' in str(error)
    ctx.set_offline(False)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(url + 'en.html')
    p.evaluate("""()=>new Promise(resolve=>{
      const r=indexedDB.open('shezhire-study',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('profiles').put({rev:7,log:[],year:1998},1);
      r.onsuccess=()=>{r.result.close();resolve()}
    })""")
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.click('#offline')
    expect(p.locator('#pack-base')).to_contain_text('On device')
    assert p.evaluate('packages.scrollWidth<=packages.clientWidth')
    p.screenshot(path='/tmp/pack-320.png')
    def action(key):
        p.click('#pack-museum [data-action="'+key+'"]')
    action('download')
    p.wait_for_function("document.querySelector('#pack-museum progress').value > 0")
    action('cancel')
    expect(p.locator('#pack-museum')).to_contain_text('Resume')
    action('download')
    expect(p.locator('#pack-museum')).to_contain_text('On device')
    action('remove')
    expect(p.locator('#pack-museum progress')).to_have_attribute('value','0')
    model = root / 'assets/museum/yurt.glb'
    original = model.read_bytes()
    model.write_bytes(b'invalid')
    action('download')
    expect(p.locator('#packages [role=status]')).to_contain_text('verification failed')
    model.write_bytes(original)
    action('download')
    expect(p.locator('#pack-museum')).to_contain_text('On device')
    p.keyboard.press('Escape')
    expect(p.locator('#offline')).to_be_focused()
    p.close()
    ctx.set_offline(True)
    p = ctx.new_page()
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(url + 'index.html?study-lang=en#e-1997-12-10')
    expect(p.locator('#e-1997-12-10 details')).to_have_attribute('open','')
    p.wait_for_selector('#study-start')
    assert p.evaluate("""()=>new Promise(resolve=>{
      const r=indexedDB.open('shezhire-study');
      r.onsuccess=()=>{const q=r.result.transaction('profiles').objectStore('profiles').get(1);
      q.onsuccess=()=>resolve(r.result.version===2 && q.result.rev===7 && q.result.year===1998 && q.result.zoom===1)}
    })""")
    assert p.evaluate("fetch('assets/museum/yurt.glb').then(r=>r.ok)")
    p.click('#study [data-do=answer][data-value="2"]')
    p.wait_for_selector('#study .result')
    p.reload()
    p.wait_for_selector('#study .result')
    p.click('#study header summary')
    with p.expect_download() as event:
        p.click('#study [data-do=save]')
    assert len(json.loads(event.value.path().read_text())['log']) == 1
    with p.expect_download() as csv:
        p.click('#study [data-do=csv]')
    lines = csv.value.path().read_text(encoding='utf-8-sig').splitlines()
    assert len(lines) == 2 and '"Incorrect"' in lines[1]
    p.click('#study [data-do=pdf]')
    html = p.locator('iframe[srcdoc]').last.get_attribute('srcdoc')
    assert 'lang="en"' in html and 'Incorrect' in html
    paper = ctx.new_page()
    paper.set_content(html)
    paper.pdf(path='/tmp/progress5.pdf',prefer_css_page_size=True)
    paper.close()
    assert p.evaluate("""async()=> (await caches.keys()).length===1 &&
      (await (await caches.open((await caches.keys())[0])).keys()).every(r=>r.url.startsWith(location.origin+'/school/')&&!r.url.includes('room'))""")
    ctx.set_offline(False)
    # A missing file must leave the active release usable.
    index = root / 'offline-index.js'
    source = index.read_text()
    index.write_text(source.replace('const release = "', 'const release = "bad-').replace('"index.html"', '"missing.html"'))
    p.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)')
    p.wait_for_function('navigator.serviceWorker.getRegistration().then(r=>!r.installing&&!r.waiting)')
    ctx.set_offline(True)
    p.reload()
    p.wait_for_selector('#study .result')
    ctx.set_offline(False)
    index.write_text(source.replace('const release = "', 'const release = "next-'))
    p.evaluate('navigator.serviceWorker.getRegistration().then(reg=>reg.update()).then(()=>true)')
    p.wait_for_function('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)')
    assert p.locator('#study .result').count() == 1
    assert len(p.evaluate('caches.keys()')) == 2
    p.close()
    p = ctx.new_page()
    p.goto(url)
    p.wait_for_function("caches.keys().then(keys=>keys.length===1&&keys[0].includes('next-'))")
    p.wait_for_selector('#study .result')
    assert not errors, errors
    print('Nested scope, migration, partial transfer, integrity, offline quiz/export and staged update OK')
    browser.close()
    server.shutdown()
