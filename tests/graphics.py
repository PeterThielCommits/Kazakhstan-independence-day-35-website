"""Chromium software-renderer smoke and profile, localhost only."""
import os, shutil, tempfile, statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
url=os.getenv('BASE_URL','http://127.0.0.1:8000/')
p=sync_playwright().start()
b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
t=b.new_page(viewport=dict(width=1366,height=768),reduced_motion='reduce')
out=Path(tempfile.mkdtemp(prefix='graphics-'))
print(out,b.version,flush=True)
errors=[]
t.on('pageerror',lambda e: errors.append(str(e)))
t.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
t.add_init_script("""window.metrics={lcp:0,cls:0,events:{}};
for(const type of ['largest-contentful-paint','layout-shift','event'])new PerformanceObserver(l=>l.getEntries().forEach(e=>{
 if(type==='largest-contentful-paint')metrics.lcp=e.startTime;
 if(type==='layout-shift'&&!e.hadRecentInput)metrics.cls+=e.value;
 if(type==='event'&&e.interactionId)metrics.events[e.interactionId]=Math.max(metrics.events[e.interactionId]||0,e.duration)
})).observe({type,buffered:true,durationThreshold:16})
window.draws=0;const old=WebGL2RenderingContext.prototype.drawArrays;
WebGL2RenderingContext.prototype.drawArrays=function(...args){draws++;return old.apply(this,args)}""")
ev=t.evaluate
t.goto(url)
for name in ['cold','warm']:
    if name=='warm':t.reload()
    t.wait_for_timeout(1300)
    t.screenshot(path=out/(name+'.png'))
    print(name,ev('metrics'),flush=True)
assert ev('Relief3D.active')
t.wait_for_timeout(1000)
count=ev('draws')
t.wait_for_timeout(750)
assert ev('draws')==count,(count,ev('draws'))
t.select_option('#relief-event','e-1997-12-10')
t.evaluate('scrollTo(0,0)')
t.wait_for_timeout(450)
t.screenshot(path=out/'focus.png')
assert t.url.endswith('#e-1997-12-10')
for act in ('in','out','reset'):
    t.locator('[data-act="'+act+'"]').click(click_count=1 if act=='reset' else 6)
def restore(selector):
    ev("""s=>{const gl=document.querySelector(s).getContext('webgl2');window.lose=gl.getExtension('WEBGL_lose_context');lose.loseContext()}""",selector)
    t.wait_for_timeout(400)
    if selector=='.relief3d':assert not ev('Relief3D.active')
    ev('lose.restoreContext()')
    t.wait_for_timeout(1100)
    t.wait_for_selector(selector)
restore('.relief3d')
assert ev('Relief3D.active')
metrics=ev('metrics')
events=sorted(metrics.pop('events').values(),reverse=True)
print('idle, zoom, restore',metrics,'recorded interactions',len(events),
      'lab INP (ms)',events[len(events)//50] if events else 'n/a',flush=True)
cdp=t.context.new_cdp_session(t)
def memory():
    cdp.send('HeapProfiler.collectGarbage')
    print(cdp.send('Memory.getDOMCounters'),cdp.send('Runtime.getHeapUsage')['usedSize'],flush=True)
for i in range(21):
    ev("Atlas.open('museum')")
    t.select_option('#object',str(i%8))
    t.wait_for_selector('.model canvas')
    if i==7:
        t.locator('[data-do=front]').click()
        t.screenshot(path=out/'sphere.png')
        restore('.model canvas')
    ev('Atlas.dlg.close()');t.wait_for_timeout(75)
    if i in (0,8,20):memory()
assert not errors,errors
b.close();p.stop()
