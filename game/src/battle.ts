import { TachiCombat, moves as tachiMoves, tachiWeapon, type Technique } from './tachi/combat'
import type { FieldCamera } from './fields'
import { naganotama as tama, naganotamaWeapon } from './naganotama/combat'
import { NaganotamaField } from './naganotama/visuals'
import { sniper, sniperChargeRatio, sniperChargeTime, sniperDistanceScale, sniperReloadTime, sniperShot, sniperWeapon } from './sniper/combat'
import { firecrackerDamage, firecrackerDash, heavyPellet, pelletDamageScale, PranksterCombat, pranksterRecovery, pranksterWeapon, quickHeavyPellet } from './prankster/combat'
import { biteVolume, MimicCombat, mimicCastDuration, mimicCharge, mimicColor, mimicGuardWindow, mimicWeapon } from './mimic/combat'
import { megane, meganeHealing, meganePoison, type MeganeModels } from './mimic/meganesama'
import { Vector3 } from 'three'
import { advancingSlash, greatswordCharge, type Attack, type AttackId, type WeaponData, type WeaponStrike } from './config'
import type { Arena } from './world'
import type { Controls } from './input'
import type { Effects } from './effects'
import type { HunterModel, HunterPose } from './hunter'
import { emberHop, flareSpells, FlareCombat, type HitVolume, type Spell } from './flare/combat'
import type { FlareModel } from './flare/model'
import { MonsterModel } from './monster-model'
import { clamp, flatDistance, forward, pointSegmentSquared, smooth, wrap, yawTo } from './math'
import { assistedContactScore, findPlayerHurtbox, meleeContactPadding, sweptBladeDistanceSquared, withContactAssist, type StrikeDistance } from './player-contact'
import { healingPotion } from './potion'
import { bloodCost, bloodDuration, deathline, lowHealthPower, markCost, markReap, markSlash, reapCombo, ReaperCombat, shadowReap, soulSiphon } from './reaper/combat'
import type { ReaperModel } from './reaper/model'

export type SecondaryStrike = {
  target?: MonsterModel
  precision?: boolean
  periodic?: boolean
  onDamage: (target:MonsterModel, position:Vector3, dealt:number) => void
}

type FighterState = 'tachi' | 'free' | 'skill' | 'cast' | 'swing' | 'charge' | 'dodge' | 'hit' | 'guardBreak' | 'down' | 'rise' | 'drink' | 'reload'
export type BattleInput=Pick<Controls,'movement'|'has'|'held'|'take'|'clearCombatBuffer'|'updateGestures'|'cancelGestures'|'takeChargeCancel'|'takeChargeRelease'>
export const battleStep = 1/60
export const dodgeTiming = { duration: .59, invincibleFrom: .016, invincibleFor: .275, slowdown: .66 }
const staminaRecovery = { delay:.68, normalRate:24, guardRate:20, guardDuration:1.5 }
const guardStaminaCost = .4
const justGuard = { window:.22, missCooldown:.25, staminaCost:.10, damageFactor:.5, color:0xa6efff }
const guardBreakDuration = 1.1
const rollTravelTime = Array.from({length:Math.ceil(dodgeTiming.duration/battleStep)+1},(_,tick)=>
  (1-dodgeTiming.slowdown*Math.min(1,tick*battleStep/dodgeTiming.duration))*battleStep
).reduce((total,tick)=>total+tick,0)
export type BossState = 'idle' | 'search' | 'approach' | 'turn' | 'windup' | 'attack' | 'recovery' | 'hit' | 'stagger' | 'fall' | 'rage' | 'defeat'

export class Battle {
  readonly p: Vector3
  readonly m: Vector3
  hp: number
  stamina: number
  bossHp: number
  rage = false
  elapsed = 0
  private lockedMonster?: MonsterModel
  callout = ''
  chargeValue = 0
  remainingPotions: number = healingPotion.uses
  reverseMovement = 0
  outcome: 'victory' | 'failure' | null = null
  outcomeTime = 0
  playerYaw = Math.PI
  bossYaw = 0
  playerState: FighterState = 'free'
  bossState: BossState = 'idle'
  private pt = 0
  private playerHitDuration = .42
  private controls?: BattleInput
  private dodgeBack = false
  protected bt = 0
  private immune = 0
  private staminaDelay = 0
  private guardRecoveryUntil = 0
  private guard = false
  private justGuardUntil = -Infinity
  private justGuardReadyAt = 0
  private combo = 0
  private charged = false
  private power = 1
  private struck = false
  private strike: WeaponStrike
  private attack?: Attack
  private attackLocked = false
  private attackHit = false
  private milestone = 0
  private rageSequence = 0
  private attackCount = 0
  private poise = 0
  private legDamage = 0
  private recentlyStaggered = 0
  private lastAttack?: AttackId
  private cooldowns: Record<AttackId,number> = { swipe:0,rush:1,spin:2,leap:3,special:6 }
  private move = {x:0,y:0}
  private walkVisual?: { target: number; remaining: number }
  private direction = new Vector3()
  protected delta = new Vector3()
  private target = new Vector3()
  private attackOrigin = new Vector3()
  private launch = new Vector3()
  private roll = new Vector3()
  private shove = new Vector3()
  private windPushDistance = 0
  private bladeA = new Vector3()
  private bladeB = new Vector3()
  private previousA = new Vector3()
  private previousB = new Vector3()
  private previousBladeSwing = false
  private continuousBlade = false
  protected readonly bladeStrikeDistance:StrikeDistance=Object.assign(
    (center:Vector3)=>this.strikeDistanceSquared(center),
    {graze:(center:Vector3,radius:number)=>this.bladeGrazeScore(center,radius,0)},
  )
  private attackAim = new Vector3()
  private hitPoint = new Vector3()
  private waveTime = 0
  private recoveryDuration = .8
  private flareModel?: FlareModel
  private magic?: FlareCombat
  reaper?:ReaperCombat
  prankster?:PranksterCombat
  mimic?:MimicCombat
  tachi?:TachiCombat
  private tachiHeading=new Vector3()
  private tachiDodge='RollF'
  naganotama=false
  private tamaVisual?:NaganotamaField
  private tamaZone?:{center:Vector3; start:number; tick:number; follows:boolean; usedStep:boolean}
  private tamaHold=0
  private tamaStepLeft=0
  private tamaReadyAt=0
  private tamaSpentUntil=0
  private tamaPressReady=true
  private tamaBeam?:{ratio:number; end:Vector3}
  private readonly tamaHeading=new Vector3()
  private readonly tamaOrigin=new Vector3()
  get tamaFieldSeconds(){ return this.tamaZone ? Math.max(0,tama.duration+this.tamaZone.start-this.elapsed) : 0 }
  get tamaFieldFollowing(){ return !!this.tamaZone?.follows }
  get tamaCanStep(){ return !!this.tamaZone?.follows && !this.tamaZone.usedStep }
  get tamaFieldCooldown(){ return Math.max(0,this.tamaReadyAt-this.elapsed) }
  get tamaFieldCharge(){ return clamp(this.tamaHold/tama.hold,0,1) }
  get tamaFatigue(){ return Math.max(0,this.tamaSpentUntil-this.elapsed) }
  sniper = false
  private sniperRetained = 0
  private sniperDecayAt = 0
  private sniperQuick = false
  private sniperReadyAt = 0
  private sniperChamberEmpty = false
  private sniperReloadQueued = false
  get sniperNeedsReload() { return this.sniper && this.sniperChamberEmpty }
  get sniperReloading() { return this.playerState==='reload' }
  get sniperReloadProgress() { return this.sniperReloading ? clamp(this.pt/sniper.manualReloadTime,0,1) : 0 }
  get sniperReload() { return Math.max(0,this.sniperReadyAt-this.elapsed) }
  private sniperPending?: {target:MonsterModel; charge:number; quick:boolean}
  private readonly sniperStart = new Vector3()
  private readonly sniperEnd = new Vector3()
  get sniperCharge() { return this.sniper && this.playerState!=='charge' ? this.sniperRetained : this.chargeValue }
  get sniperDistance() { return flatDistance(this.p,this.lockTarget) }
  private perfectDodgeAwarded=false
  private skillReadyAt = 0
  private skillDirection = new Vector3()
  private skillPosition = new Vector3()
  private skillBlocked = false
  private skillTargets = new Set<object>()
  private spellAfterBoss?: Spell
  private magicOrigin = new Vector3()
  private magicAim = new Vector3()
  private playerHost?: Battle
  protected mayStartAttack = true

  get activeReaperMark() {
    const mark=this.reaper?.mark
    return mark && this.elapsed<mark.expires && this.reticleTargets.includes(mark.target) ? mark : undefined
  }

  get skillCooldown() { return this.mimic?.cooldown(this.elapsed)??Math.max(0,this.skillReadyAt-this.elapsed) }
  get drinking() { return this.playerState==='drink' }
  get canDrinkPotion() {
    return !this.outcome && !this.tamaFatigue && !this.tamaFieldFollowing && this.playerState==='free' && this.hp<this.weapon.hp && this.remainingPotions>0
  }
  get flare() { return this.flareModel ? this.magic : undefined }
  get weapon() { return this.tachi ? tachiWeapon : this.naganotama ? naganotamaWeapon : this.sniper ? sniperWeapon : this.mimic ? mimicWeapon : this.prankster ? pranksterWeapon : this.baseWeapon }
  private get activeSkill() { return this.flare ? emberHop : this.prankster ? firecrackerDash : advancingSlash }

  selectHunter(model?:FlareModel,reaper?:ReaperModel,prankster=false,meganeModels?:MeganeModels,sniper=false,naganotama=false,tachi=false) {
    this.tachi=tachi?new TachiCombat():undefined
    if(this.hunter.tachiModel)this.hunter.tachiModel.root.visible=tachi
    this.naganotama=naganotama
    this.resetTama()
    if(naganotama && !this.tamaVisual) {
      this.tamaVisual=new NaganotamaField()
      this.fx.root.add(this.tamaVisual.root)
    }
    if(!naganotama && this.tamaVisual){ this.tamaVisual.dispose();this.tamaVisual=undefined }
    this.hunter.equipNaganotama(naganotama)
    this.sniper=sniper
    this.sniperChamberEmpty=this.sniperReloadQueued=false
    this.sniperPending=undefined
    this.mimic?.clear()
    this.mimic=meganeModels?new MimicCombat(meganeModels,this.fx.root):undefined
    this.hunter.equipMimic(!!meganeModels)
    this.prankster?.reset()
    this.prankster=prankster ? this.prankster ?? new PranksterCombat() : undefined
    this.hunter.equipPrankster(prankster)
    this.reaper=reaper?new ReaperCombat():undefined
    this.hunter.equipReaper(reaper)
    this.flareModel?.root.removeFromParent()
    this.magic?.reset()
    this.flareModel=model
    if(model) {
      this.hunter.root.add(model.root)
      this.magic ??= new FlareCombat()
      this.magic.attach(this.fx.root)
    }
    this.hunter.equipSniper(sniper)
    this.hunter.showSword(!model && !meganeModels && !naganotama && !tachi)
  }

