"""Measure one real Pages build in a fresh local browser profile, with offline rankings."""
import functools
import http.server
import json
import os
import statistics
import sys
import threading
from playwright.sync_api import sync_playwright

class QuietFiles(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def copyfile(self,source,destination):
        try:
            while block:=source.read(65536):
                destination.write(block)
                with self.server.counter_lock:
                    self.server.body_bytes+=len(block)
        except (BrokenPipeError,ConnectionResetError):
            pass

def run(directory,skin_count,actor_count,extra_ui=True,auto_intro=False):
    handler=functools.partial(QuietFiles,directory=directory)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),handler)
    server.body_bytes=0
    server.counter_lock=threading.Lock()
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=os.environ.get('HUNT_CHROMIUM'),args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--autoplay-policy=no-user-gesture-required'])
        page=browser.new_page(viewport={'width':844,'height':390})
        page.set_default_timeout(20000)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.route('https://**/*',lambda route:route.fulfill(json=[]))
        page.add_init_script("""if(location.protocol.startsWith('http')){
          localStorage.setItem('megane-hunt:first-quest-controls:v1','1');
          localStorage.setItem('megane-hunt-event-clears','["cactus-revenge"]');
          localStorage.setItem('shiosai-quality','high');
          window.gpu={};for(const kind of ['Buffer','Texture','Framebuffer','Renderbuffer','Program']){
            const live=new WeakSet(),p=WebGL2RenderingContext.prototype;
            for(const op of ['create','delete']){const name=op+kind,original=p[name];
              p[name]=function(...a){const result=original.apply(this,a);
                if(op==='create'&&result){live.add(result);gpu[kind]=(gpu[kind]||0)+1}
                if(op==='delete'&&a[0]&&live.delete(a[0]))gpu[kind]--;
                return result}
            }
          }
        }""")
        origin='http://127.0.0.1:'+str(server.server_port)
        locate=lambda selector:page.locator(selector).first
        ready=lambda selector:locate(selector).wait_for(state='visible')
        click=lambda selector:locate(selector).evaluate('(e)=>e.click()')
        clock=lambda:page.evaluate('performance.now()')
        m={'viewport':[844,390],'quality':'high','browser':browser.version}
        try:
            page.goto(origin,wait_until='domcontentloaded');ready('[data-cmd=quest-menu]')
            m['bootMs']=clock()
            m['initialJsBytes']=page.evaluate("performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.endsWith('.js')).reduce((s,r)=>s+r.encodedBodySize,0)")
            click('[data-cmd=quest-menu]')
            if actor_count:
                t=clock();click('[data-directory]');ready('.skin-library [data-cards] button')
                m['directoryMs']=clock()-t
                locate('dialog input[name=name]').fill('検証用monster');ready('dialog [data-cards] button');click('dialog [data-close]')
            click('[data-cmd=normal-entry]');t=clock();click('[data-story]');ready('[data-guild-quest]')
            m['questScreenMs']=clock()-t;m['quest']=locate('[data-guild-quest]').get_attribute('data-guild-quest')
            click('[data-guild-quest]');t=clock();click('[data-cmd=start]');ready('[data-cmd=deploy]');m['characterScreenMs']=clock()-t
            if extra_ui:
                t=clock();click('[data-wardrobe]');ready('dialog [data-cards] button');m['skinScreenMs']=clock()-t
                if skin_count:
                    target='検証衣装'+str(skin_count-3).zfill(6)
                    t=clock();locate('dialog input[name=search]').fill(target)
                    ready('dialog [data-cards] button:has-text("'+target+'")');m['skinSearchMs']=clock()-t
                    t=clock();click('dialog [data-cards] button')
                    apply=locate('dialog [data-preview] button:last-child')
                    page.wait_for_function("document.querySelector('dialog [data-preview] button:last-child')?.disabled===false")
                    m['skinPreviewMs']=clock()-t
                    click('dialog [data-preview] button:first-of-type')
                    t=clock();apply.evaluate('(b)=>b.click()');page.locator('dialog').wait_for(state='detached');m['fixtureEquipMs']=clock()-t
                else:click('dialog [data-close]')
            t=clock();click('[data-skin=moss_knight]');ready('[data-skin=moss_knight][aria-pressed=true]');m['realSkinEquipMs']=clock()-t
            t=clock();click('[data-cmd=deploy]');ready('body[data-screen=battle]');m['firstBattleMs']=clock()-t
            page.wait_for_timeout(400)
            intervals=page.evaluate("""async()=>{let a=[],last=await new Promise(requestAnimationFrame);for(let i=0;i<40;i++){const n=await new Promise(requestAnimationFrame);a.push(n-last);last=n}return a}""")
            m['fps']=1000/statistics.mean(intervals);m['meanFrameMs']=statistics.mean(intervals);m['p95FrameMs']=sorted(intervals)[37]
            cdp=page.context.new_cdp_session(page);cdp.send('HeapProfiler.collectGarbage')
            m['heapBytes']=page.evaluate('performance.memory.usedJSHeapSize');m['gpuObjects']=page.evaluate('gpu')
            m['battleServedBodyBytes']=server.body_bytes
            m['battleTransferBytes']=page.evaluate("performance.getEntriesByType('resource').reduce((s,r)=>s+r.transferSize,0)")
            click('#pause');t=clock();click('[data-cmd=retry]');ready('body[data-screen=battle]');m['repeatBattleMs']=clock()-t
            click('#pause');click('[data-cmd=title]');click('[data-cmd=movies]');t=clock();click('[data-movie=galdhand]')
            try:
                page.wait_for_function("document.querySelector('#premiere-video').currentTime>0",arg=None,timeout=5000)
                m['movieMs']=clock()-t
            except Exception as exc:m['movieError']=str(exc).splitlines()[0]
            m['totalServedBodyBytes']=server.body_bytes
            m['totalTransferBytes']=page.evaluate("performance.getEntriesByType('resource').reduce((s,r)=>s+r.transferSize,0)")
            m['localStorageUtf8Bytes']=page.evaluate("new Blob([JSON.stringify(localStorage)]).size")
            m['indexedDBEstimateBytes']=page.evaluate("navigator.storage.estimate().then(s=>s.usageDetails?.indexedDB??0)")
            if auto_intro:
                page.goto(origin,wait_until='domcontentloaded')
                for selector in ['[data-cmd=quest-menu]','[data-cmd=normal-entry]','[data-cmd=story-next]','[data-story=earth-invasion]','[data-guild-quest=earth_invasion_003]','[data-cmd=start]']:
                    ready(selector);click(selector)
                ready('[data-cmd=deploy]');t=clock();click('[data-cmd=deploy]')
                page.wait_for_function("!document.querySelector('#premiere').hidden && document.querySelector('#premiere-video').currentTime>0",timeout=30000)
                m['autoMovieDeployMs']=clock()-t
            m['errors']=errors
            return m
        finally:browser.close();server.shutdown();server.server_close()

if __name__=='__main__':
    print(json.dumps(run(sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),'--legacy' not in sys.argv,'--auto-intro' in sys.argv),ensure_ascii=False))
