import { curve } from '../../weather/effect'
export const fracture = {
  name:'地殻崩壊', hint:'光が走る方向を見て、亀裂と直角に抜ける。爆発は回避無敵で抜けられる。', symbol:'ϟ',
  unlock:20, cost:2, danger:3, color:0xff822f, warning:1.8,
  stats:(lv:number)=>({interval:curve(lv,16,15,14,12), count:Math.round(curve(lv,2,2,3,4)),
    length:curve(lv,6,8,10,12), width:curve(lv,1.5,1.8,2.1,2.5), damage:Math.round(curve(lv,22,25,30,35)), spacing:.5}),
}

import type { TerrainFrame, Zone } from '../context'
import { contains, segment } from '../geometry'

export function carve(z:Zone,length:number,branch:boolean){
  const {x,z:depth}=z.origin,dx=Math.cos(z.angle),dz=Math.sin(z.angle)
  z.lines=[]
  let ax=x-dx*length/2,az=depth-dz*length/2
  for(let i=1;i<=4;i++){
    const u=(i/4-.5)*length, jog=i%2===1?.14*length:0
    const bx=x+dx*u+dz*jog,bz=depth+dz*u-dx*jog
    z.lines.push(segment(ax,az,bx,bz))
    ax=bx;az=bz
  }
  if(branch){
    const fork=z.lines[1]
    z.lines.push(segment(fork.bx,fork.bz,x+dx*length*.25+dz*length*.29,depth+dz*length*.25-dx*length*.29))
  }
}

export function drawFracture(f:TerrainFrame,d:ReturnType<typeof fracture.stats>,base:number){
  for(let i=0;i<f.zones.length;i++){
    const z=f.zones[i], t=f.age-i*d.spacing
    for(let j=0;j<z.lines.length;j++){
      const line=z.lines[j], fire=(j===4?2:j)*.15, hot=t>=fire&&t<fire+.16
      const color=hot?0xffed9d:f.warning?(f.warningProgress>.58?0xffa342:0xb34d28):t<fire?0xd06438:0x7b3730
      const half=d.width*.5*Math.min(1,z.radius/base)
      f.visual.band(line.ax,line.az,line.bx,line.bz,half,color,hot||f.warning&&f.warningProgress>.47)
      if(f.warning||t<fire){
        f.visual.arrow(line.ax,line.az,line.dx,line.dz,Math.min(1.2,line.length),0xffdf9f)
      }
      if(hot){
        if(t-f.dt<fire)f.sound('earth-slam',z.point.set(line.bx,z.origin.y,line.bz))
        if(f.safe&&!z.spent&&contains(line,f.battle.p.x,f.battle.p.z,half)){
          z.point.set(line.bx,z.origin.y,line.bz)
          f.hit(z,d.damage);z.spent=true
        }
      }
      if(t>=fire&&t<fire+.43){
        f.visual.particles(line.bx,line.bz,half*1.55,(t-fire)/.43,0xc66b40,'burst',i+j)
      }
    }
  }
}
