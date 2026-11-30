import { Vector3 } from 'three'
import { greatsword, type WeaponData } from '../config'
import type { HitVolume } from '../flare/combat'
import { clamp, flatDistance, forward, wrap, yawTo } from '../math'

export type NormalImpact = {
  name:string
  windup:number
  shape:
    | { kind:'arc'; range:number; halfAngle:number }
    | { kind:'line'; range:number; halfWidth:number }
    | { kind:'circle'; radius:number; distance?:number }
}

export const mimicColor = 0x9be6d7
export const mimicGuardWindow = .15
export const mimicFallbackCost = 8
export const mimicCharge = {
  partialTime:.35, fullTime:.77, autoReleaseTime:1.55, partialPower:1.55, fullPower:2.8,
}
const bite = {windup:.18,active:.16,recovery:.28,damage:42,lunge:2.4}
export const mimicWeapon: WeaponData = {
  ...greatsword, name:'ミミック', walk:6.15,
  swings:[bite,{...bite,damage:47},{...bite,windup:.28,recovery:.38,damage:60}],
  charge:{windup:.22,active:.18,recovery:.48,damage:54,lunge:3.6},
}

export const biteShape = {kind:'arc',range:2,halfAngle:.64} as const
const fallback: NormalImpact = {name:'飛び噛み',windup:.23,shape:{...biteShape,range:2.45}}
export const mimicSkill = { moveDuration:.24,distanceRatio:.55 }

export class MimicCombat {
  stored?: NormalImpact & { damage:number }
  cast?: NonNullable<MimicCombat['stored']> & { duration:number; lunges:boolean }
  private guardAt=-Infinity
  spent=false
  readonly origin=new Vector3()
  readonly end=new Vector3()

  reset() {
    this.stored=this.cast=undefined
    this.guardAt=-Infinity
    this.spent=false
  }

  raiseGuard(time:number) { this.guardAt=time }

  capture(impact:NormalImpact,damage:number,time:number) {
    if(time-this.guardAt>mimicGuardWindow) return false
    this.guardAt=-Infinity
    this.stored={...impact,damage:Math.round(clamp(damage*2.5,48,118))}
    return true
  }

  beginReturn() {
    const impact=this.stored
    this.stored=undefined
    const windup=impact ? clamp(impact.windup*.48,.20,.63) : fallback.windup
    this.cast={...fallback,damage:35,...impact,windup,duration:windup+.33,lunges:!impact}
    this.spent=false
  }
}

export function impactVolume(shape:NormalImpact['shape'],origin:Vector3,yaw:number,end:Vector3): HitVolume {
  const heading=forward(yaw,end)
  if(shape.kind==='circle') {
    end.multiplyScalar(shape.distance??0).add(origin)
    return (part,radius)=>{
      const edge=Math.max(0,flatDistance(part,end)-shape.radius)
      return (edge**2+(Math.max(0,Math.abs(part.y-end.y)-1.4))**2)/radius**2
    }
  }
  const x=heading.x, z=heading.z
  end.multiplyScalar(shape.range).add(origin)
  if(shape.kind==='line') return (part,radius)=>{
    const dx=part.x-origin.x, dz=part.z-origin.z
    const along=dx*x+dz*z
    const edge=Math.hypot(along-clamp(along,0,shape.range),Math.max(0,Math.abs(dx*z-dz*x)-shape.halfWidth))
    return (edge**2+(Math.max(0,Math.abs(part.y-origin.y)-1))**2)/radius**2
  }
  return (part,radius)=>{
    const angle=Math.max(0,Math.abs(wrap(yawTo(origin,part)-yaw))-shape.halfAngle)
    const distance=flatDistance(part,origin)
    const along=distance*Math.cos(angle)
    const edge=Math.hypot(distance*Math.sin(angle),along-clamp(along,0,shape.range))
    return (edge**2+(Math.max(0,Math.abs(part.y-origin.y)-.85))**2)/radius**2
  }
}