  constructor(readonly monster: MonsterModel, readonly hunter: HunterModel, protected arena: Arena, protected fx: Effects, private readonly baseWeapon: WeaponData) {
    this.p = hunter.root.position
    this.hp=baseWeapon.hp; this.stamina=baseWeapon.stamina; this.strike=baseWeapon.swings[0]
    this.m = monster.root.position
    this.bossHp = monster.data.hp
    this.reset()
  }
  reset() {
    if(this.tachi){this.tachi=new TachiCombat();this.tachi.voice('start')}
    this.playerHost=undefined
    this.mayStartAttack=true
    this.p.set(this.arena.data.playerSpawn[0],0,this.arena.data.playerSpawn[1]); this.arena.resolve(this.p,.44)
    this.m.set(this.arena.data.monsterSpawn[0],0,this.arena.data.monsterSpawn[1]); this.arena.resolve(this.m,this.monster.data.radius)
    this.hp=this.weapon.hp; this.stamina=this.weapon.stamina; this.bossHp=this.monster.data.hp
    this.remainingPotions=healingPotion.uses
    this.playerYaw=Math.PI; this.bossYaw=0; this.rage=false; this.elapsed=0; this.outcome=null; this.outcomeTime=0; this.lockedMonster=undefined
    this.windPushDistance=0
    this.pt=this.bt=this.immune=this.staminaDelay=this.guardRecoveryUntil=this.poise=this.legDamage=this.recentlyStaggered=0
    this.controls?.clearCombatBuffer(); this.dodgeBack=false
    this.chargeValue=this.attackCount=this.rageSequence=this.waveTime=this.milestone=0
    this.lastAttack=undefined; this.attack=undefined
    this.charged=this.struck=this.attackLocked=this.attackHit=this.guard=false
    this.justGuardUntil=-Infinity
    this.justGuardReadyAt=0
    this.callout=''; this.reverseMovement=0; this.cooldowns={swipe:0,rush:1,spin:2,leap:3,special:6}
    this.skillReadyAt=0
    this.skillTargets.clear()
    this.spellAfterBoss=undefined
    this.sniperPending=undefined; this.sniperRetained=0; this.sniperQuick=false; this.sniperReadyAt=0
    this.sniperChamberEmpty=this.sniperReloadQueued=false
    this.resetTama()
    this.magic?.reset(); this.flareModel?.reset()
    this.reaper?.reset()
    this.prankster?.reset()
    this.mimic?.reset()
    this.perfectDodgeAwarded=false
    if(this.reaper) this.hunter.reaperBlood=false
    if(this.flareModel) this.flareModel.root.position.y=0
    this.fx.clear(); this.setPlayer('free'); this.setBoss('idle')
    this.walkVisual=undefined
    this.hunter.root.rotation.y=this.playerYaw; this.hunter.pose('idle',0,0,0,0)
    if(this.naganotama) this.hunter.poseNaganotama(0,'float',0,0)
    this.monster.root.rotation.y=this.bossYaw; this.monster.setEnraged(false); this.monster.animate('idle',0)
  }
  update(dt: number, input: BattleInput, viewYaw: number) {
    this.controls=input
    if (this.outcome) {
      if(this.tachi){
        if(!this.tachi.endVoice){this.tachi.endVoice=true;this.tachi.voice(this.outcome==='victory'?'victory':'defeat')}
        const sheathing=this.outcome==='victory' && this.outcomeTime>=2.15
        if(sheathing && this.outcomeTime-dt<2.15)this.fx.sound('tachi-sheathe',this.p,.8)
        this.hunter.tachiModel?.pose(sheathing?'Sheathe':this.outcome==='victory'?'Victory':'Defeat',dt,this.tachi.ki,this.fx.limit,sheathing?this.outcomeTime-2.15:this.outcomeTime)
      }
      this.tamaVisual?.hide()
      if(this.naganotama) this.hunter.poseNaganotama(dt,this.outcome==='failure'?'spent':'float',0,0)
      if (this.drinking) this.setPlayer('free')
      input.clearCombatBuffer()
      this.outcomeTime += dt
      this.prankster?.clearMark()
      this.mimic?.clear()
      if (this.outcome === 'victory') this.animateBossDefeat(dt)
      if(this.flareModel) {
        this.magic!.stop()
        this.flareModel.root.position.y=0
        this.flareModel.pose(this.outcome==='victory'?'Victory':'Death',dt)
      } else if(this.outcome==='failure') this.hunter.pose('down',clamp(this.outcomeTime/.46,0,1),dt,0,0)
      return
    }
    this.elapsed += dt
    if(this.reaper) {
      if(this.reaper.mark && !this.activeReaperMark) this.reaper.mark=undefined
      input.updateGestures()
    }
    this.pt += dt; this.bt += dt
    const restrained=this.readPlayerRestraint(input,dt)
    if (!restrained && input.take('potion') && this.canDrinkPotion) {
      this.tachi?.voice('potion')
      this.remainingPotions--
      this.setPlayer('drink')
    }
    if (!restrained && input.take('lock') && !this.drinking && !this.sniperReloading && !this.tamaFatigue) this.lockedMonster = this.lockedMonster ? undefined : this.defaultLockTarget()
    this.immune=Math.max(0,this.immune-dt)
    this.staminaDelay=Math.max(0,this.staminaDelay-dt)
    this.recentlyStaggered=Math.max(0,this.recentlyStaggered-dt)
    if (!this.staminaDelay) {
      const rate=this.elapsed<this.guardRecoveryUntil?staminaRecovery.guardRate:staminaRecovery.normalRate
      this.stamina=Math.min(this.weapon.stamina,this.stamina+rate*this.staminaRecoveryScale*dt)
    }
    this.reverseMovement=Math.max(0,this.reverseMovement-dt)
    this.prankster?.update(this.elapsed,this.reticleTargets)
    if(!restrained) this.updatePlayer(dt,input,viewYaw)
    this.updateBoss(dt)
    const spell=this.spellAfterBoss
    this.spellAfterBoss=undefined
    if(spell && !this.outcome) this.strikeWithFlare(spell)
    if(this.magic && this.flareModel) {
      if(!this.outcome) {
        this.explodeEmber(this.magic)
        this.magic.tick(dt,this.arena,(volume,damage)=>this.strikeWithMagic(volume,damage))
      }
      if(this.outcome) this.magic.stop()
    } else if(this.reaper) this.strikeWithScythe(this.reaper)
    else if(this.prankster && !this.outcome) {
      if(this.playerState==='skill') this.plantFirecracker(this.prankster)
      else this.firePellet(this.prankster)
      this.prankster.update(this.elapsed,this.reticleTargets)
    } else if(this.mimic) this.updateMimic(this.mimic,dt)
    else if(this.tachi) this.tachiContact()
    else if(this.sniper) this.fireSniper()
    else if(this.naganotama) this.updateTamaDamage()
    else if(this.playerState==='skill') this.strikeWithAdvancingSlash()
    else this.strikeMonster()
    if (this.lockedMonster && !this.reticleTargets.includes(this.lockedMonster)) {
      this.lockedMonster = this.closestLockTarget()
    }
  }

  // Multi-monster hunts share one player controller. Each opponent keeps its own attack clock and HP.
  stepAsOpponent(host:Battle,dt:number,mayStartAttack:boolean) {
    this.playerHost=host
    this.mayStartAttack=mayStartAttack
    this.elapsed=host.elapsed
    if(host.outcome==='failure' && !this.outcome) this.outcome='failure'
    if(this.outcome==='victory') {
      this.outcomeTime+=dt
      this.animateBossDefeat(dt)
    } else if(!this.outcome) {
      this.bt+=dt
      this.recentlyStaggered=Math.max(0,this.recentlyStaggered-dt)
      this.playerState=host.playerState
      this.playerYaw=host.playerYaw
      this.stamina=host.stamina
      this.roll.copy(host.roll)
      this.updateBoss(dt)
    }
    this.afterOpponentStep()
  }

  notifyOpponentDodge(direction:Vector3) {
    if(!this.outcome) {
      if(this.playerHost) this.elapsed=this.playerHost.elapsed
      this.onDodge(direction)
    }
  }

  hitOpponent(part:MonsterModel['parts'][number], damage:number, magic:boolean, label?:string, precision=false, periodic=false) {
    if(this.outcome || !this.acceptBossDamage()) return 0
    const dealt=precision
      ? this.applyMonsterHit(part,damage,label,periodic?tama.color:sniper.color,periodic?0:.22,
        label==='仕切り直し'?sniper.stepDamageCap:label==='見極めショット'?sniper.focusDamage:1000,periodic)
      : magic ? this.applyMonsterHit(part,this.magicBossDamage(damage)*this.magicPartBonus(part),label??'エネルギーショット',label?0xff9537:0xffb070,.40)
      : this.applyMonsterHit(part,Math.round(damage*part.config.multiplier),label)
    if(this.outcome) this.afterOpponentStep()
    return dealt
  }

  protected afterOpponentStep() {}
  protected animateBossDefeat(dt:number) {
    this.monster.animate('defeat',dt,clamp(this.outcomeTime/this.defeatDuration,0,1))
  }

  get questData() { return this.monster.data }
  get cameraMonster() { return this.monster }
  get cameraProfile():FieldCamera|undefined { return undefined }
  get sceneModels():readonly MonsterModel[] { return [this.monster] }
  get shadowModels() { return this.sceneModels }
  setSceneModelsVisible(visible:boolean) {
    for(const model of this.sceneModels) model.root.visible=visible
  }
  get primaryBossHealth() { return {name:this.monster.data.name,hp:this.bossHp,max:this.monster.data.hp} }
  get secondaryBossHealth(): {name:string; hp:number; max:number} | undefined { return undefined }
  get tertiaryBossHealth(): Battle['secondaryBossHealth'] { return undefined }
  get targetingPoint() { return this.monster.parts[0]?.center??this.m }
  get opponentGroundRadius() { return this.bossGroundRadius }
  get targetableOpponent() { return this.acceptBossDamage() }

  opponentContact(part:MonsterModel['parts'][number],volume:HitVolume|undefined,distanceSquared:(p:Vector3)=>number) {
    const graze=assistedContactScore(part)
    if(graze!==undefined) return graze
    const radius=part.config.radius*this.monster.data.scale+.18
    return volume?.(part.center,radius)??distanceSquared(part.center)/(radius*radius)
  }

  // Mounted opponents can contribute their own hurtboxes while using the
  // host's blade/shot geometry.
  opponentHurtbox(volume:HitVolume|undefined,distanceSquared:StrikeDistance) {
    return this.findStrike(this.monster,volume,distanceSquared)
  }
  protected get usesPrimaryHurtbox() { return true }

  get lock() { return this.lockedMonster !== undefined }
  get selectedLockTarget() { return this.lockedMonster }
  get lockTarget() { return this.aimedMonster.root.position }
  get reticleTargets(): readonly MonsterModel[] { return [this.monster] }
  get targetControlModels(): readonly MonsterModel[] { return this.reticleTargets }
  isTargetSlotVisible(_monster:MonsterModel) { return true }

  private closestLockTarget() {
    let nearest:MonsterModel|undefined
    let distance=Infinity
    for(const model of this.reticleTargets) {
      const d=flatDistance(this.p,model.root.position)
      if(d<distance) { nearest=model; distance=d }
    }
    return nearest
  }

  selectLockTarget(monster: MonsterModel, toggle = false) {
    if (this.outcome || this.drinking || this.sniperReloading || this.tamaFatigue || !this.reticleTargets.includes(monster)) return
    this.lockedMonster = toggle && this.lockedMonster===monster ? undefined : monster
  }
  protected clearLockTarget() { this.lockedMonster=undefined }

  protected defaultLockTarget() { return this.monster }
  private get aimedMonster() { return this.lockedMonster ?? this.defaultLockTarget() }
  get rageLabel() { return '怒り' }
  get statusNotice() { return '' }
  get bossResource(): number | undefined { return undefined }
  get attentionLevel(): number | undefined { return undefined }
  get mudSeconds() { return 0 }
  get dodgeLockSeconds() { return 0 }
  protected get staminaRecoveryScale() { return 1 }
  protected get walkingScale() { return 1 }
  protected get attackRecoveryScale() { return 1 }
  protected get playerJustGuarding() { return this.preciseGuardReady && this.stamina>0 }
  protected onPlayerAttack() {}
  protected readPlayerRestraint(_input:BattleInput,_dt:number) { return false }
  protected holdPlayerRestraint(dt:number) {
    this.guard=false; this.missJustGuard()
    this.windPushDistance=0; this.shove.set(0,0,0)
    this.setPlayer('hit'); this.playerHitDuration=.12; this.chargeValue=0
    if(this.naganotama)this.hunter.poseNaganotama(dt,'hurt',0,0)
    else if(this.flareModel)this.flareModel.pose('Hit',dt,.52)
    else this.hunter.pose('hit',.52,dt,0,0)
  }
  protected get preciseGuardReady() { return this.guarding && this.elapsed<=this.justGuardUntil+1e-9 }
  protected get playerHitImmune() { return this.immune>0 || this.playerState==='down' || this.playerState==='rise' }
  protected bossPartEnabled(_part:MonsterModel['parts'][number]) { return true }
  protected strikeRangedObstacle(_a:Vector3,_b:Vector3,_damage:number) { return false }
  protected rangedBossDamage(damage:number,_ranged:boolean) { return damage }
  protected get movementPenalty() { return 1 }
  protected get extraAttackTarget(): Vector3 | undefined { return undefined }
  protected get playerStateTime() { return this.playerHost?.pt??this.pt }
  protected get playerRolling(): boolean { return (this.playerHost ?? this).playerState==='dodge' }
  protected get dodgeDirection() { return this.roll }
  protected get playerCollisionImmune() { return this.playerHost?.dodgeInvulnerable??this.dodgeInvulnerable }
  get guardBroken() { return this.playerState==='guardBreak' }

  protected timeToRecoverStamina(target:number):number {
    if(this.playerHost) return this.playerHost.timeToRecoverStamina(target)
    const missing=Math.max(0,target-this.stamina)
    if(missing===0) return 0
    const slowTime=Math.max(0,this.guardRecoveryUntil-this.elapsed-this.staminaDelay)
    const slowed=Math.min(missing,slowTime*staminaRecovery.guardRate)
    return this.staminaDelay+slowed/staminaRecovery.guardRate+(missing-slowed)/staminaRecovery.normalRate
  }
  private get swingDodgeAfter() {
    return this.strike.windup+this.strike.active+(this.charged?0:.06)+(this.prankster?pranksterRecovery:0)+.105*(this.attackRecoveryScale-1)
  }

  protected get playerEvadeDelay():number {
    if(this.playerHost) return this.playerHost.playerEvadeDelay
    if(this.naganotama) {
      if(this.tamaFatigue) return this.tamaFatigue
      if(this.tamaFieldFollowing) return .2
      if(this.playerState==='swing') return Math.max(0,tama.beamRecovery-this.pt)
    }
    if(this.playerState==='tachi' && this.tachi?.action){
      const move=tachiMoves[this.tachi.action]
      const cancel=this.tachi.action.startsWith('Slash')?move.beats[0]?.[1]:undefined
      return Math.max(0,(cancel??move.duration)-this.pt)
    }
    switch (this.playerState) {
      case 'swing': return Math.max(0,(this.naganotama ? tama.beamRecovery : this.sniper ? this.sniperRecovery : this.swingDodgeAfter)-this.pt)
      case 'cast': {
        const cast=this.flare?.cast
        return cast?Math.max(0,Math.min(cast.duration,cast.release+cast.dodgeDelay*this.attackRecoveryScale)-this.pt):0
      }
      case 'skill': return Math.max(0,(this.sniper?sniper.stepDuration:this.mimic?mimicCastDuration:(this.flare?emberHop.duration:this.prankster?firecrackerDash.dodgeAfter:advancingSlash.dodgeAfter))-this.pt)
      case 'reload': return Math.max(0,sniper.manualReloadTime-this.pt)
      case 'drink': return Math.max(0,healingPotion.duration-this.pt)
      case 'dodge': return Math.max(0,dodgeTiming.duration-this.pt)
      case 'hit': return Math.max(0,this.playerHitDuration-this.pt)
      case 'guardBreak': return Math.max(0,guardBreakDuration-this.pt)
      case 'down': return Math.max(0,1.28-this.pt)
      case 'rise': return Math.max(0,.49-this.pt)
      default: return 0
    }
  }
  get fieldDarkness() { return 0 }
  get field() { return this.arena }
  get defeatDuration() { return 1.65 }
  get cameraFlightHeight() { return 0 }
  protected get bossGroundRadius() { return this.monster.data.radius }
  protected get guarding() { return this.playerHost?.guard??this.guard }
  protected get attackDamageMultiplier() { return this.monster.data.power*(this.rage?1.1:1) }

