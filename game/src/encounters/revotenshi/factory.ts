import type { EncounterContext } from '../registry'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { RevotenshiBattle } from '../../revotenshi/battle'
import { minion } from '../../revotenshi/config'

export async function create({ data, field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const clones=await Promise.all([MonsterModel.load(minion),MonsterModel.load(minion)])
  const encounter=new RevotenshiBattle(monster,hunter,field,fx,greatsword)
  encounter.attach(scope,clones)
  return encounter
}
