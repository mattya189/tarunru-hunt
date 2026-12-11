import {descriptions} from '../ui/presentation'
import type { Battle } from '../../battle'
import type { Anomaly,Applied,Registry } from '../quest-generation/anomalies'
import { handlerKey,registered } from '../quest-generation/anomalies'

type Declaration=Anomaly & {release:number;name:string;description?:string;symbol?:string}
export interface AnomalyEffect{step?(dt:number):void;dispose():void}
type EffectModule={attach(battle:Battle,effect:Applied):AnomalyEffect}
const metadata=import.meta.glob<Declaration>('./*/definition.json',{eager:true,import:'default'})
const handlers=import.meta.glob<EffectModule>('./*/effect.ts')
const loads=new Map<string,()=>Promise<EffectModule>>()
for(const [path,definition] of Object.entries(metadata)){
  const key=handlerKey(definition),load=handlers[path.replace('definition.json','effect.ts')]
  if(loads.has(key)||!load||!Number.isSafeInteger(definition.release)||definition.release<1)throw Error('Invalid anomaly '+key)
  descriptions.set(key,{name:definition.name,description:definition.description??'',symbol:definition.symbol??'◇'})
  loads.set(key,load)
}
// Keep every published generator snapshot addressable by the version stored in existing boards.
export function extensionRegistries(base:Registry){
  const versions=[base],values=Object.values(metadata)
  for(const release of [...new Set(values.map(v=>v.release))].sort((a,b)=>a-b)){
    const entries=new Map(base.definitions.map(a=>[a.id,a]))
    for(const d of values.filter(d=>d.release<=release).sort((a,b)=>a.release-b.release||a.id.localeCompare(b.id,'en')))entries.set(d.id,d)
    const definitions=[...entries.values()]
    const next={...base,version:base.version+'-extensions-'+release,definitions,implemented:new Set([...base.implemented,...definitions.filter(d=>loads.has(handlerKey(d))).map(handlerKey)])}
    registered(next);versions.push(next)
  }
  return {current:versions.at(-1)!,previous:versions.slice(0,-1)}
}
// Existing handlers validate the originating built-in catalogue version. Keep the saved receipt intact.
export function builtinQuest(quest:import('../quest-generation/generator').Quest){
  const parent=quest.versions.catalog.replace(/-extensions-[0-9]+$/,'').replace(/-personal-1$/,'')
  if(parent===quest.versions.catalog)return quest
  return {...quest,versions:{...quest.versions,catalog:parent},anomalies:quest.anomalies.filter(a=>!loads.has(handlerKey(a)))}
}
export async function attachExtensions(battle:Battle,effects:readonly Applied[],actor:number){
  const attached:AnomalyEffect[]=[]
  try{
    for(const effect of effects){
      const load=loads.get(handlerKey(effect))
      if(load&&(effect.targetIndex===null||effect.targetIndex===actor))attached.push((await load()).attach(battle,effect))
    }
    battle.addAnomalyEffects(attached)
  }catch(error){for(const effect of attached.reverse())effect.dispose();throw error}
}
export const anomalyDefinitions=Object.values(metadata)
