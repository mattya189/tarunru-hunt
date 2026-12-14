// Bench-only controller. All inputs still pass through the game's Controls.
const states=new Set(['swing','cast','tachi','skill','trick','tamaArt','charge'])
const incapacitated=new Set(['hit','down','rise','guardBreak','drink','reload'])
const ranges={greatsword:[.38,1.65],reaper:[.40,1.75],mimic:[.35,1.35],tachi:[.36,1.42],flare:[1.25,3.3],prankster:[1.15,3.5],sniper:[6.55,7.7],naganotama:[1.9,3.15]}
const levels={
  1:{think:8,reaction:.22,read:.59,heal:54,risk:.24},
  2:{think:5,reaction:.13,read:.84,heal:67,risk:.10},
  3:{think:3,reaction:.08,read:.95,heal:74,risk:.04},
}
const profiles={beginner:[1,false],basic:[2,false],full:[2,true],expert:[3,true],expertBasic:[3,false],beginnerFull:[1,true],core:[2,2],expertCore:[3,2]}
const guaranteed=new Set(['charge','rush','leap','dive','beam','ultimate','throw','jump','press','ram','slide','line','links'])
const mulberry=seed=>()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
const inRange=(v,a,b)=>v>=a&&v<=b
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const round=n=>Math.round(n*10000)/10000
const sum=(o,k,v=1)=>{o[k]=(o[k]??0)+v}
const caps=[30,60,120],windows=[1,3,5,10]
const attackState=(b,id)=>{
  if(!states.has(b.playerState))return undefined
  if(b.playerState==='tachi')return b.tachi.action==='Read'||b.tachi.action==='Miss'?undefined:b.tachi.action
  if(b.playerState==='trick')return b.prankster.action
  if(b.playerState==='tamaArt')return b.tamaCast?.art
  if(b.playerState==='cast')return b.flare.cast?.spell?.name??b.flare.cast?.clip
  if(b.playerState==='charge')return id==='naganotama'?'眼鏡光線':undefined
  if(b.playerState==='skill'){
    if(id==='sniper')return ['step','recoil','observe'].includes(b.sniperAction)?b.sniperAction:undefined
    return id==='mimic'?b.mimic.move:id==='flare'?(b.flare.cross?'交差残火':'残火'):id==='prankster'?'爆竹貼り':b.sword.pose??'踏み込み斬り'
  }
  if(id==='naganotama')return undefined
  if(id==='reaper')return b.reaper.strike.label
  if(id==='sniper')return b.sniperLastPower>0?'見極めショット':'速射'
  if(id==='prankster')return b.charged?'デカ玉撃ち':'パチンコ'
  if(id==='mimic')return b.charged?'大噛みつき':'噛みつき '+(b.combo+1)
  return b.sword.pose??(b.charged?'溜め斬り':'斬撃 '+(b.combo+1))
}

