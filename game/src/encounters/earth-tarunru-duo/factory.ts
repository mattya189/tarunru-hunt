import type { EncounterContext } from '../registry'
import { Battle } from '../../battle'
import { greatsword } from '../../config'
import { earthTarunruMember, EarthTarunruDuoBattle } from '../../earth-tarunru-duo'
import { MonsterModel } from '../../monster-model'

export async function create({ field, fieldReady, hunter, fx }: EncounterContext) {
  const [first,second]=await Promise.all([MonsterModel.load(earthTarunruMember),MonsterModel.load(earthTarunruMember),fieldReady])
  const encounter=new EarthTarunruDuoBattle(
    [new Battle(first,hunter,field,fx,greatsword),new Battle(second,hunter,field,fx,greatsword)],hunter,field,fx,greatsword)
  return encounter
}
