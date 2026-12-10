import type { EncounterContext } from '../registry'
import { ManbunwaldoBattle } from '../../manbunwaldo/battle'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new ManbunwaldoBattle(monster,hunter,field,fx,greatsword)
  scope.add(encounter.visuals.root)
  return encounter
}