  private setPlayer(state: FighterState) {
    if(this.playerState==='tachi' && state!=='tachi' && this.tachi){
      if(this.tachi.action==='Read'){this.skillReadyAt=this.elapsed+4;this.tachi.voice('miss')}
      this.tachi.action=undefined
      this.fx.endBlade()
    }
    if(state!=='free' && state!=='swing') this.sniperReloadQueued=false
    if(this.drinking) {
      this.hunter.hidePotion()
      this.flareModel?.hidePotion()
    }
    this.playerState=state
    this.previousBladeSwing=this.continuousBlade=false
    if(state==='swing'||state==='cast'||state==='skill'&&(this.mimic||!this.sniper&&!this.flare))this.onPlayerAttack()
    if (state==='hit') this.playerHitDuration=.42
    this.pt=0
  }
  protected setBoss(state: BossState) { this.bossState=state; this.bt=0 }
  private useStamina(cost: number) {
    if (this.stamina < cost) return false
    this.stamina -= cost; this.staminaDelay = staminaRecovery.delay; return true
  }
  protected moveEntity(pos: Vector3, motion: Vector3, speed: number, radius: number, target: Vector3, targetRadius: number) {
    pos.addScaledVector(motion,speed)
    this.arena.resolve(pos,radius)
    if(targetRadius===0) return
    const dist = flatDistance(pos,target), min = radius+targetRadius
    if (dist < min) {
      const x = pos.x-target.x, z=pos.z-target.z
      pos.x = target.x + (dist ? x/dist : 1)*min; pos.z = target.z+(dist ? z/dist : 0)*min
      this.arena.resolve(pos,radius)
    }
  }
  private missJustGuard(time=this.elapsed) {
    if(this.justGuardUntil===-Infinity) return
    this.justGuardReadyAt=time+justGuard.missCooldown
    this.justGuardUntil=-Infinity
  }
  private updatePlayer(dt: number,input: BattleInput,viewYaw: number) {
    input.movement(this.move)
    if(this.reverseMovement>0) { this.move.x*=-1; this.move.y*=-1 }
    const magic=this.flare
    const reaper=this.reaper
    if(reaper) this.hunter.reaperBlood=reaper.bloodActive(this.elapsed)
    const chargeCancelled=input.takeChargeCancel()
    const releasedCharge=input.takeChargeRelease() && !chargeCancelled
    if (chargeCancelled && this.playerState==='charge') this.setPlayer('free')
    const magnitude=Math.hypot(this.move.x,this.move.y)
    const dir=this.direction.set(-Math.cos(viewYaw)*this.move.x-Math.sin(viewYaw)*this.move.y,0,Math.sin(viewYaw)*this.move.x-Math.cos(viewYaw)*this.move.y)
    const target=this.lockTarget
    const extraTarget=this.extraAttackTarget
    const angle = yawTo(this.p,extraTarget??target)
    let pose: HunterPose='idle', phase=0
    const wasGuarding=this.guard
    const guardPressed=input.take('guard')
    const guardHeld=input.held('guard')
    this.guard=false
    if(this.elapsed>this.justGuardUntil+1e-9) this.missJustGuard(this.justGuardUntil)
    // A fresh press implies the old one was released, even between simulation steps.
    else if(!wasGuarding || !guardHeld || guardPressed || this.playerState!=='free') this.missJustGuard()
    this.chargeValue=0
    if(this.tachi && this.updateTachi(dt,input,angle,dir,magnitude,guardHeld||guardPressed)) return
    if(this.naganotama && this.updateTamaChannel(dt,input,dir,magnitude,angle)) return
    if(this.sniperReloading) {
      this.updateSniperReload(dt,input)
      return
    }
    if(this.sniperNeedsReload && this.playerState==='swing' && input.take('charge')) this.sniperReloadQueued=true
    if(this.sniper && !this.sniperNeedsReload && this.sniperReload>0) input.take('charge')
    if (this.drinking) {
      input.clearCombatBuffer()
      if(reaper) input.cancelGestures()
      if (this.pt+1e-9>=healingPotion.duration) {
        const restored=Math.min(healingPotion.hp,this.weapon.hp-this.hp)
        this.hp+=restored
        this.setPlayer('free')
        this.fx.heal(this.p,restored)
        if(this.flareModel) this.flareModel.pose('Idle',0)
        else this.hunter.pose('idle',0,dt,0,0)
      } else if(this.tachi)this.hunter.tachiModel?.pose('Drink',dt,this.tachi.ki,this.fx.limit,this.pt)
      else if(this.flareModel) this.flareModel.drink(this.pt)
      else this.hunter.pose('drink',this.pt/healingPotion.duration,dt,0,0)
      return
    }
    const requestedSkill=!this.tachi && input.take('skill') && !this.naganotama
    const mimic=this.mimic
    if(this.sniperRetained>0 && this.elapsed>this.sniperDecayAt) {
      this.sniperRetained=Math.max(0,this.sniperRetained-sniper.decayPerSecond*Math.min(dt,this.elapsed-this.sniperDecayAt))
    }
    if(this.playerState==='skill' && this.pt+1e-9>=(this.sniper?sniper.stepDuration:mimic?mimicCastDuration:this.activeSkill.duration)) {
      this.setPlayer('free')
    }
    const canDodge = this.playerState==='free' || this.playerState==='charge' ||
      (this.playerState==='swing' && this.pt > (this.naganotama ? tama.beamRecovery : this.sniper ? this.sniperRecovery : this.swingDodgeAfter)) ||
      (this.playerState==='cast' && magic?.canDodge(this.pt) && (this.attackRecoveryScale===1||this.playerEvadeDelay<1e-9)) ||
      (this.playerState==='skill' && !magic && !this.sniper && this.pt+1e-9>=(mimic?mimicCastDuration:(this.prankster?firecrackerDash.dodgeAfter:advancingSlash.dodgeAfter)))
    if (this.guardBroken) input.clearCombatBuffer()
    if ((this.sniper && this.playerState==='charge') || this.dodgeLockSeconds>0) input.take('dodge')
    else if (canDodge && input.take('dodge') && this.useStamina(20)) {
      input.clearCombatBuffer()
      this.startDodge(dir,magnitude)
    }
    if(this.sniper && this.playerState==='charge' && requestedSkill && !this.skillCooldown) this.beginSniperStep(dir,magnitude)
    if(reaper && this.playerState==='dodge' && this.pt>=dodgeTiming.duration-.14 && input.has('attack')) {
      this.startShadowReap(input)
    }
    if (this.playerState==='free') {
      // Even a tap that starts and ends between simulation steps can guard that step.
      this.guard=(guardHeld || guardPressed) && this.stamina>0
      if (this.guard && guardPressed && this.elapsed+1e-9>=this.justGuardReadyAt) {
        this.justGuardUntil=this.elapsed+(mimic?mimicGuardWindow:justGuard.window)
      }
      if(!this.guard && this.sniperNeedsReload && (input.take('charge') || this.sniperReloadQueued)) {
        this.setPlayer('reload')
        this.fx.sound('guard-raise',this.p)
        this.updateSniperReload(dt,input)
        return
      }
      if (this.guard && !wasGuarding) {
        this.fx.sound('guard-raise',this.p)
      }
      if (!this.guard && !reaper && requestedSkill && !this.skillCooldown && !this.prankster?.mark &&
        (!mimic || mimic.canSummon(this.elapsed))) {
        input.clearCombatBuffer()
        if(mimic) {
          const summoned=mimic.summon(this.elapsed,this.p,this.playerYaw,this.aimedMonster)
          if(summoned) {
            this.setPlayer('skill')
            this.fx.sound('magic-shot',summoned.position)
            this.fx.burst(summoned.position,megane[summoned.color].color,false,.4)
          }
        } else if(this.sniper) this.beginSniperStep(dir,magnitude)
        else this.beginSkill(dir,magnitude)
      } else {
        if (magnitude>0 || this.lock) {
          const aim=this.lock ? angle : Math.atan2(dir.x,dir.z)
          this.playerYaw += wrap(aim-this.playerYaw)*Math.min(1,dt*16)
        }
        const shot = input.has('attack') || !!magic && input.held('attack')
        const charge = input.has('charge') && (!this.sniper || (!this.sniperNeedsReload && !this.sniperReload))
        if (!this.guard && extraTarget && (shot || charge)) this.playerYaw=yawTo(this.p,extraTarget)
        const aimed = !!extraTarget || this.lock || Math.abs(wrap(angle-this.playerYaw))<.60
        if (!this.guard && reaper && this.beginReaperAction(input)) {
          pose='swing'
        } else if (!this.guard && magic?.begin(shot,charge,this.elapsed,aimed)) {
          input.clearCombatBuffer()
          if(aimed) this.playerYaw=angle
          this.setPlayer('cast')
          if(magic.cast?.spell) {
            const { radius,release,color }=magic.cast.spell
            this.fx.sound('magic-charge',this.p)
            this.fx.ring(this.p,radius,radius,release,color,.47)
          }
        } else if (!this.guard && this.naganotama && shot && this.useStamina(tama.beamCost)) {
          input.clearCombatBuffer()
          if(aimed) this.playerYaw=angle
          this.setPlayer('charge')
          this.fx.sound('beam-charge',this.p)
        } else if (!this.guard && !this.tachi && !this.naganotama && !magic && !reaper && shot && this.useStamina(5)) {
          input.clearCombatBuffer()
          if(this.sniper) this.queueSniperShot(0,true)
          else this.beginSwing(0,false)
        } else if (!this.guard && !this.tachi && !this.naganotama && !magic && !reaper && charge && this.useStamina(this.sniper?sniper.chargeCost:12)) {
          input.clearCombatBuffer()
          this.setPlayer('charge')
          if(this.sniper) {
            this.pt=sniperChargeTime(this.sniperRetained)
            this.sniperRetained=0
          }
          this.fx.sound(this.prankster || this.sniper?'magic-charge':'sword-charge',this.p)
        } else {
          pose=this.guard?'guard':magnitude>0?'run':'idle'
          this.moveEntity(this.p,dir,(this.guard?1.7:this.weapon.walk*this.walkingScale)*this.movementPenalty*dt,.44,this.m,this.bossGroundRadius)
        }
      }
    }
    if(!this.guard) this.missJustGuard()
    if(this.playerState==='skill' && this.sniper) {
      const travel=Math.min(dt,Math.max(0,sniper.stepDuration-this.pt+dt))
      this.moveEntity(this.p,this.skillDirection,travel*sniper.stepDistance/sniper.stepDuration*this.movementPenalty,.44,this.m,this.bossGroundRadius)
      this.playerYaw=angle
      pose='run'; phase=0
    } else if(this.playerState==='skill' && mimic) {
      pose='swing'
      phase=3*clamp(this.pt/mimicCastDuration,0,1)
    } else if (this.playerState==='skill') {
      this.moveSkill(dt,this.activeSkill)
      if(!magic) {
        pose='swing'
        const { windup,activeUntil,duration }=this.prankster?firecrackerDash:advancingSlash
        phase=this.pt<windup ? this.pt/windup : this.pt<activeUntil ? 1+(this.pt-windup)/(activeUntil-windup) :
          2+clamp((this.pt-activeUntil)/(duration-activeUntil),0,1)
        if(this.pt>=windup && this.pt-dt<windup) this.fx.sound('sword-light',this.p)
      }
    }
    if(this.playerState==='charge' && this.naganotama) {
      this.playerYaw+=(this.lock?wrap(angle-this.playerYaw):0)*Math.min(1,14*dt)
      this.chargeValue=clamp(this.pt/tama.beamTime,0,1)
      this.moveEntity(this.p,dir,this.weapon.walk*.55*this.walkingScale*this.movementPenalty*dt,.44,this.m,this.bossGroundRadius)
      pose='charge'
      if(!input.held('attack') || this.pt>=tama.beamTime+.7) {
        const start=this.tamaOrigin.copy(this.p); start.y+=1.37
        const direction=this.tamaHeading
        if(this.lock || extraTarget) {
          const aim=extraTarget??this.targetingPointFor(this.aimedMonster)
          direction.subVectors(aim,start).normalize()
        } else forward(this.playerYaw,direction)
        this.tamaBeam={ratio:this.chargeValue,end:new Vector3().copy(start).addScaledVector(direction,tama.beamRange)}
        this.setPlayer('swing')
      }
    } else if(this.playerState==='charge' && this.sniper) {
      this.chargeValue=sniperChargeRatio(this.pt)
      this.playerYaw=angle
      pose='charge'; phase=this.chargeValue
      if (releasedCharge || !input.held('charge')) this.queueSniperShot(this.chargeValue,false)
    } else if (this.playerState==='charge') {
      const charge=mimic?mimicCharge:this.prankster ? (this.prankster.mark?.quickCharge?quickHeavyPellet:heavyPellet) : greatswordCharge
      this.chargeValue=clamp(this.pt/charge.fullTime,.015,1); phase=this.chargeValue
      this.playerYaw += wrap(angle-this.playerYaw)*dt*(this.lock?10:2.5)
      const chargeWalk=this.prankster?this.weapon.walk*.55:1.1
      this.moveEntity(this.p,dir,dt*chargeWalk*this.walkingScale*this.movementPenalty,.44,this.m,this.bossGroundRadius)
      pose='charge'
      if (releasedCharge || !input.held('charge') || this.pt>=charge.autoReleaseTime) {
        this.power=this.chargeValue===1?charge.fullPower:this.pt>=charge.partialTime?charge.partialPower:1
        this.beginSwing(3,true)
      }
    }
    if(this.playerState==='swing' && this.naganotama) {
      pose='swing'
      if(this.pt>=tama.beamRecovery*this.attackRecoveryScale) {this.setPlayer('free');pose='idle'}
    } else if(this.playerState==='swing' && this.sniper) {
      pose='swing'; phase=1+Math.min(2,this.pt/this.sniperRecovery*2)
      if(this.pt>=this.sniperRecovery*this.attackRecoveryScale) { this.setPlayer('free'); pose='idle' }
    } else if (this.playerState==='swing') {
      pose='swing'
      const s=this.strike, duration=s.windup+s.active+s.recovery*this.attackRecoveryScale
      if (this.pt >= s.windup && this.pt - dt < s.windup) {
        this.fx.sound(this.prankster?'magic-shot':this.charged || this.combo===2 ? 'sword-heavy' : 'sword-light',this.p)
        if(reaper?.strike===deathline) {
          this.fx.ring(this.p,.5,2.25,.45,0xf63264,.65)
          this.fx.burst(this.p,0xfb265e,true,.65)
        }
      }
      phase=this.pt<s.windup ? this.pt/s.windup : this.pt<s.windup+s.active ? 1+(this.pt-s.windup)/s.active : 2+clamp((this.pt-s.windup-s.active)/s.recovery,0,1)
      if (phase<1 && reaper?.strike!==shadowReap) {
        const markedTarget=reaper?.strike===markSlash ? reaper.markTarget : reaper?.strike===markReap ? reaper.mark?.target : undefined
        if(markedTarget) {
          this.playerYaw += wrap(yawTo(this.p,markedTarget.root.position)-this.playerYaw)*Math.min(1,10*dt)
        } else if (extraTarget || this.lock || (flatDistance(this.p,target)<(this.prankster?8:4) && Math.abs(wrap(angle-this.playerYaw))<1.1)) {
          this.playerYaw += wrap(angle-this.playerYaw)*Math.min(1,10*dt)
        }
      }
      if (phase>.72 && phase<1.67) this.moveEntity(this.p,forward(this.playerYaw,this.delta),s.lunge*this.movementPenalty*dt,.44,this.m,this.bossGroundRadius)
      if (this.pt>=duration) {
        if (this.combo<2 && !this.charged && input.has('attack') && this.useStamina(5)) {
          input.clearCombatBuffer()
          if(reaper) this.beginReaperStrike(this.combo+1)
          else this.beginSwing(this.combo+1,false)
          phase=0
        } else { this.setPlayer('free'); pose='idle'; phase=0 }
      }
    }
    if (this.playerState==='dodge') {
      pose='dodge'; phase=clamp(this.pt/dodgeTiming.duration,0,1)
      this.moveEntity(this.p,this.roll,this.weapon.roll*(1-dodgeTiming.slowdown*phase)*dt,.44,this.m,this.bossGroundRadius)
      if (phase>=1) {
        if(this.tachi)this.tachi.drawUntil=this.elapsed+.35
        this.setPlayer('free'); pose='idle'
      }
    }
    if (this.playerState==='hit' || this.playerState==='guardBreak' || this.playerState==='down' || this.playerState==='rise') {
      const broken=this.playerState==='guardBreak'
      pose=this.playerState==='guardBreak'?'hit':this.playerState
      const duration=broken?guardBreakDuration:pose==='hit'?this.playerHitDuration:pose==='down'?.79:.49
      phase=clamp(this.pt/duration,0,1)
      if (pose==='hit' && this.windPushDistance>0) {
        const travel=clamp(this.pt/.4,0,1)
        const previous=clamp((this.pt-dt)/.4,0,1)
        const ease=(t:number)=>1-(1-t)**2
        this.moveEntity(this.p,this.shove,this.windPushDistance*(ease(travel)-ease(previous)),.44,this.m,this.bossGroundRadius)
        if(travel===1) this.windPushDistance=0
      } else if (pose!=='rise' && this.pt<.24) this.moveEntity(this.p,this.shove,(pose==='down'?5:3)*dt,.44,this.m,this.bossGroundRadius)
      if (phase>=1) this.setPlayer(pose==='down'?'rise':'free')
    }
    const yawBefore=this.hunter.root.rotation.y
    this.orientPlayerModel(pose,dir,dt)
    if(this.tachi){
      const forwardSpeed=dir.x*Math.sin(this.playerYaw)+dir.z*Math.cos(this.playerYaw)
      const side=dir.x*Math.cos(this.playerYaw)-dir.z*Math.sin(this.playerYaw)
      const walking=pose==='run'
      const name=walking?(forwardSpeed<-.42?'Back':Math.abs(side)>.53?(side>0?'StrafeL':'StrafeR'):magnitude>.65?'Run':'Walk')
        :pose==='dodge'?this.tachiDodge:pose==='guard'?(this.elapsed<this.tachi.lastDefense?'JustGuard':'Guard')
        :pose==='hit'?(this.guardBroken?'Stagger':'Hit'):pose==='down'?'Down':pose==='rise'?'Rise'
        :Math.abs(wrap(this.playerYaw-yawBefore))>.15?'Turn':'BattleIdle'
      if(this.elapsed<.62 && (pose==='idle'||walking)){
        if(this.elapsed-dt<.01)this.fx.sound('tachi-draw',this.p,.72)
        this.hunter.tachiModel?.pose('Draw',dt,this.tachi.ki,this.fx.limit,this.elapsed)
      }else this.hunter.tachiModel?.pose(name,dt,this.tachi.ki,this.fx.limit,walking||pose==='idle'||pose==='guard'?undefined:this.pt)
      return
    }
    if(this.naganotama) {
      this.hunter.poseNaganotama(dt,pose==='charge'||pose==='swing'?'beam':pose==='hit'||pose==='down'?'hurt':'float',
        pose==='swing'?Math.max(0,.65-this.pt*2.4):this.chargeValue,magnitude)
      return
    }
    if(magic) {
      const hopProgress=clamp(this.pt/emberHop.moveDuration,0,1)
      this.flareModel!.root.position.y=this.playerState==='skill' ? .32*Math.sin(Math.PI*hopProgress) : 0
      if(this.playerState==='skill') {
        this.flareModel!.pose('Dodge',dt,.60*hopProgress)
        return
      }
      const cast = magic.cast
      if(this.playerState==='cast' && cast) {
        this.flareModel!.pose(cast.clip,dt,this.pt)
        const released=magic.release(this.pt)
        if(released?.spell) {
          const spell=released.spell
          this.fx.sound(spell.sound,this.p)
          this.fx.ring(this.p,spell.radius*.95,spell.radius,.55,spell.color)
          this.fx.ring(this.p,.3,spell.radius,.38,spell.color)
          this.fx.burst(this.p,spell.color,true,spell.radius*.55)
          if(this.resolveSpellAfterBossStep) this.spellAfterBoss=spell
          else this.strikeWithFlare(spell)
        } else if(released) {
          this.flareModel!.hand.getWorldPosition(this.magicOrigin)
          magic.launch(this.magicOrigin,this.playerYaw,released.aimed?this.magicLockPoint():undefined)
          this.fx.sound('magic-shot',this.magicOrigin)
        }
        if(this.pt>=cast.release+(cast.duration-cast.release)*this.attackRecoveryScale) {
          magic.cast=undefined
          this.setPlayer('free')
        }
      } else {
        magic.cast=undefined
        const clip = { idle:'Idle',run:'Run',guard:'Guard',dodge:'Dodge',hit:'Hit',down:'Hit',rise:'Idle',swing:'Idle',charge:'Idle',drink:'Drink' }[pose]
        const time=pose==='dodge'?(this.dodgeBack?1-phase:phase)*.65:undefined
        if (this.flareModel!.pose(clip,dt,time) && magnitude > .18) {
          this.fx.sound('footstep',this.p,.75+.25*magnitude)
        }
      }
      return
    }
    if (this.hunter.pose(pose,phase,dt,this.combo,this.sniper && this.playerState==='skill'?1:magnitude,this.dodgeBack,this.playerState==='skill')) this.fx.sound('footstep',this.p,.75+.25*magnitude)
    if(mimic || this.sniper) return
    this.previousA.copy(this.bladeA); this.previousB.copy(this.bladeB)
    this.hunter.blade(this.bladeA,this.bladeB)
    this.continuousBlade=this.previousBladeSwing && pose==='swing'
    this.previousBladeSwing=pose==='swing'
    if (!this.prankster && pose==='swing' && phase>.98 && phase<1.99) {
      const tint=reaper && (reaper.strike===deathline || this.hunter.reaperBlood ? 0xff416c : reaper.strike===soulSiphon ? 0xc38cf2 : 0xf9bdc9)
      this.fx.blade(this.bladeA,this.bladeB,this.charged && this.power>1,tint)
    }
    else this.fx.endBlade()
  }
  private orientPlayerModel(pose:HunterPose, direction:Vector3, dt:number) {
    const rotation=this.hunter.root.rotation
    if (this.lock || this.playerState!=='free' || (pose!=='run' && pose!=='idle')) {
      this.walkVisual=undefined
      rotation.y=this.playerYaw
      return
    }
    if (pose==='run') {
      const heading=Math.atan2(direction.x,direction.z)
      if (!this.walkVisual || Math.abs(wrap(heading-this.walkVisual.target))>.08) {
        const turn = Math.abs(wrap(heading-rotation.y))
        const sharp = clamp((turn-Math.PI/4)/(Math.PI/2),0,1)
        this.walkVisual={target:heading,remaining:.065-.033*sharp}
      } else this.walkVisual.target=heading
    }
    if (!this.walkVisual) return
    const {target,remaining}=this.walkVisual
    rotation.y+=wrap(target-rotation.y)*(remaining>dt?dt/remaining:1)
    this.walkVisual.remaining=Math.max(0,remaining-dt)
  }
  private beginSkill(direction:Vector3,magnitude:number) {
    const magic=this.flare
    this.skillReadyAt=this.elapsed+this.activeSkill.cooldown
    this.skillBlocked=false
    this.skillTargets.clear()
    this.setPlayer('skill')
    if(magnitude>.13) this.skillDirection.copy(direction).normalize()
    else forward(this.prankster && this.lock?yawTo(this.p,this.lockTarget):this.playerYaw,this.skillDirection).multiplyScalar(magic ? -1 : 1)

    if(magic) {
      magic.plantEmber(this.p,this.elapsed)
      this.fx.sound('dodge',this.p)
    } else {
      this.playerYaw=Math.atan2(this.skillDirection.x,this.skillDirection.z)
      this.combo=0
      this.charged=false
    }
  }

