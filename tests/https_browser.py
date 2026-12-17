"""Pin a disposable localhost certificate for the installability test."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import base64
import hashlib
import shutil
import ssl
import subprocess
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with TemporaryDirectory() as tmp, sync_playwright() as api:
    cert, key = Path(tmp,'localhost.pem'), Path(tmp,'key.pem')
    subprocess.run(['openssl','req','-x509','-nodes','-newkey','rsa:2048','-days','1',
                    '-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost',
                    '-keyout',key,'-out',cert],check=True,stderr=subprocess.DEVNULL)
    public = subprocess.check_output(['openssl','x509','-in',cert,'-pubkey','-noout'])
    der = subprocess.check_output(['openssl','pkey','-pubin','-outform','DER'],input=public)
    pin = base64.b64encode(hashlib.sha256(der).digest()).decode()
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='dist'))
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(cert,key)
    server.socket = tls.wrap_socket(server.socket,server_side=True)
    Thread(target=server.serve_forever,daemon=True).start()
    url = f'https://localhost:{server.server_port}/'
    b = api.chromium.launch(executable_path=shutil.which('chromium'),
                            args=['--disable-webgl','--ignore-certificate-errors-spki-list='+pin])
    p = b.new_page()
    p.goto(url+'en.html')
    p.wait_for_function('isSecureContext && !!navigator.serviceWorker.controller')
    cdp = p.context.new_cdp_session(p)
    manifest = cdp.send('Page.getAppManifest')
    assert not manifest['errors'],manifest['errors']
    assert p.evaluate('navigator.serviceWorker.ready.then(r=>r.scope)') == url
    p.evaluate('navigator.storage.estimate=async()=>({quota:100,usage:99})')
    p.click('#offline')
    p.click('#pack-museum [data-action=download]')
    expect(p.locator('#packages [role=status]')).to_have_text('Insufficient space')
    blocked = b.new_page()
    blocked.add_init_script("Object.defineProperty(window,'caches',{get(){throw new DOMException('Denied','SecurityError')}})")
    blocked.goto(url+'ru.html')
    blocked.click('#offline')
    expect(blocked.locator('#packages [role=status]')).to_have_text('Хранилище недоступно')
    print('HTTPS, manifest, storage denial and quota messages OK')
    b.close()
    server.shutdown()
