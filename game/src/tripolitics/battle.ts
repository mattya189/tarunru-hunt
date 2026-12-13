import { Vector3 } from 'three'
import { Battle } from '../battle'
import { clamp, wrap, yawTo } from '../math'
import { colors, faces, moves, matchup, vetoRadius, tau, type Move } from './config'
import { struck, type Cast } from './geometry'
import { TreatyRig } from './rig'
import { TreatyEffects } from './visuals'

const ids=Object.keys(moves) as Move[]
const dist=(a:Vector3,b:Vector3)=>Math.hypot(a.x-b.x,a.z-b.z)
const angleDir=(a:number,v:Vector3)=>v.set(Math.sin(a),0,Math.cos(a))
const shout=['tri-peace','tri-hawk','tri-neutral'] as const
export class TripoliticsBattle extends Battle {
  readonly visuals=new TreatyEffects()
  private rig=new TreatyRig(this.monster,(x,z)=>this.arena.height(x,z))
  face=0
  cast?:Cast
  private next=1.05
  private changeAt=15
  private seat=0
  private turnFrom=0
  private changeStart=-10
  private usedTreaty=false
  private clearingSpace=false
  private lastPlayer=new Vector3()
  private motion=new Vector3()
  private sampled=false
  private underTime=0
  private lastVeto=-10
  private retreatBias=0
  private startRange=0
  private lastMiss?:Move
  private history:Move[]=[]
  private lastHit=-5
  private strideSound=0
  private sparkAt=0
  private travel=new Vector3()
  private v=new Vector3()
  private previousPhase=1
  private pulseAt=0
  private pending?:Move
  private get phase(){const h=this.bossHp/this.monster.data.hp;return h<=.30?3:h<=.60?2:1}
  override get lockTarget(){
    if(!this.lock || !this.monster.parts.length || dist(this.p,this.m)>6.8)return this.m
    let best=this.monster.parts[0],score=Infinity
    for(const part of this.monster.parts){
      if(part.config.name!=='巨爪'&&part.config.name!=='足首')continue
      const d=dist(part.center,this.p)
      if(d<score){best=part;score=d}
    }
    return best.center
  }
  override get cameraFlightHeight(){return 1.35}
  override get statusNotice(){return this.outcome?'':faces[this.face]+'の顔 · '+['均衡外交','外交危機','均衡崩壊'][this.phase-1]}
  protected override rangedBossDamage(damage:number){
    const id=this.pursued.flare?'flare':this.pursued.naganotama?'naganotama':this.pursued.prankster?'prankster':this.pursued.sniper?'sniper':
      this.pursued.reaper?'reaper':this.pursued.mimic?'mimic':this.pursued.tachi?'tachi':'greatsword'
    return Math.round(damage*matchup[id])
  }
  protected override canInterruptBoss(){return false}
  protected override onBossHit(_ranged:boolean,damage:number){if(damage>=40)this.lastHit=this.elapsed}
  override reset(){
    this.rig?.reset()
    this.sampled=false;this.motion?.set(0,0,0);this.underTime=0;this.lastVeto=-10;this.lastMiss=undefined;this.retreatBias=this.startRange=0
    super.reset()
    this.cast=this.pending=undefined;this.face=this.seat=this.turnFrom=0
    this.usedTreaty=this.clearingSpace=false;this.history=[];this.next=1.05;this.changeAt=15
    this.changeStart=-10;this.lastHit=-5;this.strideSound=this.sparkAt=0;this.previousPhase=1;this.pulseAt=0
    if(this.visuals){this.visuals.clear();this.visuals.root.visible=true}
  }
  override setSceneModelsVisible(visible:boolean){super.setSceneModelsVisible(visible);this.visuals.root.visible=visible&&!this.outcome}
  override update(...args:Parameters<Battle['update']>){super.update(...args);if(this.outcome)this.visuals.root.visible=false}
  protected override animateBossDefeat(dt:number){this.rig.pose(dt,this.elapsed+this.outcomeTime,this.face,this.bossYaw,this.seat,undefined,3,0,clamp(this.outcomeTime/.9,0,1))}
  private switchFace(face:number){
    this.turnFrom=this.seat;this.face=face;this.changeStart=this.elapsed
    this.changeAt=this.elapsed+(this.phase===1?15:10)
    this.fx.sound('tri-turn',this.m,this.phase===1?.75:1)
    this.callout='議長交代 · '+faces[face];this.setBoss('turn')
  }
  // Observe actual displacement only. No input reads or steering after commitment.
  private observe(dt:number){
    if(this.sampled && dt>0){
      this.v.subVectors(this.p,this.lastPlayer).setY(0).multiplyScalar(1/dt).clampLength(0,8)
      this.motion.lerp(this.v,1-Math.exp(-dt*4))
    }
    this.sampled=true
    this.lastPlayer.copy(this.p)
    this.underTime=clamp(this.underTime+dt*(dist(this.m,this.p)<2.65?1:-2),0,3)
  }
  private plan(id:Move):Cast{
    const feet=[0,1,2].map(i=>this.rig.foot(i))
    const order=[0,1,2].sort((a,b)=>dist(feet[a],this.p)-dist(feet[b],this.p))
    const aim=yawTo(this.m,this.p)
    const lateral=this.motion.x*Math.cos(aim)-this.motion.z*Math.sin(aim)
    const lead=Math.atan2(lateral*.26,Math.max(5,dist(this.p,this.m)))
    const yaw=aim+(id==='fans'?Math.sign(lateral||1)*.27:
      id==='beam'||id==='rush'||id==='orbs'?lead:0)
    const seals=[this.p.clone()]
    if(id==='seals')for(const sign of [-1,1]){
      const p=this.p.clone().addScaledVector(angleDir(yaw+sign*1.08,this.v),5.8)
      this.arena.resolve(p,.1);seals.push(p)
    }
    let length=13.8
    if(id==='rush')for(let d=.35;d<=length;d+=.35){
      if(this.arena.blocksGround(this.m.x+Math.sin(yaw)*d,this.m.z+Math.cos(yaw)*d,1.1)){length=d-.35;break}
    }
    return {id,origin:this.m.clone(),yaw,order,feet,seals,length,time:0,hit:false,events:0}
  }
  // A wall can leave an otherwise fair tell with no exit. Admit a cast only if a
  // standing hunter has a collision-free walking path after a 0.22 s reaction.
  private escapable(c:Cast){
    const m=moves[c.id],dt=.08
    for(let j=-1;j<20;j++){
      const a=c.yaw+j*tau/20,dx=Math.sin(a)*5.35,dz=Math.cos(a)*5.35
      let x=this.p.x,z=this.p.z,ok=true
      for(let t=dt;t<m.wind+m.active+dt;t+=dt){
        if(j>=0 && t>.22){
          const nx=x+dx*dt,nz=z+dz*dt
          if(!this.arena.blocksGround(nx,nz,.46) && Math.hypot(nx-this.m.x,nz-this.m.z)>1.09){x=nx;z=nz}
        }
        if(struck(c,x,z,t,t-dt)){ok=false;break}
      }
      if(ok)return true
    }
    return false
  }
  private begin(id:Move){
    const c=this.plan(id)
    if((id==='rush'&&c.length<12)||!this.escapable(c))return false
    this.startRange=dist(this.p,c.origin)
    this.cast=c
    this.history.push(id);if(this.history.length>3)this.history.shift()
    if(id==='veto'){this.lastVeto=this.elapsed;this.underTime=0}
    if(id==='treaty')this.usedTreaty=true
    this.callout=moves[id].label;this.setBoss('windup')
    if(id==='veto')this.fx.sound('tri-armor',this.m,.8)
    this.fx.sound(id==='stomp'||id==='march'?'tri-armor':id==='treaty'?'tri-collapse':'tri-charge',this.m)
    return true
  }
  private decide(dt:number){
    const phase=this.phase,d=dist(this.p,this.m),aim=yawTo(this.m,this.p)
    if(this.elapsed-this.changeStart<1.22){
      const u=clamp((this.elapsed-this.changeStart)/1.22,0,1)
      const delta=(this.face-(Math.round(this.turnFrom)%3)+3)%3
      this.seat=this.turnFrom+(delta===2?-1:1)*u*u*(3-2*u);return
    }
    this.seat=this.face
    if(this.elapsed>=this.next){
      if(phase===3&&!this.usedTreaty){
        if(this.begin('treaty')){this.clearingSpace=false;return}
        this.clearingSpace=true;this.next=this.elapsed+.22
      }
      else if(this.underTime>=.58 && d<2.65 && this.elapsed-this.lastVeto>=4.6 && this.begin('veto')){
        this.pending=undefined;return
      }
      else if(this.pending){const id=this.pending;this.pending=undefined;if(this.begin(id))return}
      else if(this.elapsed>=this.changeAt){this.switchFace((this.face+1)%3);return}
      const radial=this.motion.x*Math.sin(aim)+this.motion.z*Math.cos(aim)
      const circling=Math.abs(this.motion.x*Math.cos(aim)-this.motion.z*Math.sin(aim))>2.2
      const retreat=radial>1.6 || (Math.abs(radial)<1 && this.retreatBias>.42)
      const closing=radial< -1.6 || (Math.abs(radial)<1 && this.retreatBias< -.42)
      let footGap=Infinity
      for(let i=0;i<3;i++)footGap=Math.min(footGap,dist(this.rig.foot(i),this.p))
      const near=footGap<3.15,mid=d<=14
      const weights:Record<Move,number>={veto:0,
        stomp:near?(footGap<2?1.8:1):0,march:footGap<3.7?(circling?2:1.2):0,
        wave:d<10&&d>2.5?(closing?1:1.5):0,seals:d<15?(this.motion.length()<1?1.65:1.1):0,
        rush:d>4&&d<17?(retreat?2.2:1.45):0,beam:d>6&&d<24?(circling?1:1.65):0,
        fans:phase>=2&&d>1.4&&d<16?(retreat?2:1.5):0,spin:d>2.5&&d<7?(circling||closing?2.25:1.5):0,
        orbs:phase>=2&&mid&&d>2.65?(circling?1.75:1):0,treaty:0}
      const candidates=ids.filter(id=>weights[id]>0 && (phase===3||moves[id].face<0||moves[id].face===this.face)
        && !(this.history.at(-1)===id&&this.history.at(-2)===id))
        .map(id=>({id,score:weights[id]*(this.history.at(-1)===id ? .35 : 1)*(this.lastMiss===id ? .48 : 1)*(.52+Math.random())}))
        .sort((a,b)=>b.score-a.score)
      for(const {id} of candidates){
        if(this.clearingSpace)break
        const f=moves[id].face
        if(f>=0&&f!==this.face){this.pending=id;this.switchFace(f);return}
        if(this.begin(id))return
      }
      this.next=this.elapsed+.22
    }
    if(d>4.4||this.clearingSpace){
      const heading=this.clearingSpace?Math.atan2(-this.m.x,-this.m.z):aim
      this.bossYaw+=clamp(wrap(heading-this.bossYaw),-1.6*dt,1.6*dt)
      angleDir(this.bossYaw,this.travel)
      if(this.arena.blocksGround(this.m.x+this.travel.x,this.m.z+this.travel.z,1))
        angleDir(this.bossYaw+(this.m.x*this.travel.z-this.m.z*this.travel.x>0?-1:1)*.95,this.travel)
      this.moveEntity(this.m,this.travel,dt*this.monster.data.speed,1,this.p,.55)
      this.setBoss('approach')
      if(this.elapsed>=this.strideSound){this.fx.sound('tri-step',this.m,.53);this.strideSound=this.elapsed+.48}
    }else this.setBoss('idle')
  }
  private impact(c:Cast,i:number){
    const stomp=c.id==='stomp'||c.id==='march',heavy=c.id==='treaty'
    const color=colors[moves[c.id].face<0?this.face:moves[c.id].face]
    const points=stomp?[c.feet[c.order[i]]]:c.id==='seals'?c.seals:[this.m]
    for(const p of points){
      this.v.copy(p);this.v.y=this.arena.height(p.x,p.z)
      this.visuals.impact(this.v,color,heavy||i===2,this.fx.limit)
      this.fx.ring(this.v,.3,heavy?10:c.id==='veto'?vetoRadius:stomp?2.8:2,.46,color,.46)
      this.fx.burst(this.v,color,heavy,heavy?2:1)
    }
    const cue=c.id==='veto'?'tri-stomp':stomp?'tri-stomp':heavy?'tri-blast':c.id==='beam'?'tri-beam':c.id==='spin'?'tri-turn':c.id==='rush'?'tri-rush':c.id==='seals'?'tri-blast':shout[this.face]
    this.fx.sound(cue,points[0],i===2||heavy?1:.83)
    if(c.id==='orbs'||c.id==='fans')for(let k=0;k<3;k++)if(k!==this.face)this.fx.sound(shout[k],c.feet[k],.6)
    this.fx.shake=Math.max(this.fx.shake,(heavy?.62:stomp?.24:.14)*Math.max(.12,1-dist(this.p,points[0])/23))
  }
  protected override updateBoss(dt:number){
    if(this.outcome)return
    this.observe(dt)
    if(this.phase>this.previousPhase){
      this.changeAt=Math.min(this.changeAt,Math.max(0,this.changeStart)+10)
      this.previousPhase=this.phase
    }
    let c=this.cast
    if(!c){this.decide(dt);c=this.cast}
    if(c){
      const spec=moves[c.id],prev=c.time;c.time+=dt
      if(c.time>=spec.wind){
        if(prev<spec.wind)this.setBoss('attack')
        const progress=clamp((c.time-spec.wind)/spec.active,0,1)
        if(c.id==='rush'){
          this.m.copy(c.origin).addScaledVector(angleDir(c.yaw,this.travel),c.length*progress)
          this.m.y=this.arena.height(this.m.x,this.m.z)
        }
        const count=c.id==='march'?3:1
        while(c.events<count && c.time>=spec.wind+c.events*.5)this.impact(c,c.events++)
        if(!c.hit&&struck(c,this.p.x,this.p.z,c.time,prev)){
          c.hit=this.damagePlayer({damage:spec.damage,knockdown:c.id==='treaty',fixedImpact:true},this.m,1)
        }
        if(prev<spec.wind+spec.active&&c.time>=spec.wind+spec.active){
          // Learn whether the player exits outward or cuts in during the tell.
          const escape=dist(this.p,c.origin)-this.startRange
          this.retreatBias=this.retreatBias*.64+.36*clamp(escape/2,-1,1)
          this.setBoss('recovery')
          if(c.id==='beam'||c.id==='seals')this.fx.sound('tri-armor',this.m,.58)
          if(c.id==='treaty'){this.callout='機能停止';this.fx.sound('tri-stop',this.m)}
          if(c.id==='rush')this.visuals.impact(this.m,colors[1],true,this.fx.limit)
        }
      }
      if(this.elapsed>this.sparkAt){
        this.sparkAt=this.elapsed+(this.fx.limit<12?.18:.09)
        if(c.time<spec.wind && !['stomp','march','rush'].includes(c.id)){
          const a=c.time*11;this.v.copy(c.origin);this.v.y+=4.6
          this.travel.copy(this.v);this.travel.x+=Math.cos(a)*2.4;this.travel.z+=Math.sin(a)*2.4
          this.fx.mote(this.travel,this.v,colors[this.face],.23,.85)
        }else if(c.id==='rush'&&this.bossState==='attack')this.fx.trickDust(this.m,0xb89a72,1.8)
      }
      if(c.time>=spec.wind+spec.active+spec.rest){
        this.lastMiss=c.hit?undefined:c.id
        this.cast=undefined;this.next=this.elapsed+.19*(this.phase===1?1:this.phase===2?.9:.82)
        this.callout='';this.setBoss('idle')
      }
    }
    if(this.phase===3&&this.elapsed>this.pulseAt && c?.id!=='treaty'){
      this.pulseAt=this.elapsed+1.36+.21*Math.sin(this.elapsed*4)
      this.fx.sound('tri-pulse',this.m,.4)
      const a=this.elapsed*2,core=this.monster.parts[1].center
      this.v.copy(core);this.v.x+=Math.sin(a)*1.7;this.v.z+=Math.cos(a)*1.7;this.v.y+=.65
      this.fx.mote(core,this.v,colors[this.face],.32,.68)
    }
    this.monster.root.rotation.y=this.bossYaw
    this.rig.pose(dt,this.elapsed,this.face,c?.yaw??yawTo(this.m,this.p),this.seat,c,this.phase,Math.max(0,1-(this.elapsed-this.lastHit)*5))
    this.visuals.update(c,this.face,dt,this.fx.limit)
  }
}
