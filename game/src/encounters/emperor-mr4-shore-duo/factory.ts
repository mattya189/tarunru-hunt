import type { EncounterContext } from '../registry'
import { EmperorShoreDuoBattle } from '../../emperor-mr4/shore-duo'
import { greatsword } from '../../config'

export async function create({ field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const encounter=await EmperorShoreDuoBattle.load(scope,field,hunter,fx,greatsword,fieldReady)
  return encounter
}
