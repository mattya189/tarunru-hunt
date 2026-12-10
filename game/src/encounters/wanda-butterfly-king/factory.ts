import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { WandaBattle } from '../../wanda/battle'

export async function create({ data, field, fieldReady, scope, hunter, fx, quality }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new WandaBattle(monster,hunter,field,fx,greatsword)
  encounter.visuals.quality=effectQuality(quality)
  scope.add(encounter.visuals.root)
  return encounter
}
