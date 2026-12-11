import {Battle} from '../../battle'
import {greatsword} from '../../config'
import {MonsterModel} from '../../monster-model'
import type {EncounterContext} from '../registry'

export async function create({data,hunter,field,fieldReady,fx}:EncounterContext){
  const [model]=await Promise.all([MonsterModel.load(data),fieldReady])
  return new Battle(model,hunter,field,fx,greatsword)
}
