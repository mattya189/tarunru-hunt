import { Vector3 } from 'three'
import type { MonsterModel } from '../monster-model'
import { Battle, type BossState } from '../battle'
import { clamp, flatDistance, forward, pointSegmentSquared, wrap, yawTo } from '../math'
import { attacks, baseDamage, circle, decisionDelay, feather, laser, normalWeights, isRavenEmperor, mr4RavenDamage, mr4RavenEmperor, type RavenContact, rageDuration, ragePower, type NormalAttack, type RavenAttack } from './config'
import { ravenVoiceDuration, ravenVoices } from './voice'
import { RavenVisuals } from './visuals'
import { RavenArticulation, RavenTrialVisual, arrangeEyes, ravenPriority, reverberation, riposte, type Read } from './trial'

const markInterval=.55
const markFuse=.9
const armInterval=.35
const armAngle=Math.PI/3
const magenta=0xe949a0
const turnTolerance=.26
const ultimateHp=.60

export class RavenBattle extends Battle {
  readonly visuals=new RavenVisuals(this.arena.height)
  readonly trialVisual?:RavenTrialVisual
  private readonly articulation?:RavenArticulation
  private trialMove?:'stomp'|'counter'
  private trialPhase:'tell'|'window'|'release'|'recovery'='tell'
  private readonly eyeAnchor=new Vector3()
  private readonly eyeRanges=Array<number>(8).fill(18)
  private eyeCount=0
  private eyePaired=false
  private stunUntil=0
  private wasRestrained=false
  private nextStomp=10
  private nextCounter=8
  private lastStomp=0
  private lastCounter=0
  private directHitAt=-10
  private readonly read:Read={radial:0,lateral:0,retreat:0,direction:0,offense:0}
  private readonly observedPosition=new Vector3()
  private readonly boltOrigin=new Vector3()
  private readonly boltPoint=new Vector3()
  private readonly boltPrevious=new Vector3()
  private readonly boltEnd=new Vector3()
  private readonly shotDirection=new Vector3()
  private follow:'laser'|'feathers'='laser'
  private followYaw=0
  private boltYaw=0
  private boltLength=0
  private boltLive=false
  private riposteLanded=false
  private hitStomp=false
  private lastTrialRecovery=0
  private tellSparksAt=0
  private current?: RavenAttack
  private last?: NormalAttack
  private streak=0
  private rearTime=0
  private ultimateReady=0
  private nextDecisionAt=0
  private readonly readyAt=new Map<NormalAttack,number>()
  private readonly travel=new Vector3()
  private readonly source=new Vector3()
  private readonly ground=new Vector3()
  private readonly destination=new Vector3()
  private readonly playerFlat=new Vector3()
  private readonly ravenDirection=new Vector3()
  private readonly tip=new Vector3()
  private readonly from=new Vector3()
  private readonly muzzle=new Vector3()
  private readonly eyeLanes=[new Vector3(),new Vector3()]
  private readonly eyeYaws=Array<number>(8).fill(0)
  private events=0
  private firedEyes=0
  private chargedHit=false
  private beamReady=0
  private dustReady=0
  private terminated=false
  private heading=0
  private movingAside=0
  private activeCompleted=false

  private openingTime=0
  private openingSpoken=false
  private heavyVoiceReady=0
  constructor(monster:Battle['monster'],hunter:Battle['hunter'],arena:Battle['field'],
    fx:ConstructorParameters<typeof Battle>[3],weapon:ConstructorParameters<typeof Battle>[4],readonly counterplayTrial=false) {
    super(monster,hunter,arena,fx,weapon)
    if(counterplayTrial) {
      this.trialVisual=new RavenTrialVisual()
      this.articulation=new RavenArticulation(this.monster.root)
      this.visuals.root.add(this.trialVisual.root)
      this.reset()
    }
  }
  private get variant() { return isRavenEmperor(this.monster.data)?'emperor':'normal' }
  private get voices() { return ravenVoices[this.variant] }
  override get defeatDuration() { return ravenVoiceDuration[this.variant].defeat }

  protected override setBoss(state:BossState) {
    const previous=this.bossState
    super.setBoss(state)
    if(previous===state) return
    if(state==='defeat') this.fx.sound(this.voices.defeat,this.m,1)
    if(state==='rage') this.fx.sound(this.voices.rage,this.m,.94)
    if(state==='stagger' || state==='fall') this.fx.sound(this.voices.stagger,this.m,.83)
  }

  override reset() {
    this.monster.groundHeight=this.arena.height
    super.reset()
    this.current=this.last=undefined
    this.streak=this.rearTime=this.ultimateReady=this.nextDecisionAt=this.movingAside=0
    this.terminated=false
    this.openingTime=this.heavyVoiceReady=0
    this.openingSpoken=false
    this.readyAt?.clear()
    if(this.read) {
      this.trialMove=undefined;this.trialPhase='tell';this.stunUntil=0;this.wasRestrained=false
      this.eyeCount=0;this.eyePaired=false;this.nextStomp=10;this.nextCounter=8
      this.lastCounter=this.lastStomp=this.lastTrialRecovery=0;this.directHitAt=-10
      this.read.radial=this.read.lateral=this.read.retreat=this.read.direction=this.read.offense=0
      this.observedPosition.copy(this.p)
      this.eyeAnchor.set(0,0,0);this.boltLive=false
      this.trialVisual?.reset();this.articulation?.clear()
    }
    this.visuals?.clear()
    this.monster.setEyeGlow(0,false)
  }

  override update(...args:Parameters<Battle['update']>) {
    super.update(...args)
    this.afterOpponentStep()
  }

  protected override afterOpponentStep() {
    if(this.outcome && !this.terminated) {
      this.terminated=true
      this.current=this.trialMove=undefined
      this.stunUntil=0;this.wasRestrained=false;this.boltLive=false
      this.articulation?.clear();this.trialVisual?.reset()
      this.visuals.clear()
      this.monster.setEyeGlow(this.rage ? .53 : 0,false)
    } else if(!this.outcome) this.visuals.syncFeathers()
  }

