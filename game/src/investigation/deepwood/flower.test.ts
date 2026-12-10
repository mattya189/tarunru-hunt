/** Run via esbuild (platform=node, format=esm) and node. No browser or save state. */
import {Scene,Vector3} from 'three'
import {createFlower,flowerStats} from './flower'
import type {WoodContext} from './types'
const check=(condition:unknown,msg:string)=>{if(!condition)throw Error(msg)}
const make=(allow=true)=>{
 const p=new Vector3(), scene=new Scene(),hits:number[]=[]
 const c={level:1000,unlock:100,kind:'flower',b:{p},arena:{radius:30,height:()=>0},scene,rng:()=>0,low:true,fits:()=>allow,path:()=>allow,playerHit:(_:unknown,d:number)=>hits.push(d),say:()=>{}} as unknown as WoodContext
 const f=createFlower(c),run=(s:number)=>{for(let i=0;i<Math.round(s*100);i++)f.step(.01)}
 const snap=()=>f.snapshot() as {cycle:number;deferrals:number;skipped:number;phase:string;pruned:number|null;escape:{x:number;z:number};buds:{x:number;z:number;releaseIn:number;dx:number;dz:number;width:number;length:number;pruned:boolean}[]}
 return {f,p,hits,snap,run,scene}
}
check(JSON.stringify(flowerStats(1001,100))===JSON.stringify(flowerStats(1000,100)),'1000 clamp')
for(const [lv,n,w,d] of [[100,2,3.2,12],[500,3,3.8,14],[750,3,4.4,16],[1000,4,5,18]]){const s=flowerStats(lv,100);check(s.count===n&&s.width===w&&s.damage===d,'anchor '+lv)}
{
 const {f,p,run,snap,hits,scene}=make();run(3.01);const a=snap();check(a.buds.length===4,'full layout')
 check(a.buds.every(b=>Math.hypot(b.x-p.x,b.z-p.z)>=2.64&&Math.hypot(b.x-p.x,b.z-p.z)<=10.50),'player-relative origin band at Lv1000')
 check(new Set(a.buds.map(b=>b.dz.toFixed(2))).size>=3,'high-level firing directions genuinely differ')
 const inside=(point:{x:number;z:number},b:typeof a.buds[number])=>{const x=point.x-b.x,z=point.z-b.z,d=x*b.dx+z*b.dz;return d>=0&&d<=b.length&&Math.abs(-x*b.dz+z*b.dx)<=b.width/2}
 check(!a.buds.some(b=>inside(a.escape,b)),'fallback endpoint outside all strips')
 const sidestep={x:a.buds[0].x+5,z:a.buds[0].z+2.8};check(!inside(sidestep,a.buds[0])&&inside(sidestep,a.buds[1]),'late strip cuts across an easy first side-step');for(const b of a.buds){const mid={x:b.x+b.dx*.8,z:b.z+b.dz*.8};check(a.buds.filter(other=>inside(mid,other)).length===1,'each prune opens a distinct path')}
 check(f.strike!(1,()=>1)===1&&snap().pruned===0,'aoe prunes nearest only')
 check(f.strike!(1,()=>0)===0&&snap().buds.filter(b=>b.pruned).length===1,'never prune twice')
 run(8);check(!hits.length,'cut lane stays safe');f.cancel();check(!snap().buds.length,'cancel');f.dispose();check(!scene.children.length,'remove render root');p.set(0,0,0)
}
{
 const {p,run,snap,hits}=make();run(3.01);const a=snap();p.set(a.escape.x,0,a.escape.z);run(8);check(!hits.length,'no-prune escape')
}
{
 const {f,run,snap,hits,p}=make();run(3.01);const b=snap().buds[0],side=snap().buds[1];f.strike!(1,v=>Math.hypot(v.x-side.x,v.z-side.z));p.set(b.x+b.dx*7+b.dz*2,0,b.z+b.dz*7-b.dx*2);run(3.6);check(hits.length===0,'not a stationary full lane');run(1);check(hits.length===1&&hits[0]===18,'front reaches distal end once');run(1);check(hits.length===1,'no repeat')
}
{
 const {f,run,snap}=make();run(3.01);const b=snap().buds[1],a=new Vector3(b.x-4,.72,b.z);check(f.shoot!(a,new Vector3(b.x+1,.72,b.z),1)&&snap().pruned===1,'projectile can deliberately open side lane')
}
{
 const {run,snap}=make(false);run(15);check(snap().cycle===0&&snap().deferrals===2&&snap().skipped===1,'unsafe placement skipped after two short postponements');run(10);check(snap().deferrals===2,'no immediate retry for skipped cycle')
}

// Exercise the newly widened side lobe beyond the old 1.8m half width and the old 8m endpoint.
{const {p,hits,snap,run}=make();run(3.01);const b=snap().buds[0];p.set(b.x+9.6*b.dx+2.25*b.dz,0,b.z+9.6*b.dz-2.25*b.dx);run(5);check(hits[0]===18,'expanded hit geometry matches visible dimensions')}
