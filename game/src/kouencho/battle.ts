import { Vector3 } from 'three'
import { Battle } from '../battle'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import type { HunterModel } from '../hunter'
import type { BattleInput, BossState } from '../battle'
import { clamp, damp, flatDistance, forward, pointSegmentSquared, smooth, wrap, yawTo } from '../math'
import type { MonsterModel } from '../monster-model'
import type { Arena } from '../world'
import {
  breathHalfAngle, diveHalfWidth, featherRadius, fireAttacks, fireColor, fireWave,
  kouenchoVoices, normalAttacks, ragePower, weights, isEnen, mr4Enen, mr4EnenDamage, type EnenContact, type FireAttack,
} from './config'
import { KouenchoVisuals, progressOf } from './visuals'
import { birdGateExit, birdTrial, BirdTrialRig, BirdTrialTells, insideBirdGate, type BirdTrialBeat } from './evade-trial'

import {GroundWarning} from '../raven/visuals'

const flightLift=.72
const recoveryLift=.25
const diveSpeed=15
const shotSpeed=8.2
const twentyDegrees=Math.PI/9
const wingClearance=.20
const outerFlame={start:3, end:6.375, halfWidth:.425}
const spinReach=outerFlame.end+outerFlame.halfWidth

export class KouenchoBattle extends Battle {
  readonly visuals: KouenchoVisuals
  private readonly enen:boolean
  private readonly scorch:GroundWarning
  private scorchOrigin=new Vector3()
  private scorchEnd=-100
  private scorchHit=false
  private featherStart=-99
  private centerShotAt=Infinity
  private centerYaw=0
  private sweepSign=1
  private sweepStart=0
  private secondPulse=false
  private speedRead=new Vector3()
  private rollHabit=0
  private sawRoll=false
  private sideways=0
  private outerHit=false
  private followDepth=0
  private current?: FireAttack | 'ultimate' | 'gate'
  private readonly trialRig?:BirdTrialRig
  private readonly trialTells?:BirdTrialTells
  private gateReady=7.5
  private readonly gateOrigin=new Vector3()
  private readonly gateWingEnd=new Vector3()
  private waveLead=false
  private last?: FireAttack
  private streak=0
  private nextDecision=0
  private ultimates=0
  private normalSinceWave=true
  private waveResolved=false
  private waveRadius=0
  private waveRange=0
  private waveStart=new Vector3()
  private previousPlayer=new Vector3()
  private heading=0
  private diveOrigin=new Vector3()
  private diveRange=0
  private locked=false
  private contacted=false
  private lift=flightLift
  private deathLift=0
  private readonly fireDirection=new Vector3()
  private readonly ground=new Vector3()
  private readonly aimOrigin=new Vector3()
  private readonly previous=new Vector3()
  private readonly aimWingL=new Vector3()
  private readonly aimWingR=new Vector3()
  private readonly muzzle=new Vector3()
  private readonly sparkEnd=new Vector3()
  private readonly playerCenter=new Vector3()
  private readonly testPosition=new Vector3()

  constructor(monster: MonsterModel,hunter: HunterModel,arena: Arena,fx: Effects,weapon: WeaponData) {
    super(monster,hunter,arena,fx,weapon)
    this.enen=isEnen(monster.data)
    this.visuals=new KouenchoVisuals(arena.height,arena.radius,this.enen)
    if(monster.data.id==='kouencho'&&monster.data.soloImpactTuned){
      this.trialRig=new BirdTrialRig(monster.root)
      this.trialTells=new BirdTrialTells(arena,this.visuals.root)
    }
    this.scorch=new GroundWarning(arena.height)
    this.visuals.root.add(this.scorch.mesh)
    this.reset()
  }

  override get defeatDuration() { return 1.65 }

  override reset() {
    this.trialRig?.restore()
    super.reset()
    if(!this.visuals) return
    this.trialTells?.clear()
    this.gateReady=7.5
    this.waveLead=false
    this.scorch.hide()
    this.scorchEnd=-100
    this.followDepth=this.sideways=0
    this.rollHabit=0; this.sawRoll=false
    this.speedRead.set(0,0,0)
    this.featherStart=-99
    this.centerShotAt=Infinity
    this.current=this.last=undefined
    this.streak=this.ultimates=0
    this.nextDecision=1.35
    this.normalSinceWave=true
    this.waveResolved=this.locked=this.contacted=false
    this.lift=flightLift
    this.monster.setFlightOffset(this.lift)
    this.monster.setEmberGlow(0)
    this.monster.animate('idle',0)
    this.visuals.clear()
  }

  protected override setBoss(state:BossState) {
    const firstDefeat=state==='defeat'&&this.bossState!=='defeat'
    super.setBoss(state)
    // The lethal hit also uses this path when this bird is a summoned opponent.
    if(firstDefeat){
      this.deathLift=this.lift
      this.fx.sound(kouenchoVoices.defeat,this.m)
    }
  }

