// Read the fixed ground projections, allow 220 ms to react, then use normal
// movement. The attack routine still uses the same Controls as the live hunt.
import {struck} from '../src/tripolitics/geometry.ts'
import {moves,tau} from '../src/tripolitics/config.ts'
export function route(b,c,start,speed){
  const end=moves[c.id].wind+moves[c.id].active
  const dt=1/30
  const trial=(dx,dz,length)=>{
    let x=b.p.x,z=b.p.z,remaining=length
    for(let t=start;t<end;t+=dt){
      const d=Math.min(speed*dt,remaining),nx=x+d*dx,nz=z+d*dz
      if(d && (b.field.blocksGround(nx,nz,.44)||Math.hypot(nx-b.m.x,nz-b.m.z)<1.07))return false
      x=nx;z=nz;remaining-=d
      if(struck(c,x,z,t+dt,t)||struck(c,x+.16,z,t+dt,t)||struck(c,x-.16,z,t+dt,t)||
         struck(c,x,z+.16,t+dt,t)||struck(c,x,z-.16,t+dt,t))return false
    }
    return true
  }
  if(trial(0,0,0))return {x:b.p.x,z:b.p.z}
  for(let length=.55;length<=14;length+=.55)for(let i=0;i<32;i++){
    const a=c.yaw+i*tau/32,dx=Math.sin(a),dz=Math.cos(a)
    if(trial(dx,dz,length))return {x:b.p.x+dx*length,z:b.p.z+dz*length}
  }
}
export function walkingPilot(b){
  let previous,goal,lastCheck=-1
  const pilot=()=>{
    const c=b.cast
    if(!c||c.time>=moves[c.id].wind+moves[c.id].active){previous=goal=undefined;return}
    if(c.time<.22)return {x:0,z:0,pause:true}
    if(previous!==c || c.time-lastCheck>.21){
      lastCheck=c.time
      goal=route(b,c,c.time,b.weapon.walk*(b.naganotama?.90:1))
      previous=c
    }
    if(!goal)return {x:0,z:0,pause:true}
    const dx=goal.x-b.p.x,dz=goal.z-b.p.z,d=Math.hypot(dx,dz)
    if(d>.12)return {x:dx/d,z:dz/d,pause:true}
    return {x:0,z:0,pause:!(b.prankster||b.sniper)}
  }
  pilot.remaining=()=>b.cast?moves[b.cast.id].wind+moves[b.cast.id].active+moves[b.cast.id].rest-b.cast.time+.22:b.bossState==='turn'?1:Math.max(0,b.next-b.elapsed)
  return pilot
}
