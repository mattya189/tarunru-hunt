import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { MomimomiBattle } from '../../momimomi/battle'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx, quality, latestSolo }: EncounterContext) {
  const [pack]=await Promise.all([MonsterModel.loadAutumnPack(effectQuality(quality),data),fieldReady])
  const encounter=new MomimomiBattle(pack,hunter,field,fx,greatsword)
  encounter.echoReplayTrial=latestSolo
  encounter.visuals.quality=effectQuality(quality)
  scope.add(encounter.visuals.root)
  return encounter
}