  private moveSkill(dt:number, skill:{moveDuration:number;distanceRatio:number}) {
    if(this.skillBlocked) return
    const fraction=(clamp(this.pt,0,skill.moveDuration)-clamp(this.pt-dt,0,skill.moveDuration))/skill.moveDuration
    if(fraction<=0) return
    const distance=this.weapon.roll*rollTravelTime*skill.distanceRatio*fraction*this.movementPenalty
    this.skillPosition.copy(this.p).addScaledVector(this.skillDirection,distance)
    this.moveEntity(this.p,this.skillDirection,distance,.44,this.m,this.bossGroundRadius)
    if(flatDistance(this.p,this.skillPosition)>1e-4) this.skillBlocked=true
  }

  private explodeEmber(magic:FlareCombat) {
    const position=magic.releaseEmber(this.elapsed)
    if(!position) return
    const { radius,color,damageRatio }=emberHop
    this.fx.sound('flare-1',position)
    this.fx.ring(position,.25,radius,.36,color)
    this.fx.burst(position,color,false,radius*.55)
    this.strikeWithMagic(center=>flatDistance(position,center)**2/radius**2,
      Math.round(flareSpells[0].damage*damageRatio),'残火跳び')
  }

  private plantFirecracker(prankster:PranksterCombat) {
    const {windup,activeUntil,reach}=firecrackerDash
    if(prankster.mark || this.pt<windup || this.pt>activeUntil) return
    const volume:HitVolume=(center,radius)=>{
      const angle=Math.abs(wrap(yawTo(this.p,center)-this.playerYaw))
      if(angle>1.1) return Infinity
      const horizontal=Math.max(0,flatDistance(this.p,center)-reach)
      const vertical=center.y-clamp(center.y,.35,1.74)
      return (horizontal**2+vertical**2)/radius**2
    }
    const target=this.reticleTargets.filter(model=>!this.skillTargets.has(model) && this.findStrike(model,volume))
      .sort((a,b)=>flatDistance(this.p,a.root.position)-flatDistance(this.p,b.root.position))[0]
    const part=target && this.findStrike(target,volume)
    if(!target || !part) return
    this.skillTargets.add(target)
    if(!this.acceptsFirecracker(target)) return
    const fromBehind=Math.abs(wrap(yawTo(target.root.position,this.p)-target.root.rotation.y))>2.04
    prankster.plant(target,this.hitPoint.copy(this.p).setY(part.center.y),this.elapsed,fromBehind)
    this.fx.ring(this.p,.35,1.3,.26,0xffad5c)
    this.fx.sound('guard-raise',this.p)
  }

