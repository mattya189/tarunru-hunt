import { Vector3 } from 'three'
import { Battle, type SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import { mr4ShoreDuoDamage, mr4ShoreShikouki } from '../emperor-mr4/shore-duo-config'
import type { HunterModel } from '../hunter'
import type { BattleInput } from '../battle'
import type { MonsterModel } from '../monster-model'
import type { Arena } from '../world'
import { clamp, flatDistance, wrap } from '../math'
import { ShikoukiAttacks, type Crystal } from './attacks'
import { damageScale, moves, phases } from './config'
import { ShikoukiVisuals } from './visuals'

const duoBerserkAt=.48

export class ShikoukiBattle extends Battle {
  readonly bossShadowSize=1.18
  attacks!:ShikoukiAttacks
  visuals!:ShikoukiVisuals
  private readonly crystalHitPoint=new Vector3()

  constructor(monster:MonsterModel, hunter:HunterModel, arena:Arena, fx:Effects, weapon:WeaponData, private readonly tactical=false, readonly soloTrial=false) {
    super(monster,hunter,arena,fx,weapon)
    this.visuals=new ShikoukiVisuals()
    this.reset()
  }

  override reset() {
    super.reset()
    this.attacks=new ShikoukiAttacks(this.m,this.arena.data.radius,{
      ground:this.arena.height,
      resolve:p=>this.arena.resolve(p,this.monster.data.radius),
      clear:(x,z,r)=>!this.arena.blocksGround(x,z,r),
      shotFraction:(a,b)=>this.arena.shotFraction(a,b),
      edge:(x,z)=>this.arena.edgeDistance(x,z),
      damage:(damage,source,knockdown,scale,foresight=true,energy=false)=> {
        if(this.outcome) return false
        if(!this.shoreDuo) return this.damagePlayer({damage,knockdown,foresight},source,this.monster.data.power,scale)
        const id=this.attacks.action?.id
        const crystal=scale===damageScale.crystal
        const category=crystal?'crystal':scale===damageScale.melee && id==='leg_pierce'?'light':'main'
        const label=energy?'紫煌天獄・光弾':crystal?'紫煌機・クリスタル':id && id!=='phase'?moves[id].label:'紫煌機'
        return this.damagePlayer({damage:mr4ShoreDuoDamage[category],knockdown,foresight,fixedImpact:crystal,
          lightReaction:{stun:.21,immunity:.66}},source,1,1,undefined,label)
      },
      ring:(p,size,color)=>this.fx.ring(p,.4,size,.52,color),
      sound:(cue,p,level)=>this.fx.sound(cue,p,level),
    }, {maxHp:this.monster.data.hp,tactical:this.tactical,solo:this.soloTrial,ultimate:!this.tactical,
      ...(this.shoreDuo?{ultimatePillars:false,berserkAt:duoBerserkAt,bonusRecovery:.32}:{})})
    this.visuals?.clear()
  }

  override get rageLabel() { return phases[this.attacks.phase].name }
  private get shoreDuo() { return this.monster.data.id===mr4ShoreShikouki.id }
  get ultimatePending() {
    return this.shoreDuo && !this.outcome && !this.attacks.ultimateUsed && this.bossHp<=this.monster.data.hp*duoBerserkAt
  }
  get reservesAttackWindow() {
    return !this.outcome && (this.attacks.hazards.some(h=>h.damage>0) ||
      this.attacks.shots.some(shot=>shot.end-this.attacks.time>3.6))
  }
  override get defeatDuration() { return 3 }

  override update(dt:number,input:BattleInput,viewYaw:number) {
    super.update(dt,input,viewYaw)
    this.afterOpponentStep()
  }

  protected override afterOpponentStep() {
    if(this.outcome) this.attacks.clear()
    this.visuals.update(this.attacks)
  }

  protected override acceptBossDamage() { return !this.attacks.airborne }
  protected override preserveBossHealth(damage:number) {
    // A burst cannot skip this hunt's required ultimate before the first cast.
    return this.shoreDuo && !this.attacks.ultimateUsed?Math.min(damage,Math.max(0,this.bossHp-1)):damage
  }
  protected override canInterruptBoss() {
    return !this.ultimatePending && !this.attacks.action && !this.attacks.isRecovering
  }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hitTargets?:Set<object>,_spell?:string,context?:SecondaryStrike) {
    if(context?.target) return 0
    return this.strikeCrystals(damage,volume,area,hitTargets,point=>this.strikeDistanceSquared(point),
      this.acceptBossDamage() && !!this.findStrike(this.monster,volume))
  }

  strikeCrystals(damage:number,volume:HitVolume|undefined,area:boolean,hitTargets:Set<object>|undefined,
    distanceSquared:(point:Vector3)=>number,bodyHit=false) {
    let hit:Crystal|undefined
    let nearest=1
    let dealt=0
    for(const c of this.attacks.crystals) {
      if(hitTargets?.has(c)) continue
      if(!volume && flatDistance(c.center,this.p)>4.5) continue
      this.crystalHitPoint.copy(c.center).y+=.88
      const distance=volume?volume(this.crystalHitPoint,.76):distanceSquared(this.crystalHitPoint)/.76**2
      if(distance>nearest) continue
      if(area) {
        hitTargets?.add(c)
        dealt+=this.strikeCrystal(c,hitTargets ? Math.round(damage) : damage)
      }
      else { nearest=distance; hit=c }
    }
    if(!hit || bodyHit) return dealt
    return this.strikeCrystal(hit,damage)
  }

  private strikeCrystal(hit:Crystal,damage:number) {
    const dealt=Math.min(hit.hp,damage)
    hit.hp-=damage
    this.crystalHitPoint.copy(hit.center).y+=.88
    this.fx.hit(this.crystalHitPoint,Math.round(damage),'結晶',0xc57fff,hit.hp<=0,false,hit.hp<=0?'crystal-burst':'hit-armor')
    if(hit.hp<=0) this.attacks.breakCrystal(hit,false)
    return dealt
  }

  protected override updateBoss(dt:number) {
    const a=this.attacks
    const interruption=this.bossState==='stagger' || this.bossState==='hit'
    // The ultimate's down state is driven by its own attack timeline.
    const knockedDown=this.bossState==='fall' && a.motion!=='fall'
    const stopped=(interruption || knockedDown) && this.bt<(knockedDown?2.5:this.bossState==='stagger'?.85:.40)
    a.update(dt,this.p,this.bossHp,stopped,this.mayStartAttack,this.guarding||this.playerState==='charge'||this.playerState==='drink')
    if(this.outcome) return
    if(stopped) {
      if(knockedDown) this.monster.animate('fall',dt,clamp(this.bt/1.5,0,1))
      else this.monster.animate('hit',dt,clamp(this.bt/.45,0,1))
      return
    }
    this.rage=a.phase>0
    this.callout=a.callout
    const state=a.motion==='fall' && (a.action || a.isRecovering) ? 'fall'
      : a.action?.id==='phase' ? 'rage'
      : a.action ? a.hazards.some(h=>h.live) ? 'attack' : 'windup'
      : a.isRecovering ? 'recovery'
      : a.motion==='walk' ? 'approach' : 'idle'
    if(this.bossState!==state) this.setBoss(state)
    this.bossYaw+=wrap(a.angle-this.bossYaw)*Math.min(1,dt*this.monster.data.ai.turnSpeed)
    this.monster.root.rotation.y=this.bossYaw
    this.monster.animate(a.motion,dt,a.progress)
  }
}