  override update(dt: number,input: BattleInput,viewYaw: number) {
    this.previousPlayer.copy(this.p)
    if(this.outcome)this.trialRig?.restore()
    if(this.outcome==='victory') {
      const time=this.outcomeTime+dt
      const fall=smooth(time/1.30)
      // The rolling body lowers the wing tips during the death clip.
      const clearance=.16+.37*progressOf(time,1.30)
      const initialHeight=Math.max(this.deathLift,.16)
      this.monster.setFlightOffset(clearance+(initialHeight-.16)*(1-fall))
    }
    const wasOver=!!this.outcome
    super.update(dt,input,viewYaw)
    if(!wasOver && this.outcome) {
      this.visuals.clear()
      this.trialTells?.clear()
      this.trialRig?.restore()
      this.scorch.hide()
      this.current=undefined
      this.monster.setEmberGlow(0)
      if(this.outcome==='victory') {
        this.fx.burst(this.monster.emitter('Body',this.muzzle),fireColor,true,.65)
      }
    }
  }

  protected override bossPartDamage(_part:MonsterModel['parts'][number],damage:number) {
    if(this.monster.data.id!==mr4Enen.id)return damage
    const scale=this.pursued.tachi ? 1.04 : this.pursued.naganotama ? .76 : this.pursued.sniper ? 1.19 : this.pursued.mimic ? 1.20 :
      this.pursued.prankster ? 1.08 : this.pursued.reaper ? 1.72 : this.pursued.flare ? 1.21 : .93
    return Math.round(damage*scale)
  }

  protected override sniperQuestDistanceScale(distance:number) {
    const normal=super.sniperQuestDistanceScale(distance)
    return this.monster.data.id===mr4Enen.id&&distance<6?Math.max(.47,normal):normal
  }

  protected override canInterruptBoss() {
    return !this.current && this.bossState!=='rage'
  }

  private pose(dt: number,lift: number,motion: Parameters<MonsterModel['animate']>[0],progress?: number,beat?:BirdTrialBeat,beatProgress=progress??0) {
    this.lift+=(lift-this.lift)*damp(7,dt)
    this.monster.setFlightOffset(this.lift)
    this.trialRig?.restore()
    this.monster.animate(motion,dt,progress,beat&&this.trialRig?()=>this.trialRig!.apply(beat,beatProgress,this.elapsed):undefined)
  }

  protected override updateBoss(dt: number) {
    this.visuals.startFrame(this.elapsed)
    if(this.enen && dt>0) {
      this.ground.copy(this.p).sub(this.previousPlayer).multiplyScalar(1/dt).clampLength(0,7)
      this.speedRead.lerp(this.ground,damp(4,dt))
      const angle=yawTo(this.m,this.p)
      const side=this.speedRead.x*Math.cos(angle)-this.speedRead.z*Math.sin(angle)
      this.sideways+=(side-this.sideways)*damp(.65,dt)
      this.rollHabit*=Math.exp(-dt/8)
      const rolling=this.playerState==='dodge'
      if(rolling && !this.sawRoll) {
        const rollSide=this.dodgeDirection.x*Math.cos(angle)-this.dodgeDirection.z*Math.sin(angle)
        this.rollHabit=clamp(this.rollHabit+rollSide,-3,3)
      }
      this.sawRoll=rolling
      this.updateScorch()
      this.updateFallingFeathers()
      if(this.elapsed>=this.centerShotAt) {
        this.launchShots(true)
        this.centerShotAt=Infinity
      }
      this.monster.setEmberGlow(this.rage?.95:.72)
      this.bodyFire(13,.51,.24)
      this.wingFire(9,.31,.22,.77)
    }
    if(this.current==='ultimate') this.ultimate(dt)
    else if(this.current==='gate') this.runGate(dt)
    else if(this.current) this.runAttack(dt,this.current)
    else this.hover(dt)
    if(!this.outcome) this.flyShots(dt)
    if(!this.outcome && this.rage && this.current!=='ultimate') this.bodyFire(9,.36,.13)
    if(this.enen && !this.outcome) this.visuals.overflow(this.monster.emitter('FireWingL',this.aimWingL),
      this.monster.emitter('FireWingR',this.aimWingR),this.monster.emitter('Body',this.muzzle),this.elapsed,this.rage)
    this.visuals.endFrame()
  }

