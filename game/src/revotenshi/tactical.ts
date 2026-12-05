import { Vector3 } from 'three'
import { clamp, flatDistance, wrap, yawTo } from '../math'

export type RevotenshiAttack='beam'|'spin'|'tornado'
type Read={boss:Vector3;player:Vector3;yaw:number;state:string;guarding:boolean}
type Dodge={at:number;kind:'back'|'side';side:number}

/** Adapt from visible movement and recent dodges. Aim freezes before impact. */
export class RevotenshiTactics {
  private previous=new Vector3()
  private readonly velocity=new Vector3()
  private readonly toward=new Vector3()
  private readonly target=new Vector3()
  private readonly dodges:Dodge[]=[]
  private sampled=false
  private last?:RevotenshiAttack
  private previousMove?:RevotenshiAttack
  private guardTrend=0
  private orbitSide=1

  reset() {
    this.sampled=false;this.velocity.set(0,0,0);this.dodges.length=0
    this.guardTrend=0;this.orbitSide=1;this.last=this.previousMove=undefined
  }
  observe(dt:number,read:Read,now:number) {
    if(this.sampled && dt>0) {
      this.target.copy(read.player).sub(this.previous).setY(0).divideScalar(dt).clampLength(0,12)
      this.velocity.lerp(this.target,Math.min(1,dt*9))
    }
    this.previous.copy(read.player);this.sampled=true
    this.guardTrend+=(Number(read.guarding)-this.guardTrend)*Math.min(1,dt*2.1)
    while(this.dodges.length&&this.dodges[0].at<now-6.5)this.dodges.shift()
  }
  dodge(boss:Vector3,player:Vector3,direction:Vector3,now:number) {
    this.toward.copy(player).sub(boss).setY(0).normalize()
    const side=Math.sign(direction.x*this.toward.z-direction.z*this.toward.x)
    const kind=direction.dot(this.toward)>.53?'back':'side'
    this.dodges.push({at:now,kind,side})
    if(this.dodges.length>6)this.dodges.shift()
    if(kind==='side'&&side)this.orbitSide=side
  }
  choose(read:Read,ready:(move:RevotenshiAttack)=>boolean,random=Math.random):RevotenshiAttack|undefined {
    const d=flatDistance(read.boss,read.player), yaw=yawTo(read.boss,read.player)
    const angle=Math.abs(wrap(yaw-read.yaw))
    const radial=this.velocity.x*Math.sin(yaw)+this.velocity.z*Math.cos(yaw)
    const lateral=Math.abs(this.velocity.x*Math.cos(yaw)-this.velocity.z*Math.sin(yaw))
    const back=this.dodges.reduce((n,x)=>n+Number(x.kind==='back'),0)
    const side=this.dodges.length-back
    const committed=['drink','charge','cast','reload','swing','tachi'].includes(read.state)
    const options:[RevotenshiAttack,number,boolean][]=[
      ['spin',5+side*.90+lateral*.35+(d<3?5:0)+(radial<-.5?2:0),d<=4.55 && angle<.86],
      ['beam',4+back*1.8+Math.max(0,radial)*.45+(committed?6:0)-lateral*.85-this.guardTrend*1.8,d>=3.8&&d<=12&&angle<.52],
      ['tornado',4+side*1.15+lateral*.75+this.guardTrend*2.2+(radial>1.5?1.6:0),d>=2.6&&d<=9&&angle<.62],
    ]
    let highest=-Infinity,choice:RevotenshiAttack|undefined
    for(const [move,score,eligible] of options) {
      if(!eligible||!ready(move))continue
      const value=score-(move===this.last?3.3:0)-(move===this.previousMove?.75:0)+random()*.85
      if(value>highest){highest=value;choice=move}
    }
    return choice
  }
  used(move:RevotenshiAttack) { this.previousMove=this.last;this.last=move }
  aim(read:Read,move:RevotenshiAttack) {
    const lead=move==='tornado'?.32:move==='beam'?.23:.12
    const amount=['drink','charge','reload'].includes(read.state)?0:lead
    this.target.copy(read.player).addScaledVector(this.velocity,amount)
    this.target.sub(read.player).clampLength(0,move==='tornado'?1.7:1.1).add(read.player)
    return yawTo(read.boss,this.target)
  }
  approachYaw(read:Read,blocked:(x:number,z:number)=>boolean,createRoom=false) {
    const y=yawTo(read.boss,read.player),dist=flatDistance(read.boss,read.player)
    if(createRoom&&dist<4.6){
      for(const yaw of [y+this.orbitSide*2.32,y-this.orbitSide*2.32,y+Math.PI]){
        if(!blocked(read.boss.x+Math.sin(yaw)*1.35,read.boss.z+Math.cos(yaw)*1.35))return yaw
      }
    }
    if(dist<2.3)return undefined
    const offset=dist>8?.12:.34
    for(const yaw of [y+offset*this.orbitSide,y-offset*this.orbitSide,y]){
      if(!blocked(read.boss.x+Math.sin(yaw)*1.35,read.boss.z+Math.cos(yaw)*1.35))return yaw
    }
  }
}
