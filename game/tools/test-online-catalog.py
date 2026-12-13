from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--disable-background-timer-throttling'])
 host=b.new_page()
 guest=b.new_page() if os.getenv('SYNC') else None
 errors=[]
 for p in [host,guest]:
  if p:p.on("pageerror",lambda e:errors.append(str(e)))
 def init():
  for p in [guest,host]:
   if not p:continue
   p.goto('http://127.0.0.1:6161/?balance-harness&test')
   p.wait_for_function('window.huntBalance!==undefined')
   result=p.evaluate("async()=>{window.run=await import('/tools/test-online-catalog.mjs');return [run.ids(),run.hunters]}")
  if guest:
   offer=host.evaluate("()=>run.pair()")
   answer=guest.evaluate("o=>run.pair(o)",offer)
   host.evaluate("a=>run.answer(a)",answer)
   for p in [host,guest]:p.wait_for_function("run.ready()")
  return result
 ids,hunters=init()
 print(len(ids),ids)
 for i,args in enumerate([(id,'greatsword') for id in ids]+[('monster001',x) for x in hunters]):
  if i and i%5==0:init()
  if guest:guest.evaluate("([id,h])=>run.check(id,h,true)",args)
  result=host.evaluate("([id,h])=>run.check(id,h)",args)
  if guest:
   guest.wait_for_function("t=>run.state().tick===t",arg=result['final']['tick'],timeout=8000)
   actual=guest.evaluate("run.state()")
   result['received']=actual.pop('received')
   assert result['received']>20 and actual==result['final'],(args,actual,result)
  assert not errors,errors
  print(result)
 b.close()
