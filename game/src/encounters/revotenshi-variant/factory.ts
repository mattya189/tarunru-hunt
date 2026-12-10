import type { EncounterContext } from '../registry'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { VariantBattle } from '../../revotenshi/variant-battle'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new VariantBattle(monster,hunter,field,fx,greatsword)
  scope.add(encounter.warning)
  return encounter
}