function policy({b,id,profile,dummy,rand,q,walking}){
  const [lv,use]=profiles[profile]
  const full=use===true, core=use===2
  const skill=!!use
  const rule=levels[lv]
  let last=-99,lastDodge=-99,lastSwap=-99,x=0,z=0,chargeStart=-1,holdField=-1
  let threatKey='',threatSince=0,willRead=true,side=rand()<.5?-1:1,guardAction=-99,interrupted=0,decisionAt=0,reticleReady=false
    return frame=>{
    const t=b.elapsed, s=b.playerState, free=s==='free', st=b.stamina, p=b.p
    const targets=b.reticleTargets
    if(targets.length && (!reticleReady || !targets.includes(b.selectedLockTarget) || targets.length>1&&t-lastSwap>1.9&&free)){
      let winner,score=Infinity
      for(const target of targets){
        const d=distance(p,target.root.position)
        const value=d-(target===b.selectedLockTarget?1.9:0)
        if(value<score){score=value;winner=target}
      }
      if(winner!==b.selectedLockTarget){b.selectLockTarget(winner);lastSwap=t}
      reticleReady=true
    }
    const target=b.aimedMonster, m=target.root.position
    const d=Math.max(.001,distance(p,m)), ux=(m.x-p.x)/d, uz=(m.z-p.z)/d
    const edge=Math.max(0,d-target.data.radius)
    const [near,far]=ranges[id]
    const ranged=id==='sniper'||id==='flare'||id==='prankster'||id==='naganotama'
    const desired=walking&&id==='prankster'?5.25:id==='sniper'?7 : target.data.radius+(id==='flare'&&skill&&b.flare.available?Math.min((near+far)*.5,b.flare.available.radius*.44):(near+far)*.5)
    const max=walking&&id==='prankster'?6.9:id==='sniper'?9.6:target.data.radius+far+.38
    const foot=walking&&!ranged?b.monster.parts.filter(p=>p.config.name==='巨爪').reduce((best,part)=>distance(part.center,p)<distance(best.center,p)?part:best):undefined
    const ready=foot?distance(foot.center,p)<2.25:d<=max
    // Bird D publishes distinct windups, a visible recovery and delayed waves.
    // Read the shown move and timers, never future AI choices or hidden rolls.
    const bird=b.monster.data.id==='bird-d'?b.cast:undefined
    const remaining=bird&&b.bossState==='recovery'?b.next-t:Infinity
    const enemies=b.activeOpponents??b.opponents??[b]
    let enemy=b, danger=Infinity
    if(!dummy&&!walking) for(const e of enemies){
      if(e.outcome)continue
      if(e.virus){
        const c=e.cast
        if(e.virus.charging)danger=e.virus.remaining
        else if(c && c.hit<c.spec.damage.length){
          if(distance(e.impactPoint,p)<c.spec.radius+.2)danger=(c.hit?c.second:c.first)-c.age
        }
        else if(e.attackId && e.bossState!=='recovery'){
          const [wind,impact]=({scream:[2.4,.25],slam:[2,.35],jump:[2,.8]})[e.attackId]
          const eta=(e.bossState==='windup'?wind:0)+impact-e.bt
          if(eta>0)danger=eta
        }
        continue
      }
      if(bird){
        if(b.bossState==='recovery'||bird.id==='absorb')continue
        const age=bird.time-bird.wind
        const eta=bird.id==='reflect'?(bird.counter?bird.counter.at+d/40-bird.time:Infinity):
          bird.id==='ring'?(d<=4?Infinity:(25-d)*bird.travel/21-age):
          bird.id==='ruin'?(bird.events<3?bird.events*.67-age:d<=4?Infinity:2.25-age):
          bird.id==='dive'?bird.travel-age:
          bird.id==='fan'||bird.id==='bind'?d/40-age:
          bird.id==='rush'||bird.id==='hunt'||bird.id==='echo'?
            (bird.id==='echo'&&age>bird.travel?.65:0)+Math.max(0,distance(p,bird.origin)-1.5)/Math.max(.01,bird.length)*bird.travel-age:
          bird.id==='triple'?[0,.32,.86].map(u=>u*bird.travel-age).find(v=>v>-.02)??Infinity:-age
        if(eta>=-.02)danger=eta
        continue
      }
      const isActive=e.bossState==='attack',wind=e.bossState==='windup'
      if(!wind&&!isActive)continue
      const ed=distance(p,e.m),a=e.attack
      if(ed>(a?.range??(e.monster.data.radius+5))+(ranged?1:0) && !guaranteed.has(e.id??e.current))continue
      const value=isActive?-.14+Math.min(.5,e.bt)*.10 : Math.max(.02, (a?.windup??.65)-e.bt)
      if(value<danger){danger=value;enemy=e}
    }
    const maple=!dummy&&b.actors?.[0]?.cast
    const map=maple?.plan?.id,cast=maple?.t??0
    const dangerMoves=map==='combo'?[.60,.85,1.1,1.35,2.05,2.8,3.5,4.18]:map==='beam'?[1.2,2.25,3.3,4.35]:map==='hands'?[.7,1.15,1.6]:map==='cutter'?[.8]:undefined
    if(dangerMoves)for(const at of dangerMoves){const eta=at-cast;if(eta>-.08){danger=Math.min(danger,eta);break}}
    const key=danger===Infinity?'':map??enemy.monster.data.id+':'+(enemy.id??enemy.current??enemy.attack?.id??'')+':'+(enemy.bt<.035?Math.floor(t*2):'tell')
    if(key!==threatKey && (key==='' || threatKey==='' || !key.startsWith(threatKey.split(':').slice(0,2).join(':')))){
      threatSince=t;willRead=rand()<rule.read
    }
    threatKey=key
    const imminent=danger<.28+rule.reaction&&t-threatSince>=rule.reaction&&willRead
    const safe=!imminent&&danger>.42
    const attack=enemy.id??enemy.current??enemy.attack?.id
    const isUnblockable=map==='links'||map==='wind'||map==='hunt'||map==='rush'||enemy.attack?.unblockable || /beam|binding|judg|grab|steam|final|death/.test(String(attack))
    const needDodge=!!isUnblockable || (st<32&&id!=='mimic') || lv>=2 && imminent&&t-lastDodge>(lv===3?2.7:4.2)&&rand()<.035&&id!=='mimic'
    let travel=d>desired+.16?1:d<desired-.70 && ranged?-.7:0
    if(!ranged && edge<near)travel=0
    let vx=ux*travel,vz=uz*travel
    if(b.reverseMovement>0 && lv>1){vx=-vx;vz=-vz}
    let forcedMove=false
    if(map==='hide'||map==='autumn'){
      const f=maple.plan.fields?.[0]
      if(f&&cast>0&&cast<5){
        const dd=Math.max(.01,distance(p,f.p))
        if(dd>1.30){vx=(f.p.x-p.x)/dd;vz=(f.p.z-p.z)/dd;forcedMove=true}
      }
    }else if(map==='combo'&&cast>.12&&cast<4.16&&d<5.5){
      if(lv>1){vx=-ux;vz=-uz;forcedMove=true}
    }
    if(b.grudge?.value>47&&map!=='hide'&&map!=='autumn'&&lv>1){
      for(const f of b.fields){const dd=distance(f.p,p);if(dd<f.r){const n=Math.max(.05,dd);vx=(p.x-f.p.x)/n;vz=(p.z-f.p.z)/n;forcedMove=true;break}}
    }
    if((vx||vz)&&b.field.blocksGround(p.x+vx*.65,p.z+vz*.65,.44)){
      if(!b.field.blocksGround(p.x+vz*.73*side,p.z-vx*.73*side,.44)){const xx=vx;vx=vz*side;vz=-xx*side}
      else{const xx=vx;vx=-vz*side;vz=xx*side}
    }
    if(b.virus && id==='sniper' && b.cast?.spec.base==='jump' && b.bossState==='windup' && danger<2){
      // Walk sideways out of the marked circle rather than backing up into the next stomp.
      vx=-uz*side;vz=ux*side
    }
    if(imminent&&needDodge&&s!=='charge'){vx=-uz*side;vz=ux*side}
    if(walking){
      const track=walking()
      if(track){vx=track.x;vz=track.z;forcedMove=track.pause}
      else if(!ranged && free){
        const toe=foot.center
        const tx=toe.x-m.x,tz=toe.z-m.z,td=Math.hypot(tx,tz)||1
        const dx=toe.x-tx/td*1.65-p.x,dz=toe.z-tz/td*1.65-p.z,n=Math.hypot(dx,dz)
        vx=n>.35?dx/n:0;vz=n>.35?dz/n:0
      }
    }
    q.move(-vx,-vz)
    // Release charged skills at the chosen level or safe reaction point.
    if(q.held('charge') && chargeStart>=0){
      let limit=id==='sniper'?(dummy?3.02:(lv===3?2.26:2.3)):id==='mimic'?.79:id==='prankster'?(b.prankster?.mark?.quickCharge?.51:b.prankster?.quickDraw?.76:1.02):b.sword.pose==='linked'||b.sword.pose==='rushCharge'?.97:1.14
      // Take the ranged shot before the leap closes the gap (visible launch).
      if(id==='sniper'&&b.virus&&b.cast?.spec.base==='jump'&&b.bossState==='attack'&&willRead&&d>=5.7&&b.sniperCharge>.48)limit=0
      else if(id==='sniper'&&bird&&remaining<.36)limit=0
      else if(id==='sniper'&&!dummy&&inRange(d,5.75,8.6)&&!imminent&&lv>1)limit=3.02
      if(!dummy&&s==='charge'&&danger<.18&&id==='sniper'&&t-chargeStart>.7&&lv>1&&b.sniperCharge>=.73)limit=0
      if((s==='charge'&&b.pt>=limit)||(s!=='charge'&&s!=='swing'&&t-chargeStart>.25)){q.up('charge');chargeStart=-1}
    }
    if(id==='naganotama'&&q.held('attack')&&s==='charge'&&(b.pt>=(skill?.86:.86)||imminent&&b.pt>.28))q.up('attack')
    if(id==='naganotama'&&q.held('skill')&&(b.tamaFieldFollowing&&t-holdField>1.65||t-holdField>2.5||imminent&&!b.tamaFieldFollowing&&t-holdField>.35))q.up('skill')
    if(b.virus && lv>=2 && !dummy && willRead && t-threatSince>=rule.reaction){
      // Use visible tells to avoid overcommitting and keep an escape route on landing.
      if(danger<.55 && s==='charge' && id==='sniper' && !b.virus.charging && !b.skillCooldown && b.sniperCharge>.32){
        q.tap('skill');q.up('charge');return
      }
      if(danger<.22 && !b.virus.charging && id==='tachi' && full && free && !b.skillCooldown && st>=16){
        q.up('guard');last=t;return q.tap('skill')
      }
      if(danger<.20 && !incapacitated.has(s)){
        if(!b.virus.charging && st>=20 && b.playerEvadeDelay<.04 && (s!=='free'||st<32||b.cast?.spec.base==='jump') && t-lastDodge>1.5){
          q.up('attack');q.up('guard');q.move(ux,uz);q.tap('dodge');lastDodge=t;return
        }
        if(free&&!q.held('guard')&&st>0){q.up('attack');q.down('guard');guardAction=t}
        return
      }
      if(danger<.75 && free){q.up('guard');return}
    }
    if(q.held('guard')&&(!imminent || needDodge || t-guardAction>.46))q.up('guard')
    if((!b.virus||danger>1.52)&&(!bird||b.bossState==='recovery'&&remaining>1.1||bird.id==='absorb')&&(!walking||!forcedMove)&&!dummy&&free&&b.canDrinkPotion&&b.hp<rule.heal&&(safe||b.hp<35&&danger>.18)){
      q.up('guard');q.up('attack');return q.tap('potion')
    }
    if(b.monster.data.id==='bird-d'&&lv>1&&!bird)return
    if(bird&&lv>1){
      // Finish a combo early enough to raise the guard. Stay mobile during the purple tells.
      if(id==='sniper'&&b.sniperNeedsReload&&free&&danger>.9)return q.tap('charge')
      if(remaining<(id==='reaper'?.23:id==='greatsword'?.81:.56) || danger<.55&&!imminent || ranged&&bird.id==='reflect'&&b.bossState!=='recovery')return
    }
    if(bird&&lv>1&&id==='greatsword'&&b.bossState!=='recovery'){
      // Reserve the long counter startup for a single swipe. Time guards
      // against chained attacks rather than queueing another heavy swing.
      if(danger<.28&&imminent&&free&&bird.id==='sweep'&&!b.counterCooldown&&st>=18){
        q.up('guard');last=t;q.tap('mark')
      }else if(danger<.19&&imminent&&free&&!q.held('guard')){
        q.down('guard');guardAction=t
      }
      return
    }
    if(bird&&imminent&&danger>.2)return
    const readCounter=full && imminent && !isUnblockable && danger<.31 && st>=16 && (free||b.tachiSource?.startsWith('Slash')) &&
      (id==='tachi'||id==='greatsword') && d<target.data.radius+4 && !(id==='tachi'?b.skillCooldown:b.counterCooldown)
    if(readCounter&&t-last>.17){
      q.up('guard');last=t;return q.tap(id==='tachi'?'skill':'mark')
    }
    if(bird&&lv>1&&id!=='mimic'&&imminent&&danger<.22&&st>=20&&t-lastDodge>.8&&b.playerEvadeDelay<.04&&!incapacitated.has(s)){
      q.up('guard');q.up('attack');q.tap('dodge');lastDodge=t;return
    }
    if(imminent&&needDodge&&t-lastDodge>1.4&&st>=20&& !incapacitated.has(s) && b.playerEvadeDelay<.04){
      q.up('guard');q.up('attack');q.tap('dodge');lastDodge=t;return
    }
    if(imminent&&free&&st>=15&&(id==='mimic'||!forcedMove)&&!q.held('guard')&&t-guardAction>.43){
      q.up('attack');q.down('guard');guardAction=t;return
    }
    if(q.held('guard')||s==='dodge'&&id!=='reaper'||incapacitated.has(s)||forcedMove||frame<decisionAt)return
    if(bird&&lv>1&&id==='greatsword'&&b.bossState==='recovery'){
      if(!free||t-last<rule.think/60)return
      if(!ready&&d<5.5&&!b.skillCooldown){q.tap('skill');last=t}
      else if(ready&&remaining>=1.93&&st>=20){q.down('charge');last=chargeStart=t}
      else if(ready&&remaining>.9){q.tap('attack');last=t}
      return
    }
    if(bird&&lv>1&&remaining<1.62&&free&&ready&&id!=='naganotama'&&id!=='tachi'&&id!=='reaper'){
      if(t-last>.28&&remaining>.81){q.tap('attack');last=t}
      return
    }
    if(t-last<rule.think/60)return
    if(!dummy&&lv<3&&free&&rand()<rule.risk*.10){decisionAt=frame+rule.think*2;return}
    let a,hold=false
    if(id==='greatsword'){
      if(walking && walking.remaining()<.48)return
      if(full && b.swordRoute('attack') && ready)a='attack'
      else if(full && b.swordRoute('mark')==='retort' && ready)a='mark'
      else if((!walking||walking.remaining()>1.5) && full && b.swordRoute('charge') && ready && st>=22 && danger>.32 && (t-interrupted>1.9)){a='charge';hold=true;interrupted=t}
      else if(skill && free && st>=18 && ready && (!walking||walking.remaining()>1.6) && (danger>.55||dummy) && t-interrupted>2.28){a='charge';hold=true;interrupted=t}
      else if(skill && free&&!b.skillCooldown&&d<target.data.radius+4.6&&(!ready||core||b.swordRoute('skill'))){a='skill'}
      else if(ready&&(free||s==='swing'&&b.combo<2&&b.pt>b.strike.windup+b.strike.active+b.strike.recovery-.19))a='attack'
    }else if(id==='flare'){
      if(skill&&b.flare.available&&(!b.virus||b.flare.energy>=180)&&d<target.data.radius+b.flare.available.radius-.15&&(free||full&&b.flare.open(t)))a='charge'
      else if(full&&t>=b.flare.focusReady&&d<8&&(free||b.flare.open(t)))a='focus'
      else if(full&&!b.skillCooldown&&!dummy&&d<target.data.radius+1.4&&b.flare.open(t)&&b.flare.available===undefined)a='skill'
      else if(ready&&free)a='attack'
    }else if(id==='reaper'){
      const r=b.reaper
      if(bird && free && !r.bloodActive(t) && b.hp>58 && ready)a='charge'
      else if(full && ready && b.reaperIntent('skill'))a='skill'
      else if(full && ready && b.reaperIntent('mark')&&(!b.activeReaperMark||b.activeReaperMark.stacks>=2))a='mark'
      else if(full && ready && b.reaperIntent('blood') && b.hp>68)a='charge'
      else if(skill&&ready&&free&&r.ready)a='skill'
      else if(core&&ready&&free&&b.hp>85&&!r.bloodActive(t))a='charge'
      else if(skill&&free&&ready&&lv>=2&&b.hp<(dummy?0:90)&&t-interrupted>2.4){a='attack';hold=true;interrupted=t}
      else if(ready&&(free||s==='dodge'&&b.pt>.38||s==='swing'&&b.combo<2&&b.pt>r.strike.windup+r.strike.active+r.strike.recovery-.17))a='attack'
    }else if(id==='mimic'){
      const m=b.mimic,src=m.context(t)
      if(walking && walking.remaining()<.34)return
      if(skill&&m.points>0&&m.canSummon(t)&&d<12&&(free||full&&src))a='skill'
      else if(full&&t>=m.leapReadyAt&&st>=16&&d<target.data.radius+3.2&&(free||src)&&(!ready||src==='guard'||src==='bite'||src==='roll'))a='mark'
      else if((!walking||walking.remaining()>.8) && full && src==='bite' && ready && st>=14 && t-interrupted>1.35){a='charge';interrupted=t}
      else if((!walking||walking.remaining()>1.35)&&skill&&free&&ready&&st>=18&&t-interrupted>1.9){a='charge';hold=true;interrupted=t}
      else if(ready&&(free||s==='swing'&&b.combo<2&&b.pt>b.strike.windup+b.strike.active+b.strike.recovery-.18))a='attack'
    }else if(id==='prankster'){
      const kit=b.prankster, src=kit.context(t)
      if(bird&&kit.mark&&['reflect','absorb'].includes(bird.id)&&b.bossState!=='recovery'&&skill)return
      if(skill && kit.mark && (free||full&&src==='plant')&&d<10&&st>=15){a='charge';hold=true}
      else if(skill && !kit.mark && !b.skillCooldown && d<target.data.radius+3 && (free||full&&src==='shot') && (!dummy||t-interrupted>3.4)){a='skill';interrupted=t}
      else if(full && (free||src==='shot') && t>=kit.readyAt && st>=14 && d<target.data.radius+3.7)a='scatter'
      else if((!walking||walking.remaining()>1.25)&&skill&&free&&ready&&st>=20&&(danger>.45||dummy)&&t-interrupted>2.6){a='charge';hold=true;interrupted=t}
      else if(ready&&(free||s==='swing'&&b.combo<2&&b.pt>b.strike.windup+b.strike.active+b.strike.recovery-.17))a='attack'
    }else if(id==='sniper'){
      if(b.virus && free && d<5.7 && !b.sniperNeedsReload && !b.skillCooldown && b.sniperChain==='quick')a='skill'
      else if(b.virus && free && d<5.7 && !b.sniperNeedsReload && st>=23 && b.sniperReload<.6)return
      else if(b.virus && skill && free && b.cast?.spec.base==='jump' && danger<1.4 && d>=5.7 && !b.sniperNeedsReload && !b.sniperReload)return
      else if(bird&&s==='charge'&&danger<.5&&b.sniperCharge>.35&&!b.skillCooldown)a='skill'
      else if(skill&&b.sniperNeedsReload&&(free||s==='swing'&&b.pt>.38))a='charge'
      else if(full&&free&&!b.scanCooldown&&b.sniperChain==='quick'&&d<9.8)a='analyze'
      else if(full&&free&&!b.skillCooldown&&b.sniperChain==='quick'&&d<5.35&&!dummy)a='skill'
      else if(skill&&s==='charge'&&b.sniperCharge>.35&&b.sniperCharge<.74&&imminent&&b.sniperDistance<4.8&&!b.skillCooldown)a='skill'
      else if(bird&&free&&b.sniperReload<.42&&d>5.5&&d<=8.6&&st>=25&&safe){
        if(b.sniperReload>0)return
        a='charge';hold=true
      }
      else if(skill&&free&&!b.sniperReload&&d<8.6&&d>5.45&&st>=30&&(safe||dummy)){a='charge';hold=true}
      else if(free&&ready&&st>=9)a='attack'
    }else if(id==='naganotama'){
      if(full&&!b.tamaFatigue&&(b.tamaMarked||b.tamaWindow('line')||b.tamaWindow('repel'))&&b.tamaCooldown('condense')<=0&&st>=18&&d<9)a='condense'
      else if(full&&!b.tamaFatigue&&b.tamaCooldown('charge')<=0&&st>=16&&d<9&&(free||b.tamaWindow('double')))a='charge'
      else if(skill&&free&&(!b.virus||danger>2)&&!b.tamaFieldCooldown&&!b.tamaFieldSeconds&&!b.tamaFatigue&&d<target.data.radius+2.8&&st>=24&&safe){a='skill';hold=true;holdField=t}
      else if(free&&ready&&(!b.virus||danger>1.18)&&!b.tamaFieldFollowing&&!b.tamaFatigue&&st>=9){a='attack';hold=true}
    }else if(id==='tachi'){
      const src=b.tachiSource
      if(skill && b.tachi.ki>=60 && ready && (free||full&&(src==='Slash3'||src==='Riposte')))a='charge'
      else if(full && t>=b.tachi.flightReady && st>=16 && d<target.data.radius+5.2 && (src==='Moon'||src==='TwinMoon'||src==='CounterMoon'||src==='DrawCut'||src==='Slash3'||free&&!ready))a='mark'
      else if(ready&&(free||s==='tachi'&&b.tachi.action?.startsWith('Slash')&&b.pt>=.23))a='attack'
    }
    if(id==='reaper'&&q.held('attack')&&t-interrupted>.34)q.up('attack')
    if(!a||q.held(a)||a==='charge'&&b.sniperNeedsReload&&s==='swing'&&b.sniperReloadQueued)return
    if(hold){q.down(a);if(a==='charge')chargeStart=t}
    else q.tap(a)
    last=t
  }
}