  acceptsFirecracker(target:MonsterModel) {
    return target!==this.monster || this.acceptBossDamage()
  }

  private resetTama() {
    this.tamaZone=undefined
    this.tamaBeam=undefined
    this.tamaHold=this.tamaStepLeft=this.tamaSpentUntil=this.tamaReadyAt=0
    this.tamaPressReady=true
    this.tamaVisual?.hide()
  }

  private updateTamaChannel(dt:number,input:BattleInput,dir:Vector3,magnitude:number,angle:number) {
    if(this.tamaFatigue>1e-8) {
      input.clearCombatBuffer()
      input.take('guard'); input.take('skill'); input.take('potion')
      this.hunter.poseNaganotama(dt,'spent',0,0)
      return true
    }
    const held=input.held('skill')
    if(!held) {this.tamaPressReady=true;this.tamaHold=0}
    if(this.tamaZone?.follows && (!held || this.playerState!=='free')) {
      this.tamaZone.follows=false
      this.tamaStepLeft=0
      input.clearCombatBuffer()
    }
    if(held && this.tamaPressReady && !this.tamaZone && !this.tamaFieldCooldown && this.playerState==='free' && !input.held('guard')) {
      this.tamaHold+=dt
      if(this.tamaHold+1e-8>=tama.hold && this.useStamina(tama.fieldCost)) {
        this.tamaZone={center:this.p.clone(),start:this.elapsed,tick:this.elapsed+tama.tick,follows:true,usedStep:false}
        this.tamaPressReady=false
        this.tamaHold=0
        this.tamaReadyAt=this.elapsed+tama.cooldown
        this.fx.sound('magic-charge',this.p)
      }
    } else this.tamaHold=0
    const field=this.tamaZone
    if(!field?.follows) return false
    if(input.take('dodge') && !this.dodgeLockSeconds && !field.usedStep && this.useStamina(tama.stepCost)) {
      field.usedStep=true
      this.tamaStepLeft=tama.stepDuration
      if(magnitude>.15) this.tamaHeading.copy(dir).normalize()
      else forward(this.playerYaw,this.tamaHeading)
      this.fx.ring(this.p,.25,1.4,.28,tama.color)
      this.fx.burst(this.p,tama.color,false,.55)
    }
    input.clearCombatBuffer()
    input.take('guard'); input.take('skill')
    if(this.tamaStepLeft>0) {
      const step=Math.min(dt,this.tamaStepLeft)
      this.moveEntity(this.p,this.tamaHeading,step*tama.stepDistance/tama.stepDuration*this.movementPenalty,.44,this.m,this.bossGroundRadius)
      this.tamaStepLeft-=step
    } else this.moveEntity(this.p,dir,this.weapon.walk*tama.walkScale*this.walkingScale*this.movementPenalty*dt,.44,this.m,this.bossGroundRadius)
    if(this.lock || magnitude>0) this.playerYaw+=wrap((this.lock?angle:Math.atan2(dir.x,dir.z))-this.playerYaw)*Math.min(1,dt*16)
    this.hunter.root.rotation.y=this.playerYaw
    this.hunter.poseNaganotama(dt,'field',0,magnitude)
    field.center.copy(this.p)
    return true
  }

  private updateTamaDamage(){
    const beam=this.tamaBeam
    this.tamaBeam=undefined
    if(this.outcome) { this.tamaVisual?.hide(); return }
    if(beam){
      const start=this.tamaOrigin
      this.fx.pellet(start,beam.end,beam.ratio>=.65,tama.blastColor)
      this.fx.sound('beam-release',start)
      const volume=withContactAssist((center,r)=>pointSegmentSquared(center,start,beam.end)/(r+(beam.ratio>=.65?.24:.10))**2,'shot')
      this.tamaStrike(volume,Math.round(tama.beamMin+(tama.beamMax-tama.beamMin)*beam.ratio**1.25),'眼鏡光線',tama.blastColor)
    }
    const field=this.tamaZone
    if(!field || this.outcome) { this.tamaVisual?.hide(); return }
    if(field.follows && this.playerState!=='free') {
      field.follows=false
      this.tamaStepLeft=0
    }
    const left=this.tamaFieldSeconds
    const radius=tama.finalRadius+(tama.radius-tama.finalRadius)*clamp(left/tama.duration,0,1)
    const area=(size:number):HitVolume=> center=> flatDistance(center,field.center)**2/(size*size)
    if(left<=1e-8) {
      this.tamaVisual?.hide()
      this.tamaZone=undefined
      this.tamaHold=this.tamaStepLeft=0
      this.tamaSpentUntil=this.elapsed+tama.fatigue
      this.guard=false
      this.missJustGuard()
      this.controls?.clearCombatBuffer()
      if(['free','swing','charge','dodge','drink'].includes(this.playerState)) this.setPlayer('free')
      this.hunter.poseNaganotama(1/60,'spent',0,0)
      this.fx.ring(field.center,.32,tama.blastRadius,.47,tama.blastColor)
      this.fx.ring(field.center,tama.blastRadius,tama.blastRadius,.30,tama.color)
      this.fx.burst(field.center,tama.blastColor,true,1.7)
      this.fx.sound('beam-release',field.center,1)
      this.tamaStrike(area(tama.blastRadius),tama.blastDamage,'劇毒爆発',tama.blastColor,false,field.center,tama.blastRadius)
    } else {
      this.tamaVisual?.show(field.center,radius,left)
      if(this.elapsed+1e-8>=field.tick) {
        field.tick+=tama.tick
        this.tamaStrike(area(radius),tama.poisonDamage,'劇毒',tama.color,true,field.center,radius)
      }
    }
  }

  private tamaStrike(volume:HitVolume,damage:number,label:string,color:number,periodic=false,center?:Vector3,radius=0){
    if(this.outcome) return
    const hits=new Set<object>()
    for(const target of this.reticleTargets) {
      if(this.outcome || center && flatDistance(center,target.root.position)>radius) continue
      const test:HitVolume=center?()=>0:volume
      if(target===this.monster && this.usesPrimaryHurtbox) {
        const part=center?target.parts[0]:this.findStrike(target,test)
        if(part && this.acceptBossDamage()) this.applyMonsterHit(part,damage,label,color,periodic?0:.24,Infinity,periodic,true)
      } else this.strikeSecondary(damage,test,true,hits,label,{target,precision:true,periodic,onDamage:()=>{}})
    }
  }

  private beginTachi(action:Technique,angle:number){
    const t=this.tachi!
    this.setPlayer('tachi');t.begin(action)
    forward(angle+(action==='Riposte'?.83:0),this.tachiHeading)
    this.playerYaw=angle
    if(tachiMoves[action].beats.length)this.onPlayerAttack()
    if(action==='Read')this.fx.sound('tachi-sheathe',this.p,.55)
    if(action==='DrawCut')this.fx.sound('tachi-draw',this.p)
    this.fx.endBlade()
  }

  private updateTachi(dt:number,input:BattleInput,angle:number,dir:Vector3,magnitude:number,guard:boolean){
    const t=this.tachi!
    if(this.playerState==='tachi' && t.action){
      const action=t.action,move=tachiMoves[action]
      const lastBeat=move.beats.at(-1)?.[1]??move.duration
      const duration=lastBeat+(move.duration-lastBeat)*this.attackRecoveryScale
      if(this.pt+1e-9>=duration){
        if(action==='Read'){
          this.skillReadyAt=this.elapsed+4;t.voice('miss');this.beginTachi('Miss',this.playerYaw)
        }else{
          if(action.startsWith('Slash'))t.comboUntil=this.elapsed+.17
          this.setPlayer('free')
        }
      }else if(action.startsWith('Slash') && this.pt>move.beats[0]![1]){
        if(!this.dodgeLockSeconds && input.has('dodge') && this.stamina>=20){
          this.setPlayer('free');t.comboUntil=-1;return false
        }
        if(!this.skillCooldown && input.take('skill') && this.useStamina(15)){
          t.comboUntil=-1;this.beginTachi('Read',this.playerYaw)
        }
      }
    }
    if(this.playerState==='free' && !guard && !input.has('dodge')){
      const aim=this.lock || this.extraAttackTarget || Math.abs(wrap(angle-this.playerYaw))<.95 ? angle:this.playerYaw
      if(input.take('skill') && !this.skillCooldown && this.useStamina(15)){
        this.beginTachi('Read',aim)
      }else if(input.take('charge') && t.ki>=60){
        t.comboUntil=-1;this.beginTachi('Moon',aim)
      }else if(input.take('attack')){
        const draw=this.elapsed<=t.drawUntil && this.elapsed>=t.drawReady
        const next=this.elapsed<=t.comboUntil?t.nextCombo:0
        const action=draw?'DrawCut':(['Slash1','Slash2','Slash3'] as const)[next]
        if(draw)t.drawReady=this.elapsed+3
        t.nextCombo=draw?0:(next+1)%3;t.comboUntil=-1
        this.beginTachi(action,aim)
      }
    }
    if(this.playerState!=='tachi'||!t.action)return false
    const action=t.action,move=tachiMoves[action]
    if(this.pt>0 && move.travel){
      const end=action==='Moon'?.74:action==='DrawCut'?.25:action==='Riposte'?.23:move.beats[0]![1]
      const portion=clamp(this.pt/end,0,1)-clamp((this.pt-dt)/end,0,1)
      this.moveEntity(this.p,this.tachiHeading,portion*move.travel*this.movementPenalty,.44,this.m,this.bossGroundRadius)
    }
    this.hunter.root.rotation.y=this.playerYaw
    this.hunter.tachiModel?.pose(action,dt,t.ki,this.fx.limit,this.pt)
    return true
  }

  private tachiContact(){
    const t=this.tachi!
    if(!t.action || this.outcome || this.playerState!=='tachi')return
    const action=t.action, move=tachiMoves[action]
    const index=move.beats.findIndex(([from,to])=>this.pt>=from && this.pt<=to)
    if(index<0){this.continuousBlade=false;this.fx.endBlade();return}
    const [from,to,damage]=move.beats[index]!
    const p=clamp((this.pt-from)/(to-from),0,1)
    const sign=action==='Slash2' || index===1 ? -1:1
    const direction=this.playerYaw+sign*(p*2-1)*1.04
    const newBeat=index!==t.beat
    this.continuousBlade=!newBeat
    this.previousA.copy(this.bladeA);this.previousB.copy(this.bladeB)
    this.bladeB.copy(this.p).addScaledVector(forward(direction,this.delta),move.reach)
    this.bladeB.y+=action==='Slash2'?.68+1.55*p:1.45+.45*sign*(p-.5)
    this.bladeA.copy(this.p);this.bladeA.y+=1.32
    this.hunter.tachiModel?.directBlade(this.bladeB,this.bladeA)
    if(newBeat){
      t.beat=index;t.targets.clear();t.paid=false
      this.previousA.copy(this.bladeA);this.previousB.copy(this.bladeB)
      this.fx.sound(action==='Moon'?'tachi-moon':'tachi-cut',this.p,action==='Moon'&&index<2?.64:1)
      if(action==='Slash3'||action==='Moon'&&index===2)this.hunter.tachiModel?.petalsBurst()
    }
    this.fx.blade(this.bladeA,this.bladeB,action==='Moon',action==='Moon'&&index===2?0xff75ca:0xe842a7)
    const volume=this.bladeContactVolume(.15)
    const part=this.usesPrimaryHurtbox&&!t.targets.has(this.monster)?this.findStrike(this.monster,volume):undefined
    let dealt=0
    if(part && this.acceptBossDamage()){
      t.targets.add(this.monster)
      dealt=this.applyMonsterHit(part,Math.round(damage*part.config.multiplier),move.label,0xff86c9)
    }
    this.strikeSecondary(damage,volume,true,t.targets,move.label,{onDamage:(_enemy,_position,amount)=>{dealt+=amount}})
    if(dealt>0){
      if(!t.paid){t.paid=true;t.gain(move.gain)}
      if(action.startsWith('Slash'))t.metrics.normalDamage+=dealt
      else t.metrics.specialDamage+=dealt
    }
  }

  private get sniperRecovery() { return this.sniperQuick ? sniper.quickRecovery : sniper.recovery }

  private beginSniperStep(dir:Vector3,magnitude:number) {
    if(!this.useStamina(sniper.stepCost)) return
    if(this.playerState==='charge') {
      const charge=sniperChargeRatio(this.pt)
      this.sniperRetained=Math.max(0,charge-sniper.stepChargeCost)
      this.sniperDecayAt=this.elapsed+sniper.stepDuration+sniper.holdGrace
      this.resolveSniperShot(this.aimedMonster,charge,false,true)
    }
    this.skillReadyAt=this.elapsed+sniper.stepCooldown
    if(magnitude>0) this.skillDirection.copy(dir).normalize()
    else forward(yawTo(this.p,this.lockTarget),this.skillDirection).negate()
    this.setPlayer('skill')
    this.fx.sound('dodge',this.p)
    this.fx.ring(this.p,.28,1.55,.48,sniper.color)
  }

  private updateSniperReload(dt:number,input:BattleInput) {
    input.clearCombatBuffer()
    input.take('skill')
    this.hunter.pose('idle',this.sniperReloadProgress,dt,0,0,false,false,true)
    if(this.pt+1e-9<sniper.manualReloadTime) return
    this.sniperChamberEmpty=false
    this.fx.sound('metal-swipe',this.p,.65)
    this.setPlayer('free')
  }

