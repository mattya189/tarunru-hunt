import type { EncounterContext } from '../registry'
import { KabamagiaBattle } from '../../kabamagia/battle'
import { earthKabaMembers, EarthKabaWavesBattle } from '../../kabamagia/earth-waves'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [models]=await Promise.all([Promise.all(earthKabaMembers.map(member=>MonsterModel.load(member))),fieldReady])
  const opponents=models.map(model=>new KabamagiaBattle(model,hunter,field,fx,greatsword))
  const encounter=new EarthKabaWavesBattle(opponents,hunter,field,fx,greatsword)
  scope.add(...opponents.map(boss=>boss.visuals.root))
  return encounter
}
