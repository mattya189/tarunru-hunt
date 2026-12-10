import { fracture } from './effects/fracture'
import { gravity } from './effects/gravity'
import { sink } from './effects/sink'
import { crystal } from './effects/crystal'
import { shrink } from './effects/shrink'
import { wave } from './effects/wave'
import type { FieldId } from '../../fields'

export const terrain = {fracture,gravity,sink,crystal,shrink,wave}
export type TerrainKind=keyof typeof terrain
export const terrainKinds=Object.keys(terrain) as TerrainKind[]
export const terrainId=(kind:TerrainKind)=>'field-terrain-'+kind
export const terrainKind=(id:string)=>terrainKinds.find(k=>id===terrainId(k))
export const TERRAIN_VERSION='field-stage8b-1'
export const terrainFields = {
  FIELD_001:{minimum:.55,lane:24}, FIELD_002:{minimum:.72,lane:17},
  FIELD_003:{minimum:.70,lane:16}, FIELD_004:{minimum:.68,lane:18},
  FIELD_005:{minimum:.60,lane:23}, FIELD_006:{minimum:.55,lane:25},
  FIELD_007:{minimum:.55,lane:25}, FIELD_008:{minimum:1,lane:13},
  FIELD_009:{minimum:.66,lane:17},
} satisfies Partial<Record<FieldId,{minimum:number;lane:number}>>
export const terrainFieldIds=Object.keys(terrainFields) as FieldId[]

export function terrainGeometry(id:FieldId,radius:number){return terrainFields[id as keyof typeof terrainFields]??{minimum:Math.max(.6,Math.min(1,14/radius)),lane:Math.max(6,Math.min(25,radius*.7))}}
