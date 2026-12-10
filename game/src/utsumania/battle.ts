import { Vector3 } from 'three'
import { clamp, pointSegmentSquared, wrap, yawTo } from '../math'
import { Battle,type SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import type { MonsterModel } from '../monster-model'
import { distance,facing,insideLane,insideSector } from '../wraith/geometry'
import { FootPlants } from './feet'
import { isRecordedMove, voiceCues } from './voices'
import { chaseTuning,clips,dollFieldRadius,dollProjectile,earthCurseTuning,earthUtsumania,moves,threadBuff,type Move } from './config'
import { CurseVisuals,red,teal,violet } from './visuals'

type Doll={model:MonsterModel,hp:number,end:number,shot:number}
type Cast={id:Move,start:number,wind:number,origin:Vector3,dir:Vector3,target:Vector3,doll?:Doll,hit:boolean,fired:boolean,opened:boolean,landingLocked?:boolean,rush?:RushTrack,pairChecked?:boolean}
type RushTrack={pos:Vector3,yaw:number,start:number,owner?:Doll,last:Vector3,probe:Vector3,aim:Vector3,fired:boolean,hit:boolean,wall:boolean}
const direction=(yaw:number)=>new Vector3(Math.sin(yaw),0,Math.cos(yaw))
const special=(id:Move)=>id==='diary'||id==='surge'||id==='leave'||id==='rage'
export class UtsumaniaBattle extends Battle {
  onEncounterRelease() { this.releaseRushRig() }
  get curseHud() { return this }
  readonly visuals=new CurseVisuals()
  private feet=new FootPlants(this.monster.root)
  private dolls:Doll[]=[]
  private trackingRush=false
  private echoRush?:RushTrack
  private rushHitUntil=0
  private lastChaseDoll=-1
  private shots=this.visuals.orbs.map(mesh=>({mesh,owner:undefined as Doll|undefined,angle:0,end:0}))
  private targets:MonsterModel[]=[]
  private active?:Cast
  private cooldown=new Map<Move,number>()
  private next=1
  private surgeAt=30
  private openUntil=0
  private threadBuffUntil=0
  private staggerUntil=0
  private illUntil=0
  private immuneUntil=0
  private pull?:{doll:Doll,left:number}
  private safe:Vector3[]=[]
  private chain:Move[]=[]
  private last?:Move
  private repeats=0
  private closeTime=0
  private attackHabit=0
  private dodgeHabit=0
  private guardHabit=0
  private shotAt=-Infinity
  private hitAt=-Infinity
  private driftUntil=0
  private drift=new Vector3()
  private recoilFall=false
  private lastSigh=-10
  private previous=new Vector3()
  private velocity=new Vector3()
  pollution=0
  stacks=0
  get illness(){return Math.max(0,this.illUntil-this.elapsed)}
  override get rageLabel(){return '感情崩壊'}
  override get movementPenalty(){return this.illness ? .75 : 1}
  override get staminaRecoveryScale(){return this.illness ? .5 : 1}
  private get storyVariant(){return this.monster.data.id===earthUtsumania.id}
  private get threadBuffSeconds(){return Math.max(0,this.threadBuffUntil-this.elapsed)}
  override get statusNotice(){return this.threadBuffSeconds>0?`ウツマニア攻撃力アップ · ${Math.ceil(this.threadBuffSeconds)}秒`:''}
  override get attackDamageMultiplier(){return (this.rage?1.15:1)*(this.threadBuffSeconds>0?threadBuff.damage:1)}
  override get reticleTargets(){return this.targets}
  override get fieldDarkness(){return this.active?.id==='surge' && !this.active.opened ? .22 : 0}
  attach(models:MonsterModel[], trackingRush=false){
    this.trackingRush=trackingRush
    if(trackingRush)this.visuals.enableShade(this.monster)
    this.targets=[this.monster]
    this.dolls=models.map(model=>({model,hp:0,end:0,shot:0}))
    for(const model of models)this.visuals.root.add(model.root)
    this.reset()
  }
  override reset(){
    super.reset()
    if(!this.visuals)return
    this.active=this.pull=this.last=undefined;this.echoRush=undefined;this.lastChaseDoll=-1;this.rushHitUntil=0
    this.threadBuffUntil=0
    this.openUntil=this.staggerUntil=this.illUntil=this.immuneUntil=this.pollution=this.stacks=this.repeats=0
    this.closeTime=this.attackHabit=this.dodgeHabit=this.guardHabit=0
    this.hitAt=this.shotAt=-Infinity;this.lastSigh=-10
    this.driftUntil=0;this.recoilFall=false;this.next=1;this.surgeAt=30;this.safe=[];this.chain=[]
    this.feet.reset();this.monster.setFlightOffset(0)
    this.cooldown.clear();this.previous.copy(this.p);this.velocity.set(0,0,0)
    for(const d of this.dolls)this.removeDoll(d)
    this.visuals.clear();this.visuals.root.visible=false
  }
  override get cachedModels() { return [this.monster,...this.dolls.map(doll=>doll.model)] }
  releaseRushRig(){this.visuals.releaseShade()}
  dispose(){
    for(const d of this.dolls){d.model.root.removeFromParent();d.model.dispose()}
    this.visuals.dispose();this.monster.dispose()
  }
  override update(...args:Parameters<Battle['update']>){
    super.update(...args)
    if(this.outcome && this.visuals.root.visible){this.visuals.root.visible=false;this.pull=undefined;this.echoRush=undefined;this.visuals.clearRush()}
  }
  protected override afterOpponentStep(){
    if(this.outcome){this.visuals.root.visible=false;this.pull=undefined;this.echoRush=undefined;this.visuals.clearRush()}
  }
  protected override animateBossDefeat(dt:number){if(this.outcomeTime<=dt+.00001)this.voice('defeat');this.monster.animate('defeat',dt,Math.min(1,this.outcomeTime/1.35))}
  protected override onBossHit(){this.hitAt=this.elapsed}
  protected override canInterruptBoss(){return false}
  protected override acceptBossDamage(){return !(this.active?.id==='diary'&&!this.active.opened)}
  protected override magicPartBonus(part:MonsterModel['parts'][number]){return part.config.multiplier}
  protected override bossPartDamage(_part:MonsterModel['parts'][number],damage:number){
    const guard=this.active?.id==='leave'?.2:this.elapsed<this.openUntil?1:.65
    const scales=earthCurseTuning.hunterDamage
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    return Math.max(1,Math.round(damage*guard*(this.illness ? .8 : 1)*(this.storyVariant?scales[id]:1)))
  }
  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,spell?:string,context?:SecondaryStrike){
    return this.strikeDolls(damage,volume,area,targets,spell,context)
  }
  strikeDolls(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,spell?:string,context?:SecondaryStrike){
    let total=0
    for(const d of this.dolls){
      if(!d.hp||targets?.has(d)||context?.target&&context.target!==d.model)continue
      const part=this.findStrike(d.model,volume)
      if(!part)continue
      targets?.add(d)
      const dealt=Math.min(d.hp,Math.max(1,Math.round(damage*(this.illness ? .8 : 1))))
      total+=dealt;d.hp-=dealt
      context?.onDamage(d.model,part.center,dealt)
      this.fx.hit(part.center,dealt,spell??'人形',violet,false,false)
      if(!d.hp){
        this.removeDoll(d)
        this.voice('dollBreak')
        if(this.active?.id!=='diary'||this.active.opened){
          this.recoilFall=this.elapsed<this.openUntil
          this.open(2.5)
          if(this.active?.id!=='surge'){
            this.cancelCast();this.staggerUntil=this.elapsed+1.5
            this.setBoss('stagger');this.callout='人形破壊 · 精神核露出'
          }else this.staggerUntil=Math.max(this.staggerUntil,this.active.start+this.active.wind+moves.surge.active+1.5)
        }
      }
      if(!area)break
    }
    return total
  }
  private removeDoll(d:Doll){
    d.hp=0;d.model.root.visible=false
    this.targets=this.targets.filter(m=>m!==d.model)
    const i=this.dolls.indexOf(d)
    this.visuals.fields[i].hide();this.visuals.hpBars[i].visible=false
    for(const s of this.shots)if(s.owner===d){s.owner=undefined;s.mesh.visible=false}
    if(this.pull?.doll===d)this.pull=undefined
    if(this.echoRush?.owner===d){
      this.echoRush=undefined;this.visuals.clearRush(true)
      if(this.active?.id==='chase'&&!this.active.opened)this.callout=moves.chase.label+' · 本体の進行方向から横へ'

    }
  }
  private voice(key:keyof typeof voiceCues){
    const cue=voiceCues[key]
    this.fx.sound(cue,this.m)
  }
  private open(seconds:number){
    if(this.elapsed>=this.openUntil){this.fx.burst(this.monster.parts[0].center,violet,true);this.fx.sound('shield-break',this.m)}
    this.openUntil=Math.max(this.openUntil,this.elapsed+seconds)
  }
  private infect(n:number){
    if(this.elapsed<this.immuneUntil)return
    this.pollution=Math.max(0,Math.min(100,this.pollution+n))
    if(this.pollution>=100)this.afflict()
  }
  private afflict(){this.pollution=0;this.illUntil=this.elapsed+8;this.immuneUntil=this.illUntil+3}
  private get inSafe(){return this.safe.some(s=>distance(s,this.p)<=2.5)}
  private setupSafe(){
    const r=this.arena.radius, spots:Vector3[]=[]
    const rotation=Math.random()*Math.PI*2
    // First try short straight walking routes from the hunter. Also check the boss body.
    const originGap=distance(this.p,this.m)
    const budget=this.weapon.walk*.75*Math.max(.2,moves.surge.wind-this.playerEvadeDelay-.45)
    const sample=new Vector3()
    const reachable=(p:Vector3)=>{
      const length=distance(this.p,p),span=Math.ceil(length/.4)
      if(length-2.5>budget)return false
      for(let j=1;j<=span;j++){
        sample.copy(this.p).lerp(p,j/span)
        if(this.arena.blocksGround(sample.x,sample.z,.45)||distance(sample,this.m)<Math.min(1.32,originGap)-.001)return false
      }
      return true
    }
    const add=(p:Vector3,first:boolean)=>{
      if(this.arena.blocksGround(p.x,p.z,2.56)||spots.some(s=>distance(s,p)<5.3)||first&&!reachable(p))return
      this.arena.resolve(p,2.56);spots.push(p)
    }
    for(const length of [5.5,4,3,2,1,0])for(let i=0;i<32&&!spots.length;i++)
      add(this.p.clone().addScaledVector(direction(rotation+i*Math.PI/16),length),true)
    // At the corner a boss can obstruct a straight diagonal. Walk reachable floor
    // cells around its body until one can contain a full safe disk.
    if(!spots.length){
      const queue=[{p:this.p.clone(),length:0}], seen=new Set<string>()
      for(let i=0;i<queue.length&&!spots.length;i++){
        const {p,length}=queue[i]
        if(!this.arena.blocksGround(p.x,p.z,2.56)){spots.push(p);break}
        if(length+.65>budget)continue
        for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const q=p.clone();q.x+=dx*.65;q.z+=dz*.65
          const key=Math.round((q.x-this.p.x)/.65)+','+Math.round((q.z-this.p.z)/.65)
          if(seen.has(key)||this.arena.blocksGround(q.x,q.z,.44)||distance(q,this.m)<Math.min(originGap,1.32)-.001)continue
          seen.add(key);queue.push({p:q,length:length+.65})
        }
      }
    }
    const count=4+Math.floor(Math.random()*3)
    for(let i=0;i<180&&spots.length<count;i++)add(new Vector3((2*Math.random()-1)*r,0,(2*Math.random()-1)*r),!spots.length)
    this.safe=spots
    spots.forEach((p,i)=>this.visuals.safes[i].circle(p,2.5,teal))
  }
  private fieldStep(dt:number){
    const protectedArea=this.active?.id==='surge'&&!this.active.opened
    const diary=this.active?.id==='diary'
    const quiet=protectedArea||diary
    const rushing=this.active?.id==='chase'
    let polluted=false
    this.dolls.forEach((d,i)=>{
      if(!d.hp)return
      if(this.elapsed>=d.end){this.removeDoll(d);return}
      const p=d.model.root.position,r=this.rage?dollFieldRadius.enraged:dollFieldRadius.normal
      this.visuals.fields[i].circle(p,r,violet);this.visuals.health(i,p,d.hp/100)
      polluted ||= distance(this.p,p)<=r
      if(this.elapsed>=d.shot&&!quiet&&!rushing){
        d.shot=this.elapsed+2.5
        const s=this.shots.find(s=>!s.owner)
        if(s){
          s.owner=d;s.angle=Math.atan2(this.p.x-p.x,this.p.z-p.z);s.end=this.elapsed+10
          s.mesh.visible=true;s.mesh.position.copy(p);s.mesh.position.y+=.82
          this.shotAt=this.elapsed;this.fx.sound('magic-shot',p,.43)
        }
      }else if(quiet||rushing)d.shot=Math.max(d.shot,this.elapsed+(rushing?.34:1))
    })
    this.infect((polluted&&!(protectedArea&&this.inSafe)?25:-25)*dt)
    for(const s of this.shots){
      if(!s.owner)continue
      const p=s.mesh.position,target=Math.atan2(this.p.x-p.x,this.p.z-p.z)
      const turn=Math.atan2(Math.sin(target-s.angle),Math.cos(target-s.angle))
      s.angle+=Math.max(-dt*.62,Math.min(dt*.62,turn))
      const travel=dt*(this.rage?dollProjectile.enragedSpeed:dollProjectile.normalSpeed)
      p.x+=Math.sin(s.angle)*travel;p.z+=Math.cos(s.angle)*travel
      const vanished=this.elapsed>s.end||this.arena.blocksGround(p.x,p.z,.22)||protectedArea&&this.safe.some(q=>distance(q,p)<2.5)
      const contact=!diary&&distance(p,this.p)<.65
      if(contact&&!vanished)this.damagePlayer({damage:dollProjectile.damage,knockdown:false},p,this.rage?1.15:1)
      if(contact||vanished){s.owner=undefined;s.mesh.visible=false}
    }
    if(this.pull){
      const step=Math.min(dt,this.pull.left)
      this.moveEntity(this.p,facing(this.p,this.pull.doll.model.root.position),Math.min(distance(this.p,this.pull.doll.model.root.position),step*2.5/.8),.44,this.m,.85)
      this.pull.left-=step;if(this.pull.left<=.0001)this.pull=undefined
    }
  }
  protected override updateBoss(dt:number){
    this.visuals.root.visible=true
    this.velocity.lerp(this.delta.subVectors(this.p,this.previous).multiplyScalar(1/dt),Math.min(1,dt*5));this.previous.copy(this.p)
    const d=distance(this.p,this.m), decay=Math.exp(-dt/3)
    this.closeTime=d<5?this.closeTime+dt:Math.max(0,this.closeTime-2*dt)
    this.attackHabit=this.attackHabit*decay+(d<5&&['swing','skill','charge'].includes(this.playerState)?dt:0)
    this.dodgeHabit=this.dodgeHabit*decay+(this.playerRolling?dt:0)
    this.guardHabit=this.guardHabit*decay+(this.guarding?dt:0)
    this.fieldStep(dt)
    if(this.outcome)return
    if(this.active)this.advance(this.active,dt)
    else if(this.elapsed<this.staggerUntil){
      const t=1-(this.staggerUntil-this.elapsed)/1.5
      if(this.recoilFall)this.monster.animate(t<.6?'fall':'getUp',dt,t<.6?t/.6:(t-.6)/.4)
      else this.monster.animate('stagger',dt,t)
    }
    else this.decide(d,dt)
    this.visuals.body(this.monster,this.elapsed<this.openUntil,this.rage,this.elapsed)
  }
  private decide(d:number,dt:number){
    const f=facing(this.m,this.p),desired=Math.atan2(f.x,f.z)
    const turn=Math.atan2(Math.sin(desired-this.bossYaw),Math.cos(desired-this.bossYaw))
    this.bossYaw+=Math.max(-4*dt,Math.min(4*dt,turn));this.monster.root.rotation.y=this.bossYaw
    const speed=this.rage?6.2:5.2
    if(this.elapsed<this.driftUntil){
      this.moveEntity(this.m,this.drift,speed*.55*dt,.85,this.p,.44)
      this.monster.animate(this.drift.dot(f)<-.6?'paperBack':'paperStrafe',dt);this.feet.update()
    }else if(d>3.4){
      this.moveEntity(this.m,f,speed*dt,.85,this.p,.44)
      this.monster.animate(d>6?'run':'walk',dt);this.feet.update()
    }else if(this.elapsed-this.hitAt<.2)this.monster.animate('hit',dt,(this.elapsed-this.hitAt)/.2)
    else if(Math.abs(turn)>.18)this.monster.animate(turn>0?'turnRight':'turn',dt)
    else if(this.elapsed-this.lastSigh<1.6)this.monster.animate('rageIdle',dt,(this.elapsed-this.lastSigh)/1.6)
    else {this.monster.animate('idle',dt);if(this.elapsed-this.lastSigh>9){this.lastSigh=this.elapsed;this.fx.sound('utsu-sigh',this.m,.6)}}
    if(!this.mayStartAttack||this.elapsed<this.next)return
    if(this.stacks===3)return this.start('diary')
    if(this.elapsed>=this.surgeAt)return this.start('surge')
    if(!this.rage&&this.bossHp<=this.monster.data.hp*.4)return this.start('rage')
    const near=this.dolls.some(x=>x.hp&&distance(x.model.root.position,this.p)<6)
    const can=(id:Move)=>this.elapsed>=(this.cooldown.get(id)??0)&&!(this.last===id&&(this.repeats>=2||id==='repel'))
    const weights:Partial<Record<Move,number>>={
      sweep:d<=4.6&&Math.abs(turn)<1.65?35:0,slam:d<=5.4?10+27*this.dodgeHabit:0,
      leave:d<7.2?8+Math.min(40,this.closeTime*3)+this.guardHabit*2:0,
      repel:d<3.35?8+28*this.attackHabit:0,doll:this.dolls.every(x=>x.hp)?0:(d>5?34:18),
      thread:this.dolls.some(x=>x.hp)?(near?38:7):0,wave:d>=4&&d<=12.5?26:0,
      chase:this.trackingRush&&d>=4.4&&d<=13.2&&this.canStartRush(this.m,2)?32+(near?11:0):0
    }
    const combo=this.chain.shift()
    if(combo&&can(combo)&&weights[combo])return this.start(combo)
    this.chain=[]
    if(this.rage&&this.elapsed-this.shotAt<.8&&weights.slam&&can('slam'))return this.start('slam')
    const choices=Object.entries(weights) as [Move,number][]
    let roll=Math.random()*(5+choices.reduce((sum,[id,w])=>sum+(can(id)?w:0),0))
    for(const [id,w] of choices)if(can(id)&&w>0&&(roll-=w)<0)return this.start(id)
    this.next=this.elapsed+.32
    if(d<5&&this.arena.edgeDistance(this.p.x,this.p.z)>4){
      this.drift.set(f.z,0,-f.x)
      if(d<2.1)this.drift.copy(f).negate()
      const probe=this.m.clone().addScaledVector(this.drift,1.3)
      if(!this.arena.blocksGround(probe.x,probe.z,.85))this.driftUntil=this.next
    }
  }
  private cancelCast(){
    if(this.active?.id==='doll'&&this.active.doll&&!this.active.doll.hp)this.active.doll.model.root.visible=false
    this.active=this.echoRush=undefined;this.visuals.clearAttack()
  }
  private start(id:Move){
    this.feet.reset()
    const wind=moves[id].wind/(this.rage&&!special(id)&&id!=='chase'?1.15:1)
    const dir=facing(this.m,this.p)
    this.active={id,start:this.elapsed,wind,origin:this.m.clone(),dir,target:this.p.clone(),hit:false,fired:false,opened:false}
    this.last===id?this.repeats++:this.repeats=1;this.last=id
    this.cooldown.set(id,this.elapsed+moves[id].cd*(this.rage&&!special(id)?.85:1))
    this.bossYaw=Math.atan2(dir.x,dir.z);this.monster.root.rotation.y=this.bossYaw
    this.setBoss('windup');this.callout=moves[id].label
    if(id==='chase'){
      this.active.rush=this.makeRush(this.m)
      this.rushHitUntil=0
      const doll=this.pickRushDoll()
      if(doll){
        this.lastChaseDoll=this.dolls.indexOf(doll)
        this.echoRush=this.makeRush(doll.model.root.position,doll)
        this.callout+=' · 本体と分身が同時に突進！'
        this.fx.sound('magic-charge',this.echoRush.pos,.65)
      }else this.callout+=' · 構えてから横へ'
    }
    if(id==='doll')this.active.doll=this.dolls.find(d=>!d.hp)
    if(isRecordedMove(id))this.voice(id)
    if(id==='doll'&&this.rage)this.chain=['thread','wave']
    if(id==='sweep'&&this.rage)this.chain=['repel','leave']
    if(id==='thread')this.active.doll=this.dolls.filter(d=>d.hp).sort((a,b)=>distance(this.p,a.model.root.position)-distance(this.p,b.model.root.position))[0]
    if(id==='surge'){this.setupSafe();while(this.surgeAt<=this.elapsed)this.surgeAt+=30;this.callout+=' · 青緑の輪へ'}
    if(id==='diary'){this.pull=undefined;this.callout+=` · 体力${moves.diary.damage}以下は回復！`;for(const s of this.shots){s.owner=undefined;s.mesh.visible=false}}
    if(id==='rage'){this.rage=true;this.monster.setEnraged(true)}
    if(id==='leave')this.callout+=' · 円の外へ'
    this.fx.sound(id==='diary'?'paper-ultimate':id==='rage'?'paper-rage':id==='doll'?'utsu-cloth':id==='chase'?'paper-warning':special(id)?'beam-charge':'sword-charge',this.m,.66)
  }
  private canStartRush(p:Vector3,preview:number){
    const f=facing(p,this.p)
    const roomy=(heading:number,d:number)=>!this.arena.blocksGround(p.x+Math.sin(heading)*d,p.z+Math.cos(heading)*d,.72)
    const yaw=Math.atan2(f.x,f.z)
    // Need a forward departure plus an open side near the hunter.
    if(this.arena.blocksGround(p.x,p.z,.55)||!roomy(yaw,preview))return false
    const side=(sign:number,d:number)=>!this.arena.blocksGround(this.p.x+f.z*sign*d,this.p.z-f.x*sign*d,.46)
    return (side(1,1.15)&&side(1,2.15))||(side(-1,1.15)&&side(-1,2.15))
  }
  private pickRushDoll(preferred?:Doll){
    const candidates=this.dolls.filter(d=>{
      if(d.hp<=0||d.end<=this.elapsed+moves.chase.wind+.40)return false
      const p=d.model.root.position,r=distance(p,this.p)
      return r>=chaseTuning.minDollRange&&r<=chaseTuning.maxDollRange&&distance(p,this.m)>2.5&&this.canStartRush(p,1.6)&&this.pairedExit(this.m,p)!==undefined
    })
    if(preferred&&candidates.includes(preferred))return preferred
    return candidates.find(d=>this.dolls.indexOf(d)!==this.lastChaseDoll)??candidates[0]
  }
  // Forecast a short walk-out under the same steering cap, once at windup
  // and once before the headings lock. A missing route silences the shade.
  private pairedExit(body:Vector3,doll:Vector3,bodyYaw=yawTo(body,this.p),dollYaw=yawTo(doll,this.p)){
    const t=chaseTuning,dt=.055,headStart=t.commitLead
    const walk=this.weapon.walk*Math.min(.93,this.movementPenalty)*.92
    const player=new Vector3(),from=new Vector3(),to=new Vector3()
    for(let i=0;i<16;i++){
      const yaw=bodyYaw+Math.PI*.5+i*Math.PI/8
      const dx=Math.sin(yaw)*walk,dz=Math.cos(yaw)*walk
      const attackers=[{x:body.x,z:body.z,yaw:bodyYaw,wall:false},{x:doll.x,z:doll.z,yaw:dollYaw,wall:false}]
      let safe=true
      for(let at=dt;at<=headStart+moves.chase.active+dt*.5&&safe;at+=dt){
        const travel=Math.max(0,at-.09)
        player.set(this.p.x+dx*travel,0,this.p.z+dz*travel)
        if(this.arena.blocksGround(player.x,player.z,.52)){safe=false;break}
        const active=at-headStart
        if(active<=0)continue
        for(const a of attackers){
          if(a.wall)continue
          if(active<t.steerTime){
            const turn=wrap(Math.atan2(player.x-a.x,player.z-a.z)-a.yaw)
            a.yaw+=clamp(turn,-t.steerRate*dt,t.steerRate*dt)
          }
          const stride=t.speed*Math.min(dt,active)
          from.set(a.x,0,a.z)
          to.set(a.x+Math.sin(a.yaw)*stride,0,a.z+Math.cos(a.yaw)*stride)
          if(this.arena.blocksGround(to.x,to.z,.72)){a.wall=true;continue}
          if(pointSegmentSquared(player,from,to)<(t.width+.18)**2){safe=false;break}
          a.x=to.x;a.z=to.z
        }
      }
      if(safe)return yaw
    }
    return undefined
  }
  private makeRush(p:Vector3,owner?:Doll):RushTrack{
    return {pos:owner?p.clone():p,yaw:yawTo(p,this.p),start:this.elapsed,owner,last:new Vector3(),probe:new Vector3(),aim:new Vector3(),fired:false,hit:false,wall:false}
  }
  private rushTravelLimit(p:Vector3,f:Vector3,max:number){
    for(let s=.70;s<max;s+=.70)
      if(this.arena.blocksGround(p.x+f.x*s,p.z+f.z*s,.72))return Math.max(.08,s-.68)
    return max
  }
  private rushStep(r:RushTrack,dt:number){
    const config=moves.chase,t=chaseTuning,age=this.elapsed-r.start,phase=age-config.wind
    const shade=!!r.owner
    if(phase>=config.active)return
    const wantsTurn=phase<-t.commitLead||(phase>=0&&phase<t.steerTime&&!r.wall)
    if(wantsTurn&&distance(r.pos,this.p)>.45){
      const rate=phase<0?2.25:t.steerRate
      r.yaw+=clamp(wrap(yawTo(r.pos,this.p)-r.yaw),-rate*dt,rate*dt)
    }
    const dir=r.aim.set(Math.sin(r.yaw),0,Math.cos(r.yaw))
    if(phase>=0){
      if(!r.fired){
        r.fired=true;this.fx.sound('air-pressure',r.pos,shade?.62:.80)
        if(!shade)this.setBoss('attack')
      }
      const stride=t.speed*Math.min(dt,phase+1e-6,config.active-phase)
      r.last.copy(r.pos).setY(0)
      r.probe.copy(r.pos).addScaledVector(dir,stride)
      if(!r.wall&&!this.arena.blocksGround(r.probe.x,r.probe.z,.72)){
        if(shade){r.pos.copy(r.probe);this.arena.resolve(r.pos,0)}
        else this.moveEntity(r.pos,dir,stride,.72,this.p,0)
        if(stride>.012&&distance(r.last,r.pos)<stride*.3)r.wall=true
      }else r.wall=true
      r.probe.copy(this.p).setY(0)
      this.rushContactPoint.copy(r.pos).setY(0)
      if(!r.hit&&!r.wall&&pointSegmentSquared(r.probe,r.last,this.rushContactPoint)<=t.width**2){
        r.hit=true
        const result=this.elapsed<this.rushHitUntil?false:this.resolvePlayerDamage({damage:shade?t.dollDamage:config.damage,knockdown:false,soloImpact:shade?'fixed':undefined,
          lightReaction:{stun:.19,immunity:.56}},r.pos,shade?1:this.attackDamageMultiplier,1,undefined,shade?'人形の分身 · '+config.label:config.label)
        if(result==='hit'||result==='guarded')this.rushHitUntil=this.elapsed+t.pairedGrace
        if(result==='hit')this.infect(shade?12:20)
      }
    }
    const length=r.wall?.08:this.rushTravelLimit(r.pos,dir,t.speed*(phase<0?config.active:config.active-phase))
    this.visuals.rushCue(r.pos,dir,length,t.width*2,age,shade,phase<0,phase>=-t.commitLead)
    const motion=phase<0?'paperBack':'run'
    if(shade)this.visuals.shadePose(r.pos,r.yaw,motion,dt,age/config.wind,phase<0?Math.min(.67,.32+age*1.25):.70)
    else{
      this.bossYaw=r.yaw;this.monster.root.rotation.y=r.yaw
      this.monster.animate(motion,dt,phase<0?age/config.wind:undefined);this.feet.update()
    }
  }
  private readonly rushContactPoint=new Vector3()
  private advanceChase(a:Cast,dt:number){
    const move=moves.chase,bodyEnd=a.start+a.wind+move.active
    if(this.elapsed<bodyEnd-1e-7){
      const echo=this.echoRush,body=a.rush!
      if(echo&&!a.pairChecked&&this.elapsed>=a.start+a.wind-chaseTuning.commitLead-1e-7){
        a.pairChecked=true
        if(this.pairedExit(body.pos,echo.pos,body.yaw,echo.yaw)===undefined){
          this.echoRush=undefined;this.visuals.clearRush(true)
          this.callout=move.label+' · 本体の進行方向から横へ'
        }
      }
      this.rushStep(body,dt)
      if(this.echoRush&&!this.outcome)this.rushStep(this.echoRush,dt)
      return
    }
    if(!a.opened){
      a.opened=true;this.echoRush=undefined;this.visuals.clearRush();this.open(move.rest)
      this.setBoss('recovery');this.callout='反撃の好機'
    }
    this.monster.animate('idle',dt)
    if(this.elapsed>=bodyEnd+move.rest-1e-7){
      this.cancelCast();this.next=this.elapsed+.5;this.setBoss('idle');this.callout=''
    }
  }
  private advance(a:Cast,dt:number){
    if(a.id==='chase'){this.advanceChase(a,dt);return}
    const def=moves[a.id],span=def.active/(this.rage&&!special(a.id)?1.15:1),age=this.elapsed-a.start,phase=age-a.wind,active=phase>=0&&phase<span
    if(a.id==='slam'&&phase<-.3){
      const aim=facing(a.origin,this.p),yaw=Math.atan2(aim.x,aim.z),diff=Math.atan2(Math.sin(yaw-this.bossYaw),Math.cos(yaw-this.bossYaw))
      this.bossYaw+=Math.max(-dt*2,Math.min(dt*2,diff));a.dir.copy(direction(this.bossYaw));this.monster.root.rotation.y=this.bossYaw
    }
    const progress=phase<0?.5*age/a.wind:active?.5+.17*phase/span:.67+.33*Math.min(1,(phase-span)/Math.max(.01,def.rest))
    this.monster.animate(clips[a.id],dt,progress)
    if(a.id==='surge')this.monster.setFlightOffset(.62*Math.sin(Math.PI*Math.min(1,age/(a.wind+span))))
    if(phase<0||active){
      this.telegraph(a,progress,phase*(def.active/span))
      if(active){
        if(!a.fired){
          this.setBoss('attack');a.fired=true
          this.fx.sound(a.id==='doll'?'summon':a.id==='diary'?'paper-final':special(a.id)?'shockwave':'metal-swipe',this.m)
          if(a.id==='thread'&&a.doll?.hp){
            this.threadBuffUntil=this.elapsed+threadBuff.duration
            this.fx.ring(this.m,.45,2.8,.65,red)
          }
        }
        this.impact(a,phase*(def.active/span),dt*(def.active/span))
      }
    }else{
      if(!a.opened){
        a.opened=true;this.safe=[];this.visuals.clearAttack();this.setBoss('recovery')
        if(a.id==='diary')this.stacks=0
        if(a.id!=='leave'&&a.id!=='rage')this.open(def.rest)
        this.callout=''
      }
      if(phase>=span+def.rest){
        this.active=undefined;this.next=this.elapsed+.5;this.setBoss('idle')
      }
    }
  }
  private telegraph(a:Cast,progress:number,phase:number){
    const v=this.visuals
    switch(a.id){
      case 'doll':
        if(!a.fired&&!a.landingLocked){
          const forward=this.velocity.lengthSq()>.3?this.velocity.clone().setY(0).normalize():direction(this.playerYaw)
          a.target.copy(this.p).addScaledVector(forward,2);this.arena.resolve(a.target,.8)
          v.warning.circle(a.target,.8,violet)
          if(phase>=-.28)a.landingLocked=true
        }
        if(a.doll&&!a.fired&&phase>=-.28){
          const t=Math.max(0,Math.min(1,1+phase/.28)),root=a.doll.model.root
          root.visible=true
          const hand=this.monster.root.getObjectByName('HandL')
          if(hand)hand.getWorldPosition(root.position)
          else root.position.copy(this.monster.parts[0].center)
          root.position.lerp(a.target,t);root.position.y+=.68*Math.sin(Math.PI*t)
        }break
      case 'leave':{
        const r=this.rage?8:7
        v.warning.circle(a.origin,r,red);v.clock.circle(a.origin,r*Math.min(1,progress*2),red);break
      }
      case 'slam':v.warning.line(a.origin,a.dir,5,2.5,false);v.warning.styleLane(red,.30);break
      case 'sweep':v.arc('sweep',a.origin,this.bossYaw,4.5);break
      case 'repel':v.arc('repel',a.origin,this.bossYaw,3);break
      case 'wave':
        v.arc('wave',a.origin,this.bossYaw,12)
        if(phase>=0)v.arc('front',a.origin,this.bossYaw,12*phase/moves.wave.active)
        break
      case 'thread':
        if(a.doll?.hp){const p=a.doll.model.root.position;v.warning.line(a.origin,facing(a.origin,p),distance(a.origin,p),1.25,false);v.warning.styleLane(red,.52)}
        break
      case 'surge':case 'diary':
        if(a.id==='surge')v.dangerFloor(this.arena.radius)
        v.book.visible=true;v.book.position.copy(this.monster.parts[0].center).addScaledVector(a.dir,.58)
        v.book.rotation.set(.5,this.bossYaw,0);v.page.rotation.z=phase<0?.22:2.97
        if(a.id==='diary')v.diary(this.p,Math.min(1,progress*2))
        break
    }
  }
  private impact(a:Cast,phase:number,dt:number){
    const id=a.id
    if(['sweep','slam','repel','wave'].includes(id)){
      const hand=this.monster.root.getObjectByName('WeaponGrip')
      if(hand)this.visuals.blade(hand,phase/Math.max(.01,moves[id].active))
    }
    if(id==='repel')this.moveEntity(this.m,a.dir,-4*dt/moves.repel.active,.85,this.p,.44)
    if(a.hit)return
    let contact=false
    switch(id){
      case 'rage':return
      case 'leave':
        if(distance(this.p,a.origin)<=(this.rage?8:7)){a.hit=true;this.stacks=Math.min(3,this.stacks+1);this.fx.sound('paper-warning',this.p)}
        return
      case 'doll':{
        const d=this.dolls.find(d=>!d.hp)
        if(d){this.targets=[...this.targets,d.model];d.hp=100;d.end=this.elapsed+18;d.shot=this.elapsed+2.5;d.model.root.position.copy(a.target);d.model.root.visible=true;d.model.animate('idle',0)}
        a.hit=true;return
      }
      case 'surge':contact=!this.inSafe;break
      case 'diary':contact=true;break
      case 'sweep':contact=insideSector(this.p,a.origin,a.dir,4.5,Math.PI/2);break
      case 'slam':contact=insideLane(this.p,a.origin,a.dir,5,2.5);break
      case 'repel':contact=insideSector(this.p,a.origin,a.dir,3,Math.PI/3);break
      case 'wave':contact=insideSector(this.p,a.origin,a.dir,12,Math.PI/6)&&Math.abs(distance(this.p,a.origin)-12*phase/moves.wave.active)<.67;break
      case 'thread':
        if(a.doll?.hp){const p=a.doll.model.root.position;contact=insideLane(this.p,a.origin,facing(a.origin,p),distance(a.origin,p),1.25)}break
    }
    if(!contact)return
    a.hit=true
    const fixed=id==='diary'||id==='surge'
    const damage=id==='surge'?Math.round(moves.surge.damage*this.attackDamageMultiplier):moves[id].damage
    const result=this.resolvePlayerDamage({damage,knockdown:false,unblockable:fixed,soloImpact:id==='diary'?'finisher':id==='surge'?'heavy':undefined},a.origin,fixed?1:this.attackDamageMultiplier,1,fixed?'status-expiry':undefined,moves[id].label)
    if(result==='hit'){
      if(id==='diary')this.afflict()
      if(id==='surge'||id==='wave')this.infect(id==='surge'?50:30)
      if(id==='thread'&&a.doll)this.pull={doll:a.doll,left:.8}
    }
  }
}
