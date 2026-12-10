import type { Scene } from 'three'
import type { Battle, SecondaryStrike } from '../battle'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import type { HitVolume } from '../flare/combat'
import type { HunterModel } from '../hunter'
import { KogobonBattle } from '../kogobon/battle'
import { MonsterModel } from '../monster-model'
import { MultiBattle } from '../multi-battle'
import { AttackRuntime } from '../sabottenanbon/attack-runtime'
import { SabotBattle } from '../sabottenanbon/battle'
import { sabotProfiles } from '../sabottenanbon/config'
import { sniper } from '../sniper/combat'
import type { Quality } from '../ui'
import { UtsumaniaBattle } from '../utsumania/battle'
import { dollData } from '../utsumania/config'
import type { Arena } from '../world'
import { mr4Brute, mr4Cactus, mr4Curse, mr4ShoreTrio } from './config'

export class EmperorShoreTrioBattle extends MultiBattle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.setQuality(quality) }
  get bloomRuntimes() { return this.attackRuntimes }
  get curseHud() { return this.curseStatus }
  static async load(scene:Scene,arena:Arena,quality:Quality,hunter:HunterModel,fx:Effects,
    weapon:WeaponData,fieldReady?:Promise<boolean>) {
    const [[cactus,curse,brute,...dolls]]=await Promise.all([
      Promise.all([mr4Cactus,mr4Curse,mr4Brute,dollData,dollData].map(config=>MonsterModel.load(config))),fieldReady,
    ])
    const base=sabotProfiles.get(mr4Cactus.id)!
    const profile={...base,enrageHp:mr4Cactus.hp*mr4Cactus.rage.hpRatio}
    const runtime=await AttackRuntime.load(scene,arena,cactus,quality,profile,(cue,point,level)=>fx.sound(cue,point,level))
    const spiked=new SabotBattle(cactus,hunter,arena,fx,weapon)
    spiked.attachRuntime(runtime)
    const haunted=new UtsumaniaBattle(curse,hunter,arena,fx,weapon)
    haunted.attach(dolls)
    const heavy=new KogobonBattle(brute,hunter,arena,fx,weapon)
    scene.add(haunted.visuals.root,heavy.warning)
    return new EmperorShoreTrioBattle(spiked,haunted,heavy,hunter,arena,fx,weapon)
  }

  private nextAttackAt=0
  private attackWasActive=false
  constructor(private readonly cactus:SabotBattle,private readonly curse:UtsumaniaBattle,
    private readonly brute:KogobonBattle,hunter:HunterModel,arena:Arena,fx:Effects,weapon:WeaponData) {
    super([cactus,curse,brute],mr4ShoreTrio,[[0,-4],[-6,0],[6,0]],hunter,arena,fx,weapon)
  }

  override reset() { super.reset(); this.nextAttackAt=0; this.attackWasActive=false }
  override get secondaryBossHealth() { return this.curse.primaryBossHealth }
  override get tertiaryBossHealth() { return this.brute.primaryBossHealth }
  get curseStatus() { return this.curse.outcome?undefined:this.curse }
  protected override opponentThreatScale(opponent:Battle) {
    // Only the cactus uses the non-event damage targets. The other two retain their trio reductions.
    return opponent===this.cactus ? 1 : this.naganotama && this.tamaFieldFollowing ? .40 : .52
  }
  protected override sniperQuestDistanceScale(distance:number) {
    const normal=super.sniperQuestDistanceScale(distance)
    return distance<sniper.idealMin?Math.max(.70,normal):normal
  }
  // Quest-only corrections. Normal quests keep the hunters' original values.
  protected override get opponentDamageScale() {
    return this.tachi ? .96 : this.naganotama ? .50 : this.sniper ? 1.35 : this.mimic ? 1.40 :
      this.prankster ? 1.02 : this.reaper ? .82 : this.flare ? 1.03 : .86
  }
  override get statusNotice() { return this.curse.outcome?'':this.curse.statusNotice }
  override get fieldDarkness() { return this.curse.outcome?0:this.curse.fieldDarkness }
  protected override get movementPenalty() { return this.curse?.outcome?1:this.curse?.movementPenalty??1 }
  protected override get staminaRecoveryScale() { return this.curse?.outcome?1:this.curse?.staminaRecoveryScale??1 }
  get attackRuntimes() { return [this.cactus.attacksRuntime] }
  setQuality(quality:Quality) { this.cactus.attacksRuntime.setQuality(quality) }

  private threatening(opponent:Battle) { return !opponent.outcome && ['windup','attack','rage'].includes(opponent.bossState) }
  protected override allowAttack(boss:Battle) {
    return !this.attackWasActive && this.elapsed>=this.nextAttackAt && !this.opponents.some(other=>other!==boss && this.threatening(other))
  }

  protected override updateBoss(dt:number) {
    this.cactus.trackHunter()
    this.attackWasActive=this.opponents.some(boss=>this.threatening(boss))
    super.updateBoss(dt)
    if(this.attackWasActive && !this.opponents.some(boss=>this.threatening(boss))) this.nextAttackAt=this.elapsed+.35
  }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const bosses=super.strikeSecondary(damage,volume,area,targets,spell,context)
    const dolls=!this.curse.outcome && (area||!bosses)
      ? this.curse.strikeDolls(damage,volume,area,targets,spell,context) : 0
    return bosses+dolls
  }
}
