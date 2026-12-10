import type { EncounterContext } from '../registry'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { ShikoukiBattle } from '../../shikouki/battle'

export async function create({ data, field, fieldReady, scope, hunter, fx, latestSolo }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new ShikoukiBattle(monster,hunter,field,fx,greatsword,false,latestSolo&&data.soloImpactTuned===true)
  scope.add(encounter.visuals.root)
  return encounter
}
