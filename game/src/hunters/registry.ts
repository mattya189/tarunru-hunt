import type { Battle } from '../battle'
import type { HunterModel } from '../hunter'
import type { HunterId } from '../rankings'
import type { FlareModel } from '../flare/model'
import type { ReaperModel } from '../reaper/model'

export type Profile={
  name:string;difficulty:string;trait:string;controls:string
  family?:string;aliases?:string[];thumbnail?:string;assets?:string[]
  unlock?:(progress:import('../guild').StoryProgress)=>string|undefined
}
type HunterContext={moves?:ReadonlyMap<string,import('../content/abilities').Ability>;hunter:HunterModel;flare():Promise<FlareModel>;reaper():Promise<ReaperModel>}
export type PrepareHunter=(context:HunterContext)=>Promise<(battle:Battle)=>void>
const profiles=import.meta.glob<Profile>('./*/profile.ts',{eager:true,import:'default'})
const actors=import.meta.glob<{prepare:PrepareHunter}>('./*/actor.ts')
const moveLists=import.meta.glob('./*/moves.json')
export const hunterProfiles=Object.create(null) as Record<HunterId,Profile>
// Retain the established roster order, then append newly registered profiles.
const original=['tachi','greatsword','flare','reaper','prankster','sniper','naganotama','mimic']
for(const [file,profile] of Object.entries(profiles)){
  const id=file.split('/')[1] as HunterId
  if(!actors['./'+id+'/actor.ts'] || !profile.name)throw new Error('Invalid hunter '+id)
  hunterProfiles[id]=profile
}
export const hunterIds=[...new Set([...original,...Object.keys(hunterProfiles)])].filter(id=>Object.hasOwn(hunterProfiles,id)) as HunterId[]
export function warmHunterModule(id:HunterId){
  void actors['./'+id+'/actor.ts']().catch(error=>console.warn('Hunter preload',id,error))
}
export async function prepareHunter(id:HunterId,context:HunterContext){
  if(moveLists['./'+id+'/moves.json']){
    const {actorAbilities}=await import('../content/abilities')
    context={...context,moves:await actorAbilities('hunters',id)}
  }
  return (await actors['./'+id+'/actor.ts']()).prepare(context)
}
