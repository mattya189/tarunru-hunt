// Browser-side controller shared by the timing runner and the video replay.
export function driver(b, id, config, options={}) {
  const { greatswordCharge, sniper, sniperChargeTime, ganmelAttacks, ganmelRoll, ravenAttacks, circle, naganotama }=config
  const keys=new Set()
  let field=false, beam=false, wantField=false, fieldWas=false
  let guard=false,charge=false,released=false,x=0,z=0,oldGuard=false,endCharge=0,dir=1,nextStep=0,stepEnabled=options.useStep!==false
  const telemetry={fields:0, blasts:0, steps:0,fullShots:0,partialShots:0,quickShots:0,damage:[]}
  const input={
    movement(out){out.x=x;out.y=z},
    take(key){return keys.delete(key)},
    has(key){return keys.has(key)},
    held(key){return key==='skill'?field:key==='attack'?beam||keys.has(key):key==='guard'?guard:key==='charge'?charge:keys.has(key)},
    clearCombatBuffer(){keys.clear()},updateGestures(){},cancelGestures(){},
    takeChargeCancel(){return false},
    takeChargeRelease(){const value=released;released=false;return value},
  }
  function next(yaw) {
    keys.clear()
    const previousCharge=charge
    guard=false; beam=false; x=z=0
    if(b.outcome) { charge=false;return input }
    const {p,m,elapsed,playerState,bossState}=b
    const dx=m.x-p.x,dz=m.z-p.z,d=Math.hypot(dx,dz)
    const ux=dx/Math.max(d,.01),uz=dz/Math.max(d,.01)
    const ganId=b.id
    const ravenId=b.current
    const isRaven=!!ravenAttacks && b.monster.data.id==='terracular-raven'
    const activeAttack=ganId?ganmelAttacks[ganId]:ravenId?ravenAttacks[ravenId]:b.attack
    const idAttack=ganId??ravenId??activeAttack?.id
    const wind=ganId?(ganId==='berserk' && b.runNumber>1?ganmelRoll.turnTime:ganId==='berserk'?activeAttack.windup:activeAttack.windup/(b.rage?1.14:1))
      : ravenId?b.windup(ravenId):(activeAttack?.windup??0)/(b.rage?b.monster.data.rage.tempo:1)
    const telegraph=bossState==='windup'
    const danger=!!activeAttack&&(telegraph||bossState==='attack')
    const isLine=['rush','leap','charge','berserk','jump','laser','feathers'].includes(idAttack)
    const isWave=['special','tremor'].includes(idAttack)
    const toHit=telegraph?wind-b.bt:-b.bt
    const desired= id==='sniper'?(options.distance??7):id==='flare'?3.8:id==='prankster'?3.65:id==='naganotama'?(options.distance??(isRaven?7.1:2.45)):1.75
    let vx=0,vz=0,evade=false
    const retreat=d<desired-(id==='sniper' || id==='naganotama'&&isRaven?.5:1.15)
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
    const ravenUltimate=ravenId==='ultimate' && ['windup','attack'].includes(bossState)
    const flee=ravenUltimate && bossState==='attack' && b.bt>circle.featherTime-1.35
    const dance=ravenUltimate && bossState==='attack' && !flee
    if(ravenUltimate){
      if(flee){ const radial=d<7.8?-1:0; vx=ux*radial+uz*.15;vz=uz*radial-ux*.15 }
      else if(dance) {
        const radial=d<4.0?-.45:d>5.5?.50:0
        vx=ux*radial+uz*.89;vz=uz*radial-ux*.89
      }
    }
    if(ravenId==='marks' && bossState==='attack' && d<desired+1.4){
      vx=uz*.91;vz=-ux*.91
    }
    if(b.hp<(isRaven?90:id==='mimic'?91:65)&&b.canDrinkPotion&&(!danger||d>6.8||toHit>1||id==='mimic'&&bossState==='recovery'||
      isRaven&&(bossState==='recovery'||ravenUltimate && bossState==='windup'))) keys.add('potion')
    if(id==='naganotama' && isRaven && !ravenUltimate && !b.tamaFieldFollowing){
      const moveSide=ravenId==='laser' && (bossState==='attack' || telegraph && toHit<.9)
        || ravenId==='charge' && danger && toHit<.5
        || ravenId==='marks' && danger || ravenId==='feathers' && danger
      if(moveSide) {vx=uz;vz=-ux}
    }
    if(id==='naganotama'){
      const left=b.tamaFieldSeconds
      if(left>0 && !fieldWas){telemetry.fields++;fieldWas=true}
      if(!left && fieldWas){telemetry.blasts++;fieldWas=false}
      if(playerState==='charge') {
        beam=b.pt+1/60+1e-9<naganotama.beamTime
        if(flee || guard || keys.has('dodge') || d>naganotama.beamRange-.8) beam=false
        if(flee || isRaven && !dance && danger && toHit<.18 && toHit>.03 && d<3.45 && !isLine) keys.add('dodge')
        field=false;wantField=false
      } else if(playerState!=='free'||b.tamaFatigue){
        field=false;wantField=false
      } else if(left){
        if(!b.tamaFieldFollowing) field=false
        if(b.tamaFieldFollowing){
          const fieldFlee=flee || dance && b.hp<60
          if(fieldFlee && left>=.18) field=false
          else if(fieldFlee) {vx=-ux;vz=-uz}
          else {
            const rush=isLine && telegraph && toHit>0 && toHit<.48
            const markEscape=ravenId==='marks' && bossState==='attack' && b.bt>.45 && b.bt<.80
            const lateral= rush || markEscape || options.firstStep && !telemetry.steps && left<4 && left>3
            const push=d>2.7?1:d<1.8?-.4:.34
            const side=d<3.1?.81:d<4.2?.33:0
            if(!dance || left<1.15){
              vx=ux*(lateral?.10:push)+uz*(lateral?1:side)
              vz=uz*(lateral?.10:push)-ux*(lateral?1:side)
            }
            keys.delete('dodge')
            if(b.tamaCanStep && (lateral && (!rush || toHit<.27) || left<1 && d>3.30 && d<8)) {
              keys.add('dodge');telemetry.steps++
            }
          }
        }
      } else if(!keys.has('potion')&&!guard&&!evade){
        const openField=isRaven?d<5.9&&(bossState==='recovery'||bossState==='rage'||ravenId==='ultimate'&&dance&&b.bt<1.3):d<6.9&&(!telegraph||toHit>.50||d>4.4)
        if(!flee && !b.tamaFieldCooldown && (wantField || openField) && b.stamina>=naganotama.fieldCost+7){
          wantField=field=true
        } else field=wantField=false
      }
      if(playerState==='free' && !field && !guard && !keys.has('dodge') && !keys.has('potion') &&
          !flee && (!danger || !telegraph || toHit>.26 || d>4.8) && d<naganotama.beamRange-.5 && b.stamina>=naganotama.beamCost+10) {
        keys.add('attack');beam=true
      }
    }
    if(id!=='naganotama' && (!flee && (!dance || id==='sniper' || id==='flare')) && playerState==='free' && !guard && !evade && !keys.has('potion')) {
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
      if(flee && id!=='naganotama') { charge=false; keys.add('dodge') }
      else if(id==='sniper'){
        charge=b.pt+1/60+1e-9<sniperChargeTime(endCharge)
        if(telegraph&&toHit<.23&&d<4.15&&b.chargeValue>.55&&!keys.has('skill')) charge=false
        if(keys.has('skill')) charge=true
        if(previousCharge&&!charge&&!evade) {
          if(endCharge===1&&b.chargeValue>.98) telemetry.fullShots++
          else telemetry.partialShots++
        }
      } else if(id!=='naganotama') charge=b.pt+1/60<endCharge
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
