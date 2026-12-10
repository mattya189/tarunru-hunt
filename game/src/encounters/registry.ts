import type { Scene } from 'three'
import type { Battle } from '../battle'
import type { MonsterData } from '../config'
import type { Effects } from '../effects'
import type { HunterModel } from '../hunter'
import type { Quality } from '../quality'
import type { Arena } from '../world'

export interface EncounterContext {
  data:MonsterData
  field:Arena
  fieldReady?:Promise<boolean>
  scope:Scene
  hunter:HunterModel
  fx:Effects
  quality:Quality
  latestSolo:boolean
  game:HTMLElement
}
type Factory={create(context:EncounterContext):Promise<Battle>}
const factories=import.meta.glob<Factory>('./*/factory.ts')
const declarations=import.meta.glob<string[]>('./*/ids.json',{eager:true,import:'default'})
const loaders=new Map<string,()=>Promise<Factory>>()
for(const [file,ids] of Object.entries(declarations)){
  const load=factories[file.replace('ids.json','factory.ts')]
  if(!load)throw new Error('Missing encounter factory '+file)
  for(const id of ids){
    if(!id || loaders.has(id))throw new Error('Duplicate or empty encounter ID '+id)
    loaders.set(id,load)
  }
}
export function encounterFactory(data:MonsterData){
  const id='galdhandProfile' in data && data.galdhandProfile==='earth-emergency'?'earth-galdhand':data.id
  return loaders.get(id)?.()
}
