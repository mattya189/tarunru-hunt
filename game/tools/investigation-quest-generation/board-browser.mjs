import assert from 'node:assert/strict'
import { createServer } from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({server:{host:'127.0.0.1',port:0}})
await server.listen()
const base=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const ctx=await browser.newContext({viewport:{width:844,height:390},hasTouch:true})
  const page=await ctx.newPage()
  await ctx.route('**/board-test',route=>route.fulfill({contentType:'text/html',body:'<title>Board</title>'}))
  await page.goto(base+'board-test')
  const legacy=await page.evaluate(async()=>{
    const {createGenerator}=await import('/src/investigation/quest-generation/generator.ts')
    const g=createGenerator()
    const slots=[]
    for(let i=0;slots.length<3;i++){
      const q=g.generate({level:1,reachedLevel:1,seed:'migration-'+i})
      if(q.battleIds[0]!=='monster001' || q.maxAttempts!==[3,2,1][slots.length]) continue
      const {maxAttempts,...old}=q
      old.versions={...q.versions,generator:'quest-v1',progression:'provisional-gates-1'}
      old.id=[...Object.values(old.versions),q.level,q.seed].join(':')
      localStorage.setItem('megane-hunt-investigation:quest:1:'+old.id,JSON.stringify(old))
      slots.push(q)
    }
    localStorage.setItem('megane-hunt-guild-v1','{"rank":1,"cleared":[]}')
    localStorage.setItem('shiosai-quality','low')
    return slots
  })
  async function open(p=page) {
    await p.evaluate(async()=>{
      const {openQuestBoard}=await import('/src/investigation/quest-generation/board.ts')
      window.board=await openQuestBoard()
    })
  }
  const view=()=>page.evaluate(()=>board.view())
  const start=(slot,i)=>page.evaluate(([s,i])=>board.begin(i,s.quest.id,s.used,'greatsword'),[slot,i])
  const finish=(run,outcome,ms=1000)=>page.evaluate(([id,o,n])=>board.finish(id,o,n),[run,outcome,ms])
  await open()
  const before=await view()
  assert.deepEqual(before.slots.map(s=>s.quest.id).sort(),legacy.map(q=>q.id).sort())
  const i=before.slots.findIndex(s=>s.quest.maxAttempts===3)
  const j=before.slots.findIndex(s=>s.quest.maxAttempts===2)
  const k=before.slots.findIndex(s=>s.quest.maxAttempts===1)
  const starts=await Promise.allSettled([start(before.slots[i],i),start(before.slots[i],i)])
  assert.equal(starts.filter(r=>r.status==='fulfilled').length,1)
  const active=(await view()).active
  assert.equal((await view()).slots[i].used,1)
  const other=await ctx.newPage()
  await other.goto(base+'board-test')
  await assert.rejects(open(other),/別のタブ/)
  await assert.rejects(start(before.slots[j],j))
  await other.close()
  await page.reload()
  await open()
  const interrupted=await view()
  assert.equal(interrupted.last.outcome,'abandoned')
  assert.equal(interrupted.last.gainedXp,0)
  assert.equal(interrupted.slots[i].used,1)
  assert.equal((await finish(active.runId,'clear')).outcome,'abandoned')
  await assert.rejects(start(before.slots[i],i))
  const win=await start(interrupted.slots[i],i)
  // Reject the final board write after XP has been calculated. Everything must roll back.
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(value,key) {
      if(key==='quest-board-v2') {
        IDBObjectStore.prototype.put=put
        throw Error('simulated storage failure')
      }
      return put.call(this,value,key)
    }
  })
  await assert.rejects(finish(win,'clear'),/simulated storage failure/)
  assert.equal((await view()).active.runId,win)
  assert.equal(await page.evaluate(async()=>(await import('/src/investigation/progression/storage.ts')).getInvestigationProfile().then(p=>p.totalXp)),'0')
  const wins=await Promise.all(Array.from({length:10},()=>finish(win,'clear')))
  assert.ok(wins.every(r=>r.gainedXp===wins[0].gainedXp && r.levelAfter==='2'))
  const after=await view()
  assert.notEqual(after.slots[i].quest.id,before.slots[i].quest.id)
  assert.equal(after.slots[i].quest.level,'2')
  assert.deepEqual(after.slots[j],before.slots[j])
  assert.deepEqual(after.slots[k],before.slots[k])
  await assert.rejects(start(before.slots[i],i))
  const death=await start(after.slots[j],j)
  assert.equal((await finish(death,'death')).gainedXp,0)
  const again=(await view()).slots[j]
  assert.deepEqual(again.quest,before.slots[j].quest)
  const retire=await start(again,j)
  assert.equal((await finish(retire,'retire')).gainedXp,0)
  const exhausted=await view()
  assert.notEqual(exhausted.slots[j].quest.id,again.quest.id)
  assert.deepEqual(exhausted.slots[i],after.slots[i])
  const last=await start(exhausted.slots[k],k)
  assert.equal((await finish(last,'clear',exhausted.slots[k].quest.limitSeconds*1000)).outcome,'timeout')
  const final=await view()
  assert.notEqual(final.slots[k].quest.id,exhausted.slots[k].quest.id)
  assert.deepEqual(final.slots[j],exhausted.slots[j])
  const profile=await page.evaluate(async()=>(await import('/src/investigation/progression/storage.ts')).getInvestigationProfile())
  assert.equal(profile.clears,'1')
  assert.equal(profile.failures,'4')
  assert.equal(profile.totalXp,String(wins[0].gainedXp))
  assert.equal(await page.evaluate(()=>localStorage.getItem('megane-hunt-guild-v1')),'{"rank":1,"cleared":[]}')
  console.log('PASS board transactions: 3 legacy slots, single charge, stale clicks, tab ownership, reload, death, retirement, timeout, one XP receipt, latest-level replacements.')

  // Exercise the actual selection, hunter, combat, pause, results and navigation paths.
  const ui=await browser.newContext({viewport:{width:844,height:390},hasTouch:true})
  const game=await ui.newPage()
  const errors=[]
  game.on('pageerror',e=>errors.push(e.message))
  await game.route('**/board-test',route=>route.fulfill({contentType:'text/html',body:'setup'}))
  await game.goto(base+'board-test')
  await game.evaluate(async qs=>{
    localStorage.setItem('shiosai-quality','low')
    for(const q of qs) {
      const {maxAttempts,...old}=q
      old.versions={...q.versions,generator:'quest-v1',progression:'provisional-gates-1'}
      old.id=[...Object.values(old.versions),q.level,q.seed].join(':')
      localStorage.setItem('megane-hunt-investigation:quest:1:'+old.id,JSON.stringify(old))
    }
  },legacy)
  const screen=async name=>game.waitForFunction(n=>document.body.dataset.screen===n,name,{timeout:60000})
  await game.goto(base+'?test')
  await screen('title')
  await game.locator('[data-cmd=quest-menu]').click()
  await game.locator('[data-cmd=investigation]').click()
  await screen('investigation')
  const choices=()=>game.locator('#panel .iv-card')
  const counts=label=>game.locator(`#panel .iv-card[data-attempts="${label}"]`)
  const three=()=>counts('3 / 3回')
  const chooseHunter=()=>game.getByRole('button',{name:'操作キャラクターを選ぶ'}).click()
  const showBoard=()=>game.getByRole('button',{name:'調査クエスト一覧へ'}).click()
  assert.equal(await choices().count(),3)
  await three().click()
  await chooseHunter()
  await game.locator('[data-cmd=hunter-back]').click()
  assert.equal(await three().count(),1)
  async function deploy(label) {
    await counts(label).first().click()
    await chooseHunter()
    await game.locator('[data-cmd=deploy]').click()
    await screen('battle')
  }
  await deploy('3 / 3回')
  await game.locator('#pause').click()
  await screen('paused')
  assert.equal(await game.locator('[data-cmd=retry]').count(),0)
  await game.locator('[data-cmd=investigation-retire]').click()
  await screen('investigation')
  await showBoard()
  assert.equal(await counts('2 / 3回').count(),1)
  await deploy('2 / 3回')
  await game.reload()
  await screen('investigation')
  assert.match(await game.locator('#panel').innerText(),/途中離脱/)
  await showBoard()
  assert.equal(await counts('1 / 3回').count(),1)
  await deploy('2 / 2回')
  await game.evaluate(()=>{window.huntTest.battle.outcome='victory'})
  await screen('investigation')
  assert.match(await game.locator('#panel').innerText(),/討伐成功/)
  await showBoard()
  assert.match(await game.locator('.iv-stats').innerText(),/Lv.2/)
  assert.equal(await counts('1 / 3回').count(),1)
  assert.equal(await counts('1 / 1回').count()>=1,true)
  await deploy('1 / 3回')
  await game.evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+301000})
  await screen('investigation')
  assert.match(await game.locator('#panel').innerText(),/時間切れ/)
  await showBoard()
  assert.equal(await counts('1 / 3回').count(),0)
  // Verify the untouched normal pause menu with an actual hunt on a separate document.
  await game.goto(base+'?test')
  await screen('title')
  await game.evaluate(()=>window.huntTestStart('greatsword'))
  await screen('battle')
  await game.locator('#pause').click()
  assert.ok(await game.locator('[data-cmd=retry]').isVisible())
  assert.equal(await game.locator('[data-cmd=investigation-retire]').count(),0)
  // Starting two copies of the same monster must allocate two distinct battle actors.
  const multi=await browser.newContext({viewport:{width:844,height:390},hasTouch:true})
  await multi.route('**/board-test',route=>route.fulfill({contentType:'text/html',body:'setup'}))
  const high=await multi.newPage()
  await high.goto(base+'board-test')
  await high.evaluate(async()=>{
    const {createGenerator}=await import('/src/investigation/quest-generation/generator.ts')
    const {getInvestigationProfile}=await import('/src/investigation/progression/storage.ts')
    await getInvestigationProfile()
    const req=indexedDB.open('megane-hunt-investigation-progression')
    await new Promise(r=>{req.onsuccess=r})
    const tx=req.result.transaction('profile','readwrite')
    tx.objectStore('profile').put({version:0,level:300,xp:0},'player')
    await new Promise(r=>{tx.oncomplete=r})
    req.result.close()
    const g=createGenerator()
    let q
    for(let i=0;i<100000;i++){
      q=g.generate({level:300,reachedLevel:300,seed:'multi-game-'+i})
      if(q.targetCount===2 && q.battleIds.every(id=>id==='monster001')) break
    }
    if(q.targetCount!==2 || q.battleIds.some(id=>id!=='monster001')) throw Error('Missing duo fixture')
    const {maxAttempts,...old}=q
    old.versions={...q.versions,generator:'quest-v1',progression:'provisional-gates-1'}
    old.id=[...Object.values(old.versions),q.level,q.seed].join(':')
    localStorage.setItem('megane-hunt-investigation:quest:1:'+old.id,JSON.stringify(old))
    localStorage.setItem('shiosai-quality','low')
  })
  await high.goto(base+'?test&investigation')
  await high.getByRole('button',{name:/タルンルソルク・タルンルソルク/}).first().click()
  await high.getByRole('button',{name:'操作キャラクターを選ぶ'}).click()
  await high.locator('[data-cmd=deploy]').click()
  await high.waitForFunction(()=>document.body.dataset.screen==='battle',null,{timeout:60000})
  assert.equal(await high.evaluate(()=>new Set(window.huntTest.battle.reticleTargets).size),2)
  await high.evaluate(()=>{window.huntTest.battle.outcome='failure'})
  await high.waitForFunction(()=>document.body.dataset.screen==='investigation',null,{timeout:60000})
  assert.match(await high.locator('#panel').innerText(),/力尽きた/)
  await multi.close()
  assert.deepEqual(errors,[])
  console.log('PASS game UI: quest menu to selection, remaining count, selection cancellation, real battle entry, no restart on pause, retirement, in-battle reload, victory settlement.')
} finally { await browser.close();await server.close() }
