import type { EncounterContext } from '../registry'
import { EmperorJungleWingsBattle } from '../../emperor-mr4/jungle-wings'
import { greatsword } from '../../config'

export async function create({ field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const encounter=await EmperorJungleWingsBattle.load(scope,field,hunter,fx,greatsword,fieldReady)
  return encounter
}