  private hover(dt: number) {
    if(this.bossState==='rage') {
      const progress=progressOf(this.bt,this.monster.duration('enrage'))
      this.pose(dt,flightLift,'enrage',progress)
      this.monster.setEmberGlow(.42*progress)
      if(progress>=1) {
        this.callout=''
        this.setBoss('idle')
      }
      return
    }
    if(this.bossState==='hit') {
      const progress=progressOf(this.bt,this.monster.duration('hit'))
      this.pose(dt,flightLift,'hit',progress)
      if(progress>=1) this.setBoss('idle')
      return
    }
    if(this.mayStartAttack && !this.rage && this.bossHp<=this.monster.data.hp*this.monster.data.rage.hpRatio) {
      this.rage=true
      this.setBoss('rage')
      this.callout='怒り · 翼が燃え上がった'
      return
    }
    const waveThreshold=fireWave.thresholds[this.ultimates]
    if(this.mayStartAttack && waveThreshold!==undefined && this.elapsed>=this.nextDecision && this.normalSinceWave &&
      this.bossHp<=this.monster.data.hp*waveThreshold) {
      this.start('ultimate')
      return
    }

    const face=yawTo(this.m,this.p)
    const offset=wrap(face-this.bossYaw)
    const {speed,radius,rage,ai}=this.monster.data
    this.bossYaw+=clamp(offset,-ai.turnSpeed*dt,ai.turnSpeed*dt)
    this.monster.root.rotation.y=this.bossYaw
    const distance=flatDistance(this.m,this.p)
    if(this.mayStartAttack && this.elapsed>=this.nextDecision && Math.abs(offset)<.65) {
      if(this.trialRig&&this.elapsed>=this.gateReady&&this.last&&distance>=1.85&&distance<=4.8&&
        birdGateExit(this.arena,this.m,face,this.p,5.4)){
        this.startGate()
        return
      }
      const attack=this.chooseFireAttack(distance)
      if(attack) {
        this.start(attack)
        return
      }
    }
    if(distance>2.65 && Math.abs(offset)<1.0) {
      if(this.bossState!=='approach') this.setBoss('approach')
      this.moveEntity(this.m,forward(this.bossYaw,this.fireDirection),dt*speed*(this.rage?rage.speed:1),radius+wingClearance,this.p,.44)
      this.pose(dt,flightLift+.07*Math.sin(this.elapsed*6),'walk')
    } else {
      if(this.bossState!=='idle') this.setBoss('idle')
      this.pose(dt,flightLift+.09*Math.sin(this.elapsed*5.4),'idle')
    }
  }

  private chooseFireAttack(distance: number) {
    const row=weights[distance<=3.2?0:distance<=8?1:2]
    const eligible=normalAttacks.map((id,index)=>{
      const range=fireAttacks[id].range
      // Allow a small entry margin for close attacks while the monster is turning.
      const inRange=distance<=(id==='spin'?range+.14:range) && (id!=='dive' || distance>=2.25)
      if(!inRange || (id===this.last && this.streak>=2)) return 0
      if(!this.enen) return row[index]
      const lateral=Math.min(1,Math.abs(this.sideways+this.rollHabit)/2)
      const falling=this.visuals.marks.some(mark=>mark.armed)
      if(falling && (id==='feathers' || !this.hasFeatherExit(id))) return 0
      if(id==='breath' && this.last==='feathers' && this.followDepth===1) {
        // A close wall can erase the open side of the sweep.
        if(this.arena.blocksGround(this.p.x,this.p.z,5)) return 0
        return row[index]*(2.4+lateral)
      }
      if(id==='dive') return row[index]*(this.speedRead.dot(this.ground.copy(this.p).sub(this.m).normalize())>1?1.7:1)
      if(id==='shot'||id==='feathers') return row[index]*(1+lateral)
      return row[index]
    })
    let roll=Math.random()*eligible.reduce<number>((sum,weight)=>sum+weight,0)
    for(let i=0;i<eligible.length;i++) {
      roll-=eligible[i]
      if(roll<0) return normalAttacks[i]
    }
  }

  private hasFeatherExit(id:FireAttack) {
    const aim=yawTo(this.m,this.p), range=fireAttacks[id].range
    for(let step=0;step<16;step++) {
      const yaw=step*Math.PI/8
      const x=this.p.x+3.6*Math.sin(yaw),z=this.p.z+3.6*Math.cos(yaw)
      if(this.arena.blocksGround(x,z,.55)) continue
      if(this.visuals.marks.some(mark=>mark.armed && Math.hypot(x-mark.center.x,z-mark.center.z)<featherRadius+.6)) continue
      const dist=Math.hypot(x-this.m.x,z-this.m.z)
      const angle=Math.abs(wrap(Math.atan2(x-this.m.x,z-this.m.z)-aim))
      if(id==='spin' ? dist>spinReach+.45 : dist>range+1 || (id==='breath'?angle>1.45:angle>.68)) return true
    }
    return false
  }

  private start(id: FireAttack | 'ultimate') {
    this.current=id
    this.outerHit=this.secondPulse=false
    this.sweepSign=this.sideways+this.rollHabit<0?-1:1
    if(id!=='feathers') this.fx.sound(kouenchoVoices[id],this.m)
    this.heading=yawTo(this.m,this.p)
    this.bossYaw=this.heading
    this.monster.root.rotation.y=this.heading
    this.contacted=this.locked=false
    this.setBoss('windup')
    if(id==='ultimate') {
      this.ultimates++
      this.normalSinceWave=this.waveResolved=this.waveLead=false
      this.waveRadius=0
      this.callout=this.trialRig?'全域炎輪 · 輪が足元に来たら回避':this.ultimates===1?'炎の波に合わせて回避！':(this.enen?'全域炎輪 · 二波に備えろ':'全域炎輪')
    } else {
      this.streak=id===this.last?this.streak+1:1
      this.last=id
      const {label,hint}=fireAttacks[id]
      const clue=this.enen?{shot:'中央弾が遅れて来る',spin:'翼の後に外周が燃える',dive:'火線の横へ',feathers:'火羽の点灯順を見ろ',breath:'首が払う側から離れろ'}[id]:hint
      this.callout=label+' · '+clue
    }
  }

