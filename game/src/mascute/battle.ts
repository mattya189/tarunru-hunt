import { sounds } from './sounds'
export { ghostCues } from './sounds'
import { Vector3 } from 'three'
import { Battle, type SecondaryStrike } from '../battle'
import type { MonsterModel } from '../monster-model'
import { clamp, flatDistance, wrap, yawTo } from '../math'
import { distance, facing, insideLane, turn } from '../wraith/geometry'
import { ease, envelope, moves, multiples, phase, royal, royalIds, mr4Mascute, mr4GhostDamage, royalFistTrial as fist, type GhostContact, type Move, type Royal } from './config'
import { MascuteVisuals, type Fire, type Shot } from './visuals'
import type { Pose } from './rig'
import type { SoundCue } from '../battle-audio'
import { mascuteVoices as voice } from './voice'

const purple=0xac70ff,white=0xffdaff,red=0xff5652,gold=0xffd260
const ghostCamera={pitch:.28,distance:{portrait:9,landscape:8.3,victory:6.6},focusHeight:{portrait:1.9,landscape:1.78,victory:1.35},targetTracking:{fraction:.23,distance:1.9}}
const up=new Vector3(0,1,0)
type Part=MonsterModel['parts'][number]
type Cast={altered?:boolean;id:Move;t:number;prev:number;end:number;scale:number;emp:boolean;target:Vector3;dir:Vector3;origin:Vector3;reach:number;contacts:Set<number>}
const direction=(yaw:number)=>new Vector3(Math.sin(yaw),0,Math.cos(yaw))
const openingVoice:Partial<Record<Move,SoundCue>>={
  head:voice.head,hands:voice.normal,shot:voice.normal,warp:voice.normal,
  absorb:voice.absorb,counter:voice.counter,beam:voice.beam,sword:voice.sword,gun:voice.gun,
  fist:voice.fist,break:voice.break,rage:voice.rage,
}
const normals=['head','hands','shot','warp','absorb','counter'] as const
export class MascuteBattle extends Battle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.visuals.quality=quality }
  get ghostHud() { return this }
  readonly visuals=new MascuteVisuals(this.monster.root)
  armor=2
  hits=0
  reserved?:Royal
  interruptDamage=0
  fistTrial=false
  active?:Cast
  private clock=0
  private nextAction=.85
  private royalReady=0
  private previous?:Move
  private cd=new Map<Move,number>()
  private shots:Shot[]=[]
  private fires:Fire[]=[]
  private nextBurn=0
  private hurtAt=-20
  private habit=0
  private rolls=0
  private guards=0
  private velocity=new Vector3()
  private before=new Vector3()
  private scratch=new Vector3()
  private bladeStart=new Vector3()
  private bladeTip=new Vector3()
  private outcomeClean=false
  private armorImpact=false
  private armorVoiceAt=-Infinity
  private armorVoiceAlternate=false
  private interruptedAt=0
  private fxAt=0
  get fistWindow(){const c=this.active;return c?.id==='fist'&&c.t>=(this.fistTrial?fist.open:.65)-1e-8&&c.t<fist.lock-1e-8}
  get fistRemaining(){return this.fistWindow?fist.lock-this.active!.t:0}
  get fistThreshold(){return this.fistTrial?fist.interrupt:151}
  get fistCracked(){return this.fistTrial&&this.interruptDamage>=fist.crack}
  private get fistCoreOpen(){return this.fistWindow||this.fistTrial&&this.active?.id==='fist'&&this.active.t<fist.open}
  get fistHint(){
    const c=this.active
    if(c?.id!=='fist'||!this.fistTrial)return ''
    if(c.t<fist.open)return '霊王の拳 · 形成中'
    if(this.fistWindow)return this.fistCracked?'弱体化 · あと '+(this.fistThreshold-this.interruptDamage)+' で阻止':'120で弱体化 · 220で阻止'
    return this.fistCracked?'崩れた拳 · 5mの円外へ':'霊王の拳 · 波に合わせて回避'
  }
  private get interruptThreshold(){
    if(this.active?.altered)return this.fistWindow?240:210
    return this.fistWindow?this.fistThreshold:150
  }
  get absorbWindow(){const c=this.active;return c?.id==='absorb'&&c.t<2.2}
  override get cameraProfile(){return ghostCamera}
  override get cameraFlightHeight(){
    const c=this.active
    return c?.id==='fist'?3.5*envelope(c.t,.2,.9,4.24,5.26):c?.id==='sword'?1.35*envelope(c.t,.48,1.12,3.30,3.98):0
  }
  get rageLabel(){return '霊王覚醒'}
  get defeatDuration(){return 4.5}
  protected override canInterruptBoss(){return false}
  protected override onDodge(){this.rolls++}
  protected override acceptBossDamage(){return !['sword','gun'].includes(this.active?.id??'')}
  protected override bossPartDamage(_part:Part,damage:number){
    // The exposed casting core has neutral resistances, including both interruption thresholds.
    if(this.armor>0||this.fistCoreOpen||this.absorbWindow)return damage
    const affinity=this.naganotama?.73:this.flare?.89:this.reaper?.96:this.prankster?1.6:1
    return Math.round(damage*affinity)
  }
  protected override finalBossDamage(part:Part,damage:number){
    this.armorImpact=false
    if(!this.acceptBossDamage())return 0
    if(!this.fistCoreOpen&&!this.absorbWindow&&this.armor>0&&damage>=50){
      this.armorImpact=true;this.consume(part.center,true)
      if(this.elapsed>=this.armorVoiceAt){
        this.fx.sound(this.armorVoiceAlternate?voice.block2:voice.block1,part.center)
        this.armorVoiceAlternate=!this.armorVoiceAlternate;this.armorVoiceAt=this.elapsed+4
      }
      return 50
    }
    return damage
  }
  protected override onBossHit(_magic:boolean,d:number){
    this.hurtAt=this.elapsed;this.habit=Math.min(7,this.habit+.85)
    const c=this.active
    if(this.fistWindow){
      const cracked=this.fistCracked
      this.interruptDamage+=d
      if(this.interruptDamage>=this.interruptThreshold)this.start('break')
      else if(!cracked&&this.fistCracked){
        this.fx.sound('shield-break',this.m,.76)
        this.visuals.burst(this.monster.parts[0].center,gold,31)
        this.callout='霊王の拳 · ひび割れ'
      }
      return
    }
    if(c&&(royal(c.id)||c.id==='break'))return
    this.hits++
    const options=royalIds.filter(k=>this.hits%multiples[k]===0)
    if(options.length&&!this.reserved)this.reserved=options[Math.floor(Math.random()*options.length)]
    if(this.absorbWindow){
      this.interruptDamage+=d
      if(this.interruptDamage>=this.interruptThreshold)this.start('stagger')
    }else if(c?.id==='counter'&&c.t>=.35&&c.t<1.75&&(this.armor||this.armorImpact)){
      if(this.armor)this.consume(this.monster.parts[0].center,false)
      this.start('beam')
    }
    this.armorImpact=false
  }
  private gain(n:number){const add=Math.min(n,5-this.armor);this.armor+=add;this.visuals.gain(add,this.m);if(add>0&&this.armor===5)this.fx.sound(voice.full,this.m)}
  private consume(p:Vector3,block:boolean){if(this.armor<=0)return;this.armor--;this.visuals.spend(p,block);if(block)this.fx.sound('shield-break',p,.58)}
  override reset(){
    super.reset()
    if(!this.visuals)return
    this.visuals.reset();this.armor=this.hits=this.interruptDamage=this.clock=this.royalReady=this.nextBurn=this.fxAt=0
    this.habit=this.guards=this.rolls=0;this.hurtAt=-20;this.nextAction=.85
    this.active=this.reserved=this.previous=undefined;this.cd.clear();this.shots.length=this.fires.length=0
    this.armorImpact=this.outcomeClean=this.armorVoiceAlternate=false;this.armorVoiceAt=-Infinity;this.before.copy(this.p);this.velocity.set(0,0,0)
    this.gain(2);this.visuals.root.visible=false;this.pose('idle',0,0,0)
  }
  override setSceneModelsVisible(visible:boolean){super.setSceneModelsVisible(visible);this.visuals.root.visible=visible}
  override update(...args:Parameters<Battle['update']>){
    super.update(...args)
    if(this.outcome&&!this.outcomeClean){
      this.fx.sound(this.outcome==='victory'?voice.defeat:voice.victory,this.p)
      this.active=this.reserved=undefined;this.shots.length=this.fires.length=0;this.outcomeClean=true
      this.visuals.begin();this.visuals.atmosphericFrame(1);this.visuals.forms.pose(undefined,0,0)
      if(this.outcome==='failure')this.visuals.root.visible=false
    }
  }
  protected override animateBossDefeat(dt:number){
    const t=this.outcomeTime
    this.visuals.begin()
    if(t>.3&&this.armor>0){while(this.armor)this.consume(this.monster.parts[0].center,true)}
    this.visuals.souls(dt,this.elapsed+t,this.m,this.rage,false)
    if(t>3.8&&t<4.48)this.visuals.mark(this.scratch.copy(this.m).addScaledVector(up,.12+(t-3.8)*1.9),.09*(1-phase(t,3.8,4.48)),white)
    this.monster.poseGhost('defeat',t,this.elapsed+t,this.rage,0,0,20,0)
  }
  dispose(){this.visuals.dispose();this.monster.dispose()}
  private pose(id:Pose,t:number,build:number,reach:number,steer=0){
    this.monster.poseGhost(id,t,this.elapsed,this.rage,build,reach,this.elapsed-this.hurtAt,steer,this.active?.altered)
    this.visuals.pivot.position.copy(this.m);this.visuals.pivot.rotation.y=this.bossYaw
    this.visuals.pivot.updateWorldMatrix(true,true)
  }
  private ground(p:Vector3){p.y=this.arena.height(p.x,p.z);return p}
  private aim(d:Vector3){this.bossYaw=Math.atan2(d.x,d.z);this.monster.root.rotation.y=this.bossYaw}
  private warpPoint(){
    const back=this.playerYaw+Math.PI
    for(const offset of [0,.42,-.42,.91,-.91,1.6,-1.6,Math.PI]){
      const p=this.ground(this.p.clone().addScaledVector(direction(back+offset),2.0))
      if(!this.arena.blocksGround(p.x,p.z,.94)&&Math.hypot(p.x,p.z)<this.arena.data.radius-1)return p
    }
    const p=this.m.clone();this.arena.resolve(p,.92);return p
  }
  private start(id:Move){
    const emp=['head','hands','shot','warp'].includes(id)&&this.armor>0
    const scale=this.rage&&(normals.some(k=>k===id)||id==='beam')?1.15:1
    const target=id==='warp'?this.warpPoint():this.p.clone(),dir=facing(this.m,target)
    let end=emp&&id==='head'?2.1:emp&&id==='hands'?2.9:moves[id].time
    if(this.fistTrial&&id==='fist')end=Math.max(end,fist.impact+this.fistReach(this.m)/fist.speed+.13)
    if(this.fistTrial&&id==='break')end=fist.breakTime
    if(id==='break')this.interruptedAt=this.active?.t??.65
    this.active={id,t:0,prev:0,end,scale,emp,target,dir,origin:this.m.clone(),contacts:new Set(),reach:distance(this.m,target)}
    this.active.altered=this.specific?.begin(id,(id!=='shot'||emp)&&(id!=='absorb'||this.armor<=1) &&
      (id!=='fist'||(this.reserved!=='gun'&&this.reserved!=='sword')))
    if(this.active.altered && id==='shot')this.active.end=Math.max(end,this.specific!.pattern.pincerDelay+.25)
    if(this.active.altered && id==='fist')this.active.end=Math.max(this.active.end,5.5)
    if(emp){
      // Reserve the charge now; fly the reserved wisp into the limb on the anticipation beat.
      const delay=id==='head'?.45:id==='warp'?.23:.30
      this.armor--;this.visuals.reserve(delay/scale,this.monster.parts[id==='head'?1:2].center)
    }
    if(royal(id))this.reserved=undefined
    if(id==='absorb'||id==='fist')this.interruptDamage=0
    if(id==='break'||id==='stagger'){this.visuals.burst(this.monster.parts[0].center,white,38);this.fx.shake=.34}
    if(id==='rage'){this.rage=true;this.monster.setEnraged(true)}
    if(normals.some(k=>k===id)){this.cd.set(id,this.elapsed+moves[id].cd);this.previous=id}
    if(id!=='break'&&id!=='stagger')this.aim(dir)
    if(sounds[id])this.fx.sound(sounds[id]!,this.m)
    const spoken=openingVoice[id];if(spoken)this.fx.sound(spoken,this.m)
    this.setBoss(id==='break'?'fall':id==='rage'?'rage':'attack')
    this.callout=moves[id].name
  }
  private finish(c:Cast){
    if(royal(c.id)||c.id==='break'){
      this.royalReady=this.elapsed+(this.rage?5:6)
      this.nextAction=this.elapsed+(this.fistTrial&&c.id==='break'?.18:1.8)
    }else this.nextAction=this.elapsed+(c.id==='rage'?.62:.68)
    if(c.id==='sword'||c.id==='gun')this.gain(1)
    if(c.id==='rage')this.gain(2)
    if(c.altered)this.nextAction=Math.max(this.nextAction,this.elapsed+this.specific!.opening)
    this.active=undefined;this.callout='';this.visuals.forms.pose(undefined,0,0)
  }
  private decide(dt:number){
    const d=distance(this.p,this.m),ang=wrap(yawTo(this.m,this.p)-this.bossYaw)
    this.bossYaw+=clamp(ang,-5*dt,5*dt);this.monster.root.rotation.y=this.bossYaw
    if(this.elapsed>=this.nextAction&&this.mayStartAttack){
      if(!this.rage&&this.bossHp<=this.monster.data.hp*.45)return this.start('rage')
      if(this.reserved&&this.elapsed>=this.royalReady)return this.start(this.reserved)
      const close=d<4.7,mid=d<=8,until=Math.min(...royalIds.map(k=>multiples[k]-this.hits%multiples[k]))
      const inFire=this.fires.some(f=>distance(f.p,this.p)<2.4)
      const weights:Record<typeof normals[number],number>={
        head:close&&Math.abs(ang)<1.16?3.6:0,hands:d<7?2.3+this.guards*.22:0,
        shot:d>3.6?2.4+this.rolls*.28+(this.armor>=3?.8:0):.55,
        warp:d>3&&!inFire?1.65+Math.min(1,this.velocity.length()*.18):.3,
        absorb:this.armor<=1?2.9+(this.armor===0?2:0):0,
        counter:close&&this.armor?1.2+this.habit*.95+(until===1?.65:0):0}
      const eligible=normals.filter(k=>(this.cd.get(k)??0)<=this.elapsed&&this.previous!==k&&weights[k]>0)
      let draw=Math.random()*eligible.reduce((n,k)=>n+weights[k],0)
      if(d<11||this.elapsed>this.nextAction+1.2){
        for(const k of eligible){draw-=weights[k];if(draw<=0)return this.start(k)}
      }
    }
    const moving=this.elapsed>=this.nextAction-.45&&(d>2.5||d<1.38)
    let pose:Pose=Math.abs(ang)>.4?'turn':'idle'
    if(moving){
      let dir=facing(this.m,this.p)
      if(d<1.38)dir.negate()
      const probe=this.scratch.copy(this.m).addScaledVector(dir,1.2)
      if(this.arena.blocksGround(probe.x,probe.z,.85))dir=turn(dir,.98)
      this.moveEntity(this.m,dir,dt*(this.rage?5.4:4.5)*(d<1.38?.62:1),.82,this.p,.44)
      pose=d<1.38?'back':'forward'
      if(this.rage&&this.elapsed>this.fxAt){this.fxAt=this.elapsed+.15;this.visuals.echo(this.m,this.bossYaw);this.visuals.burst(this.monster.parts[0].center,0x7540a5,3)}
    }
    this.setBoss(moving?'approach':'idle');this.pose(pose,0,0,0,ang)
  }
  protected override updateBoss(dt:number){
    if(this.outcome)return
    this.visuals.root.visible=true;this.visuals.begin();this.visuals.atmosphericFrame(dt)
    this.velocity.lerp(this.scratch.subVectors(this.p,this.before).multiplyScalar(1/Math.max(dt,.0001)),Math.min(1,dt*7))
    this.before.copy(this.p);this.habit*=Math.exp(-dt*.37);this.rolls*=Math.exp(-dt*.45)
    this.guards=this.guards*Math.exp(-dt*.48)+(this.guarding?dt:0)
    this.clock+=dt
    const interval=this.rage?5:8
    if(this.clock>=interval){this.clock-=interval;this.gain(1)}
    this.specific?.tick(this.elapsed,!!this.active?.altered)
    if(this.active)this.advance(this.active,dt)
    else this.decide(dt)
    if(!this.outcome)this.updateHazards(dt)
    this.visuals.souls(dt,this.elapsed,this.m,this.rage,this.active?.id==='counter')
    this.visuals.hazards(this.shots,this.fires,this.elapsed)
  }
  private hit(base:number,source:Vector3,mode:'normal'|'sword'|'gun'|'fist'='normal',label=this.callout,contact?:GhostContact){
    if(this.outcome)return
    const tuned=this.monster.data.id===mr4Mascute.id&&contact?mr4GhostDamage[contact]:undefined
    const incoming=tuned===undefined?this.attackDamageMultiplier:1
    if(tuned!==undefined)base=tuned+(this.rage&&contact!=='burn'?3:0)
    const exact=mode==='fist'||mode==='sword'&&this.playerCollisionImmune
    const damage=exact?Math.round(base*incoming*(mode==='sword'?.5:1)):base
    this.resolvePlayerDamage({damage,knockdown:mode==='fist',soloImpact:contact==='burn'?'chip':mode==='fist'?'heavy':exact?'light':undefined,unblockable:mode==='gun'||mode==='fist',
      lightReaction:{stun:mode==='sword'?.14:.21,immunity:tuned!==undefined&&contact!=='burn'?.52:mode==='gun'?.22:.29}},source,incoming,1,exact?'status-expiry':undefined,label)
  }
  private projectile(kind:Shot['kind'],from:Vector3,to:Vector3,dir:Vector3,emp=false,remainingM?:number){
    const life=kind==='shell'?clamp(.48+distance(from,to)/22,.6,1.20):kind==='ring'?1.65:kind==='wave'?1.46:2.7
    this.shots.push({kind,remainingM,p:from.clone(),from:from.clone(),to:to.clone(),dir:dir.clone(),age:0,life,emp,hit:false,angle:Math.atan2(dir.x,dir.z),radius:0})
  }
  private updateHazards(dt:number){
    for(let i=this.shots.length-1;i>=0;i--){
      const s=this.shots[i],old=s.age;s.age+=dt
      if(s.kind==='shell'){
        const a=phase(s.age,0,s.life)
        s.p.lerpVectors(s.from,s.to,a);s.p.y+=1.1*Math.sin(Math.PI*a)
        if(s.age>=s.life){
          if(distance(this.p,s.to)<1.2)this.hit(16,s.to,'gun',moves.gun.name,'shell')
          this.fires.push({p:s.to.clone(),age:0});this.visuals.burst(s.to,red,11);this.fx.sound('thorn-explode',s.to,.41)
        }
      }else if(s.kind==='ring'){
        s.radius=s.age*29
        const d=distance(this.p,s.p)
        if(!s.hit&&d>=old*29-.45&&d<=s.radius+.45){s.hit=true;this.hit(16,s.p,'normal','霊装衝撃波','ring')}
      }else{
        const wave=s.kind==='wave',pause=s.emp&&s.age>=.26&&s.age<.71
        if(pause){s.p.y=s.from.y+.046*Math.sin(s.age*91)}
        else{
          if(s.emp&&s.age>=.71&&s.age<1.10){
            const diff=wrap(yawTo(s.p,this.p)-s.angle)
            s.angle+=clamp(diff,-dt*2.8,dt*2.8);s.dir.set(Math.sin(s.angle),0,Math.cos(s.angle))
          }
          const speed=wave?18:s.emp&&s.age>=.71?13:8.5
          const previous=this.scratch.copy(s.p)
          const step=Math.min(dt*speed,s.remainingM??Infinity)
          s.p.addScaledVector(s.dir,step)
          if(s.remainingM!==undefined){s.remainingM-=step;if(s.remainingM<=0)s.age=s.life}
          if(!s.hit&&insideLane(this.p,previous,s.dir,step+(wave?.73:.46),wave?4.3:1.12)){
            s.hit=true;this.hit(wave?28:12,s.from,wave?'sword':'normal',wave?'雷鳴波':'霊魂散弾',wave?'wave':'scatter')
            if(!wave)s.age=s.life
          }
        }
      }
      if(s.age>=s.life)this.shots.splice(i,1)
    }
    let burn:Fire|undefined
    for(let i=this.fires.length-1;i>=0;i--){
      const f=this.fires[i];f.age+=dt
      if(f.age>=5)this.fires.splice(i,1)
      else if(distance(f.p,this.p)<2.2)burn=f
    }
    if(burn&&this.elapsed>=this.nextBurn){this.nextBurn=this.elapsed+1;this.hit(5,burn.p,'gun','獄炎','burn')}
  }
  private advance(c:Cast,dt:number){
    c.prev=c.t;c.t=Math.min(c.end,c.t+dt*c.scale)
    const {id,t}=c,at=(n:number)=>c.prev<n-1e-8&&t>=n-1e-8
    const v=this.visuals
    let build=0
    if(royal(id))build=id==='fist'?envelope(t,.18,.65,4.2,5.3):id==='gun'?envelope(t,.34,1.1,3.30,4.10):envelope(t,.48,1.1,3.24,4)
    if(id==='break')build=1-ease(t,.22,.51)
    if(id==='head'&&t>.6&&c.prev<.8){
      const step=ease(t,.6,.8)-ease(c.prev,.6,.8)
      this.moveEntity(this.m,c.dir,Math.min(4,c.reach)*step,.82,this.p,.44)
    }
    if(id==='warp'&&at(.80)){this.m.copy(c.target);this.aim(facing(this.m,this.p))}
    if(id==='gun'&&t>.92&&t<3.04){
      const aim=yawTo(this.m,this.p),delta=wrap(aim-this.bossYaw)
      this.bossYaw+=clamp(delta,-dt*3.25,dt*3.25);this.monster.root.rotation.y=this.bossYaw
    }
    this.pose(id,t,build,c.reach)
    if(royal(id)||id==='break')v.transform(id==='break'?'fist':id,id==='break'?this.interruptedAt+t*.20:t,build,id==='break',id==='fist'&&this.fistCracked)
    else v.forms.pose(undefined,t,0)
    if(c.altered && id==='fist'){
      const fist=v.forms.models.fist, expose=envelope(t,.18,.65,3.92,4.32)
      fist.rotateZ(-.39*expose)
      fist.position.z+=.55*expose
      fist.updateWorldMatrix(true,false)
    }
    const center=this.monster.parts[0].center,range=distance(this.p,this.m)
    if(id==='head'){
      if(at(.80)&&insideLane(this.p,this.m,c.dir,2.25,2.85))this.hit(22,this.m,'normal',this.callout,'head')
      if(c.emp&&at(1.05)){this.projectile('ring',this.m,this.m,c.dir);this.fx.sound('shockwave',this.m)}
    }
    if(id==='hands'){
      if(t<.92)v.circle(c.target,1.78,purple)
      if(at(1.0)&&distance(this.p,c.target)<1.76)this.hit(24,c.target,'normal',this.callout,'hands')
      if(c.emp&&at(1.45)){
        let inside=false
        for(const side of [-1,1]){
          const p=c.target.clone().addScaledVector(turn(c.dir,Math.PI/2),side*.63)
          this.fx.ring(p,.1,1.8,.39,purple);v.burst(p,white)
          inside ||=distance(this.p,p)<=1.8
        }
        if(inside)this.hit(18,c.target,'normal',this.callout,'aftershock')
      }
    }
    if(id==='shot'){
      const seed=this.scratch.copy(center).addScaledVector(c.dir,.86)
      if(t<1)v.mark(seed,.09+.23*ease(t,0,.80),purple)
      if(c.altered){
        const second=this.specific!.pattern.pincerDelay
        if(at(1))for(let i=-2;i<=2;i++)this.projectile('pellet',seed,c.target,turn(c.dir,i*.21),true)
        if(t>=1 && c.prev<second){
          const side=turn(c.dir,Math.PI/2)
          for(const sign of [-1,1]){
            const origin=c.target.clone().addScaledVector(side,sign*4)
            this.arena.resolve(origin,.3);origin.y=this.arena.height(origin.x,origin.z)+.9
            const target=c.target.clone().setY(origin.y), axis=facing(origin,target)
            v.mark(origin,.28,gold);v.line(origin,target,.06,white)
            if(at(second))this.projectile('pellet',origin,target,axis,false,8)
          }
          if(at(second))this.fx.sound('beam-release',seed,.65)
        }
      }else if(at(1))for(let i=-2;i<=2;i++)this.projectile('pellet',seed,c.target,turn(c.dir,i*.21),c.emp)
    }
    if(id==='warp'){
      if(t>.50&&t<1.55)v.circle(c.target,c.emp?5:2.45,red)
      if(at(1.55)){
        if(range<=(c.emp?5:2.45))this.hit(26,c.target,'normal',this.callout,'warp')
        this.fx.ring(c.target,.23,c.emp?5:2.45,.37,purple);this.fx.shake=.23
      }
      if(c.emp&&t>=1.55)for(let i=0;i<5;i++)v.crack(c.target,i*1.257,4.55,purple)
    }
    if(c.altered && (this.absorbWindow||this.fistWindow)){
      const point=this.exposedPoint()!
      v.line(center,point,.08,white);v.circle(point,.68,gold);v.mark(point,.22+.07*Math.sin(t*10),white)
      if(id==='fist')for(const angle of [-55,55])v.line(this.m,this.m.clone().addScaledVector(turn(c.dir,angle*Math.PI/180),5.5),.07,gold)
    }
    if(id==='absorb'){
      if(t<2.2&&t>.32)for(let i=0;i<9;i++){
        const a=i*2.4+t*4,k=1-((t*.61+i/9)%1)
        const p=this.scratch.set(this.m.x+Math.cos(a)*2.7*k,this.m.y+.1+2*(1-k),this.m.z+Math.sin(a)*2.7*k)
        v.mark(p,.085,purple)
      }
      if(c.altered && t<2.2){
        const sweep=this.specific!.pattern.feedArc
        const dir=turn(c.dir,-sweep+2*sweep*phase(t,.85,2.18))
        const end=this.m.clone().addScaledVector(dir,6)
        v.line(this.m,end,t<.85?.055:.21,t<.85?gold:red)
        if(t>=.85&&!c.contacts.has(81)&&insideLane(this.p,this.m,dir,6,1.15)){
          c.contacts.add(81);this.hit(18,this.m,'normal','給魂路の薙ぎ払い','hands')
        }
      }
      if(at(2.2))this.gain(c.altered?4:2)
    }
    if(id==='hands'){const headTurn=clamp(wrap(yawTo(this.m,this.p)-this.bossYaw),-.7,.7);this.monster.trackGhostHead(headTurn)}
    if(id==='counter'&&t>.35&&t<1.75)this.visuals.circle(this.m,1.37,white)
    if(id==='beam'){
      const a=center,b=a.clone().addScaledVector(c.dir,12)
      if(t<.60)v.line(a,b,.045,purple)
      if(t>=.60&&t<.90){
        v.line(a,b,.30,white)
        if(!c.contacts.has(0)&&insideLane(this.p,this.m,c.dir,12,1.55)){c.contacts.add(0);this.hit(32,this.m,'normal',this.callout,'beam')}
      }
    }
    if(id==='sword'){
      if(at(1.96))this.fx.sound(voice.swordHit,this.m)
      const sweep=(t>=1.45&&c.prev<1.65),chop=t>=2&&c.prev<2.30
      if(sweep||chop){
        const k=sweep?0:1
        v.trail(at(sweep?1.45:2))
        const samples=Math.max(1,Math.ceil((t-c.prev)/.015))
        for(let j=1;j<=samples&&!c.contacts.has(k);j++){
          const u=c.prev+(t-c.prev)*j/samples
          if(u<(sweep?1.45:2)||u>(sweep?1.65:2.30))continue
          v.forms.segmentAt(u,this.bladeStart,this.bladeTip)
          if(this.swordContact(this.bladeStart,this.bladeTip)){
            c.contacts.add(k);this.hit(sweep?18:22,this.m,'sword',this.callout,sweep?'sweep':'chop')
          }
        }
      }
      if(at(2.29)){this.fx.shake=.28;this.fx.sound('earth-slam',this.m)}
      if(t>=2.25&&t<3.23)v.crack(this.m,this.bossYaw,5.1,gold)
      if(at(3.08)){
        const from=center.clone().addScaledVector(c.dir,.84)
        this.projectile('wave',from,c.target,c.dir);this.fx.sound('metal-swipe',from);this.fx.shake=.20
      }
    }
    if(id==='gun'){
      if(at(1.18))this.fx.sound(voice.gunStart,this.m)
      if(at(2.16))this.fx.sound(voice.gunFire,this.m)
      for(let i=0;i<7;i++)if(at(1.4+i*.25)){
        const lead=this.velocity.clone().clampLength(0,5).multiplyScalar(.18+i*.016)
        const target=this.p.clone().add(lead).addScaledVector(turn(c.dir,Math.PI/2),Math.sin(i*2.4)*.64)
        this.arena.resolve(target,.15)
        const muzzle=new Vector3(0,0,2.26);v.forms.models.gun.localToWorld(muzzle)
        this.projectile('shell',muzzle,target,facing(muzzle,target))
        v.burst(muzzle,red,9);this.fx.sound('flame-shot',muzzle,.70);this.fx.shake=.13
      }
      if(t>2.9&&t<3.3&&this.elapsed>=this.fxAt){this.fxAt=this.elapsed+.075;v.burst(center,0x542956,3)}
    }
    if(id==='fist'){
      if(c.altered && this.fistWindow){
        // Mark the hunter's last position once. Stepping away preserves the interrupt window.
        if(at(.85))c.target.copy(this.p)
        const fire=.85+this.specific!.pattern.fistWindup
        if(t>=.85&&t<fire)v.circle(c.target,2.2,gold)
        if(at(fire)){
          this.fx.ring(c.target,.1,2.2,.35,purple)
          if(distance(this.p,c.target)<=2.2)this.hit(22,c.target,'normal','霊王の掌印','hands')
        }
      }
      if(this.fistTrial)this.advanceFist(c,center,at)
      else {
        if(at(3.98))this.fx.sound(voice.fistHit,this.m)
        if(this.fistWindow){
          const k=phase(t,.65,4.05);v.circle(this.m,1.30+k*2.6,white)
          if(k>.55)v.crack(this.m,t*3,2+k,purple)
          if(k>.82)v.circle(this.m,this.arena.data.radius*(1-k)/.18+.2,red)
        }
        if(at(4.2)){this.hit(55,this.m,'fist',this.callout,'fist');this.fx.ring(this.m,.4,this.arena.data.radius*2.1,.62,white);v.burst(center,white,38);this.fx.shake=.52;this.fx.sound('emperor-impact',this.m)}
      }
      if(c.altered && t>=4.2 && t<5.05)for(const angle of [-55,55])v.line(this.m,this.m.clone().addScaledVector(turn(c.dir,angle*Math.PI/180),5.5),.08,gold)
      if(c.altered && at(5.05)){
        const halfAngle=55*Math.PI/180
        const angle=wrap(yawTo(this.m,this.p)-Math.atan2(c.dir.x,c.dir.z))
        if(range<=5.5 && Math.abs(angle)<=halfAngle)this.hit(24,this.m,'normal','拳圧の追撃','hands')
        for(const k of [-1,-.5,0,.5,1])v.line(this.m,this.m.clone().addScaledVector(turn(c.dir,k*halfAngle),5.5),.18,gold)
        v.burst(center,white,38);this.fx.shake=.52;this.fx.sound('emperor-impact',this.m)
      }
    }
    if(id==='break'&&at(.32)){v.burst(center,white,48);this.fx.sound('crystal-burst',center);this.fx.shake=.31}
    if(id==='rage'&&at(1.23)){v.burst(center,0xa34cf4,48);this.fx.ring(this.m,.4,5.5,.73,purple)}
    if(t>=c.end-1e-8)this.finish(c)
  }
  private fistReach(origin:Vector3){
    return this.arena.data.radius+Math.hypot(origin.x,origin.z)+.6
  }
  private advanceFist(c:Cast,center:Vector3,at:(time:number)=>boolean) {
    const t=c.t,v=this.visuals,weak=this.fistCracked,o=c.origin
    if(at(fist.open)){
      this.callout='霊王の拳 · 霊核を攻撃！'
      this.fx.sound('beam-charge',o,.70);v.burst(center,white,14)
    }
    if(t>=fist.open&&t<fist.impact){
      const k=phase(t,fist.open,fist.lock)
      v.circle(o,1.3+k*2.6,weak?gold:white)
      if(weak){
        v.fistRing(o,fist.weakRadius,.16,gold,.92,this.arena)
        v.crack(o,t*2.8,2.4+k,gold)
      } else if(k>.48) v.crack(o,t*3,2+k,purple)
    }
    if(at(3.84)) {this.fx.sound(voice.fistHit,o);this.fx.sound('beam-release',o,.66)}
    if(at(fist.lock)){
      this.callout=weak?'霊王の拳 · 弱体化':'霊王の拳 · 衝撃波を回避！'
      if(weak)c.end=moves.fist.time
    }
    if(t<fist.impact-1e-8)return
    const age=Math.max(0,t-fist.impact)
    if(at(fist.impact)){
      v.burst(center,weak?gold:white,weak?23:42)
      this.fx.shake=weak?.14:.29
      this.fx.sound('emperor-impact',o,weak?.66:1)
    }
    const max=weak?fist.weakRadius:this.fistReach(o),r=Math.min(max,age*fist.speed)
    const prior=Math.min(max,Math.max(0,c.prev-fist.impact)*fist.speed)
    if(weak&&age<.28)v.fistRing(o,fist.weakRadius,.22,gold,1-age/.29,this.arena)
    if(!weak&&age*fist.speed<=max+fist.halfWidth)v.fistRing(o,Math.max(.12,r),fist.halfWidth,white,.96,this.arena)
    const d=flatDistance(this.p,o)
    const hit=weak?at(fist.impact)&&d<=max:
      (at(fist.impact)||r>prior)&&d<=r+fist.halfWidth&&d>=prior-fist.halfWidth
    if(!hit||c.contacts.has(0))return
    c.contacts.add(0)
    const damage=weak?(this.rage?31:28):mr4GhostDamage.fist+(this.rage?3:0)
    this.resolvePlayerDamage({damage,knockdown:!weak,unblockable:true,foresight:false,soloImpact:weak?'light':'heavy',
      lightReaction:weak?{stun:.20,immunity:.52}:undefined},o,1,1,undefined,weak?'崩れた霊王の拳':'霊王の拳・衝撃波')
  }
  private exposedPoint(){
    const c=this.active
    if(!c?.altered||(!this.fistWindow&&!this.absorbWindow))return
    return this.m.clone().addScaledVector(turn(c.dir,this.absorbWindow?1.05:0),this.absorbWindow?5:2.2).add(new Vector3(0,.95,0))
  }
  private touchesWeakPoint(endpoint:Vector3, hit:(point:Vector3)=>boolean){
    if(hit(endpoint))return true
    if(!this.absorbWindow)return false
    // Overlapping contact spheres cover the illuminated supply line to the body.
    const center=this.monster.parts[0].center
    for(let i=1;i<=10;i++){
      if(hit(this.weakProbe.lerpVectors(endpoint,center,i/10)))return true
    }
    return false
  }
  private readonly weakProbe=new Vector3()
  private interruptAtPoint(damage:number){
    const dealt=Math.max(1,Math.round(this.investigationPlayerHit(damage,'霊装妨害')))
    const fist=this.fistWindow
    this.interruptDamage+=dealt
    if(this.interruptDamage>=this.interruptThreshold)this.start(fist?'break':'stagger')
    return dealt
  }
  protected override get extraAttackTarget(){return this.exposedPoint()}
  protected override strikeSecondary(damage:number,volume?:import('../flare/combat').HitVolume,area=false,targets?:Set<object>,_label?:string,context?:SecondaryStrike){
    const p=this.exposedPoint(),cast=this.active
    // A single area hit that also reaches the body uses its native interrupt accounting.
    if(!p)return super.strikeSecondary(damage,volume,area,targets,_label,context)
    if(context?.periodic || (area&&volume&&this.findStrike(this.monster,volume)))return 0
    if(!cast||targets?.has(cast))return 0
    if(!this.touchesWeakPoint(p,point=>(volume?volume(point,.825):this.strikeDistanceSquared(point)/.825**2)<=1))return 0
    targets?.add(cast)
    return this.interruptAtPoint(damage)
  }
  protected override strikeRangedObstacle(a:Vector3,b:Vector3,d:number){
    const p=this.exposedPoint()
    if(!p)return super.strikeRangedObstacle(a,b,d)
    const delta=b.clone().sub(a), length=Math.max(.001,delta.lengthSq()), nearest=new Vector3()
    const contact=this.touchesWeakPoint(p,point=>{
      const t=clamp(nearest.subVectors(point,a).dot(delta)/length,0,1)
      return nearest.copy(a).addScaledVector(delta,t).distanceToSquared(point)<=.825**2
    })
    return contact && !!this.interruptAtPoint(d)
  }
  private swordContact(a:Vector3,b:Vector3){
    // Sweep across three heights of the hunter's capsule; the blade can safely pass overhead.
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=dx*dx+dy*dy+dz*dz
    for(const h of [.38,1.0,1.65]){
      const x=this.p.x-a.x,y=this.p.y+h-a.y,z=this.p.z-a.z
      const u=clamp((x*dx+y*dy+z*dz)/Math.max(.001,len),0,1)
      if((x-u*dx)**2+(y-u*dy)**2+(z-u*dz)**2<.97**2)return true
    }
    return false
  }
}
