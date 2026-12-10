import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { sabotProfiles } from '../../sabottenanbon/config'
import { AttackRuntime } from '../../sabottenanbon/attack-runtime'
import { SabotBattle } from '../../sabottenanbon/battle'

export async function create({ data, field, fieldReady, scope, hunter, fx, quality }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const profile=sabotProfiles.get(data.id)!
  // Keep the previous phase proportion instead of postponing rage by adding HP.
  const combat=data.soloPaceHpBefore?{...profile,enrageHp:Math.round(profile.enrageHp*data.hp/data.soloPaceHpBefore)}:profile
  const runtime=await AttackRuntime.load(scope,field,monster,effectQuality(quality),combat,(cue,point,level)=>fx.sound(cue,point,level))
  const encounter=new SabotBattle(monster,hunter,field,fx,greatsword)
  encounter.attachRuntime(runtime)
  return encounter
}
