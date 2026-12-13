import { Vector3 } from 'three'
import { mr4ShoreDuoDamage, mr4ShoreWraith } from '../emperor-mr4/shore-duo-config'
import { Battle } from '../battle'
import { smooth } from '../math'
import { earthWraith, earthWraithTuning, hover, mist, moves, wraith, wraithVoices, type WraithMove } from './config'
import { distance, facing, finish, insideBurst, insideLane, insideSector, turn } from './geometry'
import { wraithBeat, wraithPose, type WraithPose } from './motion'
import { mistColor, red, safeColor, threat, violet, WraithVisuals } from './visuals'

type Lane = { origin:Vector3; direction:Vector3; length:number; width:number }
type Fog = { center:Vector3; until:number; radius:number; trail?:Lane }
type Run = {
  id:WraithMove; phase:number; at:number; impact:number; lastPhase:number
  origin:Vector3; dir:Vector3; anchor:Vector3; seed:Vector3; escape:Vector3; goal?:Vector3; fog?:Fog
  lanes:Lane[]; after:number; teleportAt:number
}
const sweepAngle=1.28, sweepReach=4.6, dropRadius=2.65
const lane=(origin:Vector3,direction:Vector3,length:number,width:number):Lane=>({origin,direction,length,width})

export class WraithBattle extends Battle {
  readonly visuals:WraithVisuals
  private active?:Run
  private last?:WraithMove
  private lastTeleport=false
  private sequence=0
  private nextAt=1.15
  private nextUltimate:number=moves.ultimate.first
  private lastUltimate=0
  private guardHabit=0
  private nextThrust=4.5
  private ambushSide=1
  private fog:(Fog|undefined)[]=[undefined,undefined]
  private exposure=0
  private poisonTicks=0
  private poisonAt=0
  private poisonImmuneUntil=0
  private phasing=false
  private defeatSpoken=false

  constructor(...args:ConstructorParameters<typeof Battle>) {
    super(...args)
    this.visuals=new WraithVisuals(this.monster.root,this.finishRadius)
    this.reset()
  }

  private get storyVariant() { return this.monster.data.id===earthWraith.id }
  private get shoreDuo() { return this.monster.data.id===mr4ShoreWraith.id }
  private get narrowRange() { return this.storyVariant?earthWraithTuning.narrowRange:1 }
  private get wideRange() { return this.storyVariant?earthWraithTuning.wideRange:1 }
  private get sweepReach() { return sweepReach*this.wideRange }
  private get dropRadius() { return dropRadius*this.narrowRange }
  private get finishRadius() { return finish.radius*this.wideRange }

  protected override bossPartDamage(_part:Battle['monster']['parts'][number],damage:number) {
    if(!this.storyVariant) return damage
    const scale=earthWraithTuning.hunterDamage
    return Math.round(damage*(this.pursued.tachi?scale.tachi:this.pursued.naganotama?scale.naganotama:this.pursued.sniper?scale.sniper:this.pursued.mimic?scale.mimic:this.pursued.prankster?scale.prankster:this.pursued.reaper?scale.reaper:this.pursued.flare?scale.flare:scale.greatsword))
  }

  override reset() {
    super.reset()
    if(!this.visuals) return
    this.active=this.last=undefined
    this.lastTeleport=false
    this.sequence=this.guardHabit=this.exposure=this.poisonAt=this.poisonTicks=this.poisonImmuneUntil=this.lastUltimate=0
    this.nextAt=1.15
    this.nextThrust=4.5
    this.ambushSide=1
    this.nextUltimate=moves.ultimate.first+(this.shoreDuo?3:0)
    this.fog.fill(undefined)
    this.phasing=false
    this.defeatSpoken=false
    this.monster.root.visible=true
    this.visuals.clear()
    this.pose(0,[0,0,.2,0,0,0,0,0,0,0])
  }

