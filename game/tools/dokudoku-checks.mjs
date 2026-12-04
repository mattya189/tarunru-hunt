export function validateDokudoku(b) {
  const assert=(value,description)=>{if(!value)throw Error(description);checks.push(description)}
  const checks=[], tier=b.monster.data.hp, part=b.monster.parts[0]
  const input={movement(o){o.x=o.y=0},take(){return false},has(){return false},held(){return false},
    clearCombatBuffer(){},updateGestures(){},cancelGestures(){},takeChargeCancel(){return false},takeChargeRelease(){return false}}
  const step=(n)=>{for(let i=0;i<n;i++) b.update(1/60,input,0)}
  b.reset()
  assert(b.field.data.landscape==='deepwood'&&b.field.radius===19,'密林の19m戦闘区画')
  assert(b.monster.details.bones.length===64,'元の骨格を保持')
  assert(tier===3200,'試作のHP')
  b.intro=0;b.coat()
  assert(b.goldOn&&b.attackRecoveryScale===1.15,'金粉で攻撃後の硬直が伸びる')
  b.onDodge();assert(b.goldOn,'通常回避1回では金粉が残る')
  b.onDodge();assert(!b.goldOn,'通常回避2回で金粉が取れる')
  b.coat();b.begin('scratch');b.onPlayerAttack();b.onPlayerAttack();b.onPlayerAttack()
  assert(b.chargeLevel===3&&b.magnetPending,'金粉中、予兆に3回割り込むと帯電最大')
  b.reset();b.intro=0;b.coat();b.contactStatus('swap')
  assert(!b.goldOn&&b.poison===4,'金粉が毒に変換される')
  b.contactStatus('swap')
  assert(b.goldOn&&b.poison===0,'毒が金粉に変換される')
  b.reset();b.intro=0;b.begin('charge')
  let turns=0,maxTrails=0
  for(let i=0;i<380;i++) {
    step(1)
    if(b.kokkoTiming?.pass===2)turns++
    maxTrails=Math.max(maxTrails,b.trails.length)
    if(b.topples)break
  }
  assert(turns>0&&maxTrails===2&&b.topples===1&&b.recovery>=3.15,'突進2本、毒軌跡2本、転倒の隙')
  b.reset();b.intro=0;b.p.z=15;b.begin('rain')
  let maxLift=0, highUntouchable=false, lowHalf=false, kickSeen=false
  for(let i=0;i<435;i++){
    step(1)
    const height=b.cameraFlightHeight
    maxLift=Math.max(maxLift,height)
    if(height>9&&!b.acceptBossDamage())highUntouchable=true
    if(height>.65&&height<2.8&&b.acceptBossDamage()&&b.bossPartDamage(part,100)===50)lowHalf=true
    if(b.kokkoPhase==='kick')kickSeen=true
    if(kickSeen&&b.kokkoPhase==='recovery')break
  }
  assert(maxLift>=11.45&&maxLift<=11.501&&highUntouchable&&lowHalf&&kickSeen&&b.lift===0,'11.5m金雨、高空無効、低空半減、キック着地')
  b.reset();b.intro=0;b.opening=3
  b.m.set(0,0,0);b.bossYaw=Math.PI*.5
  for(const id of ['scratch','cry','swap','charge','dust','rain']) b.next.set(id,99)
  b.p.set(3,0,0)
  const front=b.decideAttack()
  b.p.set(0,0,3)
  const side=b.decideAttack()
  b.p.set(-3,0,0)
  assert(front!=='tail'&&side!=='tail'&&b.decideAttack()==='tail','フリフリンは背後でだけ選択')
  b.begin('tail')
  b.p.set(2,0,0)
  step(116)
  assert(b.hp===b.weapon.hp&&b.bossYaw===Math.PI*.5,'予兆後に正面へ回っても追尾・尻尾直撃なし')
  step(24)
  assert(b.hp<b.weapon.hp,'叩きつけ後の毒波は正面にも届く')
  b.reset();b.intro=0;b.m.set(0,0,0);b.bossYaw=Math.PI*.5
  b.lift=11.5;b.p.set(3,0,0)
  b.startRainLanding()
  assert(b.kokkoPhase==='kick','空中で正面の相手には金キック')
  b.p.set(0,0,3)
  b.startRainLanding()
  assert(b.kokkoPhase==='kick','空中で真横の相手にも尻尾落としを選ばない')
  b.p.set(-4,0,0)
  b.startRainLanding()
  const rearTell=b.kokkoTiming.aim
  assert(b.kokkoPhase==='poisonDrop'&&rearTell[0]<0,'空中で背後の相手には毒玉落とし')
  b.p.set(3,0,0)
  step(45)
  assert(b.kokkoTiming.yaw===Math.PI*.5&&b.kokkoTiming.aim[0]===rearTell[0]&&b.bossYaw===Math.PI*.5,
    '空中の尻尾落としも正面へ向き直らず背後へ落とす')
  b.p.set(-4,0,0)
  b.startRainLanding()
  assert(b.kokkoPhase==='goldDrop','次に背後を取られたら金玉落とし')
  if(b.mimic){
    b.reset();b.intro=0
    b.guard=true;b.justGuardUntil=b.elapsed+1
    b.damage(17,b.m,'scratch','poison')
    assert(b.mimic.points>0&&b.poison===0,'引っ掻きJGで毒なし・召喚点を獲得')
    b.guard=true;b.justGuardUntil=b.elapsed+1;b.immune=0
    b.damage(12,b.m,'tail','guardPoison')
    assert(b.poison===0,'フリフリンの毒波をJGで防ぐ')
  }
  return checks
}
