import {Vector3, type Object3D} from 'three'
import {Battle,type SecondaryStrike} from '../battle'
import type {HunterModel} from '../hunter'
import type {Arena} from '../world'
import type {Effects} from '../effects'
import type {HitVolume} from '../flare/combat'
import type {MonsterModel} from '../monster-model'
import type {WeaponData} from '../config'
import {clamp,damp,flatDistance,forward,pointSegmentSquared,smooth,wrap,yawTo} from '../math'
import {bound,distribute,Grudge,linePlan,nearest,shuffled,surround,type LeafField,type LeafLink} from './fields'
import {cameraProfile,impacts,momimomi,moves,mr4Momimomi,mr4MomimomiDamage,partResponse,recovery,ordinary,tuning,type AttackMove,type Move} from './config'
import {choose,echoAlternative} from './ai'
import {AutumnVisuals,crimson,ember,ivory,safe,wine} from './visuals'
import {momimomiVoices,momimomiVoiceLength,type MomimomiVoice} from './voice'
type Plan={id:Move,fields:LeafField[],pairs:ReturnType<typeof linePlan>,paths:ReturnType<typeof surround>,tempo:number}
type Cast={altered?:boolean;echoOrigin?:Vector3,echoQuiet?:boolean,plan:Plan,t:number,seen:Set<number>,hit:Set<number>,aim:Vector3[],origins:Vector3[],travel:Vector3,arrival:number,serial:number}
type Actor={slot:number,model:MonsterModel,p:Vector3,yaw:number,hp:number,field?:LeafField,expires:number,fade:number,hidden:boolean,cast?:Cast,head:Object3D,thorax:Object3D,track:number,hit:number,lean:number}
type Copy={to:number,at:number,plan:Plan,avoid?:Move}
type EchoReplay={to:1|2,at:number,id:AttackMove}
const echoDelays={1:2,2:4} as const
const isAttack=(id:Move):id is AttackMove=>(ordinary as readonly Move[]).includes(id)
const echoLife:Partial<Record<AttackMove,number>>={beam:1.72,links:2.68,hands:2.05,hunt:2.22,hide:2.02,autumn:2.55}