  override get statusNotice() {
    return [this.rage?'怒り · 必殺の間隔短縮':'',this.poisonTicks?'毒 · 残り '+(this.poisonTicks*mist.damage):''].filter(Boolean).join(' / ')
  }
  protected override canInterruptBoss() { return false }
  protected override acceptBossDamage() { return !this.phasing }
  protected override get resolveSpellAfterBossStep() { return true }

  override update(...args:Parameters<Battle['update']>) {
    super.update(...args)
    this.afterOpponentStep()
  }

  protected override afterOpponentStep() {
    if(!this.defeatSpoken && this.outcome==='victory') {
      this.defeatSpoken=true
      this.fx.sound(wraithVoices.defeat,this.m)
    }
    if(this.outcome) {
      this.visuals.clear()
      this.monster.root.visible=true
    }
  }

  protected override animateBossDefeat(dt:number) {
    const t=smooth(this.outcomeTime/1.3)
    this.pose(dt,wraithPose('defeat',t))
  }

  protected override updateBoss(dt:number) {
    if(this.outcome) return
    this.visuals.tick(this.elapsed)
    this.updateMist(dt)
    if(this.outcome) return
    if(!this.rage && this.bossHp<=this.monster.data.hp*wraith.rage.hpRatio) {
      this.rage=true
      if(this.lastUltimate) this.nextUltimate=Math.min(this.nextUltimate,this.lastUltimate+moves.ultimate.rageInterval+(this.shoreDuo?4:0))
      this.fx.ring(this.m,.55,3.5,.6,violet)
      this.fx.sound('vortex',this.m,.9)
      this.fx.sound(wraithVoices.rage,this.m)
    }
    this.guardHabit=Math.min(3,Math.max(0,this.guardHabit+(this.guarding ? dt : -dt*.52)))
    if(this.active) this.run(this.active,dt)
    else this.choose(dt)
  }

  private pose(dt:number,pose:WraithPose):WraithPose {
    // All live poses (including the slam and the finisher end pose) retain clearance.
    const lifted:WraithPose=this.bossState==='defeat'?pose:[
      pose[0],pose[1],pose[2]+hover.lift+hover.bob*Math.sin(this.elapsed*hover.frequency),
      pose[3],pose[4],pose[5],pose[6],pose[7],pose[8],pose[9],
    ]
    this.monster.poseWraith(dt,lifted)
    return lifted
  }

  private face(d:Vector3) {
    this.bossYaw=Math.atan2(d.x,d.z)
    this.monster.root.rotation.y=this.bossYaw
  }

  private choose(dt:number) {
    const d=distance(this.p,this.m)
    const f=facing(this.m,this.p)
    this.face(f)
    if(d>4.15) this.moveEntity(this.m,f,dt*wraith.speed,wraith.radius,this.p,.44)
    const drift=d>4.15?Math.min(1,(d-4.15)/1.6):0
    const sway=Math.sin(this.elapsed*2.6)
    this.pose(dt,[-.04+.12*drift,.05*sway,.24-.04*drift,.065*sway,
      .16*drift+.05*sway,.16*drift-.05*sway,.12*drift,-.12*drift,-.09*drift,.22*drift+.08*sway])
    if(this.elapsed<this.nextAt || !this.mayStartAttack) return
    let next:WraithMove
    if(this.elapsed>=this.nextUltimate) next='ultimate'
    else if(this.last==='trail' && this.fog.some(Boolean)) next='pull'
    else if(!this.lastTeleport && (d>9 || this.guardHabit>=1.1) && this.last!=='drop') next='drop'
    else if(this.elapsed>=this.nextThrust && this.last!=='thrust' && d>=4.25 && d<=7.15) next='thrust'
    else if(!this.lastTeleport && this.last!=='ambush' && (this.rage && this.last==='claws' || d>5.9)) next='ambush'
    else if(this.last!=='pull' && this.last!=='trail' && this.sequence++%3===0) next='trail'
    else next=this.last==='claws'?'trail':'claws'
    this.start(next)
  }

