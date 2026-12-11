import type {Battle} from '../battle'

export interface Ability {
  id:string
  name:string
  damage:number
  cooldown:number
  windup:number
  active:number
  recovery:number
  hit:(battle:Battle,move:Ability)=>void
  start?:(battle:Battle)=>void
  update?:(battle:Battle,elapsed:number)=>void
  finish?:(battle:Battle,cancelled:boolean)=>void
}
const packs=import.meta.glob<{default:readonly Ability[]}>('./abilities/*/moves.ts')
const declarations=import.meta.glob<{default:string[]}>('../{hunters,encounters}/*/moves.json')
const indexed=new Map<string,Promise<Map<string,Ability>>>()
export function indexAbilities(list:readonly Ability[]){
  const moves=new Map<string,Ability>()
  for(const move of list){
    if(!/^[-\w]+$/.test(move.id)||!move.name||moves.has(move.id)||typeof move.hit!=='function')throw Error('Invalid ability '+move.id)
    for(const key of ['damage','cooldown','windup','active','recovery'] as const){
      if(!Number.isFinite(move[key])||move[key]<0)throw Error('Invalid '+key+' on '+move.id)
    }
    moves.set(move.id,move)
  }
  return moves
}
export async function actorAbilities(kind:'hunters'|'encounters',id:string){
  const declare=declarations['../'+kind+'/'+id+'/moves.json']
  const selected=new Map<string,Ability>()
  if(!declare)return selected
  const names=(await declare()).default
  if(new Set(names).size!==names.length)throw Error('Duplicate ability reference on '+id)
  await Promise.all(names.map(async name=>{
    const parts=name.split('/'),[namespace,key]=parts
    const load=packs['./abilities/'+namespace+'/moves.ts']
    if(parts.length!==2||!load)throw Error('Unknown ability '+name)
    let promise=indexed.get(namespace)
    if(!promise){
      promise=load().then(module=>indexAbilities(module.default)).catch(error=>{indexed.delete(namespace);throw error})
      indexed.set(namespace,promise)
    }
    const move=(await promise).get(key)
    if(!move)throw Error('Unknown ability '+name)
    selected.set(name,move)
  }))
  return selected
}
export async function validateAbilityPacks(){
  for(const load of Object.values(packs))indexAbilities((await load()).default)
  for(const path of Object.keys(declarations)){
    const [,kind,id]=path.split('/')
    await actorAbilities(kind as 'hunters'|'encounters',id)
  }
}

/** One active action per timeline. Actors can own additional timelines for summons or parallel casts. */
export class AbilityTimeline {
  private ready=new Map<Ability,number>()
  private current?:{battle:Battle;move:Ability;started:number;hit:boolean}
  start(battle:Battle,move:Ability){
    if(this.current||battle.outcome||battle.elapsed<(this.ready.get(move)??0))return false
    this.ready.set(move,battle.elapsed+move.cooldown)
    this.current={battle,move,started:battle.elapsed,hit:false}
    move.start?.(battle)
    return true
  }
  step(){
    const state=this.current
    if(!state)return false
    const {battle,move}=state,age=battle.elapsed-state.started
    if(battle.outcome){this.cancel();return false}
    if(!state.hit&&age>=move.windup){state.hit=true;move.hit(battle,move)}
    if(this.current!==state)return true
    move.update?.(battle,age)
    if(this.current!==state)return true
    if(age>=move.windup+move.active+move.recovery){this.current=undefined;move.finish?.(battle,false)}
    return true
  }
  cancel(){
    const state=this.current
    this.current=undefined
    state?.move.finish?.(state.battle,true)
  }
  reset(){this.cancel();this.ready.clear()}
}