  private runAttack(dt: number,id: FireAttack) {
    const move=fireAttacks[id]
    const tempo=(this.rage?this.monster.data.rage.tempo:1)*(this.enen?1.26:1)
    // The feather countdown stays 1.5 seconds in anger so players have the same reaction window.
    const active=this.enen?(id==='spin'?.88:id==='feathers'?.26:move.active/tempo):move.active/(id==='feathers'||id==='breath'?1:tempo)
    const windup=this.trialRig&&id==='dive'?move.windup:move.windup/tempo
    const duration=this.monster.duration(move.motion)
    const windupFraction=move.windup/duration
    if(this.bossState==='windup') {
      const progress=progressOf(this.bt,windup)
      if(!this.locked) {
        const aim=this.enen && id==='dive'?this.ground.copy(this.p).addScaledVector(this.speedRead,.24):this.p
        this.heading+=clamp(wrap(yawTo(this.m,aim)-this.heading),-2.6*dt,2.6*dt)
        this.bossYaw=this.heading
        this.monster.root.rotation.y=this.heading
      }
      if(id==='dive') this.prepareDive(progress,dt)
      else if(id==='breath' && progress>=.45 && !this.locked) {
        this.locked=true
        if(this.enen) {
          this.sweepStart=this.heading-this.sweepSign*.37
          this.heading=this.sweepStart
        }
      }
      this.pose(dt,move.lift,move.motion,windupFraction*progress,id==='dive'?'diveTell':undefined,progress)
      this.tell(id,progress)
      if(progress<1) return
      this.setBoss('attack')
      if(id==='shot') this.launchShots()
      if(id==='feathers') { this.fx.sound('feather-volley',this.m); this.armFeathers() }
      if(id==='breath') { this.breathOrigin(); this.fx.sound('breath-fire',this.muzzle) }
      if(id==='spin' || id==='dive') this.fx.sound(id==='spin'?'beast-spin':'wing-dive',this.m)
    }

    if(this.bossState==='attack') {
      const progress=progressOf(this.bt,active)
      this.pose(dt,id==='dive'?.26:move.lift,move.motion,windupFraction+(1-windupFraction)*progress,id==='dive'?'diveRush':undefined,progress)
      this.execute(id,progress)
      if(progress>=1) this.recover()
      return
    }

    const recovery=this.monster.data.id===mr4Enen.id?(id==='feathers'?.28:.82):this.enen?(id==='feathers'?.18:.68):1
    const rest=this.trialRig&&id==='dive'?birdTrial.diveRecover:move.recovery*recovery
    this.pose(dt,id==='dive'?.18:recoveryLift,'kouenchoRecovery',this.trialRig&&id==='dive'?progressOf(this.bt,rest):undefined,
      id==='dive'?'diveRest':undefined,progressOf(this.bt,rest))
    if(this.bt>=rest) {
      this.normalSinceWave=true
      this.finish()
    }
  }

  private prepareDive(progress: number,dt: number) {
    if(this.locked) return
    if(progress<(this.enen?.56:this.trialRig?birdTrial.diveLock:.42)) {
      this.moveEntity(this.m,forward(this.heading+Math.PI,this.fireDirection),2.65*dt,this.monster.data.radius+wingClearance,this.p,.44)
      return
    }
    this.locked=true
    if(this.trialRig){this.fx.sound('shield-on',this.m,.50);this.callout='火翼急襲 · 狙い固定、帯の横へ'}
    this.diveOrigin.copy(this.m)
    this.diveRange=0
    forward(this.heading,this.fireDirection)
    const range=Math.min(fireAttacks.dive.range,Math.max(4,flatDistance(this.m,this.p)+1))
    for(let distance=.25;distance<=range;distance+=.25) {
      this.ground.copy(this.m).addScaledVector(this.fireDirection,distance)
      this.testPosition.copy(this.ground)
      this.arena.resolve(this.testPosition,this.monster.data.radius+wingClearance)
      if(flatDistance(this.ground,this.testPosition)>.02) break
      this.diveRange=distance
    }
  }

  private tell(id: FireAttack,progress: number) {
    const warning=this.visuals.warning
    if(id==='spin') {
      if(this.enen) this.scorch.sector(this.m,0,spinReach,Math.PI,progress*.6,outerFlame.start-outerFlame.halfWidth,0xff7d32)
      warning.sector(this.m,0,fireAttacks.spin.range,Math.PI,progress,0,fireColor)
      this.wingFire(3,.11,.10)
    } else if(id==='dive') {
      if(this.locked && this.diveRange>0){
        warning.lane(this.diveOrigin,this.heading,this.diveRange,diveHalfWidth*2,progress,fireColor)
        this.trialTells?.lane(this.diveOrigin,this.heading,this.diveRange,diveHalfWidth*2,progress)
      }
      this.wingFire(5,.23,.17+progress*.08)
    } else if(id==='shot') {
      const muzzle=this.monster.emitter('FireMuzzle',this.muzzle)
      this.sparkEnd.copy(muzzle).y+=.37
      this.visuals.droplets(muzzle,this.sparkEnd,this.elapsed,9,.28*progress,.27*progress)
    } else if(id==='breath') {
      this.breathOrigin()
      const sweeping=this.enen && this.locked
      warning.sector(this.aimOrigin,this.heading+(sweeping?this.sweepSign*.575:0),fireAttacks.breath.range,breathHalfAngle+(sweeping?.575:0),progress,0,fireColor)
      this.sparkEnd.copy(this.muzzle).y+=.38
      this.visuals.droplets(this.muzzle,this.sparkEnd,this.elapsed,8,.25*progress,.22*progress)
    } else this.wingFire(6,.25,.19)
  }

