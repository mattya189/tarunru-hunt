import { curve } from '../../weather/effect'
export const gravity = {
  name:'重力異常', hint:'紫の輪は歩きを遅くする。青白い輪は外向きに押す。回避距離は変わらない。', symbol:'◎',
  unlock:20, cost:2, danger:3, color:0xba7cff, warning:2,
  stats:(lv:number)=>({interval:curve(lv,20,19,17,15), count:Math.round(curve(lv,1,2,2,3)),
    radius:curve(lv,3,3.6,4.4,5), duration:curve(lv,8,9,10,12),
    slow:curve(lv,.20,.25,.32,.40), speed:curve(lv,.8,1,1.25,1.5), reverse:lv>=500}),
}

import type { TerrainFrame } from '../context'
import type { Vector3 } from 'three'

export function drawGravity(f:TerrainFrame,d:ReturnType<typeof gravity.stats>,motion:Vector3){
  for(let i=0;i<f.zones.length;i++){
    const z=f.zones[i], reverse=z.direction<0, travel=z.radius*.35
    const color=reverse?0x91dfff:gravity.color,dx=Math.cos(z.angle),dz=Math.sin(z.angle)
    const offset=f.warning?0:Math.sin(f.age*d.speed/Math.max(.2,travel))*travel
    z.point.set(z.origin.x+dx*offset,z.origin.y,z.origin.z+dz*offset)
    const {x,z:pz}=z.point
    f.visual.ring(x,pz,z.radius*.87,z.radius,color, !f.warning||f.warningProgress>.55,f.warning)
    for(let k=1;k<=3;k++){
      const radius=z.radius*(.19*k+(f.warning?0:(f.age*.32)% .19))
      f.visual.ring(x,pz,0,radius,color,false,reverse)
    }
    f.visual.arrow(x,pz,dx,dz,Math.min(1.7,z.radius),0xffffff)
    if(!f.warning){
      f.visual.particles(x,pz,z.radius*.78,f.age,color,reverse?'float':'restore',i)
      const p=f.battle.p, lx=p.x-x,lz=p.z-pz, distance=Math.hypot(lx,lz)
      if(f.safe&&reverse&&distance>.02&&distance<z.radius){
        motion.set(lx/distance,0,lz/distance)
        f.battle.weatherDrift(motion,Math.min(1.05,.30+d.slow*1.4)*f.dt)
      }
    }
  }
}
