"""Browser test. Run against a dev server backed by an isolated room service."""
import asyncio,os,sys
from playwright.async_api import async_playwright
N=int(sys.argv[1]) if len(sys.argv)>1 else 2
MODE=os.getenv('MODE','raid')
CHARS=os.getenv('HUNTER','flare').split(',')
def hunter(i):return CHARS[i%len(CHARS)]
URL=os.getenv('GAME_URL','http://127.0.0.1:6161/?test')
args=['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--disable-background-timer-throttling','--disable-renderer-backgrounding']
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=args)
  pages=[];errors=[];rankings=[]
  async def visit(i):
   p=await b.new_page(viewport={'width':760,'height':360},has_touch=i%2==1)
   pages.append(p)

   def error(e):print(i,e);errors.append(str(e))
   p.on('pageerror',error)
   p.on('console',lambda m:print(i,m.type,m.text[:200]) if m.type=='error' or 'online ' in m.text else None)
   p.on('request',lambda req:rankings.append(req.url) if 'rpc/hunt_v2_' in req.url else None)
   if os.getenv('IMPAIR'):
    await p.add_init_script('''{
      const send=RTCDataChannel.prototype.send
      RTCDataChannel.prototype.send=function(data){
        if(this.label==='state'&&JSON.parse(data).n%8===0)return
        setTimeout(()=>{if(this.readyState==='open')send.call(this,data)},45)
      }
    }''')
   if os.getenv('REQUIRE_RELAY'):
    # Preserve the production ICE credentials. Force relay and verify the selected path.
    await p.add_init_script('''{
      const NativePeer = RTCPeerConnection
      window.RTCPeerConnection=class extends NativePeer {
        constructor(config){super({...config,iceTransportPolicy:'relay'})}
      }
    }''')
   invitation=''
   if os.getenv('INVITE') and i:
    await pages[0].locator('[data-online=share]').wait_for()
    await pages[0].evaluate("()=>{Object.defineProperty(navigator,'share',{value:async({url})=>{window.invite=url},configurable:true})}")
    await pages[0].locator('[data-online=share]').click()
    invitation=await pages[0].evaluate("window.invite")
    assert '#coop=' in invitation
   await p.goto(invitation or URL,wait_until='domcontentloaded')
   await p.wait_for_function('!!window.huntTest',timeout=60000)
   if os.getenv("HEADLESS_FAST"):await p.evaluate("huntTest.renderer.render=()=>{}")
   if len(CHARS)>1:
    # Unlock only the isolated test browser. Verify this progress survives the session.
    await p.evaluate("""async()=>{
      const guild=await import('/src/guild.ts')
      for(const story of guild.guildStories)for(const q of story.quests)guild.clearGuildQuest(q,guild.readGuildProgress(story),story)
      window.saved=JSON.stringify(guild.storyProgress())
    }""")
   if not invitation:await p.locator('[data-cmd=online]').click()
   if MODE=='raid' and not invitation:await p.locator('[data-online=raid]').click()
   await p.locator('.online-shell input').fill('テスト'+str(i))
   await p.locator('[name=hunter]').select_option(hunter(i))
   if i==0:await p.screenshot(path='/tmp/lobby.png')
   await p.locator('[data-online=friend]' if os.getenv('INVITE') else '[data-online=match]').click()
  try:
   for i in range(N):await visit(i)
   print('joined')
   for j in range(65):
    await asyncio.sleep(1)
    values=await asyncio.gather(*[p.locator('.online-shell').inner_text() for p in pages])
    if j%4==0:print(j,values)
    if all(str(N)+' / 4' in v and 'P2P接続中' not in v for v in values):break
   await pages[0].screenshot(path='/tmp/party.png')
   for p in pages:await p.locator('[data-online=ready]').click(timeout=12000)
   host=next(p for p,v in zip(pages,values) if '全員の準備' in v)
   await host.locator('[data-online=depart]').click(timeout=35000)
   for p in pages:await p.wait_for_function('!!window.coopTest',timeout=50000)
   print('started')
   print(await host.evaluate("""async()=>{const h=coopTest;return Promise.all([...h.net.peers.values()].map(async l=>{const s=await l.pc.getStats();return [...s.values()].filter(a=>a.type==='local-candidate').map(x=>x.candidateType)}))}"""))
   if os.getenv('REQUIRE_RELAY'):
    for p in pages:
     paths=await p.evaluate('''async()=>Promise.all([...coopTest.net.peers.values()].map(async link=>{
       const s=await link.pc.getStats()
       const t=[...s.values()].find(o=>o.type==='transport'&&o.selectedCandidatePairId)
       const pair=s.get(t?.selectedCandidatePairId)
       return [s.get(pair?.localCandidateId)?.candidateType,s.get(pair?.remoteCandidateId)?.candidateType,
         link.reliable?.readyState,link.fast?.readyState]
     }))''')
     print('selected paths',paths)
     assert paths and all(x==['relay','relay','open','open'] for x in paths),paths
   await pages[-1].screenshot(path='/tmp/live.png')
   if os.getenv("DEFENSE"):
    assert N==2 and hunter(0)==hunter(1)=='greatsword'
    guest=next(p for p in pages if p!=host)
    # Fixture controls enemy strike timing only. Guest input still travels over RTC.
    await host.evaluate("""()=>{
      const h=coopTest
      h.boss.coopStep=()=>{}
      h.gimmick=()=>{}
      const remote=h.seats.find(s=>s!==h.me)
      window.remote=remote
      window.hit=()=>remote.b.coopImpact(30,h.boss.m,'fixture')
      const after=h.simulate.bind(h)
      h.simulate=yaw=>{
        after(yaw)
        if(window.probe==='guard'&&remote.b.coopGuard){window.probe='';hit()}
        if(window.probe==='dodge'&&remote.b.playerState==='dodge'&&remote.b.coopTime>.05){window.probe='';hit()}
      }
    }""")
    await host.evaluate("window.probe='guard'")
    await guest.keyboard.down('l')
    await host.wait_for_function("remote.stats.guards===1",timeout=5000)
    await guest.keyboard.up('l')
    await asyncio.sleep(.7)
    await host.evaluate("window.probe='dodge'")
    await guest.keyboard.press('Space')
    await host.wait_for_function("remote.stats.dodges===1",timeout=5000)
    await asyncio.sleep(.8)
    print("GUARD DODGE PASS")
    await host.evaluate("""()=>{
      const h=coopTest
      remote.b.remainingPotions=2
      for(const s of h.seats)s.b.coopImpact(2000,h.boss.m,'fixture')
    }""")
    await guest.wait_for_function("coopTest.deaths===2 && coopTest.seats.every(s=>s.down)",timeout=4000)
    down=await guest.evaluate("coopTest.me.down")
    await guest.wait_for_function("!coopTest.me.down&&coopTest.me.b.hp===130",timeout=14500)
    assert await guest.evaluate("coopTest.me.b.remainingPotions===2")
    assert abs(await host.evaluate("coopTest.seconds")-down)<.8
    assert await host.evaluate("hit()===false && remote.b.hp===130")
    await guest.keyboard.press('j')
    await host.wait_for_function("remote.b.coop.shieldUntil===0",timeout=2000)
    assert await host.evaluate("hit()==='hit' && remote.b.hp<130")
    print("RESPAWN POTIONS ATTACK PASS")
    await asyncio.sleep(.8)
    await host.evaluate("remote.b.coopImpact(2000,coopTest.boss.m,'fixture')")
    for p in pages:await p.locator('[data-online=back]').wait_for()
    logs=await asyncio.gather(*[p.evaluate("localStorage.getItem('megane-online-history-v1')") for p in pages])
    assert len(set(logs))==1 and '"guards":1' in logs[0] and '"dodges":1' in logs[0]
    for p in [host,guest]:
     await p.locator('[data-online=back]').click()
     await p.locator('[data-online=match]').click()
     await p.locator('.online-party b').first.wait_for()
    for p in pages:await p.locator('[data-online=ready]').click(timeout=20000)
    await host.locator('[data-online=depart]').click(timeout=25000)
    for p in pages:await p.wait_for_function("!!window.coopTest&&coopTest.deaths===0&&!coopTest.done",timeout=45000)
    print("SECOND MATCH PASS")
    await host.close()
    pages.remove(host)
    await guest.locator('[data-online=retry]').wait_for(timeout=36000)
    assert await guest.evaluate("JSON.parse(localStorage.getItem('megane-online-history-v1')).length===1")
    assert not errors and not rankings,(errors,rankings)
    print("HOST LEAVE PASS")
    return
   for p in pages:
    await p.keyboard.press('q')
    if hunter(pages.index(p))=='flare':await p.keyboard.down('j')
    await p.evaluate("""()=>{const t=setInterval(()=>{
        const h=window.coopTest
        if(!h||h.done){clearInterval(t);return}
        const b=h.me.b
        const key=code=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code}))}
        if(h.me.down)return
        if(!b.flare){
          const dir=b.p.distanceTo(b.m)>2.8?'keydown':'keyup'
          window.dispatchEvent(new KeyboardEvent(dir,{code:'KeyW'}))
          if(b.hp<65&&b.canDrinkPotion)key('KeyH')
          else key('KeyJ')
          return
        }
        if(b.canDrinkPotion&&b.hp<78)key('KeyH')
        else if(b.flare.energy>=75&&b.p.distanceTo(b.m)<5)key('KeyK')
        else if(b.playerState==='free'&&h.tick%15<4)key('KeyF')
      },200)}""")
   if os.getenv('RECONNECT'):
    guest=pages[-1] if host!=pages[-1] else pages[0]
    await asyncio.sleep(2)
    generation=await guest.evaluate("coopTest.net.upstream.generation")
    await guest.evaluate("coopTest.net.upstream.pc.close()")
    await guest.wait_for_function("g=>coopTest.net.upstream.generation!==g&&coopTest.net.connected",arg=generation,timeout=25000)
    print('RECONNECTED')
   for i in range(105):
    await asyncio.sleep(1)
    state=await asyncio.gather(*[p.evaluate("""()=>{const h=coopTest;return [h.tick,h.boss.bossHp,h.deaths,h.me.b.hp,h.net.connected,h.done,h.seats.map(s=>s.stats.damage)]}""") for p in pages])
    if i%3==0:print('frame',state)
    if all(s[5] for s in state):break
   print('last',state)
   assert all(n>0 for n in state[pages.index(host)][6])
   assert len({(s[0],s[1],s[2]) for s in state})==1
   assert all(s[5] for s in state)
   logs=await asyncio.gather(*[p.evaluate("localStorage.getItem('megane-online-history-v1')") for p in pages])
   assert len(set(logs))==1 and logs[0]
   print('RESULT',logs[0])
   await pages[0].screenshot(path='/tmp/results.png')
   for p in pages:
    await p.locator('[data-online=exit]').click()
    await p.locator('[data-cmd=online]').wait_for()
    if len(CHARS)>1:assert await p.evaluate("async()=>window.saved===JSON.stringify((await import('/src/guild.ts')).storyProgress())")
   assert not errors and not rankings,(errors,rankings)
   print('PASS')
  finally:
   for p in pages:
    print((await p.locator('body').inner_text())[-240:])
   await b.close()
asyncio.run(main())
