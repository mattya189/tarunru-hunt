import { between } from '../d-virus/config'
import { move,moveList,strain,type MoveId } from './d-virus-config'

/** Exponentially decayed observations, sampled one observation behind combat.
 * No controller, input queue or knowledge of future movement. */
export class InfectedBrain {
  private near=0
  private far=0
  private block=0
  private dodge=0
  private back=0
  private charge=0
  private heal=0
  private lastState=''
  private lastAge=0
  private next=0
  private seen=''
  private age=0
  private distance=0
  private behind=false
  private guarded=false
  private leapReady=0
  private previous?:MoveId
  private last?:MoveId
  private readonly ready=new Map<MoveId,number>()
  private readonly weights=new Float32Array(moveList.length)
  observe(t:number,state:string,age:number,distance:number,behind:boolean,guard:boolean){
    if(t<this.next)return
    this.next=t+.16
    this.near*=.975;this.far*=.975;this.block*=.975;this.dodge*=.975
    this.charge*=.90;this.back*=.87;this.heal*=.85
    if(this.seen!==this.lastState||this.age<this.lastAge){
      if(this.seen==='dodge')this.dodge++
      if(this.seen==='drink')this.heal=1
      if(/^(swing|tachi|trick|tamaArt|cast|skill)$/.test(this.seen)){
        if(this.distance<4)this.near++
        else this.far++
      }
    }
    if(this.guarded)this.block+=.29
    if(this.behind)this.back=1
    if(this.seen==='charge'&&this.age>.65)this.charge=1
    this.lastState=this.seen;this.lastAge=this.age
    this.seen=state;this.age=age;this.distance=distance;this.behind=behind;this.guarded=guard
  }
  get pursue(){return this.heal>.25}
  choose(t:number,distance:number,core:boolean){
    let sum=0
    for(let i=0;i<moveList.length;i++){
      const id=moveList[i],m=move(id)
      let w=0
      if(id!==this.last && t>=(this.ready.get(id)??0)){
        if(m.base==='jump'){
          // Leave a real opening to reload after either leap, even at long range.
          if(t>=this.leapReady && distance>=(this.pursue?3.7:5.5)&&distance<=strain.jumpRange)
            w=((distance>6?3:.6)+this.heal*9+(id==='bound'?Math.min(10,this.far*2):0))
              *(core && distance<=8?.38:1)
        }else if(distance<=m.radius){
          w=id==='double'?1.4+Math.min(7,this.near*1.4):
            id==='echo'?1.45+Math.min(8,this.block*2):
            id==='swell'||id==='wave'?1.3+this.back*8:2.5
        }
      }
      if(id===this.previous)w*=.42
      this.weights[i]=w
      sum+=w
    }
    if(sum<=0)return
    let pick=Math.random()*sum
    for(let i=0;i<moveList.length;i++)if((pick-=this.weights[i])<0)return moveList[i]
  }
  commit(id:MoveId,t:number){
    this.ready.set(id,t+move(id).cd)
    this.previous=this.last;this.last=id
  }
  land(now:number){this.leapReady=now+4.5}
  tempo(){
    const speeds=strain.tempo
    const slow=Math.min(.14,this.dodge*.035),fast=.16*this.charge
    const r=Math.random()
    if(r<.20+fast*.6-slow*.3)return between(speeds.fastest)
    if(r<.55+fast-slow)return between(speeds.fast)
    if(r<.65+fast*.5-slow)return 1
    if(r<.9)return between(speeds.slow)
    return 0 // two speeds fixed at cast start
  }
}
