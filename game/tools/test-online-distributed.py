"""Run two copies on separate machines, with the same isolated TEST_QUEUE and different SIDE.
Serve the built Pages directory over localhost or set GAME_URL to the deployed build.
No accounts, keys, game console hooks, or direct access to battle state are used.
"""
from playwright.sync_api import sync_playwright
import hashlib, json, os, time
side=int(os.environ['SIDE'])
queue=hashlib.sha256(os.environ['TEST_QUEUE'].encode()).hexdigest()[:14]
url=os.getenv('GAME_URL','http://127.0.0.1:6161/')
args=['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
      '--disable-background-timer-throttling','--disable-renderer-backgrounding']
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/google-chrome'),args=args)
 pages=[]
 errors=[]
 def record_error(error):
  errors.append(str(error)[:120])
 try:
  for i in range(2):
   p=browser.new_page(viewport={'width':760,'height':360},has_touch=bool(side))
   pages.append(p)
   p.on('pageerror',record_error)
   p.on('response',lambda r:print('TURN issuer',r.status) if r.url.endswith('/functions/v1/hunt-turn') else None)
   p.on('request',lambda r:errors.append('unexpected solo ranking API') if 'rpc/hunt_v2_' in r.url else None)
   p.add_init_script("""{
    localStorage.setItem('shiosai-quality','minimum')
    const Native=window.RTCPeerConnection
    window.peers=[]
    window.RTCPeerConnection=class extends Native{
      constructor(config){super({...config,iceTransportPolicy:'relay'});window.peers.push(this)}
    }
   }""")
   p.goto(url,wait_until='domcontentloaded',timeout=90000)
   p.locator('[data-cmd=online]').click(timeout=90000)
   p.locator('[data-online=raid]').click()
   p.locator('.online-shell input').fill('RTC'+str(2*side+i))
   p.locator('[name=hunter]').select_option('greatsword')
   # Include the build id in the test queue. Other game clients cannot match this run by accident.
   p.locator('meta[name=game-build]').evaluate("(m,q)=>{m.content+='-test-'+q}",queue)
   p.locator('[data-online=match]').click()
   p.locator('.online-party b').first.wait_for(timeout=40000)
  for p in pages:
   p.wait_for_function("""()=>document.querySelectorAll('.online-party b').length===4 &&
     !document.querySelector('[data-online=ready]').disabled""",timeout=150000)
   if side:p.locator('[data-online=ready]').tap()
   else:p.locator('[data-online=ready]').click()
  print('4 seats, local players ready')
  for p in pages:
   if p.locator('[data-online=depart]').is_visible():
    p.locator('[data-online=depart]').click(timeout=90000)
    print('host departed')
  for p in pages:
   p.locator('.online-meter').wait_for(timeout=110000)
   paths=p.evaluate("""async()=>Promise.all(peers.filter(x=>x.connectionState==='connected').map(async pc=>{
    const r=await pc.getStats()
    const transport=[...r.values()].find(t=>t.type==='transport'&&t.selectedCandidatePairId)
    const pair=r.get(transport?.selectedCandidatePairId)
    return [r.get(pair?.localCandidateId)?.candidateType,r.get(pair?.remoteCandidateId)?.candidateType,
          [...r.values()].filter(t=>t.type==='data-channel'&&t.state==='open').length]
   }))""")
   print('selected',paths)
   assert paths and all(a==['relay','relay',2] for a in paths)
   await_ready=p.locator('#touch [data-action=attack]')
   p.keyboard.press('q')
   p.keyboard.down('w')
   if side and await_ready.is_visible():await_ready.tap()
   p.evaluate("""()=>{
     const timer=setInterval(()=>{
       if(!document.querySelector('.online-meter')){clearInterval(timer);return}
       for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code:'KeyJ'}))
     },220)
   }""")
  for p in pages:p.locator('[data-online=back]').wait_for(timeout=150000)
  entries=[p.evaluate("localStorage.getItem('megane-online-history-v1')") for p in pages]
  assert len(set(entries))==1 and entries[0]
  result=json.loads(entries[0])[0]
  damage=[s['stats']['damage'] for s in result['players']]
  print('outcome',result['win'],'secs',result['seconds'],'damage',damage,'sha256',hashlib.sha256(entries[0].encode()).hexdigest())
  assert len(damage)==4 and sum(damage)>0
  assert not result['win'] or sum(damage)==3675
  assert not errors,errors
  print('PASS')
 finally:
  for p in pages:
   try:print('UI',p.locator('body').inner_text(timeout=2500)[-180:])
   except Exception:pass
  browser.close()