export async function runBatch({id,profile,seeds,limit=150,trace=false,walkOnly=false}){
  const {battle:b,input,fx}=await window.huntBalance.equip(id)
  const dummy=b.questData.id==='balance-fixed'
  const nativeRandom=Math.random, ownTime=Object.getOwnPropertyDescriptor(performance,'now')
  let wall=0,x=0,z=0,serial=0
  Object.defineProperty(performance,'now',{configurable:true,value:()=>wall*1000})
  const placeholder=document.createElement('button')
  const held=new Map()
  const q={
    move:(xx,zz)=>{x=xx;z=zz},
    held:k=>held.has(k),
    down(k){input.press(k);const n=++serial;held.set(k,n);input.pointers.set(n,{action:k,button:placeholder})},
    up(k){const n=held.get(k);if(n!==undefined){held.delete(k);input.pointers.delete(n);input.release(k)}},
    tap(k){if(!held.has(k)){q.down(k);q.up(k)}},
  }
  const ownMovement=input.movement
  input.movement=o=>{o.x=x;o.y=z}
  // The view is not rendered. Keep the production hitstop calculation and suppress only
  // DOM damage text and decorative particles (which have no physics or hurtboxes).
  const decorate=['showNumber','burst','ring','blade','trickDust','shadowEcho','gatherScythe','markTarget']
  const original=Object.fromEntries(decorate.map(k=>[k,fx[k]]))
  for(const k of decorate)if(typeof fx[k]==='function')fx[k]=()=>{}
  const dt=1/60, results=[]
  try{
    for(const seed of seeds){
      if(b.questData.id!=='balance-fixed'&&!b.monster.data.hp)throw Error('Missing encounter HP')
      const rand=mulberry(seed^0xa38f3127), enemyRng=mulberry(seed^0x21438917), playerRng=mulberry(seed^0x9033187)
      Math.random=enemyRng
      if(typeof b.rng==='function')b.rng=enemyRng
      held.clear();input.clear();wall=x=z=0;serial=0
      b.reset()
      if(dummy){
        b.m.set(0,0,0)
        b.p.set(0,0,7)
        b.monster.animate('idle',0)
      }
      const walking=walkOnly?(await import('./tripolitics-walking.mjs')).walkingPilot(b):undefined
      const pilot=policy({b,id,profile,dummy,rand,q,walking})
      const stats={damage:{},uses:{},received:0,selfDamage:0,available:0,hits:0,attempts:0}
      const attacks=[],events=[],snapshot={}
      let primaryDepth=0
      const all=[...new Set([b,...b.opponents??b.activeOpponents??[]])]
      const oldApply=all.map(e=>e.applyMonsterHit)
      const oldBoss=all.map(e=>e.updateBoss)
      const enemyDmg=b.resolvePlayerDamage
      let rememberedField=false,actionNow,previousAction,previousAt=-Infinity,previousPt=-1
      if(!dummy)all.forEach((e,i)=>{e.updateBoss=function(...args){
        const original=Math.random;Math.random=enemyRng
        try{return oldBoss[i].apply(this,args)}finally{Math.random=original}
      }})
      b.resolvePlayerDamage=function(...args){
        const before=b.hp, state=b.playerState, out=enemyDmg.apply(this,args)
        if(trace&&b.monster.data.id==='bird-d')(stats.contacts??=[]).push([+b.elapsed.toFixed(2),b.cast?.id,state,out,before-b.hp])
        stats.received+=Math.max(0,before-b.hp);return out
      }
      const note=(amount,provided)=>{
        const label=provided??attackState(b,id)??actionNow??previousAction??'通常攻撃'
        sum(stats.damage,label,amount);events.push([wall,amount,label])
        const act=attacks.findLast(x=>x.t>=wall-(id==='flare'||id==='mimic'||id==='naganotama'?1.60:.85)&&!x.hit&&(x.name===label||!provided))??
          attacks.findLast(x=>x.t>=wall-.76&&!x.hit)
        if(act)act.hit=true
      }
      all.forEach((e,i)=>{e.applyMonsterHit=function(...args){
        primaryDepth++
        let amount
        try{amount=oldApply[i].apply(this,args)}finally{primaryDepth--}
        if(amount>0)note(amount,args[2])
        return amount
      }})
      const oldFxHit=fx.hit
      fx.hit=function(p,amount,label,color,heavy,player,...extra){
        if(!player&&primaryDepth===0&&amount>0)note(amount,label)
        return oldFxHit.call(this,p,amount,label,color,heavy,player,...extra)
      }
      let duration=0,raw=0,eventIndex=0
      try{
        const maximum=dummy?120:limit
        for(let i=0;i<Math.ceil(maximum*60)&&!b.outcome;i++){
          wall=(i+1)*dt
          if(fx.hitstop>1e-9){
            input.freezeMimicBuffer(Math.min(dt,fx.hitstop));fx.hitstop=Math.max(0,fx.hitstop-dt)
          }else{
            pilot(i)
            const before=b.hp,received=stats.received
            const was=b.playerState,oldAt=b.pt
            Math.random=playerRng
            input.atStep(wall*1000);b.update(dt,input,0);input.endFrame();input.atStep()
            const p=attackState(b,id)
            if(p&&(p!==previousAction||b.pt+1e-9<previousPt||b.playerState!==was&&oldAt===0)){
              const recent=events.at(-1)
              const hit=!!recent&&recent[0]===wall
              attacks.push({t:wall,name:p,hit});sum(stats.uses,p)
            }
            const hasField=b.tamaFieldFollowing
            if(hasField&&!rememberedField){attacks.push({t:wall,name:'劇毒フィールド',hit:false});sum(stats.uses,'劇毒フィールド')}
            rememberedField=hasField
            actionNow=p;previousAction=p;previousPt=b.pt
            stats.selfDamage+=Math.max(0,before-b.hp-(stats.received-received))
            const m=b.aimedMonster?.root.position
            const distanceNow=m?distance(b.p,m):Infinity
            const range=id==='sniper'?9.6:(b.aimedMonster?.data.radius??0)+ranges[id][1]+.38
            if(!incapacitated.has(b.playerState)&&b.playerState!=='dodge'&&!b.guard&&b.acceptsFirecracker(b.aimedMonster)&&distanceNow<=range)stats.available+=dt
          }
          duration=wall
          while(eventIndex<events.length)raw+=events[eventIndex++][1]
          if(dummy&&caps.includes((i+1)/60))snapshot[(i+1)/60]=raw/((i+1)/60)
        }
      }finally{
        b.resolvePlayerDamage=enemyDmg;fx.hit=oldFxHit
        all.forEach((e,i)=>{e.applyMonsterHit=oldApply[i];e.updateBoss=oldBoss[i]})
      }
      if(b.virus)Object.assign(stats,{maxInfection:round(b.infection.peak),suppressions:b.virus.breaks,collapses:b.virus.collapses,latent:b.virus.latent})
      stats.attempts=attacks.length
      stats.hits=attacks.filter(a=>a.hit).length
      const burst=dummy?Object.fromEntries(windows.map(w=>{
        let j=0,rolling=0,peak=0,opening=0
        for(let i=0;i<events.length;i++){const [t,d]=events[i];if(t<=w)opening+=d;rolling+=d
          while(events[j][0]<=t-w+1e-8)rolling-=events[j++][1]
          if(rolling>peak)peak=rolling
        }
        return [w,{peak,opening}]
      })):undefined
      results.push({encounter:b.questData.id,id,profile,seed,outcome:b.outcome??'timeout',time:round(duration),combatTime:round(b.elapsed),
        dps:round(raw/Math.max(dt,duration)),damage:raw,hp:round(b.hp),potions:b.remainingPotions,
        ...stats,techniqueDamage:stats.damage,damage:round(raw),available:round(stats.available),sustained:dummy?snapshot:undefined,burst,
        ...(trace?{events,attacks}:undefined)})
    }
  }finally{
    input.clear();input.movement=ownMovement
    for(const [k,v] of Object.entries(original))fx[k]=v
    Math.random=nativeRandom
    if(ownTime)Object.defineProperty(performance,'now',ownTime);else delete performance.now
  }
  return results
}