  protected override bossPartDamage(_part:MonsterModel['parts'][number],damage:number) {
    const punish=this.trialMove==='counter'&&this.trialPhase==='recovery'&&!this.boltLive&&_part.config.bone==='Wing'?1.2:1
    if(this.monster.data.id!==mr4RavenEmperor.id)return Math.round(damage*punish)
    const scale=this.pursued.tachi ? .97 : this.pursued.naganotama ? .68 : this.pursued.sniper ? 1.07 : this.pursued.mimic ? 1.12 :
      this.pursued.prankster ? 1.10 : this.pursued.reaper ? 1.14 : this.pursued.flare ? 1.05 : .86
    return Math.round(damage*scale*punish)
  }

  protected override canInterruptBoss() {
    return this.openingSpoken && this.openingTime>=ravenVoiceDuration[this.variant].intro && !this.current && !this.trialMove && this.bossState!=='rage' && this.bossState!=='recovery'
  }

  protected override updateBoss(dt:number) {
    this.articulation?.clear()
    if(this.counterplayTrial) this.observe(dt)
    this.playerFlat.set(this.p.x,0,this.p.z)
    this.updateObjects(dt)
    if(this.outcome) return
    this.trialVisual?.step(dt,this.arena)
    const opening=ravenVoiceDuration[this.variant].intro
    if(this.openingTime<opening) {
      if(!this.openingSpoken) {
        this.openingSpoken=true
        this.fx.sound(this.voices.intro,this.m,1)
      }
      this.openingTime+=dt
      this.monster.animate('enrage',dt,clamp(this.openingTime/opening,0,1))
      return
    }
    if(this.rage) this.visuals.rage(this.m,this.bossYaw,this.elapsed)
    if(this.trialMove) {this.runTrial(dt);return}
    if(this.current) {
      this.runAttack(this.current,dt)
      return
    }

    if(this.bossState==='rage') {
      this.monster.animate('enrage',dt,clamp(this.bt/rageDuration,0,1))
      if(this.bt>=rageDuration) this.idle()
      return
    }
    const ratio=this.bossHp/this.monster.data.hp
    if(this.mayStartAttack && ratio<=ultimateHp && this.elapsed>=this.ultimateReady) {
      this.start('ultimate')
      return
    }
    if(this.mayStartAttack && !this.rage && ratio<=this.monster.data.rage.hpRatio) {
      this.rage=true
      this.setBoss('rage')
      this.callout='怒り · 邪眼が赤紫に染まった'
      this.monster.setEyeGlow(.58,true)
      this.fx.ring(this.m,.7,3.5,.55,magenta)
      this.monster.animate('enrage',dt,0)
      return
    }
    if(this.bossState==='hit' || this.bossState==='stagger' || this.bossState==='fall') {
      const duration=this.bossState==='hit' ? .24 : this.bossState==='stagger' ? .48 : .7
      this.monster.animate('hit',dt,clamp(this.bt/duration,0,1))
      if(this.bt>=duration) this.idle()
      return
    }

    const distance=flatDistance(this.m,this.p)
    const yaw=yawTo(this.m,this.p)
    const angle=wrap(yaw-this.bossYaw)
    this.rearTime=Math.abs(angle)>Math.PI*.58 ? this.rearTime+dt : Math.max(0,this.rearTime-dt*.65)
    if(this.counterplayTrial&&this.mayStartAttack&&this.elapsed>=this.nextDecisionAt&&this.chooseTrial(distance,angle)) return
    const next=this.mayStartAttack && this.elapsed>=this.nextDecisionAt?this.chooseRavenAttack(distance,angle):undefined
    if(next) {
      this.start(next)
    } else if(Math.abs(angle)>turnTolerance) {
      this.bossYaw+=clamp(angle,-dt*this.monster.data.ai.turnSpeed,dt*this.monster.data.ai.turnSpeed)
      this.monster.root.rotation.y=this.bossYaw
      if(this.bossState!=='turn') this.setBoss('turn')
      this.monster.animate(angle>0?'turn':'turnRight',dt)
    } else if(distance>2.25) {
      if(this.bossState!=='approach') this.setBoss('approach')
      const speed=this.monster.data.speed*(this.rage?this.monster.data.rage.speed:1)
      this.travel.copy(this.m)
      const flank=this.counterplayTrial&&distance>4.5&&distance<10&&Math.abs(this.read.lateral)>1.5 ?
        Math.sign(this.read.lateral)*-.31 : 0
      this.moveEntity(this.m,forward(yaw+this.movingAside+flank,this.ravenDirection),dt*speed,this.monster.data.radius,this.p,.44)
      if(flatDistance(this.m,this.travel)<dt*speed*.45) {
        const inward=yawTo(this.m,this.source.set(0,0,0))
        this.movingAside=wrap(inward-yaw)>=0?1.15:-1.15
      } else if(this.movingAside) this.movingAside*=.98
      this.monster.animate('walk',dt*(this.rage?1.25:1))
    } else {
      this.monster.animate('idle',dt)
    }
  }

  override get statusNotice() {
    const remaining=this.stunUntil-this.elapsed
    return remaining>0?'痺れ '+remaining.toFixed(1)+'秒 · ガード可':super.statusNotice
  }
  protected override readPlayerRestraint(input:Parameters<Battle['update']>[1],dt:number) {
    if(this.stunUntil<=this.elapsed){
      if(this.wasRestrained){this.wasRestrained=false;this.releasePlayerRestraint()}
      return false
    }
    const guard=(input.held('guard')||input.has('guard'))&&!this.guardBroken
    input.clearCombatBuffer()
    this.wasRestrained=true
    this.holdPlayerRestraint(dt,guard)
    return true
  }

