import { Vector3 } from 'three'
import type { Battle } from '../../battle'
import type { TerrainVisuals } from './visuals'
import type { Segment } from './geometry'
export class Zone {
  readonly origin=new Vector3()
  readonly point=new Vector3()
  angle=0
  radius=0
  hp=0
  brokenAt=-Infinity
  spent=false
  direction=0
  radial=false
  lines:Segment[]=[]
}
export interface TerrainFrame {
  battle:Battle
  visual:TerrainVisuals
  time:number
  age:number
  dt:number
  warning:boolean
  warningProgress:number
  safe:boolean
  zones:readonly Zone[]
  hit(zone:Zone,damage:number,guardable?:boolean):boolean
  contact(zone:Zone|undefined,damage:number):void
  sound(cue:'earth-slam'|'crystal'|'shockwave'|'air-pressure',point:Vector3):void
}