  private execute(id: FireAttack,progress: number) {
    if(id==='dive') {
      const distance=Math.min(this.diveRange,this.bt*diveSpeed*(this.enen?1.26:1))
      this.previous.set(this.m.x,0,this.m.z)
      this.m.copy(this.diveOrigin).addScaledVector(forward(this.heading,this.fireDirection),distance)
      this.arena.resolve(this.m,this.monster.data.radius+wingClearance)
      this.ground.set(this.m.x,0,this.m.z)
      this.playerCenter.set(this.p.x,0,this.p.z)
      const along=(this.p.x-this.diveOrigin.x)*this.fireDirection.x+(this.p.z-this.diveOrigin.z)*this.fireDirection.z
      const insideShownRoute=!this.trialRig||(along>=0&&along<=this.diveRange)
      if(this.diveRange>0 && !this.contacted && insideShownRoute &&
        pointSegmentSquared(this.playerCenter,this.previous,this.ground)<=diveHalfWidth**2) {
        this.contacted=true
        if(this.trialRig)this.trialHit(birdTrial.diveDamage,this.previous,false,'火翼急襲')
        else this.hurt(fireAttacks.dive.damage,this.previous,false,true,'dive')
      }
      if(this.enen) this.visuals.fire?.trail(this.diveOrigin,this.heading,distance,0)
      this.wingFire(14,.30,.25,1.55)
      if(distance>=this.diveRange && progress<1) this.recover()
    } else if(id==='spin') {
      if(this.enen && progress>.47) {
        const radius=outerFlame.start+(outerFlame.end-outerFlame.start)*progressOf(progress-.47,.53)
        this.visuals.fire?.ring(this.m,radius,progress)
        this.visuals.warning.sector(this.m,0,radius+outerFlame.halfWidth,Math.PI,.8,radius-outerFlame.halfWidth,0xf23816)
        const distance=flatDistance(this.p,this.m)
        if(!this.outerHit && Math.abs(distance-radius)<=outerFlame.halfWidth) {
          this.outerHit=true
          this.hurt(12,this.m,false,true,'outer')
        }
        return
      }
      this.visuals.warning.sector(this.m,0,fireAttacks.spin.range,Math.PI,.48,0,fireColor)
      this.wingFire(13,.26,.24,.62)
      if(!this.contacted && flatDistance(this.m,this.p)<=fireAttacks.spin.range) {
        this.contacted=true
        this.hurt(fireAttacks.spin.damage,this.m,false,true,'spin')
      }
    } else if(id==='feathers') { if(!this.enen) this.dropFeathers(progress) }
    else if(id==='breath') {
      if(this.enen) {
        this.heading=this.sweepStart+this.sweepSign*1.15*smooth(progress)
        this.monster.root.rotation.y=this.bossYaw=this.heading
      }
      const move=fireAttacks.breath
      const muzzle=this.monster.emitter('FireMuzzle',this.muzzle)
      this.visuals.showBreath(muzzle,this.aimOrigin,this.heading,move.range,this.elapsed)
      const distance=flatDistance(this.aimOrigin,this.p)
      if(!this.contacted && distance<=move.range &&
        (distance<.18 || Math.abs(wrap(yawTo(this.aimOrigin,this.p)-this.heading))<=breathHalfAngle)) {
        this.contacted=this.hurt(move.damage,this.aimOrigin,false,true,'breath')
      }
    }
  }

  private breathOrigin() {
    this.monster.emitter('FireMuzzle',this.muzzle)
    this.aimOrigin.copy(this.muzzle)
    this.aimOrigin.y=this.arena.height(this.aimOrigin.x,this.aimOrigin.z)
  }

  private launchShots(centerOnly=false) {
    const muzzle=this.monster.emitter('FireMuzzle',this.muzzle)
    const secondsToTarget=Math.max(.14,flatDistance(muzzle,this.p)/shotSpeed)
    const dropRate=Math.max(2.8,(muzzle.y-this.p.y-.82)/secondsToTarget)
    this.visuals.shots.forEach((shot,index)=>{
      if(this.enen && (index===1)!==centerOnly) return
      const yaw=centerOnly?this.centerYaw:this.heading+(index-1)*twentyDegrees
      shot.position.copy(muzzle)
      shot.velocity.copy(forward(yaw,this.fireDirection)).multiplyScalar(shotSpeed)
      shot.age=0
      shot.dropRate=dropRate
      shot.active=true
      shot.show(yaw)
    })
    if(this.enen && !centerOnly) {
      this.centerYaw=yawTo(muzzle,this.ground.copy(this.p).addScaledVector(this.speedRead,.44))
      this.centerShotAt=this.elapsed+.35
    }
    this.fx.burst(muzzle,0xffab33,false,.33)
    this.fx.sound('flame-shot',muzzle)
  }

