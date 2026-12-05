import type { Scene, Vector3 } from 'three'
import type { Battle } from '../battle'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import { GaldhandBattle } from '../galdhand/battle'
import { mr4HeianGaldhand } from '../galdhand/config'
import type { HunterModel } from '../hunter'
import { MonsterModel } from '../monster-model'
import { MultiBattle } from '../multi-battle'
import { RevotenshiBattle } from '../revotenshi/battle'
import { sniper } from '../sniper/combat'
import type { Arena } from '../world'
import { heianDuoMatchups, mr4HeianDuo, mr4HeianRevotenshi } from './heian-duo-config'

const attacking=(b:Battle)=>!b.outcome&&(b.bossState==='windup'||b.bossState==='attack'||b.bossState==='rage')

export class EmperorHeianDuoBattle extends MultiBattle {
  static async load(scene:Scene,arena:Arena,hunter:HunterModel,fx:Effects,weapon:WeaponData,fieldReady?:Promise<boolean>) {
    const [wings,claws]=await Promise.all([
      MonsterModel.load(mr4HeianRevotenshi),MonsterModel.load(mr4HeianGaldhand),fieldReady,
    ])
    const rev=new RevotenshiBattle(wings,hunter,arena,fx,weapon)
    const hand=new GaldhandBattle(claws,hunter,arena,fx,weapon)
    rev.attach(scene,[])
    hand.setRecordedVoices(true)
    scene.add(hand.effects)
    return new EmperorHeianDuoBattle(rev,hand,hunter,arena,fx,weapon)
  }
  private nextPairedAttackAt=0
  private pairedAttackWasActive=false
  constructor(readonly rev:RevotenshiBattle,readonly hand:GaldhandBattle,hunter:HunterModel,
    arena:Arena,fx:Effects,weapon:WeaponData) {
    super([rev,hand],mr4HeianDuo,[[-4,-1],[4,-2]],hunter,arena,fx,weapon)
  }
  override reset() {
    super.reset()
    this.nextPairedAttackAt=0
    this.pairedAttackWasActive=false
  }
  override get secondaryBossHealth() { return this.hand.primaryBossHealth }
  override get statusNotice() {
    return [this.reverseMovement>0?'竜巻 · 移動反転中':'',this.hand.outcome?'':this.hand.statusNotice].filter(Boolean).join(' / ')
  }
  protected override get movementPenalty() { return this.hand&&!this.hand.outcome?this.hand.curseMovementScale:1 }
  protected override onDodge(direction:Vector3) {
    this.rev.notifyOpponentDodge(direction)
    this.hand.notifyOpponentDodge(direction)
  }
  protected override get resolveSpellAfterBossStep() { return true }
  protected override get opponentDamageScale() {
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':
      this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    return heianDuoMatchups[id]
  }
  protected override sniperQuestDistanceScale(distance:number) {
    const normal=super.sniperQuestDistanceScale(distance)
    return distance<sniper.idealMin?Math.max(.72,normal):normal
  }
  protected override allowAttack(boss:Battle) {
    if(this.reticleTargets.length===2&&(this.pairedAttackWasActive||this.elapsed<this.nextPairedAttackAt))return false
    return super.allowAttack(boss)
  }
  protected override updateBoss(dt:number) {
    this.pairedAttackWasActive=this.reticleTargets.length===2&&this.opponents.some(attacking)
    super.updateBoss(dt)
    if(this.pairedAttackWasActive&&!this.opponents.some(attacking)) this.nextPairedAttackAt=this.elapsed+.95
    if(this.rev.reverseMovement>0){
      this.reverseMovement=Math.max(this.reverseMovement,this.rev.reverseMovement)
      this.rev.reverseMovement=0
    }
  }
}