  protected override applyMonsterHit(...args:Parameters<Battle['applyMonsterHit']>) {
    const dealt=super.applyMonsterHit(...args)
    if(this.counterplayTrial&&dealt>0&&!this.outcome&&!args[6]&&!/(?:メガネ様|召喚|残火|爆竹|余波)|^劇毒(?:爆発|大凝縮)?$/.test(args[2]??'')) {
      if(this.elapsed-this.directHitAt>.13) this.read.offense=Math.min(4,this.read.offense+.83)
      this.directHitAt=this.elapsed
      if(this.trialMove==='counter'&&this.trialPhase==='window') this.armRiposte()
    }
    return dealt
  }

  private observe(dt:number) {
    const d=flatDistance(this.m,this.p)
    if(d<=.02)return
    const dx=(this.p.x-this.m.x)/d,dz=(this.p.z-this.m.z)/d
    const vx=clamp((this.p.x-this.observedPosition.x)/dt,-9,9),vz=clamp((this.p.z-this.observedPosition.z)/dt,-9,9)
    this.observedPosition.copy(this.p)
    const radial=vx*dx+vz*dz,lateral=vx*dz-vz*dx
    this.read.radial+=(radial-this.read.radial)*Math.min(1,dt*3.0)
    this.read.lateral+=(lateral-this.read.lateral)*Math.min(1,dt*2.5)
    this.read.retreat+=(Math.max(0,radial)-this.read.retreat)*Math.min(1,dt*.94)
    this.read.direction+=(Math.abs(lateral)>1.1?Math.sign(lateral)-this.read.direction:-this.read.direction*.55)*Math.min(1,dt*.87)
    this.read.offense*=Math.exp(-dt*.62)
  }

  private openCharge(distance:number) {
    const a=yawTo(this.m,this.p)
    for(let d=1;d<Math.min(distance,12.5);d+=.72)
      if(this.arena.blocksGround(this.m.x+Math.sin(a)*d,this.m.z+Math.cos(a)*d,this.monster.data.radius+.23)) return false
    return true
  }

  private chooseTrial(distance:number,angle:number) {
    // Read habits across frames, never the buttons; no setup over lingering hazards.
    if(this.stunUntil>this.elapsed||this.playerHitImmune||
      this.visuals.feathers.some(f=>f.mesh.visible)||this.visuals.marks.some(m=>m.time>0))return false
    if(this.variant==='emperor'&&this.elapsed>=this.nextCounter&&distance>1.6&&distance<11.4&&Math.abs(angle)<1.13&&
      (this.read.offense>1.27||this.elapsed-this.lastCounter>22&&this.elapsed-this.directHitAt<3.8)){
      this.beginTrial('counter');return true
    }
    if(this.elapsed>=this.nextStomp&&this.elapsed-this.lastCounter>3.8&&
      ((distance>=5.1&&this.read.retreat>1.15)||Math.abs(this.read.lateral)>2.1||distance>7.5||this.elapsed-this.lastStomp>23)){
      this.beginTrial('stomp');return true
    }
    return false
  }

  private beginTrial(id:'stomp'|'counter'){
    this.current=undefined;this.trialMove=id;this.trialPhase='tell';this.boltLive=false
    this.heading=yawTo(this.m,this.p);this.bossYaw=this.heading;this.monster.root.rotation.y=this.bossYaw
    this.hitStomp=false;this.riposteLanded=false;this.tellSparksAt=0
    this.setBoss('windup')
    if(id==='stomp'){
      this.lastStomp=this.elapsed;this.nextStomp=this.elapsed+reverberation.cooldown
      this.callout='地ならし · 全域 / ガード'
      this.fx.sound('air-pressure',this.m,.8)
    } else {
      this.lastCounter=this.elapsed;this.nextCounter=this.elapsed+riposte.cooldown
      this.callout='黒翼返し · 攻撃を待て'
      this.fx.sound('beam-charge',this.m,.62)
    }
  }

  private armRiposte() {
    this.trialPhase='release'
    this.setBoss('attack')
    this.monster.emitter('Wing',this.boltOrigin)
    if(flatDistance(this.boltOrigin,this.p)<.8)this.boltOrigin.copy(this.m).y+=.95
    this.boltYaw=yawTo(this.boltOrigin,this.p)
    this.boltLength=this.laneLength(this.boltOrigin,this.boltYaw,riposte.range)
    this.boltLive=false
    this.callout='黒翼返し · 射線から離れろ'
    this.visuals.lines[0].lane(this.boltOrigin,this.boltYaw,this.boltLength,.77,.94,0xd0a9ff)
  }

  private laneLength(origin:Vector3,yaw:number,range:number) {
    const d=this.shotDirection.set(Math.sin(yaw),0,Math.cos(yaw))
    this.boltEnd.copy(origin).addScaledVector(d,range)
    let max=this.arena.shotFraction(origin,this.boltEnd)*range
    for(let r=.25;r<max;r+=.25)
      if(this.arena.edgeDistance(origin.x+d.x*r,origin.z+d.z*r)<.06){max=r;break}
    return max
  }

  private resolveStomp() {
    const result=this.resolvePlayerDamage({damage:reverberation.hitDamage,knockdown:false,ignoreDodge:true,
      foresight:false,guardDamage:0,soloImpact:'fixed',lightReaction:{stun:.28,immunity:.21}},this.m,1,1,'ignore-hit-immunity','地ならし')
    if(result==='hit'&&!this.outcome){this.stunUntil=this.elapsed+reverberation.lock;this.hitStomp=true}
    this.fx.sound('emperor-impact',this.m,1.1)
    this.fx.sound('shockwave',this.m,.85)
    this.fx.ring(this.m,.58,Math.min(this.arena.radius+Math.hypot(this.m.x,this.m.z),30),.66,0xd2ad8b,.7)
    this.fx.ring(this.m,.48,8,.36,0xffce91,.77)
    this.trialVisual?.stomp(this.m,this.heading,this.arena,this.fx.limit>=16)
    this.fx.shake=Math.max(this.fx.shake,.17)
    this.follow=Math.abs(this.read.lateral)>1.65?'feathers':'laser'
    this.monster.emitter('MuzzleR',this.boltOrigin)
    this.boltOrigin.y=Math.max(this.arena.height(this.boltOrigin.x,this.boltOrigin.z)+.72,this.boltOrigin.y)
    this.followYaw=yawTo(this.boltOrigin,this.p)
    this.boltLength=this.laneLength(this.boltOrigin,this.followYaw,21)
    this.trialPhase='release';this.setBoss('attack')
    this.callout=this.follow==='laser'?'地ならし → 焼却光線':'地ならし → 黒羽散弾'
  }

