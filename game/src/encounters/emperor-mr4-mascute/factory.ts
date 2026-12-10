import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { MascuteBattle } from '../../mascute/battle'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx, quality, latestSolo }: EncounterContext) {
  const [model]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new MascuteBattle(model,hunter,field,fx,greatsword)
  encounter.fistTrial=latestSolo
  encounter.visuals.quality=effectQuality(quality)
  scope.add(encounter.visuals.root)
  return encounter
}
