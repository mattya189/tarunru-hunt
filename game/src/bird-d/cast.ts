import type { Vector3 } from 'three'
import type { Move } from './config'

export interface Cast {
  id:Move
  origin:Vector3
  target:Vector3
  yaw:number
  length:number
  time:number
  wind:number
  active:number
  travel:number
  ranges:Float32Array
  hits:number
  events:number
  charged:boolean
  counter?:{from:Vector3;yaw:number;at:number}
}