  private staggerFollow(t:number) {
    const beams=this.follow==='laser',tell=beams?reverberation.beamTell:reverberation.featherTell
    const a=clamp(t/tell,0,1)
    if(beams&&t<tell){
      this.visuals.lines[0].lane(this.boltOrigin,this.followYaw,this.boltLength,.96,a,magenta)
    }else if(t<tell){
      for(let i=0;i<5;i++){
        const yaw=this.followYaw+(i-2)*.225
        this.visuals.lines[i].lane(this.boltOrigin,yaw,this.laneLength(this.boltOrigin,yaw,20),.59,a,0xff9d6f)
      }
    }
    if(t<tell)return
    if(!this.boltLive) {
      this.boltLive=true;this.visuals.hideLines()
      this.fx.sound(beams?'beam-release':'feather-volley',this.boltOrigin,1)
      this.fx.burst(this.boltOrigin,beams?0xf1a8ff:0xeaa67a,false,.58)
    }
    if(beams) {
      this.boltPoint.copy(this.boltOrigin).addScaledVector(this.shotDirection.set(Math.sin(this.followYaw),0,Math.cos(this.followYaw)),this.boltLength)
      this.boltPoint.y=this.arena.height(this.boltPoint.x,this.boltPoint.z)+.75
      this.visuals.beam(0,this.boltOrigin,this.boltPoint,.86)
      if(!this.riposteLanded&&this.rayHit(this.boltOrigin,this.boltPoint,.69)){
        this.riposteLanded=true;this.trialHit(30,this.boltOrigin,'地ならし追撃・光線')
      }
    } else {
      for(let i=0;i<5;i++){
        const yaw=this.followYaw+(i-2)*.225,len=this.laneLength(this.boltOrigin,yaw,20)
        const lo=Math.min(len,Math.max(0,t-tell-.036)*28),hi=Math.min(len,(t-tell)*28+.22)
        this.shotDirection.set(Math.sin(yaw),0,Math.cos(yaw))
        this.boltPrevious.copy(this.boltOrigin).addScaledVector(this.shotDirection,lo)
        this.boltPoint.copy(this.boltOrigin).addScaledVector(this.shotDirection,hi)
        this.trialVisual?.flyFan(i,this.boltPoint,yaw,hi<len-.01)
        if(!this.riposteLanded&&hi>lo&&this.rayHit(this.boltPrevious,this.boltPoint,.50)){
          this.riposteLanded=true;this.trialHit(24,this.boltOrigin,'地ならし追撃・黒羽')
        }
      }
    }
  }

  private rayHit(a:Vector3,b:Vector3,radius:number){
    this.from.set(a.x,0,a.z);this.tip.set(b.x,0,b.z)
    return pointSegmentSquared(this.playerFlat,this.from,this.tip)<=radius*radius
  }

  private trialHit(amount:number,origin:Vector3,label:string){
    return this.resolvePlayerDamage({damage:Math.round(amount*(this.rage?1.09:1)),knockdown:false,soloImpact:'fixed',
      lightReaction:{stun:.22,immunity:.46}},origin,1,1,undefined,label)
  }

