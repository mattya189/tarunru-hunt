import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { AttackRuntime } from '../../sabottenanbon/attack-runtime'
import { SabotBattle } from '../../sabottenanbon/battle'
import { CactusRevengeBattle } from '../../sabottenanbon/revenge-battle'
import { revengeCactus, revengeCombat } from '../../sabottenanbon/revenge-config'

export async function create({ field, fieldReady, scope, hunter, fx, quality }: EncounterContext) {
  const opponents=await Promise.all(Array.from({length:3},async(_,index)=>{
    const model=await MonsterModel.load(revengeCactus)
    const profile={...revengeCombat,wakeDelay:revengeCombat.wakeDelay+index*.65}
    const runtime=await AttackRuntime.load(scope,field,model,effectQuality(quality),profile,(cue,point,level)=>fx.sound(cue,point,level))
    const opponent=new SabotBattle(model,hunter,field,fx,greatsword)
    opponent.attachRuntime(runtime)
    return opponent
  }))
  await fieldReady
  const encounter=new CactusRevengeBattle(opponents,hunter,field,fx,greatsword)
  return encounter
}