  private point(target:Vector3,away:Vector3,range:number) {
    for(const angle of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI]) {
      const point=target.clone().addScaledVector(turn(away,angle),range)
      if(!this.arena.blocksGround(point.x,point.z,wraith.radius+.16)) return this.place(point,wraith.radius)
    }
    return this.place(target.clone().addScaledVector(away,range),wraith.radius)
  }

  private place(p:Vector3,radius=.10) {
    this.arena.resolve(p,radius)
    return p
  }

  private start(id:WraithMove) {
    const origin=this.m.clone(), target=this.p.clone(), dir=facing(origin,target)
    const run:Run={id,phase:0,at:this.elapsed,impact:0,lastPhase:0,after:0,origin,dir,
      anchor:target,seed:target.clone(),escape:dir.clone(),teleportAt:Infinity,lanes:[]}
    this.active=run
    this.last=id
    this.lastTeleport=id==='ambush'||id==='drop'||id==='ultimate'
    this.setBoss('windup')
    this.visuals.resetAttack()
    this.fx.sound(id==='ultimate'?'vortex':'air-pressure',origin,.78)
    this.callout=moves[id].label
    if(id==='ambush' || id==='drop' || id==='claws' || id==='ultimate') this.fx.sound(wraithVoices[id],origin)

    switch(id) {
      case 'trail':
        run.goal=this.point(origin,dir.clone().negate(),3.8)
        run.dir=facing(origin,run.goal)
        run.impact=moves.trail.windup
        this.warn(0,lane(origin,run.dir,distance(origin,run.goal),mist.radius*2*this.narrowRange),violet)
        break
      case 'pull': {
        run.fog=this.fog.reduce<Fog|undefined>((a,b)=>!a || b && b.until>a.until ? b : a,undefined)
        if(!run.fog) { this.active=undefined; this.nextAt=this.elapsed+.1; return }
        const from=run.fog.center
        run.impact=moves.pull.windup
        run.lanes=[lane(from,facing(from,origin),Math.max(1.2,distance(from,origin))*this.wideRange,1.9*this.narrowRange)]
        this.warn(0,run.lanes[0],violet)
        break
      }
      case 'drop':
        run.goal=target
        run.impact=moves.drop.windup
        run.teleportAt=.32
        this.visuals.landing.circle(target,this.dropRadius,red)
        this.callout='影落とし · ガード不可'
        break
      case 'thrust':
        this.nextThrust=this.elapsed+(this.rage?5.5:7)
        run.impact=moves.thrust.windup
        run.lanes=[lane(origin,dir,moves.thrust.reach*this.wideRange,moves.thrust.width*this.narrowRange)]
        this.warn(0,run.lanes[0],threat)
        break
      case 'ambush':
        run.goal=this.point(target,turn(dir,.9*this.ambushSide),3.15)
        this.ambushSide*=-1
        run.dir=facing(run.goal,target)
        run.impact=moves.ambush.windup
        run.teleportAt=.24
        this.visuals.landing.circle(run.goal,.81,safeColor)
        this.visuals.sweep(run.goal,run.dir,this.sweepReach)
        break
      case 'claws':
        run.impact=moves.claws.windup
        this.visuals.sweep(origin,dir,sweepReach)
        break
      case 'ultimate':
        run.impact=moves.ultimate.seed
        this.clearMist()
        this.lastUltimate=this.elapsed
        this.nextUltimate=this.elapsed+(this.rage?moves.ultimate.rageInterval:moves.ultimate.interval)+(this.shoreDuo?4:0)
        // Keep the centre a few metres from a wall, so the safe sector always has floor.
        run.anchor=this.place(target.clone(),4.7)
        if(run.anchor.distanceToSquared(target)>.25) run.escape=facing(run.anchor,new Vector3())
        run.goal=this.point(run.anchor,turn(run.escape,-1.62),3.45)
        this.visuals.charge.circle(target,2.65*this.narrowRange,violet)
        for(let i=0;i<3;i++) this.visuals.counters[i].circle(
          this.place(run.anchor.clone().addScaledVector(turn(run.escape,1.57),(i-1)*.64).addScaledVector(run.escape,-1.3)),.25,violet)
        this.callout='三界封霧 · 霧の輪から離れろ'
        break
    }
  }

  private warn(i:number,l:Lane,color:number) {
    const warning=this.visuals.lanes[i]
    warning.line(l.origin,l.direction,l.length,l.width,false)
    warning.styleLane(color,.53)
  }

  private run(run:Run,dt:number) {
    const t=this.elapsed-run.at
    if(run.phase===99) {
      this.pose(dt,wraithPose(wraithBeat(run.id,run.lastPhase),t/run.after,true))
      if(t>=run.after) {
        this.active=undefined
        this.nextAt=this.elapsed+(this.shoreDuo?.42:.14)
        this.setBoss('idle')
        this.callout=''
      }
      return
    }

    if(run.id==='drop'||run.id==='ambush'||run.id==='ultimate') this.teleport(run,t)
    if(run.id==='trail' && t>.22) {
      const x=smooth((t-.22)/(run.impact-.22))
      const target=run.origin.clone().lerp(run.goal!,x)
      const step=distance(this.m,target)
      if(step>.001) this.moveEntity(this.m,facing(this.m,target),step,wraith.radius,this.p,.44)
    }
    const progress=Math.min(1,t/run.impact)
    const pose=wraithPose(wraithBeat(run.id,run.phase),progress)
    const lifted=this.pose(dt,pose)
    if(run.id==='ultimate' && run.phase===2) this.visuals.poseClones(lifted)
    if(t+1e-6<run.impact) return

    if(run.id==='ultimate') { this.ultimateStep(run); return }
    switch(run.id) {
      case 'trail': {
        const end=this.m.clone()
        const length=distance(run.origin,end)
        const center=run.origin.clone().lerp(end,.5)
        this.addMist(center,length>.1 ? lane(run.origin,facing(run.origin,end),length,mist.radius*2*this.narrowRange) : undefined)
        this.fx.sound('vortex',center,.60)
        break
      }
      case 'thrust':
        this.fire(run.lanes,moves.thrust.damage,moves.thrust.label,violet)
        this.impactShake(run.origin,.13,11)
        break
      case 'ambush':
        this.sweep(run.goal!,run.dir,moves.ambush.damage,moves.ambush.label)
        break
      case 'claws':
        this.sweep(run.origin,run.dir,run.phase?moves.claws.followup:moves.claws.damage,moves.claws.label)
        if(!run.phase && !this.outcome) {
          run.phase=1; run.at=this.elapsed; run.impact=moves.claws.second
          run.dir=facing(run.origin,this.p); this.face(run.dir)
          this.visuals.sweep(run.origin,run.dir,this.sweepReach)
          this.fx.sound('air-pressure',run.origin,.75)
          return
        }
        break
      case 'pull':
        this.removeMist(this.fog.indexOf(run.fog))
        this.fire(run.lanes,moves.pull.damage,moves.pull.label,violet)
        break
      case 'drop':
        this.fx.ring(run.anchor,.3,this.dropRadius,.37,red)
        this.fx.sound('earth-slam',run.anchor,.92)
        this.fx.burst(run.anchor,red,true,1.02)
        this.impactShake(run.anchor,.26,12)
        if(distance(this.p,run.anchor)<=this.dropRadius)
          this.hit(moves.drop.damage,run.anchor,moves.drop.label,true)
        break
    }
    this.recover(run,moves[run.id].recovery)
  }

  private teleport(run:Run,t:number) {
    if(!run.goal || t<run.teleportAt) return
    if(t<run.teleportAt+.09) {
      if(!this.phasing) {
        this.phasing=true
        this.monster.root.visible=false
        this.fx.ring(this.m,.25,1.35,.22,violet)
        this.fx.sound('crystal',this.m,.69)
      }
      return
    }
    if(!Number.isFinite(run.teleportAt)) return
    this.m.copy(run.goal)
    this.face(run.dir)
    this.phasing=false
    this.monster.root.visible=true
    this.fx.ring(this.m,.28,1.65,.30,violet)
    this.fx.burst(this.m,violet,false,.44)
    this.fx.sound('summon',this.m,.70)
    if(run.id==='ultimate') this.visuals.counters[run.phase-1].hide()
    run.teleportAt=Infinity
  }

  private ultimateStep(run:Run) {
    const ult=moves.ultimate
    if(run.phase===0) {
      this.visuals.charge.hide()
      this.addMist(run.seed,undefined,2.65*this.narrowRange,3.4)
      run.phase=1; run.at=this.elapsed; run.impact=ult.sweep
      run.dir=facing(run.goal!,this.p); run.teleportAt=.12
      this.visuals.sweep(run.goal!,run.dir,this.sweepReach)
      this.callout='三界封霧 1/3 · 横薙ぎ'
    } else if(run.phase===1) {
      this.sweep(run.goal!,run.dir,ult.sweepDamage,ult.label+'・横薙ぎ')
      if(this.outcome) return
      this.visuals.hideSweep()
      run.phase=2; run.at=this.elapsed; run.impact=ult.lanes+.11; run.teleportAt=0
      const side=turn(run.escape,Math.PI/2)
      run.goal=this.point(run.anchor,side,5.0)
      run.dir=facing(run.goal,this.p)
      // Centre lane locks to the hunter once. Wings converge on the flanks without tracking.
      const target=this.p.clone(), wing=turn(run.dir,Math.PI/2)
      run.lanes=[lane(run.goal,run.dir,13*this.wideRange,1.08*this.narrowRange)]
      for(const sign of [-1,1]) {
        const from=this.point(run.goal,wing.clone().multiplyScalar(sign),2.95)
        const aim=target.clone().addScaledVector(wing,sign*1.95)
        run.lanes.push(lane(from,facing(from,aim),13*this.wideRange,1.0*this.narrowRange))
      }
      for(const [i,l] of run.lanes.entries()) this.warn(i,l,i===0?threat:violet)
      for(let i=0;i<2;i++) {
        const l=run.lanes[i+1], ghost=this.visuals.clones[i]
        ghost.position.copy(l.origin); ghost.rotation.y=Math.atan2(l.direction.x,l.direction.z)
        ghost.visible=true
      }
      this.visuals.previewGap(run.anchor,run.escape)
      this.fx.sound('beam-charge',run.goal,.86)
      this.callout='三界封霧 2/3 · 三方向の射線'
    } else if(run.phase===2) {
      this.fire(run.lanes,ult.laneDamage,ult.label+'・分身直線',violet)
      if(this.outcome) return
      this.visuals.clearLanes()
      run.phase=3; run.at=this.elapsed; run.impact=ult.burst; run.teleportAt=.15
      run.goal=run.anchor; run.dir=run.escape.clone().negate()
      this.clearMist()
      this.visuals.burst(run.anchor,run.escape)
      this.fx.sound('vortex',run.anchor,1)
      this.callout='三界封霧 3/3 · 霧の切れ目へ'
    } else {
      this.fx.sound('shockwave',run.anchor,.98)
      this.visuals.erupt(run.anchor,run.escape,this.elapsed)
      this.impactShake(run.anchor,.38,23)
      if(insideBurst(this.p,run.anchor,run.escape,this.finishRadius)) this.hit(ult.burstDamage,run.anchor,ult.label+'・霧爆発')
      this.recover(run,ult.recovery)
      if(!this.outcome) this.callout='三界封霧 · 反撃の好機'
    }
  }

  private recover(run:Run,time:number) {
    run.lastPhase=run.phase; run.phase=99; run.at=this.elapsed; run.after=time
    this.phasing=false
    this.monster.root.visible=true
    this.setBoss('recovery')
    this.visuals.resetAttack()
  }

  private sweep(origin:Vector3,dir:Vector3,damage:number,label:string) {
    this.fx.sound('beast-swipe',origin,.88)
    this.visuals.slash(origin,dir,this.elapsed,this.active?.id==='claws'&&this.active.phase===1,this.wideRange)
    this.impactShake(origin,.11,9)
    this.fx.ring(origin,1.9,this.sweepReach,.21,threat,.28)
    if(insideSector(this.p,origin,dir,this.sweepReach,sweepAngle)) this.hit(damage,origin,label)
  }

  private fire(lanes:Lane[],damage:number,label:string,color:number) {
    this.fx.sound('beam-release',lanes[0].origin,.85)
    this.visuals.flash(lanes,this.elapsed,color)
    for(const l of lanes) {
      for(let i=1;i<=4;i++) this.fx.ring(l.origin.clone().addScaledVector(l.direction,l.length*i/5),.15,.55,.28,color,.65)
    }
    const contact=lanes.find(l=>insideLane(this.p,l.origin,l.direction,l.length,l.width))
    if(contact) this.hit(damage,contact.origin,label)
  }

  private impactShake(origin:Vector3,power:number,radius:number) {
    this.fx.shake=Math.max(this.fx.shake,Math.max(0,1-distance(this.p,origin)/radius)*power)
  }

  private hit(damage:number,source:Vector3,label:string,unblockable=false) {
    this.resolvePlayerDamage({damage:this.shoreDuo?mr4ShoreDuoDamage.wraith:damage,knockdown:false,unblockable,
      lightReaction:{stun:.21,immunity:this.shoreDuo?.63:.30}},source,1,1,undefined,label)
  }

  private addMist(center:Vector3,trail?:Lane,radius:number=mist.radius*this.narrowRange,duration:number=mist.duration) {
    let i=this.fog.findIndex(x=>!x)
    if(i<0) i=this.fog[0]!.until<=this.fog[1]!.until ? 0 : 1
    this.removeMist(i)
    this.fog[i]={center:center.clone(),until:this.elapsed+duration,trail,radius}
    const warning=this.visuals.mist[i]
    if(trail) {
      warning.line(trail.origin,trail.direction,trail.length,trail.width,false)
      warning.styleLane(mistColor,.45)
    } else warning.circle(center,radius,mistColor)
    for(const [index,puff] of this.visuals.mistPuffs[i].entries()) {
      const p=trail?trail.origin.clone().addScaledVector(trail.direction,trail.length*index/4):center.clone().addScaledVector(turn(new Vector3(0,0,1),index*1.257),index?radius*.52:0)
      puff.userData.floor=p.y; puff.position.copy(p).y+=.29
      puff.scale.set(trail ? trail.width*1.7 : radius*1.5,trail ? 1.18 : 1.55,1)
      puff.visible=true
    }
  }

  private removeMist(i:number) {
    if(i<0) return
    this.fog[i]=undefined
    this.visuals.clearMist(i)
  }

  private clearMist() {
    for(let i=0;i<this.fog.length;i++) this.removeMist(i)
  }

  private updateMist(dt:number) {
    for(const [i,f] of this.fog.entries()) if(f && this.elapsed>=f.until) this.removeMist(i)
    const inside=this.fog.some(f=>f && (f.trail
      ? insideLane(this.p,f.trail.origin,f.trail.direction,f.trail.length,f.trail.width)
      : distance(this.p,f.center)<=f.radius))
    if(!this.poisonTicks && this.elapsed>=this.poisonImmuneUntil && inside) {
      this.exposure+=dt
      if(this.exposure+1e-6>=mist.exposure) {
        this.exposure=0; this.poisonTicks=mist.ticks; this.poisonAt=this.elapsed+mist.tickInterval
        this.fx.ring(this.p,.35,.95,.35,mistColor)
      }
    }
    if(this.poisonTicks && this.elapsed>=this.poisonAt) {
      this.poisonTicks--
      this.poisonAt+=mist.tickInterval
      if(!this.poisonTicks) this.poisonImmuneUntil=this.elapsed+.6
      this.resolvePlayerDamage({damage:mist.damage,knockdown:false,lightReaction:{stun:0,immunity:0}},this.p,1,1,'status-expiry','毒')
    }
  }
}