  private runTrial(dt:number){
    const stomp=this.trialMove==='stomp',t=this.bt,side=this.variant==='emperor'?-1:1
    const phase=this.trialPhase
    if(phase==='tell'){
      const duration=stomp?reverberation.tell:riposte.tell
      const u=clamp(t/duration,0,1),flex=u*u*(3-2*u),brace=Math.sin(u*Math.PI*.69)
      this.monster.animate(stomp?'ravenArms':'spin',dt,.025+flex*(stomp?.21:.13))
      this.articulation?.apply(stomp?-.14*brace:.035*brace,stomp?.32*flex:.06*flex,
        stomp?-.10*flex:.49*flex,0,side)
      if(stomp){
        this.visuals.zone.sector(this.p,0,2.35+u*.13,Math.PI,.35+.6*u,2.24,0xfdbf69)
        this.visuals.lines[1].sector(this.m,0,2.1+u*2.9,Math.PI,u,1.9+u*2.9,0xdd9b62)
        if(t>.36&&!this.tellSparksAt){this.tellSparksAt=t;this.fx.sound('hit-armor',this.m,.55)}
      } else {
        this.monster.setEyeGlow(.52+.45*flex,this.rage)
        if(!this.tellSparksAt&&t>.18){this.tellSparksAt=t;this.fx.burst(this.monster.emitter('Wing',this.muzzle),0xebd1ff,false,.35)}
      }
      if(t>=duration){
        this.visuals.zone.hide();this.visuals.hideLines()
        if(stomp)this.resolveStomp()
        else {this.trialPhase='window';this.setBoss('attack');this.callout='黒翼返し · 迎撃構え中'}
      }
      return
    }
    if(phase==='window'){
      this.monster.animate('spin',dt,.16+.014*Math.sin(t*23))
      this.articulation?.apply(.033,.09,.57+.022*Math.sin(t*20),0,side)
      if(t>=riposte.window) this.recoverTrial(riposte.missRecovery,'黒翼返し · 構えが解けた')
      return
    }
    if(phase==='release'){
      if(stomp){
        const slam=Math.sin(Math.PI*clamp(t/.28,0,1)),draw=clamp(t/.48,0,1)
        this.monster.animate(this.follow==='laser'?'ravenLaser':'ravenFeathers',dt,.065+.74*draw)
        this.articulation?.apply(.32*slam-.10*draw,-.21*slam,.32*draw,.20*slam,side)
        this.staggerFollow(t)
        const finish=this.follow==='laser'?.67:1.28
        if(t>=finish||this.outcome) this.recoverTrial(this.hitStomp?Math.max(reverberation.recovery,this.stunUntil-this.elapsed+.25):reverberation.recovery,'地ならし · 反撃の隙')
      } else {
        const kick=Math.sin(Math.PI*clamp((t-riposte.snap)/.25,0,1))
        this.monster.animate('ravenFeathers',dt,.14+.78*clamp(t/.57,0,1))
        this.articulation?.apply(.038,.12,.60-.91*clamp(t/.19,0,1),kick,side)
        if(t>=riposte.snap){
          if(!this.boltLive){
            this.boltLive=true;this.visuals.hideLines();this.fx.sound('feather-volley',this.boltOrigin,1.15)
            this.fx.burst(this.boltOrigin,0xe5c1ff,false,.61)
          }
          const travel=Math.min(this.boltLength,(t-riposte.snap)*riposte.speed+.10)
          const old=Math.max(0,travel-riposte.speed*dt)
          this.shotDirection.set(Math.sin(this.boltYaw),0,Math.cos(this.boltYaw))
          this.boltPrevious.copy(this.boltOrigin).addScaledVector(this.shotDirection,old)
          this.boltPoint.copy(this.boltOrigin).addScaledVector(this.shotDirection,travel)
          this.trialVisual?.bolt(this.boltPoint,this.boltYaw,1.12)
          if(!this.riposteLanded&&this.rayHit(this.boltPrevious,this.boltPoint,riposte.radius+.27)){
            this.riposteLanded=true;this.trialHit(riposte.damage,this.boltOrigin,'黒翼返し')
            this.recoverTrial(.87,'黒翼返し · 攻撃後の隙')
          }else if(travel>=this.boltLength) this.recoverTrial(.92,'黒翼返し · 攻撃後の隙')
        }
      }
      return
    }
    const u=clamp(t/this.lastTrialRecovery,0,1)
    this.monster.animate(stomp?'ravenArms':'spin',dt,.81+.19*u)
    this.articulation?.apply((stomp?.19:.07)*(1-u),-.11*(1-u),-(stomp?.18:.31)*(1-u),0,side)
    if(u>=1){
      this.trialMove=undefined;this.nextDecisionAt=this.elapsed+.36;this.idle()
    }
  }

  private recoverTrial(duration:number,label:string){
    this.trialPhase='recovery';this.lastTrialRecovery=duration;this.setBoss('recovery')
    this.visuals.hideLines();this.visuals.hideBeams();this.visuals.zone.hide();this.trialVisual?.clearBolt()
    this.monster.setEyeGlow(this.rage?.58:0,this.rage)
    if(!this.outcome)this.callout=label
  }

  private placeTrialEyes() {
    const sites=arrangeEyes(this.arena,this.eyeAnchor,yawTo(this.m,this.eyeAnchor),this.m,this.variant==='emperor')
    this.eyeCount=sites.length
    this.eyePaired=this.variant==='emperor'&&sites.length>=4&&sites.length%2===0&&
      sites.every((site,i)=>i%2===0||Math.abs(wrap(site.yaw-sites[i-1].yaw))>2.35)
    for(let i=0;i<this.visuals.eyes.length;i++){
      const eye=this.visuals.eyes[i],site=sites[i]
      eye.visible=!!site
      if(!site)continue
      eye.position.copy(site.point);eye.rotation.y=this.eyeYaws[i]=site.yaw
      this.from.copy(site.point);this.from.y+=.58
      this.eyeRanges[i]=this.laneLength(this.from,site.yaw,17)
    }
    this.visuals.syncEyes()
    this.fx.sound('summon',this.eyeAnchor,.84)
  }

  private idle() {
    this.callout=''
    this.setBoss('idle')
  }

  private chooseRavenAttack(distance:number,angle:number) {
    const ready=(id:NormalAttack) => this.elapsed>=(this.readyAt.get(id)??0) && (id!==this.last || this.streak<2)
    if(distance<=attacks.spin.range && this.rearTime>.30 && ready('spin')) return 'spin'
    if(Math.abs(angle)>turnTolerance) return undefined
    const weights=normalWeights[distance<=3.1?0:distance<=9?1:2]
    let total=0
    const eligible=weights.filter(([id,weight])=>{
      if(!ready(id) || id==='laser' && distance>19 || id==='feathers' && distance>21 || id==='charge' && (distance<2.70 || distance>14)) return false
      if(this.counterplayTrial&&id==='charge'&&!this.openCharge(distance))return false
      total+=weight
      return true
    })
    if(this.counterplayTrial){
      let best:NormalAttack|undefined,score=-Infinity
      for(const [id,weight] of eligible){
        const adjusted=weight+ravenPriority(id,this.read,distance,this.rearTime,this.last)
          +(this.rage&&id==='marks'?5:0)+Math.random()*8
        if(adjusted>score){score=adjusted;best=id}
      }
      return best
    }
    let roll=Math.random()*total
    for(const [id,weight] of eligible) {
      roll-=weight
      if(roll<0) return id
    }
    return undefined
  }

