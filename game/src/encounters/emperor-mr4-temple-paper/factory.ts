import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { EmperorTemplePaperBattle } from '../../emperor-mr4/temple-paper'
import { greatsword } from '../../config'

export async function create({ field, fieldReady, scope, hunter, fx, quality }: EncounterContext) {
  const encounter=await EmperorTemplePaperBattle.load(scope,field,effectQuality(quality),hunter,fx,greatsword,fieldReady)
  return encounter
}
