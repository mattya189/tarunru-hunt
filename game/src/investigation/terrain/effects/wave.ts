import { curve } from '../../weather/effect'
export const wave = {
  name:'地脈暴走', hint:'矢印が進行方向。波をガードするか、回避で抜けるか、進路から外れる。', symbol:'≋',
  unlock:20, cost:2, danger:3, color:0xffbe52, warning:1.5,
  stats:(lv:number)=>({interval:curve(lv,16,15,14,12), count:Math.round(curve(lv,1,2,2,3)),
    width:curve(lv,2,2.3,2.7,3), speed:curve(lv,8,9,10.5,12),
    spacing:curve(lv,1.2,1.1,.95,.8), damage:Math.round(curve(lv,20,23,27,32)),
    patterns:lv>=1000?4:lv>=500?3:lv>=100?2:1}),
}

import type { TerrainFrame } from '../context'
import { along, distanceSquared, lateral } from '../geometry'

export function drawWaves(f:TerrainFrame,d:ReturnType<typeof wave.stats>){
  for(let i=0;i<f.zones.length;i++){
    const z=f.zones[i],line=z.lines[0],half=d.width*.5,t=f.age-i*d.spacing, p=f.battle.p
    const travel=z.radial?z.radius:line.length
    const lead=Math.min(travel,Math.max(0,t*d.speed)), tail=Math.max(0,t*d.speed-half*2)
    const color=z.radial?0x87f6ed:0xffc56b
    if(t<0||f.warning){
      if(z.radial){
        f.visual.ring(z.origin.x,z.origin.z,0,z.radius,color,false,true)
        for(let j=0;j<4;j++){
          const a=j*Math.PI/2+z.angle
          f.visual.arrow(z.origin.x,z.origin.z,Math.cos(a),Math.sin(a),z.radius*.8,color)
        }
      }else {
        f.visual.band(line.ax,line.az,line.bx,line.bz,half,color,false)
        for(let j=.8;j<line.length;j+=2.7)f.visual.arrow(line.ax+j*line.dx,line.az+j*line.dz,line.dx,line.dz,1.15,color)
      }
      continue
    }
    const headX=z.radial?z.origin.x:line.ax+line.dx*lead,headZ=z.radial?z.origin.z:line.az+line.dz*lead
    if(tail<travel&&lead>tail){
      const back=Math.max(0,tail-f.dt*d.speed)
      if(t<f.dt)f.sound('shockwave',z.point.set(z.radial?z.origin.x:line.ax,z.origin.y,z.radial?z.origin.z:line.az))
      if(z.radial){
        f.visual.ring(z.origin.x,z.origin.z,tail,lead,color,true)
        const r2=distanceSquared(p.x,p.z,z.origin.x,z.origin.z)
        z.point.copy(z.origin)
        if(f.safe&&!z.spent&&r2>=back*back&&r2<=lead*lead){f.hit(z,d.damage,true);z.spent=true}
      }else{
        f.visual.band(line.ax+tail*line.dx,line.az+tail*line.dz,headX,headZ,half,color,true)
        f.visual.band(headX-.12*line.dx,headZ-.12*line.dz,headX,headZ,half,0xfff3b7,true)
        const at=along(line,p.x,p.z)
        z.point.set(headX,z.origin.y,headZ)
        if(f.safe&&!z.spent&&at>=back&&at<=lead&&Math.abs(lateral(line,p.x,p.z))<=half){f.hit(z,d.damage,true);z.spent=true}
      }
      f.visual.particles(z.point.x,z.point.z,z.radial?lead:half,t%1,color,'float',i)
    }else if(t*d.speed/travel<1.5&&!z.radial){
      f.visual.band(line.ax,line.az,line.bx,line.bz,half*.22,0x846035,false)
    }
  }
}