  private start(id:RavenAttack) {
    this.firedEyes=0
    if (id==='laser') this.fx.sound('beam-charge',this.m)
    this.current=id
    this.events=0
    this.activeCompleted=false
    this.chargedHit=false
    this.beamReady=this.dustReady=0
    this.heading=id==='spin' || id==='ultimate'?this.bossYaw:yawTo(this.m,this.p)
    if(this.counterplayTrial&&id==='feathers'){
      // Lead a sustained orbit once, then keep the displayed volley lanes fixed.
      this.heading+=clamp(this.read.lateral*.31/Math.max(4,flatDistance(this.m,this.p)),-.22,.22)
    }
    this.bossYaw=this.heading
    this.monster.root.rotation.y=this.heading
    if(id==='ultimate'){
      this.ultimateReady=this.elapsed+attacks.ultimate.cooldown
      if(this.counterplayTrial) {this.eyeAnchor.copy(this.p);this.placeTrialEyes()}
    }
    else {
      this.streak=id===this.last?this.streak+1:1
      this.last=id
    }
    this.setBoss('windup')
    if(id==='ultimate') this.fx.sound(this.voices.ultimate,this.m,1)
    else if((id==='laser'||id==='charge'||id==='spin') && this.elapsed>=this.heavyVoiceReady) {
      this.heavyVoiceReady=this.elapsed+8
      this.fx.sound(this.voices.heavy,this.m,.86)
    }
    const name=id==='ultimate'&&this.variant==='emperor'?'千眼黒翼陣《皇令》':attacks[id].name
    this.callout=name+' · '+attacks[id].hint
    this.monster.animate(this.motion(id),0,0)
    this.warn(id,0)
  }

  private motion(id:RavenAttack) {
    return id==='arms' && this.rage?'ravenArmsRage':attacks[id].motion
  }

  private windup(id:RavenAttack) {
    return attacks[id].windup/((this.rage?this.monster.data.rage.tempo:1)*this.attackTempo(id))
  }

  private attackTempo(id:RavenAttack) {
    return this.variant==='emperor'?(id==='ultimate'?1.23:1.07):1
  }

  private activeDuration(id:RavenAttack) {
    if(id==='arms' && this.rage) return .80
    if(id==='marks') return (this.rage?4:2)*markInterval+markFuse
    return attacks[id].active
  }

  private runAttack(id:RavenAttack,dt:number) {
    const attack=attacks[id]
    const motion=this.motion(id)
    if(this.bossState==='windup') {
      const progress=clamp(this.bt/this.windup(id),0,1)
      if(id==='charge' && progress<.72) {
        const angle=wrap(yawTo(this.m,this.p)-this.heading)
        this.heading+=clamp(angle,-dt*2.5,dt*2.5)
        this.monster.root.rotation.y=this.heading
      }
      this.warn(id,progress)
      this.monster.animate(motion,dt,.30*progress)
      if(progress>=1) {
        this.bossYaw=this.heading
        this.visuals.zone.hide()
        this.visuals.hideLines()
        this.setBoss('attack')
        if(id==='laser') this.fx.sound('beam-release',this.m)
        if(id==='charge') this.fx.sound('beast-rush',this.m)
        this.execute(id,0)
      }
      return
    }
    if(this.bossState==='attack') {
      const duration=this.activeDuration(id)
      const tempo=this.attackTempo(id)
      const time=Math.min(this.bt*tempo,duration)
      if(id==='spin') this.monster.root.rotation.y=this.heading+time/duration*Math.PI*2
      if(id==='charge') this.charge(Math.min(dt*tempo,Math.max(0,duration-this.bt*tempo+dt*tempo)))
      this.monster.animate(motion,dt,this.actionFrame(id,time,duration))
      if(id!=='charge') this.execute(id,time)
      if(time>=duration || this.activeCompleted) {
        this.visuals.zone.hide()
        this.visuals.hideLines()
        this.visuals.hideBeams()
        if(id==='ultimate') {
          this.visuals.clearUltimate();this.eyeCount=0
          if(this.counterplayTrial){this.nextStomp=Math.max(this.nextStomp,this.elapsed+4);this.nextCounter=Math.max(this.nextCounter,this.elapsed+3.5)}
        }
        this.monster.setEyeGlow(this.rage ? .58 : 0,this.rage)
        this.setBoss('recovery')
        if(!this.outcome) this.callout='攻撃後の隙'
      }
      return
    }

    this.monster.animate(motion,dt,.8+.2*clamp(this.bt/attack.recovery,0,1))
    if(this.bt>=attack.recovery) {
      if(id!=='ultimate') this.readyAt.set(id,this.elapsed+attack.cooldown)
      this.current=undefined
      this.nextDecisionAt=this.elapsed+decisionDelay*(this.variant==='emperor'?.88:1)
      this.idle()
    }
  }

  private actionFrame(id:RavenAttack,time:number,duration:number) {
    // Impact keys in the asset align with the same combat clock as the hit tests.
    if(id==='arms') {
      const second=this.rage ? .52 : .65
      if(time<=armInterval) return .30+(second-.30)*time/armInterval
      if(this.rage && time<=2*armInterval) return second+(.74-second)*(time-armInterval)/armInterval
      const finalTime=this.rage ? .70 : .35
      const finalPose=this.rage ? .74 : second
      return finalPose+(.80-finalPose)*(time-finalTime)/(duration-finalTime)
    }
    if(id==='ultimate') {
      if(time<=circle.featherTime) return .30+(.66-.30)*time/circle.featherTime
      return .66+(.80-.66)*(time-circle.featherTime)/(circle.shockTime-circle.featherTime)
    }
    return .30+.50*time/duration
  }

  private warn(id:RavenAttack,progress:number) {
    const visuals=this.visuals
    switch(id) {
      case 'arms': visuals.zone.sector(this.m,this.heading,3,armAngle,progress); break
      case 'spin': visuals.zone.sector(this.m,this.heading,4.5,Math.PI,progress); break
      case 'laser':
        this.normalBeamLanes(0,false,progress)
        visuals.zone.sector(this.m,this.heading,18,laser.sweep+.08,progress,2,0xb34b83)
        this.monster.setEyeGlow(.30+.62*progress,this.rage)
        break
      case 'feathers':
        this.featherWarning(this.heading,this.rage?11:7,feather.angle,progress)
        break
      case 'charge': visuals.zone.lane(this.m,this.heading,12,2.40,progress); break
      case 'marks': this.monster.setEyeGlow(.3+.54*progress,this.rage); break
      case 'ultimate':
        if(this.counterplayTrial) visuals.lines[0].sector(this.eyeAnchor,0,1.32,Math.PI,progress,1.21,0xcc74cc)
        visuals.zone.sector(this.m,0,6,Math.PI,progress,5.73,magenta)
        this.monster.setEyeGlow(.48+.48*progress,this.rage)
        break
    }
  }

