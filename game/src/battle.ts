import { tuneSoloImpact, type SoloImpactTier } from './solo-monster-damage'
import { soloPlayerOffense } from './solo-player-offense'
import { soloFirecrackerBonus, soloFocusEnergy, soloScanSeconds, soloShotRisk, type ScanRoute } from './solo-shot-risk'
import { mimicHealRiskCap, soloContactRisk, soloRiskUtility, soloTamaRisk } from './solo-close-risk'
import { TachiCombat, moonRoute, flightRoute, flightCooldown, isMoon, moves as tachiMoves, tachiDodgeGrace, tachiFollowupGrace, tachiWeapon, type Technique } from './tachi/combat'
import type { FieldCamera } from './fields'
import { naganotama as tama, naganotamaWeapon, arts, tamaSlots, tamaBranch, collapseDamage, fieldPulses, type TamaButton, type TamaArt } from './naganotama/combat'
import { NaganotamaField } from './naganotama/visuals'
import { analysis, sniperAccuracy, sniperSkills, type SniperSkill, type SniperOrigin, sniper, sniperChargeRatio, sniperChargeTime, sniperDistanceScale, sniperReloadTime, sniperShot, sniperExtraDamage, sniperWeapon } from './sniper/combat'
import { linkedHeavyPellet, sidePlant, shotMoves, scatterCooldown, type TrickPose, firecrackerDamage, firecrackerDash, heavyPellet, pelletDamageScale, PranksterCombat, pranksterDodgeGrace, pranksterFollowupGrace, pranksterRecovery, pranksterWeapon, quickHeavyPellet } from './prankster/combat'
import { biteVolume, MimicCombat, mimicBiteGrace, mimicCharge, mimicColor, mimicDodgeGrace, mimicGuardWindow, mimicWeapon } from './mimic/combat'
import { contacts, holdThreshold, isCast, jumps, leapCooldown, routeCast, routeLeap, spec, sweepYaw, type Opening, type Move } from './mimic/techniques'
import { megane, meganeHealing, meganePoison, type MeganeModels } from './mimic/meganesama'
import { Quaternion, Vector3 } from 'three'
import { advancingSlash, greatswordCharge, type Attack, type AttackId, type WeaponData, type WeaponStrike } from './config'
import type { Arena } from './world'
import type { Controls } from './input'
import type { Effects } from './effects'
import type { HunterModel, HunterPose } from './hunter'
import { emberHop, flareSpells, FlareCombat, type HitVolume, type FlareAction, type Spell } from './flare/combat'
import type { FlareModel } from './flare/model'
import { MonsterModel } from './monster-model'
import { clamp, flatDistance, forward, pointSegmentSquared, smooth, wrap, yawTo } from './math'
import { assistedContactScore, findPlayerHurtbox, meleeContactPadding, sweptBladeDistanceSquared, withContactAssist, type StrikeDistance } from './player-contact'
import { healingPotion } from './potion'
import { branches, branchWindow, isMarkCut, isHarvest, type BranchButton, type ReaperIntent, bloodCost, bloodDuration, deathline, lowHealthPower, markCost, markReap, markSlash, reapCombo, ReaperCombat, shadowReap, soulSiphon } from './reaper/combat'
import type { ReaperModel } from './reaper/model'

export type SecondaryStrike = {
  target?: MonsterModel
  ranged?: boolean
  precision?: boolean
  shotCommitment?:number
  onContact?: () => void
  periodic?: boolean
  onDamage: (target:MonsterModel, position:Vector3, dealt:number) => void
}

import { SwordCombat, counterTiming, linkedCharge, swordCost, swordInputs, swordNames, swordStrikes, type SwordInput, type SwordSwing } from './greatsword/combat'

type FighterState = 'brace' | 'trick' | 'tamaArt' | 'tachi' | 'free' | 'skill' | 'cast' | 'swing' | 'charge' | 'dodge' | 'hit' | 'guardBreak' | 'down' | 'rise' | 'drink' | 'reload'
export type BattleInput=Pick<Controls,'movement'|'has'|'held'|'take'|'clearCombatBuffer'|'updateGestures'|'cancelGestures'|'takeChargeCancel'|'takeChargeRelease'> & Partial<Pick<Controls,'reaperIntent'|'bufferAge'|'chargeAge'>> & {legacyMimic?:boolean}
export const battleStep = 1/60
export const dodgeTiming = { duration: .59, invincibleFrom: .016, invincibleFor: .275, slowdown: .66 }
const staminaRecovery = { delay:.68, normalRate:24, guardRate:20, guardDuration:1.5 }
const guardStaminaCost = .4
const justGuard = { window:.22, missCooldown:.25, staminaCost:.10, damageFactor:.5, color:0xa6efff }
const reaperButtons:readonly BranchButton[]=['blood','mark','skill']
const guardBreakDuration = 1.1
const rollTravelTime = Array.from({length:Math.ceil(dodgeTiming.duration/battleStep)+1},(_,tick)=>
  (1-dodgeTiming.slowdown*Math.min(1,tick*battleStep/dodgeTiming.duration))*battleStep
).reduce((total,tick)=>total+tick,0)
export type BossState = 'idle' | 'search' | 'approach' | 'turn' | 'windup' | 'attack' | 'recovery' | 'hit' | 'stagger' | 'fall' | 'rage' | 'defeat'

// Optional arena combat effects are attached through this narrow interface.
import type { WeatherPort } from './battle-environment'

/** Player-only state captured before a successor encounter can move the shared hunter model. */
export type SequentialCarry = Readonly<{
  hp:number; stamina:number; potions:number; position:Vector3; yaw:number; fieldId:Arena['data']['id']
  staminaDelay:number; guardRecovery:number; guardReady:number; skill:number; swordCounter:number
  drinkProgress?:number
  flare?:{energy:number; focus:number}
  reaper?:{soul:number; blood:number; mark:number}
  mimic?:{points:number; used:number; summon:number; leap:number}
  tachi?:{ki:number; draw:number; flight:number}
  sniper?:{empty:boolean; retained:number; decay:number; shot:number; scan:number; reloadProgress?:number}
  tama?:{field:number; fatigue:number; charge:number; condense:number}
  prankster?:{plant:number}
}>

export class Battle {
  readonly virus?:import('./d-virus/runtime').Virus
  readonly infection?:import('./d-virus/infection').Infection
  get effectiveMaxHp(){return this.infection?.cap(this.weapon.hp)??this.weapon.hp}
  protected onSuppression() {}

  private spaceMoveTempo=1
  /** Reservation wins over field attacks, including ones already telegraphed. */
  get spaceReserved(){return this.weatherStatus.major}
  private weather?: WeatherPort
  private readonly weatherWalk = new Vector3()
  private terrainTarget?: Vector3
  private terrainRushStopped=false
  installWeather(weather:WeatherPort) {
    if(this.weather || this.playerHost || this.outcome) throw Error('Battle already owns a weather or is not a live host')
    this.weather=weather
  }
  weatherQuality(low:boolean) { this.weather?.quality(low) }
  clearWeather() {
    const previous=this.weather
    this.weather=undefined
    this.spaceMoveTempo=1
    this.terrainRushStopped=false
    previous?.dispose()
  }
  get weatherStatus() {
    const major=(this.bossState==='windup'||this.bossState==='attack'||this.bossState==='recovery') && this.attack?.id==='special'
    return {
      major:major || this.bossState==='rage',
      enemyAttacking:this.bossState==='windup'||this.bossState==='attack',
      protectedPlayer:this.playerState==='hit'||this.playerState==='down'||this.playerState==='rise'||this.guardBroken||this.reverseMovement>0,
      recovering:this.immune>0, covered:this.guarding||this.dodgeInvulnerable,
      canWalk:this.playerState==='free'&&!this.guarding,
    }
  }
  weatherImpact(damage:number, origin:Vector3, name:string, unblockable=false, category='天候') {
    if(!this.weather || this.outcome || this.playerHost) return false
    return this.resolvePlayerDamage({damage,knockdown:false,fixedImpact:true,unblockable,foresight:!unblockable,lightReaction:{stun:0,immunity:.36}},origin,1,1,undefined,category+'・'+name)
  }
  weatherDrift(direction:Vector3, distance:number) {
    if(!this.weather || this.outcome || !this.weatherStatus.canWalk) return
    this.moveEntity(this.p,direction,distance,.44,this.m,this.bossGroundRadius)
  }
  terrainDamageTick(damage:number,name:string) {
    if(!this.weather||this.outcome)return
    this.hp=Math.max(0,this.hp-damage)
    this.hitPoint.copy(this.p).y+=1.35
    this.fx.damageTick(this.hitPoint,damage,name)
    if(this.hp<=0){this.outcome='failure';this.callout='力尽きた'}
  }
  /** Native primary-hurtbox damage only. Never substitute raw HP subtraction for shields, invulnerability or multipart encounters. */
  woodlandEnemyHit(volume:HitVolume,amount:number,label:string){
    if(!this.weather||this.outcome||this.spaceReserved||!this.usesPrimaryHurtbox||!this.acceptBossDamage())return 0
    const part=this.findStrike(this.monster,volume)
    return part?this.applyMonsterHit(part,Math.round(amount*Math.min(1,part.config.multiplier)),label,0xcbe590,0,amount,true):0
  }
  terrainBlast(origin:Vector3,radius:number,damage:number) {
    if(!this.weather||this.outcome||!this.acceptBossDamage()||flatDistance(origin,this.m)>radius+this.bossGroundRadius)return 0
    const part=this.monster.parts.find(p=>this.bossPartEnabled(p))
    return part?this.applyMonsterHit(part,damage,'結晶破壊',0x83f8f2,.26,damage,true):0
  }
  p: Vector3
  // Only installed on an online seat, never on a solo or relay encounter.
  coop?: {
    boss:Battle, damageScale:number, shieldUntil:number, defenseLead:number,
    attack:()=>void, guard:()=>void, dodge:()=>void, heal:()=>void, taken:(n:number)=>void,afflict:()=>void,
    hit:(n:number,part:MonsterModel['parts'][number],periodic:boolean)=>void,
    modify:(damage:number,periodic:boolean)=>number,
  }
  party?:()=>Battle[]
  partySize=1
  get coopModels(){return this.cachedModels}
  get coopTargets(){return this.reticleTargets.map(m=>this.coopModels.indexOf(m))}
  coopTargetList?:readonly MonsterModel[]
  get coopAux(){return [this.secondaryBossHealth,this.tertiaryBossHealth] as const}
  coopHealth?:Battle['coopAux']
  coopStatus?(p:Battle):string
  coopDisplay?:{rage:string,resource?:number,attention?:number,notice:string,mud:number,binding:number,darkness:number}
  get coopCooldowns(){
    const c=this.captureSequentialCarry()
    return [c.swordCounter,c.flare?.focus,c.reaper?.mark,c.reaper?.blood,c.mimic?.summon,c.mimic?.leap,c.tachi?.draw,c.tachi?.flight,
      c.sniper?.shot,c.sniper?.scan,c.sniper?.empty?1:0,c.sniper?.retained,c.tama?.field,c.tama?.fatigue,c.tama?.charge,c.tama?.condense,c.prankster?.plant].map(n=>Math.round((n??0)*10))
  }
  set coopCooldowns(v:number[]){
    const clock=(i:number)=>this.elapsed+v[i]/10
    this.sword.counterReady=clock(0)
    if(this.flare)this.flare.focusReady=clock(1)
    if(this.reaper){this.reaper.markReadyAt=clock(2);this.reaper.bloodUntil=clock(3)}
    if(this.mimic){this.mimic.readyAt=clock(4);this.mimic.leapReadyAt=clock(5)}
    if(this.tachi){this.tachi.drawReady=clock(6);this.tachi.flightReady=clock(7)}
    if(this.sniper){this.sniperReadyAt=clock(8);this.scanReadyAt=clock(9);this.sniperChamberEmpty=!!v[10];this.sniperRetained=v[11]/10}
    if(this.naganotama){this.tamaReadyAt=clock(12);this.tamaSpentUntil=clock(13);this.tamaReady.charge=clock(14);this.tamaReady.condense=clock(15)}
    if(this.prankster)this.prankster.readyAt=clock(16)
  }
  private partyHits?:Set<Battle>
  protected get pursued():Battle{return this.party&&this.playerHost?this.playerHost:this}
  get clientModel(){return this.flareModel}
  get coopZone(){return this.tamaZone}
  get coopShots(){return this.tamaShots}
  get coopGuard(){return this.guard}
  get coopTime(){return this.pt}
  get coopTarget(){return this.playerHost}
  coopStep(target:Battle,dt:number,clock:number){
    this.p=target.p
    this.reverseMovement=target.reverseMovement
    this.stepAsOpponent(target,dt,true,clock)
    target.reverseMovement=this.reverseMovement
  }
  coopRespawn(){
    this.hp=this.weapon.hp;this.stamina=this.weapon.stamina;this.outcome=null;this.outcomeTime=0
    this.guard=false;this.immune=0;this.reverseMovement=0;this.justGuardUntil=-Infinity
    this.setPlayer('free');this.controls?.clearCombatBuffer()
    this.coop!.shieldUntil=this.elapsed+3
  }
  coopPoison(damage:number){
    return this.resolvePlayerDamage({damage,knockdown:false,lightReaction:{stun:0,immunity:0}},this.p,1,1,'status-expiry','毒')
  }
  coopImpact(damage:number,source:Vector3,label:string){
    return this.resolvePlayerDamage({damage,knockdown:false},source,1,1,undefined,label)
  }
  coopGauges(skill:number,energy?:number,soul?:number,points?:number,ki?:number){
    this.skillReadyAt=this.elapsed+skill
    if(this.flare)this.flare.energy=energy??0
    if(this.reaper)this.reaper.soul=soul??0
    if(this.mimic)this.mimic.points=points??0
    if(this.tachi)this.tachi.ki=ki??0
  }
  coopView(state:FighterState,time:number,guard:boolean,lock:MonsterModel|undefined){
    this.playerState=state;this.pt=time;this.guard=guard;this.lockedMonster=lock
  }
  private asAttacker<T>(seat:Battle,run:()=>T):T{
    const previous=this.playerHost,point=this.p
    this.playerHost=seat;this.p=seat.p
    try{return run()}finally{this.playerHost=previous;this.p=point}
  }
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
  private obstacleSafeWindPush = false
  private bladeA = new Vector3()
  private bladeB = new Vector3()
  private previousA = new Vector3()
  private previousB = new Vector3()
  private previousBladeSwing = false
  private readonly scytheVolume=this.bladeContactVolume(.16)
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
  private flareLocks:MonsterModel[]=[]
  private twinFirst?:MonsterModel
  private twinTarget?:MonsterModel
  private flarePalm=new Vector3()
  isFlareMarked(model:MonsterModel) { return !!this.flare && this.flareLocks.includes(model) && this.lock }
  get flareChainOpen() {return !this.outcome && !this.guard && !!this.flare?.open(this.elapsed,this.controls?.held('attack'))}
  captureFlareInput(action:FlareAction|'guard'|'dodge',holdingAttack=false) {
    const magic=this.flare
    if(!magic || this.outcome)return false
    if(action==='guard'||action==='dodge'){magic.cancelCombo();return false}
    return !this.guard && magic.reserve(action,this.elapsed,holdingAttack)
  }
  reaper?:ReaperCombat
  prankster?:PranksterCombat
  mimic?:MimicCombat
  tachi?:TachiCombat
  private tachiHeading=new Vector3()
  private tachiDodge='RollF'
  naganotama=false
  private tamaVisual?:NaganotamaField
  private tamaZone?:{affected?:Set<MonsterModel>;center:Vector3; start:number; tick:number; pulses:number; collapseAt?:number; collapseRadius?:number; follows:boolean; usedStep:boolean}
  private tamaCast?:{ art:TamaArt; button:TamaButton; beat:number; mark?:MonsterModel }
  private tamaQueue?:{button:TamaButton; until:number}
  private tamaMark?:MonsterModel
  private tamaMarkUntil=0
  private tamaGuardUntil=0
  private tamaBeamUntil=0
  private tamaDodgeUntil=0
  private tamaReady={charge:0,condense:0}
  private readonly tamaShots=Array.from({length:2},()=>({art:'orb' as TamaArt, position:new Vector3(), direction:new Vector3(), left:0, fired:0}))
  private readonly tamaFacing=new Quaternion()
  private readonly tamaUp=new Vector3(0,1,0)
  private readonly tamaNext=new Vector3()
  private readonly tamaFieldHits=new Set<object>()
  private tamaHold=0
  private tamaStepLeft=0
  private tamaReadyAt=0
  private tamaSpentUntil=0
  private tamaPressReady=true
  private tamaBeam?:{ratio:number; end:Vector3}
  private readonly tamaHeading=new Vector3()
  private readonly tamaOrigin=new Vector3()
  get tamaFieldSeconds(){ return this.tamaZone ? Math.max(0,tama.duration+this.tamaZone.start-this.elapsed) : 0 }
  private get tamaMarked(){return this.tamaMark && this.tamaMarkUntil>this.elapsed && this.reticleTargets.includes(this.tamaMark)?this.tamaMark:undefined}
  tamaOption(button:TamaButton){
    const now=this.elapsed
    return tamaBranch(button,!!this.tamaZone,!!this.tamaMarked,this.tamaGuardUntil>now,this.tamaBeamUntil>now,this.tamaDodgeUntil>now)
  }
  tamaCooldown(button:TamaButton){return Math.max(0,this.tamaReady[button]-this.elapsed)}
  tamaWindow(art:TamaArt){
    switch(art){
      case 'twin': case 'line': return clamp((this.tamaBeamUntil-this.elapsed)/.45,0,1)
      case 'counter': case 'repel':return clamp((this.tamaGuardUntil-this.elapsed)/this.tamaGuardRouteDuration,0,1)
      case 'reverse':return clamp((this.tamaDodgeUntil-this.elapsed)/.65,0,1)
      case 'remote':return clamp(this.tamaMarkUntil-this.elapsed,0,1)
      case 'scatter':case 'collapse':return this.tamaFieldSeconds/tama.duration
      default:return 0
    }
  }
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
  private sniperOrigin?:SniperOrigin
  private sniperOriginAt=-Infinity
  private sniperAction:SniperSkill='step'
  private sniperSkillTarget?:MonsterModel
  private sniperEventDone=false
  private sniperChargeRoute:''|'linked'|'reaim'=''
  private sniperStage=0
  private sniperLastPower=0
  private scanReadyAt=0
  private scanUntil=0
  private scanMonster?:MonsterModel
  get scanCooldown() { return Math.max(0,this.scanReadyAt-this.elapsed) }
  get scannedTarget() { return this.sniper && !this.outcome && this.scanUntil>this.elapsed && this.scanMonster && this.reticleTargets.includes(this.scanMonster)?this.scanMonster:undefined }
  get scanRemaining() { return this.scannedTarget?this.scanUntil-this.elapsed:0 }
  private chainAt(age:number) {return this.elapsed-this.sniperOriginAt-age<=analysis.window+1e-9?this.sniperOrigin:undefined}
  get sniperChain() {return this.chainAt(0)}
  private rememberSniper(origin?:SniperOrigin) { this.sniperOrigin=origin; this.sniperOriginAt=this.elapsed }
  get sniperHitChance() { return sniperAccuracy(this.sniperCharge,this.playerState==='charge'?!!this.sniperChargeRoute:['quick','step'].includes(this.sniperChain??''),this.aimedMonster===this.scannedTarget) }
  private resetSniperChain() {
    this.rememberSniper(); this.scanMonster=undefined; this.scanReadyAt=this.scanUntil=0
    this.sniperChargeRoute=''; this.sniperStage=0; this.sniperSkillTarget=undefined; this.sniperEventDone=false
  }
  private sniperPending?: {target:MonsterModel; charge:number; quick:boolean}
  private readonly sniperStart = new Vector3()
  private readonly sniperEnd = new Vector3()
  get sniperCharge() { return this.sniper && this.playerState!=='charge' ? this.sniperRetained : this.chargeValue }
  get sniperPowerScale() { return this.sniperQuestDistanceScale(this.sniperDistance) }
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
  private usesOpponentClock=false
  protected mayStartAttack = true

  readonly sword=new SwordCombat()
  get isGreatsword() { return !this.flare && !this.reaper && !this.prankster && !this.mimic && !this.sniper && !this.tachi && !this.naganotama }
  get counterCooldown() { return Math.max(0,this.sword.counterReady-this.elapsed) }

