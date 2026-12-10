import type { EncounterContext } from '../registry'
import { MakuaBattle } from '../../makua/battle'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [model]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new MakuaBattle(model,hunter,field,fx,greatsword)
  scope.add(encounter.visuals.root)
  return encounter
}
