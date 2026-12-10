import {spaceFamily,certified} from '../space/catalog'
import type { Registry } from '../quest-generation/anomalies'
import type { Quest } from '../quest-generation/generator'
import { descriptions, notifyInvestigation } from '../ui/presentation'
import { WEATHER_TARGET } from '../weather/definitions'
import { weatherRegistry } from '../weather/stage5'
import { TERRAIN_VERSION, terrain, terrainFieldIds, terrainId, terrainKind, terrainKinds } from './definitions'
import { attachTerrain, type TerrainOptions } from './runtime'

const entries:Registry['definitions']=terrainKinds.map(kind=>{
  const d=terrain[kind]
  const id=terrainId(kind)
  descriptions.set(id+'@1',{name:d.name,description:d.hint,symbol:d.symbol})
  return {id,kind:'fieldCommon',revision:1,minLevel:d.unlock,danger:d.danger,cost:d.cost,
    fields:terrainFieldIds.filter(field=>kind!=='shrink'||field!=='FIELD_008'),
    monsters:[WEATHER_TARGET],maxTargets:1,dangerFollowsUnlock:true,
    forbiddenMechanics:['reserved-ground','summons','airborne','armor'],exclusiveWithKinds:['common','monster']}
})
// Enable only combinations certified by the browser battle suite on this branch.
export const terrainVerified:readonly string[]=[
  'field-terrain-fracture@1','field-terrain-gravity@1','field-terrain-sink@1',
  'field-terrain-crystal@1','field-terrain-shrink@1','field-terrain-wave@1',
]
export const terrainRegistry:Registry={
  version:TERRAIN_VERSION,definitions:[...weatherRegistry.definitions,...entries],
  implemented:new Set([...weatherRegistry.implemented,...terrainVerified]),
}

export function applyQuestTerrain(q:Quest,ports:Pick<TerrainOptions,'arena'|'battle'|'scene'|'sound'|'clock'>,low:boolean){
  const fields=q.anomalies.filter(a=>a.kind==='fieldCommon'||a.kind==='fieldSpecific')
  if(fields.length>1)throw Error('フィールド異変は1件まで')
  const item=fields[0],kind=item&&terrainKind(item.id)
  if(!kind)return
  const definition=entries.find(a=>a.id===item.id)
  const extra=spaceFamily(q.versions.catalog) && certified(q.fieldId,item.id,item.revision,q.targetIds[0])
  if((!definition?.fields?.includes(q.fieldId)&&!extra)||q.fieldId!==ports.arena.data.id||q.targetCount!==1||
    (!extra&&q.battleIds[0]!==WEATHER_TARGET)||ports.battle.monster.data.id!==q.battleIds[0]||
    item.kind!=='fieldCommon'||item.targetIndex!==null||(q.versions.catalog!==TERRAIN_VERSION&&!spaceFamily(q.versions.catalog))||
    !terrainRegistry.implemented.has(item.id+'@'+item.revision)||q.anomalies.some(a=>a.kind==='common'||a.kind==='monster')){
    throw Error('未検証の地形異変の組み合わせ')
  }
  const runtime=attachTerrain({...ports,kind,level:q.difficultyLevel,strength:item.strength,seed:q.seed,limit:q.limitSeconds,
    notify:text=>notifyInvestigation({kind:'field',text})})
  runtime.quality(low)
  return runtime
}
