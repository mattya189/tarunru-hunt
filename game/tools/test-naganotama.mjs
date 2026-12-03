import assert from 'node:assert/strict'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const origin=process.env.HUNT_URL??'http://127.0.0.1:5173'
try {
  const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1,hasTouch:true,isMobile:true})
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('THREE.'))errors.push(m.text())})
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort())
  await page.addInitScript(()=>localStorage.setItem('shiosai-quality','low'))
  await page.goto(origin+'/?test')
  for(const selector of ['[data-cmd=quest-menu]','[data-cmd=normal-entry]','[data-story=emperor-rule]',
    '[data-boss=ganmel]','[data-cmd=start]','[data-hunter=naganotama]','[data-cmd=deploy]','#monster-intro-skip'])
    await page.locator(selector).tap({timeout:30000})
  await page.waitForFunction(()=>document.body.dataset.screen==='battle' && window.huntTest?.battle.naganotama)
  const data=await page.evaluate(async ()=>{
    const {naganotama:c}=await import('/src/naganotama/combat.ts')
    const {battle:b,input,camera}=window.huntTest
    b.reset();b.selectLockTarget(b.monster)
    b.updateBoss=()=>{}
    const send=(selector,type,id,x,y)=>{
      const node=selector?document.querySelector(selector):window
      node.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y}))
    }
    const advance=n=>{for(let i=0;i<n;i++){b.update(1/60,input,camera.yaw);input.endFrame()}}
    const stick=document.querySelector('#touch .joystick-base').getBoundingClientRect()
    const x=stick.left+stick.width/2,y=stick.top+stick.height/2
    const skill='#touch [data-action=skill]', dodge='#touch [data-action=dodge]', beam='#touch [data-action=attack]'
    const from=b.p.clone()
    send('#touch .joystick-zone','pointerdown',1,x,y)
    send(null,'pointermove',1,x+43,y)
    send(skill,'pointerdown',2,0,0)
    advance(14)
    const movedWhileHolding=from.distanceTo(b.p)>.60
    const beforeActivation=b.tamaFieldSeconds===0
    // Drop the steering displacement and keep the poison button held to hit its time threshold.
    send(null,'pointermove',1,x,y)
    advance(29)
    const follows=b.tamaFieldFollowing,synced=b.tamaZone.center.distanceTo(b.p)<1e-6
    const beforeStep=b.p.clone()
    send(null,'pointermove',1,x-44,y)
    send(dodge,'pointerdown',3,0,0); send(dodge,'pointerup',3,0,0)
    advance(15)
    const stepped=beforeStep.distanceTo(b.p)>1.85 && b.playerState!=='dodge' && !b.dodgeInvulnerable
    const stepConsumed=!b.tamaCanStep
    send(skill,'pointerup',2,0,0)
    advance(1)
    const fixed=b.tamaZone.center.clone()
    const actor=b.p.clone()
    advance(12)
    const drop=!b.tamaFieldFollowing && fixed.distanceTo(b.tamaZone.center)<1e-6 && actor.distanceTo(b.p)>.55
    send(null,'pointerup',1,x,y)
    // Use the stationary monster and its actual hurtboxes.
    b.m.copy(fixed).add({x:0,y:0,z:1.7})
    b.monster.animate('idle',0)
    const hp0=b.bossHp
    advance(35)
    const poison=b.bossHp<hp0
    b.m.set(fixed.x+5,fixed.y,fixed.z)
    b.monster.animate('idle',0)
    const hp1=b.bossHp
    while(b.tamaFieldSeconds>.50) advance(1)
    const noOutside=b.bossHp===hp1
    b.m.set(fixed.x+3,fixed.y,fixed.z)
    b.monster.animate('idle',0)
    while(b.tamaFieldSeconds>0) advance(1)
    const blast=b.bossHp===hp1-c.blastDamage
    const blocked=b.tamaFatigue>.99
    const beforeFatigue=b.p.clone(),potion=b.remainingPotions
    send(beam,'pointerdown',5,0,0)
    send(null,'pointerup',5,0,0)
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyH'}))
    advance(59)
    const noAction=beforeFatigue.distanceTo(b.p)<1e-6 && b.playerState==='free' && b.remainingPotions===potion
    window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))
    window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyH'}))
    advance(2)
    const recovered=b.tamaFatigue===0
    b.m.set(b.p.x,b.p.y,b.p.z+5); b.monster.animate('idle',0)
    send(beam,'pointerdown',6,0,0)
    advance(Math.ceil(c.beamTime*60)+2)
    const charged=b.chargeValue>=.99
    const hp2=b.bossHp
    send(beam,'pointerup',6,0,0)
    advance(1)
    const beamHit=b.bossHp===hp2-c.beamMax
    const portrait=b.hunter.naganotama?.root.visible===true
    const buttonsFit=[skill,beam,dodge].every(s=>{
      const el=document.querySelector(s)
      return el.clientWidth>0 && el.scrollWidth<=el.clientWidth
    })
    b.reset()
    const reset=!b.tamaFieldSeconds && !b.tamaFatigue && !b.tamaVisual.root.visible
    return {movedWhileHolding,beforeActivation,follows,synced,stepped,stepConsumed,drop,poison,noOutside,blast,blocked,noAction,recovered,charged,beamHit,portrait,buttonsFit,reset}
  })
  console.log(data)
  for(const [key,value] of Object.entries(data)) assert.equal(value,true,key)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