  private execute(id:RavenAttack,time:number) {
    switch(id) {
      case 'arms': this.arms(time); break
      case 'spin': this.spin(time); break
      case 'laser': this.normalBeamLanes(clamp(time/attacks.laser.active,0,1),true,1); break
      case 'feathers':
        if(this.events===0) {
          this.events=1
          this.launchFeathers(this.heading,this.rage?11:7,feather.angle,false)
        }
        break
      case 'charge': break
      case 'marks': this.placeMarks(time); break
      case 'ultimate': this.ultimate(time); break
    }
  }

  private hurt(multiplier:number,source:Vector3,knockdown=false,push=.18,foresight=true,contact?:RavenContact) {
    if(this.outcome) return false
    const tuned=this.monster.data.id===mr4RavenEmperor.id&&contact?mr4RavenDamage[contact]:undefined
    const scale=tuned===undefined?multiplier*(this.rage?ragePower:1):1
    return this.damagePlayer({damage:tuned??baseDamage,knockdown,foresight,
      lightReaction:tuned===undefined?undefined:{stun:.21,immunity:.72}},source,scale,1,{push})
  }

  private inArea(range:number,halfAngle=Math.PI) {
    return flatDistance(this.m,this.p)<=range && Math.abs(wrap(yawTo(this.m,this.p)-this.heading))<=halfAngle
  }

  private arms(time:number) {
    const count=this.rage?3:2
    while(this.events<count && time+1e-6>=armInterval*this.events) {
      const slam=this.events++===2
      this.fx.sound(slam?'earth-slam':'metal-swipe',this.m)
      if(slam) {
        this.fx.ring(this.m,.7,3.15,.36,0xf47395)
        this.fx.burst(this.m,0xc09072,true)
      }
      if(this.inArea(3,armAngle)) this.hurt(slam?1.12:attacks.arms.multiplier,this.m,slam,.34,true,slam?'slam':'arms')
    }
    if(this.events<count) this.visuals.zone.sector(this.m,this.heading,3,armAngle,1)
    else this.visuals.zone.hide()
  }

  private spin(time:number) {
    const spin=attacks.spin
    if(this.events===0) {
      this.events=1
      this.fx.ring(this.m,2.25,spin.range,spin.active,magenta,.85)
      this.fx.sound('metal-swipe',this.m,1.10)
    }
    const bladeYaw=this.heading + time/spin.active*Math.PI*2
    const angle=Math.abs(wrap(yawTo(this.m,this.p)-bladeYaw))
    if(!this.chargedHit && flatDistance(this.m,this.p)<=spin.range && angle<=.57) {
      this.chargedHit=this.hurt(spin.multiplier,this.m,true,.51,true,'spin')
    }
  }

  private normalBeamLanes(progress:number,active:boolean,warningProgress:number) {
    for(let i=0;i<2;i++) {
      const side=i===0?-1:1
      const muzzle=this.monster.emitter(i===0?'MuzzleL':'MuzzleR',this.muzzle)
      const origin=this.eyeLanes[i].copy(muzzle)
      origin.y=0
      this.destination.copy(this.m).addScaledVector(forward(this.heading,this.ravenDirection),attacks.laser.range)
      const aim=yawTo(origin,this.destination)+side*laser.sweep*(1-progress)
      this.visuals.lines[i].lane(origin,aim,attacks.laser.range,laser.width+.16,warningProgress,magenta)
      if(active) this.fireBeam(i,origin,aim,attacks.laser.range,attacks.laser.multiplier,muzzle,'laser')
    }
  }

  private fireBeam(index:number,origin:Vector3,yaw:number,range:number,multiplier:number,from:Vector3,contact:RavenContact) {
    this.tip.copy(origin).addScaledVector(forward(yaw,this.ravenDirection),range)
    this.tip.y=0
    const inside=pointSegmentSquared(this.playerFlat,this.ground.set(origin.x,0,origin.z),this.tip)<=(laser.width/2+.27)**2
    this.tip.y=this.arena.height(this.tip.x,this.tip.z)+.73
    this.visuals.beam(index,from,this.tip,laser.width)
    if(inside && this.elapsed>=this.beamReady) {
      this.source.copy(origin)
      if(this.hurt(multiplier,this.source,false,.18,false,contact)) this.beamReady=this.elapsed+laser.tick
    }
  }

  private featherWarning(yaw:number,count:number,spread:number,progress:number) {
    const wing=this.monster.emitter('Wing',this.muzzle)
    for(let i=0;i<count;i++) {
      const aim=yaw-spread/2+spread*i/(count-1)
      this.visuals.lines[i].lane(wing,aim,feather.range,.29,progress,0xf6ac72)
    }
  }

  private launchFeathers(yaw:number,count:number,spread:number,phase:boolean) {
    const wing=this.monster.emitter('Wing',this.muzzle)
    this.fx.sound('feather-volley',wing,phase?1:.88)
    for(let i=0;i<count;i++) {
      const shot=this.visuals.feathers.find(item=>!item.mesh.visible)
      if(!shot) break
      shot.yaw=yaw-spread/2+spread*i/(count-1)
      shot.start.copy(wing)
      shot.mesh.position.copy(shot.start)
      shot.mesh.rotation.set(0,shot.yaw,Math.PI*.10)
      shot.distance=0
      shot.phase=phase
      shot.mesh.visible=true
    }
  }

