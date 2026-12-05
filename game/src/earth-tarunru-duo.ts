import { Battle, type SecondaryStrike } from './battle'
import { tidebeast, type MonsterData } from './config'
import type { HitVolume } from './flare/combat'
import { MultiBattle } from './multi-battle'
import type { HunterId } from './rankings'

export const earthTarunruMember:MonsterData={...tidebeast,fieldId:'FIELD_006',hp:1500}
export const earthTarunruDuo:MonsterData={
  ...earthTarunruMember,id:'earth-tarunru-duo',name:'タルンルソルク2体',
}
export const earthTarunruTuning={
  targetClearSeconds:90,
  hunterDamage:{greatsword:1.50,flare:1.06,reaper:1.28,prankster:.87,mimic:.66,sniper:1,naganotama:1,tachi:1} satisfies Record<HunterId,number>,
}

export class EarthTarunruDuoBattle extends MultiBattle {
  constructor(opponents:readonly [Battle,Battle],...args:PickBattleContext) {
    super(opponents,earthTarunruDuo,[[-4.5,-2.5],[4.5,-2.5]],...args)
  }

  override get secondaryBossHealth() { return this.opponents[1].primaryBossHealth }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hits?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const scale=earthTarunruTuning.hunterDamage
    const multiplier=this.tachi?scale.tachi:this.naganotama?scale.naganotama:this.sniper?scale.sniper:this.mimic?scale.mimic:this.prankster?scale.prankster:this.reaper?scale.reaper:this.flare?scale.flare:scale.greatsword
    return super.strikeSecondary(damage*multiplier,volume,area,hits,spell,context)
  }
}

type PickBattleContext=ConstructorParameters<typeof MultiBattle> extends [unknown,unknown,unknown,...infer Context]?Context:never