  private queueSniperShot(charge:number,quick:boolean) {
    this.sniperPending={target:this.aimedMonster,charge,quick}
    this.sniperQuick=quick
    if(!quick) {
      this.sniperChamberEmpty=true
      this.sniperReadyAt=this.elapsed+sniperReloadTime(charge)
    }
    this.playerYaw=yawTo(this.p,this.lockTarget)
    this.setPlayer('swing')
  }

  private fireSniper() {
    const shot=this.sniperPending
    this.sniperPending=undefined
    if(shot) this.resolveSniperShot(shot.target,shot.charge,shot.quick,false)
  }

  protected sniperQuestDistanceScale(distance:number) { return sniperDistanceScale(distance) }

  private resolveSniperShot(target:MonsterModel,charge:number,quick:boolean,step:boolean) {
    if(this.outcome || !this.reticleTargets.includes(target)) return
    const start=this.hunter.sniperMuzzle(this.sniperStart)
    const aim=this.targetingPointFor(target)
    const {chance,damage}=sniperShot(charge)
    const hit=quick || charge>=1 || Math.random()<chance
    const end=this.sniperEnd.copy(aim)
    if(!hit) end.addScaledVector(forward(this.playerYaw+Math.PI*.5,this.delta),3.1).y+=1.1
    this.fx.pellet(start,end,charge>=.75,sniper.color)
    this.fx.sound(charge>=.75?'metal-swipe':'magic-shot',start)
    this.fx.burst(start,sniper.color,false,.28)
    const label=step?'仕切り直し':quick?'速射':'見極めショット'
    if(!hit) { this.fx.miss(aim,label); return }
    const distance=flatDistance(this.p,target.root.position)
    const fullDamage=Math.round((quick?sniper.quickDamage:damage)*this.sniperQuestDistanceScale(distance))
    const scaled=step?Math.round(fullDamage*.5):fullDamage
    if(this.strikeRangedObstacle(start,end,scaled))return
    const volume:HitVolume=(center,radius)=>center.distanceToSquared(aim)/Math.max(.05,radius)**2
    const part=this.findStrike(target,volume)
    if(!part || !this.acceptsFirecracker(target)) return
    if(target===this.monster && this.usesPrimaryHurtbox) {
      this.applyMonsterHit(part,scaled,label,sniper.color,.22,step?sniper.stepDamageCap:quick?1000:sniper.focusDamage,false,true)
    } else {
      const multi=!this.usesPrimaryHurtbox
      this.strikeSecondary(multi?scaled:scaled/part.config.multiplier,volume,true,new Set(),label,
        {target:target,precision:multi,onDamage:()=>{}})
    }
  }

  private firePellet(prankster:PranksterCombat) {
    const strike=this.strike
    if(this.playerState!=='swing' || this.struck || this.pt<strike.windup || this.pt>strike.windup+strike.active) return
    this.struck=true
    const range=this.charged?10.5:7.2
    const start=prankster.shotStart.copy(this.p)
    start.y+=1.49
    const direction=forward(this.playerYaw,prankster.shotDirection)
    const aimed=this.aimedMonster
    const extraTarget=this.extraAttackTarget
    const aim=extraTarget ?? (this.lock || Math.abs(wrap(yawTo(start,aimed.root.position)-this.playerYaw))<.56 ? this.targetingPointFor(aimed) : undefined)
    if(aim && (extraTarget || this.lock)) direction.subVectors(aim,start)
    else if(aim) direction.y=clamp((aim.y-start.y)/Math.max(1,flatDistance(start,aim)),-.45,.75)
    direction.normalize()
    let distance=range
    for(let step=.35;step<range;step+=.35) {
      if(this.arena.blocksGround(start.x+step*direction.x,start.z+step*direction.z,.06)) {
        distance=step
        break
      }
    }
    const end=prankster.shotEnd.copy(start).addScaledVector(direction,distance)
    const volume=withContactAssist((center,radius)=>pointSegmentSquared(center,start,end)/(radius+.16)**2,'shot')
    const target=this.reticleTargets.filter(model=>this.findStrike(model,volume))
      .sort((a,b)=>flatDistance(start,a.root.position)-flatDistance(start,b.root.position))[0]
    const part=target?this.findStrike(target,volume):undefined
    const full=this.charged && this.power>=heavyPellet.fullPower
    const close=!!part && flatDistance(start,part.center)<3.25
    const damage=strike.damage*this.power*(this.charged || close ? 1 : this.combo===2 ? .57 : .73)*pelletDamageScale
    const mark=prankster.mark?.target===target?prankster.mark:undefined
    const label=mark ? full?'爆竹大爆発':'爆竹起爆' : this.charged?'デカ玉撃ち':'パチンコ'
    const total=damage+(mark ? mark.power*(full?firecrackerDamage.full:firecrackerDamage.normal) : 0)
    this.fx.pellet(start,part?.center??end,this.charged)
    if(extraTarget && this.strikeSecondary(damage,volume)) return
    if(!target) {
      this.strikeSecondary(total,volume)
      return
    }
    this.hitTarget(target,volume,total,label,new Set(),(_model,position)=>{
      if(!mark) return
      prankster.clearMark()
      this.fx.ring(position,.28,full?3.4:1.8,.43,0xffb537)
      this.fx.burst(position,0xff6235,true,full?1.45:.8)
      this.fx.sound(full?'flare-2':'flare-1',position)
    })
  }

  private hitTarget(target:MonsterModel,volume:HitVolume,damage:number,label:string,targets:Set<object>,onDamage:SecondaryStrike['onDamage'],color=0xffaf58) {
    if(target!==this.monster || !this.usesPrimaryHurtbox) {
      this.strikeSecondary(damage,volume,true,targets,label,{target,onDamage})
      return
    }
    const part=this.findStrike(target,volume)
    if(!part) return
    targets.add(target)
    if(!this.acceptBossDamage()) return
    const dealt=this.applyMonsterHit(part,Math.round(damage*part.config.multiplier),label,color,label==='パチンコ'?.7:1,Infinity,false,true)
    if(dealt>0) onDamage(target,part.center,dealt)
  }

  private updateMimic(mimic:MimicCombat,dt:number) {
    if(this.outcome) return
    const targets=this.reticleTargets
    for(let i=mimic.shots.length-1;i>=0 && !this.outcome;i--) {
      const shot=mimic.shots[i]
      shot.age+=dt
      const position=shot.model.position
      if(!targets.includes(shot.target) && targets.length) {
        shot.target=targets.reduce((nearest,target)=>
          flatDistance(position,target.root.position)<flatDistance(position,nearest.root.position)?target:nearest,targets[0])
      }
      if(shot.age>=4.5 || !targets.length) {
        shot.model.removeFromParent()
        mimic.shots.splice(i,1)
        continue
      }
      // Wanda exposes its ground projection as its combat hitbox.
      const aim=shot.target===this.aimedMonster?this.magicLockPoint():this.targetingPointFor(shot.target)
      shot.previous.copy(position)
      const speed=7+15*Math.min(1,shot.age/.35)
      const offset=this.hitPoint.subVectors(aim,position)
      const distance=offset.length()
      if(distance>0) position.addScaledVector(offset,Math.min(1,speed*dt/distance))
      const yaw=yawTo(shot.previous,aim)
      if(shot.age>.10) shot.model.rotation.y+=wrap(yaw-shot.model.rotation.y)*Math.min(1,dt*22)
      const volume=withContactAssist((center,radius)=>pointSegmentSquared(center,shot.previous,position)/(radius+.32)**2,'shot')
      if(!this.findStrike(shot.target,volume)) continue

      const {label,color,burstDamage}=megane[shot.color]
      this.fx.ring(position,.23,1.85,.38,color)
      this.fx.burst(position,color,true,.9)
      this.fx.sound('flare-1',position)
      this.skillTargets.clear()
      this.hitTarget(shot.target,volume,burstDamage,'メガネ様・'+label,this.skillTargets,(target,_point,dealt)=>{
        if(shot.color==='green') {
          const restore=Math.min(this.weapon.hp-this.hp,meganeHealing.max,Math.round(dealt*meganeHealing.fraction))
          if(restore>0) {
            this.hp+=restore
            this.fx.heal(this.p,restore)
          }
        }
        if(shot.color==='purple') mimic.poisonTarget(target,this.elapsed)
      },color)
      shot.model.removeFromParent()
      mimic.shots.splice(i,1)
    }

    for(const [target,poison] of mimic.poison) {
      if(this.outcome || !this.reticleTargets.includes(target)) {
        mimic.poison.delete(target)
        continue
      }
      if(this.elapsed<poison.next) continue
      this.skillTargets.clear()
      this.hitTarget(target,()=>0,meganePoison.damage,'メガネ様・毒',this.skillTargets,()=>{},megane.purple.color)
      poison.next+=meganePoison.interval
      if(--poison.remaining===0) mimic.poison.delete(target)
    }

    if(this.outcome || this.playerState!=='swing' || this.struck ||
      this.pt<this.strike.windup || this.pt>this.strike.windup+this.strike.active) return
    mimic.origin.copy(this.p).y+=.94
    const volume=withContactAssist(biteVolume(mimic.origin,this.playerYaw),'melee')
    const damage=this.strike.damage*this.power
    const label=this.charged?'大噛みつき':'噛みつき'
    this.skillTargets.clear()
    if(this.strikeSecondary(damage,volume,false,this.skillTargets,label)) {
      this.struck=true
      return
    }
    const best=this.usesPrimaryHurtbox?this.findStrike(this.monster,volume):undefined
    if(!best) return
    this.struck=true
    if(this.acceptBossDamage()) this.applyMonsterHit(best,Math.round(damage*best.config.multiplier),label,mimicColor)
  }

  private strikeWithAdvancingSlash() {
    const { windup,activeUntil,reach,halfAngle,damageRatio }=advancingSlash
    if(this.outcome || this.pt<windup || this.pt>activeUntil) return
    const volume=withContactAssist((center,radius)=>{
      const bearing=Math.abs(wrap(yawTo(this.p,center)-this.playerYaw))
      const distance=flatDistance(this.p,center)
      const edgeAngle=Math.max(0,bearing-halfAngle)
      const along=clamp(distance*Math.cos(edgeAngle),0,reach)
      const horizontal=Math.hypot(distance*Math.sin(edgeAngle),distance*Math.cos(edgeAngle)-along)
      const low=Math.min(this.bladeA.y,this.bladeB.y), high=Math.max(this.bladeA.y,this.bladeB.y)
      const vertical=center.y-clamp(center.y,low,high)
      return (horizontal**2+vertical**2)/radius**2
    },'melee')
    const damage=this.weapon.swings[0].damage*damageRatio
    const best=!this.usesPrimaryHurtbox || this.skillTargets.has(this.monster) ? undefined : this.findStrike(this.monster,volume)
    const accepted=best && this.acceptBossDamage()
    if(best) this.skillTargets.add(this.monster)
    this.strikeSecondary(damage,volume,true,this.skillTargets)
    if(best && accepted) this.applyMonsterHit(best,Math.round(damage*best.config.multiplier),'踏み込み斬り')
  }

  protected targetingPointFor(monster:MonsterModel) { return monster.parts[0]?.center??monster.root.position }

  protected magicLockPoint() {
    if(this.extraAttackTarget) return this.magicAim.copy(this.extraAttackTarget)
    const monster=this.aimedMonster
    return this.magicAim.copy(this.targetingPointFor(monster))
  }

  protected magicPartBonus(_part: MonsterModel['parts'][number]) { return 1 }

  protected get resolveSpellAfterBossStep() { return false }

  private strikeWithFlare(spell: Spell) {
    return this.strikeWithMagic(center=>flatDistance(this.p,center)**2/spell.radius**2,spell.damage,spell.name)
  }

  private strikeWithMagic(volume:HitVolume,damage:number,spell?:string) {
    if(this.outcome) return -1
    const best=this.usesPrimaryHurtbox?this.findStrike(this.monster,volume):undefined
    const blocked=spell && best && !this.acceptBossDamage()
    const secondary=this.strikeSecondary(damage,volume,!!spell,undefined,spell)
    if(!spell && secondary) return secondary
    if(!best) return secondary || -1
    if(blocked || !spell && !this.acceptBossDamage()) return secondary
    return this.applyMonsterHit(best,this.magicBossDamage(damage)*this.magicPartBonus(best),spell??'エネルギーショット',spell?0xff9537:0xffb070,.40,Infinity,false,true)
  }

