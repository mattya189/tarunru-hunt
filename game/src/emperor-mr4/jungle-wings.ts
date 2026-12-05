import type { Scene } from 'three'
import type { Battle } from '../battle'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import type { HunterModel } from '../hunter'
import { flatDistance } from '../math'
import { MonsterModel } from '../monster-model'
import { MultiBattle } from '../multi-battle'
import { mr4JungleVariant } from '../revotenshi/config'
import { VariantBattle } from '../revotenshi/variant-battle'
import { sniper } from '../sniper/combat'
import type { Arena } from '../world'
import { jungleWingTuning, mr4JungleWings } from './jungle-wings-config'

export class EmperorJungleWingsBattle extends MultiBattle<VariantBattle> {
  static async load(scene:Scene,arena:Arena,hunter:HunterModel,fx:Effects,weapon:WeaponData,fieldReady?:Promise<boolean>) {
    const [models]=await Promise.all([
      Promise.all(Array.from({length:3},()=>MonsterModel.load({
        ...mr4JungleVariant,parts:mr4JungleVariant.parts.map(part=>({...part})),
      }))),fieldReady,
    ])
    const wings=models.map((model,i)=>{
      model.groundHeight=arena.height
      const boss=new VariantBattle(model,hunter,arena,fx,weapon)
      boss.setHuntLane(i===0?-1:1)
      scene.add(boss.warning)
      return boss
    })
    return new EmperorJungleWingsBattle(wings,hunter,arena,fx,weapon)
  }
  private cursor=0
  private nextAt=0
  private ticket?:VariantBattle
  constructor(readonly wings:readonly VariantBattle[],hunter:HunterModel,arena:Arena,fx:Effects,weapon:WeaponData) {
    super(wings,mr4JungleWings,[[-5,-2],[0,-7],[5,-2]],hunter,arena,fx,weapon)
  }
  override reset() {
    super.reset()
    this.cursor=this.nextAt=0
    this.ticket=undefined
  }
  private health(index:number) {
    const bar=this.opponents[index].primaryBossHealth
    return {...bar,name:bar.name+' '+(index+1)}
  }
  override get primaryBossHealth() { return this.health(0) }
  override get secondaryBossHealth() { return this.health(1) }
  override get tertiaryBossHealth() { return this.health(2) }
  protected override get resolveSpellAfterBossStep() { return true }
  protected override get opponentDamageScale() {
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':
      this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    return jungleWingTuning.hunterDamage[id]
  }
  protected override sniperQuestDistanceScale(distance:number) {
    const scale=super.sniperQuestDistanceScale(distance)
    return distance<sniper.idealMin?Math.max(.85,scale):scale
  }
  protected override allowAttack(boss:Battle) {
    return this.reticleTargets.length===1||boss===this.ticket
  }
  protected override updateBoss(dt:number) {
    const active=this.wings.find(wing=>wing.reservesAttackWindow)
    this.ticket=undefined
    if(!active&&this.elapsed>=this.nextAt){
      const order=this.wings.map((_,i)=>this.wings[(i+this.cursor)%this.wings.length]).filter(wing=>wing.canTakeTurn)
      this.ticket=order.find(wing=>flatDistance(wing.m,this.p)<10.2)??order[0]
    }
    super.updateBoss(dt)
    const now=this.wings.find(wing=>wing.reservesAttackWindow)
    if(!active&&now)this.cursor=(this.wings.indexOf(now)+1)%this.wings.length
    if(active&&!now)this.nextAt=this.elapsed+.86
  }
}
