import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'
import { KouperBattle } from '../../kouper/battle'

export async function create({ data, field, fieldReady, scope, hunter, fx, quality, game }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new KouperBattle(monster,hunter,field,fx,greatsword)
  encounter.visuals.quality=effectQuality(quality)
  encounter.enableDebug(game)
  scope.add(encounter.visuals.root)
  return encounter
}
