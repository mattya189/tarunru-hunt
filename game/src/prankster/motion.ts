import { Vector3 } from 'three'
import { clamp, smooth } from '../math'
import { shotMoves, type TrickPose } from './combat'

// Reused pose channels. Release times are shared by the animator and hit detection.
export class TrickMotion {
  move?:TrickPose
  time=0
  blend=0
  draw=0
  kick=0
  lift=0
  bend=0
  twist=0
  bank=0
  stride=0
  load=0
  reach=0
  pack=0
  seat=0
  readonly hand=new Vector3()
  readonly waist=new Vector3(-.32,-.02,.03)
  readonly palm=new Vector3(-.08,.14,.92)

  sample(move:TrickPose|undefined,t:number,q:number,lateral:number,forward:number,side:number,planted:boolean) {
    if(!move) { this.move=undefined; return }
    if(move!==this.move && !(move==='quickRelease' && this.move==='quickDraw') &&
      !(move==='retreat' && this.move==='sidePlant')) this.blend=0
    this.move=move
    this.time=t
    this.draw=this.kick=this.lift=this.bend=this.twist=this.bank=this.stride=this.load=this.reach=this.seat=0
    const between=(start:number,end:number)=>smooth((t-start)/(end-start))
    if(move==='sidePlant') {
      const push=between(0,.07)*(1-between(.20,.36))
      this.bend=.32*Math.sin(Math.PI*clamp(t/.48,0,1))+.14*push
      this.bank=-side*.34*push
      this.twist=side*.43*push
      this.stride=(side||1)*.66*push
      this.load=1-between(.20,.26)
      this.reach=between(.21,.30)*(1-between(planted?.34:.38,.48))
      if(!planted && t>.36) this.bank+=.20*(1-between(.39,.48))
    } else if(move==='quickDraw' || move==='quickRelease') {
      const release=move==='quickRelease'
      const since=t-.12
      this.draw=release?(since<0?1:.14*Math.exp(-22*since)*Math.cos(since*85)):q
      this.kick=release&&since>=0?Math.exp(-10*since):0
      this.twist=-.44*this.draw+.21*this.kick
      this.bend=.21*this.draw+.12*this.kick
      this.load=release?0:Math.sin(Math.PI*clamp(t/.14,0,1))
      this.bank=(q>.92?.023*Math.sin(t*87):0)-.13*this.draw
      this.stride=.18
    } else {
      const def=shotMoves[move]
      let count=0,last=-1
      for(const beat of def.times) if(t+1e-8>=beat) {count++;last=beat}
      const next=def.times[count]
      const since=t-last
      const wind=next!==undefined?smooth((t-(last<0?0:last+.023))/(next-(last<0?0:last+.023))):0
      this.kick=last<0?0:Math.exp(-since*25)*(move==='burst'&&count===3?1.33:1)
      this.draw=wind+(last<0?0:.17*Math.cos(since*89)*Math.exp(-since*27))
      this.load=next===undefined?0:Math.sin(Math.PI*wind)*(count?.40:.83)
      this.bend=.18*wind+.13*this.kick
      this.twist=-.23*wind+.22*this.kick
      this.bank=(count%2?-.11:.13)*(wind+this.kick)
      this.stride=.19*(wind+this.kick)
      if(move==='retreat') {
        this.lift=.39*Math.sin(Math.PI*clamp((t-.07)/.24,0,1))
        this.bend+=.34*(1-between(.06,.11))+.33*between(.27,.32)*(1-between(.32,.42))
        this.seat=.12*between(.07,.13)*(1-between(.26,.37))
        this.stride+=.46*this.lift
        this.load*=.45
      } else if(move==='pass') {
        const unwind=1-between(.02,.23)
        this.twist+=lateral*.84*unwind
        this.bank+=lateral*.37*unwind
        this.bend+=(.36+.1*Math.max(0,-forward))*unwind
        this.stride+=forward*.52*unwind
      } else if(move==='burst') {
        this.twist+=.055*count*(1-between(.32,.45))
        this.stride+=(count%2?.22:-.12)*this.kick
      }
    }
    this.pack=clamp(this.kick*.27-this.lift*.36+this.bend*.15,-.24,.32)
  }
}
