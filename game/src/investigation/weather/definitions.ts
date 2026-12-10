import {redMoon} from './effects/red-moon'
import {thunder} from './effects/thunder'
import {fog} from './effects/fog'
import {frost} from './effects/frost'
import {rain} from './effects/rain'
import {gale} from './effects/gale'
import {heat} from './effects/heat'
import {meteors} from './effects/meteors'
import type {FieldId} from '../../fields'
import {historicalInvestigationFields} from '../../fields'

const effects={'red-moon':redMoon,thunder,fog,frost,rain,gale,heat,meteors}
export type WeatherKind=keyof typeof effects
export const weatherKinds=Object.keys(effects) as WeatherKind[]
export const weatherDefinitions=Object.fromEntries(weatherKinds.map(k=>[k,effects[k](20)])) as Record<WeatherKind,ReturnType<typeof redMoon>>
export const WEATHER_TARGET='monster001'
export const WEATHER_FIELDS=[...historicalInvestigationFields] as FieldId[]
export const WEATHER_CATALOG_VERSION='weather-stage8a-2'
export const WEATHER_PARTICLE_BUDGET=[24,52,88] as const
export const MAX_WEATHER_ZONES=5
export const WEATHER_DAMAGE_GAP=.90
export const weatherId=(kind:WeatherKind)=>'field-weather-'+kind
export const weatherKind=(id:string)=>weatherKinds.find(k=>weatherId(k)===id)

export function weatherStats(kind:WeatherKind,level:number,strength:number,preview=false) {
  if(!Number.isSafeInteger(level)||level<1||!Number.isInteger(strength)||strength<1||strength>3)throw new RangeError('Invalid weather level or strength')
  const def=effects[kind](Math.min(1000,level))
  if(level<def.unlock&&!preview)throw new RangeError('Weather has not unlocked')
  // The request fixes the level curves. Existing strength rounds remain useful as an
  // intermediate source of radius/interval variation without exceeding Lv.1000 limits.
  const max=effects[kind](1000), bonus=(strength-1)*.025
  return {...def,radius:Math.min(max.radius,def.radius*(1+bonus)),
    interval:Math.max(max.interval<=def.interval?max.interval:0,def.interval*(1-bonus))}
}
