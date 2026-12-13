import { Vector3 } from 'three'
import { flatDistance, yawTo } from '../math'
import { moves, type Move } from './config'

export interface Observation {
  time:number
  p:Vector3
  velocity:Vector3
  casting:boolean
  beam:boolean
  field:boolean
  bomb:boolean
  shots:number
  guard:boolean
  rolling:boolean
  ranged:number
  hurt:number
  edge:boolean
}
export class Brain {
  private queue:Observation[]=[]
  private previous?:Observation
  private guards=0
  private orbit=0
  private rolls=0
  private dodge=new Vector3()
  private history:Move[]=[]
  seen?:Observation
  ready:Partial<Record<Move,number>>={}
  nextSample=0
  sample(s:Observation){
    this.nextSample=s.time+.1-1e-7
    if(this.previous){
      const dt=s.time-this.previous.time
      s.velocity.copy(this.previous.velocity).lerp(s.p.clone().sub(this.previous.p).setY(0).multiplyScalar(1/dt).clampLength(0,9),.46)
    }
    this.previous=s
    this.queue.push(s)
    while(this.queue.length && this.queue[0].time<=s.time-.2+1e-7){
      const prev=this.seen,o=this.seen=this.queue.shift()!
      this.guards=.955*this.guards+Number(o.guard)*.045
      this.orbit=.94*this.orbit+Number(o.edge && o.velocity.lengthSq()>4)*.06
      this.rolls*=.98
      if(o.rolling&&!prev?.rolling){
        this.rolls++
        this.dodge.lerp(o.velocity.clone().normalize(),.45)
      }
    }
  }
  predict(seconds:number){
    const o=this.seen!
    const p=o.p.clone().addScaledVector(o.velocity,.2+seconds)
    if(this.rolls>1.1 && this.dodge.lengthSq()>.36)p.addScaledVector(this.dodge,1.4)
    return p
  }
  start(id:Move,time:number){
    this.ready[id]=time+moves[id].cd
    this.history.push(id)
    if(this.history.length>3)this.history.shift()
  }
  choose(m:Vector3,time:number,awake:boolean,ult:boolean,hp:number,gauge:number,clear:boolean){
    const o=this.seen!,d=flatDistance(m,o.p),a=yawTo(m,o.p)
    const fleeing=o.velocity.x*Math.sin(a)+o.velocity.z*Math.cos(a)>1.25
    const read=this.rolls>1 && this.dodge.lengthSq()>.35
    const far=d>5, pressure=Math.min(1,o.ranged/3), alert=1+Number(awake)*.52+gauge*.002
    const punish=pressure*(1+o.hurt*.16)*alert
    const weights:Record<Move,number>={
      claw:d<=3.6?3.3:0,sweep:d<5.2?2.9:0,
      triple:d<6?1.32+this.guards*5:0,
      fan:d>4&&d<=24&&clear?2.1:0,
      rush:d>5&&d<30&&clear?(1.7+d*.13+Number(fleeing)*4)*alert:0,
      dive:d>3.8&&d<27?1.7+Number(!clear||read||o.bomb)*3:0,
      absorb:pressure?(2.7*punish+Number(o.beam)*3+o.shots):0,
      reflect:pressure&&!o.beam?3.3*punish+o.shots:0,
      hunt:o.casting&&d<=25&&clear?(o.ranged||o.beam?12:far?2:.15)*alert:0,
      purge:o.field||o.bomb?12: o.shots&&d<12?2:0,
      mark:far?1.4+d*.052+Number(read)*3:0,
      ring:d>4&&d<=25?(1.45+this.orbit*9+d*.06)*alert:0,
      bind:far&&d<=20&&clear?1.6+Number(fleeing)*1.85:0,
      echo:d<16&&clear?1.6+this.guards*6+Number(read)*1.4:0,
      ruin:awake&&!ult?8+(1-hp)*5:0,
    }
    let best:Move|undefined,max=0
    for(const id of Object.keys(weights) as Move[]){
      if((this.ready[id]??0)>time||this.history.at(-1)===id)continue
      // Do not cycle two defensive poses back to back and give up pursuit.
      if((id==='absorb'||id==='reflect')&&['absorb','reflect'].includes(this.history.at(-1)??''))continue
      const value=weights[id]*(this.history.includes(id)?.42:1)*(.82+.36*Math.random())
      if(value>max){best=id;max=value}
    }
    return best
  }
}
