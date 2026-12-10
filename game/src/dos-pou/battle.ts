import { Group, Line, LineBasicMaterial, BufferGeometry, BufferAttribute, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { Battle, type SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import { clamp, flatDistance, smooth, wrap, yawTo } from '../math'
import type { MonsterModel } from '../monster-model'
import { GroundWarning } from '../raven/visuals'
import { dosPou, earthDosPou, earthPouTuning, pouMoves as moves, attackRange as range, rageAt, topple, type PouMove } from './config'
import type { PouBeat } from './rig'
import { pouVoice, type PouVoice, type PouVoiceOutput } from './voice'

const amber=0xffaa43, blue=0x66e4ff, red=0xff6337
const ringRadius=4.65
// Same four receivers. The middle pass crosses between opposite corners.
const passOrder=[0,1,3,2] as const
const passAt=(stage:number,diagonalEnabled:boolean)=>{
  const i=Math.max(0,stage-1),from=diagonalEnabled?passOrder[i]:i,to=diagonalEnabled?passOrder[i+1]:i+1
  return {from,to,oppositeFrom:(from+2)%4,oppositeTo:(to+2)%4,diagonal:Math.abs(to-from)===2}
}
const diagonalTell=.68
const diagonalSecondBeat=.25
const at=(from:Vector3,yaw:number,d:number)=>new Vector3(from.x+Math.sin(yaw)*d,from.y,from.z+Math.cos(yaw)*d)
const time=(t:number,d:number)=>clamp(t/d,0,1)
type Escort={model:MonsterModel; until:number; meter:number; lastHit:number}
type Lane={from:Vector3;yaw:number;length:number;width:number}
type AttackRun={
  id:PouMove; stage:number; at:number; recovery:number; yaw:number; center:Vector3; base:Vector3;
  actors:number[]; goals:Vector3[]; lanes:Lane[]; hit:Set<string>; lastBall?:Vector3; lastSecondBall?:Vector3;
}
const lane=(a:Vector3,b:Vector3,width:number):Lane=>({from:a.clone(),yaw:yawTo(a,b),length:flatDistance(a,b),width})

export class DosPouBattle extends Battle {
  readonly partnerShadowSize=.49
  onRecordedOpening(available:boolean) { if(available)this.markOpeningSpoken() }
  readonly effects=new Group()
  private escort:Escort[]=[]
  private models:MonsterModel[]=[]
  private run?:AttackRun
  private nextAt=2.9
  private specialAt=14
  private sequence=0
  private rageStart=-10
  private recoil=-10
  private readonly warnings:GroundWarning[]
  private readonly area:GroundWarning
  private readonly receiver:GroundWarning
  private readonly ball=new Mesh(new SphereGeometry(.36,16,12),new MeshBasicMaterial({color:0xdaffff,toneMapped:false}))
  private readonly halo=new Mesh(new SphereGeometry(.62,14,10),new MeshBasicMaterial({color:blue,transparent:true,opacity:.25,depthWrite:false,toneMapped:false}))
  private readonly secondBall?:Mesh
  private readonly arcs:Line<BufferGeometry,LineBasicMaterial>[]
  private rotation=0
  private openingSpoken=false
  private defeatSpoken=false
  private nextVocalDown=0
  private escortReplyAt=Infinity

  constructor(monster:MonsterModel,hunter:Battle['hunter'],field:Battle['field'],fx:ConstructorParameters<typeof Battle>[3],weapon:Battle['weapon'],escorts:MonsterModel[],private readonly voiceOutput?:PouVoiceOutput) {
    super(monster,hunter,field,fx,weapon)
    this.models=[monster,...escorts]
    this.escort=escorts.map(model=>({model,until:0,meter:0,lastHit:-10}))
    const height=(x:number,z:number)=>field.height(x,z)
    this.warnings=Array.from({length:4},()=>new GroundWarning(height))
    this.area=new GroundWarning(height)
    this.receiver=new GroundWarning(height)
    this.arcs=Array.from({length:3},(_,i)=>{
      const geometry=new BufferGeometry()
      geometry.setAttribute('position',new BufferAttribute(new Float32Array(11*3),3))
      const line=new Line(geometry,new LineBasicMaterial({color:i===0?0xebffff:blue,transparent:true,opacity:i===0?.87:.52,toneMapped:false}))
      line.frustumCulled=false
      return line
    })
    this.ball.add(this.halo)
    this.effects.add(this.ball,this.area.mesh,this.receiver.mesh,...this.arcs,...this.warnings.map(w=>w.mesh))
    if(this.dualPass) {
      this.secondBall=new Mesh(this.ball.geometry,new MeshBasicMaterial({color:0xffe495,toneMapped:false}))
      this.secondBall.add(new Mesh(this.halo.geometry,new MeshBasicMaterial({color:0xffa83c,transparent:true,opacity:.3,depthWrite:false,toneMapped:false})))
      this.effects.add(this.secondBall)
    }
    this.reset()
  }

  private get diagonalPass(){return this.monster.data.id===dosPou.id||this.dualPass}
  private get dualPass() { return this.monster.data.id===earthDosPou.id && earthPouTuning.chargeBalls===2 }
  private get tempo() { return this.dualPass?earthPouTuning.attackTempo:1 }
  private get matchupDamage() {
    const scale=earthPouTuning.hunterDamage
    return !this.dualPass?1:this.tachi?scale.tachi:this.naganotama?scale.naganotama:this.sniper?scale.sniper:this.mimic?scale.mimic:this.prankster?scale.prankster:this.reaper?scale.reaper:this.flare?scale.flare:scale.greatsword
  }

  override get sceneModels() { return this.models }
  // Deliberately retain Battle.reticleTargets, which contains the parent only.
  override get statusNotice() { return this.rage?'怒り · 移動速度アップ':'' }
  protected override canInterruptBoss() { return false }

  override reset() {
    super.reset()
    if(!this.escort) return
    this.run=undefined
    this.openingSpoken=this.defeatSpoken=false; this.nextVocalDown=0; this.escortReplyAt=Infinity
    this.sequence=0; this.rotation=0; this.specialAt=14; this.nextAt=2.9; this.rageStart=this.recoil=-10
    this.clearEffects()
    this.escort.forEach((e,i)=>{
      e.until=e.meter=0; e.lastHit=-10
      e.model.root.position.copy(at(this.m,i*Math.PI/2+Math.PI/4,2.35))
      e.model.root.rotation.y=0
      this.arena.resolve(e.model.root.position,e.model.data.radius)
      e.model.posePou('idle',0,0,i*.3,0,0)
    })
  }

  override update(...args:Parameters<Battle['update']>) {
    const was=this.outcome
    super.update(...args)
    if(this.outcome && !was) {
      this.clearEffects()
      if(this.outcome==='victory') this.sayDefeat()
    }
    if(this.outcome==='victory') this.escort.forEach((e,i)=>{
      const p=e.model.root.position
      const yaw=yawTo(this.m,p)+.14*(i-1.5)
      this.drive(e.model,at(p,yaw,10),3.5+Math.min(this.outcomeTime,1)*7,args[0],'roll',0,18)
    })
  }

  markOpeningSpoken(){this.openingSpoken=true}

  private say(cue:PouVoice, model:MonsterModel=this.monster) {
    this.voiceOutput?.(pouVoice[cue],model.root.position)
  }

  private sayDefeat() {
    if(!this.defeatSpoken) { this.defeatSpoken=true; this.say('defeat') }
  }

  protected override afterOpponentStep() {
    if(this.outcome==='victory') { this.clearEffects(); this.sayDefeat() }
  }

  protected override animateBossDefeat(dt:number) {
    this.sayDefeat()
    this.monster.posePou('defeat',time(this.outcomeTime,1.35),dt,this.elapsed+this.outcomeTime,0,0)
  }

  protected override bossPartDamage(_part:MonsterModel['parts'][number],damage:number) {
    const run=this.run
    damage=Math.round(damage*this.matchupDamage)
    if(run?.id!=='shield'||run.stage!==0||!run.actors.every(i=>this.escort[i].until<=this.elapsed)) return damage
    const front=Math.abs(wrap(yawTo(this.m,this.p)-run.yaw))
    return front<=.68?Math.round(damage*.55):damage
  }

  protected override onBossHit() {
    this.recoil=this.elapsed
  }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hitTargets?:Set<object>,_spell?:string,context?:SecondaryStrike) {
    if(this.outcome || (!context?.target && !area && this.findStrike(this.monster,volume))) return 0
    let contacts=0
    for(const [i,e] of this.escort.entries()) {
      if(e.until>this.elapsed || (context?.target && e.model!==context.target) || hitTargets?.has(e.model)) continue
      if(this.elapsed-e.lastHit<.21) continue
      const part=this.findStrike(e.model,volume)
      if(!part) continue
      hitTargets?.add(e.model)
      e.meter+=damage; e.lastHit=this.elapsed; contacts++
      this.fx.burst(part.center,amber,false,.54)
      this.fx.sound('hit-armor',part.center,.60)
      if(e.meter>=topple.threshold) {
        e.meter=0; e.until=this.elapsed+topple.duration
        if(this.elapsed>=this.nextVocalDown) {
          this.nextVocalDown=this.elapsed+3.2
          this.say('escortDefeat',e.model)
          this.escortReplyAt=this.elapsed+1.48
        }
        this.fx.ring(e.model.root.position,.2,1.1,.32,amber)
        const run=this.run
        if(run && run.stage>=0) {
          if(run.id==='ultimate' && run.stage<=3 && this.passNeedsEscort(run,i)) this.breakAttack(run,'パス失敗')
          else if(run.id==='shield' && run.stage===0 && run.actors.includes(i)) this.breakAttack(run,'盾崩し',2.4)
        }
      }
      if(!area) break
    }
    return contacts
  }

  protected override updateBoss(dt:number) {
    if(this.outcome) return
    if(!this.openingSpoken) { this.openingSpoken=true; this.say('intro') }
    if(this.elapsed>=this.escortReplyAt) { this.escortReplyAt=Infinity; this.say('escortDown') }
    const now=rageAt(this.elapsed)
    if(now && !this.rage) {
      this.rageStart=this.elapsed
      this.fx.ring(this.m,.5,3.5,.55,red)
      this.fx.sound('earth-slam',this.m,.72)
    }
    this.rage=now
    const run=this.run
    if(!run) {
      this.patrol(dt)
      if(this.elapsed>=this.nextAt && (flatDistance(this.m,this.p)<7 || this.elapsed>=this.specialAt)) this.choose()
    } else if(run.stage===-1) {
      this.patrol(dt,false)
      if(this.elapsed-run.at>=run.recovery) {
        this.run=undefined
        this.callout=''
        this.nextAt=this.elapsed+.2
        this.setBoss('idle')
      }
    } else if(run.id==='ultimate') this.ultimate(run,dt)
    else this.normal(run,dt)
  }

  private drive(model:MonsterModel,goal:Vector3,speed:number,dt:number,beat:PouBeat,phase:number,turn=dosPou.ai.turnSpeed,face?:Vector3,backing=false) {
    const p=model.root.position, x=p.x,z=p.z,yaw=model.root.rotation.y
    const offset=flatDistance(p,goal)
    const direction=speed>0&&offset>1.25&&beat!=='launch' ? goal : face??goal
    const desired=flatDistance(p,direction)>.06?yawTo(p,direction):yaw
    const delta=wrap(desired-yaw)
    model.root.rotation.y+=clamp(delta,-turn*dt,turn*dt)
    if(offset>.015 && speed>0) {
      const d=Math.min(speed*dt,offset)
      const path=at(p,yawTo(p,goal),1).sub(p)
      const main=model===this.monster
      this.moveEntity(p,path,d,model.data.radius,this.p,main ? .44 : 0)
    }
    if(model===this.monster) this.bossYaw=model.root.rotation.y
    const travel=Math.hypot(p.x-x,p.z-z)*(backing?-1:1)
    model.posePou(beat,phase,dt,this.elapsed+(model===this.monster?0:.8),travel,delta,model===this.monster&&this.rage)
    return {x,z}
  }

  private boss(goal:Vector3,speed:number,dt:number,beat:PouBeat,phase:number,face?:Vector3) {
    this.drive(this.monster,goal,speed,dt,beat,phase,dosPou.ai.turnSpeed,face)
  }

  private down(e:Escort,dt:number) {
    const remaining=e.until-this.elapsed
    if(remaining<=0) return false
    const age=topple.duration-remaining
    this.drive(e.model,e.model.root.position,0,dt,remaining>.62?'topple':'recover',remaining>.62?time(age,.63):1-remaining/.62)
    return true
  }

  private escortMove(i:number,goal:Vector3,dt:number,beat:PouBeat,phase:number,speed=6.6,face?:Vector3) {
    const e=this.escort[i]
    if(!this.down(e,dt)) return this.drive(e.model,goal,speed,dt,beat,phase,10,face)
  }

  private flank(i:number) {
    const f=yawTo(this.m,this.p)
    return this.place(at(this.m,f+(i<2?1:-1)*(i%2===0?.91:2.28),i%2===0?2.15:2.72),.52)
  }

  private patrol(dt:number,move=true) {
    const d=flatDistance(this.m,this.p)
    const age=this.elapsed-this.rageStart
    const hit=this.elapsed-this.recoil
    const recovery=this.run?.stage===-1
    const beat=recovery ? this.run!.recovery>=2.9?'flinch':this.run!.id==='shield'?'slam':'brake' :
      age<.57?'rage':hit<.22?'flinch':d>2.55?'roll':'idle'
    const phase=recovery ? time(this.elapsed-this.run!.at,Math.min(.9,this.run!.recovery)) : age<.57?time(age,.57):time(hit,.22)
    this.boss(this.p,move&&d>2.55?dosPou.speed*(this.rage?dosPou.rage.speed:1):0,dt,beat,phase,this.p)
    for(let i=0;i<4;i++) this.escortMove(i,this.flank(i),dt,'roll',0,5.5)
  }

  private choose() {
    const able=this.escort.map((_,i)=>i).filter(i=>this.escort[i].until<=this.elapsed)
    if(!able.length) { this.nextAt=this.elapsed+.35; return }
    const choices:PouMove[]=this.elapsed>30?['relay','cross','shield','feint']:['relay','cross','shield']
    let id=choices[this.sequence%choices.length]
    if(this.elapsed>=this.specialAt && able.length===4) id='ultimate'
    else {
      if(id==='cross'&&able.length<4) id='relay'
      if((id==='shield'||id==='feint')&&able.length<2) id='relay'
      this.sequence++
    }
    const center=this.p.clone(), yaw=yawTo(this.m,this.p)
    const actors=id==='ultimate'?[0,1,2,3]:able.sort((a,b)=>
      flatDistance(this.escort[a].model.root.position,center)-flatDistance(this.escort[b].model.root.position,center))
    const run:AttackRun={id,stage:0,at:this.elapsed,recovery:0,yaw,center,base:this.m.clone(),actors,goals:[],lanes:[],hit:new Set()}
    this.run=run
    this.callout=moves[id].label
    this.setBoss('windup')
    this.fx.sound(id==='ultimate'?'beam-charge':'air-pressure',this.m,.72)
    if(id==='shield') this.say('charge')
    if(id==='ultimate') {
      this.say('specialOne')
      this.specialAt=this.elapsed+23
      this.rotation=yaw+Math.PI*.25
      return
    }
    if(id==='cross') {
      run.center=this.place(center,4.8)
      run.actors=[0,1,2,3]
      run.goals=run.actors.map(i=>at(run.center,i*Math.PI/2,3.5))
    } else if(id==='shield') {
      run.actors=actors.slice(0,2)
      run.goals=run.actors.map((_,i)=>this.place(at(run.base,yaw+(i===0?-.5:.5),1.4),.5))
    } else if(id==='feint') {
      run.actors=actors.slice(0,2)
      run.goals=run.actors.map((_,i)=>this.place(at(center,yaw+Math.PI+(i===0?-.72:.72),3.65),.53))
    } else {
      run.actors=actors.slice(0,1)
      run.goals=[this.place(at(center,yaw+Math.PI,3.2),.55)]
    }
  }

  private normal(run:AttackRun,dt:number) {
    const t=(this.elapsed-run.at)*this.tempo, {id,stage,yaw,actors,goals}=run
    if(id==='ultimate') return
    const inUse=new Set<number>()
    const move=(j:number,target:Vector3,beat:PouBeat,phase:number,speed:number,face?:Vector3)=>{
      const i=actors[j]; inUse.add(i)
      return this.escortMove(i,target,dt,beat,phase,speed*this.tempo,face)
    }
    if(id==='relay'||id==='cross') {
      const cross=id==='cross', cfg=moves[id]
      const prep=stage===0?cfg.windup:cross ? .69 : .91
      const travel=cross ? .41 : stage===0 ? .44 : .66
      const before=t<prep
      const progress=before?time(t,prep):time(t-prep,travel)
      const pair=cross?(stage===0?[1,3]:[0,2]):stage===0?[0]:[]
      for(let i=0;i<actors.length;i++) {
        if(!pair.includes(i)) {
          if(cross&&stage===0) move(i,goals[i],'signal',progress,8,run.center)
          continue
        }
        if(before) {
          move(i,goals[i],'brace',progress,9.5,run.center)
          const from=this.escort[actors[i]].model.root.position
          const l=lane(from,at(run.center,yawTo(goals[i],run.center),2.8),2*(cross?range.crossRush:range.escortRush))
          this.warn(i,l,progress,amber)
        } else {
          if(!run.lanes[i]) run.lanes[i]=lane(this.escort[actors[i]].model.root.position,at(run.center,yawTo(goals[i],run.center),2.8),1.2)
          const l=run.lanes[i], endpoint=at(l.from,l.yaw,l.length)
          const prev=move(i,at(l.from,l.yaw,l.length*progress),'launch',progress,30,endpoint)
          if(prev) this.rushHit(run,'rush'+stage,prev,this.escort[actors[i]].model.root.position,cross ? range.crossRush : range.escortRush,cfg.damage,cfg.label)
        }
      }
      if(id==='relay'&&stage===1) {
        if(!run.lanes[0]) run.lanes[0]=lane(this.m,this.place(at(run.center,yaw,2.55),dosPou.radius),2*range.bossRush)
        const l=run.lanes[0], goal=at(l.from,l.yaw,l.length)
        if(before) {
          this.boss(this.m,0,dt,'brace',progress,goal)
          this.warn(0,l,progress,red)
        } else {
          const prev=this.drive(this.monster,at(l.from,l.yaw,l.length*progress),26*this.tempo,dt,'launch',progress,12,goal)
          this.rushHit(run,'boss',prev,this.m,range.bossRush,moves.relay.followup,cfg.label)
        }
      } else this.boss(this.m,0,dt,'signal',Math.min(1,t/.65),this.p)
      if(!before && this.bossState==='windup') {
        this.setBoss('attack'); this.hideWarnings()
        if(!cross && stage===0) this.say('basic',this.escort[actors[0]].model)
        else if(id==='relay') this.say('quick')
        for(const j of pair) this.fx.sound('beast-swipe',this.escort[actors[j]].model.root.position,.72)
        if(!pair.length) this.fx.sound('beast-swipe',this.m,.92)
      }
      if(t>=prep+travel) {
        if(stage===0) {
          run.stage=1;run.at=this.elapsed;run.lanes=[]
          this.setBoss('windup')
          this.fx.sound('air-pressure',this.m,.76)
        } else this.recover(run,cfg.recovery)
      }
    } else if(id==='shield') {
      const {windup,damage,recovery,label}=moves.shield
      for(let i=0;i<2;i++) move(i,goals[i],'shield',time(t,.65),8,run.center)
      const p=time(t,windup)
      this.boss(this.m,0,dt,'wind',p,run.center)
      this.area.sector(this.m,yaw,range.shield,1.07,p,0,amber)
      if(t>=windup) {
        const bearing=Math.abs(wrap(yawTo(this.m,this.p)-yaw))
        this.burst(this.m,range.shield,amber)
        if(bearing<=1.07&&flatDistance(this.m,this.p)<range.shield) this.hit(damage,this.m,label)
        this.recover(run,recovery)
      }
    } else {
      const {windup,damage,recovery,label}=moves.feint
      move(0,goals[0],t<.72?'fake':'throw',time(t<.72?t:t-.72,.63),9,goals[1])
      move(1,goals[1],'receive',time(t,windup),9,goals[0])
      this.boss(this.m,0,dt,'signal',time(t,.6),this.p)
      const a=this.escort[actors[0]], b=this.escort[actors[1]]
      if(a.until>this.elapsed || b.until>this.elapsed) { this.recover(run,.95); return }
      const start=this.socket(a.model), receive=this.socket(b.model)
      const turn=t>=.73, z=turn?time(t-.94,.39):0
      const shot=at(run.center,yawTo(receive,run.center),2.3)
      shot.y=receive.y
      const from=t<1.34?start:receive, to=t<1.34?receive:shot
      const point=this.spark(from,to,t<1.34?z:time(t-1.34,.43),.38)
      if(turn && t<1.34) this.warn(0,lane(start,receive,1.03),z,blue)
      if(t>=1.06) this.warn(1,lane(receive,shot,2*range.ball),time(t-1.06,.28),blue)
      if(t>=1.34) {
        this.warnings[0].hide()
        this.ballHit(run,point,'feint',damage,label,receive)
      }
      if(t>=windup+.3) this.recover(run,recovery)
    }
    if(run.stage>=0) for(let i=0;i<4;i++) if(!inUse.has(i)) this.escortMove(i,this.flank(i),dt,'roll',0,5.2)
  }

  private passNeedsEscort(run:AttackRun,index:number) {
    if(run.stage===0)return true
    const pass=passAt(run.stage,this.diagonalPass)
    return index===run.actors[pass.to]||this.dualPass&&index===run.actors[pass.oppositeTo]
  }

  private ultimate(run:AttackRun,dt:number) {
    const cfg=moves.ultimate
    const t=(this.elapsed-run.at)*this.tempo
    const pass=run.stage<4?passAt(run.stage,this.diagonalPass):undefined
    if(pass&&!pass.diagonal) {
      const goal=this.place(this.p.clone(),ringRadius+.57)
      const span=flatDistance(run.center,goal)
      // The formation follows, but a hunter sprinting at a receiver gains ground.
      if(span>.001) run.center.lerp(goal,Math.min(1-Math.exp(-dt*8.5),dt*3.8/span))
      this.arena.resolve(run.center,ringRadius+.57)
    }
    // Clamping the center keeps all four positions inside the playable plaza.
    const yaw=run.stage<4?this.rotation:run.yaw
    const pos=(i:number)=>this.place(at(run.center,yaw+i*Math.PI/2,ringRadius),.6)
    const escorts=run.actors.map(i=>this.escort[i])
    if(pass) {
      const {from:source,to:receiver,oppositeFrom:source2,oppositeTo:receiver2,diagonal}=pass
      if(escorts[source].until>this.elapsed || escorts[receiver].until>this.elapsed ||
        (this.dualPass && (escorts[source2].until>this.elapsed || escorts[receiver2].until>this.elapsed))) {
        this.breakAttack(run,'パス失敗'); return
      }
      // Longer crossing distance must not accelerate the electric balls.
      const flight=cfg.pass*(diagonal?Math.SQRT2:1)
      const tell=diagonal?diagonalTell:0
      const delay=diagonal&&this.dualPass?diagonalSecondBeat:0
      const q=run.stage===0?time(t,cfg.assemble):time(t-tell,flight)
      const q2=run.stage===0?0:time(t-tell-delay,flight)
      const ready=run.stage>0&&t>=tell
      const ready2=ready&&t>=tell+delay
      for(let i=0;i<4;i++) this.escortMove(i,pos(i),dt,
        i===source?(diagonal&&q>=1?'receive':ready?'throw':'brace'):
        this.dualPass&&i===source2?(diagonal&&q>=1?'receive':ready2?'throw':'brace'):
        (i===receiver || this.dualPass && i===receiver2)?'receive':'roll',
        this.dualPass&&(i===source2||i===receiver2)&&run.stage>0?q2:q,(run.stage===0?22:15)*this.tempo,run.center)
      const catchYaw=this.diagonalPass?yaw+Math.PI*(passOrder[3]/2+.24):yaw-Math.PI*.26
      const catchPoint=this.place(at(run.center,catchYaw,ringRadius+1),dosPou.radius)
      this.boss(catchPoint,Math.min(10,dosPou.speed*(this.rage?dosPou.rage.speed:1)+2),dt,'receive',q,run.center)
      const a=this.socket(escorts[source].model), b=this.socket(escorts[receiver].model)
      const marker=escorts[receiver].model.root.position
      this.receiver.sector(marker,0,.95,Math.PI,.55+.4*Math.sin(this.elapsed*18),.62,0x92f0ff)
      // Draw the actual crossing, once when both balls share the same line.
      if(diagonal) {
        for(let i=1;i<this.warnings.length;i++)this.warnings[i].hide()
        this.warn(0,lane(a,b,2*range.ball),.69,blue)
      }else{
        for(let i=0;i<4;i++){
          const passing=(i===source||this.dualPass&&i===source2)&&run.stage>0
          const next=i===source?receiver:this.dualPass&&i===source2?receiver2:(i+1)%4
          this.warn(i,lane(escorts[i].model.root.position,escorts[next].model.root.position,2*range.ball),passing?.69:.05,this.dualPass&&i===source2?amber:blue)
        }
      }
      const spot=this.spark(a,b,run.stage===0?0:q,.75)
      if(ready) this.ballHit(run,spot,'pass',cfg.passDamage,cfg.label+'・電気玉',a)
      if(this.secondBall) {
        const from=this.socket(escorts[source2].model)
        const point=this.secondBall.position.copy(from).lerp(this.socket(escorts[receiver2].model),q2)
        point.y+=Math.sin(Math.PI*q2)*.75
        this.secondBall.visible=true
        if(ready2) {
          if(Math.abs(point.y-this.p.y-1)<range.ball+.11) this.rushHit(run,'pass2',run.lastSecondBall??point,point,range.ball,cfg.passDamage,cfg.label+'・電気玉',from)
          run.lastSecondBall=point.clone()
        }
      }
      if(q>=1&&(!this.dualPass||run.stage===0||q2>=1)) {
        if(run.stage===1) this.say('catch',escorts[receiver].model)
        if(run.stage===3) {
          this.say('specialTwo')
          run.yaw=yaw
          run.base=this.socket(escorts[receiver].model)
          if(this.secondBall) this.secondBall.visible=false
          this.hideWarnings()
          this.callout=cfg.label+' · 円の外へ！'
          this.fx.sound('beam-charge',this.m,.95)
        } else {
          this.callout=cfg.label+(this.diagonalPass&&run.stage===1?' · 斜めパス！ 線から外れろ':' · 次の受け手を止めろ')
          this.fx.sound('crystal',b,.78)
        }
        run.stage++; run.at=this.elapsed; run.lastBall=run.lastSecondBall=undefined
      }
      return
    }
    const q=time(t,cfg.aim)
    const center=run.center
    for(let i=0;i<4;i++) this.escortMove(i,pos(i),dt,'brace',q,8,center)
    this.boss(this.m,0,dt,q<.42?'receive':'throw',q<.42?q/.42:(q-.42)/.58,center)
    this.area.sector(center,0,cfg.radius,Math.PI,q,0,red)
    const mouth=this.socket(this.monster)
    const target=center.clone(); target.y+=.23
    if(q<.33) this.spark(run.base,mouth,q/.33,.72)
    else this.spark(mouth,target,time(q-.66,.34),1.3)
    if(q>=1) {
      this.burst(center,cfg.radius,blue)
      this.fx.ring(center,1,cfg.radius+.43,.51,0xd2ffff)
      if(flatDistance(center,this.p)<cfg.radius) this.hit(cfg.damage,this.m,cfg.label)
      this.recover(run,cfg.recovery)
      if(!this.outcome) this.callout=cfg.label+' · 反撃の好機'
    }
  }

  private place(p:Vector3,radius:number) { this.arena.resolve(p,radius); return p }
  private warn(i:number,l:Lane,p:number,color:number) { this.warnings[i].lane(l.from,l.yaw,l.length,l.width,p,color) }
  private hideWarnings() { this.area.hide(); this.receiver.hide(); this.warnings.forEach(w=>w.hide()) }
  private clearEffects() {
    this.hideWarnings()
    this.ball.visible=false
    if(this.secondBall) this.secondBall.visible=false
    this.arcs.forEach(a=>a.visible=false)
  }
  private recover(run:AttackRun,duration:number) {
    run.stage=-1;run.at=this.elapsed;run.recovery=duration
    this.clearEffects()
    this.setBoss('recovery')
  }
  private breakAttack(run:AttackRun,label:string,opening:number=topple.breakOpening) {
    const spot=this.ball.visible?this.ball.position:this.m
    this.fx.sound('crystal',spot,.93)
    this.fx.burst(spot,blue,true,.89)
    this.fx.ring(spot,.2,1.6,.40,blue)
    this.recover(run,opening)
    this.callout=label+' · 反撃の好機'
  }
  private burst(p:Vector3,r:number,color:number) {
    this.fx.ring(p,.35,r,.36,color)
    this.fx.burst(p,color,true,1)
    this.fx.sound(color===blue?'shockwave':'earth-slam',p,.94)
    this.fx.shake=Math.max(this.fx.shake,Math.max(0,1-flatDistance(p,this.p)/13)*.2)
  }
  private socket(model:MonsterModel) {
    const p=at(model.root.position,model.root.rotation.y,.87*model.data.scale)
    p.y+=1.96*model.data.scale
    return p
  }
  private spark(a:Vector3,b:Vector3,q:number,lift:number) {
    const point=this.ball.position.copy(a).lerp(b,q)
    point.y+=Math.sin(Math.PI*q)*lift
    this.ball.visible=true
    const pulse=1+.085*Math.sin(this.elapsed*35)
    this.ball.scale.setScalar(pulse)
    for(const [i,line] of this.arcs.entries()) {
      const attr=line.geometry.getAttribute('position')
      for(let j=0;j<11;j++) {
        const span=(j-5)/5, twist=this.elapsed*22+j*1.8+i*2.1
        const wobble=.37+.20*Math.sin(twist*.47)
        attr.setXYZ(j,point.x+Math.sin(twist)*wobble+span*.64,point.y+Math.cos(twist)*wobble,point.z+span*(i-1)*.44+Math.sin(twist*.8)*wobble)
      }
      attr.needsUpdate=true
      line.visible=true
    }
    return point
  }
  private ballHit(run:AttackRun,point:Vector3,key:string,damage:number,label:string,source:Vector3) {
    const previous=run.lastBall??point
    if(Math.abs(point.y-this.p.y-1)<range.ball+.11) this.rushHit(run,key,previous,point,range.ball,damage,label,source)
    run.lastBall=point.clone()
  }
  private rushHit(run:AttackRun,key:string,from:{x:number;z:number},end:Vector3,radius:number,damage:number,label:string,source=end) {
    if(run.hit.has(key) || this.outcome) return
    const dx=end.x-from.x,dz=end.z-from.z
    const k=clamp(((this.p.x-from.x)*dx+(this.p.z-from.z)*dz)/(dx*dx+dz*dz||1),0,1)
    if(Math.hypot(this.p.x-from.x-k*dx,this.p.z-from.z-k*dz)>radius) return
    run.hit.add(key)
    this.hit(damage,source,label)
  }
  private hit(damage:number,source:Vector3,label:string) {
    this.resolvePlayerDamage({damage:Math.round(damage*this.monster.data.power),knockdown:false,lightReaction:{stun:.21,immunity:.36}},source,1,1,undefined,label)
  }
}
