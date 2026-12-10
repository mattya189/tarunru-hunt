import { Vector3 } from 'three'
import { Battle, type BossState } from '../battle'
import type { BattleInput } from '../battle'
import { clamp, flatDistance, forward, wrap, yawTo } from '../math'
import type { SabotAttack } from './config'
import { AttackRuntime, timelineFor } from './attack-runtime'
import { aerialName, aerialTiming } from './aerial-thorns'
import { spinName, spinTiming } from './spin-thorns'

const stateVoices = {
  search: 'sabottenanbon-voice-4',
  rage: 'sabottenanbon-voice-5',
  fall: 'sabottenanbon-voice-6',
  defeat: 'sabottenanbon-voice-7',
} as const

export class SabotBattle extends Battle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.attacksRuntime.setQuality(quality) }
  get bloomRuntimes() { return [this.attacksRuntime] }
  private runtime!:AttackRuntime
  private readyAt:Record<SabotAttack,number>={attack_01:0,attack_05:0,special_01:0}
  private rageAttacks=0
  private spinReady=7
  private aerialReady=11
  private lastMove?:SabotAttack
  private standingUp=false
  private opponentCleared=false
  private readonly previousHunter=new Vector3()

  attachRuntime(runtime:AttackRuntime) { this.runtime=runtime }
  get attacksRuntime() { return this.runtime }
  override get defeatDuration() { return this.monster.duration('defeat') }

  override reset() {
    super.reset()
    this.runtime?.clear()
    this.opponentCleared=false
    this.readyAt={attack_01:0,attack_05:0,special_01:0};this.spinReady=7;this.aerialReady=11
    this.rageAttacks=0; this.lastMove=undefined; this.standingUp=false
  }
  override update(dt:number,input:BattleInput,yaw:number) {
    this.trackHunter()
    super.update(dt,input,yaw)
    if(this.outcome && this.outcomeTime===0) this.runtime.clear()
  }
  trackHunter() { this.previousHunter.copy(this.p) }
  protected override afterOpponentStep() {
    if(this.outcome && !this.opponentCleared) {
      this.runtime.clear()
      this.opponentCleared=true
    }
  }
  protected override canInterruptBoss() {
    const run=this.runtime.active
    return !(run?.timeline.id==='special_01' && run.detonated)
  }
  protected override setBoss(state:BossState) {
    if(this.runtime?.aerial?.active&&(state==='stagger'||state==='fall'||state==='defeat')){
      this.runtime.aerial.stop()
      this.aerialReady=this.runtime.time+(this.runtime.profile.aerial?.cooldown??24)
      this.monster.setFlightOffset(0)
    }
    if(this.runtime?.spin.active&&(state==='stagger'||state==='fall'||state==='defeat')){
      this.runtime.spin.stop()
      this.monster.root.rotation.y=this.bossYaw
      this.spinReady=this.runtime.time+this.runtime.profile.spin.cooldown
    }
    if(this.runtime?.active && (state==='stagger'||state==='fall'||state==='defeat')) {
      const id=this.runtime.active.timeline.id
      this.runtime.interrupt()
      this.readyAt[id]=this.runtime.time+this.runtime.profile.attacks[id].cooldown
    }
    if(state==='fall') this.standingUp=false
    if (this.runtime && this.bossState!==state && state in stateVoices) {
      this.fx.sound(stateVoices[state as keyof typeof stateVoices],this.m)
    }
    super.setBoss(state)
  }

  protected override updateBoss(dt:number) {
    const runtime=this.runtime
    const combat=runtime.profile
    const data=this.monster.data
    const distance=flatDistance(this.m,this.p), aim=yawTo(this.m,this.p)
    const difference=()=>wrap(aim-this.bossYaw)
    const turn=(span=dt)=>{
      this.bossYaw+=clamp(difference(),-data.ai.turnSpeed*span,data.ai.turnSpeed*span)
      this.monster.root.rotation.y=this.bossYaw
    }
    const ready=(id:SabotAttack)=>runtime.time>=this.readyAt[id] && distance>=combat.attacks[id].min &&
      distance<=combat.attacks[id].max && Math.abs(difference())<=combat.attacks[id].angle

    if(runtime.aerial?.active){
      const a=runtime.aerial
      this.tickAttacks(dt)
      a.step(dt,this.previousHunter,this.p,(damage,source)=>!this.outcome&&this.damagePlayer({damage,knockdown:false},source,1))
      this.monster.setFlightOffset(a.height)
      if(!a.active){
        this.aerialReady=runtime.time+(combat.aerial?.cooldown??24)
        this.callout='';this.setBoss('approach')
      }else{
        const t=a.elapsed
        this.bossState=t<aerialTiming.plant?'windup':t<aerialTiming.land?'attack':'recovery'
        this.callout=aerialName+(t<aerialTiming.plant?' · 棘の円の切れ目へ':t<aerialTiming.land?' · 本体から来る棘に注意':' · 着地')
        this.monster.animate(t<aerialTiming.aimPose?'leap':t<aerialTiming.lower?'special_01':'idle',dt,
          t<aerialTiming.aimPose?clamp(t/2,0,1):t<aerialTiming.lower?clamp(.38+(t-aerialTiming.aimPose)*.39,0,1):undefined)
      }
      return
    }
    if(runtime.spin.active){
      this.tickAttacks(dt)
      const spin=runtime.spin
      spin.step(dt,this.m,this.previousHunter,this.p,(damage,source)=>!this.outcome&&this.damagePlayer({damage,knockdown:false},source,1))
      if(!spin.active){
        this.monster.root.rotation.y=this.bossYaw
        this.spinReady=runtime.time+combat.spin.cooldown;this.callout='';this.setBoss('approach')
      }else{
        const t=spin.elapsed
        this.bossState=t<spinTiming.sweep?'windup':t<spinTiming.land?'attack':'recovery'
        this.callout=spinName+(t<spinTiming.sweep?' · 予兆':t<spinTiming.land?' · 回転から棘を放つ':' · 赤い円から離れろ')
        this.monster.animate('swipe',dt,clamp(t/1.55,0,1))
        this.monster.root.rotation.y=this.bossYaw+spin.yaw
      }
      return
    }
    if(runtime.active) {
      const move=runtime.active.timeline.id
      const remainingAim=(combat.attacks[move].aimUntil-runtime.elapsed)/runtime.active.rate
      if(remainingAim>0) turn(Math.min(dt,remainingAim))
      if(remainingAim<=dt) { this.bossState='attack'; this.callout=timelineFor(move).label }
      this.tickAttacks(dt)
      if(!runtime.active) {
        this.readyAt[move]=runtime.time+combat.attacks[move].cooldown
        if(this.rage && move!=='special_01') this.rageAttacks++
        this.callout=''; this.setBoss('approach')
      }
      return
    }
    if(!this.rage && this.bossHp<=combat.enrageHp && ['approach','turn','search','hit'].includes(this.bossState)){
      this.rage=true; this.rageAttacks=0
      this.callout='怒り · 焼き込みブレスに注意'; this.setBoss('rage')
    }
    switch(this.bossState){
      case 'idle':
        this.monster.animate('idle',dt)
        if(this.bt>combat.wakeDelay && distance<data.ai.wake) {this.callout='モンスターがこちらに気づいた';this.setBoss('search')}
        break
      case 'search':
      case 'rage': {
        const motion=this.bossState==='rage'?'enrage':'roar'
        const duration=this.monster.duration(motion)/combat.introRate
        if(motion==='roar') turn(dt*.5)
        this.monster.animate(motion,dt,clamp(this.bt/duration,0,1))
        if(this.bt>=duration) {this.callout='';this.setBoss('approach')}
        break
      }
      case 'approach':
      case 'turn': {
        turn()
        if(this.mayStartAttack&&!this.spaceReserved&&runtime.aerial&&runtime.time>=this.aerialReady&&distance>=3.1&&distance<=8&&runtime.canStartSpin&&runtime.aerial.begin(this.m,this.p)){
          this.bossYaw=runtime.aerial.heading;this.monster.root.rotation.y=this.bossYaw
          this.callout=aerialName+' · 跳躍の予兆';this.setBoss('windup');this.tickAttacks(dt)
          break
        }
        if(this.mayStartAttack&&runtime.time>=this.spinReady&&distance<=5.25&&runtime.canStartSpin&&runtime.spin.begin(this.m,this.bossYaw)){
          this.setBoss('windup');this.callout=spinName+' · 予兆'
          this.tickAttacks(dt)
          break
        }
        const next=this.rage && this.rageAttacks>0 && this.lastMove!=='special_01' && ready('special_01')?'special_01':
          this.rage && ready('attack_05')?'attack_05':ready('attack_01')?'attack_01':undefined
        if(next && this.mayStartAttack) {
          runtime.begin(next); this.lastMove=next
          if(next==='special_01') this.rageAttacks=0
          this.callout=timelineFor(next).label+' · 予兆'; this.setBoss('windup')
        } else if(Math.abs(difference())>.53){
          this.monster.animate(difference()<0?'turnRight':'turn',dt)
        } else {
          const retreat=distance<combat.attacks.attack_01.min
          const approach=distance>(this.rage?combat.rageApproachDistance:combat.attacks.attack_01.max)
          if(retreat || approach) {
            const speed=data.speed*(this.rage?data.rage.speed:1)*(retreat?-combat.retreatSpeed:1)
            this.moveEntity(this.m,forward(this.bossYaw,this.delta),speed*dt,data.radius,this.p,.44)
            this.monster.animate('walk',dt)
          } else this.monster.animate('idle',dt)
        }
        break
      }
      case 'hit':
      case 'stagger':
      case 'fall': {
        const motion=this.bossState==='fall' && this.standingUp?'getUp':this.bossState
        const duration=this.monster.duration(motion)
        this.monster.animate(motion,dt,clamp(this.bt/duration,0,1))
        if(this.bt>=duration){
          if(motion==='fall') {this.standingUp=true;this.bt=0}
          else {this.callout='';this.setBoss('approach')}
        }
        break
      }
    }
    this.tickAttacks(dt)
  }

  private tickAttacks(dt:number) {
    this.runtime.step(dt,this.previousHunter,this.p,
      (id,t,span)=>this.monster.animate(id,span,clamp(t/this.monster.duration(id),0,1)),
      (damage,source,knockdown)=>!this.outcome&&this.damagePlayer({damage,knockdown},source,1))
  }
}
