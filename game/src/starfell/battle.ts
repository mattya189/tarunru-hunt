import { Vector3 } from 'three'
import { Battle, type SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import { clamp, flatDistance, forward, pointSegmentSquared, wrap, yawTo } from '../math'
import { amber, beamLength, cageRadius, earthStarfellTuning, earthTarunruVariant, impactRadius, moves, pale, rushLength, shockwave, spinRadius, violet, type Move } from './config'
import { cageOpening, StarfellVisuals } from './visuals'

const volleyTimes = [0,.26,.72]
const rushDuration = .72
const beamDuration = .85
const playerRadius = .44
const boltRadius = .43
const bindingDuration = 10
const bindingLockDuration = 2
const bindingFullSpeed = .2
const bindingLingeringSpeed = .65
const bindingProtection = 3

export class StarfellBattle extends Battle {
  private readonly visuals = new StarfellVisuals()
  readonly warning = this.visuals.root
  private activeMove?: Move
  private lastMove?: Move
  private moveCooldowns = new Map<Move,number>()
  private bindingsEnd = -Infinity
  private nextAttack = 0
  private attackYaw = 0
  private sweepSide = 1
  private spinCount = 1
  private doubleSpinNext = true
  private shotsFired = 0
  private hitCount = 0
  private cageBroken = false
  private waveHit = false
  private readonly center = new Vector3()
  private readonly seam = new Vector3()
  private readonly attackDirection = new Vector3()
  private readonly origin = new Vector3()
  private readonly end = new Vector3()
  private readonly probe = new Vector3()
  private readonly bolts = this.visuals.orbs.map(mesh=>({
    mesh, previous: new Vector3(), velocity: new Vector3(), life: 0,
  }))

  override reset() {
    super.reset()
    this.activeMove=this.lastMove=undefined
    this.bindingsEnd=-Infinity
    this.nextAttack=0
    this.sweepSide=1
    this.doubleSpinNext=true
    this.moveCooldowns?.clear()
    this.clearVisuals()
  }

  private clearVisuals() {
    this.visuals?.clear()
    for(const bolt of this.bolts??[]) bolt.life=0
  }

  private get bindingRemaining() { return Math.max(0,this.bindingsEnd-this.elapsed) }
  override get dodgeLockSeconds() { return Math.max(0,this.bindingRemaining-(bindingDuration-bindingLockDuration)) }
  override get statusNotice() {
    return this.bindingRemaining>0 && !this.dodgeLockSeconds ? `波動鈍足 ${Math.ceil(this.bindingRemaining)}秒 · 回避可能` : ''
  }
  protected override get movementPenalty() {
    return this.dodgeLockSeconds>0 ? bindingFullSpeed : this.bindingRemaining>0 ? bindingLingeringSpeed : 1
  }
  protected override get extraAttackTarget() {
    return this.activeMove==='meteor' && this.bossState==='windup' && !this.cageBroken ? this.seam : undefined
  }
  protected override canInterruptBoss() { return !this.activeMove }

  protected override bossPartDamage(_part:Battle['monster']['parts'][number],damage:number) {
    if(this.monster.data.id!==earthTarunruVariant.id) return damage
    const scale=earthStarfellTuning.hunterDamage
    return Math.round(damage*(this.pursued.tachi?scale.tachi:this.pursued.naganotama?scale.naganotama:this.pursued.sniper?scale.sniper:this.pursued.mimic?scale.mimic:this.pursued.prankster?scale.prankster:this.pursued.reaper?scale.reaper:this.pursued.flare?scale.flare:scale.greatsword))
  }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    if(this.outcome) this.clearVisuals()
  }

  protected override updateBoss(dt:number) {
    this.updateBolts(dt)
    if(this.outcome) return
    if(this.activeMove) {
      this.updateMove(this.activeMove,dt)
      return
    }
    if(this.bossState!=='approach' && this.bossState!=='turn') {
      super.updateBoss(dt)
      return
    }
    if(!this.rage && this.bossHp<=this.monster.data.hp*.5) {
      this.rage=true
      this.fx.ring(this.m,.6,3.4,.55,violet)
    }
    if(this.mayStartAttack && this.bossHp<=this.monster.data.hp*.55 && this.ready('meteor') &&
      !this.dodgeLockSeconds && !this.bolts.some(bolt=>bolt.life>0)) {
      this.beginMove('meteor')
      return
    }
    const distance=flatDistance(this.m,this.p)
    const face=yawTo(this.m,this.p)
    this.face(face,dt)
    const order: readonly Move[]=distance<=3.35 ? ['spin','beam','volley'] :
      distance<=7.5 ? ['beam','rush','volley'] :
      distance<=11.5 ? ['rush','volley','beam'] : ['volley','beam']
    const next=order.find(id=>id!==this.lastMove && this.ready(id)) ?? order.find(id=>this.ready(id))
    if(this.mayStartAttack && this.elapsed>=this.nextAttack && next && distance<=beamLength && Math.abs(wrap(face-this.bossYaw))<.85) {
      this.beginMove(next)
    } else if(distance>2.45) {
      this.moveEntity(this.m,forward(this.bossYaw,this.attackDirection),this.monster.data.speed*dt,this.monster.data.radius,this.p,playerRadius)
      this.monster.animate('run',dt)
    } else this.monster.animate('idle',dt)
  }

  private face(yaw:number,dt?:number) {
    const angle=wrap(yaw-this.bossYaw)
    this.bossYaw=dt===undefined ? yaw : this.bossYaw+clamp(angle,-6.5*dt,6.5*dt)
    this.monster.root.rotation.y=this.bossYaw
  }

  private ready(move:Move) { return this.elapsed>=(this.moveCooldowns.get(move)??0) }

  private beginMove(id:Move) {
    this.activeMove=this.lastMove=id
    this.moveCooldowns.set(id,this.elapsed+moves[id].cooldown)
    this.hitCount=this.shotsFired=0
    this.attackYaw=yawTo(this.m,this.p)
    this.face(this.attackYaw)
    this.setBoss('windup')
    this.callout=moves[id].label+' · '+moves[id].hint
    if(id==='spin') {
      this.spinCount=this.rage && this.doubleSpinNext ? 2 : 1
      if(this.rage) this.doubleSpinNext=!this.doubleSpinNext
      if(this.spinCount===2) this.callout='二連回転 · 2回目まで待て'
      this.fx.sound('tarunru-voice-spin',this.m)
    } else if(id==='rush') {
      this.visuals.line(this.m,this.attackYaw,rushLength,2.8)
      this.fx.sound('tarunru-voice-rush',this.m)
    } else {
      this.fx.sound('magic-charge',this.m)
    }
    if(id==='meteor') this.raiseCage()
  }

  private updateMove(id:Move,dt:number) {
    const move=moves[id]
    if(this.bossState==='windup') {
      const progress=clamp(this.bt/move.windup,0,1)
      this.windup(id,progress,dt)
      if(progress<1) return
      this.visuals.track.visible=this.visuals.spin.visible=false
      this.setBoss('attack')
      this.callout=move.label
      if(id==='meteor') this.landMeteor()
      return
    }
    if(this.bossState==='recovery') {
      this.monster.animate(id==='meteor'?'special':'idle',dt,id==='meteor'?.92+.08*clamp(this.bt/move.recovery,0,1):undefined)
      if(this.bt<move.recovery) return
      this.activeMove=undefined
      this.nextAttack=this.elapsed+(this.rage?.25:.37)
      this.callout=''
      this.setBoss('approach')
      return
    }
    const finished=id==='volley'?this.fireVolley(dt):id==='beam'?this.fireBeam(dt):
      id==='rush'?this.rush(dt):id==='spin'?this.spin(dt):this.sendShockwave(dt)
    if(!finished || this.outcome) return
    this.visuals.beam.visible=this.visuals.focus.visible=this.visuals.spin.visible=false
    this.callout='攻撃後の隙'
    this.setBoss('recovery')
  }

  private windup(id: Move, progress:number, dt:number) {
    if(id==='meteor') {
      this.monster.animate('special',dt,.52*progress)
      this.visuals.meteor.visible=true
      this.visuals.meteor.position.copy(this.center).y+=1.1+14*(1-progress**4)
      this.visuals.meteor.rotation.set(progress*3,progress*6,progress*2)
      return
    }
    if(id==='spin') {
      this.monster.animate('spinPrep',dt,progress)
      this.showSpin(this.spinCount===2?amber:violet)
      return
    }
    this.attackYaw=yawTo(this.m,this.p)
    if(id==='beam') this.attackYaw-=.18*this.sweepSide
    this.face(this.attackYaw)
    if(id==='rush') {
      this.monster.animate('special',dt,.23*progress)
      this.visuals.line(this.m,this.attackYaw,rushLength,2.8)
    } else {
      this.monster.animate('special',dt,.28+.22*progress)
      if(id==='volley') this.visuals.placeFocus(this.muzzle(),this.attackYaw,3)
      else this.visuals.line(this.m,this.attackYaw,beamLength,1.3)
    }
  }

  private muzzle() {
    this.monster.emitter('Head',this.origin)
    this.origin.y+=.10
    return this.origin.addScaledVector(forward(this.bossYaw,this.attackDirection),.53)
  }

  private fireVolley(dt:number) {
    if(this.shotsFired<volleyTimes.length && this.bt>=volleyTimes[this.shotsFired]) {
      this.face(yawTo(this.m,this.p))
      const bolt=this.bolts[this.shotsFired++]
      bolt.mesh.position.copy(this.muzzle())
      this.end.copy(this.p).y+=1.04
      bolt.velocity.subVectors(this.end,bolt.mesh.position).normalize().multiplyScalar(25)
      bolt.mesh.visible=true
      bolt.life=.94
      this.fx.sound('magic-shot',bolt.mesh.position)
    }
    this.monster.animate('special',dt,.53+.28*clamp(this.bt/.97,0,1))
    this.visuals.placeFocus(this.muzzle(),this.bossYaw,3-this.shotsFired)
    return this.bt>=.97
  }

  private updateBolts(dt:number) {
    for(const bolt of this.bolts) {
      if(bolt.life<=0) continue
      bolt.life-=dt
      const position=bolt.mesh.position
      bolt.previous.copy(position)
      position.addScaledVector(bolt.velocity,dt)
      this.probe.copy(this.p).y+=1.04
      if(pointSegmentSquared(this.probe,bolt.previous,position)<=boltRadius**2) {
        const result=this.resolvePlayerDamage({
          damage:moves.volley.damage,knockdown:false,lightReaction:{stun:.15,immunity:.14},
        },this.m,1,1,undefined,moves.volley.label)
        this.applyBinding(result)
        bolt.life=0
      }
      bolt.mesh.visible=bolt.life>0
    }
  }

  private fireBeam(dt:number) {
    const t=clamp(this.bt/beamDuration,0,1)
    this.face(this.attackYaw+this.sweepSide*.74*t)
    this.moveEntity(this.m,forward(this.bossYaw,this.attackDirection),1.9*dt,this.monster.data.radius,this.p,playerRadius)
    this.monster.animate('special',dt,.53+.2*t)
    const origin=this.muzzle()
    const beam=this.visuals.beam
    beam.visible=true
    beam.position.copy(origin)
    beam.rotation.y=this.bossYaw
    beam.scale.z=beamLength
    this.end.copy(origin).addScaledVector(forward(this.bossYaw,this.attackDirection),beamLength)
    this.probe.copy(this.p).setY(origin.y)
    if(!this.hitCount && pointSegmentSquared(this.probe,origin,this.end)<.86**2) {
      const result=this.resolvePlayerDamage({ damage:moves.beam.damage,knockdown:false,foresight:false },this.m,1,1,undefined,moves.beam.label)
      if(result) this.hitCount=1
      this.applyBinding(result)
    }
    if(this.bt<beamDuration) return false
    this.sweepSide*=-1
    return true
  }

  private applyBinding(result:false|'hit'|'guarded'|'parried') {
    if(result!=='hit' || this.outcome || this.elapsed<this.bindingsEnd+bindingProtection) return
    this.bindingsEnd=this.elapsed+bindingDuration
    this.fx.ring(this.p,.35,1.65,.55,violet)
  }

  private rush(dt:number) {
    const travel=(time:number)=>1-(1-clamp(time/rushDuration,0,1))**1.42
    this.end.copy(this.m)
    this.moveEntity(this.m,forward(this.attackYaw,this.attackDirection),rushLength*(travel(this.bt)-travel(this.bt-dt)),
      this.monster.data.radius,this.p,0)
    this.monster.animate('rush',dt)
    this.probe.copy(this.p).setY(this.end.y)
    if(!this.hitCount && pointSegmentSquared(this.probe,this.end,this.m)<1.4**2 &&
      this.damagePlayer({ damage:moves.rush.damage,knockdown:true },this.end,1,1,undefined,moves.rush.label)) this.hitCount=1
    return this.bt>=rushDuration
  }

  private spin(dt:number) {
    const index=Math.min(Math.floor(this.bt/.64),this.spinCount-1)
    const t=this.bt-.64*index
    if(t<.42) {
      this.showSpin(index===0 && this.spinCount===2?amber:violet)
      this.monster.animate('spin',dt,clamp(t/.42,0,1))
      if(t>=.09 && t<=.32 && this.hitCount<index+1 && flatDistance(this.m,this.p)<=spinRadius &&
        this.damagePlayer({ damage:moves.spin.damage,knockdown:false },this.m,1,1,undefined,moves.spin.label)) this.hitCount=index+1
    } else {
      this.visuals.spin.visible=false
      this.monster.animate('spinPrep',dt,clamp((t-.42)/.22,0,1))
      this.hitCount=Math.max(this.hitCount,index+1)
    }
    return this.bt>=(this.spinCount-1)*.64+.48
  }

  private showSpin(color:number) {
    const ring=this.visuals.spin
    ring.visible=true
    ring.position.copy(this.m).y+=.057
    ring.scale.set(spinRadius,1,spinRadius)
    ring.material.color.setHex(color)
  }

  private raiseCage() {
    this.center.copy(this.p)
    this.cageBroken=this.waveHit=false
    // Keep a usable escape direction even when the cage is cast at the edge.
    const facing=this.playerYaw
    let exit=facing
    for(let i=0;i<16;i++) {
      const offset=(i%2===0?-1:1)*Math.ceil(i/2)*Math.PI/8
      const yaw=facing+offset
      this.end.copy(this.center).addScaledVector(forward(yaw,this.attackDirection),cageRadius+.96)
      if(this.arena.blocksGround(this.end.x,this.end.z,playerRadius) || flatDistance(this.end,this.m)<1.7) continue
      exit=yaw
      break
    }
    this.seam.copy(this.center).addScaledVector(forward(exit,this.attackDirection),cageRadius-.3).y+=1.05
    this.visuals.showCage(this.center,exit)
  }

  protected override moveEntity(pos:Vector3,motion:Vector3,distance:number,radius:number,target:Vector3,targetRadius:number) {
    const before=pos===this.p && this.activeMove==='meteor' && this.bossState==='windup' ? flatDistance(pos,this.center) : Infinity
    super.moveEntity(pos,motion,distance,radius,target,targetRadius)
    const wall=cageRadius-radius
    if(before>cageRadius || flatDistance(pos,this.center)<=wall) return
    const yaw=yawTo(this.center,pos)
    const opening=cageOpening-.12
    if(this.cageBroken && Math.abs(wrap(yaw-this.visuals.cage.rotation.y))<=opening) return
    pos.copy(this.center).addScaledVector(forward(yaw,this.probe),wall)
    this.arena.resolve(pos,radius)
  }

  protected override strikeSecondary(damage:number, volume?:HitVolume, _area?:boolean, _hits?:Set<object>, _label?:string, context?:SecondaryStrike) {
    const seam=this.extraAttackTarget
    if(!seam || damage<=0 || flatDistance(this.center,this.p)>cageRadius) return 0
    const facing=Math.abs(wrap(yawTo(this.p,seam)-this.playerYaw))<.85
    const contacted=volume ? volume(seam,.88)<=1 : this.strikeDistanceSquared(seam)<=.88**2
    const melee=!volume || (this.pursued.reaper && this.playerState==='swing' && !context?.target)
    if(!contacted && !(melee && facing && flatDistance(this.p,seam)<=1.9)) return 0
    this.cageBroken=true
    this.visuals.weakSide.visible=this.visuals.seam.visible=false
    this.callout='継ぎ目が壊れた · 光る壁の外へ'
    this.fx.sound('magic-hit',seam)
    this.fx.burst(seam,amber,true,.68)
    return 1
  }

  private landMeteor() {
    this.visuals.cage.visible=this.visuals.impact.visible=this.visuals.meteor.visible=false
    this.fx.sound('earth-slam',this.center)
    this.fx.burst(this.center,violet,true,1.75)
    this.fx.ring(this.center,.25,impactRadius+.65,.30,amber)
    this.fx.shake=Math.max(this.fx.shake,.28)
    if(flatDistance(this.p,this.center)<=impactRadius) {
      const source=flatDistance(this.p,this.center)>.02 ? this.center :
        this.end.copy(this.center).addScaledVector(forward(this.playerYaw,this.attackDirection),.02)
      this.resolvePlayerDamage({ damage:moves.meteor.damage,knockdown:false,lightReaction:{stun:.24,immunity:.36} },
        source,1,1,undefined,moves.meteor.label)
    }
  }

  private sendShockwave(dt:number) {
    this.monster.animate('special',dt,.73+.16*clamp(this.bt/1.5,0,1))
    if(this.bt<shockwave.delay) return false
    const age=this.bt-shockwave.delay
    const duration=shockwave.range/shockwave.speed
    if(age<dt) {
      this.fx.sound('shockwave',this.center)
      this.fx.ring(this.center,.3,shockwave.range,duration,pale,.95)
      this.callout='星牢落とし · 着地衝撃波に備えてガード'
    }
    const distance=flatDistance(this.p,this.center)
    const wave=.3+(shockwave.range-.3)*clamp(age/duration,0,1)
    if(!this.waveHit && Math.abs(distance-wave)<.68) {
      const source=distance>.02?this.center:this.end.copy(this.center).addScaledVector(forward(this.playerYaw,this.attackDirection),.02)
      this.waveHit=this.damagePlayer({ damage:shockwave.damage,knockdown:false },source,1,1,undefined,'隕石の衝撃波')
    }
    return age>=duration
  }
}
