import assert from 'node:assert/strict'
const {chromium}=await import(process.env.HUNT_PLAYWRIGHT??'playwright')
const browser=await chromium.launch({executablePath:process.env.HUNT_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']})
try{
  const page=await browser.newPage()
  await page.route('**/sniper-qa',r=>r.fulfill({contentType:'text/html',body:'<main id="numbers"></main>'}))
  await page.goto((process.env.HUNT_URL??'http://127.0.0.1:5173')+'/sniper-qa')
  const checks=await page.evaluate(async()=>{
    const [{Battle},{MultiBattle},{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword,tidebeast},{sniper,sniperShot,sniperDistanceScale,sniperChargeTime,sniperReloadTime,sniperExtraDamage}]=await Promise.all(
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
    result.reload=Math.abs(boss.sniperReload-sniper.focusReload)<1e-6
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
    result.reloadAnchors=[0,.75,1].map(sniperReloadTime).join(',')===[2.6,3.9,sniper.focusReload].join(',')
    result.idealBand=sniperDistanceScale(6)===1&&sniperDistanceScale(8)===1&&sniperDistanceScale(5.9)<1&&sniperDistanceScale(8.1)<1
    result.falloff=sniperDistanceScale(1)===sniper.nearScale&&sniperDistanceScale(12)===.65&&sniperDistanceScale(19)===.35
    result.curve=Array.from({length:101},(_,i)=>sniperShot(i/100)).every((x,i,arr)=>!i || x.damage>arr[i-1].damage&&x.chance>arr[i-1].chance)
    // Deterministic fixtures exercise the same input, pose, collision and damage paths as a hunt.
    reset(boss)
    const tap=(battle,key)=>{keys.add(key);advance(battle,1)}
    const untilFree=battle=>{for(let i=0;i<94 && battle.playerState!=='free';i++)advance(battle,1)}
    tap(boss,'attack');advance(boss,20);keys.add('skill');advance(boss,1)
    result.quickDamage=a.data.hp-boss.bossHp===34
    result.quickRecoveryIntact=boss.playerState==='swing' && boss.skillCooldown===0
    untilFree(boss);advance(boss,1)
    result.bufferedRecoil=boss.sniperAction==='recoil' && boss.skillCooldown===15 && boss.stamina===81
    const preBeat=boss.bossHp
    advance(boss,4);result.noPrematureHit=boss.bossHp===preBeat
    advance(boss,1);result.recoilBeat=boss.bossHp===preBeat-sniperExtraDamage.recoil
    const stepStart=boss.p.clone();untilFree(boss)
    result.stepDistance=Math.abs(boss.p.distanceTo(stepStart)-2.45)<.06
    result.stepWindow=boss.sniperChain==='step'
    reset(boss);tap(boss,'attack');untilFree(boss);begin(boss)
    result.linked=boss.sniperChargeRoute==='linked' && Math.abs(boss.sniperHitChance-(.42+.05))<1e-6
    reset(boss);tap(boss,'attack');advance(boss,51);begin(boss)
    result.expiredChain=!boss.sniperChargeRoute
    reset(boss);tap(boss,'dodge');untilFree(boss);const endRoll=boss.p.clone()
    tap(boss,'skill');advance(boss,24)
    result.escape=boss.sniperAction==='escape' && Math.abs(endRoll.distanceTo(boss.p)-3.5)<.02 && !boss.dodgeInvulnerable
    reset(boss);tap(boss,'dodge');untilFree(boss);tap(boss,'analyze')
    advance(boss,11);result.shortScanDeferred=!boss.scannedTarget
    advance(boss,1);result.shortScan=boss.sniperAction==='evadeScan' && boss.scannedTarget===a && !boss.dodgeInvulnerable
    reset(boss);tap(boss,'analyze');advance(boss,20)
    result.scanDeferred=!boss.scannedTarget && boss.bossHp===a.data.hp
    advance(boss,1);result.scanComplete=boss.scannedTarget===a && boss.stamina===92 && Math.abs(boss.scanRemaining-8)<1e-6
    tap(boss,'attack');untilFree(boss);begin(boss)
    boss.pt=sniperChargeTime(.5)-1/60;advance(boss,1)
    result.strongestOnly=Math.abs(boss.sniperHitChance-.9)<1e-6
    boss.pt=sniperChargeTime(.75)-1/60;advance(boss,1)
    result.partialCap=Math.abs(boss.sniperHitChance-.99)<1e-6
    advance(boss,120);result.fullGuaranteed=boss.sniperHitChance===1
    reset(boss);tap(boss,'analyze');advance(boss,505)
    result.scanExpires=!boss.scannedTarget && boss.scanCooldown>3
    reset(boss);tap(boss,'attack');untilFree(boss);tap(boss,'analyze')
    const observationHp=boss.bossHp;advance(boss,7)
    result.observationWindup=!boss.scannedTarget && boss.bossHp===observationHp
    advance(boss,1);result.observationHit=boss.bossHp===observationHp-sniperExtraDamage.observe && boss.scannedTarget===a
    reset(boss);tap(boss,'attack');untilFree(boss);tap(boss,'analyze')
    field.obstacles.push({x:0,z:3.5,radius:1.45,height:8});const blockedHp=boss.bossHp
    advance(boss,24);field.obstacles.pop()
    result.blockedObservation=!boss.scannedTarget && boss.bossHp===blockedHp
    reset(boss);tap(boss,'attack');untilFree(boss);tap(boss,'analyze');boss.setPlayer('hit');advance(boss,45)
    result.interruptedScan=!boss.scannedTarget && !boss.sniperChain && boss.scanCooldown>10
    reset(all);all.selectLockTarget(b);tap(all,'analyze');all.selectLockTarget(a);advance(all,22)
    result.scanLocksInstance=all.scannedTarget===b && Math.abs(all.sniperHitChance-.42)<1e-6
    all.selectLockTarget(b);result.switchBackBonus=Math.abs(all.sniperHitChance-.52)<1e-6
    reset(boss);begin(boss);advance(boss,180);fire(boss);untilFree(boss);tap(boss,'charge')
    tap(boss,'analyze');tap(boss,'skill');result.reloadBlocksSkills=boss.sniperReloading && !boss.scanCooldown && !boss.skillCooldown
    boss.setPlayer('hit');advance(boss,60)
    result.reloadInterrupt=boss.sniperNeedsReload && !boss.sniperReloading
    reset(boss);boss.stamina=7;tap(boss,'analyze');result.noFreeScan=!boss.scanCooldown && boss.playerState==='free'
    reset(all);result.retryClean=!all.scanCooldown && !all.skillCooldown && !all.scannedTarget && !all.sniperChain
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
