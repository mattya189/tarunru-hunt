// Browser-side controller shared by the timing runner and the video replay.
export function driver(b, id, config, options={}) {
  const { greatswordCharge, sniper, sniperChargeTime, ganmelAttacks, ganmelRoll }=config
  const keys=new Set()
  let guard=false,charge=false,released=false,x=0,z=0,oldGuard=false,endCharge=0,dir=1,nextStep=0,stepEnabled=options.useStep!==false
  const telemetry={steps:0,fullShots:0,partialShots:0,quickShots:0,damage:[]}
  const input={
    movement(out){out.x=x;out.y=z},
    take(key){return keys.delete(key)},
    has(key){return keys.has(key)},
    held(key){return key==='guard'?guard:key==='charge'?charge:keys.has(key)},
    clearCombatBuffer(){keys.clear()},updateGestures(){},cancelGestures(){},
    takeChargeCancel(){return false},
    takeChargeRelease(){const value=released;released=false;return value},
  }
  function next(yaw) {
    keys.clear()
    const previousCharge=charge
    guard=false; x=z=0
    if(b.outcome) { charge=false;return input }
    const {p,m,elapsed,playerState,bossState}=b
    const dx=m.x-p.x,dz=m.z-p.z,d=Math.hypot(dx,dz)
    const ux=dx/Math.max(d,.01),uz=dz/Math.max(d,.01)
    const ganId=b.id
    const activeAttack=ganId?ganmelAttacks[ganId]:b.attack
    const idAttack=ganId??activeAttack?.id
    const wind=ganId?(ganId==='berserk' && b.runNumber>1?ganmelRoll.turnTime:ganId==='berserk'?activeAttack.windup:activeAttack.windup/(b.rage?1.14:1))
      : (activeAttack?.windup??0)/(b.rage?b.monster.data.rage.tempo:1)
    const telegraph=bossState==='windup'
    const danger=!!activeAttack&&(telegraph||bossState==='attack')
    const isLine=['rush','leap','charge','berserk','jump'].includes(idAttack)
    const isWave=['special','tremor'].includes(idAttack)
    const toHit=telegraph?wind-b.bt:-b.bt
    const desired= id==='sniper'?(options.distance??7):id==='flare'?3.8:id==='prankster'?3.65:1.75
    let vx=0,vz=0,evade=false
    const retreat=d<desired-(id==='sniper'?.5:1.15)
    const approach=d>desired+(id==='sniper'?.5:.32)
    if(playerState==='free'||playerState==='charge'){
      const amount=(retreat?-1:approach?1:0)*(id==='sniper'&&playerState==='charge'?.8:1)
      vx=ux*amount;vz=uz*amount
      if(id==='sniper'&&d>desired-1.25&&d<desired+1.0&&Math.abs(amount)===0){
        vx=uz*.26*dir;vz=-ux*.26*dir
      }
    }
    if(danger && ((isLine && d<(idAttack==='jump'?11:16)) ||
       (isWave && d<(idAttack==='tremor'?4.8:10)) ||
       (!isLine && !isWave && d<3.9))) {
      if(isLine && (telegraph ? toHit<.38 : b.bt<.40)){
        vx=uz*dir;vz=-ux*dir
        if(id==='sniper'&&playerState==='charge'&&b.chargeValue>=.36&&elapsed>=nextStep&&!b.skillCooldown&&stepEnabled){
          keys.add('skill');nextStep=elapsed+.6;telemetry.steps++
        } else if((playerState==='free'||playerState==='charge') && toHit<.115 && toHit>-.19 && id!=='mimic'){
          const rolling=ganId?b.rolling:bossState==='attack'
          if(!ganId||!rolling||d<6||ganId==='jump') {keys.add('dodge');evade=true}
        }
      }
      if(!evade&&!keys.has('skill')&&(id==='mimic'||!isLine||d<4.9) && toHit<(id==='mimic'?.55:.20) && toHit>-(isLine?.75:.28)){
        if(playerState==='free' || playerState==='swing'){
          guard=true;if(!oldGuard) keys.add('guard')
        }
      }
    }
    if(b.hp<(id==='mimic'?91:65)&&b.canDrinkPotion&&(!danger||d>6.8||toHit>1||id==='mimic'&&bossState==='recovery')) keys.add('potion')
    if(playerState==='free' && !guard && !evade && !keys.has('potion')) {
      if(id==='sniper') {
        if(b.sniperNeedsReload && (!danger||toHit>.77||d>9.2) && d>3.7) keys.add('charge')
        else if(!b.sniperNeedsReload && !b.sniperReload && d<=10 && b.stamina>=sniper.chargeCost+12 && (!telegraph || toHit>.38 || d>3.65)){
          keys.add('charge');charge=true;endCharge=options.partial??1
          if(options.varied && elapsed>6 && telemetry.fullShots>=1 && !telemetry.partialShots && d>3.3) endCharge=.60
        } else if(d<10 && (d<4.15||b.stamina<sniper.chargeCost||options.useQuick && b.sniperReload)) keys.add('attack')
      } else if(d<desired+1.05) {
        if(id==='flare'){
          if(b.flare.available) keys.add('charge');else keys.add('attack')
        } else if(id==='reaper'){
          if(b.reaper.ready) keys.add('deathline')
          else if(b.hp>70&&!b.reaper.bloodActive(elapsed)) keys.add('blood')
          else keys.add('attack')
        } else if(id==='mimic'&&b.mimic.canSummon(elapsed)) keys.add('skill')
        else if(id==='prankster'&&!b.prankster.mark&&!b.skillCooldown&&d<4) keys.add('skill')
        else if(b.stamina>=33 && (id==='prankster' || !danger || id==='greatsword'&&toHit>.5)) {
          charge=true;keys.add('charge')
          endCharge=id==='greatsword'?greatswordCharge.fullTime:id==='mimic'?.82:b.prankster?.mark?.quickCharge ? .52 : 1.12
        } else keys.add('attack')
      } else if(id==='mimic'&&d<8&&b.mimic.canSummon(elapsed)) keys.add('skill')
      else charge=false
    }
    if(playerState==='charge'){
      if(id==='sniper'){
        charge=b.pt+1/60+1e-9<sniperChargeTime(endCharge)
        if(telegraph&&toHit<.23&&d<4.15&&b.chargeValue>.55&&!keys.has('skill')) charge=false
        if(keys.has('skill')) charge=true
        if(previousCharge&&!charge&&!evade) {
          if(endCharge===1&&b.chargeValue>.98) telemetry.fullShots++
          else telemetry.partialShots++
        }
      } else charge=b.pt+1/60<endCharge
    }
    if(id==='sniper'&&playerState==='charge'&&endCharge===1&&b.sniperBracing&&!evade&&!keys.has('skill')&&(!danger||toHit>.5||d>9))vx=vz=0
    if(id==='sniper'&&keys.has('attack')) telemetry.quickShots++
    if(!['charge','free','skill'].includes(playerState)) charge=false
    if(previousCharge&&!charge&&playerState==='charge') released=true
    x=-Math.cos(yaw)*vx+Math.sin(yaw)*vz
    z=-Math.sin(yaw)*vx-Math.cos(yaw)*vz
    if(b.field.blocksGround(p.x+vx*.7,p.z+vz*.7,.45)&&id==='sniper'&&retreat) dir*=-1
    oldGuard=guard
    return input
  }
  return {next,telemetry}
}
