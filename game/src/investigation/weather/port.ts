import type { HitVolume } from '../../flare/combat'
import type { Vector3 } from 'three'

export interface WeatherPort {
  readonly monsterMultiplier: number
  readonly spaceAttackTempo?:number
  readonly spaceHunterPower?:number
  normalStrike?(volume:HitVolume):void
  normalShot?(from:Vector3,to:Vector3):void
  spaceBreather?():boolean
  walkScale?(position:Vector3):number
  solid?(from:Vector3,to:Vector3,radius:number,actor:'player'|'monster'|'rush'):boolean
  shoot?(from:Vector3,to:Vector3,damage:number):boolean
  strike?(damage:number,volume:HitVolume,repeatKey?:object,area?:boolean):number
  bossDestination?(position:Vector3,radius:number):Vector3|undefined
  step(dt:number, moved:Vector3, walkEnabled:boolean): void
  quality(low:boolean):void
  dispose():void
}
