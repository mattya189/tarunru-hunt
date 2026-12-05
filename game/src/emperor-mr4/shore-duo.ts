import type { Scene } from 'three'
import type { Battle, SecondaryStrike } from '../battle'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import type { HitVolume } from '../flare/combat'
import type { HunterModel } from '../hunter'
import { MonsterModel } from '../monster-model'
import { MultiBattle } from '../multi-battle'
import { ShikoukiBattle } from '../shikouki/battle'
import { sniper } from '../sniper/combat'
import type { Arena } from '../world'
import { WraithBattle } from '../wraith/battle'
import { mr4ShoreDuo, mr4ShoreDuoMatchups, mr4ShoreShikouki, mr4ShoreWraith } from './shore-duo-config'

const inAction=(opponent:Battle)=>!opponent.outcome &&
  (opponent.bossState==='windup'||opponent.bossState==='attack'||opponent.bossState==='rage')

export class EmperorShoreDuoBattle extends MultiBattle {
  private nextPairedAttackAt=0
  private pairedAttackWasActive=false
  static async load(scene:Scene,arena:Arena,hunter:HunterModel,fx:Effects,weapon:WeaponData,fieldReady?:Promise<boolean>) {
    const [ghost,machine]=await Promise.all([
      MonsterModel.load(mr4ShoreWraith),MonsterModel.load(mr4ShoreShikouki),fieldReady,
    ])
    const wraith=new WraithBattle(ghost,hunter,arena,fx,weapon)
    const shikouki=new ShikoukiBattle(machine,hunter,arena,fx,weapon)
    scene.add(wraith.visuals.root,shikouki.visuals.root)
    return new EmperorShoreDuoBattle(wraith,shikouki,hunter,arena,fx,weapon)
  }
  constructor(readonly wraith:WraithBattle,readonly machine:ShikoukiBattle,hunter:HunterModel,
    arena:Arena,fx:Effects,weapon:WeaponData) {
    super([wraith,machine],mr4ShoreDuo,[[-4,-1],[4,-2]],hunter,arena,fx,weapon)
  }
  override reset() {
    super.reset()
    this.nextPairedAttackAt=0
    this.pairedAttackWasActive=false
  }

  override get secondaryBossHealth() { return this.machine.primaryBossHealth }
  override get statusNotice() { return this.wraith.outcome?'':this.wraith.statusNotice }
  override get rageLabel() { return this.machine.rage&&!this.machine.outcome?this.machine.rageLabel:this.wraith.rageLabel }
  protected override get resolveSpellAfterBossStep() { return true }

  protected override get opponentDamageScale() {
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':
      this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    return mr4ShoreDuoMatchups[id]
  }
  protected override sniperQuestDistanceScale(distance:number) {
    const normal=super.sniperQuestDistanceScale(distance)
    return distance<sniper.idealMin?Math.max(.70,normal):normal
  }
  protected override allowAttack(boss:Battle) {
    if(this.reticleTargets.length===2 && (this.pairedAttackWasActive||this.elapsed<this.nextPairedAttackAt)) return false
    if(boss===this.wraith && !this.machine.outcome &&
      (this.machine.attacks.action?.id==='ultimate'||this.machine.reservesAttackWindow||
      (this.machine.ultimatePending && !this.machine.attacks.action))) return false
    if(boss===this.machine && this.machine.ultimatePending)
      return !inAction(this.wraith)
    return super.allowAttack(boss)
  }
  protected override updateBoss(dt:number) {
    const pairedAttack=()=>this.reticleTargets.length===2 &&
      (inAction(this.wraith)||inAction(this.machine)||this.machine.attacks.action?.id==='ultimate')
    this.pairedAttackWasActive=!!pairedAttack()
    super.updateBoss(dt)
    if(this.pairedAttackWasActive&&!pairedAttack()) this.nextPairedAttackAt=this.elapsed+1.05
  }
  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const bosses=super.strikeSecondary(damage,volume,area,targets,spell,context)
    return bosses+(!this.machine.outcome && !context?.target && (area||!bosses)
      ?this.machine.strikeCrystals(damage,volume,area,targets,point=>this.strikeDistanceSquared(point)):0)
  }
}