  private startDodge(direction: Vector3, magnitude: number) {
    if(this.tachi){
      const longitudinal=direction.x*Math.sin(this.playerYaw)+direction.z*Math.cos(this.playerYaw)
      const lateral=direction.x*Math.cos(this.playerYaw)-direction.z*Math.sin(this.playerYaw)
      this.tachiDodge=!magnitude||longitudinal<-.45?'RollB':Math.abs(lateral)>.55?(lateral>0?'RollL':'RollR'):'RollF'
      this.tachi.drawUntil=-1;this.tachi.comboUntil=-1
    }
    this.setPlayer('dodge')
    this.perfectDodgeAwarded=false
    if(this.reaper) this.reaper.shadowUntil=this.elapsed+dodgeTiming.duration+.22
    this.fx.sound('dodge',this.p)
    this.dodgeBack=magnitude===0
    if (this.dodgeBack) forward(this.playerYaw,this.roll).negate()
    else {
      this.roll.copy(direction).normalize()
      if(!this.tachi)this.playerYaw=Math.atan2(this.roll.x,this.roll.z)
    }
    this.onDodge(this.roll)
  }
  protected onDodge(_direction: Vector3) {}
  private beginReaperAction(input:BattleInput) {
    const reaper=this.reaper!
    const cost=this.weapon.hp*bloodCost
    if(input.take('blood') && this.hp>cost && !reaper.bloodActive(this.elapsed)) {
      this.hp-=cost
      reaper.bloodUntil=this.elapsed+bloodDuration
      this.hunter.reaperBlood=true
      this.fx.sound(this.prankster?'magic-charge':'sword-charge',this.p)
      this.fx.ring(this.p,.4,1.5,.32,0xe02f59)
    }
    if(input.take('mark') && this.beginMarkAction(reaper)) return true
    if(input.take('deathline') && reaper.ready) {
      reaper.soul=0
      this.beginReaperStrike(3,deathline)
      this.fx.sound('magic-charge',this.p)
    } else if(input.take('siphon') && this.useStamina(12)) {
      this.beginReaperStrike(2,soulSiphon)
    } else if(input.has('attack') && this.elapsed<reaper.shadowUntil) {
      return this.startShadowReap(input)
    } else if(input.has('attack') && this.useStamina(5)) {
      input.take('attack')
      this.beginReaperStrike(0)
    } else return false
    return true
  }

  private beginMarkAction(reaper:ReaperCombat) {
    const mark=this.activeReaperMark
    if(mark) {
      this.playerYaw=yawTo(this.p,mark.target.root.position)
      this.beginReaperStrike(1,markReap)
      return true
    }
    const cost=this.weapon.hp*markCost
    if(this.elapsed<reaper.markReadyAt || this.hp<=cost) return false
    const target=this.aimedMonster
    this.hp-=cost
    reaper.payForMark(this.elapsed,target)
    this.playerYaw=yawTo(this.p,target.root.position)
    this.beginReaperStrike(0,markSlash)
    return true
  }

  private startShadowReap(input:BattleInput) {
    if(!this.useStamina(7)) return false
    input.take('attack')
    if(!this.tachi)this.playerYaw=Math.atan2(this.roll.x,this.roll.z)
    this.beginReaperStrike(0,shadowReap)
    return true
  }

  private beginReaperStrike(combo:number,strike=reapCombo[combo]) {
    const reaper=this.reaper!
    reaper.begin(strike)
    reaper.shadowUntil=0
    this.combo=combo
    this.charged=strike!==reapCombo[combo]
    this.strike=strike
    this.power=lowHealthPower(this.hp/this.weapon.hp)
    if(strike===deathline) this.power*=1+(this.power-1)*.65
    else if(strike!==soulSiphon && reaper.bloodActive(this.elapsed)) this.power*=1.25
    this.setPlayer('swing')
  }

  private strikeWithScythe(reaper:ReaperCombat) {
    const strike=reaper.strike
    if(this.outcome || this.playerState!=='swing' || this.pt<strike.windup || this.pt>strike.windup+strike.active) return
    const volume=this.bladeContactVolume(.16)
    const mark=this.activeReaperMark
    if(strike===markReap && !mark) return
    const target=strike===markSlash ? reaper.markTarget : strike===markReap ? mark?.target : undefined
    const damage=(strike.damage+(strike===markReap && mark ? mark.stacks*26 : 0))*this.power
    let markHeal=0
    const onDamage=(hit:MonsterModel,position:Vector3) => {
      if(strike!==markSlash && hit!==mark?.target) return
      markHeal=reaper.onMarkHit(hit,this.elapsed)
      if(strike===markSlash || strike===markReap || mark?.stacks) {
        this.fx.ring(hit.root.position,.55,strike===markReap?2.2:1.35,.38,0xe48cff)
        if(strike===markReap) this.fx.burst(position,0xe48cff,true)
      }
    }
    const canHitPrimary=this.usesPrimaryHurtbox && (!target || target===this.monster) && !reaper.targets.has(this.monster)
    const best=canHitPrimary?this.findStrike(this.monster,volume):undefined
    if(best) reaper.targets.add(this.monster)
    const accepted=best && this.acceptBossDamage()
    const secondary=this.strikeSecondary(damage,volume,true,reaper.targets,strike.label,{target,onDamage})
    const color=strike===markSlash || strike===markReap ? 0xe48cff : 0xf38ba6
    const primary=best && accepted && !this.outcome
      ? this.applyMonsterHit(best,Math.round(damage*best.config.multiplier),strike.label,color)
      : 0
    if(best && primary>0) onDamage(this.monster,best.center)
    if(primary+secondary<=0) return
    const restored=Math.min(this.weapon.hp-this.hp,this.weapon.hp*(reaper.onDamage()+markHeal))
    if(restored>0) {
      this.hp+=restored
      this.fx.heal(this.p,Math.round(restored*10)/10)
    }
  }

  private beginSwing(combo: number, charged: boolean) {
    this.combo=combo; this.charged=charged; this.strike=charged?this.weapon.charge:this.weapon.swings[combo]
    if (!charged) this.power=1
    this.struck=false
    this.setPlayer('swing')
  }
  private strikeMonster() {
    const s=this.strike
    if (this.outcome || this.playerState!=='swing' || this.struck || this.pt<s.windup || this.pt>s.windup+s.active) return
    if (this.strikeSecondary(s.damage*this.power)) { this.struck=true; return }
    const best=this.usesPrimaryHurtbox?this.findStrike(this.monster):undefined
    if (!best) return
    this.struck=true
    const damage=Math.round(s.damage*this.power*best.config.multiplier)
    if (!this.acceptBossDamage()) return
    this.applyMonsterHit(best,damage)
  }

  protected applyMonsterHit(best:MonsterModel['parts'][number],damage:number,name=best.config.name,color=0xffce79,staggerScale=1,maxDamage=Infinity,periodic=false,ranged=false) {
    const scale=this.playerHost?.opponentDamageScale??1
    const adjusted=this.bossPartDamage(best,this.rangedBossDamage(damage,ranged))
    damage=this.finalBossDamage(best,this.preserveBossHealth(Math.min(maxDamage,scale===1?adjusted:Math.round(adjusted*scale))))
    if(damage<=0) return 0
    const dealt=Math.min(this.bossHp,damage)
    this.bossHp=Math.max(0,this.bossHp-damage)
    const stagger=damage*best.config.stagger*staggerScale
    this.poise+=stagger
    if (best.config.bone===this.monster.data.rig?.leftLeg || best.config.bone===this.monster.data.rig?.rightLeg) this.legDamage+=stagger
    if(periodic) this.fx.damageTick(best.center,damage,name)
    else this.fx.hit(best.center,damage,name,color,damage>=88,false,
      staggerScale < 1 ? 'magic-hit' : this.monster.data.metallic ? 'hit-armor' : 'hit-flesh')
    this.onBossHit(staggerScale<1,dealt,best)
    if (this.bossHp===0) {
      this.controls?.clearCombatBuffer()
      this.setBoss('defeat'); this.outcome='victory'; this.callout='討伐完了'; return dealt
    }
    if (periodic || !this.canInterruptBoss() || this.bossState==='fall' || this.bossState==='stagger' || this.bossState==='rage') return dealt
    if (this.recentlyStaggered<=0 && (this.legDamage>=this.monster.data.ai.topple || this.poise>=this.monster.data.ai.topple*1.4)) {
      this.legDamage=this.poise=0; this.recentlyStaggered=4.5
      this.setBoss('fall'); this.callout='転倒 · 大きな隙'
    } else if (this.recentlyStaggered<=0 && this.poise>=this.monster.data.ai.stagger) {
      this.poise*=.36; this.recentlyStaggered=2.5
      this.setBoss('stagger'); this.callout='怯み'
    } else if (this.bossState==='approach' || this.bossState==='turn' || this.bossState==='search') {
      this.setBoss('hit')
    }
    return dealt
  }

  protected get opponentDamageScale() { return 1 }
  protected get opponentThreatScale() { return 1 }
  protected finalBossDamage(_part:MonsterModel['parts'][number],damage:number) { return damage }
  protected preserveBossHealth(damage:number) { return damage }
  protected magicBossDamage(damage:number) { return damage }
  protected bossPartDamage(_part:MonsterModel['parts'][number],damage:number) { return damage }
  protected onBossHit(_magic:boolean,_damage:number,_part:MonsterModel['parts'][number]) {}
  protected strikeSecondary(_damage:number,_volume?:HitVolume,_area=false,_hitTargets?: Set<object>,_spell?:string,_context?:SecondaryStrike) { return 0 }
  protected acceptBossDamage() { return true }

  protected findStrike(monster:MonsterModel,volume?:HitVolume,distanceSquared=this.bladeStrikeDistance) {
    // Test world-space parts, not root distance: a large enemy's wing or limb can be much closer.
    return findPlayerHurtbox(monster.parts,monster.data.scale,distanceSquared,volume,
      part=>monster!==this.monster||this.bossPartEnabled(part))
  }

  private bladeGrazeScore(point:Vector3,radius:number,weaponWidth:number) {
    const margin=meleeContactPadding(radius)
    const base=radius+weaponWidth
    return sweptBladeDistanceSquared(point,this.bladeA,this.bladeB,this.previousA,this.previousB,
      this.continuousBlade,base,margin)/(base+margin)**2
  }

  private bladeContactVolume(width:number) {
    const score=(center:Vector3,radius:number)=>this.strikeDistanceSquared(center)/(radius+width)**2
    return Object.assign(score,{graze:(center:Vector3,radius:number)=>this.bladeGrazeScore(center,radius,width)})
  }

  protected strikeDistanceSquared(point: Vector3) {
    return Math.min(
      pointSegmentSquared(point,this.bladeA,this.bladeB),
      pointSegmentSquared(point,this.previousA,this.previousB),
      pointSegmentSquared(point,this.previousB,this.bladeB),
    )
  }

  protected canInterruptBoss() { return true }

  private beginAttack(attack: Attack) {
    this.attack=attack; this.lastAttack=attack.id
    this.cooldowns[attack.id]=attack.cooldown
    this.attackHit=this.attackLocked=false
    this.milestone=0; this.waveTime=0
    this.callout=attack.label+' · '+attack.tells
    this.setBoss('windup')
    if(attack.voice) this.fx.sound(attack.voice,this.m)
  }
  private chooseAttack(dist: number, offset: number) {
    const r=this.rage, a=this.monster.data.attacks!
    const ready=(id: AttackId) => this.cooldowns[id]<=0 && this.monster.data.ai.enabledAttacks.includes(id)
    const firstRageAttack=r && this.rageSequence===0
    const specialOpening=dist>2.65 && (r || this.attackCount>=4 && this.bossHp<this.monster.data.hp*.82)
    if (ready('special') && dist<=a.special.range && (firstRageAttack || specialOpening)) return a.special
    if (ready('spin') && dist<a.spin.range+.3 && (offset>1 || r && this.lastAttack==='swipe' || this.attackCount%4===3)) return a.spin
    if (dist<a.swipe.range-.13 && offset<1.02 && ready('swipe')) return a.swipe
    if (dist>3.05 && dist<(r?10.8:8.4) && offset<.68 && ready('leap') && (r || this.lastAttack==='rush')) return a.leap
    if (dist>4.45 && dist<15 && offset<.66 && ready('rush')) return a.rush
    if (dist<a.spin.range && ready('spin')) return a.spin
    if (dist>3.1 && dist<8.2 && offset<.7 && ready('leap')) return a.leap
  }
  protected updateBoss(dt: number) {
    const data=this.monster.data
    for (const id of Object.keys(this.cooldowns) as AttackId[]) this.cooldowns[id]=Math.max(0,this.cooldowns[id]-dt)
    const dist=flatDistance(this.p,this.m), face=yawTo(this.m,this.p), offset=Math.abs(wrap(face-this.bossYaw))
    const tempo=this.rage?data.rage.tempo:1
    const turn=(rate: number) => {
      this.bossYaw+=clamp(wrap(face-this.bossYaw),-rate*dt,rate*dt)
      this.monster.root.rotation.y=this.bossYaw
    }
    if (!this.rage && this.bossHp<=data.hp*data.rage.hpRatio && ['approach','turn','search','recovery','hit'].includes(this.bossState)) {
      this.rage=true; this.rageSequence=0
      this.monster.setEnraged(true)
      this.cooldowns.special=Math.min(this.cooldowns.special,.9)
      this.setBoss('rage'); this.callout='怒り · 攻撃が激しくなる'
      if(data.rageVoice) this.fx.sound(data.rageVoice,this.m)
      this.fx.ring(this.m,1,6,.82,0xff8152)
    }
    switch(this.bossState) {
      case 'idle':
        this.monster.animate('idle',dt)
        if (this.bt>.75 && dist<data.ai.wake) this.setBoss('search')
        break
      case 'search':
        turn(data.ai.turnSpeed*.5); this.monster.animate('roar',dt,clamp(this.bt/1.28,0,1))
        this.callout='モンスターがこちらに気づいた'
        if(this.bt>1.28) this.setBoss('approach')
        break
      case 'turn':
      case 'approach': {
        this.callout=''
        const next=this.mayStartAttack?this.chooseAttack(dist,offset):undefined
        if (next) { this.beginAttack(next); break }
        turn(data.ai.turnSpeed*tempo)
        if (offset>.52) {
          if (this.bossState!=='turn') this.setBoss('turn')
          this.monster.animate('turn',dt)
        } else {
          if (this.bossState!=='approach') this.setBoss('approach')
          if (dist>2.35) {
            this.moveEntity(this.m,forward(this.bossYaw,this.delta),data.speed*(this.rage?data.rage.speed:1)*dt,this.monster.data.radius,this.p,.44)
            this.monster.animate(dist>6 || this.rage?'run':'walk',dt)
          } else this.monster.animate('idle',dt)
        }
        break
      }
      case 'windup': {
        const a=this.attack!, duration=a.windup/tempo
        const t=clamp(this.bt/duration,0,1)
        if (t<.68 && a.id!=='spin') turn(data.ai.turnSpeed*.76)
        if (t>=.68 && !this.attackLocked) {
          this.attackLocked=true
          this.target.copy(this.p); this.launch.copy(this.m); this.attackOrigin.copy(this.m)
          this.attackAim.copy(forward(this.bossYaw,this.delta))
          if(a.id==='leap') this.fx.ring(this.target,a.range,a.range,duration*(1-t)+a.active/tempo*.94,0xffb362,.68)
          if(a.id==='special') this.fx.ring(this.m,1,3.25,.52,0xffad64,.88)
        }
        if (a.id==='swipe') this.monster.animate('swipe',dt,t*.33)
        if (a.id==='rush') this.monster.animate('special',dt,t*.21)
        if (a.id==='spin') this.monster.animate('spinPrep',dt,t)
        if (a.id==='leap') this.monster.animate('leapPrep',dt,t)
        if (a.id==='special') this.monster.animate('special',dt,t*.57)
        if(t>=1) { this.setBoss('attack'); this.attackCount++; this.callout=a.label }
        break
      }
      case 'attack':
        this.resolveAttack(dt,tempo)
        break
      case 'recovery': {
        const a=this.attack!
        const t=clamp(this.bt/this.recoveryDuration,0,1)
        if(a.id==='swipe') this.monster.animate('swipe',dt,.65+.35*t)
        else if(a.id==='special') this.monster.animate('special',dt,.9+.1*t)
        else this.monster.animate('idle',dt)
        if(t>=1) { this.callout=''; this.setBoss('approach') }
        break
      }
      case 'rage':
        this.monster.animate('roar',dt,clamp(this.bt/1.42,0,1))
        if(this.bt>=1.42) this.setBoss('approach')
        break
      case 'hit':
      case 'stagger':
      case 'fall': {
        const state=this.bossState
        const duration=state==='fall'?2.8:state==='stagger'?1:.24
        this.monster.animate(state,dt,clamp(this.bt/duration,0,1))
        if(this.bt>=duration) { this.callout=''; this.setBoss('approach') }
        break
      }
    }
    this.monster.root.rotation.y=this.bossYaw
  }

