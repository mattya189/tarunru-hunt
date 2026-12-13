// Run via import('/tools/test-bird-d.mjs').then(m=>m.verify()) on /?balance-harness&test
import { moves } from '../src/bird-d/config.ts'
import { guildStories, guildQuestAvailable, keyCompletion } from '../src/guild.ts'
import { isRankedQuest } from '../src/quests.ts'
import { Brain } from '../src/bird-d/brain.ts'
import { Vector3 } from 'three'

export async function verify(){
  const check=(ok,label)=>{if(!ok)throw Error(label)}
  const api=window.huntBalance
  const quest=guildStories[0].quests.find(q=>q.id==='bird-d')
  check(quest.optional && isRankedQuest(quest.hunt) && quest.hunt.difficulty===3 && quest.hunt.monster.fieldId==='FIELD_004','registry')
  check(!guildQuestAvailable(quest,{rank:2,cleared:[]}) && guildQuestAvailable(quest,{rank:3,cleared:[]}) &&
    !keyCompletion(3,{rank:3,cleared:['bird-d']}).cleared,'MR gate')
  await api.load('bird-d')
  const {battle:b,input}=await api.equip('greatsword')
  const part=b.monster.parts[0]
  const tick=(n=1)=>{for(let i=0;i<n;i++)b.update(1/60,input,0)}
  const reset=(d=2)=>{
    input.clear();b.reset();b.next=Infinity;b.m.set(0,0,0);b.p.set(0,0,d)
    tick(15);b.m.set(0,0,0)
    check(b.brain.seen && !b.cast,'observation')
  }
  const shot=(n=100,periodic=false)=>b.applyMonsterHit(part,n,'魔弾',undefined,.3,Infinity,periodic,true)
  check(b.monster.details.bones.length===45 && b.monster.parts.every(part=>part.bone.isBone),'binding')
  const results={}
  for(const [id,spec] of Object.entries(moves)){
    reset(['rush','hunt','echo','dive','mark','ring','ruin','bind','fan','reflect'].includes(id)?9:2)
    if(id==='ruin'){check(!b.begin(id),'premature ultimate');b.gauge=100;tick()}
    check(b.begin(id),id+' rejected')
    const c=b.cast, hp=b.hp
    let end,reflected=false
    for(let i=0;i<700 && b.cast;i++){
      if(id==='reflect'&&!reflected&&c.time>=c.wind){
        reflected=true
        check(shot(600)===0&&shot(1)===0&&b.gauge===10,'reflection')
      }
      if(id==='ruin'&&c.events===3)b.p.set(b.m.x,0,b.m.z+2)
      if(id==='absorb'&&i===2){
        const melee=b.applyMonsterHit(part,100)
        check(shot()<=13 && shot(100,true)<=13 && b.gauge===12 && melee>=100,'absorb')
      }
      tick()
      if(b.bossState==='recovery'){
        end??=b.elapsed
        check(!b.begin('claw'),'cancel '+id)
      }
      if(id==='bind'&&hp>b.hp&&b.elapsed<b.slowUntil)check(b.movementPenalty===.75,'slow')
    }
    check(!b.cast&&b.elapsed-end>=spec.rest-1e-7,'recovery '+id)
    const damage=hp-b.hp
    if(id==='ruin'){
      check(c.events===4&&damage===72&&!b.begin('ruin'),'three pillars, safe landing and one use '+damage)
    }else check(damage===spec.damage.reduce((a,v)=>a+v,0),id+' total '+damage+' '+[c.hits,c.length,b.p.x,b.p.z,b.m.z])
    if(id==='bind'){tick(18);check(b.movementPenalty===1,'slow expired')}
    if(spec.cd)check(!b.begin(id),id+' ignored cooldown')
    results[id]=damage
  }
  reset(9);b.gauge=100;tick();b.begin('ruin')
  while(b.cast.events<3 && !b.outcome)tick()
  check(!b.outcome,'unexpected pillar knockout')
  const beforeWave=b.hp=b.weapon.hp
  b.p.set(0,0,10)
  tick(60)
  check(beforeWave-b.hp===65,'outer landing wave')
  reset(12);shot();shot();check(b.gauge===6,'icd')
  tick(24);b.m.set(0,0,0);b.p.z=8;shot();check(b.gauge===10,'8m')
  b.p.z=4;b.decide=()=>{};tick(60);delete b.decide;check(Math.abs(b.gauge-5)<1e-5,'decay')
  b.gauge=100;tick();const until=b.awakeUntil
  check(until>b.elapsed+14.99,'awake')
  tick(902);check(!b.awakeUntil&&!b.gauge,'expiry')
  b.bossHp=b.monster.data.hp*.3;tick(1490);check(!b.awakeUntil,'cooldown')
  tick(14);check(b.hpUsed&&b.awakeUntil,'low health')
  tick(2410);check(!b.awakeUntil,'repeated HP trigger')
  reset(3);b.begin('ring');tick(95);check(b.hp===b.weapon.hp,'inner ring')
  reset(9);b.begin('rush');const yaw=b.cast.yaw;b.p.x=6;tick(45)
  check(b.cast.yaw===yaw&&b.hp===b.weapon.hp,'fixed vector')
  for(const action of ['guard','just','dodge']){
    reset()
    if(action==='guard'){input.held=k=>k==='guard';tick(24)}
    b.begin('claw');tick(11)
    if(action==='just'){input.press('guard');input.held=k=>k==='guard'}
    if(action==='dodge')input.press('dodge')
    tick(10)
    delete input.held
    const lost=b.weapon.hp-b.hp
    check(lost===(action==='guard'?8:action==='just'?4:0),action+' '+lost)
  }
  await api.equip('sniper');reset(9);b.begin('absorb')
  b.resolveSniperShot(b.monster,1,false,false)
  check(b.gauge===12 && b.monster.data.hp-b.bossHp>0 && b.monster.data.hp-b.bossHp<=65,'guaranteed shot')
  await api.equip('naganotama');reset()
  b.tamaZone={center:b.m.clone(),start:b.elapsed,tick:Infinity,pulses:0,follows:false,usedStep:false}
  b.tamaReadyAt=9;b.begin('purge');tick(32)
  check(!b.tamaZone&&b.tamaReadyAt===9,'purged field but changed cooldown')
  await api.equip('prankster');reset()
  b.prankster.plant(b.monster,part.center,b.elapsed,false);b.begin('purge');tick(32)
  check(!b.prankster.mark,'purged bomb')
  await api.equip('flare');reset()
  b.flare.launch(part.center,0,'bolt');b.flare.plantEmber(b.p,b.elapsed)
  check(b.rangedObjects(b.m,12,true).shots===2&&!b.rangedObjects(b.m,12).shots,'cleared projectiles')
  reset();b.hp=73;b.remainingPotions=2;b.gauge=94
  const carry=b.captureSequentialCarry()
  b.reset();b.continueSequentialFrom(carry)
  check(b.hp===73&&b.remainingPotions===2&&b.gauge===0&&!b.cast,'relay')
  const brain=new Brain(),o={time:0,velocity:new Vector3(),p:new Vector3(0,0,13),ranged:4,casting:true,guard:false,rolling:false,shots:0,hurt:0}
  brain.sample(o);brain.sample({...o,time:.1,velocity:new Vector3()})
  check(!brain.seen,'read too early')
  brain.sample({...o,time:.2,velocity:new Vector3()})
  check(brain.choose(new Vector3(),1,false,false,1,0,true)==='hunt','casting')
  return results
}
