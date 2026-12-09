import { Vector3 } from 'three'
import { Battle,type SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import type { MonsterModel } from '../monster-model'
import { distance,facing,insideLane,insideSector } from '../wraith/geometry'
import { FootPlants } from './feet'
import { isRecordedMove, voiceCues } from './voices'
import { clips,dollFieldRadius,dollProjectile,earthCurseTuning,earthUtsumania,moves,threadBuff,type Move } from './config'
import { CurseVisuals,red,teal,violet } from './visuals'

type Doll={model:MonsterModel,hp:number,end:number,shot:number}
type Cast={id:Move,start:number,wind:number,origin:Vector3,dir:Vector3,target:Vector3,doll?:Doll,hit:boolean,fired:boolean,opened:boolean,landingLocked?:boolean}
const direction=(yaw:number)=>new Vector3(Math.sin(yaw),0,Math.cos(yaw))
const special=(id:Move)=>id==='diary'||id==='surge'||id==='leave'||id==='rage'
export class UtsumaniaBattle extends Battle {
  readonly visuals=new CurseVisuals()
  private feet=new FootPlants(this.monster.root)
  private dolls:Doll[]=[]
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
  attach(models:MonsterModel[]){
    this.targets=[this.monster]
    this.dolls=models.map(model=>({model,hp:0,end:0,shot:0}))
    for(const model of models)this.visuals.root.add(model.root)
    this.reset()
  }
  override reset(){
    super.reset()
    if(!this.visuals)return
    this.active=this.pull=this.last=undefined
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
  dispose(){
    for(const d of this.dolls){d.model.root.removeFromParent();d.model.dispose()}
    this.visuals.dispose();this.monster.dispose()
  }
  override update(...args:Parameters<Battle['update']>){
    super.update(...args)
    if(this.outcome && this.visuals.root.visible){this.visuals.root.visible=false;this.pull=undefined}
  }
  protected override afterOpponentStep(){
    if(this.outcome){this.visuals.root.visible=false;this.pull=undefined}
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
    let polluted=false
    this.dolls.forEach((d,i)=>{
      if(!d.hp)return
      if(this.elapsed>=d.end){this.removeDoll(d);return}
      const p=d.model.root.position,r=this.rage?dollFieldRadius.enraged:dollFieldRadius.normal
      this.visuals.fields[i].circle(p,r,violet);this.visuals.health(i,p,d.hp/100)
      polluted ||= distance(this.p,p)<=r
      if(this.elapsed>=d.shot&&!quiet){
        d.shot=this.elapsed+2.5
        const s=this.shots.find(s=>!s.owner)
        if(s){
          s.owner=d;s.angle=Math.atan2(this.p.x-p.x,this.p.z-p.z);s.end=this.elapsed+10
          s.mesh.visible=true;s.mesh.position.copy(p);s.mesh.position.y+=.82
          this.shotAt=this.elapsed;this.fx.sound('magic-shot',p,.43)
        }
      }else if(quiet)d.shot=Math.max(d.shot,this.elapsed+1)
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
      thread:this.dolls.some(x=>x.hp)?(near?38:7):0,wave:d>=4&&d<=12.5?26:0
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
    this.active=undefined;this.visuals.clearAttack()
  }
  private start(id:Move){
    this.feet.reset()
    const wind=moves[id].wind/(this.rage&&!special(id)?1.15:1)
    const dir=facing(this.m,this.p)
    this.active={id,start:this.elapsed,wind,origin:this.m.clone(),dir,target:this.p.clone(),hit:false,fired:false,opened:false}
    this.last===id?this.repeats++:this.repeats=1;this.last=id
    this.cooldown.set(id,this.elapsed+moves[id].cd*(this.rage&&!special(id)?.85:1))
    this.bossYaw=Math.atan2(dir.x,dir.z);this.monster.root.rotation.y=this.bossYaw
    this.setBoss('windup');this.callout=moves[id].label
    if(id==='doll')this.active.doll=this.dolls.find(d=>!d.hp)
    if(isRecordedMove(id))this.voice(id)
    if(id==='doll'&&this.rage)this.chain=['thread','wave']
    if(id==='sweep'&&this.rage)this.chain=['repel','leave']
    if(id==='thread')this.active.doll=this.dolls.filter(d=>d.hp).sort((a,b)=>distance(this.p,a.model.root.position)-distance(this.p,b.model.root.position))[0]
    if(id==='surge'){this.setupSafe();while(this.surgeAt<=this.elapsed)this.surgeAt+=30;this.callout+=' · 青緑の輪へ'}
    if(id==='diary'){this.pull=undefined;this.callout+=` · 体力${moves.diary.damage}以下は回復！`;for(const s of this.shots){s.owner=undefined;s.mesh.visible=false}}
    if(id==='rage'){this.rage=true;this.monster.setEnraged(true)}
    if(id==='leave')this.callout+=' · 円の外へ'
    this.fx.sound(id==='diary'?'paper-ultimate':id==='rage'?'paper-rage':id==='doll'?'utsu-cloth':special(id)?'beam-charge':'sword-charge',this.m,.66)
  }
  private advance(a:Cast,dt:number){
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
    const result=this.resolvePlayerDamage({damage,knockdown:false,unblockable:fixed},a.origin,fixed?1:this.attackDamageMultiplier,1,fixed?'status-expiry':undefined,moves[id].label)
    if(result==='hit'){
      if(id==='diary')this.afflict()
      if(id==='surge'||id==='wave')this.infect(id==='surge'?50:30)
      if(id==='thread'&&a.doll)this.pull={doll:a.doll,left:.8}
    }
  }
}
