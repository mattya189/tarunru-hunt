import assert from 'node:assert/strict'

const {chromium,devices}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width:744,height:390}})
  const errors=[],ranking=[]
  page.on('pageerror',error=>errors.push(error.message))
  if(process.env.HUNT_DEBUG) page.on('console',m=>{if(m.type()==='error') console.error(m.text())})
  await page.route('https://*.supabase.co/**',async route=>{
    const operation=route.request().url().split('/').at(-1)
    ranking.push({operation,body:route.request().postDataJSON()})
    await route.fulfill({headers:{'access-control-allow-origin':'*'},
      json:operation==='hunt_begin_run'?'summit-test':operation==='hunt_finish_run'?180000:[]})
  })
  await page.goto((process.env.HUNT_URL??'http://127.0.0.1:5173')+'/?test')
  await page.locator('[data-cmd="quest-menu"]').click()
  await page.locator('[data-cmd="onslaught"]').click()
  const row=page.locator('[data-onslaught-quest="summit-trio"]')
  assert.equal(await row.isDisabled(),true)
  await page.addInitScript(()=>localStorage.setItem('megane-hunt-veteran-revotenshi-v1','{"result":"victory"}'))
  await page.reload()
  await page.locator('[data-cmd="quest-menu"]').click()
  await page.locator('[data-cmd="onslaught"]').click()
  await row.click()
  assert.match(await page.locator('#panel').innerText(),/神の山頂/)
  assert.equal(await page.locator('.quest-heading img').count(),3)
  await page.locator('[data-cmd="start"]').click()
  await page.locator('[data-hunter="greatsword"]').click()
  await page.locator('[data-cmd="deploy"]').click()
  try {
    await page.getByRole('button',{name:'カバマジアの照準'}).waitFor({timeout:15000})
  } catch(error) {
    console.error(await page.locator('#menu').getAttribute('data-screen'),await page.locator('#panel').textContent(),errors)
    throw error
  }
  assert.equal(await page.locator('#boss-hp').getAttribute('aria-valuemax'),'3200')
  assert.equal(await page.locator('#second-boss-hp').getAttribute('aria-valuemax'),'2300')
  assert.equal(await page.locator('#third-boss-hp').getAttribute('aria-valuemax'),'1600')
  const target=page.getByRole('button',{name:'カバマジアの照準'})
  await target.tap()
  await page.waitForFunction(()=>huntTest.battle.selectedLockTarget?.data.id==='kabamagia')
  assert.ok(ranking.some(r=>r.operation==='hunt_begin_run' && r.body.p_boss==='summit-trio'))
  await page.locator('#pause').tap()

  const observed=await page.evaluate(()=>{
    const b=huntTest.battle
    const {monarch,machine,hippo}=b
    const check=(condition,message)=>{ if(!condition) throw Error(message) }
    let seed=64119
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const dt=1/60
    const input={take:()=>false, has:()=>false, held:()=>false,movement:out=>{out.x=out.y=0},
      takeChargeCancel:()=>false,takeChargeRelease:()=>false,clearCombatBuffer:()=>{}}
    const tick=()=>b.update(dt,input,Math.PI)
    const danger=boss=>['attack','windup','rage'].includes(boss.bossState)
    b.reset()
    machine.bossHp=machine.monster.data.hp*.2
    hippo.bossHp=hippo.monster.data.hp*.41
    const attacks=new Set()
    for(let frame=0;frame<60*110;frame++) {
      b.hp=b.weapon.hp
      b.p.x=7*Math.sin(frame/240)
      b.p.z=7*Math.cos(frame/240)
      if(frame===280) monarch.bossHp=monarch.monster.data.hp*.15
      tick()
      check([monarch,machine,hippo].filter(danger).length<=1,'simultaneous major attacks')
      if(monarch.current==='collapse'||monarch.current==='judgment')
        check(!danger(machine)&&!danger(hippo),'Wanda must own ultimate and recovery')
      for(const boss of [monarch,machine,hippo]) if(danger(boss)) attacks.add(boss.monster.data.id)
      check(machine.attacks.action?.id!=='ultimate','Shikouki cast ultimate')
    }
    check(attacks.size===3,'all three opponents need attack opportunities')
    check(machine.attacks.phase===2 && !machine.attacks.ultimateUsed,'modified HP thresholds or disabled ultimate')
    check(monarch.ultimates===2,'Wanda preserved both ultimates')

    // Cross slash leaves no active hazards, so both support slots must wait
    // even when Wanda's enraged recovery ends after only 0.4 s.
    for(const [slot,support] of [[1,machine],[3,hippo]]) {
      b.reset()
      b.p.set(0,0,11)
      b.cursor=slot
      monarch.rage=true
      monarch.start('cross')
      for(let frame=0;frame<240 && monarch.bossState!=='recovery';frame++) tick()
      check(monarch.bossState==='recovery','enraged cross did not reach recovery')
      const finishedAt=b.elapsed
      let resumedAt=Infinity
      for(let frame=0;frame<60;frame++) {
        tick()
        if(b.elapsed-finishedAt<.5-1e-8) {
          check(!b.allowAttack(machine) && !b.allowAttack(hippo),'support cut into the first 0.5 seconds')
        }
        if(b.allowAttack(support)) { resumedAt=b.elapsed; break }
      }
      check(resumedAt>=finishedAt+.5-1e-8 && resumedAt<=finishedAt+.5+dt+1e-8,
        'support must resume on the first eligible tick')
    }

    const shots=[
      [()=>monarch.hit(40,monarch.m),44],
      [()=>machine.attacks.ports.damage(22,machine.m,false,8),64],
      [()=>hippo.hurt('charge',hippo.m),18],
      [()=>{
        b.p.copy(hippo.m)
        hippo.updateWave(dt)
      },72],
    ]
    for(const [fire,expected] of shots) {
      b.reset()
      tick() // Attach all opponent hits to the shared hunter.
      fire()
      check(b.weapon.hp-b.hp===expected,'trio damage multiplier not applied to hunter')
    }

    // Check the beam's unambiguous final dodge window without rendering or hitstop.
    b.reset()
    const a=machine.attacks
    b.p.set(0,0,8)
    a.begin('beam',b.p)
    const beam=a.hazards[0]
    const initial=beam.angle
    while(a.time<.85) {
      b.p.x+=.08
      a.update(dt,b.p,machine.bossHp,false)
    }
    check(Math.abs(beam.angle-initial)>.2,'beam should adjust toward a moving player')
    while(a.time<.91) a.update(dt,b.p,machine.bossHp,false)
    const locked=beam.angle
    while(a.time<1.29) {
      b.p.x-=.25
      a.update(dt,b.p,machine.bossHp,false)
    }
    check(beam.live && locked===beam.angle,'beam aim changed inside its final window')

    b.reset()
    b.p.set(0,0,10)
    monarch.start('dive')
    const startAngle=monarch.angle
    for(let frame=0;frame<41;frame++) {
      b.p.x+=.09
      monarch.stepAsOpponent(b,dt,true)
    }
    check(Math.abs(monarch.angle-startAngle)>.2,'Wanda dive did not lead its target')
    for(let frame=0;frame<2;frame++) monarch.stepAsOpponent(b,dt,true)
    const diveLock=monarch.angle
    for(let frame=0;frame<12;frame++) {
      b.p.x-=.24
      monarch.stepAsOpponent(b,dt,true)
    }
    check(monarch.angle===diveLock,'Wanda dive warning moved after the lock')
    for(let i=0;i<3;i++) b.onDodge(b.p.clone().set(1,0,0))
    check(monarch.dodgeTendency.x>.6,'Wanda did not learn repeated right dodges')

    b.reset()
    b.p.set(7,0,8)
    hippo.velocity.set(5,0,0)
    hippo.begin('spit',0,0)
    check(hippo.targets[1].x>b.p.x+2 && hippo.targets[1].x<b.p.x+2.65,'Kabamagia mud lead should be reduced, not removed')
    hippo.mudAt(30,30,1)
    check(hippo.mudPoint.length()<b.field.radius,'mud spawned off the summit')

    b.reset()
    const projection=monarch.targetingPoint.clone()
    check(b.findStrike(monarch.monster,p=>p.distanceToSquared(projection)),'shared combat missed Wanda ground projection')
    check(b.reticleTargets.length===3,'retry reset lost opponents')
    const hp=hippo.bossHp
    const point=hippo.monster.parts[0].center.clone()
    b.strikeWithMagic(p=>p.distanceToSquared(point)*100,50)
    check(hippo.bossHp<hp && monarch.bossHp===3200 && machine.bossHp===2300,'targeted damage must go to the selected body')
    b.hit(machine,machine.monster.parts[0],4000,false)
    check(!b.outcome && b.reticleTargets.length===2,'first kill ended hunt')
    b.hit(hippo,hippo.monster.parts[0],4000,false)
    check(!b.outcome && b.reticleTargets.length===1,'second kill ended hunt')
    monarch.ultimates=2
    b.hit(monarch,monarch.monster.parts[0],4000,false)
    check(b.outcome==='victory' && b.reticleTargets.length===0,'all three kills must clear hunt')
    for(let frame=0;frame<180;frame++) tick()
    check(monarch.landed,'Wanda did not play its defeat animation')
    b.reset()
    check(!b.outcome && b.reticleTargets.length===3 && machine.attacks.phase===0 && hippo.bossResource===0,'retry state not reset')
    return [...attacks]
  })
  assert.equal(observed.length,3)
  assert.deepEqual(errors,[])
  console.log('Summit trio quest, team AI, tracked telegraphs, three-target clearance, and retry passed')
} finally {
  await browser.close()
}
