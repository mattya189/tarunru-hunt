import { registeredFieldIds,fieldFor } from '../../fields'
import type { Registry, Anomaly } from '../quest-generation/anomalies'
import {targets} from "../quest-generation/catalog"
import type { Quest } from '../quest-generation/generator'
import { descriptions,notifyInvestigation } from '../ui/presentation'
import { terrainRegistry } from '../terrain/stage5'
import { spaceDefinitions, spaceKinds, spaceKind, spaceId } from './definitions'
import { attachSpace } from './runtime'
import { certified,SPACE_VERSION,WOOD_VERSION,spaceFamily } from './catalog'
import { fieldCertificates } from './certificates'

import {woodCertificates,woodCertified} from '../deepwood/certificates'
import {dedicatedPlugins} from './dedicated'

const spaceEntries:Anomaly[]=spaceKinds.map(k=>{
 const d=spaceDefinitions[k],id=spaceId(k)
 descriptions.set(id+'@1',{name:d.name,description:d.hint,symbol:d.symbol})
 return {id,kind:'fieldCommon',revision:1,minLevel:d.unlock,danger:d.danger,cost:d.cost,maxTargets:1,dangerFollowsUnlock:true,exclusiveWithKinds:['common','monster']}
})
const allEntries=[...terrainRegistry.definitions,...spaceEntries].map(a=>{
 if(a.kind!=='fieldCommon')return a
 const legacy=a.fields, monsters=a.monsters
 const proof=fieldCertificates.filter(c=>c.effect===a.id+'@'+a.revision)
 return {...a,fields:registeredFieldIds.filter(f=>!fieldFor(f).investigation?.disabledCommon?.includes(a.id)&&
    (legacy?.includes(f)||proof.some(c=>c.field===f))),
    monsters:[...new Set([...(monsters??[]),...proof.map(c=>c.monster)])],
    compatible:(field:string,team:readonly string[])=>!!legacy?.some(f=>f===field)&&!!monsters&&team.every(m=>monsters.includes(m))||
      team.length===1&&certified(field,a.id,a.revision,team[0])}
})
export const spaceRegistry:Registry={version:SPACE_VERSION, definitions:allEntries,includeNewFields:true,
 implemented:new Set([...terrainRegistry.implemented,...spaceEntries.filter(a=>fieldCertificates.some(c=>certified(c.field,a.id,a.revision,c.monster))).map(a=>a.id+'@'+a.revision)])}
// Stage 8C remains an independent generator for existing boards. A plugin
// without a signed pair is visible in the catalog but cannot enter the draw.
const woodEntries=dedicatedPlugins.map(({definition:a})=>({...a,
 fields:a.fields.filter(f=>fieldFor(f).investigation?.dedicated?.includes(a.id)),
 compatible:(field:string,team:readonly string[])=>team.length===1&&woodCertified(field,a.id,a.revision,team[0])}))
export const woodRegistry:Registry={version:WOOD_VERSION,includeNewFields:true,definitions:[...spaceRegistry.definitions,...woodEntries],
 implemented:new Set([...spaceRegistry.implemented,...woodEntries.filter(a=>woodCertificates.some(c=>woodCertified(c.field,a.id,a.revision,c.monster))).map(a=>a.id+'@'+a.revision)])}
export function applyQuestSpace(q:Quest,p:Pick<Parameters<typeof attachSpace>[0],'battle'|'scene'|'arena'|'clock'|'sound'>,low:boolean) {
 const fields=q.anomalies.filter(a=>a.kind==='fieldCommon'||a.kind==='fieldSpecific')
 if(fields.length>1)throw Error('フィールド異変は1件まで')
 const a=fields[0],kind=a&&spaceKind(a.id)
 if(!kind){
  const plugin=dedicatedPlugins.find(e=>e.definition.id===a?.id)
  if(!plugin){if(a?.kind==='fieldSpecific')throw Error('未登録のフィールド専用異変');return}
  if(q.versions.catalog!==WOOD_VERSION||q.anomalies.length!==1||a.kind!=='fieldSpecific'||a.revision!==plugin.definition.revision||
    q.fieldId!==p.arena.data.id||!plugin.definition.fields.includes(q.fieldId)||!p.arena.data.investigation?.dedicated?.includes(a.id)||
    a.targetIndex!==null||q.targetCount!==1||q.targetIds.length!==1||q.battleIds.length!==1||
    targets.find(t=>t.id===q.targetIds[0])?.battleId!==q.battleIds[0]||q.battleIds[0]!==p.battle.monster.data.id||
    q.difficultyLevel<plugin.definition.minLevel||!woodCertified(q.fieldId,a.id,a.revision,q.targetIds[0]))throw Error('未検証のフィールド専用異変')
  return plugin.attach(q,p,low)
 }
 if(!spaceFamily(q.versions.catalog)||a.kind!=='fieldCommon'||a.revision!==1||a.targetIndex!==null||q.targetCount!==1||
   q.fieldId!==p.arena.data.id||q.battleIds[0]!==p.battle.monster.data.id||q.difficultyLevel<spaceDefinitions[kind].unlock||
   q.anomalies.length!==1||!certified(q.fieldId,a.id,a.revision,q.targetIds[0]))throw Error('未検証の特殊空間異変')
 const result=attachSpace({...p,kind,level:q.difficultyLevel,strength:a.strength,limit:q.limitSeconds,seed:q.seed,
   notify:text=>notifyInvestigation({kind:'field',text}),gauge:(label,fraction)=>notifyInvestigation({kind:'spaceGauge',label,fraction})})
 result.quality(low);return result
}
