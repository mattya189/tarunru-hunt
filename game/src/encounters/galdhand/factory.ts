import type { EncounterContext } from '../registry'
import { GaldhandBattle } from '../../galdhand/battle'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new GaldhandBattle(monster,hunter,field,fx,greatsword)
  scope.add(encounter.effects)
  return encounter
}
