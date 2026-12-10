import { curve } from '../../weather/effect'
export const shrink = {
  name:'領域縮小', hint:'点線が次の境界。敵の予告も見ながら、早めに点線の内側へ。', symbol:'⬡',
  unlock:20, cost:2, danger:4, color:0xff5bac, warning:5,
  stats:(lv:number)=>({final:curve(lv,.80,.70,.62,.55), dot:Math.round(curve(lv,3,4,5,6)), duration:3}),
}

import { Vector3 } from 'three'
import type { Arena } from '../../../world'
import type { TerrainFrame, Zone } from '../context'

const smooth=(t:number)=>t*t*(3-2*t)
export class ShrinkingArena {
  private step=0
  private started=-Infinity
  private forecast=false
  private from:number
  private to:number
  radius:number
  readonly square:boolean
  private readonly guide=new Vector3()
  constructor(private readonly arena:Arena,readonly limit:number,readonly final:number,private readonly center:Zone){
    this.radius=this.from=this.to=arena.radius
    this.square=arena.data.boundary==='square'
  }
  get stage(){return this.step}
  distance(x:number,z:number){return this.square?Math.max(Math.abs(x),Math.abs(z)):Math.hypot(x,z)}
  destination(p:Vector3,body:number){
    const r=this.radius-body-1.8
    if(this.step===0||this.distance(p.x,p.z)<=r)return undefined
    const ratio=Math.max(0,r-3)/Math.max(.1,this.distance(p.x,p.z))
    for(let i=0;i<7;i++){
      const a=(i===0?0:Math.ceil(i/2)*(i%2?1:-1))*Math.PI/10
      const x=(p.x*Math.cos(a)-p.z*Math.sin(a))*ratio
      const z=(p.x*Math.sin(a)+p.z*Math.cos(a))*ratio
      if(!this.arena.blocksGround(x,z,body+.5))return this.guide.set(x,this.arena.height(x,z),z)
    }
    return undefined
  }
  draw(f:TerrainFrame,d:ReturnType<typeof shrink.stats>,clock:number,notify:(text:string)=>void,major:boolean){
    const at=this.limit*(this.step+1)/4, safe=this.arena.radius
    if(this.step<3&&clock+shrink.warning>=at&&!this.forecast){
      this.forecast=true
      notify('領域縮小 · '+(this.step+1)+'段階目の点線へ')
    }
    if(this.step<3&&this.forecast&&clock>=at&&!major){
      this.step++;this.forecast=false
      this.from=this.radius;this.to=safe*(1-(1-this.final)*this.step/3)
      this.started=f.time
      notify('領域縮小 · '+this.step+' / 3')
      f.sound('air-pressure',this.center.point)
    }
    const progress=Math.min(1,(f.time-this.started)/d.duration)
    this.radius=this.from+(this.to-this.from)*smooth(progress)
    if(this.forecast)f.visual.ring(0,0,0,safe*(1-(1-this.final)*(this.step+1)/3),0xffbfde,false,true,0,this.square)
    if(this.step){
      f.visual.ring(0,0,this.radius,this.radius,0xfa6dac,false,false,1.05,this.square)
      f.visual.ring(0,0,this.radius,Math.min(safe,this.radius+.78),0xe45f94,true,false,0,this.square)
    }
    const p=f.battle.p,outside=this.distance(p.x,p.z)>this.radius
    f.contact(f.safe&&outside?this.center:undefined,d.dot)
    if(outside){
      const ratio=this.radius/Math.max(.1,this.distance(p.x,p.z))
      f.visual.particles(p.x*ratio,p.z*ratio,2,f.time,0xf988ba,'float')
    }
  }
}
