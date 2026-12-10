import type { EncounterContext } from '../registry'
import { greatsword } from '../../config'
import { EmperorBattle } from '../../emperor/battle'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new EmperorBattle(monster,hunter,field,fx,greatsword)
  scope.add(encounter.warning)
  return encounter
}
