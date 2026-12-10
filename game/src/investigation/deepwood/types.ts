import type {Battle} from '../../battle'
import type {Arena} from '../../world'
import type {Scene,Vector3} from 'three'
import type {HitVolume} from '../../flare/combat'
export type WoodKind='flower'|'root'|'predator'
export type Point={x:number;z:number}
export interface WoodContext {
 kind:WoodKind;level:number;unlock:number;b:Battle;arena:Arena;scene:Scene;rng:()=>number;low:boolean
 fits:(p:Point,r:number)=>boolean
 path:(from:Point,to:Point,r?:number)=>boolean
 playerHit:(from:Point,damage:number,label:string)=>void
 enemyHit:(volume:HitVolume,damage:number,label:string)=>number
 cue?:(event:'lock',p:Point)=>void
 say:(text:string)=>void
}
export interface WoodEffect{
 step(dt:number):void
 cancel():void
 dispose():void
 snapshot():Record<string,unknown>
 strike?(damage:number,volume:HitVolume,repeatKey?:object,area?:boolean):number
 shoot?(from:Vector3,to:Vector3,damage:number):boolean
}
export const lerpKnots=(l:number,u:number,v:readonly number[])=>{const n=Math.max(u,Math.min(1000,l)),a=[u,500,750,1000],i=n<=500?0:n<=750?1:2;return v[i]+(v[i+1]-v[i])*(n-a[i])/(a[i+1]-a[i])}