  private flyShots(dt: number) {
    const shots=this.visuals.shots
    const range=fireAttacks.shot.range
    for(const shot of shots) {
      if(!shot.active) continue
      shot.from.copy(shot.position)
      shot.age+=dt
      shot.position.addScaledVector(shot.velocity,dt)
      const floor=this.arena.height(shot.position.x,shot.position.z)
      shot.position.y=Math.max(floor+.72,shot.position.y-shot.dropRate*dt)
      this.playerCenter.copy(this.p).y+=.92
      if(shot.age*shotSpeed>range || (this.enen?Math.max(Math.abs(shot.position.x),Math.abs(shot.position.z)):Math.hypot(shot.position.x,shot.position.z))>this.arena.radius) shot.active=false
      else if(pointSegmentSquared(this.playerCenter,shot.from,shot.position)<=.58**2) {
        this.hurt(fireAttacks.shot.damage,shot.from,false,true,'shot')
        this.fx.burst(shot.position,0xffa035,false,.26)
        shot.active=false
      }
      shot.show(Math.atan2(shot.velocity.x,shot.velocity.z))
    }
  }

  private updateScorch() {
    const age=this.elapsed-this.scorchEnd+1.2
    this.visuals.fire?.trail(this.scorchOrigin,this.headingOfTrail,this.scorchRange,age)
    if(this.elapsed>=this.scorchEnd) { this.scorch.hide();return }
    this.scorch.lane(this.scorchOrigin,this.headingOfTrail,this.scorchRange,1.7,.28,0xea3518)
    const end=this.ground.copy(this.scorchOrigin).addScaledVector(forward(this.headingOfTrail,this.fireDirection),this.scorchRange)
    this.playerCenter.copy(this.p);this.playerCenter.y=end.y=this.scorchOrigin.y
    if(!this.scorchHit && pointSegmentSquared(this.playerCenter,this.scorchOrigin,end)<.85**2) {
      this.scorchHit=true
      this.hurt(10,this.scorchOrigin,false,true,'scorch')
    }
  }
  private headingOfTrail=0
  private scorchRange=0
  private updateFallingFeathers() {
    for(const [i,mark] of this.visuals.marks.entries()) {
      if(!mark.armed) continue
      const progress=progressOf(this.elapsed-this.featherStart,1.1+.28*i)
      if(progress<1) this.visuals.featherAt(i,progress,featherRadius)
      else {
        mark.armed=false; mark.warning.hide();mark.feather.visible=false
        this.fx.ring(mark.center,.3,featherRadius,.35,0xff5a23)
        this.fx.burst(mark.center,fireColor,true,.56)
        this.visuals.fire?.impact(mark.center.x,mark.center.z)
        this.fx.sound('thorn-explode',mark.center,.8)
        if(flatDistance(mark.center,this.p)<=featherRadius) this.hurt(12,mark.center,false,true,'feathers')
      }
    }
  }
  private armFeathers() {
    const marks=this.visuals.marks
    const angle=yawTo(this.m,this.p)
    this.featherStart=this.elapsed
    marks[0].center.copy(this.p)
    for(let i=0;i<marks.length;i++) {
      const mark=marks[i]
      if(i>0) {
        // Near the coast, rotate each offset until it fits without crossing another mark.
        const run=this.speedRead.lengthSq()>1?Math.atan2(this.speedRead.x,this.speedRead.z):angle
        const preferred=this.enen?run+(i===1?0:this.sweepSign*1.35):angle+(i===1?1:-1)*Math.PI*.56
        for(let step=0;step<12;step++) {
          mark.center.copy(this.p).addScaledVector(forward(preferred+step*Math.PI/6,this.fireDirection),3.28)
          if((this.enen?!this.arena.blocksGround(mark.center.x,mark.center.z,featherRadius):Math.hypot(mark.center.x,mark.center.z)<this.arena.radius-.10) &&
            marks.slice(0,i).every(other=>flatDistance(mark.center,other.center)>=2*featherRadius+.04)) break
        }
      }
      mark.center.y=this.arena.height(mark.center.x,mark.center.z)
      this.monster.emitter(i===2?'FireWingR':'FireWingL',mark.from)
      mark.armed=true
    }
  }

  private dropFeathers(progress: number) {
    for(const [index,mark] of this.visuals.marks.entries()) {
      if(!mark.armed) continue
      if(progress<1) {
        this.visuals.featherAt(index,progress,featherRadius)
        this.sparkEnd.copy(mark.feather.position).y+=.23
        this.visuals.droplets(mark.feather.position,this.sparkEnd,this.elapsed,5,.16,.14,index*.21)
      } else {
        mark.armed=false
        this.fx.ring(mark.center,.42,featherRadius,.33,0xffa434)
        this.fx.burst(mark.center,fireColor,true,.56)
        this.fx.sound('thorn-explode',mark.center,.83)
        if(flatDistance(mark.center,this.p)<=featherRadius) this.hurt(fireAttacks.feathers.damage,mark.center)
      }
    }
  }

