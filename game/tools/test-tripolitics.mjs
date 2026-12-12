// Run in the development balance harness. No production API or score writes.
import {moves} from '../src/tripolitics/config.ts'
import {route} from './tripolitics-walking.mjs'

export async function verify(){
  const api=window.huntBalance
  await api.load('tripolitics')
  const {battle:b,input,fx}=await api.equip('mimic')
  const dt=1/60, result={}
  const positions={veto:[0,1.12],stomp:[0,3.65],march:[0,3.65],wave:[0,6.4],seals:[0,6],rush:[0,6],beam:[0,10],
    fans:[0,10],spin:[0,4.5],orbs:[0,6],treaty:[0,1.25]}
  const check=(v,label)=>{if(!v)throw Error(label)}
  let dx=0,dz=0
  const movement=input.movement
  input.movement=o=>{o.x=-dx;o.y=-dz}
  try{
    for(const [id,m] of Object.entries(moves)){
      const row={}
      for(const walking of [false,true]){
        b.reset();input.clear();fx.clear();dx=dz=0
        b.m.set(0,0,0);b.p.set(0,0,12);b.next=Infinity
        b.rig.pose(dt,0,0,0,0,undefined,1,0)
        b.p.set(positions[id][0],0,positions[id][1])
        check(b.begin(id),id+' rejected')
        const c=b.cast
        let goal,count=0,prev=b.hp,first=0,last=0
        for(let frame=0;frame<500&&b.cast;frame++){
          if(walking&&c.time>=.22&&!goal){goal=route(b,c,c.time,5.35);check(goal,id+' has no walking route')}
          if(goal){
            const x=goal.x-b.p.x,z=goal.z-b.p.z,d=Math.hypot(x,z)
            dx=d>.06?x/d*.87:0;dz=d>.06?z/d*.87:0
          }
          b.update(dt,input,0)
          if(prev!==b.hp){count++;first ||= c.time;last=c.time;prev=b.hp}
        }
        const damage=b.weapon.hp-b.hp
        check(damage===(walking?0:m.damage),id+' wrong damage '+damage+' walking='+walking)
        check(count===(walking?0:1),id+' duplicate contact')
        if(!walking){check(first>=m.wind&&last<=m.wind+m.active+dt,id+' hit outside timeline');row.damage=damage;row.contact=+first.toFixed(3)}
        else row.walkDamage=damage
      }
      result[id]=row
    }
    b.reset();b.next=Infinity;b.m.set(0,0,0);b.p.set(0,0,9);b.bossHp=b.monster.data.hp*.30
    b.next=0;b.update(dt,input,0);check(b.cast?.id==='treaty','threshold')
    const c=b.cast;b.p.z=18
    while(b.cast)b.update(dt,input,0)
    check(c.time>=2.5+.24+3.5 && b.usedTreaty,'shutdown or latch')
    b.reset();check(!b.usedTreaty && !b.cast && b.face===0,'retry state')
    // Real decision loop: prefer a punish for camping, never for a quick crossing.
    for(const camping of [false,true]){
      b.reset();input.clear();dx=dz=0;b.m.set(0,0,0);b.p.set(0,0,1.25)
      b.next=camping?.75:.25
      for(let i=0;i<60&&!b.cast;i++)b.update(dt,input,0)
      check((b.cast?.id==='veto')===camping,'underbody timing')
      if(camping){
        while(b.cast)b.update(dt,input,0)
        check(b.hp===b.weapon.hp-42,'underbody damage')
        for(let i=0;i<75;i++)b.update(dt,input,0)
        check(b.cast?.id!=='veto','underbody cooldown')
      }
    }
    b.reset();b.m.set(0,0,0);b.p.set(0,0,10);b.motion.set(5,0,0)
    check(b.begin('beam')&&b.cast.yaw>0,'no lateral lead')
    const fixed=b.cast.yaw
    b.p.x=-4
    for(let i=0;i<85;i++)b.update(dt,input,0)
    check(b.cast.yaw===fixed,'beam steered after commitment')
    // Deliberately overlap the first three contacts. All hunters, including the
    // prankster with his normal vulnerability perk, pay the advertised single cost.
    for(const hunter of ['greatsword','flare','reaper','mimic','prankster','sniper','naganotama','tachi']){
      await api.equip(hunter)
      for(const [id,m] of Object.entries(moves)){
        b.reset();input.clear();dx=dz=0;b.next=Infinity;b.m.set(0,0,0)
        b.rig.pose(dt,0,0,0,0,undefined,1,0)
        b.p.set(positions[id][0],0,positions[id][1])
        check(b.begin(id),hunter+' '+id+' setup')
        const cast=b.cast
        if(id==='march')for(const foot of cast.feet)foot.copy(b.p)
        if(id==='seals')for(const seal of cast.seals)seal.copy(b.p)
        let contacts=0,health=b.hp
        while(b.cast){
          b.update(dt,input,0)
          if(b.hp!==health){health=b.hp;contacts++}
        }
        check(contacts===1 && b.weapon.hp-b.hp===m.damage,hunter+' '+id+' failed fixed impact')
      }
    }
    b.reset();b.m.set(24,0,24);b.p.set(24.884,0,24.884)
    b.bossHp=b.monster.data.hp*.3;b.next=0
    for(let i=0;i<600&&!b.usedTreaty;i++)b.update(dt,input,0)
    check(b.usedTreaty && b.cast?.id==='treaty','corner retreat did not open an escape')
    return result
  }finally{input.movement=movement}
}
