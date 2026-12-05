import { Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { Battle } from '../battle'
import { pouVoice } from '../dos-pou/voice'
import { clamp, flatDistance, forward, pointSegmentSquared, yawTo } from '../math'
import { GroundWarning } from '../raven/visuals'
import { templePouDamage } from './temple-paper-config'

export const supportMoves={
  charge:{label:'四輪突進',hint:'帯の横へ',windup:.85,active:.72,length:10.3,radius:1.22},
  arc:{label:'車輪放電',hint:'円の外へ',windup:.92,active:.16,length:0,radius:3.15},
  shot:{label:'直投げ電撃球',hint:'射線の横へ',windup:1.05,active:1,length:13,radius:.88},
} as const
type Move=keyof typeof supportMoves
type Run={id:Move;at:number;origin:Vector3;yaw:number;distance:number;hit:boolean;released:boolean}
const cyan=0x86ecff

// The two reinforcements are individual Dos Pou machines, not full escort squads.
export class TemplePouSupport extends Battle {
  readonly effects=new Group()
  private readonly mark=new GroundWarning(this.arena.height)
  private readonly ball=new Mesh(new SphereGeometry(.34,12,8),new MeshBasicMaterial({color:cyan,toneMapped:false}))
  private readonly dir=new Vector3()
  private readonly from=new Vector3()
  private readonly point=new Vector3()
  private readonly pointOnGround=new Vector3()
  private run?:Run
  private nextAt=0
  private last?:Move
  private defeatSpoken=false

  constructor(...args:ConstructorParameters<typeof Battle>) {
    super(...args)
    this.effects.add(this.mark.mesh,this.ball)
    this.reset()
  }
  override reset() {
    super.reset()
    this.run=this.last=undefined;this.nextAt=0;this.defeatSpoken=false
    this.mark?.hide()
    if(this.ball)this.ball.visible=false
  }
  arrive(now:number,spot:Vector3,towards:Vector3) {
    this.m.copy(spot)
    this.bossYaw=yawTo(this.m,towards)
    this.monster.root.rotation.y=this.bossYaw
    this.nextAt=now+1.25
    this.monster.posePou('signal',0,0,now,0,0)
    this.fx.sound(pouVoice.intro,this.m,.78)
  }
  ready(now:number,player:Vector3) {
    return !this.outcome&&!this.run&&now>=this.nextAt&&flatDistance(this.m,player)<10.1
  }
  protected override canInterruptBoss() { return false }
  protected override afterOpponentStep() {
    if(!this.outcome)return
    this.mark.hide()
    this.ball.visible=false
    if(this.outcome==='victory'&&!this.defeatSpoken){
      this.defeatSpoken=true
      this.fx.sound(pouVoice.defeat,this.m)
    }
  }
  protected override animateBossDefeat(dt:number) {
    this.monster.posePou('defeat',Math.min(1,this.outcomeTime/.95),dt,this.elapsed+this.outcomeTime,0,0)
  }
  private start(id:Move) {
    const spec=supportMoves[id], origin=this.m.clone()
    const distance=id==='charge'?Math.min(spec.length,flatDistance(this.m,this.p)+1.4):spec.length
    this.run={id,at:this.elapsed,origin,yaw:this.bossYaw,distance,hit:false,released:false}
    this.last=id
    this.setBoss('windup')
    this.callout=spec.label+' · '+spec.hint
    this.fx.sound(id==='shot'?pouVoice.charge:pouVoice.quick,this.m,.78)
  }
  protected override updateBoss(dt:number) {
    if(this.outcome) return
    const a=this.run
    if(!a){
      const distance=flatDistance(this.m,this.p)
      this.bossYaw=yawTo(this.m,this.p)
      this.monster.root.rotation.y=this.bossYaw
      if(this.mayStartAttack&&this.ready(this.elapsed,this.p)){
        const id=distance<3.7&&this.last!=='arc'?'arc':distance>5&&this.last!=='shot'?'shot':'charge'
        this.start(id)
        return
      }
      const move=distance>3.6&&this.elapsed>=this.nextAt-6
      const speed=move?3.45:0
      if(move) this.moveEntity(this.m,forward(this.bossYaw,this.dir),dt*speed,this.monster.data.radius,this.p,.44)
      this.monster.posePou(move?'roll':'idle',0,dt,this.elapsed,dt*speed,0)
      return
    }
    const spec=supportMoves[a.id],time=this.elapsed-a.at,active=time-spec.windup,progress=clamp(time/spec.windup,0,1)
    if(active<0){
      if(a.id==='arc') this.mark.sector(a.origin,0,spec.radius,Math.PI,progress,0,cyan)
      else this.mark.lane(a.origin,a.yaw,a.distance,spec.radius*2,progress,cyan)
      this.monster.posePou(a.id==='shot'?'wind':'brace',progress,dt,this.elapsed,0,0)
      return
    }
    if(!a.released){
      a.released=true
      this.mark.hide();this.setBoss('attack')
      this.fx.sound(a.id==='charge'?'beast-rush':a.id==='arc'?'shockwave':'beam-release',this.m,.74)
      if(a.id==='arc')this.fx.ring(a.origin,.3,spec.radius,.29,cyan)
    }
    if(active<=spec.active+dt){
      const bearing=forward(a.yaw,this.dir)
      const speed=a.distance/spec.active
      if(a.id==='charge'){
        this.from.copy(this.m)
        this.moveEntity(this.m,bearing,speed*dt,this.monster.data.radius,this.p,0)
        this.monster.posePou('roll',0,dt,this.elapsed,speed*dt,0)
        if(!a.hit&&this.distanceFromPath(this.from,this.m)<spec.radius**2) this.hit(a,this.from)
      }else if(a.id==='shot'){
        this.from.copy(a.origin).addScaledVector(bearing,speed*Math.max(active-dt,0))
        this.point.copy(a.origin).addScaledVector(bearing,Math.min(active*speed,a.distance))
        this.ball.visible=!a.hit
        this.ball.position.copy(this.point)
        this.ball.position.y=this.arena.height(this.point.x,this.point.z)+.80
        this.monster.posePou('throw',clamp(active/spec.active,0,1),dt,this.elapsed,0,0)
        if(!a.hit&&this.distanceFromPath(this.from,this.point)<spec.radius**2) this.hit(a,this.from)
      }else{
        this.monster.posePou('slam',clamp(active/spec.active,0,1),dt,this.elapsed,0,0)
        if(!a.hit&&flatDistance(a.origin,this.p)<spec.radius) this.hit(a,a.origin)
      }
      return
    }
    this.run=undefined
    this.ball.visible=false
    this.nextAt=this.elapsed+6.3
    this.setBoss('recovery')
    this.callout='再充電'
  }
  private distanceFromPath(a:Vector3,b:Vector3) {
    this.pointOnGround.set(this.p.x,a.y,this.p.z)
    return pointSegmentSquared(this.pointOnGround,a,b)
  }
  private hit(run:Run,source:Vector3) {
    run.hit=this.damagePlayer({damage:templePouDamage,knockdown:false,fixedImpact:true,
      lightReaction:{stun:.20,immunity:.65}},source,1,1,undefined,supportMoves[run.id].label)
  }
}