  private ultimate(dt: number) {
    if(this.bossState==='windup') {
      const progress=progressOf(this.bt,this.enen?2.3:fireWave.windup)
      this.pose(dt,.96,'ultimateCharge',progress,'waveTell',progress)
      const heat=progressOf(this.bt-.5,2.5)
      if(heat>0) {
        this.monster.setEmberGlow(.40+.60*heat)
        this.bodyFire(20,.68,.18+.22*heat)
        this.wingFire(5,.36,this.enen && this.ultimates===2?.24+.21*Math.max(0,Math.cos(progress*Math.PI*4)):.22)
        this.visuals.warning.sector(this.m,0,2.35,Math.PI,heat,1.95,fireColor)
        this.trialTells?.wave(this.m,2.35,.4+.6*heat)
        if(this.trialRig&&heat>.80&&!this.waveLead){this.waveLead=true;this.fx.sound('shield-on',this.m,.54)}

      }
      if(progress>=1) this.setBoss('attack')
      return
    }
    if(this.bossState==='attack') {
      const travel=this.enen?1.65:fireWave.travel
      const time=this.bt-(this.enen?.62:fireWave.spin)-(this.secondPulse?travel+.12:0)
      const spin=progressOf(this.bt,fireWave.spin)
      this.pose(dt,.96,'special',spin,'waveStrike',spin)
      if(time<0) {
        this.bodyFire(23,.86,.31)
        this.wingFire(9,.40,.26)
        return
      }
      if(!this.locked) {
        this.locked=true
        this.monster.setEmberGlow(this.rage?.42:.10)
        this.waveStart.copy(this.m)
        this.waveRange=Math.hypot(this.m.x,this.m.z)+(this.enen?this.arena.radius*Math.SQRT2+1:this.arena.radius+fireWave.halfWidth)
        this.fx.burst(this.waveStart,0xffa32a,true,1.25)
        this.fx.sound('fire-wave',this.waveStart)
        this.visuals.warning.hide()
      }
      const radius=this.waveRange*progressOf(time,travel)
      this.visuals.waveAt(this.waveStart,radius,this.elapsed,this.pulseWidth())
      if(radius>.12)this.trialTells?.wave(this.waveStart,radius,1)
      this.checkWave(radius)
      this.waveRadius=radius
      if(time>=travel) {
        if(this.enen && this.ultimates===2 && !this.secondPulse) {
          this.secondPulse=true; this.waveResolved=this.locked=false;this.waveRadius=0
          this.visuals.hideAttack()
        } else this.recover()
      }
      return
    }
    const recovery=this.enen?3.5:fireWave.recovery
    const r=progressOf(this.bt,recovery)
    this.pose(dt,recoveryLift,'kouenchoRecovery',this.trialRig?r:undefined,'waveRest',r)
    if(this.bt>=recovery) this.finish()
  }

  private pulseWidth() { return this.enen?(this.ultimates===2 && !this.secondPulse?.30:.67):fireWave.halfWidth }

  private checkWave(radius: number) {
    if(this.waveResolved) return
    // Subtract the radius at both ends of the fixed step. Sweeping that signed
    // separation prevents a fast ring from tunnelling through a moving hunter.
    const before=flatDistance(this.previousPlayer,this.waveStart)-this.waveRadius
    const after=flatDistance(this.p,this.waveStart)-radius
    if(Math.min(before,after)>this.pulseWidth() || Math.max(before,after)<-this.pulseWidth()) return
    this.waveResolved=true
    if(this.trialRig)this.trialHit(birdTrial.waveDamage,this.waveStart,true,'全域炎輪')
    else this.hurt(fireWave.damage,this.waveStart,true,false,'ultimate')
  }

  private trialHit(damage:number,source:Vector3,unblockable:boolean,label:string){
    if(this.outcome)return false
    return this.damagePlayer({damage,knockdown:false,unblockable,foresight:!unblockable,soloImpact:'fixed'},
      source,1,1,undefined,label)
  }

  private startGate(){
    this.gateReady=this.elapsed+birdTrial.gateCooldown
    this.current='gate'
    this.gateOrigin.copy(this.m)
    this.heading=this.bossYaw=yawTo(this.m,this.p)
    this.contacted=this.locked=false
    this.monster.root.rotation.y=this.heading
    this.callout=birdTrial.gateName+' · 両翼が上がった'
    this.fx.sound('air-pressure',this.m,.67)
    this.setBoss('windup')
  }

