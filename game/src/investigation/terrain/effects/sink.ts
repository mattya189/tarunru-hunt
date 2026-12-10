import { curve } from '../../weather/effect'
export const sink = {
  name:'地盤沈下', hint:'ひびの外へ。陥没に残ると歩きが遅くなるが、回避でそのまま脱出できる。', symbol:'▧',
  unlock:20, cost:2, danger:3, color:0xe2a46a, warning:2.5,
  stats:(lv:number)=>({interval:curve(lv,22,20,19,18), count:Math.round(curve(lv,1,2,2,3)),
    radius:curve(lv,3,3.5,4.1,4.5), damage:Math.round(curve(lv,20,23,27,30)),
    duration:curve(lv,10,11,13,15), slow:.30, dot:Math.round(curve(lv,2,2,3,4))}),
}

import type { TerrainFrame, Zone } from '../context'
import { distanceSquared } from '../geometry'

export function drawSink(f:TerrainFrame,d:ReturnType<typeof sink.stats>,restoring:boolean){
  let contact:Zone|undefined
  for(let i=0;i<f.zones.length;i++){
    const z=f.zones[i],{x,z:pz}=z.point
    const fade=restoring?Math.max(.04,1-f.age/.9):1
    const radius=z.radius*fade
    const near=distanceSquared(x,pz,f.battle.p.x,f.battle.p.z)<=z.radius*z.radius
    if(!restoring&&!f.warning&&f.safe&&near)contact=z
    if(f.warning){
      const growing=Math.max(.14,f.warningProgress)*radius
      f.visual.ring(x,pz,radius*.91,radius,0xffcd90,true,true)
      f.visual.ring(x,pz,growing*.74,growing,0xcf8050,false)
      for(let j=0;j<7;j++){
        const a=j*2.39996+z.angle, dx=Math.cos(a),dz=Math.sin(a)
        f.visual.line(x,pz,x+dx*growing*.61,pz+dz*growing*.61,0xffc291)
        f.visual.line(x+dx*growing*.61,pz+dz*growing*.61,x+dx*growing*.91-dz*growing*.14,pz+dz*growing*.91+dx*growing*.14,0xffc291)
      }
    }else{
      // Opaque-looking concentric shale tones depict a depression without moving
      // the arena floor or imposing an invisible ledge on the movement solver.
      f.visual.ring(x,pz,0,radius*.65,0x382419,true)
      f.visual.ring(x,pz,radius*.65,radius*.93,0x84583e,true)
      f.visual.ring(x,pz,radius*.93,radius,restoring?0xf8c94f:0xe89a54,true)
      if(f.age<.65||restoring)f.visual.particles(x,pz,radius,f.age/.7,0xdbab77,restoring?'restore':'burst',i)
    }
  }
  f.contact(contact,d.dot)
}
