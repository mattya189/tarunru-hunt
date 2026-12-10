import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const origin=process.env.GAME_URL??'http://127.0.0.1:5173'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const terrain=process.env.TEST_TERRAIN==='1'
const outcomes=['retire','victory','failure','timeout']
try{
  for(const outcome of outcomes){
    const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
    await p.route('**/seed-weather',r=>r.fulfill({contentType:'text/html',body:'setup'}))
    await p.goto(origin+'/seed-weather')
    await p.evaluate(async terrain=>{
      const {createGenerator}=await import('/src/investigation/quest-generation/generator.ts')
      const {weatherRegistry,previousWeatherRegistry}=await import('/src/investigation/weather/stage5.ts')
      const {terrainRegistry}=await import('/src/investigation/terrain/stage5.ts')
      const {transact,getInvestigationProfile}=await import('/src/investigation/progression/storage.ts')
      await getInvestigationProfile()
      const g=createGenerator({registry:terrain?terrainRegistry:weatherRegistry}),g1=createGenerator({registry:previousWeatherRegistry}),slots=[]
      for(let slot=0;slot<3;slot++){
        const source=slot===1&&!terrain?g1:g
        for(let i=0;i<60000;i++){
          const q=source.generate({level:1000,reachedLevel:1000,seed:'weather-ui-'+slot+'-'+i})
          if(q.anomalies[0]?.id!==(terrain?'field-terrain-sink':'field-weather-thunder')||q.fieldId!=='FIELD_001')continue
          slots.push({quest:q,used:0,ticket:crypto.randomUUID()})
          break
        }
      }
      if(slots.length!==3)throw Error('seeded quests missing')
      await transact(['profile'],async tx=>{
        const store=tx.objectStore('profile')
        store.put({version:0,level:1000,xp:0},'player')
        store.put({version:2,slots, active:null,last:null},'quest-board-v2')
      })
      localStorage.setItem('shiosai-quality','low')
    },terrain)
    await p.goto(origin+'/?investigation&test')
    const screen=n=>p.waitForFunction(s=>document.body.dataset.screen===s,n,{timeout:65000})
    await screen('investigation')
    await p.locator('#panel .iv-card').nth(outcome==='retire'?1:0).click()
    await p.getByRole('button',{name:'操作キャラクターを選ぶ'}).click()
    await p.locator('[data-cmd=deploy]').click()
    await screen('battle')
    const object=terrain?'investigation-terrain':'InvestigationWeather'
    await p.waitForFunction(name=>window.huntTest?.scene.getObjectByName(name),object)
    assert.match(await p.locator('.iv-hud').innerText(),terrain?/地盤沈下/:/雷嵐/)
    if(outcome==='retire'){
      await p.locator('#pause').click()
      await screen('paused')
      const before=await p.evaluate(()=>window.huntTest.battle.weather.snapshot())
      await p.waitForTimeout(300)
      assert.deepEqual(await p.evaluate(()=>window.huntTest.battle.weather.snapshot()),before)
      await p.keyboard.press('Escape')
      await screen('battle')
      await p.waitForFunction(t=>window.huntTest.battle.weather.snapshot().time>t,before.time)
      await p.locator('#pause').click()
      await screen('paused')
      await p.locator('[data-cmd=investigation-retire]').click()
    }else if(outcome==='timeout'){
      await p.evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+500000})
    }else await p.evaluate(o=>{window.huntTest.battle.outcome=o},outcome)
    await screen('investigation')
    assert.match(await p.locator('#panel').innerText(),{retire:/リタイア/,timeout:/時間切れ/,victory:/討伐成功/,failure:/力尽きた/}[outcome])
    assert.equal(await p.evaluate(name=>!!window.huntTest.scene.getObjectByName(name),object),false)
    if(outcome==='retire'){
      await p.goto(origin+'/?test')
      await screen('title')
      await p.evaluate(()=>window.huntTestStart('greatsword'))
      await screen('battle')
      assert.equal(await p.evaluate(name=>!!window.huntTest.scene.getObjectByName(name),object),false)
    }
    console.log('PASS battle browser lifecycle: '+outcome)
    await p.close()
  }
}finally{await browser.close()}
