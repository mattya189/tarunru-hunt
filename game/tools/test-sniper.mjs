import assert from 'node:assert/strict'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']})
try{
  const page=await browser.newPage()
  await page.route('**/sniper-qa',r=>r.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
  await page.goto((process.env.HUNT_URL??'http://127.0.0.1:5173')+'/sniper-qa')
  const checks=await page.evaluate(async()=>{
    const [{Battle},{MultiBattle},{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,tidebeast},{sniper,sniperShot,sniperDistanceScale,sniperChargeTime,sniperReloadTime}]=await Promise.all(
      ['battle','multi-battle','monster-model','hunter','world','fields','effects','config','sniper/combat'].map(n=>import('/src/'+n+'.ts')))
    const field=new Arena(fieldFor()), fx=new Effects(), hunter=new HunterModel()
    const [a,b]=await Promise.all([MonsterModel.load(tidebeast),MonsterModel.load(tidebeast)])
    const boss=new Battle(a,hunter,field,fx,greatsword)
    const enemy=new Battle(b,hunter,field,fx,greatsword)
    const all=new MultiBattle([boss,enemy],tidebeast,[[0,-3],[3,-3]],hunter,field,fx,greatsword)
    const result={}
    const keys=new Set()
    let pressed=false,cancel=false,move=0
    const input={movement:v=>{v.x=move;v.y=0},has:k=>keys.has(k),held:k=>k==='charge'&&pressed,take:k=>keys.delete(k),
      clearCombatBuffer:()=>keys.clear(),takeChargeCancel:()=>{const value=cancel;cancel=false;return value},
      takeChargeRelease:()=>false,updateGestures:()=>{},cancelGestures:()=>{}}
    const advance=(battle,frames)=>{for(let i=0;i<frames;i++) battle.update(1/60,input,0)}
    const begin=battle=>{keys.add('charge');pressed=true;advance(battle,1)}
    const fire=battle=>{pressed=false;advance(battle,1)}
    const reset=battle=>{
      battle.selectHunter(undefined,undefined,false,undefined,true);battle.reset()
      a.root.position.set(0,0,0);a.animate('idle',0);b.root.position.set(0,0,0);b.animate('idle',0)
      battle.p.set(0,0,7);battle.selectLockTarget(a);pressed=cancel=false;move=0;keys.clear()
    }
    boss.updateBoss=enemy.updateBoss=()=>{}
    reset(boss)
    Math.random=()=>.999
    begin(boss);advance(boss,Math.ceil(sniper.fullTime*60))
    result.full= boss.sniperCharge===1
    fire(boss)
    result.damage=a.data.hp-boss.bossHp
    result.reload=Math.abs(boss.sniperReload-4.4)<1e-6
    advance(boss,44);keys.add('charge');advance(boss,1)
    result.manualReloadStarts=boss.sniperReloading&&boss.sniperNeedsReload
    advance(boss,42)
    keys.add('charge');pressed=true;advance(boss,1)
    result.reloadBlocksCharge=boss.playerState==='free'&&!boss.sniperNeedsReload
    reset(boss)
    begin(boss);advance(boss,60);fire(boss)
    result.miss=boss.bossHp===a.data.hp && document.querySelector('#numbers').textContent.includes('MISS')
    reset(boss)
    Math.random=()=>.001
    begin(boss);advance(boss,60);fire(boss)
    result.partialDamage=a.data.hp-boss.bossHp
    reset(boss)
    begin(boss)
    boss.pt=sniperChargeTime(.75)-1/60
    keys.add('skill');advance(boss,1)
    result.partialStepHit=a.data.hp-boss.bossHp===210 && !boss.sniperNeedsReload
    reset(boss)
    const baseDamage=boss.bossPartDamage
    boss.bossPartDamage=(_part,damage)=>damage*2
    begin(boss);advance(boss,Math.ceil(sniper.fullTime*60));fire(boss)
    result.soloCap=a.data.hp-boss.bossHp===600
    boss.bossPartDamage=baseDamage
    reset(boss)
    begin(boss)
    const position=boss.p.clone()
    move=1;keys.add('dodge');keys.add('guard')
    advance(boss,240)
    result.stationary=boss.p.distanceTo(position)<.001 && !boss.guard && boss.playerState==='charge' && boss.sniperCharge===1
    move=0;keys.add('skill');advance(boss,1)
    result.stepShot=boss.playerState==='skill' && a.data.hp-boss.bossHp===300 && !boss.sniperNeedsReload
    advance(boss,18)
    result.retained=boss.playerState==='free' && Math.abs(boss.sniperCharge-.30)<1e-6 && boss.skillCooldown>14.6
    pressed=false;cancel=true;advance(boss,118)
    result.decay=boss.sniperCharge>.24 && boss.sniperCharge<.26
    begin(boss)
    result.resume=boss.playerState==='charge' && boss.sniperCharge>.24 && boss.sniperCharge<.26
    reset(boss)
    Math.random=()=>.999
    begin(boss);advance(boss,66);keys.add('skill');advance(boss,1)
    result.partialStepMiss=boss.bossHp===a.data.hp && boss.sniperCharge===0 && !boss.sniperNeedsReload
    reset(all)
    // Same depth but different targets. A fully charged shot can damage only the selected slot.
    a.root.position.set(-2,0,0);a.animate('idle',0)
    b.root.position.set(2,0,0);b.animate('idle',0)
    all.selectLockTarget(b)
    Math.random=()=>.999
    begin(all);advance(all,Math.ceil(sniper.fullTime*60));fire(all)
    result.lockedTargetOnly=boss.bossHp===a.data.hp&&enemy.bossHp===b.data.hp-600
    reset(all)
    enemy.bossPartDamage=(_part,damage)=>damage*2
    all.selectLockTarget(b)
    begin(all);advance(all,Math.ceil(sniper.fullTime*60));fire(all)
    result.multiCap=boss.bossHp===a.data.hp&&enemy.bossHp===b.data.hp-600
    result.chargeAnchors=[0,.25,.50,.75,1].map(r=>sniperShot(r).damage).join(',')==='65,170,300,420,600'
    result.reloadAnchors=[0,.75,1].map(sniperReloadTime).join(',')==='2.6,3.9,4.4'
    result.idealBand=sniperDistanceScale(6)===1&&sniperDistanceScale(8)===1&&sniperDistanceScale(5.9)<1&&sniperDistanceScale(8.1)<1
    result.falloff=sniperDistanceScale(1)<.25&&sniperDistanceScale(12)===.65&&sniperDistanceScale(19)===.35
    result.curve=Array.from({length:101},(_,i)=>sniperShot(i/100)).every((x,i,arr)=>!i || x.damage>arr[i-1].damage&&x.chance>arr[i-1].chance)
    all.selectHunter()
    result.switchBack=!all.sniper&&hunter.weapon.children.some(child=>child.isMesh&&child.visible)
    return result
  })
  console.log(checks)
  const {damage,partialDamage,...flags}=checks
  assert.equal(damage,600)
  assert.ok(partialDamage>0&&partialDamage<600)
  for(const [label,value] of Object.entries(flags)) assert.equal(value,true,label)
}finally{await browser.close()}