  get activeReaperMark() {
    const mark=this.reaper?.mark
    return mark && this.elapsed<mark.expires && this.reticleTargets.includes(mark.target) ? mark : undefined
  }

  get skillCooldown() { return this.mimic?.cooldown(this.elapsed)??Math.max(0,this.skillReadyAt-this.elapsed) }
  get drinking() { return this.playerState==='drink' }
  get canDrinkPotion() {
    return !this.outcome && !this.tamaFatigue && !this.tamaFieldFollowing && this.playerState==='free' && this.hp<this.effectiveMaxHp && this.remainingPotions>0
  }
  get flare() { return this.flareModel ? this.magic : undefined }
  get weapon() { return this.tachi ? tachiWeapon : this.naganotama ? naganotamaWeapon : this.sniper ? sniperWeapon : this.mimic ? mimicWeapon : this.prankster ? pranksterWeapon : this.baseWeapon }
  get mimicOpening():Opening|undefined {
    if(this.outcome || (this.playerState!=='free' && this.playerState!=='swing') || this.guard)return
    return this.mimic?.context(this.elapsed)
  }
  private get activeSkill() { return this.flare ? emberHop : this.prankster ? (this.prankster.sidePlant?sidePlant:firecrackerDash) : advancingSlash }

  selectHunter(model?:FlareModel,reaper?:ReaperModel,prankster=false,meganeModels?:MeganeModels,sniper=false,naganotama=false,tachi=false) {
    this.sword.clear(); this.sword.counterReady=0
    this.tachi=tachi?new TachiCombat():undefined
    if(this.hunter.tachiModel)this.hunter.tachiModel.root.visible=tachi
    this.naganotama=naganotama
    this.resetTama()
    if(naganotama && !this.tamaVisual) {
      this.tamaVisual=new NaganotamaField()
      this.fx.root.add(this.tamaVisual.root,this.tamaVisual.effects)
    }
    if(!naganotama && this.tamaVisual){ this.tamaVisual.dispose();this.tamaVisual=undefined }
    this.hunter.equipNaganotama(naganotama)
    this.sniper=sniper
    this.sniperChamberEmpty=this.sniperReloadQueued=false
    this.resetSniperChain()
    this.sniperPending=undefined
    this.mimic?.clear()
    this.mimic=meganeModels?new MimicCombat(meganeModels,this.fx.root):undefined
    this.hunter.equipMimic(!!meganeModels)
    if(this.prankster || prankster) this.controls?.clearCombatBuffer()
    this.prankster?.reset()
    this.prankster=prankster ? this.prankster ?? new PranksterCombat() : undefined
    this.hunter.equipPrankster(prankster)
    this.reaper=reaper?new ReaperCombat():undefined
    this.hunter.equipReaper(reaper)
    this.flareModel?.root.removeFromParent()
    this.magic?.reset()
    this.flareLocks=[];this.twinFirst=this.twinTarget=undefined
    this.flareModel=model
    if(!model && this.magic){this.magic.dispose();this.magic=undefined}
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
    this.clearWeather()
    if(this.tachi){this.tachi=new TachiCombat();this.tachi.voice('start')}
    this.playerHost=undefined;this.usesOpponentClock=false
    this.mayStartAttack=true
    this.p.set(this.arena.data.playerSpawn[0],0,this.arena.data.playerSpawn[1]); this.arena.resolve(this.p,.44)
    this.m.set(this.arena.data.monsterSpawn[0],0,this.arena.data.monsterSpawn[1]); this.arena.resolve(this.m,this.monster.data.radius)
    this.hp=this.weapon.hp; this.stamina=this.weapon.stamina; this.bossHp=this.monster.data.hp
    this.remainingPotions=healingPotion.uses
    this.playerYaw=Math.PI; this.bossYaw=0; this.rage=false; this.elapsed=0; this.outcome=null; this.outcomeTime=0; this.lockedMonster=undefined
    this.windPushDistance=0
    this.obstacleSafeWindPush=false
    this.pt=this.bt=this.immune=this.staminaDelay=this.guardRecoveryUntil=this.poise=this.legDamage=this.recentlyStaggered=0
    this.controls?.clearCombatBuffer(); this.dodgeBack=false
    this.chargeValue=this.attackCount=this.rageSequence=this.waveTime=this.milestone=0
    this.lastAttack=undefined; this.attack=undefined
    this.charged=this.struck=this.attackLocked=this.attackHit=this.guard=false
    this.justGuardUntil=-Infinity
    this.justGuardReadyAt=0
    this.callout=''; this.reverseMovement=0; this.cooldowns={swipe:0,rush:1,spin:2,leap:3,special:6}
    this.sword.clear(); this.sword.counterReady=0
    this.skillReadyAt=0
    this.skillTargets.clear()
    this.spellAfterBoss=undefined
    this.sniperPending=undefined; this.sniperRetained=0; this.sniperQuick=false; this.sniperReadyAt=0
    this.sniperChamberEmpty=this.sniperReloadQueued=false
    this.resetSniperChain()
    this.resetTama()
    this.flareLocks=[];this.twinFirst=this.twinTarget=undefined
    this.magic?.reset(); this.flareModel?.reset()
    this.reaper?.reset()
    this.prankster?.reset()
    this.mimic?.reset()
    if(this.mimic)this.hunter.mimic?.reset()
    this.perfectDodgeAwarded=false
    if(this.reaper) { this.hunter.reaperBlood=false;this.hunter.reaperBranch=undefined }
    if(this.flareModel) this.flareModel.root.position.y=0
    this.fx.clear(); this.setPlayer('free'); this.setBoss('idle')
    this.walkVisual=undefined
    this.hunter.root.rotation.y=this.playerYaw; this.hunter.pose('idle',0,0,0,0)
    if(this.naganotama) this.hunter.poseNaganotama(0,'float',0,0)
    this.monster.root.rotation.y=this.bossYaw; this.monster.setEnraged(false); this.monster.animate('idle',0)
  }
  captureSequentialCarry():SequentialCarry {
    const remaining=(until:number)=>Math.max(0,until-this.elapsed)
    return {
      hp:this.hp,stamina:this.stamina,potions:this.remainingPotions,position:this.p.clone(),
      yaw:this.playerYaw,fieldId:this.arena.data.id,
      staminaDelay:this.staminaDelay,guardRecovery:remaining(this.guardRecoveryUntil),guardReady:remaining(this.justGuardReadyAt),
      skill:remaining(this.skillReadyAt),swordCounter:remaining(this.sword.counterReady),
      drinkProgress:this.drinking?this.pt:undefined,
      flare:this.flare&&{energy:this.flare.energy,focus:remaining(this.flare.focusReady)},
      reaper:this.reaper&&{soul:this.reaper.soul,blood:remaining(this.reaper.bloodUntil),mark:remaining(this.reaper.markReadyAt)},
      mimic:this.mimic&&{points:this.mimic.points,used:this.mimic.used,summon:remaining(this.mimic.readyAt),leap:remaining(this.mimic.leapReadyAt)},
      tachi:this.tachi&&{ki:this.tachi.ki,draw:remaining(this.tachi.drawReady),flight:remaining(this.tachi.flightReady)},
      sniper:this.sniper?{empty:this.sniperChamberEmpty,retained:this.sniperRetained,decay:remaining(this.sniperDecayAt),
        shot:remaining(this.sniperReadyAt),scan:remaining(this.scanReadyAt),reloadProgress:this.sniperReloading?this.pt:undefined}:undefined,
      tama:this.naganotama?{field:remaining(this.tamaReadyAt),fatigue:remaining(this.tamaSpentUntil),charge:remaining(this.tamaReady.charge),
        condense:remaining(this.tamaReady.condense)}:undefined,
      prankster:this.prankster&&{plant:remaining(this.prankster.readyAt)},
    }
  }

