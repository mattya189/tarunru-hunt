import {spaceFamily} from '../space/catalog'
import type { Registry } from '../quest-generation/anomalies'
import type { Quest } from '../quest-generation/generator'
import { descriptions, notifyInvestigation } from '../ui/presentation'
import { WEATHER_CATALOG_VERSION, WEATHER_FIELDS, WEATHER_TARGET, weatherDefinitions, weatherId, weatherKind, weatherKinds } from './definitions'
import { TERRAIN_VERSION } from '../terrain/definitions'
import { attachWeather } from './runtime'

const entries:Registry['definitions']=weatherKinds.map(kind=>{
  const d=weatherDefinitions[kind]
  return {id:weatherId(kind),kind:'fieldCommon',revision:2,minLevel:d.unlock,cost:d.cost,danger:d.danger,
    fields:WEATHER_FIELDS,monsters:[WEATHER_TARGET],maxTargets:kind==='red-moon'?3:1,
    forbiddenMechanics:['reserved-ground','summons','airborne','armor'],exclusiveWithKinds:['common','monster'],
    dangerFollowsUnlock:true}
})
const priorEntries:Registry['definitions']=weatherKinds.map(kind=>{
  const d=weatherDefinitions[kind]
  return {id:weatherId(kind),kind:'fieldCommon',revision:1,minLevel:d.unlock,cost:d.cost,
    danger:['rain','heat','meteors'].includes(kind)?2:1,fields:['FIELD_001'],monsters:[WEATHER_TARGET],
    maxTargets:1,forbiddenMechanics:['reserved-ground','summons','airborne','armor']}
})
export const previousWeatherRegistry:Registry={version:'weather-stage8a-1',definitions:priorEntries,implemented:new Set(priorEntries.map(a=>a.id+'@1'))}
// Rev. 2 passed the 8 x 9 browser matrix with the certified roster.
export const weatherVerified:readonly string[]=[
  'field-weather-red-moon@2','field-weather-thunder@2','field-weather-fog@2','field-weather-frost@2',
  'field-weather-rain@2','field-weather-gale@2','field-weather-heat@2','field-weather-meteors@2',
]
export const weatherRegistry:Registry={version:WEATHER_CATALOG_VERSION,definitions:entries,implemented:new Set(weatherVerified)}
for(const kind of weatherKinds){
  const d=weatherDefinitions[kind]
  const description={name:d.name,description:d.hint,symbol:d.symbol}
  descriptions.set(weatherId(kind)+'@2',description)
  descriptions.set(weatherId(kind)+'@1',description)
}

export function applyQuestWeather(q:Quest, ports:Pick<Parameters<typeof attachWeather>[0],'arena'|'battle'|'scene'|'sound'>, low:boolean) {
  const fields=q.anomalies.filter(a=>a.kind==='fieldCommon'||a.kind==='fieldSpecific')
  if(fields.length>1)throw Error('フィールド異変は1件まで')
  const a=fields[0],kind=a&&weatherKind(a.id)
  if(!kind)return undefined
  // Earlier private test saves can still be opened. Running them uses the
  // current handler, without rewriting the stored quest or reward snapshot.
  const allowed=weatherRegistry.implemented.has(a.id+'@2')&&
    (a.revision===2&&(q.versions.catalog===weatherRegistry.version||q.versions.catalog===TERRAIN_VERSION||spaceFamily(q.versions.catalog))||a.revision===1&&q.versions.catalog===previousWeatherRegistry.version)
  if(a.targetIndex!==null||a.kind!=='fieldCommon'||!allowed||q.anomalies.some(a=>a.kind==='common'||a.kind==='monster'))
    throw Error('未検証の天候異変')
  const weather=attachWeather({...ports,kind,level:q.difficultyLevel,strength:a.strength,seed:q.seed,targetCount:q.targetCount,
    notify:n=>notifyInvestigation({kind:'field',text:n.text})})
  weather.quality(low)
  return weather
}
