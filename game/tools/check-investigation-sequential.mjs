// Generate a valid, stored multi-target investigation and execute the actual route.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const server=await createServer({cacheDir:'/tmp/vite-investigation-relay',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
await server.listen()
let browser
try{
  const url=server.resolvedUrls.local[0]
  browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('shiosai-quality','minimum'))
  await page.route(u=>u.pathname==='/seed-relay',r=>r.fulfill({contentType:'text/html',body:'<title>Fixture seed</title>'}))
  await page.goto(url+'seed-relay')
  const fixture=await page.evaluate(async()=>{
    const {createGenerator}=await import('/src/investigation/quest-generation/generator.ts')
    const {transact}=await import('/src/investigation/progression/storage.ts')
    const {investigationMonster}=await import('/src/investigation/quest-generation/catalog.ts')
    const {investigationSequentialMember}=await import('/src/sequential-hunts.ts')
    const generator=createGenerator()
    const candidates=Array.from({length:48},(_,i)=>generator.generate({level:350,reachedLevel:350,seed:'relay-'+i}))
    const selected=candidates.find(q=>q.targetCount===2&&q.battleIds.every(id=>['monster001','ganmel','kogobon','kouencho','kabamagia'].includes(id)))
      ??candidates.find(q=>q.targetCount===2&&!q.battleIds.includes('earth-dark-flare'))
    if(!selected)throw Error('No multi-target seed found')
    await transact(['profile'],async tx=>{
      const data=tx.objectStore('profile')
      data.put({version:0,level:350,xp:0},'player')
      data.put({version:2,active:null,last:null,slots:[selected,...candidates.slice(0,2)].map(quest=>({quest,used:0,ticket:crypto.randomUUID()}))},'quest-board-v2')
    })
    return{ids:selected.battleIds,actors:selected.battleIds.map(id=>investigationSequentialMember(investigationMonster(id)).id),field:selected.fieldId}
  })
  await page.goto(url+'?test&investigation')
  await page.locator('.iv-card').first().tap({timeout:60000})
  await page.getByRole('button',{name:'操作キャラクターを選ぶ'}).tap()
  await page.locator('[data-cmd=deploy]').tap()
  await page.waitForFunction(()=>document.body.dataset.screen==='battle'&&huntTest.progress()?.index===0,null,{timeout:90000})
  async function board(){
    return page.evaluate(async()=>{
      const {transact,get}=await import('/src/investigation/progression/storage.ts')
      return transact(['profile'],tx=>get(tx.objectStore('profile'),'quest-board-v2'))
    })
  }
  const started=await board()
  assert.equal(started.slots[0].used,1)
  assert.ok(started.active)
  for(const [i,id] of fixture.actors.entries()){
    await page.waitForFunction(i=>document.body.dataset.screen==='battle'&&huntTest.progress()?.index===i,i,{timeout:90000})
    await page.evaluate(({i,id,field})=>{
      const b=huntTest.battle
      if(b.monster.data.id!==id||b.field.data.id!==field||b.secondaryBossHealth)throw Error('wrong stage integration')
      if(i===0){b.hp=95;b.remainingPotions=2}
      if(b.hp!==95||b.remainingPotions!==2)throw Error('investigation must carry player state')
      b.bossHp=1
      if(!b.hitOpponent(b.monster.parts[0],10000,false)&&!b.outcome)b.outcome='victory'
    },{i,id,field:fixture.field})
    if(i===0){
      await page.waitForFunction(()=>document.body.dataset.screen==='battle'&&huntTest.progress()?.index===1,null,{timeout:90000})
      const intermediate=await board()
      assert.equal(intermediate.active.runId,started.active.runId)
      assert.equal(intermediate.slots[0].used,1)
      assert.equal(intermediate.last,null)
    }
  }
  await page.waitForFunction(()=>document.body.dataset.screen==='investigation'&&document.querySelector('#panel')?.innerText.includes('討伐'),null,{timeout:90000})
  const ended=await board()
  assert.equal(ended.active,null)
  assert.equal(ended.last.outcome,'clear')
  assert.equal(ended.last.runId,started.active.runId)
  assert.equal(ended.report.quest.targetCount,2)
  assert.deepEqual(ended.report.quest.battleIds,fixture.ids)
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({fixture,clear:ended.last.outcome,attempts:started.slots[0].used,elapsedMs:ended.report.elapsedMs},null,2))
}finally{await browser?.close();await server.close()}
