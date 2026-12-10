import type { EncounterContext } from '../registry'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { RavenBattle } from '../../raven/battle'

export async function create({ data, field, fieldReady, scope, hunter, fx, latestSolo }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new RavenBattle(monster,hunter,field,fx,greatsword,latestSolo&&data.soloImpactTuned===true)
  scope.add(encounter.visuals.root)
  return encounter
}