  private runGate(dt:number){
    const {gateWind,gateLock,gateActive,gateRecovery,gateRange,gateAngle}=birdTrial
    if(this.bossState==='windup'){
      const t=progressOf(this.bt,gateWind)
      if(!this.locked){
        this.heading+=clamp(wrap(yawTo(this.m,this.p)-this.heading),-1.7*dt,1.7*dt)
        this.bossYaw=this.heading
        this.monster.root.rotation.y=this.heading
        if(this.bt>=gateLock){
          // Geometry was checked on selection; check again now that the live warning locks.
          if(insideBirdGate(this.gateOrigin,this.heading,this.p)&&!birdGateExit(this.arena,this.gateOrigin,this.heading,this.p,4.7)){
            this.recover()
            this.callout='双翼炎門 · 炎が散った'
            return
          }
          this.locked=true
          this.fx.sound('shield-on',this.gateOrigin,.68)
          this.callout='双翼炎門 · ガード不可、背後へ'
        }
      }
      this.pose(dt,.70+.22*Math.sin(t*Math.PI),'ultimateCharge',.12+t*.45,'gateTell',t)
      const heat=this.locked?.54+.36*t:.24*t
      this.visuals.warning.sector(this.gateOrigin,this.heading,gateRange,gateAngle,heat,0,0xe7372d)
      if(this.locked)this.trialTells?.gate(this.gateOrigin,this.heading,heat)
      this.wingFire(this.locked?11:5,.19+.25*t,.15+.14*t)
      if(this.bt>=gateWind)this.setBoss('attack')
      return
    }
    if(this.bossState==='attack'){
      const t=progressOf(this.bt,gateActive)
      this.pose(dt,.34,'fireBreath',.48+t*.43,'gateStrike',t)
      this.visuals.warning.sector(this.gateOrigin,this.heading,gateRange,gateAngle,1-t*.50,0,0xf04b25)
      this.trialTells?.gate(this.gateOrigin,this.heading,1-t)
      for(const side of [-1,1]){
        const start=this.monster.emitter(side===1?'FireWingR':'FireWingL',side===1?this.aimWingR:this.aimWingL)
        const yaw=this.heading+side*gateAngle*(1-.85*smooth(t))
        this.gateWingEnd.copy(this.gateOrigin).addScaledVector(forward(yaw,this.fireDirection),gateRange)
        this.gateWingEnd.y=this.arena.height(this.gateWingEnd.x,this.gateWingEnd.z)+.21
        this.trialTells?.ribbon(side,start,this.gateWingEnd,t,this.elapsed)
        this.visuals.droplets(start,this.gateWingEnd,this.elapsed,12,.32,.21+Math.sin(t*Math.PI)*.11,side*.16)
      }
      if(!this.contacted&&t>=.28){
        this.contacted=true
        this.fx.sound('fire-wave',this.gateOrigin,.74)
        if(insideBirdGate(this.gateOrigin,this.heading,this.p))this.trialHit(birdTrial.gateDamage,this.gateOrigin,true,birdTrial.gateName)
      }
      if(t>=1)this.recover()
      return
    }
    const p=progressOf(this.bt,gateRecovery)
    this.pose(dt,.17,'kouenchoRecovery',p,'gateRest',p)
    if(p<.35)this.wingFire(3,.24,.15*(1-p))
    if(this.bt>=gateRecovery){this.normalSinceWave=true;this.finish()}
  }

  private bodyFire(count: number,spread: number,size: number) {
    const center=this.monster.emitter('Body',this.muzzle)
    this.sparkEnd.copy(center).y+=1.34
    this.visuals.droplets(center,this.sparkEnd,this.elapsed,count,spread,size)
  }

  private wingFire(count: number,spread: number,size: number,length=.48) {
    for(const name of ['FireWingL','FireWingR']) {
      const wing=this.monster.emitter(name,this.muzzle)
      this.sparkEnd.copy(wing).addScaledVector(forward(this.heading,this.fireDirection),-length)
      this.sparkEnd.y+=.44
      this.visuals.droplets(wing,this.sparkEnd,this.elapsed,count,spread,size,name==='FireWingL'?0:.43)
    }
  }

  private hurt(damage: number,source: Vector3,ignoreHitImmunity=false,foresight=true,contact?:EnenContact) {
    if(this.outcome) return false
    const tuned=this.monster.data.id===mr4Enen.id&&contact?mr4EnenDamage[contact]:undefined
    const multiplier=tuned===undefined?this.weapon.hp/100*(this.enen?1.32:1)*(this.rage?ragePower:1):1
    return this.damagePlayer({damage:tuned??damage,knockdown:false,foresight,soloImpact:contact==='scorch'?'chip':contact==='ultimate'?'heavy':undefined,
      lightReaction:tuned!==undefined?{stun:contact==='scorch'?.12:.22,immunity:.78}:undefined},source,multiplier,1,
      ignoreHitImmunity?'ignore-hit-immunity':undefined)
  }

  private recover() {
    if(this.enen && this.current==='dive') {
      this.scorchOrigin.copy(this.diveOrigin)
      this.headingOfTrail=this.heading;this.scorchRange=flatDistance(this.diveOrigin,this.m)
      this.scorchEnd=this.elapsed+1.2; this.scorchHit=false
    }
    this.visuals.hideAttack(this.enen)
    this.trialTells?.clear()
    this.monster.setEmberGlow(this.rage?.42:0)
    this.setBoss('recovery')
    if(this.current==='ultimate' && !this.outcome){
      if(this.trialRig)this.gateReady=Math.max(this.gateReady,this.elapsed+6)
      this.fx.sound(kouenchoVoices.recovery,this.m)
    }
    if(!this.outcome) this.callout=this.current==='ultimate'?'疲労 · 大きな隙':this.current==='gate'?'翼が垂れた · 反撃の隙':'攻撃後の隙'
  }

  private finish() {
    const follow=this.enen && this.current==='feathers' && this.followDepth===0 && !this.arena.blocksGround(this.p.x,this.p.z,5)
    this.followDepth=follow?1:0
    this.current=undefined
    const mr4=this.monster.data.id===mr4Enen.id
    this.nextDecision=this.elapsed+(follow?(mr4?.24:.08):this.enen?(mr4?.47:.23)+Math.random()*.18:.64+Math.random()*.38)
    this.callout=''
    this.setBoss('idle')
  }
}
