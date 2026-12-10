import type { EncounterContext } from '../registry'
import { effectQuality } from '../../quality'
import { EmperorShoreTrioBattle } from '../../emperor-mr4/battle'
import { greatsword } from '../../config'

export async function create({ field, fieldReady, scope, hunter, fx, quality }: EncounterContext) {
  const encounter=await EmperorShoreTrioBattle.load(scope,field,effectQuality(quality),hunter,fx,greatsword,fieldReady)
  return encounter
}
