import { Vector3 } from 'three'
import { Battle, type BattleInput, type SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import type { MonsterModel } from '../monster-model'
import { clamp, pointSegmentSquared, wrap, yawTo } from '../math'
import { distance, facing, insideLane, insideSector } from '../wraith/geometry'
import { ice, white, gold, red, violet, MakuaVisuals } from './visuals'
import { kit, matchupDamage, makuaTuning as tuning, mergeResult, mr4Makua, mr4MakuaDamage, mr4MakuaMatchup, prideDelta, type Form, type Move, type Result, verdictWall } from './config'
import { makuaVoice } from './voice'
import type { MakuaPose } from './rig'

const zero=new Vector3(), tau=Math.PI*2, range=30
const smooth=(t:number)=>{t=clamp(t,0,1);return t*t*(3-2*t)}
const part=(t:number,a:number,b:number)=>clamp((t-a)/(b-a),0,1)
const dir=(yaw:number)=>new Vector3(Math.sin(yaw),0,Math.cos(yaw))
const yaw=(v:Vector3)=>Math.atan2(v.x,v.z)
const standard=['peck','beam','snow','flash','tide','slide','taunt'] as const
const evil=['spikes','verdict','dragon','mirror','shatter','claws'] as const
const formLabel:Record<Form,string>={penguin:'ペンギン',hubris:'過信',turning:'反転中',demon:'悪魔',frenzy:'暴走',returning:'変身解除',fatigue:'疲労'}
type IceObstacle={key?:boolean;position:Vector3;wall:boolean;hp:number;max:number;born:number;end:number;solid:{x:number;z:number;radius:number;height:number}}
type Cast={altered?:boolean;coreHit?:boolean;coreDamage?:number;id:Move;t:number;last:number;end:number;scale:number;origin:Vector3;direction:Vector3;target:Vector3;points:Vector3[];
  result:Result;done:Set<number>;contact:Set<number>;phase:number;phaseAt:number;counterAt?:number;wall?:IceObstacle;hitCount:number;waveStarted:boolean;flashFollowup:boolean}
type WallRise={pos:Vector3;radius:number;angle:number}
type Front={center:Vector3;at:number;speed:number;max:number;water:boolean;cast:Cast;contact:boolean;walls:WallRise[]}
const untargeted=new Set<Move>(['hubris','flip','shrink','fatigue','frenzy'])

export class MakuaBattle extends Battle {
  get penguinHud() { return this }
  readonly visuals=new MakuaVisuals()
  form:Form='penguin'
  pride=0
  private defeatSpoken=false
  private prideStage=0
  private active?:Cast
  private cd=new Map<Move,number>()
  private hazards:IceObstacle[]=[]
  private fronts:Front[]=[]
  private patches:{point:Vector3;end:number}[]=[]
  private movement=new Vector3()
  private before=new Vector3()
  private slip=new Vector3()
  private throwPoint=new Vector3()
  private emission=new Vector3()
  private gapUntil=1.05
  private flashUntil=0
  private freezeUntil=0
  private freezeCount=0
  private statusSafeUntil=0
  private demonAt=Infinity
  private firstTransformed=false
  private lastLarge=-100
  private lastMove?:Move
  private hitAt=-100
  private staggerAt=-100
  private landing=0
  private flight=0
  private shape=0
  private chaseBlocked=0
  private speedAge=0
  private guardHabit=0
  private perfectHabit=0
  private rollHabit=0
  private swings=0
  private wavePush?:{dir:Vector3;until:number}
  private damageWindows=0
  private get demon(){return this.form==='demon'||this.form==='frenzy'||this.form==='returning'||this.form==='turning'&&this.shape>.33}
  get formName(){return formLabel[this.form]}
  get flashSeconds(){return Math.max(0,this.flashUntil-this.elapsed)}
  get freezeSeconds(){return Math.max(0,this.freezeUntil-this.elapsed)}
  override get canDrinkPotion(){return !this.flashSeconds&&!this.freezeSeconds&&super.canDrinkPotion}
  override get statusNotice(){
    return this.freezeSeconds? `凍結 ${this.freezeSeconds.toFixed(1)}秒 · 攻撃ボタン ${this.freezeCount}/6`:
      this.flashSeconds?`閃光で行動不能 ${this.flashSeconds.toFixed(1)}秒`:''
  }
  override get rageLabel(){return '悪魔形態'}
  override get cameraFlightHeight(){return this.flight+1.45*this.shape}
  override get fieldDarkness(){return this.form==='turning'?.10:this.form==='frenzy'?.075:0}
  override get movementPenalty(){return this.slip.lengthSq()>.16?.9:1}
  protected override get bossGroundRadius(){return this.flight>1.75?0:.78+.30*this.shape}
  protected override bossPartEnabled(p:MonsterModel['parts'][number]){return p===this.monster.parts[0]||this.shape>.34}
  protected override canInterruptBoss(){return false}
  protected override rangedBossDamage(damage:number,ranged:boolean){
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    const ratio=this.active?.id==='verdict'&&this.flight>2?(ranged?.5:0):1
    // Flatten the extreme full-charge/quick-shot spread for this ★1 matchup.
    const shot=id==='sniper'?damage<92?damage*1.58:damage>400?400+(damage-400)*.36:damage:damage
    const balance=this.monster.data.id===mr4Makua.id?mr4MakuaMatchup:matchupDamage
    return Math.round(shot*ratio*balance[id])
  }
  protected override sniperQuestDistanceScale(distance:number) {
    const normal=super.sniperQuestDistanceScale(distance)
    return this.monster.data.id===mr4Makua.id && distance<6 ? Math.max(.47,normal) : normal
  }
  private get coreClosesAt(){return 3.1-.35*(this.specific?.strength??0)}
  protected override acceptBossDamage(){return this.monster.root.visible}
  protected override onBossHit(_magic:boolean,damage:number,_part:MonsterModel['parts'][number],periodic=false){
    this.hitAt=this.elapsed
    const fatigue=this.active
    if(!periodic && fatigue?.id==='fatigue' && fatigue.altered && !fatigue.coreHit && fatigue.t>=.9 && fatigue.t<=this.coreClosesAt) {
      fatigue.coreDamage=(fatigue.coreDamage??0)+damage
      if(fatigue.coreDamage>=120+Math.round(40*this.specific!.strength)){
        fatigue.coreHit=true
        this.fx.sound('shield-break',this.m)
      }
    }
    if(this.active?.id==='taunt'&&this.active.t>=.7&&this.active.t<2.2&&this.active.counterAt===undefined){
      this.active.counterAt=this.active.t
      this.active.end=this.active.t+.52
      this.aim(this.active,facing(this.m,this.p));this.fx.sound('shield-on',this.m,.77)
    }
    if(!this.active&&damage>=255&&this.elapsed-this.staggerAt>5.5){
      this.staggerAt=this.elapsed;this.gapUntil=Math.max(this.gapUntil,this.elapsed+(this.demon?1.15:.97));this.callout='怯み'
    }
  }
  override reset(){
    if(this.visuals)this.removeIce()
    super.reset()
    if(!this.visuals)return // Battle calls reset during its constructor.
    this.defeatSpoken=false;this.prideStage=0
    this.active=this.lastMove=this.wavePush=undefined
    this.cd.clear();this.fronts.length=this.patches.length=0
    this.form='penguin';this.pride=0;this.firstTransformed=false;this.shape=this.flight=0
    this.gapUntil=1.05;this.flashUntil=this.freezeUntil=this.freezeCount=this.statusSafeUntil=0
    this.movement.set(0,0,0);this.slip.set(0,0,0);this.before.copy(this.p)
    this.demonAt=Infinity;this.lastLarge=this.hitAt=this.staggerAt=-100
    this.landing=this.speedAge=this.guardHabit=this.perfectHabit=this.rollHabit=this.swings=this.chaseBlocked=this.damageWindows=0
    this.monster.root.visible=true;this.visuals.clear();this.visuals.root.visible=false
    this.monster.poseMakua({motion:'idle',t:0,age:0,demon:0,lift:0})
  }
  override update(...args:Parameters<Battle['update']>){
    super.update(...args)
    if(this.outcome&&this.visuals.root.visible){
      this.visuals.clear();this.visuals.root.visible=false
      this.removeIce();this.fronts.length=this.patches.length=0
      this.wavePush=undefined;this.freezeUntil=this.flashUntil=0
      this.monster.root.visible=true
    }
  }
  override setSceneModelsVisible(visible:boolean){
    super.setSceneModelsVisible(visible)
    this.visuals.root.visible=visible&&!this.outcome
  }
  dispose(){
    this.removeIce();this.visuals.dispose();this.monster.dispose()
  }
  protected override animateBossDefeat(dt:number){
    if(!this.defeatSpoken){
      this.defeatSpoken=true
      this.fx.sound(makuaVoice[this.demon?'demon-defeat':'penguin-defeat'],this.m)
    }
    this.flight=Math.max(0,this.flight-dt*23)
    this.monster.root.visible=true
    this.monster.poseMakua({motion:'defeat',t:this.outcomeTime,age:this.elapsed+this.outcomeTime,demon:this.shape,lift:this.flight})
  }
  protected override readPlayerRestraint(input:BattleInput,dt:number){
    if(!this.flashSeconds&&!this.freezeSeconds)return false
    if(this.freezeSeconds){
      if(input.take('attack'))this.freezeCount++
      if(this.freezeCount>=tuning.freezePresses){
        this.freezeUntil=0
        this.fx.sound('crystal-burst',this.p);this.fx.ring(this.p,.26,1.1,.31,ice)
      }
    }
    this.holdPlayerRestraint(dt)
    input.clearCombatBuffer()
    return true
  }
  protected override onDodge(){this.rollHabit+=.62}
  private floor(p:Vector3){p.y=this.arena.height(p.x,p.z);return p}
  private valid(p:Vector3,r:number){return !this.arena.blocksGround(p.x,p.z,r)}
  private location(center:Vector3,r:number,heading:number){
    for(let j=0;j<24;j++){
      const angle=heading+(j%2?1:-1)*Math.ceil(j/2)*.26
      const proposed=this.floor(center.clone().addScaledVector(dir(angle),r*(1-Math.floor(j/12)*.23)))
      if(this.valid(proposed,.89))return proposed
    }
    const p=center.clone();this.arena.resolve(p,.89);return p
  }
  private removeIce(target?:IceObstacle){
    const remove=(o:IceObstacle)=>{
      const i=this.arena.obstacles.indexOf(o.solid)
      if(i>=0)this.arena.obstacles.splice(i,1)
    }
    if(target){remove(target);this.hazards=this.hazards.filter(o=>o!==target)}
    else{this.hazards.forEach(remove);this.hazards=[]}
  }
  private makeIce(pos:Vector3,wall:boolean,key=false){
    const r=wall?.88:.54
    let p=pos.clone()
    if(wall&&!this.valid(p,r+.32))p=this.location(p,1.85,Math.atan2(-p.x,-p.z))
    if(!this.valid(p,r+.18)||distance(p,this.m)<r+1.1)return
    if(distance(p,this.p)<r+.50){
      const pushed=p.clone().addScaledVector(facing(p,this.p),r+.53)
      if(!this.valid(pushed,.46)||distance(pushed,this.m)<this.bossGroundRadius+.45)return
      this.p.copy(this.floor(pushed))
    }
    if(!wall){
      const spikes=this.hazards.filter(o=>!o.wall)
      if(spikes.length>=tuning.spikeLimit)this.removeIce(spikes[0])
    }
    this.placeIce(p,wall,r,key)
  }
  private placeIce(p:Vector3,wall:boolean,r:number,key=false){
    const max=wall?verdictWall.hp:60, solid={x:p.x,z:p.z,radius:r,height:wall?verdictWall.height:1.45}
    this.arena.obstacles.push(solid)
    this.hazards.push({key,position:this.floor(p),wall,hp:max,max,born:this.elapsed,end:this.elapsed+(wall?verdictWall.lifetime:8),solid})
  }
  private raiseVerdictWall(w:WallRise){
    // Fixed segments may touch their neighbours. Do not use valid() to place
    // them: overlapping collision circles are what close seams in the ring.
    this.placeIce(w.pos,true,verdictWall.radius)
    const ringRadius=Math.hypot(w.pos.x,w.pos.z)
    for(const [actor,r] of [[this.p,.44],[this.m,Math.max(.78,this.bossGroundRadius)]] as const){
      const angle=yaw(actor), inside=ringRadius-verdictWall.radius-r-.08
      if(Math.abs(wrap(angle-w.angle))<=tau/verdictWall.segments && Math.hypot(actor.x,actor.z)>inside){
        actor.x=Math.sin(angle)*inside;actor.z=Math.cos(angle)*inside
        this.arena.resolve(actor,r)
      }
    }
    this.visuals.spray(w.pos,zero,4,this.elapsed,ice,4)
  }
  private breakIce(o:IceObstacle,impact=false){
    this.removeIce(o)
    this.fx.sound('crystal-burst',o.position)
    this.visuals.spray(o.position,zero,23,this.elapsed,ice,impact?10:5)
    if(impact)this.fx.hitstop=Math.max(this.fx.hitstop,.05)
  }
  private strikeObstacle(o:IceObstacle,damage:number){
    const dealt=Math.min(o.hp,Math.max(1,Math.round(damage)))
    o.hp-=dealt
    const center=o.position.clone().add(new Vector3(0,o.wall?1.21:.69,0))
    this.fx.hit(center,dealt,o.wall?'氷壁':'つらら',ice,false,false,'hit-armor')
    if(o.hp<=0)this.breakIce(o)
    return dealt
  }
  protected override strikeRangedObstacle(a:Vector3,b:Vector3,damage:number){
    const o=this.hazards.filter(o=>pointSegmentSquared(o.position.clone().add(new Vector3(0,o.wall?1.2:.65,0)),a,b)<(o.solid.radius+.12)**2)
      .sort((x,y)=>distance(x.position,a)-distance(y.position,a))[0]
    return !!o&&!!this.strikeObstacle(o,damage)
  }
  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,_spell?:string,context?:SecondaryStrike){
    if(context?.target && context.target!==this.monster)return 0
    let total=0
    for(const o of this.hazards.slice()){
      if(targets?.has(o))continue
      const center=o.position.clone().add(new Vector3(0,o.wall?1.12:.66,0)), r=o.solid.radius+.25
      if((volume?.(center,r)??this.strikeDistanceSquared(center)/r**2)>1)continue
      targets?.add(o);total+=this.strikeObstacle(o,damage)
      if(!area)break
    }
    return total
  }
  protected override updateBoss(dt:number){
    this.specific?.tick(this.elapsed,!!this.active?.altered)
    this.visuals.root.visible=true;this.visuals.beginFrame()
    const delta=this.delta.subVectors(this.p,this.before).setY(0)
    this.movement.lerp(delta.multiplyScalar(1/dt),Math.min(1,dt*9))
    this.before.copy(this.p)
    const decay=Math.exp(-dt*.48)
    this.guardHabit=this.guardHabit*decay+(this.guarding?dt:0)
    this.perfectHabit*=decay;this.rollHabit*=decay
    this.swings=this.swings*decay+(['swing','skill','charge','cast'].includes(this.playerState)?dt:0)
    if(this.wavePush){
      if(this.elapsed>=this.wavePush.until)this.wavePush=undefined
      else{
        const travel=22*dt
        const probe=this.p.clone().addScaledVector(this.wavePush.dir,travel)
        if(!this.valid(probe,.44))this.wavePush=undefined
        else this.moveEntity(this.p,this.wavePush.dir,travel,.44,this.m,this.bossGroundRadius)
      }
    }
    this.patches=this.patches.filter(p=>this.elapsed<p.end)
    const icy=this.patches.some(e=>distance(this.p,e.point)<.85)
    if(icy&&this.playerState==='free'&&!this.flashSeconds&&!this.freezeSeconds){
      if(this.movement.lengthSq()>.5)this.slip.lerp(this.movement,dt*4)
      this.slip.multiplyScalar(Math.exp(-dt*3.5))
      this.moveEntity(this.p,this.slip,dt*.23,.44,this.m,this.bossGroundRadius)
    }else this.slip.multiplyScalar(Math.exp(-dt*14))
    for(const h of this.hazards.slice())if(this.elapsed>=h.end)this.removeIce(h)
    for(const front of this.fronts)this.wave(front,dt)
    this.fronts=this.fronts.filter(f=>this.elapsed<f.at+f.max/f.speed+.3)
    if(this.outcome)return
    if(this.active)this.advance(this.active,dt)
    else this.decide(dt)
    if(this.form==='hubris'){
      this.visuals.haloAt(this.m,this.elapsed,gold)
      if(this.elapsed>=this.landing&&this.active?.id!=='beam'){
        this.landing=this.elapsed+.1;this.visuals.spray(this.m,zero,3,this.elapsed,gold,1.6,2)
      }
    }
    if(this.freezeSeconds)this.visuals.encased(this.p,this.elapsed,this.freezeCount/tuning.freezePresses)
    if(this.flashSeconds>4.68)this.visuals.dazzle(this.p,tuning.flashSeconds-this.flashSeconds)
    for(const h of this.hazards)if(h.key){
      this.emission.copy(h.position).y+=1.45
      this.visuals.sphere(this.emission,.22+.055*Math.sin(this.elapsed*7),this.elapsed,gold)
    }
    this.visuals.solidMeshes(this.hazards,this.elapsed)
    this.visuals.update(dt,this.elapsed)
  }
  private turnTo(desired:number,max:number){
    const angle=wrap(desired-this.bossYaw)
    this.bossYaw+=clamp(angle,-max,max);this.monster.root.rotation.y=this.bossYaw
    return angle
  }
  private stride(v:Vector3,speed:number,dt:number,r=this.bossGroundRadius){
    this.moveEntity(this.m,v,speed*dt,r,this.p,.44)
  }
  private decide(dt:number){
    const d=distance(this.m,this.p), look=facing(this.m,this.p), angle=this.turnTo(yaw(look),(this.demon?6:5.3)*dt)
    const first=!this.firstTransformed&&(this.elapsed>=tuning.firstTransformAt||this.bossHp<=this.monster.data.hp*tuning.firstTransformHp)
    if(!this.flashSeconds&&!this.freezeSeconds){
      if(this.form==='penguin'&&this.pride>=tuning.hubrisAt&&this.pride<tuning.prideLimit)return this.start('hubris')
      if(!this.demon && (first||this.pride>=tuning.prideLimit))return this.start('flip')
      if(this.demon&&this.elapsed+1e-8>=this.demonAt+tuning.demonDuration)return this.start('frenzy')
    }
    const speed=this.demon?tuning.demonSpeed:tuning.penguinSpeed
    const stagger=this.elapsed-this.staggerAt
    const afterHit=this.elapsed-this.hitAt
    let motion:MakuaPose['motion']=stagger<(this.demon?1.15:.97)?'stagger':afterHit<.30?'hit':Math.abs(angle)>.51?'turn':'idle'
    let t=motion==='stagger'?stagger:motion==='hit'?afterHit:0
    if((motion==='turn'||motion==='idle')&&d>(this.demon?3.5:2.65)&&this.mayStartAttack){
      const wanted=look.clone()
      const probe=this.m.clone().addScaledVector(wanted,1.3)
      if(!this.valid(probe,this.bossGroundRadius)){
        const side=angle<0?-1:1
        this.chaseBlocked+=dt
        const alternate=dir(yaw(wanted)+(this.chaseBlocked<.7?side:-side)*1.19)
        wanted.copy(alternate)
      }else this.chaseBlocked=0
      this.stride(wanted,speed*(this.flashSeconds?.39:d>6.1?1:.71),dt)
      motion=d>6.1?'run':'walk';this.speedAge+=dt
      if(this.form==='hubris')this.visuals.afterimage(this.m,wanted,this.elapsed,false)
    }
    this.setBoss(motion==='run'||motion==='walk'?'approach':motion==='stagger'?'stagger':motion==='hit'?'hit':'idle')
    this.pose(motion,t,0,0,angle)
    if(this.elapsed+1e-8<this.gapUntil||this.flashSeconds||this.freezeSeconds||!this.mayStartAttack)return
    const weights:Partial<Record<Move,number>>=this.demon?{
      claws:d<5.0?46:0,dragon:d<6.1?22+12*this.guardHabit:0,
      spikes:d<18?22+12*this.movement.length()+12*this.rollHabit:0,mirror:d>=3.4?39:9,
      verdict:!this.damageWindows&&this.elapsed-this.demonAt>3.3&&this.elapsed-this.demonAt<11?60:0,
      shatter:this.nearWall()?51:0,
    }:{
      peck:d<3.75?56:0,beam:d<16?d>4?39+10*this.guardHabit+5*this.perfectHabit:13:0,
      snow:d<9.8?d>2.7?35:12:0,slide:d>4.2&&d<17?46:0,
      taunt:d<5.4?14+31*this.swings:3,
      flash:d<15&&this.elapsed>=this.statusSafeUntil?d>4?21:12:0,tide:d>6?28:9,
    }
    const options=(this.demon?evil:standard).map(id=>{
      let w=weights[id]??0
      if(this.elapsed<(this.cd.get(id)??0))w=0
      if(this.lastMove===id)w*=.23
      if('large' in kit[id]&&this.elapsed-this.lastLarge<(this.demon?5.8:5.2))w=0
      return {id,w}
    })
    const total=options.reduce((value,x)=>value+x.w,0)
    if(total>0){
      let roll=Math.random()*total
      const move=options.find(x=>x.w>0&&(roll-=x.w)<0)
      if(move)return this.start(move.id)
    }
    this.gapUntil=this.elapsed+.18
    if(this.form==='penguin'||this.form==='hubris')this.callout=''
  }
  private nearWall(){
    return this.hazards.filter(h=>h.wall&&distance(this.m,h.position)<10&&distance(h.position,this.p)<12)
      .sort((a,b)=>distance(a.position,this.p)-distance(b.position,this.p))[0]
  }
  private start(id:Move,flashFollowup=false){
    const data=kit[id], scale=this.form==='hubris'&&['peck','beam','snow','slide'].includes(id)?tuning.hubrisTempo:1
    const c:Cast={id,t:0,last:-1,end:data.time,scale,origin:this.m.clone(),target:this.p.clone(),direction:facing(this.m,this.p),
      points:[],result:'miss',done:new Set(),contact:new Set(),phase:0,phaseAt:0,hitCount:0,waveStarted:false,flashFollowup}
    const key=id==='spikes'
    if(key && this.specific?.cue===id){
      const side=dir(yaw(c.direction)+Math.PI/2)
      c.points=[0,1,-1].map((n)=>this.floor(c.target.clone().addScaledVector(c.direction,2.5).addScaledVector(side,n*1.72)))
    }
    c.altered=this.specific?.begin(id,!this.flashSeconds && !this.freezeSeconds && !flashFollowup && (id!=='spikes' || (this.demon && !this.hazards.some(h=>h.wall) && c.points.every(p=>this.valid(p,1.15)) && [0,1,2,3,4].every(step=>this.valid(c.target.clone().addScaledVector(c.direction,-step),.75)))))
    if(!c.altered && key)c.points=[]
    if(c.altered && id==='beam')c.end=2.2+1.3*c.scale
    this.active=c
    const startVoice=id==='verdict'?'rise':id==='dragon'||id==='mirror'||id==='shatter'?'claws':id
    this.fx.sound(makuaVoice[startVoice],this.m)
    if(!untargeted.has(id)){
      this.cd.set(id,this.elapsed+data.cd)
      this.lastMove=id
      if('large' in data)this.lastLarge=this.elapsed
    }
    if(id==='hubris'){this.form='hubris';this.fx.sound('shield-on',this.m)}
    if(id==='flip'){this.form='turning';this.firstTransformed=true;this.pride=100;this.callout='自尊心崩壊'}
    if(id==='frenzy')this.form='frenzy'
    if(id==='shrink')this.form='returning'
    if(id==='fatigue')this.form='fatigue'
    if(id==='shatter')c.wall=this.nearWall()
    if(id==='verdict')this.damageWindows++
    const unavoidable=data.guards.some(x=>!x)
    this.setBoss(id==='flip'||id==='frenzy'?'rage':'windup')
    this.callout=(flashFollowup?'閃光追撃 · ': '')+data.label+(unavoidable?' · '+(id==='claws'?'2撃目はガード不可':'ガード不可'):'')
    this.fx.sound(id==='flip'?'wyvern-roar':id==='hubris'?'shield-on':unavoidable?'paper-warning':id==='beam'?'beam-charge':'magic-charge',this.m,.85)
  }
  private once(c:Cast,token:number,at:number,run:()=>void){
    if(c.t+1e-8<at||c.done.has(token))return
    c.done.add(token);run()
  }
  private aim(c:Cast,direction:Vector3){
    c.direction.copy(direction);this.turnTo(yaw(direction),Math.PI)
  }
  private track(c:Cast,dt:number,rps:number){
    this.turnTo(yawTo(this.m,this.p),dt*rps)
    c.direction.copy(dir(this.bossYaw))
  }
  private pose(motion:MakuaPose['motion'],t:number,lift=this.flight,phase?:number,turn=0,heading=0){
    this.flight=lift
    const age=motion==='run'||motion==='walk'?this.speedAge:this.elapsed*(this.form==='hubris'?1.36:1)
    this.monster.poseMakua({motion,t,age,demon:this.shape,lift,phase,turn,heading,altered:this.active?.altered})
  }
  private hit(c:Cast,id:number,source:Vector3,test:boolean,overrideDamage?:number){
    if(!test||c.contact.has(id))return
    c.contact.add(id)
    const flashFollowup=c.flashFollowup&&c.id==='tide'&&id===0
    if(!flashFollowup&&(this.flashSeconds||this.freezeSeconds))return
    const {guards}=kit[c.id]
    const damage=(this.monster.data.id===mr4Makua.id?mr4MakuaDamage[c.id]:undefined)??kit[c.id].damage
    const raw=overrideDamage??damage[id]??damage[0]??0, guard=guards[id]??guards[0]??false
    const precise=this.preciseGuardReady&&!this.playerCollisionImmune
    if(!flashFollowup&&this.playerHitImmune&&!this.playerCollisionImmune)return
    const result=this.resolvePlayerDamage({damage:raw,foresight:!['beam','verdict','flash'].includes(c.id),knockdown:false,unblockable:!guard,
      soloImpact:flashFollowup?'strong':c.id==='frenzy'&&id<3?'light':undefined,nonDamaging:raw===0,guardDamage:c.id==='tide'||c.id==='flash'?0:undefined,
      lightReaction:c.id==='claws'&&id===0?{stun:.22,immunity:.36}:{stun:c.id==='flash'?0:.30,immunity:.42}},
      source,1,1,flashFollowup?'status-expiry':undefined,flashFollowup?'閃光追撃 · 海王玉':kit[c.id].label)
    let outcome:Result='miss'
    if(!result){if(this.playerCollisionImmune)outcome='evaded'}
    else if(result==='hit'){
      outcome='hit';c.hitCount++
      if(c.id==='flash'){
        this.fx.sound(makuaVoice['flash-hit'],this.m)
        this.flashUntil=this.elapsed+tuning.flashSeconds;this.statusSafeUntil=this.flashUntil+3
      }else if(c.id==='verdict'&&id===0&&this.elapsed>=this.statusSafeUntil){
        this.freezeCount=0;this.freezeUntil=this.elapsed+tuning.freezeSeconds;this.statusSafeUntil=this.freezeUntil+2.9
      }
    }else {
      outcome=precise?'perfect':'guarded'
      if(precise)this.perfectHabit+=1.5
    }
    if(c.id==='tide'&&(outcome==='hit'||outcome==='guarded')){
      this.wavePush={dir:flashFollowup?facing(this.m,this.p):facing(source,this.p),until:this.elapsed+2.0}
    }
    c.result=mergeResult(c.result,outcome)
  }
  private emotion(n:number){
    this.pride=clamp(this.pride+n,0,tuning.prideLimit)
    const level=this.pride>=85?3:this.pride>=55?2:this.pride>=25?1:0
    if(level>this.prideStage){
      this.prideStage=level
      this.fx.sound([makuaVoice.doubt,makuaVoice.worry,makuaVoice.wrath][level-1],this.m)
    }
  }
  private finish(c:Cast){
    const id=c.id
    this.active=undefined
    this.flight=0;this.monster.root.visible=true
    this.gapUntil=this.elapsed+(c.altered?this.specific!.opening:this.demon?.56:.48)
    if(id==='flip'){this.fx.sound(makuaVoice.demon,this.m);this.form='demon';this.rage=true;this.shape=1;this.demonAt=this.elapsed;this.damageWindows=0;this.gapUntil=this.elapsed+.55}
    if(id==='frenzy')return this.start('shrink')
    if(id==='shrink'){this.rage=false;this.shape=0;return this.start('fatigue')}
    if(id==='fatigue'&&c.altered&&!c.coreHit)return this.start('flip')
    if(id==='fatigue'){this.prideStage=0;this.form='penguin';this.pride=0;this.callout='';this.lastLarge=this.elapsed;return}
    if(id==='taunt'&&c.counterAt===undefined)this.emotion(15)
    else if((standard as readonly Move[]).includes(id))this.emotion(prideDelta[c.result])
    // The normal cooldown and AI gate still apply to standalone tides. A flash hit
    // chains directly from the landing recovery, while the hunter is still blinded.
    if(id==='flash'&&c.result==='hit'&&this.flashSeconds)return this.start('tide',true)
    if(id==='verdict')this.gapUntil=this.elapsed+1.12
    if(!untargeted.has(id))this.callout=''
  }
  private advance(c:Cast,dt:number){
    c.last=c.t;c.t+=dt*c.scale
    const t=c.t,id=c.id
    const time=kit[id].hits[0]??.65
    if(id!=='flip'&&id!=='frenzy'&&id!=='shrink'&&id!=='fatigue')this.setBoss(t<time?'windup':t<c.end-.4?'attack':'recovery')
    switch(id){
      case 'flip':{
        this.shape=smooth(part(t,.87,2.07))
        this.pose(id,t,0)
        this.once(c,90,.37,()=>this.fx.sound(makuaVoice.invert,this.m))
        this.once(c,91,.86,()=>{this.fx.sound(makuaVoice.extend,this.m);this.fx.sound('wyvern-freeze',this.m);this.fx.ring(this.m,.3,3.4,.66,violet)})
        this.once(c,92,2.75,()=>{this.fx.sound('vortex',this.m);this.fx.shake=.26})
        if(t>.81&&t<2.9&&Math.floor(t*24)!==Math.floor(c.last*24))this.visuals.spray(this.m,zero,6,this.elapsed,t<1.8?violet:ice,3.5,1.2)
        break
      }
      case 'shrink':{
        this.shape=1-smooth(part(t,.78,1.68))
        this.pose(id,t,0)
        if(t>.36&&t<1.7&&Math.floor(t*20)!==Math.floor(c.last*20))this.visuals.spray(this.m,zero,6,this.elapsed,violet,3,2.6)
        this.once(c,92,2.25,()=>{this.fx.ring(this.m,.2,1.45,.4,ice);this.fx.sound('earth-slam',this.m,.65)})
        break
      }
      case 'fatigue': this.pose(id,t);if(c.altered && t>=.9 && t<=this.coreClosesAt){
        this.monster.emitter('InversionPivot',this.emission);this.emission.y+=.45
        this.visuals.sphere(this.emission,.28+.09*Math.sin(t*8),this.elapsed,c.coreHit?gold:white)
      }
        if(c.altered && !c.coreHit && t>=1.75){
          const radius=Math.max(0,t-2.55)*this.specific!.pattern.coreWaveSpeed
          if(t<2.55)this.visuals.warningsCircle(this.m,1.35,part(t,1.75,2.55))
          else {
            this.visuals.waveRing(this.m,radius)
            this.hit(c,7,this.m,Math.abs(distance(this.p,this.m)-radius)<=.65,22)
          }
        }
        break
      case 'hubris':{
        this.pose(id,t)
        this.once(c,91,.93,()=>{this.visuals.spray(this.m,zero,33,this.elapsed,gold,5,1.7);this.fx.ring(this.m,.32,3.25,.60,gold)})
        break
      }
      case 'peck':{
        if(t<.30)this.track(c,dt,3.5)
        if(t>=.33&&t<=.46)this.stride(c.direction,4.1*c.scale,dt)
        this.pose(id,t)
        this.once(c,0,kit.peck.hits[0],()=>{
          this.hit(c,0,this.m,insideSector(this.p,this.m,c.direction,2.95,.79))
          this.visuals.spray(this.m.clone().addScaledVector(c.direction,1.25).add(new Vector3(0,.92,0)),c.direction,7,this.elapsed,white,2.3)
          this.fx.sound('beast-swipe',this.m,.72)
        })
        break
      }
      case 'beam':{
        const area=c.altered?this.specific!.definition.damage.area:undefined
        const reach=area?.shape==='lane'?area.lengthM:range
        const followTime=(t-2.2)/c.scale
        if(t<2.19)this.track(c,dt,t<.80?3.0:.66)
        this.pose(id,t)
        this.monster.emitter('InversionPivot',this.emission).addScaledVector(c.direction,.48).y+=.36
        if(t<.88){
          this.visuals.warningsLane(this.m,c.direction,reach,2.0,part(t,0,.88))
          this.visuals.sphere(this.emission,.11+.52*smooth(t/.88),this.elapsed,ice)
        }else if(c.altered && t>=2.20 && followTime<.98){
          const width=this.specific!.pattern.beamSideWidth
          const side=dir(yaw(c.direction)+Math.PI/2)
          for(const sign of [-1,1]){
            const origin=this.throwPoint.copy(this.m).addScaledVector(side,sign*2.65)
            this.visuals.warningsLane(origin,c.direction,reach,width,followTime<.8?part(followTime,0,.8):1,followTime<.8?red:gold)
            if(followTime>=.8&&followTime<.98)this.hit(c,3,origin,insideLane(this.p,origin,c.direction,reach,width))
          }
        }else if(t<2.37){
          const end=this.emission.clone().addScaledVector(c.direction,reach)
          this.visuals.jet(this.emission,end,(.73+.03*Math.sin(t*14))*(1-.83*part(t,2.18,2.37)),this.elapsed)
          if(Math.floor(t*39)!==Math.floor(c.last*39))this.visuals.spray(this.emission,c.direction,2,this.elapsed,ice,13,4)
        }
        this.once(c,91,.89,()=>this.fx.sound('beam-release',this.m))
        kit.beam.hits.forEach((h,i)=>this.once(c,i,h,()=>this.hit(c,i,this.m,insideLane(this.p,this.m,c.direction,reach,2.0))))
        if(c.altered)this.once(c,93,2.2+.8*c.scale,()=>this.fx.sound('beam-release',this.m))
        break
      }
      case 'snow':{
        if(t<.73)this.track(c,dt,2.3)
        this.pose(id,t)
        this.monster.emitter('InversionPivot',this.emission).addScaledVector(c.direction,.49).y+=.26
        if(t<1.1)this.visuals.warningsCircle(this.m,9.4,part(t,.38,1.10),.66,yaw(c.direction))
        else if(t<2.23){
          if(Math.floor(t*41)!==Math.floor(c.last*41)){
            for(const a of [-.57,-.28,0,.28,.57])this.visuals.spray(this.emission,dir(yaw(c.direction)+a),3,this.elapsed,white,10.4,4)
          }
          this.hit(c,0,this.m,insideSector(this.p,this.m,c.direction,9.4,.66))
        }
        this.once(c,91,1.1,()=>this.fx.sound('wyvern-freeze',this.m))
        break
      }
      case 'flash': case 'tide':this.throwOrb(c,dt);break
      case 'slide':{
        if(t<.42)this.track(c,dt,4)
        if(t<.60)this.visuals.warningsLane(this.m,c.direction,10.4,2.7,part(t,0,.6))
        if(t>=.60&&t<1.4){
          const previous=this.m.clone()
          this.stride(c.direction,12,dt)
          if(distance(previous,this.m)>.015&&(!this.patches.length||distance(this.patches.at(-1)!.point,this.m)>.63)){
            this.patches.push({point:this.m.clone(),end:this.elapsed+4})
            this.fx.ring(this.m,.46,.77,4,0x64cafe,.22);this.visuals.spray(this.m,c.direction,4,this.elapsed,ice,2.1)
          }
          this.hit(c,0,this.m,distance(this.m,this.p)<1.43)
        }
        this.pose(id,t,.26*Math.sin(Math.PI*part(t,.34,.60)))
        this.once(c,91,.60,()=>this.fx.sound('air-pressure',this.m))
        break
      }
      case 'taunt':{
        if(t<.41)this.track(c,dt,7)
        const ct=c.counterAt===undefined?0:t-c.counterAt
        this.pose(id,t,0,ct)
        if(ct>.12&&ct<.24)this.stride(c.direction,5.2,dt)
        if(c.counterAt!==undefined)this.once(c,0,c.counterAt+.20,()=>{
          this.fx.sound(makuaVoice.counter,this.m)
          this.fx.sound('beast-swipe',this.m);this.hit(c,0,this.m,insideSector(this.p,this.m,c.direction,3.5,.91))
        })
        break
      }
      case 'spikes':{
        if(!c.altered&&t<.8)this.track(c,dt,3)
        this.pose(id,t)
        if(c.altered) {
          this.visuals.warningsLane(c.target,dir(yaw(c.direction)+Math.PI),4,1.5,1,white)
          this.visuals.sphere(c.points[0],.36+.06*Math.sin(t*8),this.elapsed,gold)
          if(t<1.25)for(const gate of c.points.slice(0,3))this.visuals.warningsCircle(gate,.7,part(t,0,1.25))
          this.once(c,88,1.25,()=>c.points.slice(0,3).forEach((gate,i)=>this.makeIce(gate,false,i===0)))

        }
        const area=c.altered?this.specific!.definition.damage.area:undefined
        const radius=area?.shape==='circle'?this.specific!.pattern.spikeRadius:1.65
        kit.spikes.hits.forEach((h,i)=>{
          this.once(c,60+i,h-.65,()=>{
            const p=this.p.clone().addScaledVector(this.movement,Math.min(.46,1.8/Math.max(.01,this.movement.length())))
            this.arena.resolve(p,1.44);c.points[i+(c.altered?3:0)]=this.floor(p);this.fx.sound('crystal',p,.80)
          })
          const p=c.points[i+(c.altered?3:0)]
          if(!p)return
          if(t<h){
            this.visuals.warningsCircle(p,radius,part(t,h-.65,h))
            if(t>h-.24)this.visuals.dropSpike(i,p,part(t,h-.24,h))
          }
          this.once(c,i,h,()=>{
            this.hit(c,i,p,distance(this.p,p)<=radius)
            this.makeIce(p,false);this.visuals.spray(p,zero,19,this.elapsed,ice,7)
            this.fx.ring(p,.22,2,.32,white);this.fx.sound('crystal-burst',p)
          })
        })
        break
      }
      case 'verdict':this.verdict(c,dt);break
      case 'dragon':{
        this.pose(id,t)
        this.monster.root.visible=t<.47||t>=1.71
        if(t>=.48&&t<.95){this.visuals.warningsCircle(c.origin,5.5,part(t,.48,.95));this.visuals.sigil(c.origin,5.5,t)}
        if(t>=.75&&t<1.66)this.visuals.wyrm(c.origin,5.5,t-.75)
        this.once(c,91,.45,()=>this.visuals.spray(this.m,zero,27,this.elapsed,ice,5))
        this.once(c,0,.95,()=>{this.hit(c,0,c.origin,distance(this.p,c.origin)<=5.5);this.fx.sound('wyvern-spiral',this.m)})
        this.once(c,92,1.72,()=>this.visuals.spray(this.m,zero,22,this.elapsed,violet,5))
        break
      }
      case 'mirror':this.mirror(c,dt);break
      case 'shatter':{
        if(c.wall&&this.hazards.includes(c.wall)){
          const w=c.wall
          if(t<.8){this.turnTo(yawTo(this.m,w.position),dt*7);c.direction.copy(facing(this.m,w.position))}
          if(t>=.80&&t<1.20&&distance(this.m,w.position)>w.solid.radius+this.bossGroundRadius+.08)this.stride(c.direction,16.6,dt)
          // Rim panels send the fragments back into the playable arena.
          const shards=w.solid.radius===verdictWall.radius?facing(w.position,zero):c.direction
          if(t<1.20&&t>.43)this.visuals.warningsCircle(w.position,8.8,part(t,.43,1.2),.49,yaw(shards))
          this.once(c,0,1.20,()=>{
            this.hit(c,0,w.position,insideSector(this.p,w.position,shards,8.8,.49))
            for(const a of [-.45,-.22,0,.22,.45])this.visuals.spray(w.position,dir(yaw(shards)+a),9,this.elapsed,ice,12)
            this.breakIce(w,true)
          })
        }
        this.pose(id,t)
        break
      }
      case 'claws':{
        if(t<.47||t>.93&&t<1.17)this.track(c,dt,t<.47?4:2.3)
        if(t>=.53&&t<=.74)this.stride(c.direction,3.2,dt)
        if(t<.75)this.visuals.warningsCircle(this.m,4.45,part(t,0,.75),1.02,yaw(c.direction))
        if(t>=.88&&t<1.36)this.visuals.warningsCircle(this.m,5.05,part(t,.88,1.36),1.30,yaw(c.direction))
        this.pose(id,t,0,0,0,Math.PI*Math.sin(Math.PI*part(t,.85,1.63))**2)
        kit.claws.hits.forEach((h,i)=>this.once(c,i,h,()=>{
          this.hit(c,i,this.m,insideSector(this.p,this.m,c.direction,i?5.05:4.45,i?1.30:1.02))
          this.fx.sound(i?'metal-swipe':'beast-swipe',this.m)
          this.monster.emitter(i?'WristL':'WristR',this.emission)
          this.visuals.spray(this.emission,c.direction,19,this.elapsed,i?violet:ice,6)
        }))
        break
      }
      case 'frenzy':this.frenzy(c,dt);break
    }
    if(c.t+1e-8>=c.end && (id!=='tide'||!this.fronts.some(f=>f.cast===c)))this.finish(c)
  }
  private throwOrb(c:Cast,dt:number){
    const t=c.t,water=c.id==='tide', release=water?2.50:1.87, impact=water?3:2.3, descent=water?4.07:3.23
    const height=(water?9:7)*smooth(part(t,.66,water?1.4:1.29))*(1-smooth(part(t,impact,descent)))
    if(t<release-.02)this.track(c,dt,3.1)
    this.pose(c.id,t,height)
    const start=this.monster.emitter('InversionPivot',this.emission).addScaledVector(c.direction,water?.62:.80).add(new Vector3(0,.75,0))
    this.once(c,91,water?1.42:1.32,()=>{this.fx.sound('magic-charge',this.m);this.visuals.spray(start,zero,11,this.elapsed,water?ice:gold,3)})
    this.once(c,92,release,()=>{
      c.target.copy(this.p)
      if(!c.flashFollowup){
        c.target.addScaledVector(this.movement,water?.13:.10)
        this.arena.resolve(c.target,water?2.25:.84)
      }
      this.floor(c.target);this.throwPoint.copy(start)
      this.fx.sound('magic-shot',this.m,.90)
    })
    if(t>=1.29&&t<impact){
      const q=t<release?start:this.throwPoint.clone().lerp(c.target,part(t,release,impact)**1.11)
      this.visuals.sphere(q,(water?1.37:.60)*(.18+.82*smooth(part(t,1.29,release))),this.elapsed,water?ice:gold)
    }
    if(t>=release&&t<impact)this.visuals.warningsCircle(c.target,water?3.2:8.2,part(t,release,impact))
    this.once(c,0,impact,()=>{
      this.fx.ring(c.target,.24,water?4.2:8.2,water?.62:.31,water?ice:gold)
      this.fx.sound(water?'mud-splash':'crystal-burst',c.target)
      this.fx.shake=Math.max(this.fx.shake,water?.28:.14)
      this.visuals.spray(c.target,zero,water?37:24,this.elapsed,water?ice:gold,water?8:5)
      if(water){
        this.makeFront(c,c.target,15.6,true)
        // The crest starts at zero radius. Register contact now so the expanding
        // wave cannot hit a second time, including at the very edge of the arena.
        if(c.flashFollowup)this.hit(c,0,c.target,true)
      }else this.hit(c,0,c.target,distance(this.p,c.target)<=8.2&&this.elapsed>=this.statusSafeUntil)
    })
    this.once(c,93,descent,()=>this.visuals.spray(this.m,zero,16,this.elapsed,ice,3.6))
  }
  private makeFront(c:Cast,center:Vector3,speed:number,water:boolean){
    c.waveStarted=true
    const walls:WallRise[]=[]
    if(!water){
      for(const o of this.hazards.slice())if(o.wall)this.removeIce(o)
      for(let i=0;i<verdictWall.segments;i++){
        const angle=i*tau/verdictWall.segments
        const pos=this.floor(dir(angle).multiplyScalar(this.arena.radius-verdictWall.inset))
        walls.push({pos,angle,radius:distance(pos,center)})
      }
      walls.sort((a,b)=>b.radius-a.radius)
    }
    this.fronts.push({center:center.clone(),at:this.elapsed,speed,max:this.arena.radius+Math.hypot(center.x,center.z)+1,water,cast:c,contact:false,walls})
  }
  private wave(f:Front,dt:number){
    const r=(this.elapsed-f.at)*f.speed
    const previous=Math.max(0,r-f.speed*dt), d=distance(this.p,f.center)
    if(r<f.max)this.visuals.sheet(f.center,r,this.elapsed,f.water)
    if(!f.contact&&d<=r+.48&&d>=previous-(f.water?1.1:.71)){
      f.contact=true;this.hit(f.cast,f.water?0:2,f.center,true)
    }
    if(f.walls.length&&r>=f.walls[f.walls.length-1].radius&&!f.cast.done.has(170)){
      f.cast.done.add(170);this.fx.sound(makuaVoice.wall,this.m)
    }
    while(f.walls.length&&r>=f.walls[f.walls.length-1].radius)this.raiseVerdictWall(f.walls.pop()!)
  }
  private verdict(c:Cast,dt:number){
    const t=c.t
    const height=12*smooth(part(t,.45,1.24))*(1-smooth(part(t,5.54,6.38)))
    if(t<1.7)this.track(c,dt,4.7)
    this.once(c,91,.47,()=>{this.visuals.spray(this.m,zero,35,this.elapsed,ice,8);this.fx.sound('wing-dive',this.m)})
    this.pose('verdict',t,height)
    const hand=this.monster.emitter('WristR',this.emission)
    if(t>=1.22&&t<2.37){
      if(t<1.71)c.target.copy(this.p)
      const angle=distance(this.m,c.target)>.15?facing(this.m,c.target):c.direction
      this.visuals.warningsLane(this.m,angle,Math.min(24,distance(this.m,c.target)+1.2),2.20,part(t,1.22,2.34))
      this.visuals.sphere(hand,.47+.37*part(t,1.22,2.34),this.elapsed,ice)
    }
    if(t>=2.34&&t<2.90){
      const target=c.target.clone().add(new Vector3(0,.80,0))
      this.visuals.jet(hand,target,.49,this.elapsed,true)
    }
    this.once(c,0,2.34,()=>{
      this.fx.sound(makuaVoice.verdict,this.m)
      const d=facing(this.m,c.target)
      this.hit(c,0,this.m,insideLane(this.p,this.m,d,Math.min(24,distance(this.m,c.target)+1.2),2.20))
      this.fx.sound('beam-release',this.m)
    })
    this.once(c,93,4.48,()=>{
      c.target.copy(this.p);this.floor(c.target)
      this.fx.sound('paper-warning',c.target)
    })
    const start=this.monster.emitter('InversionPivot',new Vector3()).add(new Vector3(0,1.62,0))
    this.once(c,94,4.72,()=>this.throwPoint.copy(start))
    if(t>=2.9&&t<5.65){
      const q=t<4.72?start:this.throwPoint.clone().lerp(c.target,part(t,4.72,5.65)**1.20)
      this.visuals.falling(q,.22+2.05*smooth(part(t,2.9,4.47)),t)
      if(t<4.64&&Math.floor(t*22)!==Math.floor(c.last*22))this.visuals.spray(q,zero,3,this.elapsed,ice,3.3,2)
    }
    if(t>=4.48&&t<5.65)this.visuals.warningsCircle(c.target,4.15,part(t,4.48,5.65))
    this.once(c,1,5.65,()=>{
      this.hit(c,1,c.target,distance(this.p,c.target)<=4.15)
      this.fx.sound('emperor-impact',c.target);this.fx.sound('crystal-burst',c.target);this.fx.shake=.38
      this.visuals.spray(c.target,zero,43,this.elapsed,ice,9)
      this.fx.ring(c.target,1.18,5.2,.45,ice)
      this.makeFront(c,c.target,15.4,false)
    })
    this.once(c,95,6.37,()=>{
      this.fx.sound('earth-slam',this.m);this.visuals.spray(this.m,zero,21,this.elapsed,white,5)
      this.fx.ring(this.m,.45,3,.62,ice,.38)
    })
  }
  private mirror(c:Cast,dt:number){
    const t=c.t
    this.once(c,93,.61,()=>{
      c.target.copy(this.p)
      const seed=yawTo(this.p,this.m)+.42
      for(let i=0;i<4;i++){
        const p=this.location(c.target,5.65,seed+i*tau/4)
        if(distance(p,c.target)>3.3&&!c.points.some(q=>distance(p,q)<2.1))c.points.push(p)
      }
      for(let k=0;k<32&&c.points.length<4;k++){
        const p=this.location(c.target,k<16?5.12:7.15,seed+k*2.39996323)
        if(distance(p,c.target)>3.1&&!c.points.some(q=>distance(p,q)<2.05))c.points.push(p)
      }
      if(!c.points.length)c.points.push(c.origin.clone())
      c.phase=Math.floor(Math.random()*c.points.length)
    })
    this.monster.root.visible=t<.60||t>=1.85
    if(t<.58)this.track(c,dt,5.8)
    if(c.points.length){
      const real=c.points[c.phase]
      if(t<2.34)this.visuals.mirror(c.points,c.target,c.phase,t-.6,t>=1.2)
      this.once(c,94,1.20,()=>{c.direction.copy(facing(real,this.p));this.fx.sound('paper-warning',real)})
      if(t>=1.20&&t<2.17)this.visuals.warningsLane(real,c.direction,7.85,3.20,part(t,1.2,2.17))
      this.once(c,95,1.85,()=>{this.m.copy(real);this.aim(c,c.direction);this.fx.sound('shield-break',this.m)})
      if(t>=1.85&&t<2.17){
        this.stride(c.direction,16.8,dt);this.visuals.afterimage(this.m,c.direction,this.elapsed,true)
      }
      this.once(c,0,2.17,()=>this.hit(c,0,real,insideLane(this.p,real,c.direction,7.85,3.20)))
      this.once(c,96,2.34,()=>c.points.forEach(p=>this.visuals.spray(p,zero,14,this.elapsed,ice,5.1)))
    }
    this.pose(c.id,t,0,0,0,t<.60?part(t,.30,.60)*Math.PI:0)
  }
  private frenzy(c:Cast,dt:number){
    const t=c.t, phaseBefore=c.phase, rayLength=this.arena.radius*2+1
    const phaseT=t-c.phaseAt
    const advance=(phase:number)=>{
      if(phase===3)this.fx.sound(makuaVoice.rush,this.m)
      if(phase===8)this.fx.sound(makuaVoice.finish,this.m)
      c.phase=phase;c.phaseAt=t
      if(phase===1||phase===3||phase===5||phase===8){this.aim(c,c.direction);c.origin.copy(this.m)}
    }
    if(c.phase===0){
      this.track(c,dt,4)
      this.visuals.warningsLane(this.m,c.direction,rayLength,3.4,part(t,.45,1.3))
      if(Math.floor(t*30)!==Math.floor(c.last*30))this.visuals.spray(this.m,zero,4,this.elapsed,violet,4.2,2)
      if(t>=1.3)advance(1)
    }else if(c.phase===1||c.phase===3||c.phase===5){
      const speed=c.phase===5?44:39, previous=this.m.clone(), attempt=this.m.clone().addScaledVector(c.direction,speed*dt)
      const blocked=!this.valid(attempt,this.bossGroundRadius)
      if(!blocked){this.m.copy(attempt);this.floor(this.m)}
      const step=distance(this.m,previous)
      this.hit(c,(c.phase-1)/2,this.m,distance(this.p,this.m)<1.74||insideLane(this.p,previous,c.direction,step+.55,3.4))
      this.visuals.afterimage(this.m,c.direction,this.elapsed,true)
      if(Math.floor(t*47)!==Math.floor(c.last*47))this.visuals.spray(this.m,c.direction,5,this.elapsed,c.phase===5?white:violet,7)
      if(blocked&&phaseT>.19||phaseT>=Math.max(.94,(this.arena.radius*2)/speed+.075)){
        this.visuals.spray(this.m,zero,21,this.elapsed,ice,7.8);this.fx.sound('crystal-burst',this.m)
        advance(c.phase===5?7:c.phase+1)
      }
    }else if(c.phase===2||c.phase===4){
      this.track(c,dt,9)
      const hold=c.phase===2?.55:.63
      this.visuals.warningsLane(this.m,c.direction,rayLength,3.4,part(phaseT,0,hold))
      if(phaseT>=hold)advance(c.phase+1)
    }else if(c.phase===7){
      if(phaseT<.37)this.track(c,dt,5.8)
      this.visuals.warningsLane(this.m,c.direction,rayLength,5.1,part(phaseT,0,1.02))
      this.visuals.sphere(this.m.clone().addScaledVector(c.direction,1.32).add(new Vector3(0,2.46,0)),.22+1.19*smooth(phaseT/.98),this.elapsed,violet)
      if(phaseT>=1.06){advance(8);this.fx.sound('beam-release',this.m);this.fx.shake=.36}
    }else{
      const a=c.origin.clone().addScaledVector(c.direction,1.25);a.y+=2.34
      const b=a.clone().addScaledVector(c.direction,rayLength)
      if(phaseT<.92){
        this.visuals.jet(a,b,1.22*(1-.8*part(phaseT,.73,.92)),this.elapsed,true)
        this.hit(c,3,c.origin,insideLane(this.p,c.origin,c.direction,rayLength,5.1))
        this.stride(c.direction,-1.19,dt)
      }
      if(phaseT>1.35)c.end=Math.min(c.end,t)
    }
    if(phaseBefore!==c.phase&&(c.phase===1||c.phase===3||c.phase===5))this.fx.sound('beast-rush',this.m)
    if(c.phase<8)c.end=Math.max(c.end,c.t+dt*2)
    else if(c.phaseAt+1.35>c.end)c.end=c.phaseAt+1.35
    this.pose(c.id,t,c.phase===1||c.phase===3||c.phase===5?.43:0,c.phase)
  }
}
