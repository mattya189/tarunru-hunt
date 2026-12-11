// Run in the development game's ?test&balance-harness browser context.
import { SpecificEncounter, candidates, specificModifiers } from '../src/investigation/specific/encounter.ts'

export async function checkCombat(harness,levelOverride,rank=1) {
  const results=[]
  const check=(condition,label)=>{
    if(!condition)throw Error(label)
    results.push(label)
  }
  const ids=['emperor-mr4-makua','emperor-mr4-mascute','emperor-mr4-momimomi']
  for(const def of candidates){
    const id=ids[['makua-penguin','mascute','momimomi-g'].indexOf(def.familyId)]
    const level=String(levelOverride??def.minLevel)
    await harness.load(id,level,true,specificModifiers(level,rank,def.tier))
    const {battle:b}=await harness.equip('greatsword')
    b.reset()
    check(!b.specific,def.name+' / 通常初期状態')
    const run=new SpecificEncounter(def,b,level,rank,()=>{},()=>0)
    const cue=run.cue
    if(cue==='beam'&&'pride' in b){
      function beamContacts(){
        b.start(cue);const cast=b.active,contacts=[]
        const native=b.hit
        try{
          b.hit=function(c,i,source,inLane){if(!contacts.includes(i))contacts.push(i);return native.call(this,c,i,source,inLane)}
          while(b.active===cast){b.elapsed+=1/60;b.advance(cast,1/60)}
        }finally{b.hit=native}
        return contacts.join(',')
      }
      b.specific=undefined
      check(beamContacts()==='0,1,2',def.name+' / 通常個体は実弾3回')
      b.reset();b.specific=run
      check(beamContacts()==='0,1,2,3',def.name+' / 実弾3射と両側追撃')
      for(const [lateral,unsafe] of [[0,false],[2.65,true],[-2.65,true]]){
        b.reset();b.elapsed=run.activations*30;b.start(cue);const c=b.active
        c.done=new Set([0,1,2,91]);c.t=2.99;c.direction.set(0,0,1);b.p.copy(b.m);b.p.x+=lateral;b.p.z+=5
        const hp=b.hp;b.advance(c,.03)
        check((hp>b.hp)===unsafe,def.name+' / 追撃の横位置 '+lateral)
      }
      for(const result of ['hit','guarded','perfect','evaded']){
        b.reset();b.elapsed=run.activations*30;b.start(cue)
        // HitResult uses the original defense resolver, including invulnerable roll frames.
        b.guard=result==='guarded'||result==='perfect'
        b.justGuardUntil=result==='perfect'?b.elapsed+1:-Infinity
        if(result==='evaded'){b.playerState='dodge';b.pt=.12}
        b.hit(b.active,0,b.m,true)
        check(b.active.result===result,def.name+' / '+result)
      }
    }else if(cue==='spikes'){
      b.form='demon';b.shape=1;b.p.copy(b.m);b.p.z+=5;b.start(cue)
      check(b.active.altered&&b.active.points.length===3,def.name+' / 固定3地点')
      const cast=b.active
      for(let i=0;i<150;i++){b.elapsed+=1/60;b.advance(cast,1/60);if(!b.active)break}
      const key=b.hazards.find(h=>h.key)
      check(!!key&&cast.points.length===6,def.name+' / 門に加え元の予測落下3回')
      const p=key.position.clone();p.y+=.65
      b.strikeRangedObstacle(p,p.clone().addScalar(.05),300)
      check(!b.hazards.includes(key)&&!b.arena.obstacles.includes(key.solid),def.name+' / 鍵の破壊と通路開放')
    }else if(cue==='fatigue'){
      b.start('shrink');b.finish(b.active)
      const cast=b.active, end=cast.end
      b.onBossHit(false,15)
      check(!cast.coreHit,def.name+' / 露出前')
      cast.t=1.5;b.onBossHit(false,15,b.monster.parts[0],true)
      check(!cast.coreHit,def.name+' / 継続ダメージを除外')
      b.onBossHit(false,160)
      check(cast.coreHit&&cast.end===end,def.name+' / 核破壊で反転阻止・疲労延長なし')
      cast.coreHit=false;b.finish(cast);check(b.active.id==='flip',def.name+' / 核を残すと再変身')
      b.elapsed+=30;check(!run.begin(cue),def.name+' / 一度限り')
    }else if(cue==='shot'){
      b.armor=0;b.start(cue);check(!b.active.altered,def.name+' / 通常散弾')
      b.armor=3;b.start(cue)
      const cast=b.active
      for(let i=0;i<62;i++)b.advance(cast,1/60)
      check(b.shots.length===5,def.name+' / 元の5発')
      for(let i=0;i<65;i++)b.advance(cast,1/60)
      check(b.shots.length===7&&b.shots[5].dir.dot(b.shots[6].dir)<-.90,def.name+' / 両側から挟撃2発')
    }else if(cue==='absorb'||cue==='fist'){
      b.armor=1;b.start(cue);b.active.t=1
      const point=b.exposedPoint(), threshold=cue==='fist'?151:150
      check(!!point,def.name+' / 露出判定')
      const hit=p=>p.distanceToSquared(point)
      b.strikeSecondary(10,hit)
      check(b.interruptDamage>0&&b.interruptDamage<threshold,def.name+' / 近接妨害')
      check(b.strikeRangedObstacle(point,point.clone().addScalar(.01),300),def.name+' / 遠距離妨害')
      check(b.active.id===(cue==='fist'?'break':'stagger'),def.name+' / 妨害成立')
      for(const exposed of [false,true]){
        b.reset();b.armor=1;b.start(cue)
        const c=b.active;c.altered=true;c.dir.set(0,0,1)
        const at=cue==='absorb'?1.515:.85+run.pattern.fistWindup
        b.p.copy(b.m);b.p.z+=3;c.target.copy(b.p)
        if(!exposed)b.p.z-=6
        c.t=at-.01;const hp=b.hp;b.advance(c,.02/c.scale)
        check((b.hp<hp)===exposed,def.name+(exposed?' / 危険位置に残って被弾':' / 射線・掌印の外へ離脱'))
      }
      if(cue==='absorb'){
        b.start(cue);b.active.altered=true;b.active.t=2.19;b.armor=0;b.advance(b.active,.02)
        check(b.armor===4,def.name+' / 吸収成功で霊装4')
      }
      if(cue==='fist'){
        const outside=()=>{b.start('fist');b.active.altered=true;b.active.t=4.19;b.p.copy(b.m).addScaledVector(b.active.dir,-3);b.advance(b.active,.02)}
        const hp=b.hp;outside();check(hp>b.hp,def.name+' / 扇外でも全域拳を受ける')
      }
    }else{
      b.formed=1
      const a=b.actors[0],plan=b.plan(cue)
      if(cue==='hide'&&!plan.fields.length)plan.fields=[b.fields[0]]
      if(cue==='links'){
        const pair=plan.pairs.at(-1)
        b.p.lerpVectors(pair.a.p,pair.b.p,.5)
      }
      if(cue==='hide')b.p.copy(plan.fields[0].p)
      const originalShots=plan.fields.length
      b.start(a,plan);const cast=a.cast
      check(cast.altered===true,def.name+' / 本体所有')
      const tick=()=>{b.elapsed+=1/60;b.visuals.begin();b.castStep(a,cast,1/60);b.visuals.finish()}
      if(cue==='links'){
        for(let i=0;i<153;i++)tick()
        check(b.leafLinks.length>=3,def.name+' / 時差発火')
        const gap=b.leafLinks[0].gap
        b.p.copy(gap);const hp=b.hp;b.hazards(.016)
        check(hp===b.hp&&b.leafLinks.every(l=>l.gap.equals(gap)),def.name+' / 横断口が開く')
        b.elapsed=b.leafLinks[0].gapUntil+.02;b.hazards(.016)
        check(b.hp<hp,def.name+' / 横断口が閉じて再び当たる')
      }else if(cue==='beam'){
        check(cast.plan.fields.length===originalShots+1,def.name+' / 転移射撃1回追加')
        while(cast.t<1.07)tick()
        const first=cast.aim[0].clone();b.p.x+=3
        while(cast.t<1.18)tick()
        check(first.equals(cast.aim[0]),def.name+' / 確定射線を維持')
        while(cast.t<2.27)tick()
        const origin=cast.origins[0],offset=first.clone().sub(origin).setY(0).normalize()
        const midpoint=origin.clone().addScaledVector(offset,6).setY(0)
        for(const lateral of [3,0]){
          cast.hit.delete(71);cast.t=2.26
          b.p.copy(midpoint);b.p.x+=offset.z*lateral;b.p.z-=offset.x*lateral
          tick()
          check(cast.hit.has(71)===(lateral===0),def.name+' / 残響射線からの距離 '+lateral)
        }
      }else{
        while(cast.arrival<0&&cast.t<25)tick()
        check(cast.arrival>=0,def.name+' / 着地')
        const arrival=cast.arrival
        b.p.copy(a.p);b.p.x+=5.9
        const hp=b.hp
        while(cast.t<cast.arrival+5.1)tick()
        check(b.hp===hp,def.name+' / 半径6m内')
        b.p.copy(a.p);while(cast.t<arrival+6.3)tick()
        check(b.hp<hp,def.name+' / 安全圏の中心で二撃目に被弾')
        b.hp=hp
        cast.t=arrival+4.98;cast.seen.delete(90);b.p.copy(a.p);b.p.x+=6.1
        b.playerState='dodge';b.pt=.12;tick();tick()
        check(b.hp<hp,def.name+' / 域外衝撃は回避無敵を貫通')
      }
    }
    run.dispose();b.reset()
    check(!b.specific&&!run.aura.parent,def.name+' / 解放')
  }
  return results
}
