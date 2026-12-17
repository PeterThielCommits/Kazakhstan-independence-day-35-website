"""Compare a continuously driven orbit against an optional local Git revision."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from statistics import median
import math,os,shutil,subprocess,sys,tempfile
url=os.getenv('BASE_URL','http://127.0.0.1:8000/')
p=sync_playwright().start()
b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
out=Path(tempfile.mkdtemp(prefix='frames-'))
print(b.version,out,flush=True)
for rev in sys.argv[1:]+['work']:
    t=b.new_page()
    if rev!='work':
        for filename in ['index.html','js/main.js','js/relief3d.js','js/models3d.js','js/lab.js']:
            body=subprocess.check_output(['git','show',rev+':'+filename])
            t.route(url+('' if filename=='index.html' else filename),
                    lambda route,request,body=body,filename=filename:route.fulfill(body=body,content_type='text/html' if filename.endswith('.html') else 'application/javascript'))
    for w,h in [(390,844),(1366,768)]:
        t.set_viewport_size(dict(width=w,height=h))
        t.goto(url)
        t.wait_for_function('window.Relief3D?.active')
        t.wait_for_timeout(2800)
        t.screenshot(path=out/(rev+str(w)+'.png'))
        times=t.evaluate("""async()=>{
          const el=document.querySelector('.relief3d'),r=el.getBoundingClientRect()
          let now=performance.now(),times=[]
          for(let i=0;i<32;i++){
            document.querySelector('[data-act='+(i%2?'left':'right')+']').click()
            await new Promise(requestAnimationFrame)
            let end=performance.now()
            if(i>=2)times.push(end-now)
            now=end
          }
          return times
        }""")
        print(rev,w,'median',round(median(times),1),'p95',round(sorted(times)[math.ceil(len(times)*.95)-1],1),flush=True)
    t.close()
b.close();p.stop()