  /** Apply only after configuring and resetting the new encounter; it keeps its own combat clock. */
  continueSequentialFrom(previous:Battle|SequentialCarry) {
    const carry=previous instanceof Battle?previous.captureSequentialCarry():previous
    const restore=(left:number)=>this.elapsed+left
    this.hp=clamp(carry.hp,0,this.weapon.hp)
    this.stamina=clamp(carry.stamina,0,this.weapon.stamina)
    this.remainingPotions=clamp(carry.potions,0,healingPotion.uses)
    this.staminaDelay=carry.staminaDelay;this.guardRecoveryUntil=restore(carry.guardRecovery)
    this.justGuardReadyAt=restore(carry.guardReady);this.skillReadyAt=restore(carry.skill)
    this.sword.counterReady=restore(carry.swordCounter)
    if(this.flare&&carry.flare){this.flare.energy=carry.flare.energy;this.flare.focusReady=restore(carry.flare.focus)}
    if(this.reaper&&carry.reaper){
      this.reaper.soul=carry.reaper.soul;this.reaper.bloodUntil=restore(carry.reaper.blood);this.reaper.markReadyAt=restore(carry.reaper.mark)
      this.hunter.reaperBlood=this.reaper.bloodActive(this.elapsed)
    }
    if(this.mimic&&carry.mimic){
      this.mimic.points=carry.mimic.points;this.mimic.used=carry.mimic.used
      this.mimic.readyAt=restore(carry.mimic.summon);this.mimic.leapReadyAt=restore(carry.mimic.leap)
    }
    if(this.tachi&&carry.tachi){this.tachi.ki=carry.tachi.ki;this.tachi.drawReady=restore(carry.tachi.draw);this.tachi.flightReady=restore(carry.tachi.flight)}
    if(this.sniper&&carry.sniper){
      this.sniperChamberEmpty=carry.sniper.empty
      this.sniperRetained=carry.sniper.retained;this.sniperDecayAt=restore(carry.sniper.decay)
      this.sniperReadyAt=restore(carry.sniper.shot);this.scanReadyAt=restore(carry.sniper.scan)
    }
    if(this.naganotama&&carry.tama){
      this.tamaReadyAt=restore(carry.tama.field);this.tamaSpentUntil=restore(carry.tama.fatigue)
      this.tamaReady.charge=restore(carry.tama.charge);this.tamaReady.condense=restore(carry.tama.condense)
    }
    if(this.prankster&&carry.prankster)this.prankster.readyAt=restore(carry.prankster.plant)
    // Complete an already paid-for drink/reload in the next fight, not for free during the swap.
    if(carry.drinkProgress!==undefined){this.setPlayer('drink');this.pt=carry.drinkProgress}
    else if(this.sniper&&carry.sniper?.reloadProgress!==undefined){this.setPlayer('reload');this.pt=carry.sniper.reloadProgress}

    const valid=(p:Vector3)=>!this.arena.blocksGround(p.x,p.z,.44)&&flatDistance(p,this.m)>=this.bossGroundRadius+.55
    if(carry.fieldId===this.arena.data.id&&valid(carry.position)){
      this.p.copy(carry.position)
      this.playerYaw=carry.yaw
    }else if(!valid(this.p)){
      const spawn=this.p.clone(),pick=spawn.clone()
      outer: for(const radius of [1.5,3,5,8,12]){
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6
          pick.set(spawn.x+Math.sin(a)*radius,0,spawn.z+Math.cos(a)*radius)
          if(valid(pick)){this.p.copy(pick);break outer}
        }
      }
    }
    this.p.y=this.arena.height(this.p.x,this.p.z)
    this.hunter.root.rotation.y=this.playerYaw
    this.monster.root.updateMatrixWorld(true)
  }

  update(dt: number, input: BattleInput, viewYaw: number) {
    this.controls=input
    if (this.outcome) {
      this.clearWeather()
      if(this.reaper && this.outcomeTime===0) {
        this.reaper.reset()
        this.hunter.reaperBlood=false
        this.hunter.reaperBranch=undefined
      }
      if(this.tachi){
        if(!this.tachi.endVoice){this.tachi.clearBranch();this.tachi.action=undefined;this.tachi.endVoice=true;this.tachi.voice(this.outcome==='victory'?'victory':'defeat')}
        const sheathing=this.outcome==='victory' && this.outcomeTime>=2.15
        if(sheathing && this.outcomeTime-dt<2.15)this.fx.sound('tachi-sheathe',this.p,.8)
        this.hunter.tachiModel?.pose(sheathing?'Sheathe':this.outcome==='victory'?'Victory':'Defeat',dt,this.tachi.ki,this.fx.limit,sheathing?this.outcomeTime-2.15:this.outcomeTime)
      }
      if(this.naganotama){this.tamaQueue=undefined;this.tamaCast=undefined;this.tamaVisual?.clear()}
      this.tamaVisual?.hide()
      if(this.naganotama) this.hunter.poseNaganotama(dt,this.outcome==='failure'?'spent':'float',0,0)
      if (this.drinking) this.setPlayer('free')
      input.clearCombatBuffer()
      if(this.sniper)this.fx.markTarget()
      this.outcomeTime += dt
      this.prankster?.reset()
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
    this.pt += dt; this.bt += dt*((this.bossState==='windup'||this.bossState==='attack')?this.spaceMoveTempo:1)
    const restrained=this.readPlayerRestraint(input,dt)
    if(restrained)this.flare?.cancelCombo()
    this.flare?.fire.startFrame(this.fx.limit>=16)
    if(restrained && this.reaper) {this.reaper.interrupt();input.clearCombatBuffer();input.cancelGestures()}
    if (!restrained && input.take('potion') && this.canDrinkPotion) {
      this.tachi?.voice('potion')
      this.remainingPotions--
      this.setPlayer('drink')
    }
    if (!restrained && input.take('lock') && !this.drinking && !this.sniperReloading && !this.tamaFatigue) {
      if(this.flare)this.selectLockTarget(this.lockedMonster??this.defaultLockTarget(),true)
      else this.lockedMonster=this.lockedMonster?undefined:this.defaultLockTarget()
    }
    this.immune=Math.max(0,this.immune-dt)
    this.staminaDelay=Math.max(0,this.staminaDelay-dt)
    this.recentlyStaggered=Math.max(0,this.recentlyStaggered-dt)
    if (!this.staminaDelay) {
      const rate=this.elapsed<this.guardRecoveryUntil?staminaRecovery.guardRate:staminaRecovery.normalRate
      this.stamina=Math.min(this.weapon.stamina,this.stamina+rate*this.staminaRecoveryScale*(this.infection?.stage.stamina??1)*dt)
    }
    this.reverseMovement=Math.max(0,this.reverseMovement-dt)
    this.prankster?.update(this.elapsed,this.reticleTargets)
    if(restrained && this.sniper) { this.rememberSniper(); this.sniperSkillTarget=undefined; this.sniperPending=undefined }
    const walking=this.weather && this.weatherStatus.canWalk && !restrained
    if(this.weather) this.weatherWalk.copy(this.p)
    if(!restrained) this.updatePlayer(dt,input,viewYaw)
    if(this.weather) this.weatherWalk.subVectors(this.p,this.weatherWalk)
    if(!this.coop)this.updateBoss(dt)
    const spell=this.spellAfterBoss
    this.spellAfterBoss=undefined
    if(spell && !this.outcome) this.strikeWithFlare(spell)
    if(this.magic && this.flareModel) {
      if(!this.outcome) {
        this.explodeEmber(this.magic)
        this.magic.tick(dt,this.arena,(volume,damage,label)=>this.strikeWithMagic(volume,damage,label,false),this.elapsed,
          this.soloRiskEnabled?soloFocusEnergy(this.soloBodyGap):undefined)
      }
      if(this.outcome) this.magic.stop()
    } else if(this.reaper) this.strikeWithScythe(this.reaper)
    else if(this.prankster && !this.outcome) {
      if(this.playerState==='skill') {
        if(this.prankster.sidePlant && !this.prankster.mark && this.pt>=.215 && this.pt<=.43) {
          this.hunter.carryPranksterFirecracker(this.prankster.marker)
        }
        this.plantFirecracker(this.prankster)
      }
      else if(this.playerState==='trick') this.fireTrick(this.prankster)
      else this.firePellet(this.prankster)
      this.prankster.update(this.elapsed,this.reticleTargets)
    } else if(this.mimic) this.updateMimic(this.mimic,dt)
    else if(this.tachi) this.tachiContact()
    else if(this.sniper) this.fireSniper()
    else if(this.naganotama) this.updateTamaDamage(dt)
    else if(this.playerState==='skill') this.strikeWithAdvancingSlash()
    else this.strikeMonster()
    if(this.outcome) this.clearWeather()
    else this.weather?.step(dt,this.weatherWalk,!!walking && this.weatherStatus.canWalk)
    if(this.outcome) this.clearWeather()
    if(this.sniper){const target=this.scannedTarget;this.fx.markTarget(target?this.targetingPointFor(target):undefined)}
    if (this.lockedMonster && !this.reticleTargets.includes(this.lockedMonster)) {
      this.lockedMonster = this.closestLockTarget()
    }
  }

  // Multi-monster hunts share one player controller. Each opponent keeps its own attack clock and HP.
  stepAsOpponent(host:Battle,dt:number,mayStartAttack:boolean,actorClock?:number) {
    this.playerHost=host
    this.mayStartAttack=mayStartAttack
    this.usesOpponentClock=actorClock!==undefined
    this.elapsed=actorClock??host.elapsed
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
      if(this.playerHost&&!this.usesOpponentClock) this.elapsed=this.playerHost.elapsed
      this.onDodge(direction)
    }
  }

  hitOpponent(part:MonsterModel['parts'][number], damage:number, magic:boolean, label?:string, precision=false, periodic=false, ranged=false,shotCommitment?:number) {
    if(this.outcome || !this.acceptBossDamage()) return 0
    const tunedRange=!!this.playerHost?.sequentialOpponentSoloTuning&&ranged
    const dealt=precision
      ? this.applyMonsterHit(part,damage,label,periodic?tama.color:sniper.color,periodic?0:.22,
        label==='仕切り直し'?sniper.stepDamageCap:label==='見極めショット'?sniper.focusDamage:1000,periodic,ranged,shotCommitment)
      : magic ? this.applyMonsterHit(part,this.magicBossDamage(damage)*this.magicPartBonus(part),label??'エネルギーショット',label?0xff9537:0xffb070,.40,Infinity,false,tunedRange,shotCommitment)
      : this.applyMonsterHit(part,Math.round(damage*part.config.multiplier),label,undefined,1,Infinity,false,tunedRange,shotCommitment)
    if(this.outcome) this.afterOpponentStep()
    return dealt
  }

  protected afterOpponentStep() {}
  protected animateBossDefeat(dt:number) {
    this.monster.animate('defeat',dt,clamp(this.outcomeTime/this.defeatDuration,0,1))
  }

  get questData() { return this.monster.data }
  get cameraMonster() { return this.monster }
  get cameraProfile():FieldCamera|undefined { return this.coop?.boss.cameraProfile }
  get sceneModels():readonly MonsterModel[] { return [this.monster] }
  get cachedModels():readonly MonsterModel[] { return this.sceneModels }
  get shadowModels() { return this.sceneModels }
  setSceneModelsVisible(visible:boolean) {
    for(const model of this.sceneModels) model.root.visible=visible
  }
  get primaryBossHealth() { return {name:this.monster.data.name,hp:this.bossHp,max:this.monster.data.hp} }
  get secondaryBossHealth(): {name:string; hp:number; max:number} | undefined { return this.coopHealth?.[0] }
  get tertiaryBossHealth(): Battle['secondaryBossHealth'] { return this.coopHealth?.[1] }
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
  get reticleTargets(): readonly MonsterModel[] { return this.coopTargetList??this.coop?.boss.reticleTargets??[this.monster] }
  get targetControlModels(): readonly MonsterModel[] { return this.coopTargetList??this.coop?.boss.targetControlModels??this.reticleTargets }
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
    if(this.flare)this.flareLocks=this.lockedMonster?[monster,...this.flareLocks.filter(m=>m!==monster && this.reticleTargets.includes(m))].slice(0,3):[]
  }
  protected clearLockTarget() { this.lockedMonster=undefined;this.flareLocks=[] }

  protected defaultLockTarget() { return this.monster }
  get aimedMonster() { return this.lockedMonster ?? this.defaultLockTarget() }
  get rageLabel() { return this.coopDisplay?.rage??'怒り' }
  get statusNotice():string { return this.coopDisplay?.notice??this.coop?.boss.coopStatus?.(this)??'' }
  get bossResource(): number | undefined { return this.coopDisplay?.resource }
  get attentionLevel(): number | undefined { return this.coopDisplay?.attention }
  get mudSeconds() { return this.coopDisplay?.mud??0 }
  get dodgeLockSeconds() { return this.coopDisplay?.binding??0 }
  protected get staminaRecoveryScale():number { return this.coop?.boss.coopTarget===this?this.coop.boss.staminaRecoveryScale:1 }
  protected get walkingScale():number { return this.coop?.boss.coopTarget===this?this.coop.boss.walkingScale:1 }
  protected get attackRecoveryScale():number { return this.coop?.boss.coopTarget===this?this.coop.boss.attackRecoveryScale:1 }
  protected get playerJustGuarding():boolean {
    return this.playerHost&&(this.party||this.playerHost.sequentialOpponentSoloTuning)?this.playerHost.playerJustGuarding:this.preciseGuardReady && this.stamina>0
  }
  protected onPlayerAttack() { if(this.coop?.boss.coopTarget===this)this.coop.boss.onPlayerAttack() }
  // Only live world objects are removable. Preserve cooldowns, buffered input and instant shots.
  protected rangedObjects(center:Vector3,radius:number,clear=false):{field:boolean,bomb:boolean,shots:number} {
    if(this.party&&this.playerHost)return this.playerHost.rangedObjects(center,radius,clear)
    const field=!!this.tamaZone && flatDistance(this.tamaZone.center,center)<=radius
    const bomb=!!this.prankster?.mark && flatDistance(this.prankster.mark.target.root.position,center)<=radius
    if(clear && field){
      this.tamaZone=undefined
      this.tamaHold=this.tamaStepLeft=0
      this.tamaVisual?.hide()
    }
    if(clear && bomb)this.prankster?.clearMark()
    let shots=this.flare?.shotsWithin(center,radius,clear)??0
    for(const shot of this.tamaShots)if(shot.left>0 && flatDistance(shot.position,center)<=radius){
      shots++
      if(clear)shot.left=0
    }
    if(this.mimic)for(let i=this.mimic.shots.length-1;i>=0;i--){
      const shot=this.mimic.shots[i]
      if(shot.age>=0&&flatDistance(shot.model.position,center)<=radius){
        shots++
        if(clear)this.mimic.recycle(i)
      }
    }
    return {field,bomb,shots}
  }
  protected readPlayerRestraint(_input:BattleInput,_dt:number) { return false }
  protected holdPlayerRestraint(dt:number,allowGuard=false) {
    this.guard=allowGuard && this.stamina>0; this.missJustGuard()
    this.windPushDistance=0; this.shove.set(0,0,0)
    this.setPlayer('hit'); this.playerHitDuration=.12; this.chargeValue=0
    if(this.naganotama)this.hunter.poseNaganotama(dt,'hurt',0,0)
    else if(this.flareModel)this.flareModel.pose('Hit',dt,.52)
    else this.hunter.pose(this.guard?'guard':'hit',.52,dt,0,0)
  }
  protected releasePlayerRestraint() { if(this.playerState==='hit')this.setPlayer('free') }
  protected get justGuardWindow() { return this.mimic ? mimicGuardWindow : justGuard.window }
  protected get preciseGuardReady() { return this.guarding && this.elapsed<=this.justGuardUntil+1e-9 }
  protected get playerHitImmune():boolean { if(this.party&&this.playerHost)return this.playerHost.playerHitImmune;return this.immune>0 || this.playerState==='down' || this.playerState==='rise' }
  protected bossPartEnabled(_part:MonsterModel['parts'][number]) { return true }
  protected strikeRangedObstacle(a:Vector3,b:Vector3,damage:number) { return this.weather?.shoot?.(a,b,damage)??false }
  protected rangedBossDamage(damage:number,_ranged:boolean) { return damage }
  protected get movementPenalty():number { return this.coop?.boss.coopTarget===this?this.coop.boss.movementPenalty:(this.infection?.stage.walk??1) }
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
      if(this.tamaCast)return Math.max(0,arts[this.tamaCast.art].duration-this.pt)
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
      case 'brace': return Math.max(0,this.braceEnd-this.pt)
      case 'swing': return Math.max(0,(this.naganotama ? tama.beamRecovery : this.sniper ? this.sniperRecovery : this.swingDodgeAfter)-this.pt)
      case 'cast': {
        const cast=this.flare?.cast
        return cast?Math.max(0,Math.min(cast.duration,cast.release+cast.dodgeDelay*this.attackRecoveryScale)-this.pt):0
      }
      case 'skill': return Math.max(0,(this.sniper?sniperSkills[this.sniperAction].duration:this.mimic?this.mimic.duration:(this.flare?emberHop.duration:this.prankster?firecrackerDash.dodgeAfter:advancingSlash.dodgeAfter))-this.pt)
      case 'trick': return this.prankster?.action?Math.max(0,shotMoves[this.prankster.action].duration-this.pt):0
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
  get fieldDarkness() { return this.coopDisplay?.darkness??0 }
  get field() { return this.arena }
  get defeatDuration() { return 1.65 }
  get cameraFlightHeight():number { return this.coop?.boss.cameraFlightHeight??0 }
  protected get bossGroundRadius():number { return this.coop?.boss.opponentGroundRadius??this.monster.data.radius }
  protected get guarding() { return this.playerHost?.guard??this.guard }
  protected get soloImpactTuningId() { return this.monster.data.id }
  protected get attackDamageMultiplier() { return this.monster.data.power*(this.rage?1.1:1) }

  private setPlayer(state: FighterState) {
    if(this.coop&&['trick','swing','cast','tamaArt','skill','tachi','brace','charge'].includes(state)){
      this.coop.shieldUntil=0;this.coop.attack()
    }
    if(['hit','guardBreak','down','dodge','drink'].includes(state)) this.flare?.cancelCombo()
    if(this.reaper && state!=='swing' && state!=='free') {
      this.reaper.interrupt()
      this.hunter.reaperBranch=undefined
      if(state!=='dodge') {
        this.controls?.clearCombatBuffer()
        this.controls?.cancelGestures()
      }
    }
    if(this.prankster) {
      if(this.playerState==='skill' && !this.prankster.mark) this.prankster.marker.removeFromParent()
      if(this.playerState==='trick') this.prankster.action=undefined
      if(state==='down'||state==='guardBreak'||state==='hit'||state==='drink'||state==='dodge') {
        this.prankster.forget()
        this.prankster.quickDraw=this.prankster.sidePlant=false
        this.controls?.clearCombatBuffer()
      }
    }
    if(this.tachi && state!=='free' && state!=='tachi'){
      this.tachi.clearBranch();this.tachi.comboUntil=this.tachi.drawUntil=-1
    }
    if(this.playerState==='tachi' && state!=='tachi' && this.tachi){
      if(this.tachi.action==='Read'){this.skillReadyAt=this.elapsed+4;this.tachi.voice('miss')}
      this.tachi.action=undefined
      this.fx.endBlade()
    }
    if(this.naganotama && (state==='hit'||state==='guardBreak'||state==='down')){
      this.tamaQueue=undefined;this.tamaCast=undefined
      this.tamaGuardUntil=this.tamaBeamUntil=this.tamaDodgeUntil=0
    }
    if(this.isGreatsword && state!=='free') {
      this.sword.clear()
      if(state==='hit'||state==='down'||state==='guardBreak'||state==='drink') this.controls?.clearCombatBuffer()
    }
    if(state==='free') this.sword.pose=undefined
    if(state!=='free' && state!=='swing') this.sniperReloadQueued=false
    if(this.drinking) {
      this.hunter.hidePotion()
      this.flareModel?.hidePotion()
    }
    if(this.mimic) {
      if(state!=='free')this.mimic.forget()
      if(state!=='skill')this.mimic.move=undefined
      if(state==='hit'||state==='down'||state==='guardBreak'){
        this.controls?.clearCombatBuffer()
        for(let i=this.mimic.shots.length-1;i>=0;i--)if(this.mimic.shots[i].age<0)this.mimic.recycle(i)
      }
    }
    if(this.sniper && ['hit','down','guardBreak','rise','drink','reload','dodge'].includes(state)) {
      this.rememberSniper(); this.sniperPending=undefined; this.sniperSkillTarget=undefined; this.sniperChargeRoute=''
      this.hunter.cancelSniperMotion(); this.fx.hideScanLines()
    }
    this.playerState=state
    this.previousBladeSwing=this.continuousBlade=false
    if(state==='trick'||state==='swing'||state==='cast'||state==='skill'&&(this.mimic||!this.sniper&&!this.flare))this.onPlayerAttack()
    if (state==='hit') this.playerHitDuration=.42
    this.pt=0
  }
  protected setBoss(state: BossState) { this.bossState=state; this.bt=0; this.terrainRushStopped=false }
  private useStamina(cost: number) {
    if (this.stamina < cost) return false
    this.stamina -= cost; this.staminaDelay = staminaRecovery.delay; return true
  }
  protected moveEntity(pos: Vector3, motion: Vector3, speed: number, radius: number, target: Vector3, targetRadius: number) {
    if(this.weather?.walkScale&&pos===this.p&&this.weatherStatus.canWalk)speed*=this.weather.walkScale(pos)
    if(this.weather?.solid){
      this.terrainTarget??=new Vector3()
      this.terrainTarget.copy(pos).addScaledVector(motion,speed)
      const actor=pos===this.p?'player':this.bossState==='attack'&&this.attack?.id==='rush'?'rush':'monster'
      if(this.weather.solid(pos,this.terrainTarget,radius,actor)){
        if(actor==='rush')this.terrainRushStopped=true
        return
      }
    }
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
    if (chargeCancelled && !this.naganotama && this.playerState==='charge') this.setPlayer('free')
    if(this.isGreatsword) {
      if(chargeCancelled) { this.sword.released=false; input.take('charge') }
      else if(releasedCharge && input.has('charge')) this.sword.released=true
      if(!input.has('charge') && this.playerState!=='charge') this.sword.released=false
    }
    const magnitude=Math.hypot(this.move.x,this.move.y)
    const dir=this.direction.set(-Math.cos(viewYaw)*this.move.x-Math.sin(viewYaw)*this.move.y,0,Math.sin(viewYaw)*this.move.x-Math.cos(viewYaw)*this.move.y)
    const target=this.lockTarget
    const extraTarget=this.extraAttackTarget
    const angle = yawTo(this.p,extraTarget??target)
    let pose: HunterPose='idle', phase=0
    const wasGuarding=this.guard
    const guardPressed=(!magic || this.playerState==='free') && input.take('guard')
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
    if(this.sniper && !this.sniperNeedsReload && this.sniperReload>.2) input.take('charge')
    if (this.drinking) {
      input.clearCombatBuffer()
      if(reaper) input.cancelGestures()
      if (this.pt+1e-9>=healingPotion.duration) {
        const restored=Math.min(Math.round(healingPotion.hp*(this.infection?.stage.potion??1)),this.effectiveMaxHp-this.hp)
        this.hp+=restored
        this.setPlayer('free')
        this.coop?.heal()
        this.fx.heal(this.p,restored)
        if(this.flareModel) this.flareModel.pose('Idle',0)
        else this.hunter.pose('idle',0,dt,0,0)
      } else if(this.tachi)this.hunter.tachiModel?.pose('Drink',dt,this.tachi.ki,this.fx.limit,this.pt)
      else if(this.flareModel) this.flareModel.drink(this.pt)
      else this.hunter.pose('drink',this.pt/healingPotion.duration,dt,0,0)
      return
    }
    const kit=this.prankster
    if(magic && (guardHeld || guardPressed || input.has('dodge')))magic.cancelCombo()
    const requestedSkill=!this.isGreatsword && !this.tachi && !reaper && !kit && (!this.mimic || input.legacyMimic) && !this.naganotama && (!magic || this.playerState==='free') && (this.sniper ? input.has('skill') : input.take('skill'))
    const mimic=this.mimic
    if(this.sniperRetained>0 && this.elapsed>this.sniperDecayAt) {
      this.sniperRetained=Math.max(0,this.sniperRetained-sniper.decayPerSecond*Math.min(dt,this.elapsed-this.sniperDecayAt))
    }
    if(this.playerState==='skill' && !this.sniper && this.pt+1e-9>=(mimic?mimic.duration:this.activeSkill.duration)) {
      this.setPlayer('free')
    }
    if(kit?.action && this.playerState==='trick' && this.pt+1e-9>=shotMoves[kit.action].duration) this.setPlayer('free')
    const canDodge = this.playerState==='free' || this.playerState==='charge' ||
      (this.playerState==='swing' && this.pt > (this.naganotama ? tama.beamRecovery : this.sniper ? this.sniperRecovery : this.swingDodgeAfter)) ||
      (this.playerState==='cast' && magic?.canDodge(this.pt) && (this.attackRecoveryScale===1||this.playerEvadeDelay<1e-9)) ||
      (this.playerState==='skill' && !magic && !this.sniper && this.pt+1e-9>=(mimic?mimic.duration:(this.prankster?.sidePlant?sidePlant.dodgeAfter:this.prankster?firecrackerDash.dodgeAfter:advancingSlash.dodgeAfter)))
    if (this.guardBroken || mimic && ['hit','down','rise'].includes(this.playerState)) input.clearCombatBuffer()
    if (chargeCancelled && mimic)mimic.pendingTap=false
    if ((this.sniper && this.playerState==='charge') || this.dodgeLockSeconds>0) input.take('dodge')
    else if (canDodge && input.take('dodge') && this.useStamina(20)) {
      input.clearCombatBuffer()
      this.startDodge(dir,magnitude)
    }
    if(this.isGreatsword) {
      if(this.playerState==='swing' && this.sword.origin) {
        const s=this.strike
        this.sword.window(this.sword.origin,this.elapsed-this.pt,s.windup+s.active+s.recovery*this.attackRecoveryScale,s.windup+s.active)
      }
      if(this.playerState==='brace' && this.pt>=this.braceEnd) this.setPlayer('free')
      const defense=guardHeld || guardPressed
      const guardFinishing=this.playerState==='swing' && this.pt>=this.strike.windup+this.strike.active+this.strike.recovery*this.attackRecoveryScale
      if(defense && (this.playerState==='free' || guardFinishing) && !(this.sword.route('mark',this.elapsed)==='retort' && input.has('mark') && !guardPressed)) {
        input.clearCombatBuffer()
        if(this.sword.origin!=='perfect' || guardPressed) this.sword.clear()
      } else if(!defense || this.sword.route('mark',this.elapsed)==='retort') {
        this.trySwordInput(input,dir,magnitude,angle)
      }
    }
    // Dispatch after a completed projectile/plant contact, and after legal evasive inputs.
    if(kit && this.playerState==='free' && (guardPressed||guardHeld) && this.stamina>0) {
      kit.forget()
      input.take('scatter'); input.take('skill'); input.take('charge')
    }
    if(kit && !guardPressed && !guardHeld) {
      const context=kit.context(this.elapsed)
      const chain=(this.playerState==='swing' && this.struck && !this.charged && context==='shot') ||
        (this.playerState==='skill' && context==='plant' && this.pt>=.36)
      if(this.playerState==='free' || chain) {
        if(input.take('scatter') && this.elapsed+1e-8>=kit.readyAt && this.useStamina(8)) {
          const action=kit.third(this.elapsed)
          input.clearCombatBuffer()
          this.setPlayer('trick')
          kit.action=action; kit.nextShot=0; kit.readyAt=this.elapsed+scatterCooldown
          kit.forget()
          if(this.lock) this.playerYaw=yawTo(this.p,this.lockTarget)
          forward(this.playerYaw,kit.retreatDirection)
        } else if(input.take('skill') && !kit.mark && !this.skillCooldown) {
          kit.sidePlant=context==='shot'
          kit.plantSide=Math.abs(this.move.x)>.13?Math.sign(this.move.x):0
          this.beginSkill(dir,magnitude)
          if(kit.sidePlant) {
            const yaw=yawTo(this.p,this.lockTarget)
            if(kit.plantSide) forward(yaw-kit.plantSide*.62,this.skillDirection)
            this.playerYaw=yaw
            this.fx.trickDust(this.p,0xbda887,1.8)
          }
        } else if(input.has('charge') && (chain || this.playerState==='free') && this.useStamina(12)) {
          kit.quickDraw=context==='shot' && input.held('charge')
          kit.chargeFlashed=false
          this.setPlayer('charge')
          this.fx.sound('magic-charge',this.p)
        }
      }
    }
    if(this.sniper && this.playerState==='charge' && requestedSkill && !this.skillCooldown) this.beginSniperStep(dir,magnitude,input)
    if(reaper && this.playerState==='dodge' && this.pt>=dodgeTiming.duration-.14 && input.has('attack')) {
      this.startShadowReap(input)
    }
    if(mimic && !input.legacyMimic && !guardHeld && !guardPressed &&
        (this.playerState==='free' || this.playerState==='swing' && mimic.context(this.elapsed))) {
      this.readMimicAction(mimic,input)
    }
    if (this.playerState==='free') {
      // Even a tap that starts and ends between simulation steps can guard that step.
      this.guard=(guardHeld || guardPressed) && this.stamina>0
      if(this.guard && reaper){
        reaper.interrupt()
        input.clearCombatBuffer();input.cancelGestures()
      }
      if(this.guard && mimic && !input.legacyMimic){
        if(mimic.context(this.elapsed)!=='guard')mimic.forget()
        input.take('skill');input.take('mark');input.take('charge');input.take('attack')
      }
      if (this.guard && guardPressed && this.elapsed+1e-9>=this.justGuardReadyAt) {
        this.justGuardUntil=this.elapsed+this.justGuardWindow-(this.coop?.defenseLead??0)
        if(this.coop)this.coop.defenseLead=0
      }
      if(!this.guard && this.sniperNeedsReload && (input.take('charge') || this.sniperReloadQueued)) {
        this.setPlayer('reload')
        this.fx.sound('guard-raise',this.p)
        this.updateSniperReload(dt,input)
        return
      }
      if(this.guard && this.sniper) this.rememberSniper()
      if (this.guard && !wasGuarding) {
        this.fx.sound('guard-raise',this.p)
      }
      const chain=magic?.pending
      const quick=!!magic?.pendingQuick
      if(chain)magic!.cancelCombo()
      const hop=chain==='skill'||!chain&&requestedSkill
      if (!this.guard && this.sniper && input.has('analyze') && !this.scanCooldown && this.reticleTargets.includes(this.aimedMonster) && this.useStamina(analysis.cost)) {
        const chain=this.chainAt(input.bufferAge?.('analyze')??0)
        input.take('analyze');input.clearCombatBuffer();this.beginSniperScan(chain)
      } else if (!this.guard && !reaper && hop && !this.skillCooldown && !this.prankster?.mark &&
        (!mimic || mimic.canSummon(this.elapsed))) {
        if(!this.sniper)input.clearCombatBuffer()
        if(mimic) {
          const summoned=mimic.summon(this.elapsed,this.p,this.playerYaw,this.aimedMonster)
          if(summoned) {
            this.setPlayer('skill')
            mimic.move='cast'
            const shot=mimic.shots[mimic.shots.length-1]
            shot.age=0;shot.model.scale.setScalar(.6)
            this.fx.sound('magic-shot',summoned.position)
            this.fx.burst(summoned.position,megane[summoned.color].color,false,.4)
          }
        } else if(this.sniper) this.beginSniperStep(dir,magnitude,input)
        else this.beginSkill(dir,magnitude,chain==='skill'&&quick)
      } else {
        if (magnitude>0 || this.lock) {
          const aim=this.lock ? angle : Math.atan2(dir.x,dir.z)
          this.playerYaw += wrap(aim-this.playerYaw)*Math.min(1,dt*16)
        }
        const focus=!!magic && (chain==='focus' || !chain && input.take('focus'))
        const spellRequested=!!magic && (chain==='charge' || !chain && input.take('charge'))
        const allowShot=!magic || !(focus || spellRequested || hop || chain)
        const shot = allowShot && ((!mimic?.pendingTap && input.has('attack')) || !!magic && input.held('attack'))
        const charge = !kit && (!mimic || !!input.legacyMimic) && input.has('charge') && (!this.sniper || (!this.sniperNeedsReload && !this.sniperReload))
        if (!this.guard && extraTarget && (shot || charge)) this.playerYaw=yawTo(this.p,extraTarget)
        const aimed = !!extraTarget || this.lock || Math.abs(wrap(angle-this.playerYaw))<.60
        if (!this.guard && reaper && this.beginReaperAction(input)) {
          pose='swing'
        } else if (!this.guard && magic?.begin(shot,spellRequested,this.elapsed,aimed,focus,!!chain&&quick)) {
          input.clearCombatBuffer()
          if(aimed) this.playerYaw=angle
          this.setPlayer('cast')
          this.twinFirst=magic.cast?.clip==='Twin' && this.lock?this.aimedMonster:undefined
          this.twinTarget=this.twinFirst ?
            this.flareLocks.find(m=>m!==this.aimedMonster && this.reticleTargets.includes(m)):undefined
          if(focus)this.fx.sound('magic-charge',this.p,.70)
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
          const chain=this.sniper?this.chainAt(input.bufferAge?.('charge')??0):undefined
          input.clearCombatBuffer()
          this.setPlayer('charge')
          if(this.sniper) {
            this.sniperChargeRoute=chain==='quick'?'linked':chain==='step'?'reaim':''
            this.sniperStage=0; this.rememberSniper()
            if(chain==='step')this.fx.ring(this.p,.2,.86,.19,sniper.color)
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
      const move=sniperSkills[this.sniperAction]
      if(move.travel) {
        const from=this.sniperAction==='recoil'?.08:0
        const travel=(clamp((this.pt-from)/(move.duration-from),0,1)-clamp((this.pt-dt-from)/(move.duration-from),0,1))*move.travel
        const distance=travel*this.movementPenalty
        if(this.sniperAction==='step' || !this.arena.blocksGround(this.p.x+this.skillDirection.x*distance,this.p.z+this.skillDirection.z*distance,.44))
          this.moveEntity(this.p,this.skillDirection,distance,.44,this.m,this.bossGroundRadius)
      }
      this.playerYaw=this.sniperSkillTarget?yawTo(this.p,this.sniperSkillTarget.root.position):angle
      pose='idle'; phase=clamp(this.pt/move.duration,0,1)
      if(!move.travel && this.sniperAction!=='observe' && this.sniperSkillTarget) {
        this.fx.scanLines(this.targetingPointFor(this.sniperSkillTarget),phase)
      }
    } else if(this.playerState==='skill' && mimic) {
      pose='swing'
      phase=3*clamp(this.pt/mimic.duration,0,1)
      if(!input.legacyMimic)this.advanceMimicMotion(mimic,dt)
    } else if (this.playerState==='skill') {
      this.moveSkill(dt,this.activeSkill)
      if(!magic) {
        pose='swing'
        const { windup,activeUntil,duration }=kit?.sidePlant?sidePlant:kit?firecrackerDash:advancingSlash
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
      if(this.chargeValue===1 && this.pt-dt<tama.beamTime){this.hitPoint.copy(this.p).y+=1.38;this.fx.ring(this.hitPoint,.10,.62,.22,tama.blastColor)}
      if(!input.held('attack') || this.pt>=tama.beamTime+.7) {
        const start=this.tamaOrigin.copy(this.p); start.y+=1.37
        const direction=this.tamaHeading
        if(this.lock || extraTarget) {
          const aim=extraTarget??this.targetingPointFor(this.aimedMonster)
          direction.subVectors(aim,start).normalize()
        } else forward(this.playerYaw,direction)
        this.tamaBeam={ratio:this.chargeValue,end:new Vector3().copy(start).addScaledVector(direction,tama.beamRange)}
        this.setPlayer('swing')
        this.tamaBeamUntil=this.elapsed+tama.beamRecovery*this.attackRecoveryScale+.45
      }
    } else if(this.playerState==='charge' && this.sniper) {
      this.chargeValue=sniperChargeRatio(this.pt)
      const stage=this.chargeValue>=1?4:this.chargeValue>=.75?3:0
      if(stage===4 && this.sniperStage<4)this.fx.ring(this.hunter.sniperMuzzle(this.sniperStart),.1,.42,.15,sniper.color)
      if(stage>this.sniperStage){this.fx.sound(stage===4?'sniper-ready':'sniper-hum',this.p,stage===4?.42:.38);this.sniperStage=stage}
      this.playerYaw=angle
      pose='charge'; phase=this.chargeValue
      if (releasedCharge || !input.held('charge')) this.queueSniperShot(this.chargeValue,false)
    } else if (this.playerState==='charge') {
      const charge=mimic?mimicCharge:this.prankster ? (this.prankster.mark?.quickCharge?quickHeavyPellet:this.prankster.quickDraw?linkedHeavyPellet:heavyPellet) : this.sword.pose==='linked'||this.sword.pose==='rushCharge'?linkedCharge:greatswordCharge
      if(mimic && !input.legacyMimic && this.pt>=charge.fullTime && this.pt-dt<charge.fullTime) {
        this.fx.sound('mimic-charge',this.p)
        this.fx.ring(this.p,.12,.82,.18,mimicColor)
      }
      this.chargeValue=clamp(this.pt/charge.fullTime,.015,1); phase=this.chargeValue
      this.playerYaw += wrap(angle-this.playerYaw)*dt*(this.lock?10:2.5)
      if(kit?.quickDraw && this.chargeValue===1 && !kit.chargeFlashed) {
        kit.chargeFlashed=true
        this.hunter.pranksterMuzzle(this.hitPoint)
        this.fx.trickDust(this.hitPoint,0xffeb88,1.0)
        this.fx.sound('crystal',this.hitPoint,.53)
      }
      const chargeWalk=this.prankster?this.weapon.walk*.55:1.1
      this.moveEntity(this.p,dir,dt*chargeWalk*this.walkingScale*this.movementPenalty,.44,this.m,this.bossGroundRadius)
      pose='charge'
      if (releasedCharge || this.sword.released || !input.held('charge') || this.pt>=charge.autoReleaseTime) {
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
        this.fx.sound(mimic && !input.legacyMimic?'mimic-snap':this.prankster?'magic-shot':this.charged || this.combo===2 ? 'sword-heavy' : 'sword-light',this.p)
        if(reaper?.strike===deathline) {
          this.fx.ring(this.p,.5,2.25,.45,0xf63264,.65)
          this.fx.burst(this.p,0xfb265e,true,.65)
        }
      }
      phase=this.pt<s.windup ? this.pt/s.windup : this.pt<s.windup+s.active ? 1+(this.pt-s.windup)/s.active : 2+clamp((this.pt-s.windup-s.active)/s.recovery,0,1)
      if (phase<1 && reaper?.strike!==shadowReap) {
        const markedTarget=reaper?.markTarget
        if(markedTarget) {
          this.playerYaw += wrap(yawTo(this.p,markedTarget.root.position)-this.playerYaw)*Math.min(1,10*dt)
        } else if (extraTarget || this.lock || (flatDistance(this.p,target)<(this.prankster?8:4) && Math.abs(wrap(angle-this.playerYaw))<1.1)) {
          this.playerYaw += wrap(angle-this.playerYaw)*Math.min(1,10*dt)
        }
      }
      if(reaper?.strike===branches.pin) {
        const travel=(t:number)=>smooth(clamp((t-.045)/.218,0,1))*2.5
        const distance=(travel(this.pt)-travel(this.pt-dt))*this.movementPenalty
        if(distance>0) {
          if(Math.floor(this.pt/.075)>Math.floor((this.pt-dt)/.075)) this.fx.shadowEcho(this.p,this.playerYaw)
          this.stepReaper(distance)
        }
      } else if (phase>.72 && phase<1.67) this.moveEntity(this.p,forward(this.playerYaw,this.delta),s.lunge*this.movementPenalty*dt,.44,this.m,this.bossGroundRadius)
      if (this.pt>=duration) {
        if(reaper) reaper.endsAt=this.elapsed
        if(reaper && (guardHeld || guardPressed) && this.stamina>0){
          reaper.interrupt();input.clearCombatBuffer();input.cancelGestures()
          this.setPlayer('free');pose='idle'
        } else if(reaper && (input.has('blood') || input.has('mark') || input.has('skill') || input.has('deathline')) && this.useReaperSkill(input)) {
          phase=this.playerState==='swing' && this.pt===0 ? 0 : 3
          if(this.pt>0) this.setPlayer('free')
        } else if (this.combo<2 && !mimic?.pendingTap && !this.charged && input.has('attack') && this.useStamina(5)) {
          input.clearCombatBuffer()
          if(reaper) this.beginReaperStrike(this.combo+1)
          else this.beginSwing(this.combo+1,false)
          phase=0
        } else { this.setPlayer('free'); pose=reaper?'swing':'idle'; phase=reaper?3:0 }
      }
    }
    if(this.playerState==='brace') { pose='guard'; phase=this.pt }
    if (this.playerState==='dodge') {
      pose='dodge'; phase=clamp(this.pt/dodgeTiming.duration,0,1)
      this.moveEntity(this.p,this.roll,this.weapon.roll*(1-dodgeTiming.slowdown*phase)*dt,.44,this.m,this.bossGroundRadius)
      if (phase>=1) {
        if(kit) kit.rollUntil=this.elapsed+pranksterDodgeGrace
        if(this.sniper)this.rememberSniper('dodge')
        if(this.naganotama)this.tamaDodgeUntil=this.elapsed+.65
        if(this.tachi)this.tachi.drawUntil=this.elapsed+tachiDodgeGrace
        this.setPlayer('free'); pose=kit && input.has('scatter')?'dodge':'idle'
        if(mimic && !input.legacyMimic) {
          mimic.grant('roll',this.elapsed,this.elapsed+mimicDodgeGrace)
          if(!guardHeld && !guardPressed && input.has('mark')){
            this.readMimicAction(mimic,input)
            if(mimic.move)pose='swing'
          }
        }
      }
    }
    if (kit?.action && this.playerState==='trick') {
      pose='swing'
      if(kit.action==='retreat') {
        const travel=(t:number)=>smooth(clamp((t-.07)/.24,0,1))
        this.moveEntity(this.p,kit.retreatDirection,-1.2*(travel(this.pt)-travel(this.pt-dt)),.44,this.m,this.bossGroundRadius)
        if(this.pt>=.32 && this.pt-dt<.32) this.fx.trickDust(this.p,0xb6a389,1.9)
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
        const distance=this.windPushDistance*(ease(travel)-ease(previous))
        const steps=this.obstacleSafeWindPush?Math.max(1,Math.ceil(distance/.18)):1
        const stride=distance/steps
        for(let i=0;i<steps;i++){
          if(this.obstacleSafeWindPush&&this.arena.blocksGround(this.p.x+this.shove.x*stride,this.p.z+this.shove.z*stride,.44))break
          this.moveEntity(this.p,this.shove,stride,.44,this.m,this.bossGroundRadius)
        }
        if(travel===1){this.windPushDistance=0;this.obstacleSafeWindPush=false}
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
      this.hunter.poseNaganotama(dt,pose==='swing'?'recoil':pose==='charge'?'beam':pose==='hit'||pose==='down'?'hurt':this.tamaHold?'prepare':'float',
        pose==='swing'?this.pt:pose==='charge'?this.chargeValue:this.tamaHold?this.tamaFieldCharge:this.tamaWindow('line'),magnitude)
      return
    }
    if(magic) {
      const hopProgress=clamp(this.pt/emberHop.moveDuration,0,1)
      this.flareModel!.root.position.y=this.playerState==='skill' ? .32*Math.sin(Math.PI*hopProgress) : 0
      if(this.playerState==='skill') {
        this.flareModel!.pose(magic.cross?'Cross':'Dodge',dt,magic.cross?this.pt:.60*hopProgress)
        magic.trace(this.p)
        return
      }
      const cast = magic.cast
      if(this.playerState==='cast' && cast) {
        this.flareModel!.pose(cast.clip,dt,this.pt)
        const model=this.flareModel!
        if(this.pt<cast.release && (cast.clip==='Focus'||cast.clip==='Twin'||cast.clip==='EnergyShot'||cast.clip.startsWith('Quick'))){
          model.hand.getWorldPosition(this.magicOrigin)
          model.otherHand.getWorldPosition(this.flarePalm)
          if(cast.clip==='Twin')this.magicOrigin.copy(this.flarePalm)
          else if(cast.clip!=='EnergyShot')this.magicOrigin.lerp(this.flarePalm,.5)
          if(cast.spell)magic.fire.gather(this.p,this.magicOrigin,this.pt,cast.release,cast.spell.radius,cast.spell.cost===300?3:cast.spell.cost===180?2:1)
          magic.fire.orb(this.magicOrigin,(cast.clip==='EnergyShot'?.12:cast.clip==='Quick3'?.46:.28)*Math.min(1,this.pt/cast.release),this.elapsed,1)
        }else if(cast.clip==='Twin' && this.pt<.30){
          model.hand.getWorldPosition(this.magicOrigin)
          magic.fire.orb(this.magicOrigin,.15,this.elapsed,-1)
        }
        const released=magic.release(this.pt,this.elapsed,this.attackRecoveryScale)
        if(released?.cast.clip==='EnergyShot' && (guardHeld || guardPressed || input.has('dodge')))magic.cancelCombo()
        if(released?.cast.spell) {
          const spell=released.cast.spell
          magic.fire.erupt(this.p,spell.radius*.83,true)
          if(spell.clip.startsWith('Quick'))this.fx.sound('flare-embers',this.p,.65)
          if(spell.clip==='Quick3')this.fx.shake=Math.max(this.fx.shake,.26)
          this.fx.sound(spell.sound,this.p)
          this.fx.ring(this.p,spell.radius*.95,spell.radius,.55,spell.color)
          this.fx.ring(this.p,.3,spell.radius,.38,spell.color)
          this.fx.burst(this.p,spell.color,true,spell.radius*.55)
          if(this.resolveSpellAfterBossStep) this.spellAfterBoss=spell
          else this.strikeWithFlare(spell)
        } else if(released) {
          const hand=released.kind==='left'?model.otherHand:model.hand
          hand.getWorldPosition(this.magicOrigin)
          if(released.kind==='focus')this.magicOrigin.lerp(model.otherHand.getWorldPosition(this.flarePalm),.5)
          const selected=released.kind==='right'?this.twinTarget??this.twinFirst:released.kind==='left'?this.twinFirst:undefined
          const target=selected && this.reticleTargets.includes(selected)?selected:undefined
          magic.launch(this.magicOrigin,this.playerYaw,released.kind,target?this.targetingPointFor(target):cast.aimed?this.magicLockPoint():undefined)
          this.fx.ring(this.magicOrigin,.1,released.kind==='focus'?.52:.26,.18,0xffc266,.48)
          this.fx.sound('magic-shot',this.magicOrigin)
        }
        if(this.pt>=cast.release+(cast.duration-cast.release)*this.attackRecoveryScale) {
          magic.cast=undefined
          this.setPlayer('free')
        }
      } else {
        magic.cast=undefined
        if(this.playerState==='free' && !this.guard && magic.followingBolt(this.elapsed)){
          if(this.flareModel!.followBolt(pose==='run',dt) && magnitude>.18)this.fx.sound('footstep',this.p,.75+.25*magnitude)
          return
        }
        const clip = { idle:'Idle',run:'Run',guard:'Guard',dodge:'Dodge',hit:'Hit',down:'Hit',rise:'Idle',swing:'Idle',charge:'Idle',drink:'Drink' }[pose]
        const time=pose==='dodge'?(this.dodgeBack?1-phase:phase)*.65:undefined
        if (this.flareModel!.pose(clip,dt,time) && magnitude > .18) {
          this.fx.sound('footstep',this.p,.75+.25*magnitude)
        }
      }
      return
    }
    if(mimic && !input.legacyMimic && this.hunter.mimic) {
      this.hunter.mimic.animate(pose,phase,dt,magnitude,this.combo,this.charged,mimic.move,this.pt)
      return
    }
    this.hunter.reaperBranch=pose==='swing'?reaper?.strike.branch:undefined
    if(kit) {
      const move:TrickPose|undefined=kit.action ?? (this.playerState==='skill' && kit.sidePlant?'sidePlant':
        kit.quickDraw && this.playerState==='charge'?'quickDraw':
        kit.quickDraw && this.playerState==='swing' && this.charged?'quickRelease':undefined)
      this.hunter.setTrickPose(move,this.pt,this.chargeValue,kit.rollSide,kit.rollForward,kit.plantSide,!!kit.mark)
    }
    if(this.sniper) {const aim=this.targetingPointFor(this.sniperSkillTarget??this.aimedMonster);this.hunter.sniperPitch=Math.atan2(this.p.y+1.5-aim.y,Math.max(.6,this.sniperDistance))}
    if(this.sniper) this.hunter.setSniperMotion(this.playerState==='skill'?this.sniperAction:this.playerState==='charge'?(this.sniperChargeRoute||'focus'):this.playerState==='swing'?'fire':'idle',this.pt,this.playerState==='swing'?this.sniperLastPower:this.chargeValue)
    if (this.hunter.pose(pose,phase,dt,this.combo,this.sniper && this.playerState==='skill'?1:magnitude,this.dodgeBack,this.playerState==='skill',false,this.sword.pose,this.sword.side)) this.fx.sound('footstep',this.p,.75+.25*magnitude)
    if(mimic || this.sniper) return
    this.previousA.copy(this.bladeA); this.previousB.copy(this.bladeB)
    this.hunter.blade(this.bladeA,this.bladeB)
    if(reaper?.strike.branch && pose==='swing' && phase<1) {
      const branch=reaper.strike.branch
      if((branch==='underworld'||branch==='bloodArc') && Math.floor(this.pt/.055)>Math.floor((this.pt-dt)/.055))
        this.fx.gatherScythe(branch,this.p,this.bladeA,this.bladeB,this.pt/reaper.strike.windup)
    }
    if(reaper?.strike===branches.underworld && pose==='swing') {
      // The visible cutting aura and the contact volume share the same endpoints.
      this.bladeB.x=this.p.x+(this.bladeB.x-this.p.x)*1.2
      this.bladeB.z=this.p.z+(this.bladeB.z-this.p.z)*1.2
    }
    this.continuousBlade=this.previousBladeSwing && pose==='swing'
    this.previousBladeSwing=pose==='swing'
    if (!this.prankster && pose==='swing' && phase>.98 && phase<1.99) {
      const tint=reaper && (reaper.strike.color ?? (reaper.strike===deathline || this.hunter.reaperBlood ? 0xff416c : reaper.strike===soulSiphon ? 0xc38cf2 : 0xf9bdc9))
      const ribbonStart=reaper?.strike===branches.burial?.37-.075*reaper.harvestStacks:.27
      this.fx.blade(this.bladeA,this.bladeB,this.charged && this.power>1,tint,ribbonStart)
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
  private beginSkill(direction:Vector3,magnitude:number,cross=false) {
    const magic=this.flare
    this.skillReadyAt=this.elapsed+this.activeSkill.cooldown
    this.skillBlocked=false
    this.skillTargets.clear()
    this.setPlayer('skill')
    if(this.isGreatsword) this.sword.window('step',this.elapsed,advancingSlash.duration,advancingSlash.activeUntil)
    if(magnitude>.13) this.skillDirection.copy(direction).normalize()
    else forward(this.prankster && this.lock?yawTo(this.p,this.lockTarget):this.playerYaw,this.skillDirection).multiplyScalar(magic ? -1 : 1)

    if(magic) {
      magic.plantEmber(this.p,this.elapsed,cross)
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
    if(this.sword.pose==='wheel') {
      const arc=this.sword.heading+this.sword.side*.82*(1-2*clamp((this.pt-dt*.5)/skill.moveDuration,0,1))
      forward(arc,this.skillDirection)
    }
    this.skillPosition.copy(this.p).addScaledVector(this.skillDirection,distance)
    if(this.flare?.cross && this.arena.blocksGround(this.skillPosition.x,this.skillPosition.z,.44)){
      this.skillBlocked=true
      return
    }
    this.moveEntity(this.p,this.skillDirection,distance,.44,this.m,this.bossGroundRadius)
    if(flatDistance(this.p,this.skillPosition)>1e-4) this.skillBlocked=true
  }

  private explodeEmber(magic:FlareCombat) {
    const position=magic.releaseEmber(this.elapsed)
    if(!position) return
    const { radius,color,damageRatio }=emberHop
    this.fx.sound('flare-1',position)
    if(magic.cross){
      this.fx.sound('flare-embers',position,.72)
      for(let i=0;i<magic.pathCount;i+=3)magic.fire.erupt(magic.path[i],.74)
      this.strikeWithMagic((p,r)=>magic.pathScore(p,r,this.arena),72,'交差残火')
      magic.cross=false
      return
    }
    this.fx.ring(position,.25,radius,.36,color)
    this.fx.burst(position,color,false,radius*.55)
    this.strikeWithMagic(center=>flatDistance(position,center)**2/radius**2,
      Math.round(flareSpells[0].damage*damageRatio),'残火跳び')
  }

  private plantFirecracker(prankster:PranksterCombat) {
    const {windup,activeUntil,reach}=prankster.sidePlant?sidePlant:firecrackerDash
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
    prankster.plant(target,this.hitPoint.copy(this.p).setY(part.center.y),this.elapsed,fromBehind,this.soloRiskEnabled&&target===this.soloRiskTarget)
    prankster.forget()
    prankster.plantUntil=this.elapsed+this.activeSkill.duration-this.pt+pranksterFollowupGrace
    this.fx.trickDust(prankster.marker.getWorldPosition(this.hitPoint),0xffd173,1.5)
    this.fx.ring(this.p,.35,1.3,.26,0xffad5c)
    this.fx.sound('guard-raise',this.p)
  }

  acceptsFirecracker(target:MonsterModel) {
    return target!==this.monster || this.acceptBossDamage()
  }

  private resetTama() {
    this.tamaZone=this.tamaQueue=this.tamaCast=this.tamaMark=undefined
    this.tamaGuardUntil=this.tamaBeamUntil=this.tamaDodgeUntil=this.tamaMarkUntil=0
    this.tamaReady.charge=this.tamaReady.condense=0
    for(const shot of this.tamaShots)shot.left=0
    this.tamaVisual?.clear()
    this.tamaBeam=undefined
    this.tamaHold=this.tamaStepLeft=this.tamaSpentUntil=this.tamaReadyAt=0
    this.tamaPressReady=true
    this.tamaVisual?.hide()
  }

  private updateTamaChannel(dt:number,input:BattleInput,dir:Vector3,magnitude:number,angle:number) {
    this.hunter.tamaQuality(this.fx.limit)
    this.tamaVisual?.prepare(this.tamaFieldCharge,this.p)
    this.tamaVisual?.afterimage(dt,this.p,this.tamaStepLeft>0)
    if(this.tamaFatigue>1e-8) {
      input.clearCombatBuffer()
      input.take('guard'); input.take('skill'); input.take('potion')
      this.hunter.poseNaganotama(dt,'spent',0,0)
      return true
    }
    if(this.updateTamaArts(dt,input,angle))return true
    const held=input.held('skill')
    if(!held) {this.tamaPressReady=true;this.tamaHold=0}
    if(this.tamaZone?.follows && (!held || this.playerState!=='free')) {
      this.tamaZone.follows=false
      this.tamaStepLeft=0
    }
    if(held && this.tamaPressReady && !this.tamaZone && !this.tamaFieldCooldown && this.playerState==='free' && !input.held('guard')) {
      this.tamaHold+=dt
      if(this.tamaHold+1e-8>=tama.hold && this.useStamina(tama.fieldCost)) {
        if(this.coop){this.coop.shieldUntil=0;this.coop.attack()}
        this.tamaZone={center:this.p.clone(),start:this.elapsed,tick:this.elapsed+tama.tick,pulses:0,follows:true,usedStep:false}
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
    input.take('attack');input.take('guard');input.take('skill')
    if(this.tamaStepLeft>0) {
      const step=Math.min(dt,this.tamaStepLeft)
      this.moveEntity(this.p,this.tamaHeading,step*tama.stepDistance/tama.stepDuration*this.movementPenalty,.44,this.m,this.bossGroundRadius)
      this.tamaStepLeft-=step
    } else this.moveEntity(this.p,dir,this.weapon.walk*tama.walkScale*this.walkingScale*this.movementPenalty*dt,.44,this.m,this.bossGroundRadius)
    if(this.lock || magnitude>0) this.playerYaw+=wrap((this.lock?angle:Math.atan2(dir.x,dir.z))-this.playerYaw)*Math.min(1,dt*16)
    this.hunter.root.rotation.y=this.playerYaw
    this.hunter.poseNaganotama(dt,this.tamaStepLeft>0?'step':'field',this.tamaStepLeft/tama.stepDuration,magnitude)
    field.center.copy(this.p)
    return true
  }

  private updateTamaArts(dt:number,input:BattleInput,angle:number) {
    const now=this.elapsed
    if(this.tamaCast && this.playerState==='tamaArt'){
      const cast=this.tamaCast, art=arts[cast.art]
      if(cast.art==='reverse')this.turnTama(dt,this.lock?angle:cast.mark?yawTo(this.p,cast.mark.root.position):this.playerYaw)
      this.hunter.poseNaganotama(dt,cast.art,this.pt,0)
      while(cast.beat<art.times.length && this.pt+1e-8>=art.times[cast.beat]){
        this.releaseTamaArt(cast.art,cast.button,cast.beat++,cast.mark)
      }
      if(this.pt+1e-8>=art.duration && cast.art!=='collapse'){
        this.tamaCast=undefined
        this.setPlayer('free')
      }
    }
    const shot=input.take('charge'), pulse=input.take('condense')
    const button=pulse?'condense':shot?'charge':undefined
    if(button && !this.tamaCooldown(button) && this.stamina>=tamaSlots[button].cost &&
      (this.playerState==='free' || this.playerState==='swing' || this.playerState==='tamaArt' ||
       this.playerState==='dodge' && this.pt>=dodgeTiming.duration-.20)){
      const remaining=this.playerState==='swing'?Math.max(0,tama.beamRecovery*this.attackRecoveryScale-this.pt):0
      this.tamaQueue={button,until:now+Math.max(.20,remaining+.05,this.tamaStepLeft+.04)}
    }
    const pending=this.tamaQueue
    if(pending && now>pending.until)this.tamaQueue=undefined
    // Keep the original recovery even when a key arrives on the first frame of the beam.
    if(this.tamaQueue && this.playerState==='swing' && this.pt+1e-8>=tama.beamRecovery*this.attackRecoveryScale)this.setPlayer('free')
    if(this.tamaQueue && this.playerState==='free' && this.tamaStepLeft<=1e-8){
      const slot=this.tamaQueue.button
      this.tamaQueue=undefined
      const key=this.tamaOption(slot)
      if(!this.tamaZone?.collapseAt && !this.tamaCooldown(slot) && this.useStamina(tamaSlots[slot].cost)){
        this.guard=false;this.missJustGuard()
        this.tamaReady[slot]=now+tamaSlots[slot].cooldown
        this.tamaCast={art:key,button:slot,beat:0,mark:key==='reverse'?this.selectedLockTarget??this.defaultLockTarget():this.tamaMarked}
        this.tamaHold=0
        this.setPlayer('tamaArt'); this.onPlayerAttack()
        const field=this.tamaZone
        if(field){
          field.follows=false
          if(key==='collapse'){
            field.collapseAt=now+.35
            field.collapseRadius=tama.finalRadius+(tama.radius-tama.finalRadius)*this.tamaFieldSeconds/tama.duration
          }
        }
        if(slot==='condense')this.fx.sound(key==='collapse'?'tama-draw':'magic-charge',field?.center??this.p,.7)
        if(key==='counter'||key==='repel')this.fx.sound('shield-on',this.p,.7)
        this.hunter.poseNaganotama(dt,key,0,0)
      }
    }
    return this.playerState==='tamaArt'
  }

  private turnTama(dt:number,angle:number){
    const root=this.hunter.root
    this.tamaFacing.setFromAxisAngle(this.tamaUp,angle)
    root.quaternion.slerp(this.tamaFacing,1-Math.exp(-25*dt))
    const q=root.quaternion
    this.playerYaw=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x))
  }

  private releaseTamaArt(art:TamaArt,button:TamaButton,beat:number,marked?:MonsterModel){
    if(art==='collapse')return // The field owns its explosion, including when the caster is hit.
    if(button==='charge'){
      const shot=this.tamaShots.find(item=>item.left<=0)
      if(!shot)return
      shot.art=art;shot.left=12;shot.fired=this.elapsed
      const side=art==='twin' && beat===0?-.35:.35
      shot.position.copy(this.p)
      shot.position.x+=side*Math.cos(this.playerYaw);shot.position.z-=side*Math.sin(this.playerYaw)
      shot.position.y+=1.48
      const lock=this.selectedLockTarget??(art==='reverse'?marked:undefined)
      if(lock && this.reticleTargets.includes(lock))shot.direction.subVectors(this.targetingPointFor(lock),shot.position).normalize()
      else forward(this.playerYaw,shot.direction)
      this.fx.sound(art==='counter'?'crystal-burst':art==='twin'?'feather-volley':'magic-shot',shot.position,.76)
      return
    }
    if(art==='line'){
      const start=this.tamaOrigin.copy(this.p);start.y+=1.35
      const direction=forward(this.playerYaw,this.tamaHeading)
      if(this.selectedLockTarget)direction.subVectors(this.targetingPointFor(this.selectedLockTarget),start).normalize()
      const end=this.tamaNext.copy(start).addScaledVector(direction,10)
      this.fx.pellet(start,end,true,tama.color)
      for(let n=1;n<=4;n++)this.fx.ring(this.hitPoint.copy(start).lerp(end,n/4),.12,.85,.20+n*.025,tama.color)
      this.tamaStrike(withContactAssist((p,r)=>pointSegmentSquared(p,start,end)/(r+.35)**2,'shot'),arts.line.damage,arts.line.label,tama.color)
    }else{
      if(art==='remote' && (!marked || !this.reticleTargets.includes(marked)))return
      if(art==='remote' && this.tamaMark===marked)this.tamaMark=undefined
      const center=art==='remote'?marked!.root.position:this.p
      this.tamaExplosion(art,center,art==='remote'?2.8:art==='repel'?4:3)
    }
  }

  private tamaExplosion(art:TamaArt,center:Vector3,radius:number,onHit?:(target:MonsterModel,p:Vector3)=>void){
    this.fx.ring(center,.10,radius,art==='repel'?.22:.35,tama.color)
    this.fx.ring(center,.18,radius*.84,.24,tama.blastColor,.62)
    this.fx.burst(center,tama.blastColor,true,.61)
    this.fx.sound(art==='repel'?'shockwave':'crystal-burst',center,.78)
    this.fx.shake=Math.max(this.fx.shake,.10)
    this.tamaStrike((p,r)=>flatDistance(p,center)**2/(radius+r*.5)**2,arts[art].damage,arts[art].label,tama.color,false,undefined,0,undefined,onHit)
  }

  private markTamaTarget=(target:MonsterModel)=>{
    this.tamaMark=target;this.tamaMarkUntil=this.elapsed+1
  }

  private advanceTamaShots(dt:number){
    for(let index=0;index<this.tamaShots.length;index++){
      const shot=this.tamaShots[index]
      if(shot.left<=0){this.tamaVisual?.orb(index);continue}
      const travel=Math.min(shot.left,24*Math.min(dt,this.elapsed-shot.fired))
      const a=shot.position,b=this.tamaNext.copy(a).addScaledVector(shot.direction,travel)
      const volume:HitVolume=(p,r)=>pointSegmentSquared(p,a,b)/(r+.19)**2
      let contact:MonsterModel|undefined, nearest=Infinity
      for(const target of this.reticleTargets){
        const part=this.findStrike(target,volume)
        if(!part)continue
        const d=a.distanceToSquared(part.center)
        if(d<nearest){nearest=d;contact=target}
      }
      shot.left-=travel
      if(this.strikeRangedObstacle(a,b,arts[shot.art].damage)){shot.left=0}
      else if(contact || shot.left<=1e-8){
        if(shot.art==='scatter'){
          const ground=this.hitPoint.copy(b).setY(this.arena.height(b.x,b.z))
          this.tamaExplosion(shot.art,ground,2.5,this.markTamaTarget)
        }else if(contact){
          this.tamaStrike(volume,arts[shot.art].damage,arts[shot.art].label,tama.color,false,undefined,0,contact,this.markTamaTarget)
          this.fx.burst(b,tama.color,false,.48)
        }
        shot.left=0
      }
      a.copy(b)
      this.tamaVisual?.orb(index,shot.left>0?a:undefined,shot.direction,shot.art)
    }
  }

  private updateTamaDamage(dt:number){
    const beam=this.tamaBeam
    this.tamaBeam=undefined
    if(this.outcome) { this.tamaVisual?.hide(); return }
    if(beam){
      const start=this.tamaOrigin
      this.fx.pellet(start,beam.end,beam.ratio>=.65,0xf2ffcb)
      this.tamaVisual?.beam(start,beam.end,beam.ratio,this.elapsed)
      this.fx.sound('beam-release',start)
      const volume=withContactAssist((center,r)=>pointSegmentSquared(center,start,beam.end)/(r+(beam.ratio>=.65?.24:.10))**2,'shot')
      this.tamaStrike(volume,Math.round(tama.beamMin+(tama.beamMax-tama.beamMin)*beam.ratio**1.25),'眼鏡光線',tama.blastColor)
    }
    this.tamaVisual?.afterBeam(this.elapsed)
    this.advanceTamaShots(dt)
    if(this.tamaMark && !this.tamaMarked)this.tamaMark=undefined
    this.tamaVisual?.mark(this.tamaMarked?this.targetingPointFor(this.tamaMarked):undefined,this.elapsed,this.tamaCast?.art==='remote'?this.pt/.25:0)
    const field=this.tamaZone
    if(!field || this.outcome) { this.tamaVisual?.hide(); return }
    if(field.follows && this.playerState!=='free') {
      field.follows=false
      this.tamaStepLeft=0
    }
    const left=this.tamaFieldSeconds
    const radius=tama.finalRadius+(tama.radius-tama.finalRadius)*clamp(left/tama.duration,0,1)
    const area=(size:number):HitVolume=> center=> flatDistance(center,field.center)**2/(size*size)
    const forced=field.collapseAt!==undefined
    while(!forced && field.pulses<fieldPulses && this.elapsed+1e-8>=field.tick && !this.outcome){
      const age=field.tick-field.start
      const tickRadius=tama.radius+(tama.finalRadius-tama.radius)*age/tama.duration
      field.pulses++;field.tick+=tama.tick
      this.tamaStrike(area(tickRadius),tama.poisonDamage,'劇毒',tama.color,true,field.center,tickRadius,undefined,this.coop?target=>{
        const affected=field.affected??=new Set()
        if(!affected.has(target)){affected.add(target);this.coop?.afflict()}
      }:undefined)
    }
    if(this.outcome){this.tamaVisual?.clear();return}
    if(forced && this.elapsed+1e-8<field.collapseAt!){
      this.tamaVisual?.show(field.center,field.collapseRadius!,left,this.fx.limit,1-(field.collapseAt!-this.elapsed)/.35)
      return
    }
    if(forced || left<=1e-8) {
      this.tamaVisual?.hide()
      this.tamaZone=this.tamaCast=this.tamaQueue=undefined
      this.tamaHold=this.tamaStepLeft=0
      this.tamaSpentUntil=this.elapsed+tama.fatigue
      this.guard=false
      this.missJustGuard()
      this.controls?.clearCombatBuffer()
      if(['free','swing','charge','dodge','drink','tamaArt'].includes(this.playerState)) this.setPlayer('free')
      this.hunter.poseNaganotama(1/60,'spent',0,0)
      this.fx.ring(field.center,.32,tama.blastRadius,.47,tama.blastColor)
      this.fx.ring(field.center,tama.blastRadius,tama.blastRadius,.30,tama.color)
      this.fx.burst(field.center,tama.blastColor,true,1.7)
      this.fx.sound(forced?'tama-collapse':'beam-release',field.center,1)
      if(forced){this.fx.shake=Math.max(.13,this.fx.shake);this.fx.ring(field.center,.1,3.7,.26,tama.color)}
      this.tamaStrike(area(tama.blastRadius),forced?collapseDamage(field.pulses):tama.blastDamage,forced?arts.collapse.label:'劇毒爆発',tama.blastColor,false,field.center,tama.blastRadius)
    } else {
      this.tamaVisual?.show(field.center,radius,left,this.fx.limit)

    }
  }

  private tamaStrike(volume:HitVolume,damage:number,label:string,color:number,periodic=false,center?:Vector3,radius=0,only?:MonsterModel,onHit?:(target:MonsterModel,p:Vector3)=>void){
    if(this.outcome) return
    if(label==='眼鏡光線')this.weather?.normalStrike?.(volume)
    const hits=this.tamaFieldHits
    hits.clear()
    // A multi-hunt removes defeated targets from its live list inside hitOpponent.
    for(const target of [...this.reticleTargets]) {
      if(only && only!==target)continue
      if(this.outcome || center && flatDistance(center,target.root.position)>radius) continue
      const test:HitVolume=center?()=>0:volume
      if(target===this.monster && this.usesPrimaryHurtbox) {
        const part=center?target.parts[0]:this.findStrike(target,test)
        if(part && this.acceptBossDamage()){
          const dealt=this.applyMonsterHit(part,damage,label,color,periodic?0:.24,Infinity,periodic,true)
          if(dealt>0){onHit?.(target,part.center);if(periodic)this.fx.burst(part.center,tama.color,false,.20)}
        }
      } else this.strikeSecondary(damage,test,true,hits,label,{target,precision:true,periodic,ranged:true,onDamage:(model,p)=>{onHit?.(model,p);if(periodic)this.fx.burst(p,tama.color,false,.20)}})
    }
  }

  get tachiSource(){return this.outcome||this.guard?undefined:this.tachi?.source(this.elapsed,this.pt)}
  get tachiCanDraw(){return !this.outcome&&!this.guard&&!!this.tachi?.canDraw(this.elapsed)}

  private beginTachi(action:Technique,angle:number){
    const t=this.tachi!
    this.setPlayer('tachi');t.begin(action)
    forward(angle+(action==='Riposte'?.83:0),this.tachiHeading)
    this.playerYaw=angle
    if(tachiMoves[action].beats.length)this.onPlayerAttack()
    if(action==='Leap'||action==='TwinMoon'||action==='CounterMoon'||action==='Retreat'||action==='Whirl'){
      this.fx.sound(action==='CounterMoon'||action==='TwinMoon'?'tachi-kiai-sei':'tachi-kiai-ha',this.p,.82)
    }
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
      if(action==='Miss')input.take('charge')
      if(this.pt+1e-9>=duration){
        if(action==='Read'){
          this.skillReadyAt=this.elapsed+4;t.voice('miss');this.beginTachi('Miss',this.playerYaw)
        }else{
          if(move.beats.length){t.previous=action;t.branchUntil=this.elapsed+tachiFollowupGrace}
          if(action.startsWith('Slash'))t.comboUntil=this.elapsed+.17
          this.setPlayer('free')
        }
      }else if(action.startsWith('Slash') && this.pt>lastBeat && !this.dodgeLockSeconds && input.has('dodge') && this.stamina>=20){
        this.setPlayer('free');t.comboUntil=-1;return false
      }
    }
    const free=this.playerState==='free'
    if(guard){
      // Discard offensive reservations only. A simultaneous dodge still has priority.
      for(const key of ['attack','charge','skill','mark'] as const)input.take(key)
      if(free){t.clearBranch();t.comboUntil=t.drawUntil=-1}
    }
    const source=t.source(this.elapsed,this.pt)
    if((free||source) && !input.has('dodge') && !guard){
      const aim=(!free || !(this.lock || this.extraAttackTarget || Math.abs(wrap(angle-this.playerYaw))<.95))?this.playerYaw:angle
      const normal=source?.startsWith('Slash')
      if((free || normal) && input.take('skill')){
        if(!this.skillCooldown && this.useStamina(15)){
          t.comboUntil=-1;this.beginTachi('Read',aim)
        }
      }else if((free || source==='Slash3' || source==='Riposte') && input.take('charge')){
        if(t.ki>=60){t.comboUntil=-1;this.beginTachi(moonRoute(source),aim)}
      }else if((free || normal || isMoon(source) || source==='DrawCut') && input.take('mark')){
        if(this.elapsed>=t.flightReady && this.useStamina(10)){
          t.comboUntil=-1;t.flightReady=this.elapsed+flightCooldown;this.beginTachi(flightRoute(source),aim)
        }
      }else if(free && input.take('attack')){
        const draw=t.canDraw(this.elapsed)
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
      const start=action==='Leap'||action==='Retreat'?.08:action==='CounterMoon'?.47:0
      const end=action==='Leap'?.46:action==='Retreat'?.38:action==='CounterMoon'?.70:action==='TwinMoon'?.59:action==='Moon'?.74:action==='DrawCut'?.25:action==='Riposte'?.23:move.beats[0]![1]
      const portion=clamp((this.pt-start)/(end-start),0,1)-clamp((this.pt-dt-start)/(end-start),0,1)
      this.moveEntity(this.p,this.tachiHeading,portion*move.travel*this.movementPenalty,.44,this.m,this.bossGroundRadius)
    }
    if(action==='Leap' && this.pt>=.08 && this.pt-dt<.08){
      this.fx.burst(this.p,0xb59b82,false,.22)
      this.hunter.tachiModel?.petalsBurst()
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
    const angle=action==='Whirl'?(-Math.PI+.16+p*Math.PI*2):
      sign*(p*2-1)*(action==='TwinMoon'&&index===1?1.31:action==='Retreat'?1.38:1.04)
    const direction=this.playerYaw+angle
    const newBeat=index!==t.beat
    this.continuousBlade=!newBeat
    this.previousA.copy(this.bladeA);this.previousB.copy(this.bladeB)
    this.bladeB.copy(this.p).addScaledVector(forward(direction,this.delta),move.reach)
    this.bladeB.y+=action==='Leap'?(index===0?.62+1.88*p:2.58-1.92*p):
      action==='Whirl'?1.3+.23*Math.sin(angle):
      isMoon(action)&&action!=='Moon'&&index===move.beats.length-1?2.5-1.8*p:
      action==='Slash2'?.68+1.55*p:1.45+.45*sign*(p-.5)
    this.bladeA.copy(this.p);this.bladeA.y+=1.32
    this.hunter.tachiModel?.directBlade(this.bladeB,this.bladeA)
    if(newBeat){
      t.beat=index;t.targets.clear();t.paid=false
      this.previousA.copy(this.bladeA);this.previousB.copy(this.bladeB)
      this.fx.sound(isMoon(action)?'tachi-moon':'tachi-cut',this.p,index<move.beats.length-1?.70:1)
      if(action==='Leap'||action==='TwinMoon'||action==='CounterMoon'||action==='Whirl'||action==='Retreat')
        this.hunter.tachiModel?.petalsBurst()
      if(action==='Slash3'||action==='Moon'&&index===2)this.hunter.tachiModel?.petalsBurst()
    }
    this.fx.blade(this.bladeA,this.bladeB,isMoon(action),isMoon(action)&&index===move.beats.length-1?0xff98d3:action==='Whirl'?0xff66ad:0xe842a7)
    const volume=this.bladeContactVolume(.15)
    const part=this.usesPrimaryHurtbox&&!t.targets.has(this.monster)?this.findStrike(this.monster,volume):undefined
    let dealt=0
    if(part && this.acceptBossDamage()){
      t.targets.add(this.monster)
      dealt=this.applyMonsterHit(part,Math.round(damage*part.config.multiplier),move.label,0xff86c9)
    }
    if(action.startsWith('Slash'))this.weather?.normalStrike?.(volume)
    this.strikeSecondary(damage,volume,true,t.targets,move.label,{onDamage:(_enemy,_position,amount)=>{dealt+=amount}})
    if(dealt>0){
      if(!t.paid){t.paid=true;t.gain(this.soloRiskEnabled&&action==='Retreat'?soloRiskUtility.tachiRetreatKi:move.gain)}
      if(action.startsWith('Slash'))t.metrics.normalDamage+=dealt
      else t.metrics.specialDamage+=dealt
    }
  }

  private get sniperRecovery() { return this.sniperQuick ? sniper.quickRecovery : sniper.recovery }

  private beginSniperScan(chain:SniperOrigin|undefined) {
    this.sniperAction=chain==='quick'?'observe':chain==='dodge'?'evadeScan':'scan'
    this.sniperSkillTarget=this.aimedMonster
    this.sniperEventDone=false; this.rememberSniper()
    this.scanReadyAt=this.elapsed+analysis.cooldown
    this.setPlayer('skill')
    this.fx.sound('sniper-scan',this.p,.58)
    if(this.sniperAction!=='observe') this.fx.ring(this.targetingPointFor(this.sniperSkillTarget),1.85,.25,sniperSkills[this.sniperAction].duration,sniper.color)
  }
  private markScanned(target:MonsterModel,route:ScanRoute='observe') {
    if(this.outcome || !this.reticleTargets.includes(target)) return
    const duration=this.soloRiskEnabled&&target===this.soloRiskTarget?soloScanSeconds(route,this.soloBodyGap,analysis.duration):analysis.duration
    this.scanMonster=target; this.scanUntil=this.elapsed+duration
    const at=this.targetingPointFor(target)
    this.fx.ring(at,.15,1.55,.32,sniper.color);this.fx.burst(at,sniper.color,false,.15)
    this.fx.sound('magic-shot',at,.31)
  }
  private beginSniperStep(dir:Vector3,magnitude:number,input:BattleInput) {
    if(!this.useStamina(sniper.stepCost)) return
    const chain=this.chainAt(input.bufferAge?.('skill')??0)
    input.take('skill');input.clearCombatBuffer()
    this.sniperAction=this.playerState==='charge'?'step':chain==='quick'?'recoil':chain==='dodge'?'escape':'step'
    this.sniperSkillTarget=this.aimedMonster;this.sniperEventDone=false;this.rememberSniper()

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
    this.fx.stepWake(this.p,this.skillDirection,this.sniperAction==='escape')
    this.fx.ring(this.p,.28,1.55,.48,sniper.color)
  }

  private updateSniperReload(dt:number,input:BattleInput) {
    input.clearCombatBuffer()
    input.take('skill')
    this.hunter.setSniperMotion('reload',this.pt,0)
    if(this.pt>=.22 && this.pt-dt<.22) this.fx.sound('guard-raise',this.p,.35)
    if(this.pt>=.48 && this.pt-dt<.48) this.fx.sound('sniper-cell',this.p,.55)
    if(this.pt>=.22 && this.pt-dt<.22)this.fx.burst(this.hunter.sniperMuzzle(this.sniperStart),0x87eaff,false,.12)
    this.hunter.pose('idle',this.sniperReloadProgress,dt,0,0,false,false,true)
    if(this.pt+1e-9<sniper.manualReloadTime) return
    this.sniperChamberEmpty=false
    this.fx.sound('metal-swipe',this.p,.65)
    this.setPlayer('free')
  }

  private queueSniperShot(charge:number,quick:boolean) {
    this.sniperPending={target:this.aimedMonster,charge,quick}
    this.sniperLastPower=quick?.18:charge
    this.sniperQuick=quick
    this.rememberSniper()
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
    if(this.outcome) return
    if(shot) {
      this.resolveSniperShot(shot.target,shot.charge,shot.quick,false)
      if(shot.quick)this.rememberSniper('quick')
    }
    if(this.playerState!=='skill')return
    const action=this.sniperAction, move=sniperSkills[action], target=this.sniperSkillTarget
    if(!this.sniperEventDone && this.pt+1e-9>=move.event) {
      this.sniperEventDone=true
      if(target && this.reticleTargets.includes(target)) {
        if(action==='observe' || action==='recoil') {
          this.onPlayerAttack()
          this.resolveSniperShot(target,0,true,false,action)
        } else if(action==='scan'||action==='evadeScan') this.markScanned(target,action)
      }
    }
    if(this.pt+1e-9>=move.duration) {
      this.rememberSniper(move.travel?'step':'scan')
      this.sniperSkillTarget=undefined;this.fx.hideScanLines();this.setPlayer('free')
    }
  }

  protected sniperQuestDistanceScale(distance:number) { return sniperDistanceScale(distance) }

  private resolveSniperShot(target:MonsterModel,charge:number,quick:boolean,step:boolean,extra?:'observe'|'recoil') {
    if(this.outcome || !this.reticleTargets.includes(target)) return
    const start=this.hunter.sniperMuzzle(this.sniperStart)
    const aim=this.targetingPointFor(target)
    const {damage}=sniperShot(charge)
    const chance=sniperAccuracy(charge,!!this.sniperChargeRoute,this.scannedTarget===target)
    const hit=quick || charge>=1 || Math.random()<chance
    const end=this.sniperEnd.copy(aim)
    if(!hit) end.addScaledVector(forward(this.playerYaw+Math.PI*.5,this.delta),3.1).y+=1.1
    if(quick&&!extra&&!step)this.weather?.normalShot?.(start,end)
    const blocked=extra?this.arena.shotFraction(start,end):1
    if(blocked<1)end.lerp(start,1-blocked)
    const color=extra==='observe'?0xc8a0ff:sniper.color
    this.fx.pellet(start,end,charge>=.75,color)
    if(extra==='observe')this.fx.spiralShot(start,end)
    if(charge>=1 || extra==='recoil'){this.fx.ring(this.p,.2,charge>=1?1.55:1,.20,color);this.fx.burst(this.p,0xcbbaa0,false,.25)}
    this.fx.sound(charge>=.75?'sniper-blast':'sniper-snap',start)
    this.fx.burst(start,sniper.color,false,.28)
    const label=extra==='observe'?'観測弾':extra==='recoil'?'反動ステップ':step?'仕切り直し':quick?'速射':'見極めショット'
    if(blocked<1){this.fx.burst(end,color,false,.2);return}
    if(!hit) { this.fx.miss(aim,label); return }
    const distance=flatDistance(this.p,target.root.position)
    const fullDamage=Math.round((extra?sniperExtraDamage[extra]:quick?sniper.quickDamage:damage)*this.sniperQuestDistanceScale(distance))
    const scaled=step?Math.round(fullDamage*.5):fullDamage
    if(this.strikeRangedObstacle(start,end,scaled))return
    const volume:HitVolume=(center,radius)=>center.distanceToSquared(aim)/Math.max(.05,radius)**2
    const part=this.findStrike(target,volume)
    if(!part || !this.acceptsFirecracker(target)) return
    // Quick follow-ups, partial charges and retreat shots do not earn full aim commitment.
    const commitment=extra||quick?0:step?.10:.43*clamp((charge-.50)/.50,0,1)
    if(target===this.monster && this.usesPrimaryHurtbox) {
      const dealt=this.applyMonsterHit(part,scaled,label,color,.22,step?sniper.stepDamageCap:quick?1000:sniper.focusDamage,false,true,commitment)
      if(extra==='observe' && dealt>0)this.markScanned(target)
    } else {
      const multi=!this.usesPrimaryHurtbox
      this.strikeSecondary(multi?scaled:scaled/part.config.multiplier,volume,true,new Set(),label,
        {target,precision:multi,ranged:this.sequentialOpponentSoloTuning,shotCommitment:commitment,onDamage:(enemy,_p,value)=>{if(extra==='observe' && enemy===target && value>0)this.markScanned(target)}})
    }
  }

  private firePellet(prankster:PranksterCombat) {
    const strike=this.strike
    if(this.playerState!=='swing' || this.struck || this.pt<strike.windup || this.pt>strike.windup+strike.active) return
    this.struck=true
    if(!this.charged) {
      prankster.shotUntil=this.elapsed+strike.windup+strike.active+strike.recovery*this.attackRecoveryScale-this.pt+pranksterFollowupGrace
    }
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
    const {target,part,end,volume}=this.pelletContact(prankster,range)
    const full=this.charged && this.power>=heavyPellet.fullPower
    const close=!!part && flatDistance(start,part.center)<3.25
    const damage=strike.damage*this.power*(this.charged || close ? 1 : this.combo===2 ? .70 : .82)*pelletDamageScale
    const mark=prankster.mark?.target===target?prankster.mark:undefined
    const label=mark ? full?'爆竹大爆発':'爆竹起爆' : this.charged?'デカ玉撃ち':'パチンコ'
    const total=damage+(mark?this.pranksterBlast(mark.power,full,target):0)
    this.fx.pellet(start,part?.center??end,this.charged)
    if(!this.charged)this.weather?.normalShot?.(start,part?.center??end)
    if(this.weather?.shoot?.(start,part?.center??end,damage))return
    if(extraTarget && this.strikeSecondary(damage,volume)) return
    if(!target) {
      this.strikeSecondary(total,volume)
      return
    }
    this.hitTarget(target,volume,total,label,new Set(),(_model,position)=>{
      if(!mark) return
      this.popFirecracker(prankster,position,full)
    })
  }

  private pelletContact(prankster:PranksterCombat,range:number) {
    const start=prankster.shotStart, direction=prankster.shotDirection
    let distance=range
    for(let step=.35;step<range;step+=.35) {
      if(this.arena.blocksGround(start.x+step*direction.x,start.z+step*direction.z,.06)) {
        distance=step
        break
      }
    }
    const end=prankster.shotEnd.copy(start).addScaledVector(direction,distance)
    const volume=withContactAssist((center,radius)=>pointSegmentSquared(center,start,end)/(radius+.16)**2,'shot')
    let target:MonsterModel|undefined, nearest=Infinity
    for(const model of this.reticleTargets) {
      const distance=flatDistance(start,model.root.position)
      if(distance<nearest && this.findStrike(model,volume)) { nearest=distance; target=model }
    }
    const part=target?this.findStrike(target,volume):undefined
    return {target,part,end,volume}
  }

  private fireTrick(kit:PranksterCombat) {
    const action=kit.action
    if(!action) return
    const shot=shotMoves[action]
    while(kit.nextShot<shot.times.length && this.pt+1e-8>=shot.times[kit.nextShot] && !this.outcome) {
      kit.nextShot++
      this.hunter.pranksterMuzzle(kit.shotStart)
      const selected=this.selectedLockTarget
      const aim=selected && (this.reticleTargets.includes(selected)?selected:this.closestLockTarget())
      const extra=this.extraAttackTarget
      if(extra) kit.heading.subVectors(extra,kit.shotStart).normalize()
      else if(aim) kit.heading.subVectors(this.targetingPointFor(aim),kit.shotStart).normalize()
      else {
        forward(this.playerYaw,kit.heading)
        const target=this.aimedMonster
        if(Math.abs(wrap(yawTo(this.p,target.root.position)-this.playerYaw))<.56) {
          const point=this.targetingPointFor(target)
          kit.heading.y=clamp((point.y-kit.shotStart.y)/Math.max(1,flatDistance(kit.shotStart,point)),-.45,.75)
          kit.heading.normalize()
        }
      }
      this.fx.sound('magic-shot',kit.shotStart,action==='burst'?.77:.92)
      kit.hitCounts.clear()
      for(const angle of shot.angles) {
        if(this.outcome) break
        kit.shotDirection.copy(kit.heading).applyAxisAngle(kit.up,angle*Math.PI/180)
        const {target,part,end,volume}=this.pelletContact(kit,shot.range)
        this.fx.pellet(kit.shotStart,part?.center??end,false,action==='retreat'?0xffbf62:0xfce6a6,true)
        if(this.strikeRangedObstacle(kit.shotStart,part?.center??end,shot.damage)) continue
        if(extra && this.strikeSecondary(shot.damage,volume)) continue
        if(!target || !part) continue
        const hits=kit.hitCounts.get(target)??0
        if(action==='spread' && hits>=3) continue
        const mark=kit.mark?.target===target?kit.mark:undefined
        kit.hitTargets.clear()
        this.hitTarget(target,volume,shot.damage+(mark?this.pranksterBlast(mark.power,false,target):0),
          shot.label,kit.hitTargets,(_model,position)=>{
            kit.hitCounts.set(target,hits+1)
            if(mark) this.popFirecracker(kit,position,false)
          })
      }
    }
  }

  private pranksterBlast(power:number,full:boolean,target?:MonsterModel) {
    const bonus=this.soloRiskEnabled&&target===this.soloRiskTarget?soloFirecrackerBonus(this.soloBodyGap):1
    return power*(full?firecrackerDamage.full:firecrackerDamage.normal)*bonus
  }

  private popFirecracker(kit:PranksterCombat,position:Vector3,full:boolean) {
    kit.clearMark()
    this.hunter.lightPrankster(full?1:.65)
    this.fx.ring(position,.28,full?3.4:1.8,full?.43:.28,0xffb537)
    this.fx.burst(position,0xff6235,true,full?1.45:.8)
    this.fx.trickDust(position,0x887c74,full?2.7:1.4)
    this.fx.sound(full?'flare-2':'flare-1',position)
  }

  private hitTarget(target:MonsterModel,volume:HitVolume,damage:number,label:string,targets:Set<object>,onDamage:SecondaryStrike['onDamage'],color=0xffaf58) {
    if(target!==this.monster || !this.usesPrimaryHurtbox) {
      this.strikeSecondary(damage,volume,true,targets,label,{target,ranged:this.sequentialOpponentSoloTuning,onDamage})
      return
    }
    const part=this.findStrike(target,volume)
    if(!part) return
    targets.add(target)
    if(!this.acceptBossDamage()) return
    const dealt=this.applyMonsterHit(part,Math.round(damage*part.config.multiplier),label,color,label==='パチンコ'?.7:1,Infinity,false,true)
    if(dealt>0) onDamage(target,part.center,dealt)
  }

  private confirmBite(m:MimicCombat) {
    if(this.controls?.legacyMimic)return
    const end=this.elapsed-this.pt+this.strike.windup+this.strike.active
    m.grant(this.charged?'heavy':'bite',end,end+this.strike.recovery*this.attackRecoveryScale+mimicBiteGrace)
    this.hunter.mimic?.impact(this.charged?.14:.07)
    if(!this.charged && this.combo===2)this.fx.mote(this.p,this.p,0xb89d79,.18,1.35)
  }

  private readMimicAction(m:MimicCombat,input:BattleInput) {
    const context=m.context(this.elapsed)
    // A confirmed heavy bite may cancel its recovery into assault summon only.
    if(this.playerState==='swing' && context==='heavy' && !input.has('skill'))return
    const rollBranch=context==='roll' && input.has('mark')
    const castFirst=input.has('skill') && context!=='bite' && !rollBranch
    const leapFirst=rollBranch || context==='guard' && !castFirst && input.has('mark')
    const pressingK=!castFirst && !leapFirst && input.take('charge')
    if(pressingK && context==='bite' && !m.pendingTap){
      m.pendingTap=true
      m.pendingSince=this.elapsed
    }
    if(m.pendingTap || pressingK){
      const age=input.chargeAge?.() ?? (m.pendingTap ? this.elapsed-m.pendingSince : 0)
      if(m.pendingTap && input.held('charge') && age<holdThreshold)return
      const double=m.pendingTap && age<holdThreshold
      m.pendingTap=false
      input.clearCombatBuffer()
      if(double){
        if(this.useStamina(spec.double.cost))this.startMimic(m,'double')
      }else if(this.useStamina(12)){
        this.setPlayer('charge')
        this.pt=age
        this.fx.sound('sword-charge',this.p)
      }
      return
    }
    if(!leapFirst && input.take('skill')){
      input.clearCombatBuffer()
      if(!m.canSummon(this.elapsed))return
      const move=routeCast(context)
      this.startMimic(m,move)
      m.summon(this.elapsed,this.p,this.playerYaw,this.aimedMonster,move)
    }else if(input.take('mark')){
      input.clearCombatBuffer()
      const move=routeLeap(context)
      if(this.elapsed+1e-8<m.leapReadyAt || !this.useStamina(spec[move].cost))return
      m.leapReadyAt=this.elapsed+leapCooldown
      this.startMimic(m,move)
    }
  }

  private startMimic(m:MimicCombat,move:Move) {
    this.setPlayer('skill')
    m.move=move;m.beat=-1;m.contacted.clear()
    if(this.lock)this.playerYaw=yawTo(this.p,this.lockTarget)
    forward(this.playerYaw,m.heading)
    if(move==='leap'||move==='low'||move==='revenge') {
      const target=this.aimedMonster
      const gap=flatDistance(this.p,target.root.position)
      const ahead=Math.abs(wrap(yawTo(this.p,target.root.position)-this.playerYaw))<.75
      m.distance=ahead?clamp(gap-.44-target.data.radius,0,jumps[move].distance):jumps[move].distance
    }
  }

  private advanceMimicMotion(m:MimicCombat,dt:number) {
    const move=m.move
    if(!move || isCast(move))return
    if(move==='leap'||move==='low'||move==='revenge'){
      const {from,to}=jumps[move]
      const travel=(t:number)=>smooth(clamp((t-from)/(to-from),0,1))
      const step=(travel(this.pt)-travel(this.pt-dt))*m.distance*this.movementPenalty
      if(step>0 && !this.arena.blocksGround(this.p.x+m.heading.x*step,this.p.z+m.heading.z*step,.44)){
        this.moveEntity(this.p,m.heading,step,.44,this.m,this.bossGroundRadius)
      }
      const landing=move==='leap'?.44:move==='low'?.18:.39
      if(this.pt>=landing && this.pt-dt<landing)this.fx.burst(this.p,0xb3a18b,false,.30)
    }
  }

  private contactMimic(m:MimicCombat,move:keyof typeof contacts) {
    const beats=contacts[move]
    const beat=beats.findIndex(([start,end])=>this.pt>=start && this.pt<=end)
    if(beat<0){this.fx.endBlade();return}
    if(m.beat!==beat){
      m.beat=beat;m.contacted.clear()
      this.fx.sound('mimic-snap',this.p,move==='double'&&beat===0?.65:1)
    }
    const [,,damage]=beats[beat]
    const sweep=move==='sweep'
    if(!sweep && m.contacted.size)return
    const yaw=this.playerYaw+(sweep?sweepYaw(this.pt):0)
    m.origin.copy(this.p);m.origin.y+=move==='low'?.6:.94
    const volume=withContactAssist(sweep?(center,radius)=>{
      const angle=Math.abs(wrap(yawTo(m.origin,center)-yaw))
      const distance=flatDistance(m.origin,center)
      const along=distance*Math.cos(angle)
      return ((distance*Math.sin(angle))**2+(along-clamp(along,0,2.5))**2+
        Math.max(0,Math.abs(center.y-m.origin.y)-.7)**2)/(radius+.13)**2
    }:biteVolume(m.origin,yaw),'melee')
    if(!sweep && this.hunter.mimic){
      this.hunter.mimic.mouth.getWorldPosition(m.mouth)
      this.target.copy(m.mouth).addScaledVector(m.heading,.55)
      this.fx.blade(m.mouth,this.target,false,move==='revenge'?mimicColor:0xffd895)
    }
    if(sweep){
      this.target.copy(m.origin).addScaledVector(forward(yaw,this.delta),2.5)
      this.fx.blade(m.origin,this.target,false,0xffce87)
    }
    const before=this.fx.hitstop
    let dealt=this.strikeSecondary(damage,volume,sweep,m.contacted,spec[move].label)
    if((sweep || !dealt) && this.usesPrimaryHurtbox && !m.contacted.has(this.monster) && this.acceptBossDamage()){
      const part=this.findStrike(this.monster,volume)
      if(part){
        m.contacted.add(this.monster)
        dealt+=this.applyMonsterHit(part,Math.round(damage*part.config.multiplier),spec[move].label,mimicColor)
      }
    }
    if(!dealt)return
    if(!sweep)m.contacted.add(this)
    this.hunter.mimic?.impact(move==='revenge'?.27:.11)
    if(move==='revenge'){
      this.fx.hitstop=Math.max(before,.05)
      this.fx.shake=.19
      this.hunter.mimic?.mouth.getWorldPosition(m.mouth)
      this.fx.ring(m.mouth,.18,1.85,.22,0x56eddd,.63)
      this.fx.burst(m.mouth,0xd6ffef,false,.35)
      this.fx.sound('mimic-counter',m.mouth)
    }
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
      if(shot.age<dt && !this.controls?.legacyMimic){
        this.hunter.mimic?.mouth.getWorldPosition(position)
        const open=clamp(1+shot.age/spec[shot.cast].release,0,1)
        shot.model.scale.setScalar(.12+.48*open)
        if(shot.age<0)continue
        this.fx.sound(shot.cast==='assault'?'mimic-launch':'magic-shot',position)
        this.fx.burst(position,megane[shot.color].color,false,.18)
        if(shot.cast==='assault')this.fx.ring(position,.12,1.2,.20,mimicColor)
      }
      if(shot.age>=4.5 || !targets.length) {
        mimic.recycle(i)
        continue
      }
      // Wanda exposes its ground projection as its combat hitbox.
      const aim=shot.target===this.aimedMonster?this.magicLockPoint():this.targetingPointFor(shot.target)
      shot.previous.copy(position)
      const speed=7+15*Math.min(1,shot.age/.35)+(shot.cast==='assault'?2.8*Math.max(0,1-shot.age/.35):0)
      const offset=this.hitPoint.subVectors(aim,position)
      const distance=offset.length()
      if(distance>0) position.addScaledVector(offset,Math.min(1,speed*dt/distance))
      if(!this.controls?.legacyMimic && (shot.cast==='assault' && this.arena.blocksFlight(shot.previous,position) ||
          this.strikeRangedObstacle(shot.previous,position,megane[shot.color].burstDamage))){
        mimic.recycle(i);continue
      }
      if(!this.controls?.legacyMimic && Math.floor(shot.age*12)!==Math.floor((shot.age-dt)*12)) {
        if(shot.color==='blue')this.fx.pellet(shot.previous,position,false,megane.blue.color)
        else this.fx.mote(shot.previous,shot.previous,megane[shot.color].color,shot.color==='purple'?.32:.19,shot.color==='purple'?2.1:1.3)
      }
      const yaw=yawTo(shot.previous,aim)
      if(shot.age>.10) shot.model.rotation.y+=wrap(yaw-shot.model.rotation.y)*Math.min(1,dt*22)
      const volume=withContactAssist((center,radius)=>pointSegmentSquared(center,shot.previous,position)/(radius+.32)**2,'shot')
      if(!this.findStrike(shot.target,volume)) continue

      const {label,color,burstDamage}=megane[shot.color]
      this.fx.ring(position,.23,1.85,.38,color)
      this.fx.burst(position,color,true,.9)
      this.fx.sound(shot.color==='blue' && !this.controls?.legacyMimic?'mimic-launch':'flare-1',position)
      this.skillTargets.clear()
      this.hitTarget(shot.target,volume,burstDamage,'メガネ様・'+label,this.skillTargets,(target,_point,dealt)=>{
        if(shot.color==='green') {
          const cap=this.soloRiskEnabled&&target===this.soloRiskTarget?mimicHealRiskCap(this.soloBodyGap):meganeHealing.max
          const restore=Math.min(this.effectiveMaxHp-this.hp,cap,Math.round(dealt*meganeHealing.fraction))
          if(restore>0) {
            if(!this.controls?.legacyMimic)this.fx.mote(position,this.hunter.mimic?.mouth.getWorldPosition(mimic.mouth)??this.p,megane.green.color,.24,2.3)
            this.hp+=restore
            this.fx.heal(this.p,restore)
          }
        }
        if(shot.color==='purple'){
          if(!mimic.poison.has(target))this.coop?.afflict()
          mimic.poisonTarget(target,this.elapsed)
        }
      },color)
      mimic.recycle(i)
    }

    for(const [target,poison] of mimic.poison) {
      if(this.outcome || !this.reticleTargets.includes(target)) {
        mimic.poison.delete(target)
        continue
      }
      if(this.elapsed<poison.next) continue
      this.skillTargets.clear()
      this.hitTarget(target,()=>0,meganePoison.damage,'メガネ様・毒',this.skillTargets,()=>{},megane.purple.color)
      if(!this.controls?.legacyMimic)this.fx.ring(target.root.position,.35,1.1,.40,megane.purple.color,.32)
      poison.next+=meganePoison.interval
      if(--poison.remaining===0) mimic.poison.delete(target)
    }

    if(!this.outcome && this.playerState==='skill' && mimic.move && !isCast(mimic.move)) {
      this.contactMimic(mimic,mimic.move)
    }
    if(this.outcome || this.playerState!=='swing' || this.struck ||
      this.pt<this.strike.windup || this.pt>this.strike.windup+this.strike.active) return
    mimic.origin.copy(this.p).y+=.94
    const volume=withContactAssist(biteVolume(mimic.origin,this.playerYaw),'melee')
    const damage=this.strike.damage*this.power
    const label=this.charged?'大噛みつき':'噛みつき'
    this.skillTargets.clear()
    if(!this.charged)this.weather?.normalStrike?.(volume)
    if(this.strikeSecondary(damage,volume,false,this.skillTargets,label)) {
      this.confirmBite(mimic)
      this.struck=true
      return
    }
    const best=this.usesPrimaryHurtbox?this.findStrike(this.monster,volume):undefined
    if(!best) return
    this.struck=true
    if(this.acceptBossDamage() && this.applyMonsterHit(best,Math.round(damage*best.config.multiplier),label,mimicColor)>0)this.confirmBite(mimic)
  }

  private strikeWithAdvancingSlash() {
    const { windup,activeUntil,reach,damageRatio }=advancingSlash
    const wheel=this.sword.pose==='wheel'
    const halfAngle=wheel?Math.PI/2:advancingSlash.halfAngle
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
    const damage=wheel?65:this.weapon.swings[0].damage*damageRatio
    const best=!this.usesPrimaryHurtbox || this.skillTargets.has(this.monster) ? undefined : this.findStrike(this.monster,volume)
    const accepted=best && this.acceptBossDamage()
    if(best) this.skillTargets.add(this.monster)
    this.strikeSecondary(damage,volume,true,this.skillTargets,wheel?'旋回斬り':undefined)
    if(best && accepted) this.applyMonsterHit(best,Math.round(damage*best.config.multiplier),wheel?'旋回斬り':'踏み込み斬り')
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

  private strikeWithMagic(volume:HitVolume,damage:number,spell?:string,area=!!spell) {
    if(this.outcome) return -1
    const best=this.usesPrimaryHurtbox?this.findStrike(this.monster,volume):undefined
    const blocked=spell && best && !this.acceptBossDamage()
    let enemyDamage=0,contact=false
    // A pillar or shield can absorb the projectile without removing monster HP.
    const ranged=this.sequentialOpponentSoloTuning&&!!this.flare
    const receipt:SecondaryStrike|undefined=area&&!ranged?undefined:{
      ranged,onContact:()=>{contact=true},
      onDamage:(_target,_p,amount)=>{contact=true;enemyDamage+=amount},
    }
    if(!spell&&!area)this.weather?.normalStrike?.(volume)
    const secondary=this.strikeSecondary(damage,volume,area,undefined,spell,receipt)
    if(!area && (contact || secondary)) return enemyDamage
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
    if(this.prankster) {
      this.prankster.rollSide=direction.x*Math.cos(this.playerYaw)-direction.z*Math.sin(this.playerYaw)
      this.prankster.rollForward=magnitude ? direction.x*Math.sin(this.playerYaw)+direction.z*Math.cos(this.playerYaw) : -1
    }
    this.setPlayer('dodge')
    if(this.coop){this.pt=Math.min(this.coop.defenseLead,dodgeTiming.invincibleFrom);this.coop.defenseLead=0}
    if(this.isGreatsword) this.sword.window('roll',this.elapsed,dodgeTiming.duration,dodgeTiming.duration)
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
  protected onDodge(_direction: Vector3) { if(this.coop?.boss.coopTarget===this)this.coop.boss.notifyOpponentDodge(_direction) }
  private stepReaper(distance:number) {
    const target=this.reaper?.markTarget
    const dir=forward(this.playerYaw,this.delta)
    // Substeps stop the dash at a wall or at any active monster, including partners.
    const targets=this.reticleTargets
    const count=Math.ceil(distance/.12)
    for(let i=0;i<count;i++) {
      let step=distance/count
      for(const enemy of targets) {
        const center=enemy.root.position
        const dx=center.x-this.p.x, dz=center.z-this.p.z
        const along=dx*dir.x+dz*dir.z
        if(along<=0) continue
        const side=dx*dir.z-dz*dir.x
        const radius=.44+enemy.data.radius
        if(Math.abs(side)<radius) step=Math.min(step,Math.max(0,along-Math.sqrt(radius*radius-side*side)))
      }
      if(step<.001 || this.arena.blocksGround(this.p.x+dir.x*step,this.p.z+dir.z*step,.44)) break
      this.moveEntity(this.p,dir,step,.44,target?.root.position??this.m,0)
    }
  }

  reaperWindow() {
    const r=this.reaper
    if(!r || this.outcome || this.guard || !r.confirmed.size) return 0
    if(this.playerState==='swing') {
      const s=r.strike
      return this.pt>=s.windup+s.active+s.recovery*this.attackRecoveryScale-.200 ? 1 : 0
    }
    return this.playerState==='free' ? clamp((r.endsAt+branchWindow-this.elapsed)/branchWindow,0,1) : 0
  }

  reaperIntent(button:BranchButton):ReaperIntent|undefined {
    const r=this.reaper
    if(!r || !this.reaperWindow()) return
    const mark=this.activeReaperMark
    const target=button==='mark' && mark ? mark.target : this.aimedMonster
    if(!r.confirmed.has(target) || !this.reticleTargets.includes(target)) return
    const normal=reapCombo.includes(r.strike)
    const third=r.strike===reapCombo[2]
    let branch:ReaperIntent['branch']|undefined
    if(button==='blood' && normal && !r.bloodActive(this.elapsed) && this.hp>this.weapon.hp*bloodCost) branch='bloodArc'
    if(button==='skill' && third && r.ready) branch='underworld'
    if(button==='mark') {
      if(mark && third) branch='burial'
      else if(!mark && this.hp>this.weapon.hp*markCost && this.elapsed>=r.markReadyAt)
        branch=r.strike===shadowReap?'pin':normal?'pursuit':undefined
    }
    return branch ? {branch,target,swing:r.swing} : undefined
  }

  private useReaperSkill(input:BattleInput) {
    const r=this.reaper!
    for(const button of reaperButtons) {
      if(!input.has(button)) continue
      const saved=input.reaperIntent ? input.reaperIntent(button) : this.reaperIntent(button)
      input.take(button)
      const mark=this.activeReaperMark
      const valid=saved && saved.swing===r.swing && r.confirmed.has(saved.target) &&
        this.reticleTargets.includes(saved.target) &&
        (button==='mark' && mark ? mark.target : this.aimedMonster)===saved.target
      const branch=valid ? saved.branch : undefined
      if(button==='blood') {
        if(this.hp<=this.weapon.hp*bloodCost || r.bloodActive(this.elapsed)) continue
        this.hp-=this.weapon.hp*bloodCost
        r.bloodUntil=this.elapsed+bloodDuration
        this.hunter.reaperBlood=true
        this.fx.sound('sword-charge',this.p)
        this.fx.ring(this.p,.4,1.5,.32,0xe02f59)
        if(branch==='bloodArc') { this.beginReaperStrike(0,branches.bloodArc);return true }
        r.interrupt()
      } else if(button==='mark') {
        if(mark) {
          r.markTarget=mark.target
          r.harvestStacks=mark.stacks
          this.playerYaw=yawTo(this.p,mark.target.root.position)
          this.beginReaperStrike(1,branch==='burial'?branches.burial:markReap)
          return true
        }
        const cost=this.weapon.hp*markCost
        if(this.elapsed<r.markReadyAt || this.hp<=cost) continue
        const target=this.aimedMonster
        this.hp-=cost
        r.payForMark(this.elapsed,target)
        this.playerYaw=yawTo(this.p,target.root.position)
        this.beginReaperStrike(0,branch==='pursuit'||branch==='pin'?branches[branch]:markSlash)
        return true
      } else if(r.ready) {
        r.soul=0
        this.beginReaperStrike(3,branch==='underworld'?branches.underworld:deathline)
        this.fx.sound('magic-charge',this.p)
        return true
      }
    }
    if(input.take('deathline') && r.ready) {
      r.soul=0
      this.beginReaperStrike(3,deathline)
      this.fx.sound('magic-charge',this.p)
      return true
    }
    return false
  }

  private beginReaperAction(input:BattleInput) {
    const reaper=this.reaper!
    if(this.useReaperSkill(input)) return true
    if(input.take('siphon') && this.useStamina(12)) {
      this.beginReaperStrike(2,soulSiphon)
    } else if(input.has('attack') && this.elapsed<reaper.shadowUntil) {
      return this.startShadowReap(input)
    } else if(input.has('attack') && this.useStamina(5)) {
      input.take('attack')
      this.beginReaperStrike(0)
    } else return false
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
    if(strike===deathline || strike===branches.underworld) this.power*=1+(this.power-1)*.65
    else if(strike!==soulSiphon && reaper.bloodActive(this.elapsed)) this.power*=1.25
    this.setPlayer('swing')
  }

  private strikeWithScythe(reaper:ReaperCombat) {
    const strike=reaper.strike
    if(this.outcome || this.playerState!=='swing' || this.pt<strike.windup || this.pt>strike.windup+strike.active) return
    const volume=this.scytheVolume
    const mark=this.activeReaperMark
    const harvest=isHarvest(strike)
    if(harvest && (!mark || mark.target!==reaper.markTarget)) return
    const target=isMarkCut(strike)||harvest ? reaper.markTarget : undefined
    const damage=(strike.damage+(harvest && mark ? mark.stacks*(strike===branches.burial?36:26) : 0))*this.power
    let markHeal=0
    const onDamage=(hit:MonsterModel,position:Vector3) => {
      reaper.confirmed.add(hit)
      if(strike.branch) this.fx.reaperImpact(strike.branch,position,this.p,mark?.stacks??0)
      if(!isMarkCut(strike) && hit!==mark?.target) return
      markHeal=reaper.onMarkHit(hit,this.elapsed)
      if(isMarkCut(strike) || harvest || mark?.stacks) {
        this.fx.ring(hit.root.position,.55,strike===markReap?2.2:1.35,.38,0xe48cff)
        if(strike===markReap) this.fx.burst(position,0xe48cff,true)
      }
    }
    const canHitPrimary=this.usesPrimaryHurtbox && (!target || target===this.monster) && !reaper.targets.has(this.monster)
    const best=canHitPrimary?this.findStrike(this.monster,volume):undefined
    if(best) reaper.targets.add(this.monster)
    const accepted=best && this.acceptBossDamage()
    if(reapCombo.includes(strike))this.weather?.normalStrike?.(volume)
    const secondary=this.strikeSecondary(damage,volume,true,reaper.targets,strike.label,{target,onDamage})
    const color=strike.color ?? (isMarkCut(strike) || harvest ? 0xe48cff : 0xf38ba6)
    const primary=best && accepted && !this.outcome
      ? this.applyMonsterHit(best,Math.round(damage*best.config.multiplier),strike.label,color)
      : 0
    if(best && primary>0) onDamage(this.monster,best.center)
    if(primary+secondary<=0) return
    const heal=reaper.onDamage()
    const siphon=this.soloRiskEnabled&&strike===soulSiphon&&heal>0?soloRiskUtility.siphonHeal:heal
    const restored=Math.min(this.effectiveMaxHp-this.hp,this.weapon.hp*(siphon+markHeal))
    if(restored>0) {
      this.hp+=restored
      this.fx.heal(this.p,Math.round(restored*10)/10)
    }
  }

  private beginSwing(combo: number, charged: boolean) {
    if(this.prankster) {
      this.prankster.forget()
      if(!charged) this.prankster.quickDraw=false
    }
    this.combo=combo; this.charged=charged; this.strike=charged?this.weapon.charge:this.weapon.swings[combo]
    if (!charged) this.power=1
    this.struck=false
    this.setPlayer('swing')
    if(this.isGreatsword && (!charged || this.power===greatswordCharge.fullPower)) {
      const s=this.strike
      this.sword.window(charged?'full':'normal',this.elapsed,s.windup+s.active+s.recovery*this.attackRecoveryScale,s.windup+s.active)
    }
  }

  private get braceStartup() { return this.sword.pose==='parry'?counterTiming.parryStartup:counterTiming.startup }
  private get braceEnd() { return this.braceStartup+counterTiming.active+counterTiming.miss }
  private swordSlash(art:SwordSwing) {
    this.setPlayer('swing')
    this.strike=swordStrikes[art]
    this.combo=3; this.power=1; this.charged=this.struck=false
    this.sword.pose=art
    const s=this.strike
    if(art==='pursuit') this.sword.window('pursuit',this.elapsed,s.windup+s.active+s.recovery*this.attackRecoveryScale,s.windup+s.active)
  }
  swordRoute(key:SwordInput) {
    if(this.outcome || this.playerState==='dodge' || this.guard && !(key==='mark' && this.sword.origin==='perfect')) return
    const art=this.sword.route(key,this.elapsed)
    if(!art || this.stamina<swordCost(key,art) || key==='mark' && this.counterCooldown || key==='skill' && this.skillCooldown) return
    return art
  }
  private trySwordInput(input:BattleInput,dir:Vector3,magnitude:number,aim:number) {
    for(const key of swordInputs) {
      if(!input.has(key)) continue
      const art=this.swordRoute(key)
      if(!art && !(this.playerState==='free' && (key==='mark' || key==='skill'))) continue
      if(key==='mark' && this.counterCooldown || key==='skill' && this.skillCooldown) continue
      const cost=swordCost(key,art)
      if(cost && !this.useStamina(cost)) continue
      const released=this.sword.released
      input.clearCombatBuffer()
      if(key==='skill') {
        const side=dir.x*Math.cos(this.playerYaw)-dir.z*Math.sin(this.playerYaw)
        this.beginSkill(dir,magnitude)
        if(art==='wheel') {this.sword.pose=art;this.sword.side=side<0?-1:1;this.sword.heading=this.playerYaw}
      } else if(key==='charge') {
        this.setPlayer('charge')
        this.sword.pose=art;this.sword.released=released
        this.fx.sound('sword-charge',this.p)
      } else if(key==='mark') {
        this.sword.counterReady=this.elapsed+counterTiming.cooldown
        if(art==='retort') this.swordSlash(art)
        else {
          this.setPlayer('brace');this.sword.pose=art==='parry'?art:'counter'
          this.fx.sound('guard-raise',this.p)
        }
      } else if(art==='pursuit' || art==='lift' || art==='rollSlash') this.swordSlash(art)
      if(this.lock && key!=='skill') this.playerYaw=aim
      return
    }
  }
  private strikeMonster() {
    const s=this.strike
    if (this.outcome || this.playerState!=='swing' || this.struck || this.pt<s.windup || this.pt>s.windup+s.active) return
    if(!this.charged&&!this.sword.pose)this.weather?.normalStrike?.(this.terrainMeleeVolume)
    if (this.strikeSecondary(s.damage*this.power,undefined,false,undefined,this.sword.pose?swordNames[this.sword.pose]:undefined)) { this.struck=true; return }
    const best=this.usesPrimaryHurtbox?this.findStrike(this.monster):undefined
    if (!best) return
    this.struck=true
    const damage=Math.round(s.damage*this.power*best.config.multiplier)
    if (!this.acceptBossDamage()) return
    this.applyMonsterHit(best,damage,this.sword.pose?swordNames[this.sword.pose]:undefined)
  }

  // Legacy multi-target wrappers stay opt-out. A host running just one target at
  // a time may opt in without replacing its native player controller.
  protected get sequentialOpponentSoloTuning() { return false }
  protected get soloRiskTarget() { return this.monster }
  private get soloRiskEnabled() { return (this.monster.data.soloImpactTuned===true||this.sequentialOpponentSoloTuning)&&!this.playerHost }
  private get soloBodyGap() {
    const target=this.soloRiskTarget
    return Math.max(0,flatDistance(this.p,target.root.position)-target.data.radius)
  }
  private get tamaGuardRouteDuration() { return this.soloRiskEnabled?soloRiskUtility.tamaGuardRoute:.80 }

  private soloOffenseFactor(name:string,ranged:boolean,shotCommitment?:number) {
    const hunter=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':
      this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    const gap=this.soloBodyGap
    const localRush=name==='残火跳び'||name==='交差残火'
    const commitment=shotCommitment??(hunter==='flare'&&/^フレア[ⅠⅡⅢ]$/.test(name)?.45:
      hunter==='prankster'&&(name==='爆竹起爆'||name==='爆竹大爆発')?.58:
      hunter==='prankster'&&name==='デカ玉撃ち'?.24:
      hunter==='naganotama'&&name==='劇毒大凝縮'?.55:0)
    if(!ranged){
      const charge=this.charged&&this.power>1&&(hunter==='greatsword'||(hunter==='mimic'&&name==='大噛みつき'))?this.chargeValue:undefined
      const scale=soloContactRisk(hunter,name,charge)
      if(scale!==undefined)return scale
    }
    const scale=soloPlayerOffense(hunter,gap,ranged&&!localRush,commitment)
    return hunter==='naganotama'?scale*soloTamaRisk(name,gap):scale*soloShotRisk(hunter,name,gap,commitment)
  }

  protected applyMonsterHit(best:MonsterModel['parts'][number],damage:number,name=best.config.name,color=0xffce79,staggerScale=1,maxDamage=Infinity,periodic=false,ranged=false,shotCommitment?:number):number {
    if(this.coop){
      const boss=this.coop.boss
      if(boss.outcome||!boss.targetableOpponent)return 0
      const dealt=boss.asAttacker(this,()=>boss.applyMonsterHit(best,damage,name,color,staggerScale,maxDamage,periodic,ranged,shotCommitment))
      this.bossHp=boss.bossHp
      if(dealt>0)this.coop.hit(dealt,best,periodic)
      return dealt
    }
    const scale=this.playerHost?.opponentDamageScale??1
    const adjusted=this.bossPartDamage(best,this.rangedBossDamage(Math.round(damage*(this.weather?.spaceHunterPower??1)),ranged))
    const stock=scale===1?adjusted:Math.round(adjusted*scale)
    const riskHost=this.playerHost&&(this.party||this.playerHost.sequentialOpponentSoloTuning)?this.playerHost:this
    const factor=riskHost.soloRiskEnabled&&name!=='分身討伐'&&name!=='結晶破壊'
      ? riskHost.soloOffenseFactor(name,ranged,shotCommitment) : 1
    damage=this.finalBossDamage(best,this.preserveBossHealth(Math.min(maxDamage,factor===1?stock:Math.round(stock*factor))))
    if(damage<=0) return 0
    if(this.party&&this.playerHost?.coop)damage=this.playerHost.coop.modify(damage,periodic||name==='メガネ様・毒')
    if(this.virus){
      const active=!this.virus.suppressed
      damage=this.virus.strike(damage*((this.playerHost?.infection??this.infection)?.stage.power??1))
      if(active && this.virus.suppressed && damage<this.bossHp)this.onSuppression()
    }
    const dealt=Math.min(this.bossHp,damage)
    this.bossHp=Math.max(0,this.bossHp-damage)
    const stagger=(factor===1?damage:Math.min(damage,stock,maxDamage))*best.config.stagger*staggerScale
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
  protected opponentThreatScale(_opponent:Battle):number { return 1 }
  protected finalBossDamage(_part:MonsterModel['parts'][number],damage:number) { return damage }
  protected preserveBossHealth(damage:number) { return damage }
  protected magicBossDamage(damage:number) { return damage }
  protected bossPartDamage(_part:MonsterModel['parts'][number],damage:number) { return damage }
  protected onBossHit(_magic:boolean,_damage:number,_part:MonsterModel['parts'][number]) {}
  protected strikeSecondary(damage:number,volume?:HitVolume,area=false,hitTargets?:Set<object>,_spell?:string,_context?:SecondaryStrike):number {
    if(this.coop){
      const boss=this.coop.boss
      return boss.asAttacker(this,()=>boss.strikeSecondary(damage,volume??this.terrainMeleeVolume,area,hitTargets,_spell,_context))
    }
    if(!this.weather?.strike)return 0
    return this.weather.strike(damage,volume??this.terrainMeleeVolume,hitTargets,area)
  }
  private readonly terrainMeleeVolume:HitVolume=(center,radius)=>this.bladeGrazeScore(center,radius,.18)
  protected acceptBossDamage():boolean { return this.coop?.boss.targetableOpponent??true }

  protected findStrike(monster:MonsterModel,volume?:HitVolume,distanceSquared=this.bladeStrikeDistance):MonsterModel['parts'][number]|undefined {
    if(this.coop&&monster===this.monster)return this.coop.boss.opponentHurtbox(volume,distanceSquared)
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
    this.spaceMoveTempo=this.weather?.spaceAttackTempo??1
    this.attack=attack; this.lastAttack=attack.id
    this.cooldowns[attack.id]=attack.cooldown
    if(this.party)(this.partyHits??=new Set()).clear()
    this.attackHit=this.attackLocked=false
    this.milestone=0; this.waveTime=0
    this.callout=attack.label+' · '+attack.tells
    this.setBoss('windup')
    if(attack.voice) this.fx.sound(attack.voice,this.m)
  }
  private chooseAttack(dist: number, offset: number) {
    if(this.weather?.spaceBreather?.())return undefined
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
        const returnPoint=this.weather?.bossDestination?.(this.m,data.radius)
        if(returnPoint){
          const aim=yawTo(this.m,returnPoint), delta=wrap(aim-this.bossYaw)
          this.bossYaw+=clamp(delta,-data.ai.turnSpeed*dt,data.ai.turnSpeed*dt)
          this.moveEntity(this.m,forward(aim,this.delta),data.speed*dt,data.radius,this.p,.44)
          this.monster.animate('walk',dt)
          break
        }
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
        if(!this.terrainRushStopped)this.moveEntity(m,this.attackAim,14*dt*tempo,this.monster.data.radius,p,.44)
        if(this.outcome)return
        this.monster.animate(this.terrainRushStopped?'idle':'rush',dt)
        if(t>.045 && first()) this.fx.sound('beast-rush',m)
        dangerous=!this.terrainRushStopped && t>.045 && flatDistance(p,m)<=range && Math.abs(wrap(yawTo(m,p)-this.bossYaw))<1.18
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
    if(this.party){
      for(const seat of this.party()){
        if(this.partyHits?.has(seat))continue
        const d=flatDistance(seat.p,source),angle=Math.abs(wrap(yawTo(m,seat.p)-this.bossYaw))
        let hit=a.id==='spin'?t>.12&&t<.94&&d<=range:a.id==='leap'?t>=.94&&d<=range:
          a.id==='swipe'?t>=.22&&d<=range&&angle<1.51:a.id==='rush'&&!this.terrainRushStopped&&t>.045&&d<=range&&angle<1.18
        if(a.id==='special'){
          const gap=this.rage?.31:.48,count=this.rage?3:2,duration=a.active/tempo-gap*(count-1)-.105
          for(let i=0;i<count;i++){
            const age=this.bt-.065-i*gap
            if(age>=0&&age<=duration&&Math.abs(d-age*range/duration)<.79)hit=true
          }
        }
        if(hit&&seat.resolvePlayerDamage(a,source,this.attackDamageMultiplier)){
          this.partyHits?.add(seat);this.attackHit=true
        }
      }
    }else if (dangerous && !this.attackHit && this.damagePlayer(a,source)) this.attackHit=true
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

  protected staggerPlayer(duration:number):boolean {
    if(this.party&&this.playerHost)return this.playerHost.staggerPlayer(duration)
    if (this.guardBroken || this.dodgeInvulnerable || this.immune>0 || this.playerState==='down' || this.playerState==='rise') return false
    this.controls?.clearCombatBuffer()
    this.setPlayer('hit')
    this.playerHitDuration=duration
    this.windPushDistance=0
    this.shove.set(0,0,0)
    return true
  }

  protected pushPlayerByWind(source:Vector3,distance:number,shareWithHost=false) {
    if(this.playerHost&&(this.party||shareWithHost||this.playerHost.sequentialOpponentSoloTuning)) {
      if(!this.playerHost.outcome)this.playerHost.pushPlayerByWind(source,distance)
      return
    }
    if(this.guardBroken || this.dodgeInvulnerable || this.playerState==='down' || this.playerState==='rise') return
    this.controls?.clearCombatBuffer()
    this.setPlayer('hit')
    forward(yawTo(source,this.p),this.shove)
    this.windPushDistance=distance
    this.obstacleSafeWindPush=false
    this.fx.sound('air-pressure',this.p)
  }

  /** A pressure impulse, not damage: normal guards and dodge frames cannot stop it. */
  protected wingPressure(source:Vector3,distance:number):'precise'|'push'|'none' {
    if(this.playerHost&&(this.party||this.playerHost.sequentialOpponentSoloTuning))return this.playerHost.wingPressure(source,distance)
    if(this.outcome || this.playerState==='down' || this.playerState==='rise')return 'none'
    if(this.playerJustGuarding &&
      this.resolvePlayerDamage({damage:0,knockdown:false,nonDamaging:true,guardDamage:0,foresight:false},
        source,1,1,'ignore-hit-immunity','翼風圧')==='guarded')return 'precise'
    this.guard=false
    this.missJustGuard()
    this.controls?.clearCombatBuffer()
    this.setPlayer('hit')
    forward(yawTo(source,this.p),this.shove)
    this.windPushDistance=distance
    this.obstacleSafeWindPush=true
    return 'push'
  }

  protected damagePlayer(...args: Parameters<Battle['resolvePlayerDamage']>): boolean {
    return this.resolvePlayerDamage(...args) !== false
  }

  protected resolvePlayerDamage(
    a: Pick<Attack,'damage' | 'knockdown'> & { lightReaction?: { stun: number; immunity: number }; guardDamageRatio?: number; guardDamage?: number; unblockable?: boolean; nonDamaging?: boolean; foresight?: boolean; fixedImpact?: boolean; ignoreDodge?:boolean; exposure?:number; ignoreCounter?:boolean; perfectDamage?:number; soloImpact?: SoloImpactTier }, source: Vector3,
    multiplier = this.attackDamageMultiplier, damageScale = 1,
    guardEffect?: { push: number } | 'ignore-hit-immunity' | 'status-expiry',
    sourceLabel = '',
    weatherMajor = this.weatherStatus.major,
    soloAttacker?:Battle,
  ):false | 'guarded' | 'hit' | 'parried' {
    if(this.coop&&(this.hp<=0||this.elapsed<this.coop.shieldUntil))return false
    if(this.playerHost) return !this.playerHost.outcome && this.playerHost.resolvePlayerDamage(a,source,multiplier*this.playerHost.opponentThreatScale(this),damageScale,guardEffect,sourceLabel,weatherMajor,this.playerHost.sequentialOpponentSoloTuning?this:undefined)
    const ignoreHitImmunity=guardEffect==='ignore-hit-immunity'
    const statusExpiry=guardEffect==='status-expiry'
    if(this.weather && !statusExpiry && !a.fixedImpact && !a.unblockable && !a.nonDamaging && !weatherMajor)
      multiplier *= this.weather.monsterMultiplier
    const guardResponse=typeof guardEffect==='object'?guardEffect:undefined
    if(!statusExpiry && !a.ignoreDodge && this.dodgeInvulnerable) {
      this.coop?.dodge()
      if(this.prankster && !this.perfectDodgeAwarded && this.pt<=.115) {
        this.perfectDodgeAwarded=true
        this.immune=Math.max(this.immune,.25)
        this.prankster.perfectUntil=this.elapsed+4
        this.hunter.pranksterEcho(this.fx.root)
        this.skillReadyAt=this.elapsed
        this.fx.ring(this.p,.25,1.65,.38,0xffd467)
        this.hitPoint.copy(this.p).y+=1
        this.fx.burst(this.hitPoint,0xffd467,false,.35)
      }
      return false
    }
    if(!statusExpiry && !ignoreHitImmunity && (this.immune>0 || this.playerState==='rise' || this.playerState==='down')) return false
    if(this.tachi?.action==='Read' && this.pt<.26 && !statusExpiry && a.foresight!==false){
      this.skillReadyAt=this.elapsed+(this.soloRiskEnabled?soloRiskUtility.tachiReadSuccessCooldown:2);this.tachi.gain(30);this.tachi.metrics.counters++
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
    const counter=!a.ignoreCounter && !statusExpiry && !a.unblockable && this.playerState==='brace' &&
      this.pt+1e-9>=this.braceStartup && this.pt<this.braceStartup+counterTiming.active
    const guarded=counter || !statusExpiry && !a.unblockable && this.guard && this.stamina>0
    const precise=!counter && guarded && this.elapsed<=this.justGuardUntil+1e-9
    let guardBreak=false
    if (guarded && !counter) {
      // One precisely timed hit per press, even if some attacks ignore hit immunity.
      if(precise){this.justGuardUntil=-Infinity;this.coop?.guard()}
      this.stamina=Math.max(0,this.stamina-this.weapon.stamina*(precise?justGuard.staminaCost:guardStaminaCost))
      this.staminaDelay=staminaRecovery.delay
      this.guardRecoveryUntil=this.elapsed+this.staminaDelay+staminaRecovery.guardDuration
      guardBreak=this.stamina===0
    }
    const vulnerability=this.prankster && !guarded && !a.fixedImpact && !statusExpiry ? 1.15 : 1
    const attacker=soloAttacker??this
    const tuned=attacker.monster.data.soloImpactTuned && !a.nonDamaging && !weatherMajor && (!statusExpiry||a.soloImpact)
      ? tuneSoloImpact(attacker.soloImpactTuningId,this.weapon.hp,a.damage,statusExpiry?a.damage:a.damage*multiplier*damageScale,vulnerability,a.soloImpact)
      : undefined
    const nominal=tuned??Math.max(1,Math.round(a.damage*multiplier*vulnerability))*damageScale
    const impactDamage=this.coop?Math.round(nominal*this.coop.damageScale):nominal
    const chip=a.guardDamage??Math.max(1,Math.round(impactDamage*(a.guardDamageRatio??.24)))
    const damage=statusExpiry?tuned??a.damage:a.nonDamaging?0:precise?a.perfectDamage??Math.max(a.guardDamage===0?0:1,Math.floor(chip*justGuard.damageFactor)):guarded?chip:impactDamage
    if(this.isGreatsword && !guarded && damage>0) {
      this.controls?.clearCombatBuffer()
      this.sword.origin=undefined
      this.sword.released=false
      if(this.playerState==='brace') this.setPlayer('free')
    }
    const previousHP=this.hp
    if(damage>0)this.flare?.cancelCombo()
    this.hp=Math.max(0,this.hp-damage)
    // Only a resolved hit can transmit. The precise flag survives stamina depletion.
    if(a.exposure && this.infection && !precise && !this.virus?.suppressed){
      this.infection.expose(a.exposure*(guarded?.5:1),this.elapsed)
      this.hp=Math.min(this.hp,this.effectiveMaxHp)
    }
    this.coop?.taken(previousHP-this.hp)
    if(this.prankster && damage>0 && !guarded) {
      this.prankster.forget()
      this.controls?.clearCombatBuffer()
    }
    if(this.tachi){
      if(precise)this.tachi.lastDefense=this.elapsed+.3
      if(!guarded && damage>0){
        this.tachi.clearBranch();this.tachi.comboUntil=this.tachi.drawUntil=-1;this.controls?.clearCombatBuffer()
        this.tachi.voice('hurt')
        if(previousHP>this.weapon.hp*.3 && this.hp<=this.weapon.hp*.3)this.tachi.voice('lowHp')
        if(this.playerState==='tachi' && a.lightReaction?.stun===0)this.setPlayer('free')
      }
    }
    if(this.naganotama){
      if(precise && !guardBreak)this.tamaGuardUntil=this.elapsed+this.tamaGuardRouteDuration
      if(!guarded && damage>0)this.tamaQueue=undefined
    }
    if(damage>0 && this.sniper && !guarded && a.lightReaction?.stun===0) {
      this.rememberSniper()
      if(this.sniperReloading || this.playerState==='skill'){this.sniperSkillTarget=undefined;this.fx.hideScanLines();this.hunter.cancelSniperMotion();this.setPlayer('free')}
    }
    if(!statusExpiry || a.lightReaction?.immunity!==0)
      this.immune=counter?0:guarded?.28:a.knockdown?1.27:(a.lightReaction?.immunity??.56)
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
    const guardLabel=counter?'反撃成功':precise?(guardBreak?'ジャストガード · ガード崩れ':'ジャストガード'):guardBreak?'ガード崩れ':'防御'
    const label=guarded?[guardLabel,sourceLabel].filter(Boolean).join(' · '):sourceLabel
    const color=precise?justGuard.color:guarded?0xffdb9b:0xff7f69
    this.fx.hit(this.hitPoint,damage,label,color,guardBreak||a.knockdown&&!guarded,true,precise?'just-guard':guarded?'guard-hit':'hit-player')
    if(precise) this.fx.ring(this.p,.25,1.65,.32,this.mimic?mimicColor:color)
    if(this.hp<=0) { this.outcome='failure'; this.callout='力尽きた' }
    else if(counter) {
      const riposte=this.sword.pose==='parry'?'parryHit':'counterHit'
      if(this.soloRiskEnabled)this.sword.counterReady=Math.min(this.sword.counterReady,this.elapsed+soloRiskUtility.swordCounterSuccessCooldown)
      this.playerYaw=toward
      this.swordSlash(riposte)
      this.fx.ring(this.p,.25,1.45,.22,0xffde91)
    } else if(precise) {
      this.mimic?.awardGuardPoints()
      if(!guardBreak)this.mimic?.grant('guard',this.elapsed,this.elapsed+.8)
      if(this.isGreatsword && !guardBreak) this.sword.window('perfect',this.elapsed,0,0)
    }
    if(this.mimic && (guardBreak || !guarded && damage>0 || this.outcome)){
      this.mimic.forget();this.controls?.clearCombatBuffer()
    }
    return guarded?'guarded':'hit'
  }
}
