import type {Battle} from '../../battle'
import type {MonsterData} from '../../config'
import {InvestigationBalance} from '../balance'
import type {Quest} from '../quest-generation/generator'
import {descriptions,notifyInvestigation} from '../ui/presentation'
import {candidates,SpecificEncounter,specificModifiers} from './encounter'

for(const d of candidates)descriptions.set(d.id+'@'+d.revision,{name:d.name,description:d.description+' '+d.counterplay,symbol:'✦'})
function personal(q:Quest,actor:number){
  const pick=q.anomalies.find(a=>a.kind==='monster'&&a.targetIndex===actor)
  const definition=pick&&candidates.find(d=>d.id===pick.id&&d.revision===pick.revision)
  return pick&&definition?{pick,definition}:undefined
}
export function prepareTarget(q:Quest,data:MonsterData,actor:number){
  const effect=personal(q,actor)
  if(!effect&&q.versions.balance!=='solo-profiles-1')return data
  const id=q.battleIds[actor]
  const mods=effect?specificModifiers(q.level,effect.pick.strength,effect.definition.tier):undefined
  const balanced=new InvestigationBalance(id,q.level,mods)
  const tuned=balanced.prepare({...data,id})
  return {...tuned,id:data.id,soloImpactTuned:undefined}
}
export function applyPersonal(q:Quest,battle:Battle,actor:number){
  const effect=personal(q,actor)
  if(effect)battle.addAnomalyEffects([new SpecificEncounter(effect.definition,battle,q.level,effect.pick.strength,
    text=>notifyInvestigation({kind:'ability',text}))])
}
