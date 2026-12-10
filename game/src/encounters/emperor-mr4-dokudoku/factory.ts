import type { EncounterContext } from '../registry'
import { DokudokuBattle } from '../../dokudoku/battle'
import { greatsword } from '../../config'
import { MonsterModel } from '../../monster-model'

export async function create({ data, field, fieldReady, scope, hunter, fx, latestSolo }: EncounterContext) {
  const [model]=await Promise.all([MonsterModel.load(data),fieldReady])
  const encounter=new DokudokuBattle(model,hunter,field,fx,greatsword)
  encounter.goldTrial=latestSolo
  scope.add(encounter.visuals.root)
  return encounter
}
