import type { Arena } from '../../world'
import type { RegisteredField } from '../../fields'

/** Optional extensions belong to the field registration, never to the runtime. */
export interface InvestigationFieldOptions {
  questVerified?:boolean
  minSafeArea?:number
  maxSlope?:number
  walkable?:(x:number,z:number,clearance:number)=>boolean
  supportedMonsters?:readonly string[]
  disabledCommon?:readonly string[]
  dedicated?:readonly string[]
  corrections?:Readonly<Record<string,{radius?:number,count?:number}>>
}
export function fieldPolicy(field:RegisteredField):InvestigationFieldOptions {
  return field.investigation??{}
}
export function spaceFits(a:Arena,x:number,z:number,r:number):boolean {
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(r)||r<0)return false
  const f=fieldPolicy(a.data),radius=Math.max(.05,r)
  if(a.edgeDistance(x,z)<radius+.35||a.blocksGround(x,z,radius)||f.walkable?.(x,z,radius)===false)return false
  const h=a.height(x,z)
  if(!Number.isFinite(h))return false
  for(let i=0;i<8;i++){
    const t=i*Math.PI/4,y=a.height(x+radius*Math.cos(t),z+radius*Math.sin(t))
    if(!Number.isFinite(y)||Math.abs(y-h)>radius*(f.maxSlope??.65)+.15)return false
  }
  return true
}
