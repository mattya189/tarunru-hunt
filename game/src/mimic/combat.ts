import { Vector3, type Group, type Object3D } from 'three'
import { greatsword, type WeaponData } from '../config'
import type { HitVolume } from '../flare/combat'
import { clamp, flatDistance, forward, wrap, yawTo } from '../math'
import type { MonsterModel } from '../monster-model'
import { meganeColors, meganePoison, type MeganeColor, type MeganeModels } from './meganesama'

export const mimicColor = 0x9be6d7
export const mimicGuardWindow = 1
export const mimicMaxPoints = 30
export const mimicVolley = 5
export const mimicCooldown = 8
export const mimicCastDuration = .24
export const mimicCharge = {
  partialTime:.35, fullTime:.77, autoReleaseTime:1.55, partialPower:1.55, fullPower:2.8,
}
const bite = {windup:.18,active:.16,recovery:.28,damage:42,lunge:2.4}
export const mimicWeapon: WeaponData = {
  ...greatsword, name:'ミミック', walk:6.15,
  swings:[bite,{...bite,damage:47},{...bite,windup:.28,recovery:.38,damage:60}],
  charge:{windup:.22,active:.18,recovery:.48,damage:54,lunge:3.6},
}

export function biteVolume(origin:Vector3,yaw:number): HitVolume {
  return (part,radius)=>{
    const angle=Math.max(0,Math.abs(wrap(yawTo(origin,part)-yaw))-.64)
    const distance=flatDistance(part,origin)
    const along=distance*Math.cos(angle)
    const edge=Math.hypot(distance*Math.sin(angle),along-clamp(along,0,2))
    return (edge**2+(Math.max(0,Math.abs(part.y-origin.y)-.85))**2)/radius**2
  }
}

export type MeganeShot = {
  color:MeganeColor
  model:Object3D
  target:MonsterModel
  age:number
  previous:Vector3
}

export class MimicCombat {
  points=0
  used=0
  readyAt=0
  private colorIndex=0
  private guardAt=-Infinity
  readonly origin=new Vector3()
  readonly shots:MeganeShot[]=[]
  readonly poison=new Map<MonsterModel,{next:number; remaining:number}>()

  constructor(private readonly models:MeganeModels,private readonly root:Group) {}

  get nextColor() { return meganeColors[this.colorIndex] }
  remainingInVolley(time:number) { return this.cooldown(time)>0 ? 0 : mimicVolley-this.used }
  cooldown(time:number) { return Math.max(0,this.readyAt-time) }
  canSummon(time:number) { return this.points>0 && this.cooldown(time)===0 }

  clear() {
    for(const shot of this.shots) shot.model.removeFromParent()
    this.shots.length=0
    this.poison.clear()
  }
  reset() {
    this.clear()
    this.points=this.used=this.readyAt=this.colorIndex=0
    this.guardAt=-Infinity
  }

  raiseGuard(time:number) { this.guardAt=time }

  parry(time:number,roll=Math.random()) {
    if(time-this.guardAt>mimicGuardWindow) return 0
    this.guardAt=-Infinity
    const award=roll<.4 ? 1 : roll<.8 ? 2 : 3
    const gained=Math.min(award,mimicMaxPoints-this.points)
    this.points+=gained
    return gained
  }

  summon(time:number,position:Vector3,yaw:number,target:MonsterModel) {
    if(!this.canSummon(time)) return
    const color=this.nextColor
    this.colorIndex=(this.colorIndex+1)%meganeColors.length
    this.points--
    this.used++
    if(this.used===mimicVolley) {
      this.used=0
      this.readyAt=time+mimicCooldown
    }
    const model=this.models[color].clone()
    model.position.copy(position).addScaledVector(forward(yaw,this.origin),.55)
    model.position.y+=1.02
    model.rotation.y=yaw+Math.PI
    model.scale.setScalar(.60)
    this.shots.push({color,model,target,age:0,previous:new Vector3()})
    this.root.add(model)
    return {position:model.position,color}
  }

  poisonTarget(target:MonsterModel,time:number) {
    const effect=this.poison.get(target)
    if(effect) effect.remaining=meganePoison.ticks
    else this.poison.set(target,{next:time+meganePoison.interval,remaining:meganePoison.ticks})
  }
}
