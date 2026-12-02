import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

const { chromium }=await import(process.env.POU_PLAYWRIGHT??'playwright')
const root=fileURLToPath(new URL('../',import.meta.url))
const server=await createServer({root,server:{host:'127.0.0.1',port:4175,fs:{allow:[root,fileURLToPath(new URL('../node_modules',import.meta.url)),...process.env.POU_VITE_SHARED_DEPS?[process.env.POU_VITE_SHARED_DEPS]:[]]}}})
await server.listen()
const url=server.resolvedUrls.local[0]
const executablePath=process.env.POU_CHROMIUM
const browser=await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{})

try {
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
  const errors=[], assets=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.ok()) assets.push(r.url())})
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.locator('[data-cmd=quest-menu]').click({timeout:20000})
  await page.locator('[data-cmd=event]').click()
  const card=page.locator('[data-event-quest=dos-pou]')
  assert.match(await card.innerText(),/★1.*四輪隊/)
  assert.match(await card.innerText(),/シネマワールド/)
  await card.click()
  assert.match(await page.locator('.quest-facts').innerText(),/ドスπ・na・ポウ１体討伐/)
  await page.locator('[data-cmd=start]').click()
  await page.locator('[data-cmd=deploy]').click()
  await page.locator('#hud').waitFor({state:'visible',timeout:30000})
  assert.match(await page.locator('#boss-name').innerText(),/ドスπ・na・ポウ/)
  const controls=page.locator('#target-controls button')
  assert.deepEqual(await controls.evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-label'))),['ドスπ・na・ポウの照準'])
  await controls.tap()
  await controls.and(page.locator('[aria-pressed=true]')).waitFor({timeout:8000})
  await controls.tap()
  await controls.and(page.locator('[aria-pressed=false]')).waitFor({timeout:8000})
  for(const file of ['fields/cinema-world.glb','models/dos-pou/model.glb','icons/dos-pou.webp']) {
    assert.ok(assets.some(x=>x.endsWith('/'+file)),file+' loaded')
  }
  assert.deepEqual(errors,[])

  const qa=await browser.newPage()
  await qa.route('**/pou-qa',r=>r.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
  await qa.goto(url+'pou-qa')
  const result=await qa.evaluate(async()=>{
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword},{DosPouBattle},{dosPou,pou,pouMoves,attackRange,rage,rageAt,topple},T]=await Promise.all([
      import('/src/monster-model.ts'),import('/src/hunter.ts'),import('/src/world.ts'),import('/src/fields.ts'),
      import('/src/effects.ts'),import('/src/config.ts'),import('/src/dos-pou/battle.ts'),
      import('/src/dos-pou/config.ts'),import('/node_modules/.vite/deps/three.js'),
    ])
    const {boss,escorts}=await MonsterModel.loadPouPack()
    const arena=new Arena(fieldFor(dosPou.fieldId))
    await arena.prepare()
    const battle=new DosPouBattle(boss,new HunterModel(),arena,new Effects(),greatsword,escorts)
    const check=(ok,label)=>{if(!ok) throw Error(label)}
    const input={updateGestures(){},cancelGestures(){},clearCombatBuffer(){},take:()=>false,has:()=>false,held:()=>false,
      movement:v=>{v.x=v.y=0},takeChargeRelease:()=>false,takeChargeCancel:()=>false}
    const dt=1/60
    const step=(n,fn)=>{for(let i=0;i<n;i++){fn?.(i);battle.update(dt,input,0)}}
    const waitStage=stage=>{
      for(let i=0;i<320 && battle.run?.stage!==stage;i++) step(1)
      check(battle.run?.stage===stage,'stage '+stage)
    }
    const waitMove=(id,n=720)=>{
      for(let i=0;i<n && battle.run?.id!==id;i++) step(1)
      check(battle.run?.id===id,id+' available')
    }
    check(dosPou.scale===1.28 && boss.data.scale===dosPou.scale && escorts.every(e=>e.data.scale===pou.scale && pou.scale===.48),'only the parent model grows')
    check(attackRange.bossRush>1.55 && attackRange.escortRush>.77 && attackRange.crossRush>.85 &&
      attackRange.shield>3.8 && attackRange.ball>.94 && pouMoves.ultimate.radius>3.5,'attack radii are enlarged')
    check(battle.sceneModels.length===5,'four physically present escorts')
    check(battle.reticleTargets.length===1&&battle.reticleTargets[0]===boss,'only parent has reticle')
    battle.selectLockTarget(escorts[0]);check(battle.selectedLockTarget===undefined,'escort lock rejected')
    battle.selectLockTarget(boss);check(battle.selectedLockTarget===boss,'parent lock accepted')
    const [w0,w1]=['Wheel_L','Wheel_R'].map(name=>boss.root.getObjectByName(name))
    const suspension=boss.root.getObjectByName('Suspension_L')
    const rest=suspension.position.y
    battle.p.set(0,0,24); battle.nextAt=100
    step(35)
    check(Math.abs(w0.rotation.x)>.12 && Math.abs(w1.rotation.x)>.12,'both wheels rotate while travelling')
    const face=boss.root.getObjectByName('Head_Sculpt').material
    const color=face.color.clone()
    battle.elapsed=rage.first-.4;step(1)
    const start=battle.m.z;step(18)
    const slow=(battle.m.z-start)/(dt*18)
    battle.elapsed=rage.first+.01
    const faster=battle.m.z;step(54)
    check((battle.m.z-faster)/(dt*54)>slow*1.65,'timed rage greatly affects driving speed')
    check(battle.rage && face.color.g<color.g*.55,'red face material in rage')
    check(escorts[0].root.getObjectByName('Head_Sculpt').material!==face,'escorts retain independent face color')
    check(rageAt(18)&&!rageAt(26)&&rageAt(42),'rage duration and cadence')
    battle.elapsed=26;step(50)
    check(!battle.rage && Math.abs(face.color.g-color.g)<.015,'rage tint fades')
    const hits=[pouMoves.relay.damage,pouMoves.relay.followup,pouMoves.cross.damage,pouMoves.shield.damage,pouMoves.feint.damage,pouMoves.ultimate.passDamage,pouMoves.ultimate.damage]
    check(hits.every(n=>[4,5].includes(Math.ceil(greatsword.hp/n))),'every unguarded direct hit is four- or five-hit lethal')
    battle.reset()
    battle.p.set(0,0,1); battle.specialAt=0; battle.nextAt=0
    waitMove('ultimate')
    const x=battle.run.center.x
    step(55,i=>{battle.p.x=i*.05})
    check(battle.run.center.x>x+1.7,'formation follows moving player')
    waitStage(1)
    const receiver=battle.run.actors[1]
    const target=escorts[receiver]
    const part=target.parts[0]
    const hit=(center,radius)=>center.distanceToSquared(part.center)/(radius*radius)
    const previousHp=battle.bossHp
    check(battle.strikeSecondary(topple.threshold,hit,true)===1,'normal hit disrupts receiver')
    check(battle.run.stage===-1&&battle.callout.includes('パス失敗'),'pass interruption creates punish window')
    check(battle.bossHp===previousHp && !battle.reticleTargets.includes(target),'escort hit never damages boss or makes a target')
    step(45)
    check(Math.abs(target.root.getObjectByName('Creature_Root').rotation.z)>.85,'escort tips over visibly')
    step(86)
    check(battle.escort[receiver].until<=battle.elapsed,'unkillable escort gets back up')
    battle.reset()
    battle.p.set(0,0,1); battle.specialAt=0; battle.nextAt=0
    waitMove('ultimate')
    waitStage(4)
    const fixed=battle.run.center.clone()
    step(67,()=>battle.p.set(fixed.x+6,0,fixed.z))
    check(battle.run.center.equals(fixed),'aim point no longer tracks once blast is telegraphed')
    check(battle.hp===greatsword.hp,'leaving the warning circle avoids the explosion')
    battle.reset()
    battle.p.set(0,0,1); battle.specialAt=0; battle.nextAt=0
    waitMove('ultimate')
    waitStage(4)
    step(70)
    check(battle.hp===greatsword.hp-pouMoves.ultimate.damage,'standing in the tell takes the exact burst damage')
    battle.reset()
    battle.p.set(0,0,1); battle.specialAt=0; battle.nextAt=0
    waitMove('ultimate')
    waitStage(4)
    const widened=battle.run.center.clone()
    step(70,()=>battle.p.set(widened.x+3.8,0,widened.z))
    check(battle.hp===greatsword.hp-pouMoves.ultimate.damage,'new outer part of the burst circle actually hits')
    battle.reset(); battle.p.set(0,0,-2.8); battle.m.set(0,0,-6); battle.nextAt=0
    waitMove('relay')
    waitStage(1); step(51)
    check(Math.abs(suspension.position.y-rest)>.025,'suspension compresses before the parent rush')
    return 'Event menu, live model, target exclusion, damage, two timed rage cycles, and both ultimate counters passed'
  })
  console.log(result)
} finally {
  await browser.close()
  await server.close()
}
