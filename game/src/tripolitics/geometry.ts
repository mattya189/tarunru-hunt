import { Vector3 } from 'three'
import { clamp, wrap } from '../math'
import { moves, vetoRadius, tau, type Move } from './config'

export type Cast = {
  id:Move; origin:Vector3; yaw:number; feet:Vector3[]; seals:Vector3[]; order:number[];
  length:number; time:number; hit:boolean; events:number
}
export type Shape = {x:number;z:number;inner:number;outer:number;yaw:number;arc:number;length:number;width:number}
export type Visit = (x:number,z:number,inner:number,outer:number,yaw:number,arc:number,length:number,width:number)=>void
// Parametric ground footprints. The renderer and hit tests visit exactly the same shapes.
// A warning shows the union of future positions. Live shapes sweep from the previous sample.
export function footprint(c:Cast, t:number, previous:number, visit:Visit) {
  const {id,origin:o,yaw}=c, spec=moves[id], a=t-spec.wind, warning=a<0
  if(a>spec.active && previous>=spec.wind+spec.active)return
  const progress=clamp(a/spec.active,0,1), last=clamp((previous-spec.wind)/spec.active,0,1)
  const ring=(p:Vector3,i:number,r:number,angle=yaw,arc=tau)=>visit(p.x,p.z,i,r,angle,arc,0,0)
  switch(id){
    case 'stomp': case 'march': {
      const count=id==='stomp'?1:3
      for(let i=0;i<count;i++){
        const impact=spec.wind+i*.5
        if(t>=i*.18 && (t<impact || previous<impact+.13))ring(c.feet[c.order[i]],0,count===1?2.8:3.2)
      }break
    }
    case 'seals': for(const p of c.seals)ring(p,0,2.8);break
    case 'wave': ring(o,warning?2.6:2.6+6.2*last,warning?10:3.8+6.2*progress);break
    case 'fans': for(let i=0;i<3;i++)ring(o,1.4,16,yaw+i*tau/3,50*Math.PI/180);break
    case 'veto': ring(o,0,vetoRadius);break
    case 'treaty': ring(o,0,10);break
    case 'spin': {
      const sweep=tau*(progress-last)
      ring(o,2.65,6.5,yaw+tau*last+sweep/2,warning?tau:Math.min(tau,.16+sweep));break
    }
    case 'beam': case 'rush': {
      const front=id==='beam'?24:warning?c.length+1.15:c.length*progress+1.15
      const back=id==='rush'&&!warning?Math.max(0,c.length*last-1.15):0
      visit(o.x+back*Math.sin(yaw),o.z+back*Math.cos(yaw),0,0,yaw,0,front-back,id==='rush'?3.4:2.4);break
    }
    case 'orbs': {
      const from=2.8+9*spec.active*last,to=2.8+9*spec.active*progress
      for(let i=0;i<12;i++){
        const angle=yaw+i*tau/12,dx=Math.sin(angle),dz=Math.cos(angle)
        if(warning)visit(o.x+dx*2.8,o.z+dz*2.8,0,.38,angle,tau,0,0)
        else visit(o.x+dx*(from-.34),o.z+dz*(from-.34),0,0,angle,0,to-from+.68,.68)
      }break
    }
  }
}
export function contains(x:number,z:number,cx:number,cz:number,i:number,r:number,yaw:number,arc:number,length:number,width:number) {
  const dx=x-cx,dz=z-cz
  if(length){const s=Math.sin(yaw),c=Math.cos(yaw),along=dx*s+dz*c
    return along>=0 && along<=length && Math.abs(dx*c-dz*s)<=width/2}
  const d=dx*dx+dz*dz
  return d>=i*i && d<=r*r && (arc>=tau || Math.abs(wrap(Math.atan2(dx,dz)-yaw))<=arc/2)
}
export function struck(c:Cast,x:number,z:number,t:number,prev:number){
  const m=moves[c.id]
  if(t<m.wind||prev>=m.wind+m.active)return false
  if(c.id==='march'||c.id==='stomp'){
    for(let i=0;i<(c.id==='march'?3:1);i++){
      const at=m.wind+i*.5,p=c.feet[c.order[i]]
      if(t>=at && prev<at+.13 && Math.hypot(x-p.x,z-p.z)<=(c.id==='march'?3.2:2.8))return true
    }return false
  }
  let hit=false
  footprint(c,t,prev,(...shape)=>{hit ||= contains(x,z,...shape)})
  return hit
}