  private resolveAttack(dt: number, tempo: number) {
    const a=this.attack!
    const t=clamp(this.bt/(a.active/tempo),0,1), p=this.p, m=this.m
    const range=this.rage && a.id==='special' ? a.range : a.id==='special' ? a.range-2 : a.range
    let dangerous=false, source=m
    const first=() => { if (this.milestone) return false; this.milestone=1; return true }
    switch(a.id) {
      case 'swipe':
        this.monster.animate('swipe',dt,.33+.32*t)
        if(t>=.22 && first()) this.fx.sound('beast-swipe',m)
        dangerous=t>=.22 && flatDistance(p,m)<=range && Math.abs(wrap(yawTo(m,p)-this.bossYaw))<1.51
        break
      case 'rush':
        this.moveEntity(m,this.attackAim,14*dt*tempo,this.monster.data.radius,p,.44)
        this.monster.animate('rush',dt)
        if(t>.045 && first()) this.fx.sound('beast-rush',m)
        dangerous=t>.045 && flatDistance(p,m)<=range && Math.abs(wrap(yawTo(m,p)-this.bossYaw))<1.18
        break
      case 'spin':
        this.monster.animate('spin',dt,t)
        if (first()) { this.fx.sound('beast-spin',m); this.fx.ring(m,1.1,range,.47,0xffb775) }
        dangerous=t>.12 && t<.94 && flatDistance(p,m)<=range
        break
      case 'leap':
        this.delta.copy(this.launch).lerp(this.target,smooth(t/.8)).sub(m).setY(0)
        this.moveEntity(m,this.delta,1,this.monster.data.radius,p,.44)
        this.monster.animate('leap',dt,t)
        if(t>=.94 && first()) { this.fx.sound('earth-slam',m); this.fx.ring(m,1,range,.38,0xffa45d); this.fx.shake=Math.max(this.fx.shake,.16) }
        dangerous=t>=.94 && flatDistance(p,m)<=range
        break
      case 'special': {
        source=this.attackOrigin
        this.monster.animate('special',dt,.57+.33*t)
        const total=a.active/tempo, gap=this.rage?.31:.48, waveCount=this.rage?3:2
        const waveDuration=total-gap*(waveCount-1)-.105
        const speed=range/waveDuration
        const dtFromImpact=this.bt-.065
        if (dtFromImpact>=this.waveTime && this.milestone<waveCount) {
          this.fx.sound('shockwave',source,this.milestone===0?1:.84)
          this.fx.ring(source,.3,range,waveDuration,this.milestone%2===0?0xff874f:0xffc769,.93)
          this.milestone++; this.waveTime+=gap
          this.fx.shake=Math.max(this.fx.shake,.15)
        }
        const d=flatDistance(p,source)
        for(let i=0;i<waveCount;i++) {
          const age=dtFromImpact-gap*i
          if(age>=0 && age<=waveDuration && Math.abs(d-age*speed)<.79) dangerous=true
        }
        break
      }
    }
    if (dangerous && !this.attackHit && this.damagePlayer(a,source)) this.attackHit=true
    if (t>=1 && !this.outcome) {
      const chain=this.rage && ++this.rageSequence%3===0 && a.id!=='special'
      this.recoveryDuration=chain ? this.monster.data.rage.chainDelay : a.recovery/tempo
      if (chain) this.cooldowns.spin=Math.min(.17,this.cooldowns.spin)
      this.setBoss('recovery'); this.callout='攻撃後の隙'
      this.onAttackFinished(a,this.attackHit)
    }
  }
  protected onAttackFinished(_attack: Attack, _hit: boolean) {}

  private get dodgeInvulnerable() {
    return this.playerState==='dodge' && this.pt>=dodgeTiming.invincibleFrom &&
      this.pt<dodgeTiming.invincibleFrom+dodgeTiming.invincibleFor
  }

  protected staggerPlayer(duration:number) {
    if (this.guardBroken || this.dodgeInvulnerable || this.immune>0 || this.playerState==='down' || this.playerState==='rise') return false
    this.controls?.clearCombatBuffer()
    this.setPlayer('hit')
    this.playerHitDuration=duration
    this.windPushDistance=0
    this.shove.set(0,0,0)
    return true
  }

  protected pushPlayerByWind(source:Vector3,distance:number,shareWithHost=false) {
    if(shareWithHost&&this.playerHost) {
      if(!this.playerHost.outcome)this.playerHost.pushPlayerByWind(source,distance)
      return
    }
    if(this.guardBroken || this.dodgeInvulnerable || this.playerState==='down' || this.playerState==='rise') return
    this.controls?.clearCombatBuffer()
    this.setPlayer('hit')
    forward(yawTo(source,this.p),this.shove)
    this.windPushDistance=distance
    this.fx.sound('air-pressure',this.p)
  }

  protected damagePlayer(...args: Parameters<Battle['resolvePlayerDamage']>): boolean {
    return this.resolvePlayerDamage(...args) !== false
  }

  protected resolvePlayerDamage(
    a: Pick<Attack,'damage' | 'knockdown'> & { lightReaction?: { stun: number; immunity: number }; guardDamageRatio?: number; guardDamage?: number; unblockable?: boolean; nonDamaging?: boolean; foresight?: boolean; fixedImpact?: boolean }, source: Vector3,
    multiplier = this.attackDamageMultiplier, damageScale = 1,
    guardEffect?: { push: number } | 'ignore-hit-immunity' | 'status-expiry',
    sourceLabel = '',
  ):false | 'guarded' | 'hit' | 'parried' {
    if(this.playerHost) return !this.playerHost.outcome && this.playerHost.resolvePlayerDamage(a,source,multiplier*this.playerHost.opponentThreatScale,damageScale,guardEffect,sourceLabel)
    const ignoreHitImmunity=guardEffect==='ignore-hit-immunity'
    const statusExpiry=guardEffect==='status-expiry'
    const guardResponse=typeof guardEffect==='object'?guardEffect:undefined
    if(!statusExpiry && this.dodgeInvulnerable) {
      if(this.prankster && !this.perfectDodgeAwarded && this.pt<=.115) {
        this.perfectDodgeAwarded=true
        this.immune=Math.max(this.immune,.25)
        this.prankster.perfectUntil=this.elapsed+4
        this.skillReadyAt=this.elapsed
        this.fx.ring(this.p,.25,1.65,.38,0xffd467)
        this.hitPoint.copy(this.p).y+=1
        this.fx.burst(this.hitPoint,0xffd467,false,.35)
      }
      return false
    }
    if(!statusExpiry && !ignoreHitImmunity && (this.immune>0 || this.playerState==='rise' || this.playerState==='down')) return false
    if(this.tachi?.action==='Read' && this.pt<.26 && !statusExpiry && a.foresight!==false){
      this.skillReadyAt=this.elapsed+2;this.tachi.gain(30);this.tachi.metrics.counters++
      this.tachi.voice('counter')
      const aim=flatDistance(this.p,source)>.05?yawTo(this.p,source):this.playerYaw
      this.beginTachi('Riposte',aim)
      this.hunter.tachiModel?.petalsBurst()
      this.fx.sound('tachi-parry',this.p);this.fx.burst(this.p,0xffffff,false,.55)
      this.fx.ring(this.p,.25,1.7,.18,0xffefff,.72);this.fx.hitstop=Math.max(this.fx.hitstop,.065)
      return 'parried'
    }
    // Guarding is omnidirectional; the source direction still controls knockback.
    const toward=yawTo(this.p,source)
    const guarded=!statusExpiry && !a.unblockable && this.guard && this.stamina>0
    const precise=guarded && this.elapsed<=this.justGuardUntil+1e-9
    let guardBreak=false
    if (guarded) {
      // One precisely timed hit per press, even if some attacks ignore hit immunity.
      if(precise) this.justGuardUntil=-Infinity
      this.stamina=Math.max(0,this.stamina-this.weapon.stamina*(precise?justGuard.staminaCost:guardStaminaCost))
      this.staminaDelay=staminaRecovery.delay
      this.guardRecoveryUntil=this.elapsed+this.staminaDelay+staminaRecovery.guardDuration
      guardBreak=this.stamina===0
    }
    const impactDamage=Math.max(1,Math.round(a.damage*multiplier*(this.prankster && !guarded && !a.fixedImpact ? 1.15 : 1)))*damageScale
    const chip=a.guardDamage??Math.max(1,Math.round(impactDamage*(a.guardDamageRatio??.24)))
    const damage=statusExpiry?a.damage:a.nonDamaging?0:precise?Math.max(a.guardDamage===0?0:1,Math.floor(chip*justGuard.damageFactor)):guarded?chip:impactDamage
    const previousHP=this.hp
    this.hp=Math.max(0,this.hp-damage)
    if(this.tachi){
      if(precise)this.tachi.lastDefense=this.elapsed+.3
      if(!guarded && damage>0){
        this.tachi.voice('hurt')
        if(previousHP>this.weapon.hp*.3 && this.hp<=this.weapon.hp*.3)this.tachi.voice('lowHp')
        if(this.playerState==='tachi' && a.lightReaction?.stun===0)this.setPlayer('free')
      }
    }
    if(damage>0 && this.sniperReloading && a.lightReaction?.stun===0) this.setPlayer('free')
    if(!statusExpiry || a.lightReaction?.immunity!==0)
      this.immune=guarded?.28:a.knockdown?1.27:(a.lightReaction?.immunity??.56)
    if(guardBreak || !guarded && a.lightReaction?.stun!==0) {
      this.controls?.clearCombatBuffer()
      this.windPushDistance=0
      if(guardBreak) {
        this.guard=false
        this.controls?.cancelGestures()
        this.setPlayer('guardBreak')
        this.fx.ring(this.p,.35,1.65,.35,0xffa365)
      } else if(a.knockdown || !this.guardBroken) {
        this.setPlayer(a.knockdown?'down':'hit')
        if(!a.knockdown && a.lightReaction) this.playerHitDuration=a.lightReaction.stun
      }
      forward(toward+Math.PI,this.shove)
    } else if (guardResponse?.push) {
      forward(toward+Math.PI,this.shove)
      this.moveEntity(this.p,this.shove,guardResponse.push,.44,this.m,this.bossGroundRadius)
    }
    this.hitPoint.copy(this.p); this.hitPoint.y+=1.55
    const guardLabel=precise?(guardBreak?'ジャストガード · ガード崩れ':'ジャストガード'):guardBreak?'ガード崩れ':'防御'
    const label=guarded?[guardLabel,sourceLabel].filter(Boolean).join(' · '):sourceLabel
    const color=precise?justGuard.color:guarded?0xffdb9b:0xff7f69
    this.fx.hit(this.hitPoint,damage,label,color,guardBreak||a.knockdown&&!guarded,true,precise?'just-guard':guarded?'guard-hit':'hit-player')
    if(precise) this.fx.ring(this.p,.25,1.65,.32,this.mimic?mimicColor:color)
    if(this.hp<=0) { this.outcome='failure'; this.callout='力尽きた' }
    else if(precise) this.mimic?.awardGuardPoints()
    return guarded?'guarded':'hit'
  }
}
