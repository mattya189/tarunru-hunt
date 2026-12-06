// Start Vite with --mode tama-test. This deterministic fixture runs separately from the AI hunts.
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:667,height:375},hasTouch:true})
  await page.goto((process.env.HUNT_URL??'http://localhost:5173')+'/?test&trial=monster001')
  await page.waitForFunction(()=>document.body.dataset.screen==='battle' && window.huntTest?.battle.naganotama)
  const checks=await page.evaluate(async()=>{
 const b=huntTest.battle,fx=huntTest.fx
 const {tamaBranch,collapseDamage,tamaSlots,naganotama}=await import('/src/naganotama/combat.ts')
 const Vector3=b.p.constructor
 const result={}, moves=[],blasts=[],pulses=[]
 const keys=new Set(),held=new Set(),inp={movement:o=>{o.x=o.y=0},has:k=>keys.has(k),held:k=>held.has(k),take:k=>keys.delete(k),clearCombatBuffer:()=>keys.clear(),updateGestures(){},cancelGestures(){},takeChargeCancel:()=>false,takeChargeRelease:()=>false}
 const keep=b.updateBoss, strike=b.tamaStrike.bind(b)
 b.updateBoss=()=>{}
 b.tamaStrike=(v,d,l,c,per,center,r,...rest)=>{if(l==='劇毒')pulses.push(b.elapsed);if(['劇毒大凝縮','劇毒爆発'].includes(l))blasts.push([l,b.elapsed,d,center.toArray()]);return strike(v,d,l,c,per,center,r,...rest)}
 const reset=()=>{b.reset();b.m.set(b.p.x,0,b.p.z-5);b.monster.animate('idle',0);b.selectLockTarget(b.monster);keys.clear();held.clear();pulses.length=blasts.length=0}
 const step=(n=1)=>{for(let j=0;j<n;j++){const c=b.tamaCast;b.update(1/60,inp,0);if(b.tamaCast&&b.tamaCast!==c)moves.push(b.tamaCast.art)}}
 const wait=t=>step(Math.ceil(t*60))
 const use=k=>{keys.add(k);step()}
 const field=()=>{held.add('skill');step(42)}
 reset();use('attack');const fired=b.elapsed;use('charge');step(27)
 result.recoveryHeld=b.playerState==='swing' && !!b.tamaQueue
 step(3);result.queuedTwin=b.tamaCast?.art==='twin' && b.elapsed-fired>=.49 && !b.tamaQueue
 step(38);result.mark=b.tamaMarked===b.monster
 use('condense');result.remote=b.tamaCast?.art==='remote'
 reset();field();const prev=b.tamaZone;const stamina=b.stamina;b.stamina=1
 use('charge');use('condense');result.insufficientKeepsField=prev===b.tamaZone&&prev.follows
 b.stamina=stamina;b.tamaReady.charge=b.elapsed+3;b.tamaReady.condense=b.elapsed+3
 use('charge');use('condense');result.cooldownKeepsField=prev===b.tamaZone&&prev.follows
 reset();field();use('dodge');step(16);result.step=!!b.tamaZone.usedStep && !b.dodgeInvulnerable
 held.delete('skill');step();const at=b.tamaZone.center.clone();b.p.x+=7
 use('condense');step(90)
 result.exclusiveForced=blasts.length===1 && blasts[0][0]==='劇毒大凝縮'&&pulses.length===0 && blasts[0][2]===collapseDamage(0)
 result.fixedOrigin=at.distanceTo(new Vector3().fromArray(blasts[0][3]))<.001
 result.sharedCooldown=b.tamaCooldown('condense')>tamaSlots.condense.cooldown-1.6
 result.lateCollapse=[]
 for(const skip of [0,4,8,9]){reset();field();held.clear();step(skip*30);const tickCount=pulses.length;use('condense');step(90);result.lateCollapse.push([skip,tickCount,pulses.length,blasts.length,blasts[0]?.[2]])}
 result.tickCounts=[]
 for(const dt of [1/60,1/30,.15]){reset();field();held.clear();let acc=0;for(let n=0;n<8/dt;n++){acc+=Math.min(.07,dt);while(acc>=1/60){acc-=1/60;step()}}while(b.tamaZone)step();result.tickCounts.push([dt,pulses.length,blasts.length,blasts[0]?.[2]])}
 reset();use('attack');use('charge');b.setPlayer('hit');step();result.hitClears=!b.tamaQueue&&!b.tamaCast
 reset();use('attack');use('charge');b.outcome='failure';step();result.endClears=!b.tamaQueue
 reset();use('attack');use('condense');b.selectHunter();result.switchClears=!b.tamaQueue&&!b.tamaCast
 b.selectHunter(undefined,undefined,false,undefined,false,true);reset()
 result.priority1=tamaBranch('charge',true,true,true,true,true)==='scatter'&&tamaBranch('charge',false,true,true,true,true)==='counter'&&tamaBranch('charge',false,false,false,true,true)==='twin'
 result.priority2=tamaBranch('condense',true,true,true,true,true)==='collapse'&&tamaBranch('condense',false,true,true,true,true)==='remote'&&tamaBranch('condense',false,false,true,true,true)==='repel'
 result.damageCurve=[0,4,8,9].map(collapseDamage);result.blastDamage=naganotama.blastDamage
 b.updateBoss=keep;b.tamaStrike=strike;b.reset()
 return result
})
  for(const [key,value] of Object.entries(checks))if(typeof value==='boolean')assert.equal(value,true,key)
  for(const [dt,...counts] of checks.tickCounts)assert.deepEqual(counts,[9,1,checks.blastDamage],String(dt))
  for(const [n,before,after,blasts,damage] of checks.lateCollapse){
    assert.deepEqual([before,after,blasts],[n,n,1]);assert.equal(damage,checks.damageCurve[[0,4,8,9].indexOf(n)])
  }
  console.log(checks)
}finally{await browser.close()}
