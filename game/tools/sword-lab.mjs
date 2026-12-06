// Local Vite test fixture. Uses shipped actors, fields, damage resolution and fixed step.
const moduleAt=name=>import(/* @vite-ignore */ '/src/'+name+'.ts')
export const encounters={
  tarunru:['config','tidebeast','battle','Battle'], makua:['makua/config','mr4Makua','makua/battle','MakuaBattle'],
  mascute:['mascute/config','mr4Mascute','mascute/battle','MascuteBattle'],raven:['raven/config','raven','raven/battle','RavenBattle'],
  emperor:['raven/config','mr4RavenEmperor','raven/battle','RavenBattle'],enen:['kouencho/config','mr4Enen','kouencho/battle','KouenchoBattle'],
  utsu:['utsumania/config','utsumania','utsumania/battle','UtsumaniaBattle'],dokudoku:['dokudoku/config','mr4Dokudoku','dokudoku/battle','DokudokuBattle'],
  momimomi:['momimomi/config','mr4Momimomi','momimomi/battle','MomimomiBattle'],
}
export function randomSeed(seed) { return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296) }
export async function loadEncounter(id) {
  const [conf,data,combat,ctor]=encounters[id]
  const [cfg,cls,{MonsterModel},{HunterModel},{Arena},{fieldFor},{Effects},{greatsword}]=await Promise.all(
    [conf,combat,'monster-model','hunter','world','fields','effects','config'].map(moduleAt))
  const boss=cfg[data],arena=new Arena(fieldFor(boss.fieldId))
  const [model]=await Promise.all([id==='momimomi'?MonsterModel.loadAutumnPack('low',boss):MonsterModel.load(boss),arena.prepare()])
  const b=new cls[ctor](model,new HunterModel(),arena,new Effects(),greatsword)
  if(id==='utsu') b.attach(await Promise.all([MonsterModel.load(cfg.dollData),MonsterModel.load(cfg.dollData)]))
  b.fx.limit=16
  if(b.visuals)b.visuals.quality='low'
  return b
}
export async function equip(b,id) {
  let flare,reaper,summons
  if(id==='flare') flare=await (await moduleAt('flare/model')).FlareModel.load()
  if(id==='reaper') reaper=await (await moduleAt('reaper/model')).ReaperModel.load()
  if(id==='mimic') summons=await (await moduleAt('mimic/meganesama')).loadMeganesama()
  if(id==='sniper') await b.hunter.prepareSniper()
  if(id==='tachi') await b.hunter.prepareTachi()
  b.selectHunter(flare,reaper,id==='prankster',summons,id==='sniper',id==='naganotama',id==='tachi')
}
import {kit as penguinMoves} from '/src/makua/config.ts'
const birdWind={shot:1.2,dive:1.5,spin:.9,feathers:1,breath:1.3}
function threat(b,d) {
  if(b.actors) {
    const c=b.actors[0].cast
    if(!c) return 9
    const beats={beam:[1.2,2.25,3.30,4.35],hands:[1.1,1.5,1.9],cutter:[.77],combo:[.6,.85,1.1,1.35,2.05,2.8,3.5],rush:[1.05]}
    return (beats[c.plan.id]??[]).map(t=>(t-c.t)/c.plan.tempo).find(t=>t>-.12)??9
  }
  if(typeof b.windup==='function' && b.current) {
    const id=b.current,wind=b.windup(id),tempo=b.attackTempo(id)
    if(b.bossState==='windup')return wind-b.bt
    if(b.bossState==='attack'){
      if(id==='arms')return (.35*b.events)/tempo-b.bt
      if(id==='ultimate')return [1,1.55,2.1,2.65,3.2,3.75,4.25,5.55].map(t=>t/tempo-b.bt).find(t=>t>-.10)??9
      if(id==='laser')return Math.max(0,b.beamReady-b.elapsed)
    }
  }
  if(b.active) {
    const c=b.active
    if(c.wind!==undefined && c.start!==undefined) return c.wind-(b.elapsed-c.start)
    const beats=b.formName?penguinMoves[c.id]?.hits:
      ({head:[.8,1.05],hands:[1,1.45],shot:[1.12],warp:[1.55],beam:[.6],sword:[1.45,2.0,3.18],gun:[1.15,1.53,1.91,2.29,2.67,3.05],fist:[4.2]})[c.id]
    if(beats)return beats.map(t=>(t-c.t)/(c.scale??1)).find(t=>t>-.1)??9
  }
  if(b.current==='ultimate' && b.bossState==='attack') return .62+(b.secondPulse?1.77:0)+d/28-b.bt
  if(b.current in birdWind && b.bossState==='windup') return birdWind[b.current]/(1.26*(b.rage?b.monster.data.rage.tempo:1))-b.bt
  if(b.bossState==='windup' && b.attack?.windup) return b.attack.windup/(b.rage?b.monster.data.rage.tempo:1)-b.bt
  if(b.action?.wind) return b.action.wind-b.action.t
  return 9
}
export function makeInput() {
  const pressed=new Set(),holds=new Set()
  return {pressed,holds,x:0,y:0,movement(o){o.x=this.x;o.y=this.y},
    take:k=>pressed.delete(k),has:k=>pressed.has(k),held:k=>holds.has(k),
    clearCombatBuffer(){pressed.clear()},updateGestures(){},cancelGestures(){},
    takeChargeCancel(){return false},takeChargeRelease(){return false}}
}
export function pilot(b,id,mode,opts={}) {
  const input=makeInput()
  let guarding=false,lastNew=-100,lastState,lastNormal=false,prior,linkGrace=0
  return yaw=>{
    const {pressed:k,holds:h}=input;k.clear();h.clear()
    const dir=b.m.clone().sub(b.p),d=Math.hypot(dir.x,dir.z)
    const ux=dir.x/Math.max(.001,d),uz=dir.z/Math.max(.001,d)
    const range=id==='sniper'?7:id==='naganotama'||id==='flare'||id==='prankster'?4.1:1.75
    let vx=ux*(d>range?1:0),vz=uz*(d>range?1:0)
    const free=b.playerState==='free',charging=b.playerState==='charge',time=b.elapsed
    if(lastState!==b.playerState) {
      if(free) {linkGrace=time+.32; prior=lastState}
      if(b.playerState==='swing') lastNormal=!b.charged
      lastState=b.playerState
    }
    const danger=threat(b,d), routes=mode==='routes',useDef=opts.defense!==false
    const next=(key,art)=>routes && b.swordRoute(key)===art
    const swingSafe=danger>1.9 && (!b.active || b.fistWindow || !['gun','beam','sword'].includes(b.active.id))
    // Stay on the flank while an attack tracks forward; this uses only the movement input.
    if(d<range+1.1 && !b.actors) {
      const side=Math.cos(b.bossYaw)*ux-Math.sin(b.bossYaw)*uz>0?1:-1
      vx=vx*.44+uz*.88*side;vz=vz*.44-ux*.88*side
    }
    if(opts.punish && id==='greatsword') {
      const phase=b.bossState, raven=typeof b.windup==='function', act=raven?b.current:b.action?.id
      const warn=raven?phase==='windup':b.action && b.action.t<b.action.wind
      const active=raven?phase==='attack':b.action && b.action.t>=b.action.wind
      const safe=raven?phase==='recovery'||phase==='stagger'||phase==='fall'||!act:
        !act || active && b.action.t-b.action.wind>(['scratch','cry','tail','dust'].includes(act)?1.15:2.6)
      const fly=['rain','kick','goldDrop','poisonDrop','ultimate','magnet'].includes(act)
      const sidestep=raven && (act==='laser' || act==='marks' || act==='feathers') && !safe
      const flee=raven?act==='ultimate' && !safe:fly && !safe
      if(flee && d<8){vx=-ux;vz=-uz}
      else if(sidestep || flee){vx=uz;vz=-ux}
      else if(d>1.65){vx=ux;vz=uz}
      else {vx=uz*.7;vz=-ux*.7}
      if(b.hp<=95 && b.canDrinkPotion && (safe || flee && d>8)) k.add('potion')
      else if(routes && next('mark','retort')) k.add('mark')
      else if(charging) {
        const goal=(b.sword?.pose==='linked'||b.sword?.pose==='rushCharge') ? .95 : 1.12
        if((safe || d>5 || warn && danger>.4) && b.pt+.016667<goal+1e-6)h.add('charge')
      } else if(!safe && !flee && !sidestep && (d<5.6 || act==='charge')) {
        if(routes && warn && danger<.48 && danger>.20 && free && !b.counterCooldown){k.add('mark')}
        else if(warn && danger<.33 || active){h.add('guard');if(!guarding) k.add('guard')}
      } else if(safe) {
        if(routes && next('charge','rushCharge') && d<4 || routes && next('charge','linked') && d<4){h.add('charge');k.add('charge')}
        else if(routes && next('attack','lift') && d<3.2 && (raven?b.bt<.48:true))k.add('attack')
        else if(free && d<3.2 && (routes || time>=linkGrace || prior!=='skill' && prior!=='dodge' && (!lastNormal || prior!=='swing'))){
          if(routes && time-lastNew>6 && raven && b.current==='arms'){k.add('attack');lastNew=time}
          else {h.add('charge');k.add('charge')}
        } else if(free && d>3.2 && d<7 && !b.skillCooldown && (routes || time>=linkGrace)) k.add('skill')
      }
      return finish()
    }
    if(opts.focus && id==='greatsword') {
      const raven=typeof b.windup==='function'
      const marks=raven && b.visuals.marks.some(m=>m.time>0 && Math.hypot(m.center.x-b.p.x,m.center.z-b.p.z)<2.25)
      const retreat=raven && b.current==='ultimate' && b.bossState!=='recovery' && d<7
      const sidestep=marks || raven && b.current==='laser' && b.bossState!=='recovery'
      const blockedByBlade=raven && b.current==='spin' && b.bossState==='attack' && !b.chargedHit
      if(retreat){vx=-ux;vz=-uz}
      else if(sidestep){vx=uz;vz=-ux}
      else if(d>1.55){vx=ux;vz=uz}
      else {vx=uz*.55;vz=-ux*.55}
      if(b.hp<=90 && b.canDrinkPotion && (!raven || b.bossState==='recovery' || d>7)) k.add('potion')
      else if(routes && next('mark','retort'))k.add('mark')
      else if(raven && !retreat && !sidestep && danger<.42 && danger>.18 && routes && b.counterCooldown===0 && (free || next('mark','parry')))k.add('mark')
      else if(raven && (danger<.12 && danger>-.05 || blockedByBlade) && (free || charging || b.playerEvadeDelay<.015) && b.stamina>=20){
        if(free && !blockedByBlade){h.add('guard');if(!guarding)k.add('guard')}
        else{k.add('dodge');vx=uz;vz=-ux}
      } else if(charging){
        const fast=b.sword?.pose==='linked'||b.sword?.pose==='rushCharge'
        if(b.pt+1/60<(fast?.95:1.12)+1e-5)h.add('charge')
      } else if(!retreat && !sidestep){
        if(routes && d<4 && (next('charge','rushCharge')||next('charge','linked'))){k.add('charge');h.add('charge')}
        else if(routes && d<3 && next('attack','lift') && (danger<1 || b.bossState==='recovery' && b.bt<.45))k.add('attack')
        else if(free && d<3.15 && (routes || time>=linkGrace || prior!=='skill'&&prior!=='dodge'&&(!lastNormal||prior!=='swing'))){
          if(routes && (danger<.9 || opts.openNormals && time-lastNew>5)){k.add('attack');lastNew=time}
          else {h.add('charge');k.add('charge')}
        } else if(free && d>3.2 && d<7 && !b.skillCooldown && (routes || time>=linkGrace)) k.add('skill')
      }
      return finish()
    }
    const hazard=b.active?.id==='gun' || b.active?.id==='spikes' || b.active?.id==='mirror'
    if(b.hp<=88 && b.canDrinkPotion && (danger>1.6 || b.hp<42)) k.add('potion')
    else if(useDef && id==='greatsword' && routes && next('mark','retort')) k.add('mark')
    else if(useDef && id==='greatsword' && routes && b.counterCooldown<.001 && danger>.12 && danger<.50 && d<8 && (free || next('mark','parry'))) k.add('mark')
    else if(useDef && danger>-.05 && danger<.13 && (free || charging || b.playerEvadeDelay<.01) && b.stamina>=20) {
      if(free && !hazard && b.stamina>=23) {h.add('guard');if(!guarding) k.add('guard')}
      else {k.add('dodge');vx=uz;vz=-ux}
    } else if(free && danger>.13 && danger<.44 && useDef) {
      vx=uz;vz=-ux
    } else if(charging) {
      const full=id==='sniper'?3:id==='prankster'?1.18:id==='mimic'?1.2:(b.sword?.pose==='linked'||b.sword?.pose==='rushCharge')?.95:1.12
      if(id==='naganotama') h.add('attack')
      else if(b.pt+.01667<full+1e-5) h.add('charge')
    } else if(id==='greatsword') {
      const noLink=mode==='legacy' && free && time<linkGrace
      if(mode==='legacy' && !free && b.playerState==='swing' && !b.charged && b.combo<2 && danger>.52){
        const s=b.strike
        if(b.pt>s.windup+s.active+s.recovery*b.attackRecoveryScale-.13) k.add('attack')
      }
      if(noLink && (prior==='skill' || prior==='dodge' || prior==='swing' && (lastNormal && swingSafe || !lastNormal && !swingSafe))) return finish()
      if(noLink && prior==='swing' && lastNormal && d>=3.1) return finish()
      if(next('attack','lift')&&d<3.7 && (opts.varied || !swingSafe || b.fistWindow)) k.add('attack')
      else if(next('attack','pursuit') && d<3.1 && (!swingSafe || opts.varied) && time-lastNew>3.3) {k.add('attack');lastNew=time}
      else if(next('skill','wheel') && (opts.varied||d>2.6) && !b.skillCooldown) k.add('skill')
      else if((next('charge','linked') || next('charge','rushCharge'))&&d<4){k.add('charge');h.add('charge')}
      else if(next('attack','rollSlash')&&d<3.3) k.add('attack')
      else if(free && d<3.1) {
        if(!swingSafe || (routes && opts.varied && time-lastNew>4)) {k.add('attack');lastNew=time}
        else {k.add('charge');h.add('charge')}
      } else if(free && d>3.2 && d<7 && !b.skillCooldown) k.add('skill')
    } else if(id==='tachi') {
      if(d<4.2) k.add(b.tachi.ki>=60?'charge':'attack')
    } else if(id==='naganotama') {
      if(b.tamaFieldFollowing || !b.tamaFieldCooldown && d<7) h.add('skill')
      if(free && !b.tamaFieldFollowing && d<12) {h.add('attack');k.add('attack')}
    } else if(free && d<range+1.65) {
      if(id==='flare') k.add(b.flare.available?'charge':'attack')
      if(id==='reaper') k.add(b.reaper.ready?'deathline':b.hp>70&&!b.reaper.bloodActive(time)?'blood':'attack')
      if(id==='mimic' && b.mimic.canSummon(time)) k.add('skill')
      else if(id==='prankster' && !b.skillCooldown && !b.prankster.mark) k.add('skill')
      else if(['prankster','sniper','mimic'].includes(id)) {k.add('charge');h.add('charge')}
    }
    return finish()
    function finish(){
      if(mode==='legacy' && b.sword) {
        for(const key of ['attack','charge','skill','mark']){
          if(b.sword.route(key,b.elapsed+1/60)){k.delete(key);h.delete(key)}
        }
      }
      guarding=h.has('guard')
      input.x=-Math.cos(yaw)*vx+Math.sin(yaw)*vz
      input.y=-Math.sin(yaw)*vx-Math.cos(yaw)*vz
      return input
    }
  }
}
export function trial(b,id,mode,seed,opts={}) {
  Math.random=randomSeed(seed)
  if(b.actors || typeof b.rng==='function') b.rng=Math.random
  b.reset();b.selectLockTarget(b.monster)
  const next=pilot(b,id,mode,opts),moves={}
  let ticks=0,previous=''
  const begin=performance.now()
  for(;ticks<60*180 && !b.outcome;ticks++){
    if(b.fx.hitstop>0) b.fx.hitstop=Math.max(0,b.fx.hitstop-1/60)
    else b.update(1/60,next(0),0)
    b.fx.update(1/60,p=>p)
    const art=b.sword?.pose??''
    if(art && art!==previous) moves[art]=(moves[art]??0)+1
    previous=art
  }
  return {id,mode,seed,outcome:b.outcome??'timeout',seconds:+(ticks/60).toFixed(2),
    battle:+b.elapsed.toFixed(2),hp:Math.round(b.hp),remaining:b.bossHp,moves,cpuMs:+((performance.now()-begin)/ticks).toFixed(3)}
}