  private charge(dt:number) {
    if(dt===0) return
    this.travel.copy(this.m)
    this.destination.copy(this.m).addScaledVector(forward(this.heading,this.ravenDirection),12*dt)
    this.ground.copy(this.destination)
    this.arena.resolve(this.ground,this.monster.data.radius)
    this.activeCompleted=flatDistance(this.destination,this.ground)>.015
    this.tip.set(this.ground.x,0,this.ground.z)
    this.from.set(this.travel.x,0,this.travel.z)
    const contact=pointSegmentSquared(this.playerFlat,this.from,this.tip)
    if(!this.chargedHit && contact<=1.48**2) this.chargedHit=this.hurt(attacks.charge.multiplier,this.travel,true,.85,true,'charge')
    if(flatDistance(this.ground,this.p)<this.monster.data.radius+.44) {
      // The armor settles at contact. A well-timed roll remains protected by Battle.
      this.activeCompleted=true
    } else this.m.copy(this.ground)
    if(this.elapsed>=this.dustReady) {
      this.fx.burst(this.m,0xba9f75,false,.38)
      this.dustReady=this.elapsed+.10
    }
  }

  private placeMarks(time:number) {
    const count=this.rage?5:3
    while(this.events<count && time+1e-6>=this.events*markInterval) {
      const index=this.events++
      const mark=this.visuals.marks[index]
      mark.center.copy(this.p)
      mark.time=markFuse
      this.visuals.mark(index,0,attacks.marks.range)
      this.fx.sound('crystal',mark.center,.58)
    }
  }

  private ultimate(time:number) {
    const visuals=this.visuals
    if(!this.events && this.counterplayTrial) this.events=1
    if(!this.events) {
      const rotation=yawTo(this.m,this.p)
      for(let i=0;i<circle.count;i++) {
        const eye=visuals.eyes[i]
        const angle=rotation+i*Math.PI*2/circle.count
        eye.position.set(Math.sin(angle)*circle.radius,0,Math.cos(angle)*circle.radius)
        this.arena.resolve(eye.position,.5)
        this.eyeYaws[i]=Math.atan2(-eye.position.x,-eye.position.z)+(i%2 ? .11 : -.11)
        eye.rotation.y=this.eyeYaws[i]
        eye.visible=true
      }
      this.visuals.syncEyes()
      this.events=1
      this.fx.sound('summon',this.m)
    }
    visuals.hideLines()
    visuals.hideBeams()
    for(let i=0;i<(this.counterplayTrial?this.eyeCount:circle.count);i++) {
      const beat=this.eyePaired?Math.floor(i/2):i
      const until=(this.counterplayTrial?.88:circle.warning)+beat*(this.eyePaired?.83:circle.interval)-time
      const range=this.counterplayTrial?this.eyeRanges[i]:20
      const warning=this.counterplayTrial?.86:circle.warning
      const eye=visuals.eyes[i]
      const yaw=this.eyeYaws[i]
      if(until>0 && until<=warning) visuals.lines[i].lane(eye.position,yaw,range,laser.width+.20,1-until/warning,magenta)
      else if(until<=0 && until>-circle.beamTime) {
        const bit=1<<i
        if (!(this.firedEyes & bit)) {
          this.firedEyes|=bit
          this.fx.sound('beam-release',eye.position,.55)
        }
        this.from.copy(eye.position).y+=.45
        this.fireBeam(this.eyePaired?i%2:0,eye.position,yaw,range,.8,this.from,'royalBeam')
      }
    }
    if(time>=circle.featherTime-.5 && time<circle.featherTime) this.featherWarning(this.heading,12,feather.angle,1)
    if(time>=circle.featherTime && this.events===1) {
      this.events++
      this.launchFeathers(this.heading,12,feather.angle,true)
    }
    if(time>=circle.featherTime+.18) {
      visuals.zone.sector(this.m,0,attacks.ultimate.range,Math.PI,clamp((time-circle.featherTime-.18)/1.12,0,1),0,magenta)
    }
    if(time>=circle.shockTime && this.events===2) {
      this.events++
      this.fx.ring(this.m,1.5,attacks.ultimate.range,.44,magenta)
      this.fx.burst(this.m,magenta,true)
      this.fx.sound('emperor-impact',this.m,.89)
      if(this.inArea(attacks.ultimate.range)) this.hurt(attacks.ultimate.multiplier,this.m,true,.9,false,'royalBlast')
    }
  }

  private updateObjects(dt:number) {
    for(let i=0;i<this.visuals.marks.length;i++) {
      const mark=this.visuals.marks[i]
      if(mark.time<=0) continue
      mark.time=Math.max(0,mark.time-dt)
      if(mark.time>1e-6) this.visuals.mark(i,1-mark.time/markFuse,attacks.marks.range)
      else {
        mark.time=0
        this.visuals.hideMark(i)
        this.fx.ring(mark.center,.24,attacks.marks.range,.34,magenta)
        this.fx.burst(mark.center,magenta,false)
        this.fx.sound('crystal-burst',mark.center,.75)
        if(flatDistance(mark.center,this.p)<=attacks.marks.range) this.hurt(attacks.marks.multiplier,mark.center,false,.18,true,'marks')
      }
    }
    for(const shot of this.visuals.feathers) {
      if(!shot.mesh.visible) continue
      const position=shot.mesh.position
      this.from.set(position.x,0,position.z)
      shot.distance+=dt*feather.speed
      position.copy(shot.start).addScaledVector(forward(shot.yaw,this.ravenDirection),shot.distance)
      const height=this.arena.height(position.x,position.z)
      position.y=height+.79+Math.max(0,shot.start.y-height-.79)*Math.exp(-shot.distance*.80)
      this.tip.set(position.x,0,position.z)
      this.ground.copy(position)
      this.arena.resolve(this.ground,feather.radius)
      if(shot.distance>=feather.range || flatDistance(this.ground,position)>.05) {
        shot.mesh.visible=false
      } else if(pointSegmentSquared(this.playerFlat,this.from,this.tip)<=(.30+feather.radius)**2) {
        this.hurt(shot.phase ? .5 : attacks.feathers.multiplier,this.from,false,.18,true,shot.phase?'royalFeathers':'feathers')
        shot.mesh.visible=false
      }
    }
  }
}
