import type { EncounterContext } from '../registry'
import { EmperorHeianDuoBattle } from '../../emperor-mr4/heian-duo'
import { greatsword } from '../../config'

export async function create({ field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const encounter=await EmperorHeianDuoBattle.load(scope,field,hunter,fx,greatsword,fieldReady)
  return encounter
}
