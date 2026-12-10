import type { EncounterContext } from '../registry'
import { DosPouBattle } from '../../dos-pou/battle'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [pack]=await Promise.all([MonsterModel.loadPouPack(data),fieldReady])
  const encounter=new DosPouBattle(pack.boss,hunter,field,fx,greatsword,pack.escorts,(cue,point)=>fx.sound(cue,point))
  scope.add(encounter.effects)
  return encounter
}