type LinkHazard=LeafLink&{lastContact?:number;gapUntil?:number;gap?:Vector3;owner:Actor,expires:number,hit:boolean}
type Missile={actor:Actor,p:Vector3,dir:Vector3,life:number,big:boolean,quiet?:boolean}
type Wave={actor:Actor,p:Vector3,start:number,hit:boolean}
const armNames=['UpperArmR4','UpperArmL4','LowerArmR4','LowerArmL4']
const v=()=>new Vector3()
const tau=2*Math.PI
export class MomimomiBattle extends Battle{
  onEncounterQuality(quality:'low'|'medium'|'high') { this.visuals.quality=quality }
  readonly resumeIntroMusic=true
  readonly visuals=new AutumnVisuals()
  readonly grudge=new Grudge()
  fields:LeafField[]=[]
  readonly actors:Actor[]
  private targets:MonsterModel[]=[]
  private cooldown=new Map<Move,number>()
  private queue:Copy[]=[]
  private replays:EchoReplay[]=[]
  echoReplayTrial=false
  private echoDamageReady=0
  private missiles:Missile[]=[]
  private waves:Wave[]=[]
  private leafLinks:LinkHazard[]=[]
  private nextLinkHit=0
  private serial=0
  private last?:Move
  private summoned=false
  private next=0
  private guardHabit=0
  private dodgeHabit=0
  private velocity=v()
  private previous=v()
  private scratch=v()
  private gapStart=v()
  private gapEnd=v()
  private endpoint=v()
  private wrist=v()
  private elbow=v()
  private chest=v()
  private unit=v()
  private spaceGoal=v()
  private spaceCandidate=v()
  private protectedZones:LeafField[]=[]
  private nextWave=-Infinity
  private waveGrace=-Infinity
  private returningDamage=false
  private posture=0
  private staggerAt=0
  private grudgeInside=false
  private formed=0
  private sceneVisible=true
  private fleeing=false
  private deathStarted=false
  private echoTurn=1
  private get isMr4(){return this.monster.data.id===mr4Momimomi.id}
  private openingSpoken=false
  private spokenUntil=0
  private spokenPriority=0
  private echoBurst?:{from:Vector3,time:number}
  constructor(private pack:MonsterModel[],hunter:HunterModel,arena:Arena,fx:Effects,weapon:WeaponData,private rng= Math.random){
    super(pack[0],hunter,arena,fx,weapon)
    this.actors=pack.map((model,slot)=>({slot,model,p:model.root.position,yaw:0,hp:0,expires:0,fade:0,hidden:false,track:0,hit:0,lean:0,head:model.root.getObjectByName('Head')!,thorax:model.root.getObjectByName('Thorax')!}))
    this.reset()
  }
  override get spaceReserved(){
    return super.spaceReserved || !!this.protectedZones?.length ||
      !!this.actors?.some(a=>a.hp>0 && !a.cast?.echoOrigin && (a.cast?.plan.id==='hide'||a.cast?.plan.id==='autumn')) ||
      !!this.queue?.some(c=>c.plan.id==='hide'||c.plan.id==='autumn')
  }
  override get cameraProfile(){return cameraProfile}
  override get sceneModels(){return this.pack??[this.monster]}
  override get reticleTargets(){return this.targets??[]}
  override get targetControlModels(){return this.pack??[this.monster]}
  override isTargetSlotVisible(m:MonsterModel){return this.actors.some(a=>a.model===m&&a.hp>0)}
  override setSceneModelsVisible(on:boolean){this.sceneVisible=on;this.refresh()}
  override get defeatDuration(){return 7}
  override get rageLabel(){return '怨秋覚醒'}
  override get statusNotice(){
    if(!this.formed||this.outcome)return ''
    const value=Math.floor(this.grudge.value)
    return this.grudgeInside?'落ち葉の中 · 怨念 '+value+'%':value>0?'怨念 '+value+'%':''
  }
  override get fieldDarkness(){const c=this.actors?.[0].cast;return c?.plan.id==='autumn'?.26*smooth(c.t-1.6):0}
  protected override get movementPenalty(){return this.grudgeInside?(this.rage?.6:.7):1}
  protected override get staminaRecoveryScale(){return this.grudge?.value>=50?.8:1}
  get grudgeEnabled(){return tuning.grudge}
  // Encounter-specific part response, calibrated independently for each playable hunter.
  protected override bossPartDamage(_part:MonsterModel['parts'][number],damage:number){
    if(this.returningDamage)return damage
    const hunter=this.tachi?'tachi':this.mimic?'mimic':this.flare?'flare':this.reaper?'reaper':this.prankster?'prankster':this.sniper?'sniper':this.naganotama?'naganotama':'greatsword'
    return Math.round(damage*partResponse[hunter])
  }
  private health(i:number){const a=this.actors[i];return a.hp>0?{name:a.model.data.name,hp:a.hp,max:this.echoMax}:undefined}
  protected override get bossGroundRadius(){return this.actors?.[0].hidden?0:this.monster.data.radius}
  private get echoMax(){return Math.round(this.monster.data.hp*tuning.echoHp)}
  override get secondaryBossHealth(){return this.health(1)}
  override get tertiaryBossHealth(){return this.health(2)}
  private get available(){return this.fields.filter(f=>!f.echo)}
  override reset(){
    super.reset();if(!this.actors)return
    this.protectedZones=[];this.fields=distribute(this.arena.radius,this.rng);this.queue=[];this.replays=[];this.echoDamageReady=0;this.waves=[];this.missiles=[];this.leafLinks=[];this.nextLinkHit=0;this.cooldown.clear()
    this.posture=this.staggerAt=this.grudge.value=this.grudge.immune=this.formed=this.next=this.serial=this.dodgeHabit=this.guardHabit=0
    this.last=this.echoBurst=undefined;this.fleeing=this.grudgeInside=this.summoned=this.deathStarted=false;this.nextWave=this.waveGrace=-Infinity
    this.openingSpoken=false;this.echoTurn=1;this.spokenUntil=this.spokenPriority=0
    this.previous.copy(this.p);this.velocity.set(0,0,0)
    for(const a of this.actors){a.hp=a.slot?0:this.bossHp;a.expires=a.fade=a.hit=a.track=a.lean=0;a.field=a.cast=undefined;a.hidden=false;a.yaw=yawTo(a.p,this.p);a.model.root.rotation.set(0,a.yaw,0);a.model.root.userData.autumn.reveal.value=1;a.model.root.userData.autumn.heat.value=0}
    this.visuals.begin();this.visuals.finish();this.visuals.root.visible=false;this.refresh()
  }
  dispose(){this.visuals.dispose();for(const a of [...this.actors].reverse())a.model.dispose(!a.slot)}
  private refresh(){
    if(!this.actors)return
    this.targets.length=0
    for(const a of this.actors){
      const main=this.actors[0].cast
      const forming=a.slot>0&&main?.plan.id==='summon'&&main.t>=3.5
      const hint=a.cast?.plan.id==='hide'&&a.cast.arrival>=0&&a.cast.t-a.cast.arrival>=4.5
      a.model.root.visible=this.sceneVisible&&(!a.hidden||!!hint)&&(a.hp>0||forming||a.fade>0||!a.slot&&this.outcome==='victory')
      if(a.hp>0&&!a.hidden&&!this.outcome)this.targets.push(a.model)
    }
    if(!this.sceneVisible)this.visuals.root.visible=false
  }
  protected override defaultLockTarget(){return this.targets?.[0]??this.monster}
  protected override canInterruptBoss(){return false}
  protected override acceptBossDamage(){return !this.outcome&&!this.actors?.[0].hidden}
  protected override findStrike(m:MonsterModel,volume?:HitVolume,dist?:(p:Vector3)=>number){return this.reticleTargets.includes(m)?super.findStrike(m,volume,dist):undefined}
  protected override onBossHit(_magic:boolean,damage:number){const a=this.actors[0];a.hp=this.bossHp;a.hit=.24;a.lean=Math.sin(yawTo(a.p,this.p)-a.yaw)||.35;this.posture+=damage}
  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hitTargets?:Set<object>,spell?:string,ctx?:SecondaryStrike){
    let total=0
    for(let index=1;index<this.actors.length;index++){
      const a=this.actors[index]
      if(!a.hp||a.hidden||this.outcome||hitTargets?.has(a.model)||ctx?.target&&ctx.target!==a.model)continue
      const part=this.findStrike(a.model,volume);if(!part)continue
      const amount=Math.min(a.hp,Math.max(1,Math.round(damage*part.config.multiplier)))
      a.hp-=amount;a.hit=.22;total+=amount;hitTargets?.add(a.model);ctx?.onDamage(a.model,part.center,amount)
      this.fx.hit(part.center,amount,spell??a.model.data.name,ember,false,false)
      if(!a.hp)this.removeEcho(a,true)
      if(!area)break
    }return total
  }
  private removeEcho(a:Actor,killed:boolean){
    if(!a.field||a.fade>0)return
    this.endCast(a);a.hp=0;a.hidden=false;a.fade=1.8;a.model.root.userData.autumn.order.value=2
    this.queue=this.queue.filter(e=>e.to!==a.slot);this.replays=this.replays.filter(e=>e.to!==a.slot)
    this.missiles=this.missiles.filter(e=>e.actor!==a);this.waves=this.waves.filter(e=>e.actor!==a);this.leafLinks=this.leafLinks.filter(link=>link.owner!==a)
    if(killed&&!this.outcome){
      this.echoBurst={from:a.p.clone(),time:this.elapsed};this.actors[0].hit=.3
      this.returningDamage=true
      try{this.applyMonsterHit(this.monster.parts[0],Math.round(this.monster.data.hp*tuning.echoReturn),'分身討伐',crimson)}finally{this.returningDamage=false}
    }
    this.refresh()
  }
  private planLinks(fields=this.available){
    return linePlan(fields,this.p,this.rage?7:5,this.rng,this.arena.radius)
  }
  private plan(id:Move,presetLinks?:LeafLink[]):Plan{
    const fs=this.available,free=fs.filter(f=>!f.reserved.size&&!this.protectedZones.includes(f)),rng=this.rng
    let fields:LeafField[]=[],pairs:Plan['pairs']=[],paths:Plan['paths']=[]
    switch(id){
      case 'opening':case 'rage':fields=fs;break
      case 'beam':fields=shuffled(fs,rng).slice(0,this.rage?4:3);break
      case 'summon':{
        const candidates=shuffled(free,rng).sort((a,b)=>Number(flatDistance(b.p,this.m)>=tuning.echoBossGap)-Number(flatDistance(a.p,this.m)>=tuning.echoBossGap))
        const first=candidates[0]
        if(first){
          const second=candidates.find(f=>flatDistance(f.p,first.p)>=tuning.echoSiblingGap)??candidates[1]
          fields=second?[first,second]:[first]
        }
        break
      }
      case 'hands':fields=nearest(fs,this.p).slice(0,3);break
      case 'hide':fields=shuffled(nearest(fs,this.m).slice(0,3).filter(f=>flatDistance(f.p,this.p)<=tuning.safeRadius+this.weapon.walk*.6*4),rng).sort((x,y)=>Number(flatDistance(x.p,this.m)<1)-Number(flatDistance(y.p,this.m)<1)).slice(0,1);break
      case 'autumn':{const close=nearest(fs,this.p)[0];fields=[close,...shuffled(fs.filter(f=>f!==close),rng).slice(0,6)];break}
      case 'links':pairs=presetLinks??this.planLinks(fs);fields=[...new Set(pairs.flatMap(pair=>[pair.a,pair.b]))];break
      case 'hunt':paths=surround(free,this.p,this.velocity,this.arena.radius,rng);fields=paths.map(p=>p.f);break
    }
    return {id,fields,pairs,paths,tempo:id in recovery&&id!=='hide'&&id!=='autumn'?tuning.attackTempo*(this.rage?momimomi.rage.tempo:1):1}
  }
  private startEcho(a:Actor,copy:Copy){
    const original=copy.plan
    // A copy must not create a second incompatible safe zone while the core is attacking.
    const substitution=original.id==='hunt'||(this.monster.data.id===mr4Momimomi.id&&(original.id==='hide'||original.id==='autumn'))||
      original.id==='hide'&&flatDistance(original.fields[0].p,this.m)<tuning.echoBossGap
    let plan=original
    if(substitution){
      const id=echoAlternative(flatDistance(a.p,this.p),this.available.length>0,copy.avoid,this.rng)
      plan=this.plan(id)
    }else if(original.id==='links'){
      const pairs=this.planLinks()
      plan=pairs.length?this.plan('links',pairs):this.plan('cutter')
    }
    this.start(a,plan,copy)
  }
  private startReplay(a:Actor,event:EchoReplay){
    // Reuse the attack's animation and defensive grammar, never the parent's field plan.
    const id=event.id
    this.start(a,{id,fields:[],pairs:[],paths:[],tempo:isAttack(id)&&id!=='hide'&&id!=='autumn'?tuning.attackTempo*(this.rage?momimomi.rage.tempo:1):1})
    const c=a.cast!
    c.echoOrigin=a.p.clone()
    const local=yawTo(a.p,this.p)
    const side=a.slot===1?1:-1
    const lead=this.rage?.19:.12
    const target=this.p.clone().addScaledVector(this.velocity,lead)
    const yaw=yawTo(a.p,target)
    a.yaw=id==='combo'?local:yaw
    // The two echoes approach from different sides, without retargeting after a warning.
    if(id==='rush')forward(yaw+side*.095,c.travel)
    const f=forward(yaw,v()),l=forward(yaw+Math.PI/2,v())
    const offset=(front:number,across:number)=>{
      const p=c.echoOrigin!.clone().addScaledVector(f,front).addScaledVector(l,side*across)
      this.arena.resolve(p,.65);p.y=this.arena.height(p.x,p.z);return p
    }
    if(id==='beam')c.aim=[offset(19,0)]
    if(id==='hands')c.aim=[offset(7.7,.25),offset(7.3,-2.7)]
    if(id==='links')c.aim=[offset(1.4,-2),offset(8.4,1.55),offset(1.4,2),offset(8.4,3.2)]
    if(id==='hunt')c.aim=[offset(4.3,0),offset(6,2.6),offset(6,-2.6)]
    if(id==='cutter')c.aim=[target]
  }
  private openRoute(from:Vector3,to:Vector3,refugeRadius:number){
    const length=flatDistance(from,to), walk=Math.max(0,length-refugeRadius+.5)
    for(let d=0;d<walk+.4;d+=.4){
      const t=Math.min(walk,d)/Math.max(.01,length)
      if(this.arena.blocksGround(from.x+(to.x-from.x)*t,from.z+(to.z-from.z)*t,.48))return false
    }
    return true
  }
  private start(a:Actor,plan:Plan,copy?:Copy){
    const {id,fields}=plan
    const c:Cast={plan,t:0,serial:++this.serial,seen:new Set(),hit:new Set(),aim:[],origins:[],travel:v(),arrival:-1}
    if(!a.slot && this.specific?.cue===id){
      const opening=plan.pairs[plan.pairs.length-1]
      const eligible=id==='links'?this.leafLinks.length===0 && plan.pairs.length>1 &&
        this.openRoute(this.p,this.endpoint.lerpVectors(opening.a.p,opening.b.p,.5),1.65):
        id==='hide'?fields.length>0 && this.openRoute(this.p,fields[0].p,tuning.safeRadius):true
      c.altered=this.specific?.begin(id,eligible)
      if(c.altered && id==='links')plan.pairs=[...plan.pairs].reverse()
      if(c.altered && id==='beam'){
        const extra=this.available.find(f=>!fields.includes(f)&&!f.echo)
        if(extra)fields.push(extra)
        else if(fields.length)fields.push(fields[0])
      }
    }
    a.cast=c;a.model.root.userData.autumn.order.value=id==='hide'?3:0
    for(const f of fields)f.reserved.add(c.serial)
    if(!a.slot){this.last=id;this.callout=moves[id][0];this.cooldown.set(id,this.elapsed+moves[id][2]);this.setBoss(id==='rage'?'rage':'windup')}
    if(!a.slot&&(id==='autumn'||id==='hide'))this.protectedZones=fields
    const original=copy?.plan??plan
    // In MR4 the echoes take turns in the gaps between the real boss's attacks.
    if(this.echoReplayTrial){
      if(!a.slot&&isAttack(id))for(const slot of [1,2] as const){
        const at=this.elapsed+echoDelays[slot],echo=this.actors[slot]
        if(echo.hp>0&&at<echo.expires-1e-7)this.replays.push({to:slot,at,id})
      }
    }else if(this.isMr4){
      if(!a.slot&&!this.queue.length&&['beam','combo','rush','hands','cutter'].includes(id)){
        const next=[this.actors[this.echoTurn],this.actors[3-this.echoTurn]].find(e=>e.hp>0)
        if(next){
          this.echoTurn=3-next.slot
          const reply=id==='cutter'||id==='hands'?'combo':id==='combo'?'cutter':'hands'
          this.queue.push({to:next.slot,at:this.elapsed,plan:this.plan(reply)})
        }
      }
    }else if(a.slot<2&&this.actors[a.slot+1].hp>0&&!['opening','summon','rage','stagger'].includes(original.id))
      this.queue.push({to:a.slot+1,at:this.elapsed+(this.rage?.8:1.2),plan:original,avoid:a.slot?id:undefined})
    if(!a.slot){
      const key:MomimomiVoice|undefined=id==='opening'?'opening':id==='summon'?'summon':id==='rage'?'rage':
        id==='hide'?'hide':id==='cutter'||id==='combo'?'normal1':id==='rush'||id==='hands'?'normal2':undefined
      if(key)this.speak(key, id==='rage'||id==='summon'?4:id==='opening'||id==='hide'?3:1)
    }
    if(id==='hide'||id==='autumn')this.fx.sound('maple-omen',a.p)
    else this.fx.sound(a.slot===2?'maple-echo-b':a.slot===1?'maple-echo-a':'maple-rustle',a.p,.72)
    if(id==='rush')forward(yawTo(a.p,this.p),c.travel)
    if(id==='hands')for(const f of fields)c.aim.push(bound(this.p.clone().addScaledVector(this.velocity,this.rage?.45:.22).sub(f.p).clampLength(0,9).add(f.p),this.arena.radius-.5))
  }
  private speak(key:MomimomiVoice,priority:number){
    if(this.elapsed<this.spokenUntil&&priority<=this.spokenPriority)return
    this.spokenUntil=this.elapsed+momimomiVoiceLength[key]
    this.spokenPriority=priority
    const a=this.actors[0]
    // Keep the two roars and the terminal taunt centered regardless of the last teleport.
    const center=key==='intro'||key==='defeat'||key==='playerDown'
    this.fx.sound(momimomiVoices[key],center?this.p:a.p)
  }
  private endCast(a:Actor){const c=a.cast;if(!c)return;for(const f of c.plan.fields)f.reserved.delete(c.serial);a.cast=undefined;a.hidden=false}
  private once(c:Cast,key:number,at:number){if(c.t+1e-7<at||c.seen.has(key))return false;c.seen.add(key);return true}
  private hurt(a:Actor,base:number,source:Vector3,kind:'normal'|'combo'|'wave'|'absolute'|'line'='normal'){
    if(this.outcome)return
    if(a.slot&&this.echoReplayTrial) {
      const core=this.actors[0].cast?.plan.id
      if(core==='hide'||core==='autumn'||a.cast?.echoQuiet||this.elapsed<this.echoDamageReady)return
      const hit=this.resolvePlayerDamage({damage:clamp(Math.round(base*.76),12,27),soloImpact:'fixed',knockdown:false,
        lightReaction:{stun:.12,immunity:.38}},source,1,1,undefined,a.model.data.name)
      if(hit==='hit'||hit==='guarded')this.echoDamageReady=this.elapsed+.52
      return
    }
    if(this.monster.data.id===mr4Momimomi.id) {
      const grazed=kind==='line'&&this.playerCollisionImmune
      const damage=kind==='absolute'&&!a.slot?mr4MomimomiDamage.strong:
        base<=12||grazed?mr4MomimomiDamage.weak:
        a.slot||base<=20?mr4MomimomiDamage.midWeak:mr4MomimomiDamage.main
      const label=a.slot?a.model.data.name:kind==='line'?moves.links[0]:kind==='wave'?moves.hunt[0]:
        a.cast?moves[a.cast.plan.id][0]:'モミモミG'
      this.resolvePlayerDamage({damage,knockdown:false,fixedImpact:true,soloImpact:kind==='absolute'&&!a.slot?'finisher':grazed?'light':undefined,unblockable:['wave','absolute','line'].includes(kind),
        lightReaction:{stun:kind==='combo'?.12:.23,immunity:.64}},source,1,1,
        kind==='absolute'||grazed?'status-expiry':undefined,label)
      return
    }
    const mult=(a.slot?tuning.echoPower:1)*(this.rage?1.15:1)*(this.grudge.value>=80?1.15:1)
    const bypass=kind==='absolute'||kind==='line'&&this.playerCollisionImmune
    const amount=base*(kind==='line'&&this.playerCollisionImmune?.5:1)
    this.resolvePlayerDamage({damage:bypass?Math.round(amount*mult):amount,knockdown:false,unblockable:['wave','absolute','line'].includes(kind),lightReaction:{stun:kind==='combo'?.12:.25,immunity:kind==='combo'?.16:.48}},source,mult,1,bypass?'status-expiry':kind==='combo'?'ignore-hit-immunity':undefined,a.slot?a.model.data.name:'')
  }
  private actorPose(a:Actor,dt:number,motion:Parameters<MonsterModel['animate']>[0],phase?:number){
    a.model.root.rotation.y=a.yaw;a.model.animate(motion,dt,phase)
    a.track+=(clamp(wrap(yawTo(a.p,this.p)-a.yaw),-.58,.58)-a.track)*damp(this.rage?8:3,dt)
    a.head.rotateY(a.track*.8);a.hit=Math.max(0,a.hit-dt)
    if(a.hit){a.thorax.rotateZ(a.lean*.24*Math.sin(Math.PI*a.hit/.3));a.thorax.rotateX(-.14*a.hit/.3)}
    const cast=a.cast
    if(cast?.altered){
      const t=cast.t
      if(motion==='links'){const sweep=Math.sin(t*5)*Math.sin(Math.PI*clamp(t/3,0,1));a.head.rotateY(.38*sweep);a.thorax.rotateZ(-.13*sweep)}
      if(motion==='beam'){const recoil=Math.exp(-8*((t+0.9)%1.05));a.thorax.rotateX(-.31*recoil);a.head.rotateX(.18*recoil)}
      if(motion==='hide'){const fold=Math.min(1,t/.6)*Math.min(1,Math.max(0,(cast.arrival+6-t)));a.thorax.rotateZ(.24*fold);a.head.rotateY(-.39*fold)}
    }
    a.model.root.updateMatrixWorld(true)
    for(const part of a.model.parts)part.center.copy(part.local).applyMatrix4(part.bone.matrixWorld)
  }
  protected override updateBoss(dt:number){
    if(this.outcome)return
    const main=this.actors[0];main.hp=this.bossHp
    this.specific?.tick(this.elapsed,!!main.cast?.altered)
    this.visuals.begin()
    if(!this.openingSpoken&&this.next===0&&!this.formed&&!main.cast){
      this.openingSpoken=true;this.speak('intro',9);this.next=this.elapsed+momimomiVoiceLength.intro+.11
    }
    if(this.openingSpoken&&!this.formed&&!main.cast&&this.elapsed<this.next&&this.elapsed<=momimomiVoiceLength.intro+.13){
      this.actorPose(main,dt,'roar',this.elapsed/(momimomiVoiceLength.intro+.11))
      this.visuals.vortex(main.p,this.elapsed,1.8,3.1,28,ember)
      this.visuals.finish();this.refresh();return
    }
    const change=1-Math.exp(-dt*5)
    this.velocity.lerp(this.scratch.subVectors(this.p,this.previous).multiplyScalar(1/dt).clampLength(0,8),change);this.previous.copy(this.p)
    this.guardHabit+=(Number(this.guarding)-this.guardHabit)*dt*.85
    this.dodgeHabit+=(Number(this.playerRolling)-this.dodgeHabit)*dt*1.6
    for(const f of this.fields){f.safe=false;f.flare=Math.max(0,f.flare-dt*1.7);f.drift.multiplyScalar(Math.exp(-dt*4));f.r=tuning.fieldRadius*(this.rage?1.15:1)}
    this.grudgeInside=this.formed>=1&&this.fields.some(f=>!f.echo&&flatDistance(f.p,this.p)<=f.r)
    if(this.grudge.tick(dt,this.grudgeInside))this.resolvePlayerDamage({
      damage:this.monster.data.id===mr4Momimomi.id?mr4MomimomiDamage.weak:25,knockdown:false,
    },this.p,1,1,'status-expiry','怨念爆発')
    if(this.outcome){this.visuals.finish();return}
    if(this.protectedZones.length&&!this.queue.some(e=>e.plan.id==='autumn'||e.plan.id==='hide')&&!this.actors.some(a=>!a.cast?.echoOrigin&&(a.cast?.plan.id==='autumn'||a.cast?.plan.id==='hide')))this.protectedZones=[]
    if(this.isMr4)this.queue=this.queue.filter(q=>this.actors[q.to].hp>0)
    const echoActing=this.isMr4&&!this.echoReplayTrial&&this.actors.some(a=>a.slot&&a.cast&&a.hp)
    if(!main.cast&&this.elapsed>=this.next&&!echoActing&&(!this.isMr4||!this.queue.length)){
      let id:Move|undefined,links:LeafLink[]|undefined
      if(!this.formed)id='opening'
      else if(!this.summoned&&this.bossHp<=this.monster.data.hp*.60){id='summon';this.summoned=true}
      else if(!this.rage&&this.bossHp<=this.monster.data.hp*.35){id='rage';this.rage=true}
      else if(this.posture>this.monster.data.hp*.28&&this.elapsed>this.staggerAt){id='stagger';this.posture=0;this.staggerAt=this.elapsed+22}
      else {
        const fields=this.available
        links=(this.cooldown.get('links')??0)<=this.elapsed&&this.last!=='links'?this.planLinks(fields):[]
        id=choose({p:this.p,m:this.m,v:this.velocity,fields,linksReady:links.length===(this.rage?7:5),rage:this.rage,hp:this.bossHp/this.monster.data.hp,clock:this.elapsed,previous:this.last,ready:this.cooldown,guard:this.guardHabit,dodge:this.dodgeHabit,casting:['swing','cast','charge'].includes(this.playerState),drinking:this.drinking,echoMoves:this.actors.slice(1).map(a=>a.cast?.plan.id),radius:this.arena.radius,rng:this.rng,walk:this.weapon.walk*(this.rage?.6:.7)})
      }
      if(id){const plan=this.plan(id,links);if((id!=='hide'||plan.fields.length)&&(id!=='hunt'||plan.paths.length===4)&&(id!=='links'||plan.pairs.length===(this.rage?7:5)))this.start(main,plan)}
      if(!main.cast)this.next=this.elapsed+.18
    }
    for(const a of this.actors){
      if(this.outcome)break
      if(a.slot&&a.hp&&this.elapsed>=a.expires)this.removeEcho(a,false)
      if(a.slot&&!a.hp){if(a.fade>0){a.fade=Math.max(0,a.fade-dt);const f=1-a.fade/1.8;this.actorPose(a,dt,'dissolve',f);a.model.root.userData.autumn.reveal.value=1-f;this.visuals.vortex(a.p,this.elapsed,2,4,45,ember);if(a.fade===0&&a.field){a.field.echo=0;a.field=undefined}}continue}
      if(a.slot&&this.echoReplayTrial){
        const i=this.replays.findIndex(q=>q.to===a.slot&&q.at<=this.elapsed+1e-7)
        if(i>=0){
          const due=this.replays.splice(i,1)[0]
          // Never silently run a stale warning after its promised beat.
          if(!a.cast)this.startReplay(a,due)
        }
      }else if(!a.cast&&a.slot&&(!this.isMr4||!main.cast&&!echoActing&&this.elapsed>=this.next)){const i=this.queue.findIndex(q=>q.to===a.slot&&q.at<=this.elapsed+1e-7);if(i>=0)this.startEcho(a,this.queue.splice(i,1)[0])}
      if(a.slot&&!a.hidden&&a.cast?.plan.id!=='hide'&&(!this.echoReplayTrial||!a.cast))this.spaceEcho(a,dt)
      if(a.cast)this.castStep(a,a.cast,dt)
      else this.glide(a,dt)
      a.model.root.userData.autumn.heat.value=this.rage?.95:0
    }
    if(!this.outcome)this.hazards(dt)
    for(const a of this.actors)if(a.hp&&!a.hidden){
      a.model.emitter('Thorax',this.chest)
      const tint=a.slot===2?wine:a.slot===1?ivory:this.rage?crimson:ember
      for(let i=0;i<10;i++){
        const f=(this.elapsed*.35+i*.618)%1,angle=i*2.4+this.elapsed*1.1
        this.visuals.leaf(this.chest.x+Math.cos(angle)*(1.4+f),this.chest.y*(1-f)+.12,this.chest.z+Math.sin(angle)*(1.4+f),.12,angle+f*4,f,tint)
      }
    }
    for(const f of this.fields)this.visuals.field(f,this.elapsed,this.rage,this.formed,this.p)
    if(this.echoBurst){const t=this.elapsed-this.echoBurst.time;if(t<.8)this.visuals.stream(this.echoBurst.from,this.monster.parts[1].center,t,.12,wine);else this.echoBurst=undefined}
    this.refresh();this.visuals.finish()
  }
  private echoSeparation(a:Actor,point:Vector3,margin=0){
    const other=this.actors[a.slot===1?2:1]
    return Math.min(flatDistance(point,this.m)-tuning.echoBossGap-margin,
      other.hp?flatDistance(point,other.p)-tuning.echoSiblingGap-margin:Infinity)
  }
  private spaceEcho(a:Actor,dt:number){
    const separation=this.echoSeparation(a,a.p)
    if(separation>=0)return
    const sibling=this.actors[a.slot===1?2:1]
    const awayFrom=sibling.hp&&flatDistance(a.p,sibling.p)-tuning.echoSiblingGap<flatDistance(a.p,this.m)-tuning.echoBossGap?sibling.p:this.m
    const angle=flatDistance(awayFrom,a.p)>.01?yawTo(awayFrom,a.p):a.yaw+(a.slot===1?1:-1)*Math.PI/2
    const stride=momimomi.speed*1.42*dt
    let best=separation
    for(const offset of [0,.8,-.8,1.6,-1.6]){
      this.spaceCandidate.copy(a.p).addScaledVector(forward(angle+offset,this.unit),stride)
      this.arena.resolve(this.spaceCandidate,momimomi.radius)
      const score=this.echoSeparation(a,this.spaceCandidate)
      if(score>best+1e-5){best=score;this.spaceGoal.copy(this.spaceCandidate)}
    }
    if(best>separation)a.p.copy(this.spaceGoal)
  }
  private glide(a:Actor,dt:number){
    const d=flatDistance(a.p,this.p),angle=yawTo(a.p,this.p),turn=wrap(angle-a.yaw)
    a.yaw+=turn*damp(3,dt)
    const fast=d>13,speed=momimomi.speed*(fast?1.6:1)*(a.slot?.72:1)
    const retreat=!a.slot&&this.fleeing&&this.elapsed<this.next&&d<9
    let moving=retreat||d>(a.slot?tuning.echoRange:2.65)
    if(moving){
      this.spaceCandidate.copy(a.p).addScaledVector(forward(retreat?angle+Math.PI+.44:angle,this.unit),dt*speed)
      this.arena.resolve(this.spaceCandidate,momimomi.radius)
      if(!a.slot||this.echoSeparation(a,this.spaceCandidate)>=0)a.p.copy(this.spaceCandidate)
      else moving=false
    }
    this.actorPose(a,dt,moving?fast?'run':'walk':Math.abs(turn)>.55?'turn':this.rage?'rageIdle':'idle')
    this.visuals.vortex(a.p,this.elapsed,.88,1.9,10,ember)
  }
  private localReplayStep(a:Actor,c:Cast,dt:number,end:number) {
    const {id}=c.plan,o=c.echoOrigin!,t=c.t,fx=this.visuals,tint=a.slot===1?ivory:wine
    const core=this.actors[0].cast?.plan.id
    if(core==='hide'||core==='autumn')c.echoQuiet=true
    const warning=c.echoQuiet?tint:a.slot===1?0xffad72:0xdc66b2
    this.actorPose(a,dt,id,clamp(t/end,0,1))
    const line=(index:number,at:number,from:Vector3,to:Vector3,width=.86)=>{
      if(t>at+.22)return
      fx.line(from,to,t<at?.075:.29,t<at?warning:tint,.11)
      if(t<at&&!c.echoQuiet){
        forward(yawTo(from,to)+Math.PI/2,this.unit)
        for(const side of [-1,1]){
          this.chest.copy(from).addScaledVector(this.unit,side*width)
          this.endpoint.copy(to).addScaledVector(this.unit,side*width)
          fx.line(this.chest,this.endpoint,.043,warning,.09)
        }
      }
      if(t>=at)fx.stream(from,to,t,.13,tint,14,.34)
      if(this.once(c,index,at)&&!c.echoQuiet&&pointSegmentSquared(this.p,from,to)<width**2)this.hurt(a,26,from)
    }
    const circle=(index:number,at:number,center:Vector3,max:number,min=0)=>{
      if(t>at+.30)return
      fx.ring(center,max,t<at?warning:tint)
      if(min)fx.ring(center,min,safe)
      if(t>=at)fx.vortex(center,t,max,1.75,28,tint)
      const d=flatDistance(this.p,center)
      if(this.once(c,index,at)&&!c.echoQuiet&&d>=min&&d<=max)this.hurt(a,32,center)
    }
    switch(id){
      case 'beam':
        line(0,1.2,o,c.aim[0],.93)
        if(t<1.2)fx.vortex(o,t,1.42,4.2,26,tint)
        break
      case 'links':
        line(0,1.58,c.aim[0],c.aim[1]);line(1,2.06,c.aim[2],c.aim[3])
        if(t<1.58)fx.stream(o,c.aim[0],t,.09,tint,15)
        break
      case 'hands':
        c.aim.forEach((p,i)=>{
          const at=.84+i*.52
          line(i,at,o,p,1.0)
          if(t<at+.18)fx.stream(this.chest.copy(o).addScaledVector(this.unit.set(0,1,0),2.1),p,t,.24,tint,17)
        })
        break
      case 'hunt':
        c.aim.forEach((p,i)=>circle(i,1.26+i*.26,p,2.3))
        break
      case 'hide':
        a.model.root.userData.autumn.reveal.value=1-.69*smooth((t-.15)/.34)*(1-smooth((t-1.02)/.25))
        circle(0,1.52,o,6.3,2.15)
        break
      case 'autumn':
        circle(0,1.85,o,8.4,2.7)
        break
    }
    if(t>=end-1e-7){this.endCast(a);a.model.root.userData.autumn.reveal.value=1}
  }
  private castStep(a:Actor,c:Cast,dt:number){
    const {id,fields,tempo}=c.plan
    c.t+=dt*tempo
    const t=c.t,fx=this.visuals
    if(c.echoOrigin){
      const core=this.actors[0].cast?.plan.id
      if(core==='hide'||core==='autumn')c.echoQuiet=true
      const local=echoLife[id as AttackMove]
      if(local){this.localReplayStep(a,c,dt,local);return}
    }
    let end:number=moves[id][1],clipT=t
    const extraShot=id==='beam'?Math.max(0,fields.length-3)*1.05:0
    if(extraShot&&t>=3.55)clipT=t-extraShot
    end+=extraShot
    if(id==='hide'){end=c.arrival<0?Infinity:c.arrival+7;clipT=c.arrival<0?Math.min(.95,t):1+Math.max(0,t-c.arrival)}
    const tail=recovery[id as AttackMove]
    if(tail){
      const [from,cut]=tail,clipEnd=moves[id][1]
      end-=cut
      if(clipT>=from)clipT=from+(clipT-from)*(clipEnd-from)/(clipEnd-from-cut)
    }
    if(id!=='rush'&&id!=='hide'&&id!=='beam'&&id!=='combo')a.yaw+=wrap(yawTo(a.p,this.p)-a.yaw)*damp(1.8,dt)
    if(id==='combo'&&t<.46&&!c.echoOrigin)a.yaw+=wrap(yawTo(a.p,this.p)-a.yaw)*damp(7,dt)
    this.actorPose(a,dt,id,clamp(clipT/moves[id][1],0,1))
    const reveal=a.model.root.userData.autumn.reveal
    a.model.emitter('Thorax',this.chest)
    switch(id){
      case 'opening':
        if(t>1.2)fx.vortex(a.p,t,3.9,6.8,66,ember)
        if(t>=2.2&&t<3.6)for(const f of fields)fx.stream(this.chest,this.endpoint.copy(this.chest).lerp(f.p,clamp((t-2.2)/.8,0,1)),t,.048,ember,18)
        this.formed=smooth((t-3)/.6);break
      case 'beam':{
        if(c.altered)fields.forEach((f,i)=>{
          for(let n=0;n<=i;n++)fx.ring(f.p,1.15+n*.38,ivory)
          if(i+1<fields.length)fx.line(f.p,fields[i+1].p,.065,ember,.18)
        })
        for(let i=0;i<fields.length;i++){
          const fire=1.2+i*1.05,start=i===0?0:1.45+(i-1)*1.05,warp=start+(i===0?.54:.29)
          const f=fields[i]
          if(c.altered && i>0 && c.origins[i-1] && c.aim[i-1] && t>=start && t<=fire+.18){
            const old=c.origins[i-1],tip=c.aim[i-1],width=this.specific!.pattern.echoWidth
            fx.line(old,tip,t<fire?.06:width/2,t<fire?ivory:ember,0)
            if(t>=fire&&!c.hit.has(70+i) && pointSegmentSquared(this.p,this.elbow.copy(old).setY(0),this.endpoint.copy(tip).setY(0))<=(width/2)**2){
              c.hit.add(70+i);this.hurt(a,22,old)
            }
          }
          if(t<start||t>fire+.30)continue
          const destination=!a.slot||!f.echo&&this.echoSeparation(a,f.p)>=0?f.p:a.p
          if(t<warp){if(destination===f.p)f.flare=1;fx.ring(destination,2.3+Math.sin(t*22)*.25,ivory);reveal.value=1-smooth((t-start)/(warp-start));fx.vortex(a.p,t,2.8,6,30,crimson)}
          if(this.once(c,i,warp)){a.p.copy(destination);a.yaw=yawTo(a.p,this.p);a.model.root.rotation.y=a.yaw;a.model.root.updateMatrixWorld(true);this.fx.sound('maple-omen',a.p,.6);if(!a.slot&&i===0)this.speak('warp',2)}
          if(t>=warp){
            a.hidden=false;reveal.value=smooth((t-warp)/.18)
            const origin=c.origins[i]??=a.model.emitter('Thorax',v())
            if(!c.aim[i]||t<fire-(this.isMr4?.49:.22)){
              const dst=this.scratch.copy(this.p).addScaledVector(this.velocity,this.rage?.19:.08);a.yaw=yawTo(a.p,dst)
              const dir=forward(a.yaw,this.unit)
              ;(c.aim[i]??=v()).copy(origin).addScaledVector(dir,65).setY(.64)
              ;(c.aim[i+8]??=v()).copy(dst).setY(1.04)
            }
            const b=c.aim[i],hot=t>=fire
            const waist=c.aim[i+8]
            fx.line(origin,waist,hot?.39:.045,hot?crimson:0xff5148,0);fx.line(waist,b,hot?.37:.045,hot?crimson:0xff5148,0)
            if(hot){
              fx.stream(origin,waist,t,.14,ivory,13,.41);fx.stream(waist,b,t,.15,ivory,46,.43)
              if(this.once(c,50+i,fire))this.fx.sound('maple-impact',a.p)
              if(!c.hit.has(i)&&pointSegmentSquared(this.p,this.elbow.copy(origin).setY(0),this.endpoint.copy(b).setY(0))<.95**2){c.hit.add(i);this.hurt(a,26,origin)}
            }
            else fx.vortex(origin,t,.8,1.2,21,wine)
          }
        }break}
      case 'links':
        if(c.altered){
          const first=c.plan.pairs[0]
          const gap=this.scratch.lerpVectors(first.a.p,first.b.p,.5)
          const remaining=this.specific!.pattern.crossingSeconds-t/tempo
          if(remaining>0)fx.ring(gap,1.65,remaining<1?ember:safe)
          c.plan.pairs.forEach((pair,i)=>{
            const fire=1.55+i*(.34-.06*this.specific!.strength)
            if(t<fire){
              fx.line(pair.a.p,pair.b.p,.045,ivory,.15)
              for(let n=0;n<=i;n++)fx.ring(pair.a.p,.85+n*.26,ivory)
            }
            if(this.once(c,110+i,fire))this.leafLinks.push({...pair,owner:a,expires:this.elapsed+tuning.linkLifetime+2,hit:false,gap:gap.clone(),gapUntil:this.elapsed+this.specific!.pattern.crossingSeconds-fire/tempo,lastContact:-Infinity})
          })
          break
        }
        if(t>=1.4&&t<2.1)for(const {a:f,b:g} of c.plan.pairs)if(!f.echo&&!g.echo)fx.stream(f.p,g.p,t,.043,crimson,5)
        if(this.once(c,0,2.1)){
          for(const link of c.plan.pairs)this.leafLinks.push({...link,owner:a,expires:this.elapsed+tuning.linkLifetime,hit:false})
          this.fx.sound('maple-impact',a.p,.55)
        }
        break
      case 'rush':{
        const moving=t>=1.05&&t<=3.05
        if(t<1.05){this.endpoint.copy(a.p).addScaledVector(c.travel,16);fx.line(a.p,this.endpoint,.16,crimson)}
        if(moving){
          this.spaceCandidate.copy(a.p).addScaledVector(c.travel,9.15*dt*tempo)
          this.arena.resolve(this.spaceCandidate,momimomi.radius)
          if(!a.slot||this.echoSeparation(a,this.spaceCandidate)>=Math.min(0,this.echoSeparation(a,a.p)))a.p.copy(this.spaceCandidate)
          a.yaw+=Math.min(1,(t-1.05)*3.2)*tau*2*dt*tempo
          fx.vortex(a.p,t,3.35,4.8,98,crimson)
          if(!c.hit.has(-1)&&flatDistance(a.p,this.p)<2.65){c.hit.add(-1);this.hurt(a,28,a.p)}
          for(const f of this.available)if(!c.echoOrigin&&!c.hit.has(f.id)&&flatDistance(a.p,f.p)<=f.r){
            c.hit.add(f.id);f.flare=1
            const start=Math.max(this.elapsed+.35,this.nextWave);this.nextWave=start+.78;this.waves.push({actor:a,p:f.p.clone(),start,hit:false})
          }
        }a.model.setFlightOffset(moving&&this.fields.some(f=>f.flare>.7&&flatDistance(f.p,a.p)<f.r)?.23:0);break}
      case 'hide':{
        const f=fields[0];
        if(c.altered && (c.arrival<0||t<c.arrival+5)){
          for(let i=0;i<8;i++){
            const p=this.scratch.lerpVectors(this.p,f.p,((i/8+t*.35)%1))
            fx.leaf(p.x,p.y+.42,p.z,.42,t*2+i,.7,ivory)
          }
          if(this.once(c,111,.4))this.fx.sound('maple-rustle',f.p)
        }
        if(t<.8){reveal.value=1-smooth((t-.4)/.4);break}
        if(c.arrival<0){
          if(!a.hidden&&this.selectedLockTarget===a.model)this.clearLockTarget()
          a.hidden=true;const d=flatDistance(a.p,f.p),step=dt*12.6
          a.p.lerp(f.p,Math.min(1,step/Math.max(d,.00001)))
          for(const patch of this.fields)if(flatDistance(a.p,patch.p)<patch.r){patch.flare=1;if(!c.hit.has(patch.id)){c.hit.add(patch.id);this.fx.sound('maple-rustle',patch.p)}}
          if(d<=step){c.arrival=t;this.fx.sound('maple-omen',f.p);f.flare=1}
        }
        if(c.arrival>=0){const wait=t-c.arrival
          if(wait<5){f.flare=.72;fx.ring(f.p,tuning.safeRadius,safe);fx.vortex(f.p,t,tuning.safeRadius,wait>3.5?3.2:1.4,45,ivory);if(wait>=4.5){a.model.root.visible=true;reveal.value=(wait-4.5)*1.4}}
          if(this.once(c,90,c.arrival+5)){a.hidden=false;reveal.value=1;this.fx.sound('maple-impact',a.p);if(flatDistance(a.p,this.p)>tuning.safeRadius)this.hurt(a,75,a.p,'absolute')}
          const core=c.altered?this.specific!.pattern.refugeCore:0
          if(c.altered && wait>=4.3 && wait<6.25){fx.ring(a.p,core,crimson);fx.disc(a.p,core,ember)}
          if(c.altered && this.once(c,112,c.arrival+6.25)){
            this.fx.ring(a.p,.3,core,.45,crimson);this.fx.sound('maple-impact',a.p)
            if(flatDistance(a.p,this.p)<=core)this.hurt(a,28,a.p,'wave')
          }
          if(wait>=5&&wait<6)this.storm(a.p,t,tuning.safeRadius)
        }break}
      case 'cutter':
        if(t<.8)fx.vortex(this.chest,t,1.55,1.45,23,ember)
        if(this.once(c,0,.8)){const yaw=yawTo(a.p,c.echoOrigin?c.aim[0]:this.p);for(let i=-2;i<=2;i++)this.missiles.push({actor:a,p:a.p.clone(),dir:forward(yaw+i*.205,v()),life:2.6,big:false,quiet:c.echoQuiet});this.fx.sound('maple-rustle',a.p)}break
      case 'hands':
        fields.forEach((f,i)=>{const fire=.7+i*.45,s=t-fire,goal=c.aim[i];if(s>.6)return
          fx.line(f.p,goal,s<0?.08:.25,crimson)
          const ext=smooth((s+.36)/.36),swing=Math.sin(Math.PI*clamp((s+.36)/.54,0,1))
          this.elbow.copy(f.p).lerp(goal,.40);this.elbow.y=.4+2.8*swing
          this.wrist.copy(f.p).lerp(goal,ext);this.wrist.y=.38+swing*2
          fx.stream(f.p,this.elbow,t,.31,wine,14);fx.stream(this.elbow,this.wrist,t,.25,wine,12)
          for(let k=-2;k<=2;k++){this.endpoint.copy(this.wrist);this.endpoint.x+=k*.25;this.endpoint.y-=.6;this.endpoint.z+=.52;fx.line(this.wrist,this.endpoint,.09,crimson)}
          if(this.once(c,i,fire)&&pointSegmentSquared(this.p,f.p,goal)<1.2**2)this.hurt(a,20,f.p)
        });break
      case 'hunt':
        c.plan.paths.forEach(({f,from,to},i)=>{
          const q=smooth((t-.8)/2.5)
          if(t>=.8&&t<=3.4){this.scratch.copy(f.p);f.p.copy(from).lerp(to,q);f.drift.subVectors(f.p,this.scratch).multiplyScalar(1/dt)}
          if(t>=.45&&t<3.85){a.model.emitter(armNames[i],this.wrist);fx.stream(this.wrist,f.p,t,.045,wine,9);fx.ring(to,f.r,crimson)}
          if(this.once(c,i,3.75)){this.fx.ring(f.p,.1,f.r,.45,crimson);if(flatDistance(f.p,this.p)<=f.r)this.hurt(a,35,f.p,'wave')}
        });break
      case 'autumn':
        if(t>=.72&&t<3.8)for(const f of fields)f.safe=true
        if(this.once(c,0,2.8)){this.fx.sound('maple-impact',a.p);if(!fields.some(f=>flatDistance(this.p,f.p)<=f.r))this.hurt(a,65,a.p,'absolute')}
        if(t>=2.8&&t<3.8)this.storm(a.p,t,0,fields)
        break
      case 'combo':
        impacts.forEach((at,i)=>{const index=i%4,dual=i===6
          if(t<at-.25||t>at+.17)return
          const hands=dual?[2,3]:[index]
          for(const k of hands){
            a.model.emitter(armNames[k],this.wrist);const base=c.origins[k]??=this.wrist.clone()
            this.elbow.copy(a.p).lerp(this.wrist,.40);this.elbow.y=0
            this.endpoint.copy(this.wrist).setY(0)
            fx.line(this.elbow,this.endpoint,t<at?.075:.21,t<at?crimson:ivory)
            if(t>=at&&!c.hit.has(i)&&Math.min(pointSegmentSquared(this.p,this.elbow,this.endpoint),pointSegmentSquared(this.p,base,this.endpoint))<(dual?1.62:1.10)**2){c.hit.add(i);this.hurt(a,i<4?12:dual?32:18,a.p,'combo')}
            base.copy(this.endpoint)
          }
          if(this.once(c,i,at))this.fx.sound(dual?'maple-impact':'maple-rustle',a.p,.72)
        });break
      case 'summon':
        fields.forEach((f,i)=>{const echo=this.actors[i+1]
          if(t>=1.8&&t<3.6){a.model.emitter(armNames[i],this.wrist);fx.stream(this.wrist,f.p,t,.13,i?wine:ember)}
          if(t>=3)fx.vortex(f.p,t,3.2,6,62,i?wine:ember)
          if(t>=3.5&&t<5.2){echo.p.copy(f.p);echo.model.root.userData.autumn.order.value=1;echo.model.root.userData.autumn.reveal.value=smooth((t-3.5)/1.3);this.actorPose(echo,dt,'form',(t-3.5)/1.7)}
          if(this.once(c,i,5.2-1e-7)){echo.field=f;f.echo=echo.slot;echo.hp=this.echoMax;echo.p.copy(f.p);echo.expires=this.elapsed+tuning.echoLife;echo.yaw=yawTo(echo.p,this.p);echo.model.root.userData.autumn.reveal.value=1}
        });break
      case 'rage':
        if(t>=1&&t<2.6)for(const f of fields)fx.stream(f.p,this.chest,t,.074,wine,9)
        if(this.once(c,0,2.6)){this.fx.sound('maple-impact',a.p);this.fx.ring(a.p,.5,13,.75,crimson)}break
      case 'stagger':fx.vortex(a.p,t,2.4,1.4,16,ember);break
    }
    if(t>=end-1e-7){
      this.endCast(a);reveal.value=1;a.model.setFlightOffset(0)
      if(!a.slot){
        this.fleeing=(id==='combo'||id==='hands'||id==='stagger')&&flatDistance(this.p,a.p)<6
        const gap=id==='summon'?.65:this.isMr4?1.62:this.fleeing?tuning.retreatGap:tuning.recoveryGap
        this.next=this.elapsed+(c.altered?Math.max(gap,this.specific!.opening):gap);this.setBoss('recovery');this.callout='反撃の好機'
      }else if(this.isMr4&&!this.echoReplayTrial)this.next=Math.max(this.next,this.elapsed+1.62)
    }
  }
  private storm(origin:Vector3,time:number,inner:number,zones:LeafField[]=[]){
    for(let i=0;i<130;i++){const a=i*2.4+time*1.4,r=2+(i%31)*.88,x=Math.sin(a)*r,z=Math.cos(a)*r
      if(Math.hypot(x-origin.x,z-origin.z)<inner||zones.some(f=>Math.hypot(f.p.x-x,f.p.z-z)<f.r))continue
      this.visuals.leaf(x,.3+(i%13)*.33,z,.47,a,1.2,i%4?crimson:wine)}
  }
  private hazards(dt:number){
    for(let i=this.leafLinks.length-1;i>=0;i--){
      const link=this.leafLinks[i]
      if(this.elapsed>=link.expires||link.a.echo||link.b.echo){
        this.leafLinks.splice(i,1)
        continue
      }
      const from=link.a.p,to=link.b.p
      if(link.gap && this.elapsed<link.gapUntil!){
        const center=link.gap
        const axis=this.unit.subVectors(to,from).setY(0)
        const length=axis.length()
        axis.multiplyScalar(1/Math.max(length,.001))
        const projection=this.scratch.subVectors(center,from).dot(axis)
        const nearest=this.endpoint.copy(from).addScaledVector(axis,projection)
        const chord=Math.sqrt(Math.max(0,1.65**2-flatDistance(nearest,center)**2))
        this.gapStart.copy(from).addScaledVector(axis,clamp(projection-chord,0,length))
        this.gapEnd.copy(from).addScaledVector(axis,clamp(projection+chord,0,length))
        this.visuals.ring(center,1.65,link.gapUntil!-this.elapsed<1?ember:safe)
        this.visuals.stream(from,this.gapStart,this.elapsed,.24,wine,9)
        this.visuals.stream(this.gapEnd,to,this.elapsed,.24,wine,9)
        if(flatDistance(this.p,center)<1.65)continue
      }else{
        this.visuals.stream(from,to,this.elapsed,.24,wine,18)
        this.visuals.line(from,to,.067,crimson,.16)
      }
      const armed=link.lastContact===undefined?!link.hit:this.elapsed>=link.lastContact+1.8
      if(armed&&this.elapsed>=this.nextLinkHit&&pointSegmentSquared(this.p,from,to)<.76**2){
        this.nextLinkHit=this.elapsed+tuning.linkHitGap
        link.hit=true
        if(link.lastContact!==undefined)link.lastContact=this.elapsed
        this.hurt(link.owner,26,from,'line')
      }
    }
    for(let i=this.missiles.length-1;i>=0;i--){const s=this.missiles[i];s.life-=dt;this.scratch.copy(s.p);s.p.addScaledVector(s.dir,16*dt)
      if(!s.big&&!(this.echoReplayTrial&&s.actor.slot)&&this.fields.some(f=>!f.echo&&flatDistance(f.p,s.p)<f.r))s.big=true
      const r=s.big?1.45:.84
      this.visuals.leaf(s.p.x,.89,s.p.z,r,this.elapsed*14,.56,this.echoReplayTrial&&s.actor.slot?s.actor.slot===1?ivory:wine:ember)
      if(!s.quiet&&pointSegmentSquared(this.p,this.scratch,s.p)<(r+.22)**2){this.hurt(s.actor,this.isMr4?20:24,s.p);s.life=0}
      if(s.life<=0||this.arena.edgeDistance(s.p.x,s.p.z)<-.5)this.missiles.splice(i,1)
    }
    for(let i=this.waves.length-1;i>=0;i--){const w=this.waves[i],age=this.elapsed-w.start,r=age*15,d=flatDistance(w.p,this.p)
      if(age<0){this.visuals.ring(w.p,1.5,crimson);continue}
      this.visuals.ring(w.p,r,crimson);this.visuals.ring(w.p,r+.24,ivory)
      if(!w.hit&&Math.abs(d-r)<.48+dt*15){w.hit=true;if(this.elapsed>=this.waveGrace){this.waveGrace=this.elapsed+.7;this.hurt(w.actor,28,w.p,'wave')}}
      if(r>=2*this.arena.radius+2)this.waves.splice(i,1)
    }
  }
  override update(...args:Parameters<Battle['update']>){
    super.update(...args)
    if(this.outcome&&!this.deathStarted){this.deathStarted=true;this.speak(this.outcome==='victory'?'defeat':'playerDown',10);this.queue=[];this.replays=[];this.echoDamageReady=0;this.missiles=[];this.waves=[];this.leafLinks=[];this.protectedZones=[];this.clearLockTarget();this.targets.length=0
      for(const a of this.actors){this.endCast(a);a.hidden=false;a.hp=a.fade=0;a.model.root.visible=!a.slot;a.model.root.userData.autumn.reveal.value=1}
      for(const f of this.fields){f.echo=0;f.safe=false;f.reserved.clear()}
      if(this.outcome==='failure')this.visuals.root.visible=false
    }
  }
  protected override animateBossDefeat(dt:number){
    const t=this.outcomeTime,a=this.actors[0];this.visuals.begin()
    a.model.root.userData.autumn.order.value=2;this.actorPose(a,dt,'defeat',t/7);a.model.root.userData.autumn.reveal.value=1-smooth((t-3.5)/1.55)
    for(const f of this.fields)this.visuals.field(f,this.elapsed+t,false,1-smooth(t-6),this.p)
    if(t>2.5){const n=Math.round(150*smooth((t-2.5)/2));for(let i=0;i<n;i++){const r=3.9*Math.sqrt((i+.5)/150),angle=i*2.399;this.visuals.leaf(a.p.x+Math.cos(angle)*r,.08+1.4*(1-r/3.9),a.p.z+Math.sin(angle)*r,.38,angle,.26, i%3?ember:crimson)}}
    if(t>3&&t<6.3)this.visuals.vortex(a.p,t,2.4,3+t,60,wine)
    this.visuals.finish()
  }
}
