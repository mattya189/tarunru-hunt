import { curve } from '../../weather/effect'
export const crystal = {
  name:'結晶隆起', hint:'突進や一部の弾を結晶で受けられる。近くで割ると敵に爆発が届く。', symbol:'◇',
  unlock:20, cost:2, danger:2, color:0x83f8f2, warning:1.5,
  stats:(lv:number)=>({interval:18, count:Math.round(curve(lv,2,2,3,4)), radius:curve(lv,.8,.95,1.1,1.3),
    height:curve(lv,2.5,2.9,3.5,4), hp:Math.round(curve(lv,120,145,180,220)), duration:20,
    damage:Math.round(curve(lv,15,18,22,25)), burstRadius:3, burstDamage:60}),
}

import type { TerrainFrame } from '../context'

export function drawCrystal(f:TerrainFrame,d:ReturnType<typeof crystal.stats>,dissolve=false){
  for(let i=0;i<f.zones.length;i++){
    const z=f.zones[i],{x,z:pz}=z.point
    const yaw=z.angle, radius=z.radius, broken=f.time-z.brokenAt
    if(z.hp<=0&&!f.warning){
      if(broken<.64){
        f.visual.ring(x,pz,0,Math.max(.02,d.burstRadius*Math.min(1,broken*4)),0x90ffe1,false,true)
        f.visual.particles(x,pz,d.burstRadius,broken/.64,0x8df2e3,'burst',i)
      }
      continue
    }
    if(f.warning){
      f.visual.ring(x,pz,radius*.82,radius,0x99f8ee,true,true)
      f.visual.ring(x,pz,0,radius*f.warningProgress,0xe2fffb,false)
      continue
    }
    const growth=dissolve?Math.max(.01,1-f.age/.9):Math.min(1,.08+f.age*4.6)
    const h=d.height*growth, integrity=z.hp/d.hp
    f.visual.stone(x,pz,h*.42,radius,h*.58,0x46bfb5,yaw,.17)
    f.visual.stone(x,pz,h*.41,radius*.64,h*.57,0x9dfff1,yaw+.9,-.24)
    f.visual.stone(x+radius*.32,pz,h*.28,radius*.49,h*.43,0x38a3a8,yaw+1.5,.41)
    f.visual.ring(x,pz,radius*.86,radius,0xabfff5,true,true)
    for(let j=0;j<Math.ceil(5*(1-integrity));j++){
      const a=j*2.39996+yaw, dx=Math.cos(a),dz=Math.sin(a)
      f.visual.line(x+dx*radius*.56,pz+dz*radius*.56,x+dx*radius*.63,pz+dz*radius*.56,0xf4fffc,h*.8,h*.5)
    }
    if(f.age<.36||dissolve)f.visual.particles(x,pz,radius*1.5,f.age/.6,0x82efea,dissolve?'restore':'burst',i)
  }
}
