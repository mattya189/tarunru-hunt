import type { EncounterContext } from '../registry'
import { UtsumaniaBattle } from '../../utsumania/battle'
import { dollData } from '../../utsumania/config'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx, latestSolo }: EncounterContext) {
  const [monster]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new UtsumaniaBattle(monster,hunter,field,fx,greatsword)
  encounter.attach(await Promise.all([MonsterModel.load(dollData),MonsterModel.load(dollData)]),latestSolo)
  scope.add(encounter.visuals.root)
  return encounter
}
