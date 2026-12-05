import { Vector3 } from 'three'
import { clamp,flatDistance,pointSegmentSquared } from '../math'
import { tuning } from './config'
export type LeafField={id:number,p:Vector3,r:number,echo:number,reserved:Set<number>,flare:number,safe:boolean,drift:Vector3}
export const shuffled=<T>(items:readonly T[],rng:()=>number)=>{const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export const nearest=(fs:LeafField[],p:Vector3)=>[...fs].sort((a,b)=>flatDistance(a.p,p)-flatDistance(b.p,p))
export function distribute(radius:number,rng:()=>number):LeafField[]{
  // Two staggered rings and one centre patch ensure clearance even at the jungle boundary.
  const phase=rng()*Math.PI*2
  return Array.from({length:10},(_,i)=>{
    const inner=i<4,a=phase+(i===0?0:inner?(i-1)*Math.PI*2/3:(i-4)*Math.PI/3+.38)+(rng()-.5)*.19
    const d=(i===0?.045:inner?.40:.78)*radius+(rng()-.5)*1.35
    return {id:i,p:new Vector3(Math.sin(a)*d,0,Math.cos(a)*d),r:tuning.fieldRadius,echo:0,reserved:new Set(),flare:0,safe:false,drift:new Vector3()}
  })
}
export function bound(p:Vector3,limit:number){const l=Math.hypot(p.x,p.z);if(l>limit)p.multiplyScalar(limit/l);return p}
export type LeafLink={a:LeafField,b:LeafField}
export function linePlan(fs:LeafField[],player:Vector3,count:number,rng:()=>number,radius:number){
  const near=nearest(fs,player)
  const distances=near.map(f=>flatDistance(f.p,player))
  const pairs:{link:LeafLink,rank:number}[]=[]
  for(const [i,a] of near.entries())for(let j=i+1;j<near.length;j++){
    const b=near[j]
    pairs.push({link:{a,b},rank:distances[j]+.55*distances[i]+rng()*1.5})
  }
  pairs.sort((a,b)=>a.rank-b.rank)
  const inward=Math.atan2(-player.x,-player.z)
  let best:LeafLink[]=[],bestScore=Infinity
  // Rate nearby pairs across several escape directions, keeping a clear corridor from the hunter.
  for(const offset of [0,.6,-.6,1.2,-1.2]){
    const x=Math.sin(inward+offset),z=Math.cos(inward+offset)
    const path=Array.from({length:9},(_,i)=>new Vector3(player.x+x*i*.7,0,player.z+z*i*.7))
    if(Math.hypot(path[8].x,path[8].z)>radius-.45)continue
    const candidates=pairs.filter(({link:{a,b}})=>path.every(p=>pointSegmentSquared(p,a.p,b.p)>1.5**2)).slice(0,count)
    const score=candidates.reduce((sum,p)=>sum+p.rank,0)
    if(candidates.length>best.length||candidates.length===best.length&&score<bestScore){
      best=candidates.map(p=>p.link)
      bestScore=score
    }
  }
  return best
}
export function surround(fs:LeafField[],player:Vector3,velocity:Vector3,radius:number,rng:()=>number){
  const spacing=8.25
  const target=bound(player.clone().addScaledVector(velocity,.6),radius-spacing-Math.max(tuning.fieldRadius,...fs.map(f=>f.r))-.45)
  const angle=Math.atan2(player.x-target.x,player.z-target.z)+(rng()-.5)*.48
  // The missing fifth sector is the hunter's outward escape lane.
  return nearest(fs,target).slice(0,4).map((f,i)=>{
    const a=angle+(i+1)*Math.PI*2/5
    return {f,from:f.p.clone(),to:bound(target.clone().add(new Vector3(Math.sin(a)*spacing,0,Math.cos(a)*spacing)),radius-f.r-.4)}
  })
}
export class Grudge{
  value=0;immune=0
  tick(dt:number,inside:boolean){if(!tuning.grudge){this.value=0;return false}
    this.immune=Math.max(0,this.immune-dt)
    if(!this.immune)this.value=clamp(this.value+dt*(inside?15:-20),0,100)
    if(this.value<100)return false
    this.value=0;this.immune=tuning.immune;return true
  }
}
