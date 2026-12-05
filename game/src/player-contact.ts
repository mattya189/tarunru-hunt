import { Triangle, Vector3 } from 'three'
import { pointSegmentSquared } from './math'

type ContactScore=(center:Vector3,radius:number)=>number
export type ContactVolume=ContactScore & { graze?:ContactScore }
export type StrikeDistance=((center:Vector3)=>number) & { graze?:ContactScore }

export const meleeContactPadding=(radius:number)=>Math.min(.32,.12+radius*.12)
const shotContactPadding=(radius:number)=>Math.min(.14,.05+radius*.07)

export function withContactAssist(score:ContactScore,kind:'melee'|'shot'):ContactVolume {
  const padding=kind==='melee'?meleeContactPadding:shotContactPadding
  return Object.assign(score,{graze:(center:Vector3,radius:number)=>score(center,radius+padding(radius))})
}

const triangle=new Triangle()
const closest=new Vector3()
const normal=new Vector3()
function pointTriangleSquared(point:Vector3,a:Vector3,b:Vector3,c:Vector3) {
  triangle.set(a,b,c)
  if(triangle.getNormal(normal).lengthSq()===0) {
    return Math.min(pointSegmentSquared(point,a,b),pointSegmentSquared(point,b,c),pointSegmentSquared(point,c,a))
  }
  return triangle.closestPointToPoint(point,closest).distanceToSquared(point)
}

export function sweptBladeDistanceSquared(point:Vector3,a:Vector3,b:Vector3,previousA:Vector3,previousB:Vector3,
  continuous:boolean,radius:number,margin:number) {
  // Never bridge swing resets, teleports, or other discontinuous poses.
  const sweep=continuous&&a.distanceToSquared(previousA)<=1.25**2&&b.distanceToSquared(previousB)<=3.2**2
  const low=sweep?Math.min(a.y,b.y,previousA.y,previousB.y):Math.min(a.y,b.y)
  const high=sweep?Math.max(a.y,b.y,previousA.y,previousB.y):Math.max(a.y,b.y)
  const verticalReach=radius+Math.min(.10,margin)
  if(point.y<low-verticalReach||point.y>high+verticalReach) return Infinity
  if(!sweep) return pointSegmentSquared(point,a,b)

  const reach=radius+margin
  if(point.x<Math.min(a.x,b.x,previousA.x,previousB.x)-reach||
    point.x>Math.max(a.x,b.x,previousA.x,previousB.x)+reach||
    point.z<Math.min(a.z,b.z,previousA.z,previousB.z)-reach||
    point.z>Math.max(a.z,b.z,previousA.z,previousB.z)+reach) return Infinity
  // The two poses and the tip path are only edges of the swept surface.
  return Math.min(pointTriangleSquared(point,previousA,previousB,b),pointTriangleSquared(point,previousA,b,a))
}

type Part={center:Vector3;config:{radius:number;multiplier:number;stagger:number;bone:string;name:string}}
const grazeScores=new WeakMap<Part,number>()
export function assistedContactScore(part:Part) { return grazeScores.get(part) }

export function normalDamageGraze<P extends Part>(part:P,score:number) {
  // A near-surface contact is ordinary damage, never a weak-point break/topple bonus.
  const proxy={...part,config:{...part.config,name:'かすり',bone:'',
    multiplier:Math.min(1,part.config.multiplier),stagger:Math.min(.75,part.config.stagger)}}
  grazeScores.set(proxy,1+score)
  return proxy
}

export function findPlayerHurtbox<P extends Part>(parts:readonly P[],scale:number,distance:StrikeDistance,
  volume:ContactVolume|undefined,enabled:(part:P)=>boolean) {
  let best:P|undefined, bestScore=Infinity
  const assist=volume?volume.graze:distance.graze
  let graze:P|undefined, grazeScore=1
  for(const part of parts) {
    if(!enabled(part)) continue
    const radius=part.config.radius*scale+.18
    const contact=volume?volume(part.center,radius):distance(part.center)/(radius*radius)
    const score=contact-(volume?0:(part.config.multiplier-1)*.32)
    if(contact<=1&&score<bestScore) { best=part; bestScore=score }
    if(best||!assist) continue
    const near=assist(part.center,radius)
    if(near<=grazeScore) { graze=part; grazeScore=near }
  }
  if(best||!graze) return best

  return normalDamageGraze(graze,grazeScore)
}
