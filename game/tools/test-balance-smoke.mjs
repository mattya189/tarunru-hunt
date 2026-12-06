import assert from 'node:assert/strict'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const control={
 greatsword:'counter',flare:'focus',reaper:'deathline',mimic:'leap',prankster:'scatter',
 sniper:'analyze',naganotama:'condense',tachi:'flight',
}
try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true})
  const err=[]
  page.on('pageerror',e=>err.push(e.message))
  const origin=process.env.HUNT_URL??'http://127.0.0.1:5195'
  const offsite=[]
  await page.route('**/*',r=>{
    const u=r.request().url()
    if(u.startsWith(origin+'/')||!u.startsWith('http'))return r.continue()
    offsite.push(u);return r.abort()
  })
  // Simulate an unlocked local campaign using the normal progression keys.
  await page.goto(origin+'/?balance-harness&test')
  await page.evaluate(async()=>{
    const {guildStories}=await import('/src/guild.ts')
    for(const [i,story] of guildStories.entries()){
      const key='megane-hunt-guild-v1'+(i?':'+story.id:'')
      localStorage.setItem(key,JSON.stringify({rank:4,cleared:story.quests.map(q=>q.id)}))
    }
  })
  await page.goto(origin+'/?test')
  await page.waitForFunction(()=>typeof window.huntTestStart==='function',null,{timeout:60000})
  for(const [id,button] of Object.entries(control)){
    await page.evaluate(async id=>window.huntTestStart(id),id)
    const display=await page.evaluate(()=>({screen:document.body.dataset.screen, text:document.querySelector('#panel')?.textContent?.trim().slice(0,370)}))
    assert.equal(display.screen,'battle',id+' '+JSON.stringify(display)+' '+err.join(' / '))
    const key=page.locator('#touch [data-control="'+button+'"]').first()
    assert.equal(await key.isVisible(),true,id+' extra control visible')
    const box=await key.boundingBox()
    assert.ok(box && box.width>=40 && box.height>=40 && box.x>=0 && box.y>=0,id+' extra control position')
    const active=await page.evaluate(()=>({hp:huntTest.battle.hp,free:huntTest.battle.playerState,lock:huntTest.input.enabled}))
    assert.equal(active.hp,130,id+' player HP')
    assert.equal(active.lock,true,id+' input active')
    await page.evaluate(()=>{
      huntTest.renderer.render=()=>{} // Keep actual UI and simulation while avoiding SwiftShader stalls.
      const b=huntTest.battle, set=b.setPlayer
      window.qaAttackStates=[]
      b.setPlayer=function(state){qaAttackStates.push(state);return set.call(this,state)}
    })
    const normal=page.locator('#touch [data-action="attack"]')
    // Let a render frame consume the transition before testing a new input.
    await page.waitForFunction(()=>huntTest.battle.elapsed>.08)
    await page.evaluate(()=>{window.qaPointers=[];window.addEventListener('pointerdown',e=>qaPointers.push([e.pointerType,e.target.closest('button')?.dataset.action]),{once:true,capture:true})})
    const consumed=()=>page.evaluate(()=>qaAttackStates.some(s=>['swing','cast','charge','tachi'].includes(s)))
    let attacked=false
    for(let attempt=0;attempt<4&&!attacked;attempt++){
      await normal.tap()
      try {
        await page.waitForFunction(()=>qaAttackStates.some(s=>['swing','cast','charge','tachi'].includes(s)),null,{timeout:1800})
        attacked=true
      }catch(error){
        if(error.name!=='TimeoutError')throw error
        attacked=await consumed()
      }
    }
    assert.equal(attacked,true,id+' should execute a normal attack from the touch button')
    assert.equal(await page.evaluate(()=>document.body.dataset.screen),'battle',id)
    if(id==='reaper'){
      const checked=await page.evaluate(async()=>{const {checkReaper}=await import('/tools/check-reaper.mjs');return checkReaper(huntTest.battle,huntTest.input)})
      assert.ok(checked.length>20)
    }
    console.log(id,'mobile HUD/inputs OK')
  }
  assert.deepEqual(err,[])
  assert.equal(offsite.some(url=>url.includes('/rpc/hunt_')),false,'private test must not submit rankings')
}finally{await browser.close()}
