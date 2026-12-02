import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

const { chromium } = await import(process.env.WRAITH_PLAYWRIGHT ?? 'playwright')
const executablePath=process.env.WRAITH_CHROMIUM
const browser=await chromium.launch(executablePath?{executablePath,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{})
const origin=process.env.WRAITH_URL??'http://127.0.0.1:5173'
try {
  const page=await browser.newPage({viewport:{width:1100,height:640}})
  await page.route('**/wraith-qa',route=>route.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
  await page.goto(origin+'/wraith-qa')
  const result=await page.evaluate(async (icon)=>{
    const [{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword},{WraithBattle},{wraith,moves},{quests},G,T]=await Promise.all([
      import('/src/monster-model.ts'),import('/src/hunter.ts'),import('/src/world.ts'),import('/src/fields.ts'),
      import('/src/effects.ts'),import('/src/config.ts'),import('/src/wraith/battle.ts'),import('/src/wraith/config.ts'),
      import('/src/quests.ts'),import('/src/wraith/geometry.ts'),import('/node_modules/.vite/deps/three.js'),
    ])
    const arena=new Arena(fieldFor(wraith.fieldId))
    await arena.prepare()
    const model=await MonsterModel.load(wraith), hunter=new HunterModel()
    const b=new WraithBattle(model,hunter,arena,new Effects(),greatsword)
    const check=(ok,msg)=>{if(!ok) throw new Error(msg)}
    const press=new Set()
    let heldGuard=false
    const input={
      updateGestures(){},cancelGestures(){},clearCombatBuffer(){press.clear()},
      take:key=>press.delete(key),has:key=>press.has(key),held:key=>key==='guard'&&heldGuard,
      movement:v=>{v.x=0;v.y=0},takeChargeRelease:()=>false,takeChargeCancel:()=>false,
    }
    const dt=1/60
    const step=(frames,fn)=>{for(let i=0;i<frames;i++) {fn?.(i);b.update(dt,input,0)}}
    const fight=quests.find(q=>q.monster.id===wraith.id)
    check(fight.event && fight.difficulty===2 && arena.data.name==='シネマワールド','quest configuration')
    check(wraith.model.endsWith('/wraith-face.glb'),'face model is the configured asset')
    check(model.details.clips.includes('Idle_Float') && model.parts.length===2,'model binding')
    check(!arena.blocksGround(0,0,1),'cinema field opens')
    const arm=model.root.getObjectByName('UpperArmL')
    check(arm,'skinned shoulder binding')
    const health=greatsword.hp
    const hits=[moves.thrust.damage,moves.ambush.damage,moves.pull.damage,moves.drop.damage,moves.claws.damage,moves.claws.followup,
      moves.ultimate.sweepDamage,moves.ultimate.laneDamage,moves.ultimate.burstDamage]
    check(hits.every(d=>[3,4].includes(Math.ceil(health/d))),'every direct hit requires three or four hits at base HP')
    check(model.root.children[0].position.y>=.4,'standing hover offset')
    check(new T.Box3().setFromObject(model.root,true).min.y-model.root.position.y>.10,'visible floor clearance at idle')
    const resting=arm.quaternion.clone()
    b.start('drop')
    heldGuard=true; press.add('guard')
    step(38)
    check(model.root.children[0].position.y>3.8 && arm.quaternion.angleTo(resting)>.3,'drop lifts and spreads the rig before impact')
    step(27)
    check(b.hp===health-moves.drop.damage && b.stamina===100,'red drop bypasses guard')
    b.reset(); heldGuard=false
    b.start('claws')
    b.p.set(0,.0,-2.5); b.m.set(0,0,-6)
    step(1)
    heldGuard=true; b.playerYaw=Math.PI; press.add('guard')
    step(37)
    check(b.hp>health-moves.claws.damage && b.stamina<100,'regular attack can be guarded')
    b.reset(); heldGuard=false
    b.m.set(0,0,-5); b.p.set(0,0,0)
    const blade=model.root.getObjectByName('BladeR')
    const veil=model.root.getObjectByName('Veil')
    const bladeRest=blade.quaternion.clone(), veilRest=veil.quaternion.clone()
    b.elapsed=b.nextThrust; b.nextAt=0; step(1)
    check(b.active?.id==='thrust','midrange picks the new move')
    step(47)
    check(blade.quaternion.angleTo(bladeRest)>.09 && veil.quaternion.angleTo(veilRest)>.06,'blade and veil have independent attack motion')
    step(8)
    check(b.hp===health-moves.thrust.damage && b.active?.phase===99,'thrust hits the telegraphed lane')
    const ambushFlank=()=>{
      b.m.set(0,0,-4); b.p.set(0,0,0)
      b.start('ambush')
      return Math.sign(b.active.goal.x)
    }
    b.reset()
    const firstFlank=ambushFlank()
    check(firstFlank!==0 && ambushFlank()===-firstFlank,'ambush alternates sides')
    b.reset(); heldGuard=false
    b.p.set(0,0,0)
    b.addMist(b.p.clone(),undefined,2.65,6)
    step(55)
    check(b.poisonTicks===3,'mist applies poison without stacking')
    b.p.set(12,0,0); b.nextAt=100
    step(155)
    check(b.hp===124 && b.poisonTicks===0,'poison persists outside mist and totals six damage')
    b.reset()
    b.bossHp=wraith.hp*.4+1
    step(1); check(!b.rage,'not enraged over 40%')
    b.bossHp=wraith.hp*.4
    step(1); check(b.rage,'enrage at exactly 40%')
    b.reset()
    b.p.set(0,0,1)
    b.start('ultimate')
    const phase=n=>{for(let i=0;i<180 && b.active?.phase!==n;i++) step(1);check(b.active?.phase===n,'phase '+n)}
    phase(1)
    const bossBefore=b.m.clone()
    step(8)
    check(b.phasing && !b.acceptBossDamage(),'short invisible teleport')
    phase(2)
    check(!b.m.equals(bossBefore),'first teleport moves the boss')
    check(b.active.lanes.length===3 && b.visuals.clones.every(o=>o.visible),'three attacks from three bodies')
    check(b.reticleTargets.length===1,'only the real boss can be targeted')
    step(20)
    check(b.visuals.clones.every(o=>o.children[0].position.y>.5 && o.children[0].rotation.x<-.1),'clones share the physical windup')
    const current=b.active
    const directions=current.lanes.map(l=>l.direction)
    check(directions[0].distanceTo(directions[1])>.05 && directions[0].distanceTo(directions[2])>.05,'different lane directions')
    for(const [i,l] of current.lanes.entries()) for(const m of current.lanes.slice(i+1)) {
      const dx=m.origin.x-l.origin.x,dz=m.origin.z-l.origin.z,det=l.direction.x*m.direction.z-l.direction.z*m.direction.x
      if(Math.abs(det)<.01) continue
      const t=(dx*m.direction.z-dz*m.direction.x)/det
      const intersection=l.origin.clone().addScaledVector(l.direction,t)
      if(G.insideLane(intersection,l.origin,l.direction,l.length,l.width)&&G.insideLane(intersection,m.origin,m.direction,m.length,m.width)) {
        b.p.copy(intersection); break
      }
    }
    phase(3)
    check(!b.visuals.clones.some(o=>o.visible),'clones disappear before final attack')
    check(b.visuals.beamBodies.every(o=>o.visible),'three raised beams fire together')
    const gap=current.anchor.clone().addScaledVector(current.escape,3.4)
    const danger=current.anchor.clone().addScaledVector(current.escape,-3.4)
    check(!arena.blocksGround(gap.x,gap.z,.44),'white escape lane has floor')
    check(!G.insideBurst(gap,current.anchor,current.escape) && G.insideBurst(danger,current.anchor,current.escape),'burst cutout vs danger')
    b.p.copy(gap); b.poisonTicks=b.exposure=0; const hp=b.hp
    phase(99)
    check(b.hp===hp && b.active.after===2.4,'gap avoids finisher and grants recovery')
    step(8)
    check(b.visuals.shock.visible && b.visuals.pillars.some(o=>o.visible),'eruption leaves a brief directional shockwave and columns')
    b.reset(); b.nextAt=12
    step(730)
    check(b.active?.id==='ultimate' && !b.rage,'first ultimate scheduled near 12 seconds')
    const base=b.lastUltimate
    b.bossHp=wraith.hp*.40; step(1)
    check(Math.abs(b.nextUltimate-base-14)<.001,'rage shortens ultimate interval only')
    b.reset()
    check(!b.rage && !b.visuals.clones.some(o=>o.visible),'retry resets encounter state')
    const o=new T.Vector3(0,0,-4), direction=new T.Vector3(0,0,1)
    const identical=Array.from({length:3},()=>({origin:o,direction,length:8,width:1.7}))
    b.p.set(0,0,0)
    let resolved=0
    const hit=b.resolvePlayerDamage.bind(b)
    b.resolvePlayerDamage=(...args)=>{resolved++;return hit(...args)}
    b.fire(identical,moves.ultimate.laneDamage,'三界封霧',0xb46cff)
    check(b.hp===health-moves.ultimate.laneDamage && resolved===1,'overlapping lanes resolve only one hit')
    if(icon) {
      const {Scene,PerspectiveCamera,WebGLRenderer,AmbientLight,DirectionalLight,Color,Box3,Vector3}=T
      const scene=new Scene()
      scene.background=new Color(0x241733)
      scene.add(model.root,new AmbientLight(0xcac8ff,1.85))
      const sun=new DirectionalLight(0xffebff,2.45)
      sun.position.set(3,6,8); scene.add(sun)
      const rim=new DirectionalLight(0x946aff,2.8)
      rim.position.set(-3,2,-4); scene.add(rim)
      model.root.position.set(0,0,0)
      model.root.rotation.set(0,-.26,0)
      model.poseWraith(0,[0,0,.12,0,0,0,0,0,0,0])
      const center=new Box3().setFromObject(model.root).getCenter(new Vector3())
      const camera=new PerspectiveCamera(31,1,.1,40)
      camera.position.set(.28,center.y+.16,10)
      camera.lookAt(center)
      const renderer=new WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
      renderer.setSize(192,192)
      renderer.render(scene,camera)
      return {icon:renderer.domElement.toDataURL('image/webp',.92)}
    }
    return {ok:true}
  },Boolean(process.env.WRAITH_ICON))
  if(result.icon) {
    assert.match(result.icon,/^data:image\/webp/)
    await writeFile(process.env.WRAITH_ICON,Buffer.from(result.icon.split(',')[1],'base64'))
  } else assert.equal(result.ok,true)
  console.log('Wraith model, event field, poison, guard, teleports, clones, burst gap, rage and retry passed.')
} finally {
  await browser.close()
}
