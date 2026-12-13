import { Vector3, type Scene } from 'three'
import { Battle, type BossState, type SecondaryStrike } from '../battle'
import { heianDuoDamage, mr4HeianRevotenshi } from '../emperor-mr4/heian-duo-config'
import type { HitVolume } from '../flare/combat'
import type { Motion } from '../config'
import type { BattleInput } from '../battle'
import { clamp, flatDistance, forward, mix, wrap, yawTo } from '../math'
import type { MonsterModel } from '../monster-model'
import { combat, cues, revotenshiVoices, veteran } from './config'
import { barrierTime, dodgeTrend, lineHits, veteranGuardDamage, veteranMoves, veteranTornadoSpeed, VeteranWarnings, type VeteranMove } from './veteran-moves'
import { createEffects } from './vfx.js'
import { beamContact, beamYaw, groundSegmentSq, gustAt, pressure, pressurePlan, PressureRig, PressureWarnings, spinAt, type PressurePlan } from './pressure'
import { echoTime, firstEchoTime, glare, gust, gustAge, gustHit, gustLine, gustPoseProgress, inLight, planReprise, reprise, RepriseRig, RepriseTells, sweepYaw, type RepriseMove, type ReprisePlan } from './veteran-reprise'
import { RevotenshiTactics } from './tactical'

const attacks = {
  beam: { label:'天裂光線', tell:'横へ避けろ', motions:['beamPrep','beamFire','beamRecover'], range:combat.beamLength, min:3.6, cooldown:7 },
  spin: { label:'狂転突撃', tell:'本体から離れろ', motions:['spinPrep','spin','spinRecover'], range:4.6, min:0, cooldown:4 },
  tornado: { label:'反転竜巻', tell:'翼から竜巻が来る', motions:['tornadoPrep','tornadoRelease','tornadoRecover'], range:9, min:2.6, cooldown:8 },
} as const

const judgmentTornadoSlot=3
const judgmentDashStart=1.16
const judgmentDashEnd=1.78

const wingPose=(side:number):Motion=>side<0?'sweepLeft':'sweepRight'
const wingStrike=(side:number):Motion=>side<0?'sweepLeftHit':'sweepRightHit'
type Attack = keyof typeof attacks
type Clone = {
  model:MonsterModel; effects:ReturnType<typeof createEffects>; hp:number; readyAt:number
  age:number; state:'chase'|'windup'|'spin'|'recover'; hit:boolean
}

export class RevotenshiBattle extends Battle {
  private scene!:Scene
  private effects!:ReturnType<typeof createEffects>
  private clones:Clone[]=[]
  private clonesStarted=false
  private nextCloneIndex=0
  private summonNextAt=Infinity
  private readyAt:Record<Attack,number>={beam:0,spin:0,tornado:3}
  private activeAttack?:Attack
  private landed=false
  private summoned=false
  private barrier=false
  private barrierHealTime=0
  private barrierBroken=false
  private tornadoAge=0
  private tornadoActive=false
  private readonly tornadoPosition=new Vector3()
  private readonly tornadoDirection=new Vector3()
  private readonly beamOrigin=new Vector3()
  private readonly beamAim=new Vector3()
  private readonly beamTarget=new Vector3()

  private readonly veteranCooldowns=new Map<VeteranMove,number>()
  private readonly dodges:{at:number;direction:'back'|'side'}[]=[]
  private veteranAttack?:VeteranMove
  private veteranNext?:VeteranMove
  private lastOpener?:VeteranMove
  private chainLinks=0
  private judgmentUsed=false
  private leadWing=1
  private attackAimYaw=0
  private attackBeat=0
  private readonly point=new Vector3()
  private readonly lineStart=new Vector3()
  private readonly dropPoint=new Vector3()
  private readonly veteranTornadoes=Array.from({length:judgmentTornadoSlot+1},(_,index)=>({
    tag:'veteran-tornado-'+index,position:new Vector3(),direction:new Vector3(),age:0,active:false,
  }))
  private warnings?:VeteranWarnings
  private repriseRig?:RepriseRig
  private repriseTells?:RepriseTells
  private repriseAim?:ReprisePlan
  private readonly repriseFrom=new Vector3()
  private readonly repriseTo=new Vector3()
  private readonly repriseGusts=[0,1].map(i=>({
    center:new Vector3(),tag:'reprise-wind-'+i,on:false,hit:false,
  }))
  private barrierStarted=0
  private get veteranReprise(){return this.monster.data.id===veteran.id && this.monster.data.soloImpactTuned===true}
  private get isVeteran() { return this.monster.data.id===veteran.id }
  private readonly tacticsAI=this.monster.data.id===mr4HeianRevotenshi.id?new RevotenshiTactics():undefined
  private tacticalFxCleared=false
  private pressureRig?:PressureRig
  private pressureWarnings?:PressureWarnings
  private pressureAim?:PressurePlan
  private gustPlan?:PressurePlan
  private readonly pressureFrom=new Vector3()
  private readonly pressureTo=new Vector3()
  private pressureSide=1
  private committedWing=1
  private readonly lastPressurePlayer=new Vector3()
  private readonly pressurePlayerVelocity=new Vector3()
  private readonly pressurePlayerDelta=new Vector3()
  private orbitSide=1
  private orbitTryAt=0
  private get soloPressure(){return this.monster.data.id==='revotenshi' && this.monster.data.soloImpactTuned===true}

  private readTactics() {
    return {boss:this.m,player:this.p,yaw:this.bossYaw,state:this.playerState,guarding:this.guarding}
  }

  override coopStep(target:Battle,dt:number,clock:number){
    const shield=this.barrier
    super.coopStep(target,dt,clock)
    if(!this.tacticsAI)this.effects.update(dt)
    for(const c of this.clones)c.effects.update(dt)
    if(shield&&this.barrier&&!this.isVeteran){
      this.barrierHealTime+=dt
      const n=Math.floor(this.barrierHealTime)
      this.bossHp=Math.min(this.monster.data.hp,this.bossHp+n*combat.barrierHealPerSecond)
      this.barrierHealTime-=n
    }
  }
  override get cachedModels() { return [this.monster,...this.clones.map(clone=>clone.model)] }

  attach(scene:Scene, models:MonsterModel[]) {
    this.scene=scene
    if(this.isVeteran||this.tacticsAI) {
      this.warnings=new VeteranWarnings(this.arena.height)
      scene.add(this.warnings.root)
    }
    if(this.veteranReprise){
      this.repriseRig=new RepriseRig(this.monster.root)
      this.repriseTells=new RepriseTells(this.arena.height)
      scene.add(this.repriseTells.root)
    }
    if(this.soloPressure) {
      this.pressureRig=new PressureRig(this.monster.root)
      this.pressureWarnings=new PressureWarnings(this.arena.height)
      scene.add(this.pressureWarnings.root)
    }
    this.effects=createEffects(scene,this.monster.root,{
      ...combat,height:this.isVeteran?2.8:2.18,spinRadius:this.isVeteran?3.4:combat.spinRadius,
      barrierRadius:this.isVeteran?3.4:combat.barrierRadius,
    })
    this.clones=models.map(model=>({
      model, effects:createEffects(scene,model.root,{...combat,height:.91,spinRadius:1.46}),
      hp:0, readyAt:0, age:0, state:'chase', hit:false,
    }))
  }

  override get defeatDuration() { return this.monster.duration('defeat') }
  override get reticleTargets() {
    return this.barrier?this.clones.filter(clone=>clone.hp>0).map(clone=>clone.model):[this.monster]
  }
  override get targetControlModels() { return this.reticleTargets }

  protected override defaultLockTarget() {
    let nearest = this.monster
    let distance = Infinity
    for (const { model, hp } of this.clones) {
      if (hp <= 0) continue
      const d = flatDistance(this.p, model.root.position)
      if (d < distance) { nearest = model; distance = d }
    }
    return nearest
  }

  override reset() {
    this.stopVeteranAttack()
    this.clearSoloPressure()
    super.reset()
    this.clonesStarted=false;this.nextCloneIndex=0;this.summonNextAt=Infinity
    // The Battle constructor invokes reset before the encounter is attached.
    if(!this.effects) return
    this.tacticsAI?.reset()
    this.tacticalFxCleared=false
    this.clearEncounter()
    this.veteranCooldowns.clear()
    this.dodges.length=0
    this.lastOpener=undefined
    this.leadWing=1
    this.judgmentUsed=false
    this.chainLinks=0
    this.readyAt={beam:0,spin:0,tornado:3}
    this.orbitSide=this.pressureSide=this.committedWing=1
    this.lastPressurePlayer.copy(this.p)
    this.pressurePlayerVelocity.set(0,0,0)
    this.orbitTryAt=0
    this.activeAttack=undefined; this.landed=false
    this.summoned=this.barrier=this.barrierBroken=false
    this.barrierHealTime=0
  }

  private clearSoloPressure(){
    this.pressureRig?.restore()
    this.pressureWarnings?.hide()
    this.pressureAim=this.gustPlan=undefined
  }

  private clearEncounter() {
    this.clearSoloPressure()
    this.effects?.dispose()
    this.warnings?.clear()
    this.tornadoActive=false; this.reverseMovement=0
    for(const tornado of this.veteranTornadoes) tornado.active=false
    this.stopVeteranAttack()
    this.monster.veteranScars?.(false)
    for (const clone of this.clones ?? []) {
      clone.hp=0
      clone.effects.dispose()
      this.scene.remove(clone.model.root)
    }
  }

  override update(dt:number,input:BattleInput,yaw:number) {
    if (this.outcome) { super.update(dt,input,yaw); return }
    const hadBarrier=this.barrier
    super.update(dt,input,yaw)
    if (this.outcome) this.clearEncounter()
    else {
      if (!this.isVeteran && hadBarrier && this.barrier) {
        this.barrierHealTime+=dt
        const seconds=Math.floor(this.barrierHealTime+1e-9)
        if (seconds>0) {
          this.bossHp=Math.min(this.monster.data.hp,this.bossHp+seconds*combat.barrierHealPerSecond)
          this.barrierHealTime-=seconds
        }
      }
      this.effects.update(dt)
      for (const clone of this.clones) clone.effects.update(dt)
    }
  }

  protected override onDodge(direction:Vector3) {
    this.tacticsAI?.dodge(this.m,this.p,direction,this.elapsed)
    if(!this.isVeteran) return
    if(this.dodges.length===4) this.dodges.shift()
    this.dodges.push({at:this.elapsed,direction:dodgeTrend(this.m,this.p,direction)})
  }

  override stepAsOpponent(...args:Parameters<Battle['stepAsOpponent']>) {
    super.stepAsOpponent(...args)
    if(!this.tacticsAI)return
    if(!this.outcome)this.effects.update(args[1])
    else if(!this.tacticalFxCleared){this.tacticalFxCleared=true;this.clearEncounter()}
  }

  private get veteranThreshold() {
    return Math.ceil(this.monster.data.hp*(this.summoned?.30:.65))
  }

  protected override preserveBossHealth(damage:number) {
    if(!this.isVeteran || this.judgmentUsed) return damage
    return Math.max(0,Math.min(damage,this.bossHp-this.veteranThreshold))
  }

  protected override acceptBossDamage() {
    if (!this.barrier) return true
    this.fx.hit(this.monster.parts[0].center,0,'無敵バリア',0xbe81ff,false,false,'hit-armor')
    return false
  }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hitTargets?:Set<object>,spell?:string,context?:SecondaryStrike) {
    let total=0
    for (const clone of this.clones) {
      if (!clone.hp || hitTargets?.has(clone) || (context?.target && context.target!==clone.model)) continue
      const part=this.findStrike(clone.model,volume)
      if (!part) continue
      hitTargets?.add(clone)
      const dealt=volume && !hitTargets?damage:Math.round(damage*part.config.multiplier)
      const applied=Math.min(clone.hp,dealt)
      total+=applied
      clone.hp=Math.max(0,clone.hp-dealt)
      if(applied>0) context?.onDamage(clone.model,part.center,applied)
      this.fx.hit(part.center,dealt,context && spell ? spell : '分身体',0xe3acff,dealt>=88,false)
      if (!clone.hp) {
        clone.effects.dispose()
        this.scene.remove(clone.model.root)
        this.effects.burst(part.center)
        if(this.nextCloneIndex<this.clones.length)this.summonNextAt=this.elapsed+.65
        else this.breakBarrier()
        this.clearLockTarget()
      }
      if(!area) break
    }
    return total
  }

  protected override canInterruptBoss() {
    return !this.barrier && this.veteranAttack!=='judgment' &&
      !(this.summoned && this.bossState==='attack' && !this.activeAttack && !this.veteranAttack)
  }

  protected override setBoss(state:BossState) {
    if(this.veteranAttack && (state==='fall'||state==='stagger'||state==='defeat')) {
      this.veteranCooldowns.set(this.veteranAttack,this.elapsed+veteranMoves[this.veteranAttack].cooldown)
      this.stopVeteranAttack()
    }
    if (this.activeAttack && (state==='fall'||state==='stagger'||state==='defeat')) {
      this.effects.stop('charge'); this.effects.stop('beam'); this.effects.stop('spin')
      this.pressureRig?.restore();this.pressureWarnings?.hide();this.pressureAim=undefined
      this.warnings?.clear()
      this.readyAt[this.activeAttack]=this.elapsed+this.cooldown(this.activeAttack)
      this.activeAttack=undefined
    }
    super.setBoss(state)
    if (state==='search') this.fx.sound(revotenshiVoices.intro,this.m)
    if (state==='defeat') this.fx.sound(revotenshiVoices.defeat,this.m)
  }

  protected override updateBoss(dt:number) {
    if(this.soloPressure){
      const delta=this.pressurePlayerDelta.subVectors(this.p,this.lastPressurePlayer).setY(0)
      // A reset/reposition isn't evidence of a sidestep.
      if(delta.lengthSq()<=.75*.75&&dt>0) {
        this.pressurePlayerVelocity.lerp(delta.multiplyScalar(1/dt),1-Math.exp(-dt*9))
      } else this.pressurePlayerVelocity.set(0,0,0)
      this.lastPressurePlayer.copy(this.p)
    }
    this.tacticsAI?.observe(dt,this.readTactics(),this.elapsed)
    this.tickTornado(dt)
    if(this.isVeteran) this.tickVeteranTornadoes(dt)
    if (this.outcome) return
    if(this.barrier){
      if(this.isVeteran&&this.elapsed-this.barrierStarted>=barrierTime){
        for(const clone of this.clones){
          clone.hp=0;clone.effects.dispose();this.scene.remove(clone.model.root)
        }
        this.breakBarrier();this.clearLockTarget();return
      }
      if(this.elapsed>=this.summonNextAt)this.spawnNextClone()
    }
    for (const clone of this.clones) {
      if (clone.hp>0) this.tickClone(clone,dt)
      if (this.outcome) return
    }

    const data=this.monster.data
    const distance=flatDistance(this.m,this.p)
    const angle=yawTo(this.m,this.p)
    const turn=(rate:number)=>{
      this.bossYaw+=clamp(wrap(angle-this.bossYaw),-rate*dt,rate*dt)
      this.monster.root.rotation.y=this.bossYaw
    }
    if(this.veteranAttack) { this.tickVeteranAttack(this.veteranAttack,dt,turn); return }
    if (this.activeAttack) {
      this.tickAttack(this.activeAttack,dt,turn)
      return
    }
    if (this.bossState==='attack') {
      this.tickSummon(dt)
      return
    }
    if (this.barrier) {
      this.monster.animate('barrierIdle',dt)
      const remaining=this.clones.length-this.nextCloneIndex+this.clones.filter(clone=>clone.hp>0).length
      this.callout=`${this.isVeteran?'無敵バリア':'無敵バリア・HP回復中'} · 分身体 残り${remaining}体`
      return
    }

    switch (this.bossState) {
      case 'idle':
        this.monster.animate('idle',dt)
        if (this.bt>.7 && distance<data.ai.wake) this.setBoss('search')
        break
      case 'search':
        this.callout='モンスターがこちらに気づいた'
        turn(2.4)
        if (this.play('roar',dt)) this.approach()
        break
      case 'rage':
        if (this.play('enrage',dt)) this.approach()
        break
      case 'fall': {
        const drop=this.barrierBroken?'barrierBreak':'fall'
        const down=this.barrierBroken?(this.isVeteran?2:combat.barrierDown):2.4
        const recover=this.monster.duration('getUp')
        if (this.bt<this.monster.duration(drop)) this.play(drop,dt)
        else if (this.bt<down) this.monster.animate('downLoop',dt)
        else if (this.play('getUp',dt,this.bt-down,recover)) {
          this.barrierBroken=false
          this.approach()
        }
        break
      }
      case 'stagger':
      case 'hit':
        if (this.play(this.bossState,dt)) this.approach()
        break
      case 'approach': {
        if (!this.tacticsAI && !this.summoned && this.bossHp<=data.hp*(this.isVeteran?.65:combat.summonHpRatio)) {
          this.summoned=true
          this.setBoss('attack')
          this.callout='分身召喚 · バリアを展開する'
          this.fx.sound(revotenshiVoices.barrier,this.m)
          return
        }
        if(this.isVeteran && !this.judgmentUsed && this.bossHp<=data.hp*.30) {
          this.judgmentUsed=true
          this.rage=true
          this.effects.rage()
          this.chainLinks=0
          this.beginVeteranAttack('judgment')
          return
        }
        if (!this.rage && this.bossHp<=data.hp*data.rage.hpRatio) {
          this.rage=true
          this.effects.rage()
          this.callout='怒り · 移動速度と攻撃力が上昇'
          this.setBoss('rage')
          return
        }
        turn(data.ai.turnSpeed)
        const cooled=(kind:Attack)=>this.elapsed>=this.readyAt[kind]
        const ready=(kind:Attack)=>cooled(kind) &&
          distance>=attacks[kind].min && distance<=attacks[kind].range
        const aligned=Math.abs(wrap(angle-this.bossYaw))<.45
        if(this.isVeteran) {
          const choice=this.chooseVeteranMove(distance,aligned)
          if(choice) {
            this.chainLinks=0
            this.lastOpener=choice
            this.beginVeteranAttack(choice)
          } else if(aligned && distance>2.2) {
            this.moveEntity(this.m,forward(this.bossYaw,this.delta),data.speed*(this.rage?data.rage.speed:1)*dt,data.radius,this.p,.44)
            this.monster.animate('walk',dt)
          } else this.monster.animate(this.rage?'rageIdle':'idle',dt)
          break
        }
        const kind=!this.mayStartAttack?undefined:this.tacticsAI?
          this.tacticsAI.choose(this.readTactics(),kind=>cooled(kind)&&(kind!=='tornado'||!this.tornadoActive)):
          this.soloPressure ? this.chooseSoloPressure(distance,aligned,cooled) :
          ready('spin') && distance<3.5 ? 'spin' :
          aligned && ready('tornado') && !this.tornadoActive ? 'tornado' :
          aligned && ready('beam') ? 'beam' :
          aligned && ready('spin') ? 'spin' : undefined
        if (kind) {
          this.beginRegularAttack(kind)
        } else if(this.soloPressure && (this.elapsed<this.orbitTryAt || distance<8.6&&distance>3.6&&(this.gustPlan||!cooled('tornado')&&!cooled('beam')))) {
          this.orbitPressure(dt,angle,distance)
        } else if (this.tacticsAI) {
          const room=!cooled('spin')&&(cooled('beam')||cooled('tornado')&&!this.tornadoActive)
          const yaw=this.tacticsAI.approachYaw(this.readTactics(),(x,z)=>this.arena.blocksGround(x,z,data.radius),room)
          if(yaw!==undefined) {
            const speed=data.speed*(this.rage?data.rage.speed:1)*(room&&distance<4.6?.73:1)
            this.moveEntity(this.m,forward(yaw,this.delta),speed*dt,data.radius,this.p,.44)
            this.monster.animate('walk',dt)
          } else this.monster.animate(this.rage?'rageIdle':'idle',dt)
        } else if (aligned && distance>2.2) {
          const speed=data.speed*(this.rage?data.rage.speed:1)
          this.moveEntity(this.m,forward(this.bossYaw,this.delta),speed*dt,data.radius,this.p,.44)
          this.monster.animate('walk',dt)
        } else this.monster.animate(this.rage?'rageIdle':'idle',dt)
        break
      }
    }
  }

  private breakBarrier() {
    this.barrier=false
    this.barrierBroken=true
    this.effects.breakBarrier()
    this.effects.stop('charge')
    this.effects.stop('beam')
    this.monster.veteranScars?.(false)
    this.fx.sound('shield-break',this.m)
    this.fx.sound(revotenshiVoices.barrierBreak,this.m)
    this.setBoss('fall')
    this.callout=this.isVeteran?'バリア解除 · 反撃の好機':'バリア破壊 · 4秒ダウン'
  }

  private chooseVeteranMove(distance:number,aligned:boolean):VeteranMove|undefined {
    if(!aligned) return
    if(!this.lastOpener && distance>(this.veteranReprise?5.4:3.8) && distance<(this.veteranReprise?10.8:12)
      && this.veteranReady('tornado'))return 'tornado'
    const back=this.recentDodges('back'), side=this.recentDodges('side')
    const options:[VeteranMove,number,boolean][]=[
      ['spin',distance<3.6?7:3,distance<5.6],
      ['tornado',distance>4?7+back*2:3,this.veteranReprise?distance>5.4&&distance<10.8:distance>2.8&&distance<12],
      ['beam',5+back*2,distance>3.6 && distance<12],
      ['sweepBeam',3+side*2,distance>3.8 && distance<11.5],
      ['riposte',3+side*2,distance<5.2],
      ['mark',4+back*3,distance>3 && distance<11],
      ['drop',this.drinking?18:distance>8?6:2,distance>4 && distance<14],
    ]
    const choices=options.filter(([move,,inRange])=>inRange && this.veteranReady(move) && move!==this.lastOpener)
    let roll=Math.random()*choices.reduce((sum,[,weight])=>sum+weight,0)
    for(const [move,weight] of choices) {
      roll-=weight
      if(roll<=0) return move
    }
  }

  private recentDodges(direction:'side'|'back') {
    return this.dodges.filter(entry=>entry.direction===direction && this.elapsed-entry.at<9).length
  }

  private veteranReady(move:VeteranMove) {
    return (this.veteranCooldowns.get(move)??0)<=this.elapsed &&
      (move!=='tornado' || !this.veteranTornadoes.slice(0,2).some(tornado=>tornado.active))
  }

  private veteranFollowUp(move:VeteranMove):VeteranMove|undefined {
    if(this.chainLinks>=2 || move==='judgment' || !this.judgmentUsed && this.bossHp<=this.veteranThreshold) return
    const distance=flatDistance(this.m,this.p)
    const offset=Math.abs(wrap(yawTo(this.m,this.p)-this.bossYaw))
    const back=this.recentDodges('back'),side=this.recentDodges('side')
    let choices:VeteranMove[]=[]
    if(move==='spin') choices=distance>3.5 && (back>=side || distance>5.2)?['tornado','mark']:['riposte','sweepBeam']
    else if(move==='riposte') choices=distance>3.7?['beam','mark']:['spin']
    else if(move==='tornado' || move==='mark') choices=distance<4.2?['spin']:['drop','beam']
    else if(move==='beam' || move==='sweepBeam') choices=distance<4.9?['spin','riposte']:['mark','tornado']
    if(this.veteranReprise&&distance<5.35)choices=choices.filter(kind=>kind!=='tornado')
    if(distance>12.5 || offset>2.25 || Math.random()>(this.rage?.79:.66)) return
    return choices.find(choice=>this.veteranReady(choice))
  }

  private beginVeteranAttack(move:VeteranMove) {
    const {label,hint,windup}=veteranMoves[move]
    this.veteranAttack=move
    this.veteranNext=undefined
    this.attackBeat=0
    if(move==='tornado' || move==='riposte') this.leadWing*=-1
    this.setBoss('windup')
    this.callout=`${label} · ${hint}`
    if(this.repriseRig && (move==='tornado'||move==='sweepBeam')){
      this.callout=`${reprise[move].name} · ${reprise[move].hint}`
      if(move==='tornado')this.fx.sound(revotenshiVoices.tornado,this.m)
      else {
        this.fx.sound(revotenshiVoices.beam,this.m)
        this.fx.sound('beam-charge',this.m)
        this.effects.charge(reprise[move].wind)
        this.monster.veteranScars?.(true)
      }
      return
    }
    if(move==='tornado') this.fx.sound(revotenshiVoices.tornado,this.m)
    if(move==='spin') {
      this.fx.sound(revotenshiVoices.spin,this.m)
      this.fx.ring(this.m,3.4,3.4,windup,0xff9edc)
    }
    if(move==='beam' || move==='sweepBeam' || move==='mark' || move==='judgment') {
      this.fx.sound(revotenshiVoices.beam,this.m)
      this.fx.sound('beam-charge',this.m)
      this.effects.charge()
      this.monster.veteranScars?.(true)
    }
  }

  private stopVeteranAttack() {
    this.repriseRig?.restore()
    this.repriseTells?.hide()
    this.repriseAim=undefined
    for(const w of this.repriseGusts??[]){
      if(w.on)this.effects.stop(w.tag)
      w.on=w.hit=false
    }
    if(!this.veteranAttack) return
    const wasAirborne=this.veteranAttack==='drop'
    this.veteranAttack=undefined
    this.veteranNext=undefined
    this.warnings?.clear()
    this.effects.stop('charge')
    this.effects.stop('beam')
    this.effects.stop('spin')
    this.monster.veteranScars?.(false)
    if(wasAirborne) this.monster.setFlightOffset(0)
  }

  private tickVeteranAttack(move:VeteranMove,dt:number,turn:(rate:number)=>void) {
    if(this.repriseRig && (move==='tornado'||move==='sweepBeam')){
      this.tickReprise(move,dt,turn)
      return
    }
    const {label,windup,active,recovery,cooldown}=veteranMoves[move]
    if(this.bossState==='recovery') {
      const rest=this.veteranNext ? .24 : recovery
      const motion=move==='spin'||move==='riposte'?'spinRecover':move==='tornado'?'tornadoRecover':'beamRecover'
      if(this.veteranNext) this.monster.animate(wingPose(this.leadWing),dt,1)
      else this.play(motion,dt,this.bt,rest)
      if(this.bt+1e-5>=rest) {
        const follow=this.veteranNext
        this.stopVeteranAttack()
        if(follow) {
          this.chainLinks++
          this.beginVeteranAttack(follow)
        } else this.approach()
      }
      return
    }
    if(this.bossState==='windup') {
      if(this.bt<windup*.68) turn(6.2)
      const motion:Motion=move==='tornado'||move==='riposte'?wingPose(this.leadWing):
        move==='spin'?'spinPrep':move==='sweepBeam'?'windPrep':move==='drop'?'leapPrep':
        move==='judgment'?'fissurePrep':'beamPrep'
      if(!this.play(motion,dt,this.bt,windup)) return
      this.attackAimYaw=this.bossYaw
      this.lineStart.copy(this.m)
      this.setBoss('attack')
      this.callout=label
      if(move==='spin') { this.fx.sound('beast-spin',this.m); this.effects.spin() }
      if(move==='beam'||move==='sweepBeam'||move==='mark') {
        this.fx.sound('beam-release',this.m)
        this.effects.beam()
      }
      if(move==='mark') this.warnings?.line(0,this.lineStart,this.attackAimYaw,12,1.45)
      if(move==='judgment') {
        this.effects.stop('charge')
        this.warnings?.line(0,this.offsetLine(-2.3),this.attackAimYaw-.16,13,1.85)
        this.warnings?.line(1,this.offsetLine(2.3),this.attackAimYaw+.16,13,1.85)
        this.fx.ring(this.m,2.7,4,.5,0xdfa0ff)
      }
      return
    }

    const t=this.bt
    switch(move) {
      case 'beam':
      case 'sweepBeam':
        if(move==='sweepBeam') {
          this.bossYaw=mix(this.attackAimYaw-.56,this.attackAimYaw+.56,clamp(t/active,0,1))
          this.monster.root.rotation.y=this.bossYaw
        }
        this.play('beamFire',dt,t,active)
        if(!this.attackBeat && this.beamHits() && this.veteranHit(46,this.m,label,true)) this.attackBeat++
        break
      case 'spin':
        if(t<.58) this.moveEntity(this.m,forward(this.attackAimYaw,this.delta),5.4*dt,this.monster.data.radius,this.p,.44)
        this.play('spin',dt,t,active)
        if(!this.attackBeat && flatDistance(this.m,this.p)<3.65 && this.veteranHit(44,this.m,label,true)) this.attackBeat++
        break
      case 'tornado':
        this.play(wingStrike(t<.45?this.leadWing:-this.leadWing),dt,t<.45?t:t-.45,t<.45?.45:.24)
        if(!this.attackBeat) { this.spawnWingTornado(0,this.leadWing); this.attackBeat++ }
        if(this.attackBeat===1 && t>=.45) { this.spawnWingTornado(1,-this.leadWing); this.attackBeat++ }
        break
      case 'riposte':
        this.play(wingStrike(t<.40?this.leadWing:-this.leadWing),dt,t<.40?t:t-.40,t<.40?.40:.37)
        if(!this.attackBeat && t>=.11) this.wingSlash(this.leadWing,24,label)
        if(this.attackBeat===1 && t>=.58) this.wingSlash(-this.leadWing,44,label)
        break
      case 'mark':
        this.play(t<.25?'beamFire':'beamRecover',dt,t<.25?t:t-.25,t<.25?.25:.65)
        if(!this.attackBeat && t>=.24) { this.effects.stop('beam'); this.attackBeat++ }
        if(this.attackBeat===1 && t>=.60) {
          this.warnings?.line(0,this.lineStart,this.attackAimYaw,12,1.45,true)
          this.fx.sound('beam-release',this.lineStart)
          if(lineHits(this.p,this.lineStart,this.attackAimYaw,12,.72)) this.veteranHit(46,this.lineStart,label,true)
          this.attackBeat++
        }
        break
      case 'drop':
        this.tickVeteranDrop(t,dt,label)
        break
      case 'judgment':
        this.tickVeteranJudgment(t,dt,label)
        break
    }
    if(t<active) return
    this.warnings?.clear()
    this.effects.stop('beam')
    this.effects.stop('spin')
    this.monster.veteranScars?.(false)
    this.veteranCooldowns.set(move,this.elapsed+cooldown)
    this.veteranNext=this.veteranFollowUp(move)
    this.callout=move==='judgment'?'直進竜巻 · 横へ抜けろ':this.veteranNext?'翼を広げる · 連携警戒':'攻撃後の隙'
    this.setBoss('recovery')
  }


  private tickReprise(move:RepriseMove,dt:number,turn:(rate:number)=>void) {
    const def=reprise[move],rig=this.repriseRig!,tells=this.repriseTells!
    const beam=move==='sweepBeam'
    const wing=this.leadWing
    rig.restore()
    const pose=(motion:Motion,beat:'wind'|'release'|'rest',total:number,baseAge=this.bt)=> {
      const t=clamp(baseAge/total,0,1)
      const detail=move==='tornado'&&beat==='release'&&this.repriseAim?gustPoseProgress(this.repriseAim,this.bt):t
      this.monster.animate(motion,dt,t,()=>rig.apply(move,beat,detail,wing))
    }
    if(this.bossState==='windup'){
      if(!this.repriseAim){
        turn(5.4)
        if(this.bt>=def.lock){
          this.repriseAim=planReprise(move,this.m,this.p,wing,this.arena,this.monster.data.radius)
          if(!this.repriseAim){
            this.veteranCooldowns.set(move,this.elapsed+2)
            this.stopVeteranAttack()
            this.approach()
            return
          }
          this.bossYaw=this.repriseAim.yaw;this.monster.root.rotation.y=this.bossYaw
          if(beam)tells.light(this.repriseAim,-1)
          else tells.wind(this.repriseAim,-1)
        }
      }
      pose(beam?'beamPrep':wingPose(wing),'wind',def.wind)
      if(this.bt<def.wind)return
      const plan=this.repriseAim!
      this.setBoss('attack')
      this.callout=def.name
      if(beam){
        this.fx.sound('beam-release',this.m)
        this.effects.beam(()=>({origin:plan.origin,yaw:this.bossYaw,near:glare.near,range:plan.span,width:glare.width}))
        this.fx.burst(this.effects.mouth(this.beamOrigin),0xffb8df,false,.85)
        this.fx.shake=Math.max(this.fx.shake,.075)
      }
      return
    }
    const plan=this.repriseAim!
    if(this.bossState==='recovery'){
      pose(beam?'beamRecover':'tornadoRecover','rest',def.rest)
      if(this.bt<def.rest)return
      this.veteranCooldowns.set(move,this.elapsed+veteranMoves[move].cooldown)
      this.stopVeteranAttack()
      this.approach()
      return
    }

    const t=this.bt
    if(beam){
      this.bossYaw=sweepYaw(plan,t);this.monster.root.rotation.y=this.bossYaw
      pose(t<glare.active?'beamFire':t<echoTime?'beamRecover':'beamPrep','release',plan.finish)
      tells.light(plan,t)
      if(t<glare.active){
        if(!this.attackBeat&&inLight(plan,this.p,this.bossYaw,glare.width)&&this.veteranHit(46,plan.origin,def.name,true))
          this.attackBeat=1
      } else if(this.attackBeat<2) {
        this.attackBeat=2
        this.effects.stop('beam')
        if(plan.second){
          this.callout=plan.initialEcho?'残光 · 撃ち始めの筋から点火':'残光 · 明るい亀裂の外へ'
          this.fx.sound('shield-on',plan.origin,.69)
        }
      }
      if(plan.second&&t>=firstEchoTime&&this.attackBeat<3){
        this.attackBeat=3
        if(plan.initialEcho){
          this.igniteRepriseLine(plan,plan.yaw,'残光返し · 始線',.68)
          this.callout='残光 · 次は薙ぎ終わりの筋'
        }
      }
      if(t>=firstEchoTime+glare.residual&&this.attackBeat===3){
        this.attackBeat=4
        this.effects.stop('beam')
      }
      if(plan.second&&t>=echoTime&&this.attackBeat<5){
        this.attackBeat=5
        this.igniteRepriseLine(plan,plan.yaw+plan.arc,'残光返し · 終線',.86)
      }
    } else {
      const switchWing=gust.lead+plan.gap-.08
      if(!plan.second || t<switchWing)pose(wingStrike(wing),'release',plan.second?switchWing:plan.finish)
      else if(t<switchWing+.45)pose(wingStrike(-wing),'release',.45,t-switchWing)
      else pose('tornadoRecover','release',Math.max(.20,plan.finish-switchWing-.45),t-switchWing-.45)
      for(let i=0;i<2;i++){
        if(i===1&&!plan.second)break
        const age=gustAge(plan,i,t),w=this.repriseGusts[i],d=gust.start+Math.max(0,age)*gust.speed
        if(age<0 || d>plan.lengths[i]) {
          if(w.on){this.effects.stop(w.tag);w.on=false}
          continue
        }
        gustLine(plan,i,d,w.center)
        w.center.y=this.arena.height(w.center.x,w.center.z)
        if(!w.on){
          w.on=true
          this.effects.tornado(w.center,w.tag,gust.width)
          const tip=rig.wakes[(i===0?wing:-wing)<0?0:1]
          const at=tip.parent?tip.getWorldPosition(this.repriseTo):w.center
          this.fx.burst(at,i===0?0xffcd98:0xeac1ff,true,.72)
          this.fx.sound('vortex',w.center,.93)
          if(i===1)this.fx.sound('metal-swipe',at,.78)
          this.fx.shake=Math.max(this.fx.shake,i===0?.047:.062)
        }
        if(!w.hit && gustHit(plan,i,t-dt,t,this.p,this.repriseFrom,this.repriseTo)) {
          w.hit=this.veteranHit(24,w.center,i===0?'風の折り返し · 竜巻一段目':'風の折り返し · 竜巻二段目')
        }
      }
      tells.wind(plan,t)
    }
    if(t+1e-5<plan.finish)return
    tells.hide()
    this.effects.stop('beam')
    this.monster.veteranScars?.(false)
    this.callout='両翼が下がった · 反撃の好機'
    this.setBoss('recovery')
  }

  private igniteRepriseLine(plan:ReprisePlan,yaw:number,label:string,volume:number) {
    this.effects.stop('beam')
    this.effects.beam(()=>({origin:plan.origin,yaw,near:glare.near,range:plan.span,width:glare.residualWidth,height:.32}))
    this.fx.sound('crystal-burst',plan.origin,volume)
    this.fx.shake=Math.max(this.fx.shake,.045)
    if(inLight(plan,this.p,yaw,glare.residualWidth))this.veteranHit(32,plan.origin,label)
  }

  private wingSlash(side:number,damage:number,label:string) {
    this.attackBeat++
    const phase=wrap(yawTo(this.m,this.p)-this.attackAimYaw)
    this.fx.sound('beast-spin',this.m,.75)
    this.fx.ring(this.m,2.85,4.5,.24,0xf399df,.48)
    if(flatDistance(this.m,this.p)<=4.5 && phase*side>-.28 && Math.abs(phase)<2.45) {
      this.veteranHit(damage,this.m,label,damage>=44)
    }
  }

  private offsetLine(side:number) {
    return this.point.copy(this.lineStart).addScaledVector(forward(this.attackAimYaw+Math.PI/2,this.delta),side)
  }

  private tickVeteranDrop(t:number,dt:number,label:string) {
    const side=this.leadWing
    if(!this.attackBeat) {
      this.dropPoint.copy(this.p)
      this.arena.resolve(this.dropPoint,this.monster.data.radius)
      this.fx.ring(this.dropPoint,2.3,2.3,.79,0xf7c8ff)
      this.warnings?.line(0,this.offsetLine(side*2.05),this.attackAimYaw+side*.07,9,1.55)
      this.attackBeat++
    }
    if(this.attackBeat===1 && t>=.32) {
      this.launchVeteranTornado(2,this.offsetLine(side*2.05),this.attackAimYaw+side*.07)
      this.attackBeat++
    }
    const progress=clamp(t/.78,0,1)
    this.m.lerpVectors(this.lineStart,this.dropPoint,progress**1.58)
    this.moveEntity(this.m,this.delta,0,this.monster.data.radius,this.p,progress===1?.44:0)
    this.monster.setFlightOffset(Math.sin(progress*Math.PI)*2.85)
    this.play('leapHit',dt,t,1.08)
    if(this.attackBeat===2 && t>=.78) {
      this.attackBeat++
      this.fx.ring(this.dropPoint,1.3,2.55,.35,0xf9bcff)
      this.fx.burst(this.dropPoint,0xda9aea,true)
      this.fx.sound('beast-spin',this.dropPoint)
      if(flatDistance(this.p,this.dropPoint)<2.55) this.veteranHit(50,this.dropPoint,label,true)
    }
  }

  private tickVeteranJudgment(t:number,dt:number,label:string) {
    this.play(t<.80?'beamFire':'spin',dt,t<.80?t:t-.80,t<.80?.80:1.02)
    if(this.attackBeat===0 && t>=.28 || this.attackBeat===1 && t>=.68) {
      const index=this.attackBeat++
      const sign=index===0?-1:1
      const start=this.offsetLine(sign*2.3)
      const yaw=this.attackAimYaw+sign*.16
      this.warnings?.line(index,start,yaw,13,1.85,true)
      this.fx.sound('beam-release',start)
      if(lineHits(this.p,start,yaw,13,.92)) this.veteranHit(44,start,label)
    }
    if(this.attackBeat===2 && t>=.81) {
      this.warnings?.line(2,this.lineStart,this.attackAimYaw,9,2.7)
      this.attackBeat++
    }
    const dashTime=Math.min(t,judgmentDashEnd)-Math.max(t-dt,judgmentDashStart)
    if(dashTime>0) {
      this.moveEntity(this.m,forward(this.attackAimYaw,this.delta),13.3*dashTime,this.monster.data.radius,this.p,.44)
      if(this.attackBeat===3) {
        this.warnings?.line(2,this.lineStart,this.attackAimYaw,9,2.7,true)
        this.effects.spin()
        this.fx.sound('beast-spin',this.m)
        this.attackBeat++
      }
      if(this.attackBeat===4 && flatDistance(this.m,this.p)<2.02 && this.veteranHit(50,this.m,label,true)) this.attackBeat++
    }
    if(t>=judgmentDashEnd && this.attackBeat<6) {
      this.attackBeat=6
      this.launchVeteranTornado(judgmentTornadoSlot,this.m,this.attackAimYaw)
      this.callout='直進竜巻 · 横へ抜けろ'
    }
  }

  private spawnWingTornado(index:number,side:number) {
    const tornado=this.veteranTornadoes[index]
    const yaw=this.attackAimYaw-side*.11
    const wing=this.monster.root.getObjectByName(side<0?'Wing_L_Pivot':'Wing_R_Pivot')
    if(wing) wing.localToWorld(tornado.position.set(side*.95,.44,0))
    else tornado.position.copy(this.m)
    tornado.position.addScaledVector(forward(yaw,tornado.direction),.96)
    this.launchVeteranTornado(index,tornado.position,yaw)
  }

  private launchVeteranTornado(index:number,start:Vector3,yaw:number) {
    const tornado=this.veteranTornadoes[index]
    if(tornado.active) this.effects.stop(tornado.tag)
    const point=tornado.position.copy(start)
    point.y=this.arena.height(point.x,point.z)
    forward(yaw,tornado.direction)
    tornado.age=0
    tornado.active=true
    this.effects.tornado(point,tornado.tag)
    this.fx.sound('vortex',point)
  }

  private tickVeteranTornadoes(dt:number) {
    for(const tornado of this.veteranTornadoes) {
      if(!tornado.active) continue
      tornado.age+=dt
      tornado.position.addScaledVector(tornado.direction,combat.tornadoSpeed*veteranTornadoSpeed*dt)
      tornado.position.y=this.arena.height(tornado.position.x,tornado.position.z)
      const expired=tornado.age>=2.55 || Math.hypot(tornado.position.x,tornado.position.z)>this.arena.radius+1.2
      const hit=!expired && flatDistance(tornado.position,this.p)<1.25 &&
        this.veteranHit(24,tornado.position,tornado===this.veteranTornadoes[judgmentTornadoSlot]?'直進竜巻':'高速翼竜巻')
      if(expired || hit) {
        tornado.active=false
        this.effects.stop(tornado.tag)
      }
    }
  }

  private veteranHit(damage:number,source:Vector3,label:string,knockdown=false) {
    return this.damagePlayer({damage,knockdown,foresight:!['beam','sweepBeam','judgment','mark','tornado'].includes(this.veteranAttack??'') && !label.includes('光線') && !label.includes('竜巻'),guardDamageRatio:veteranGuardDamage,
      lightReaction:{stun:.21,immunity:.48}},source,1,1,undefined,label)
  }

  private approach() { this.callout=''; this.setBoss('approach') }

  private play(motion:Motion,dt:number,age=this.bt,duration=this.monster.duration(motion)) {
    this.monster.animate(motion,dt,clamp(age/duration,0,1))
    return age+1e-5>=duration
  }

  private cooldown(kind:Attack) { return attacks[kind].cooldown*(this.tacticsAI?.82:1) }

  private showTacticalWarning(kind:Attack) {
    if(kind==='spin')return
    this.warnings?.line(0,this.m,this.bossYaw,kind==='beam'?combat.beamLength:combat.tornadoDuration*combat.tornadoSpeed+1.26,
      kind==='beam'?(combat.beamWidth+.29)*2:(combat.tornadoRadius+.30)*2)
  }


  private chooseSoloPressure(distance:number,aligned:boolean,cooled:(kind:Attack)=>boolean):Attack|undefined {
    if(!aligned || this.elapsed<this.orbitTryAt)return
    if(distance<=3.55)return cooled('spin')&&!this.gustPlan?'spin':undefined
    if(distance<8.8 && distance>=3.8 && cooled('tornado')&&!this.gustPlan)return 'tornado'
    if(distance>=4.7 && distance<=11.8 && cooled('beam')&&!this.gustPlan)return 'beam'
    return distance<4.45 && cooled('spin')&&!this.gustPlan?'spin':undefined
  }

  private orbitPressure(dt:number,angle:number,distance:number) {
    if(distance<3.5 || distance>9.8) {
      if(distance>9.8){
        this.moveEntity(this.m,forward(angle,this.delta),this.monster.data.speed*dt,this.monster.data.radius,this.p,.44)
        this.monster.animate('walk',dt)
      } else this.monster.animate(this.rage?'rageIdle':'idle',dt)
      return
    }
    for(const side of [this.orbitSide,-this.orbitSide]) {
      const heading=forward(angle+side*(distance<5?1.70:distance>7.8?.82:1.30),this.delta)
      const x=this.m.x+heading.x*.55,z=this.m.z+heading.z*.55
      if(this.arena.blocksGround(x,z,this.monster.data.radius+.07))continue
      this.moveEntity(this.m,heading,this.monster.data.speed*.79*dt,this.monster.data.radius,this.p,.44)
      this.monster.animate(side>0?'revStrafeRight':'revStrafeLeft',dt)
      return
    }
    this.monster.animate(this.rage?'rageIdle':'idle',dt)
  }

  private beginRegularAttack(kind:Attack) {
    this.activeAttack=kind;this.landed=false
    this.tacticsAI?.used(kind)
    this.pressureAim=undefined
    if(this.soloPressure){
      const yaw=yawTo(this.m,this.p)
      const across=this.pressurePlayerVelocity.x*Math.cos(yaw)-this.pressurePlayerVelocity.z*Math.sin(yaw)
      const readsStrafe=kind==='tornado'||kind==='beam'&&this.rage
      // Pick the wing before the warning starts. Never read input after this to flip the attack.
      this.committedWing=readsStrafe&&Math.abs(across)>=1.4 ? Math.sign(across) : this.pressureSide
    }
    const hint=this.soloPressure ? ({beam:'光の進路を見て横へ',spin:'踏み込む線から斜め横へ',tornado:'上がった翼と反対へ'} as const)[kind] : attacks[kind].tell
    this.callout=`${attacks[kind].label} · ${hint}`
    this.setBoss('windup')
    if(this.tacticsAI)this.showTacticalWarning(kind)
    this.fx.sound(revotenshiVoices[kind],this.m)
    if (kind==='beam') { this.fx.sound('beam-charge',this.m); this.effects.charge(this.soloPressure?pressure.beam.wind:undefined) }
    if (kind==='spin'&&!this.soloPressure) {
      this.fx.ring(this.m,combat.spinRadius,combat.spinRadius,this.monster.duration('spinPrep'),0xff9edc)
    }
  }

  private tickSoloPressure(kind:Attack,dt:number,turn:(rate:number)=>void) {
    const move=pressure[kind], rig=this.pressureRig!
    const [prep,action,recover]=attacks[kind].motions
    const state=this.bossState==='windup'?'windup':this.bossState==='recovery'?'recovery':'attack'
    const duration=state==='windup'?move.wind:state==='attack'?move.active:move.recovery
    const t=clamp(this.bt/duration,0,1)
    rig.restore()
    const animate=(motion:Motion,side:number)=>{
      this.monster.animate(motion,dt,t,()=>rig.apply(kind,state,t,side))
    }
    if(state==='windup'){
      if(!this.pressureAim) {
        turn(4.6)
        if(this.bt>=move.lock){
          const yaw=yawTo(this.m,this.p)
          const plan=pressurePlan(kind,this.m,yaw,this.committedWing,this.rage,this.p,this.arena,this.monster.data.radius)
          if(!plan){
            this.effects.stop('charge')
            this.pressureWarnings?.hide()
            this.readyAt[kind]=this.elapsed+1.45
            this.orbitTryAt=this.elapsed+.62
            this.activeAttack=undefined
            this.approach()
            return
          }
          this.pressureAim=plan
          this.pressureWarnings?.show(plan)
          if(kind==='beam'&&plan.sweep)this.callout='天裂光線 · 正面から薙ぐ、光が流れる側と反対へ'
        }
      }
      const plan=this.pressureAim
      const side=plan?.side??this.committedWing
      if(plan){this.bossYaw=plan.yaw;this.monster.root.rotation.y=this.bossYaw}
      animate(prep,side)
      if(t<1||!plan)return
      this.pressureSide=-plan.side
      this.setBoss('attack')
      if(kind==='beam'){
        this.fx.sound('beam-release',this.m)
        this.effects.beam(()=>{
          const yaw=this.bossYaw
          return {origin:plan.origin,yaw,near:pressure.beam.near,range:pressure.beam.range,width:pressure.beam.width}
        })
        this.fx.burst(this.effects.mouth(this.beamOrigin),0xfad0ff,false,.73)
      } else if(kind==='spin'){
        this.fx.sound('beast-spin',this.m)
        this.effects.spin()
        this.fx.burst(this.m,0xc69783,false,.48)
      }
      this.callout=attacks[kind].label
      return
    }
    const plan=this.pressureAim!
    if(state==='recovery'){
      animate(recover,plan.side)
      if(t<1)return
      rig.restore()
      this.readyAt[kind]=this.elapsed+this.cooldown(kind)
      if(kind==='tornado'||kind==='beam'){
        this.orbitSide=plan.side
        this.orbitTryAt=this.elapsed+.53
      }
      this.pressureAim=undefined
      this.activeAttack=undefined
      this.approach()
      return
    }
    if(kind==='beam'){
      this.bossYaw=beamYaw(plan,this.bt);this.monster.root.rotation.y=this.bossYaw
      animate(action,plan.side)
      if(!this.landed && beamContact(plan,this.p,this.bossYaw)) {
        this.landed=this.hitPlayer(combat.beamDamage,true,plan.origin,1,false)
      }
    }else if(kind==='spin'){
      this.pressureFrom.copy(this.m)
      spinAt(plan,this.bt,this.pressureTo)
      if(!this.arena.blocksGround(this.pressureTo.x,this.pressureTo.z,this.monster.data.radius+.07)){
        this.m.set(this.pressureTo.x,this.arena.height(this.pressureTo.x,this.pressureTo.z),this.pressureTo.z)
      }
      animate(action,plan.side)
      if(!this.landed && groundSegmentSq(this.p,this.pressureFrom,this.m)<=pressure.spin.width**2)
        this.landed=this.hitPlayer(combat.spinDamage,true,this.m)
    }else{
      animate(action,plan.side)
      if(!this.landed && this.bt>=pressure.tornado.release){
        this.landed=true
        this.gustPlan=plan
        this.tornadoActive=true;this.tornadoAge=0
        gustAt(plan,.85,this.tornadoPosition)
        this.tornadoPosition.y=this.arena.height(this.tornadoPosition.x,this.tornadoPosition.z)
        this.effects.tornado(this.tornadoPosition,'tornado',pressure.tornado.width)
        this.fx.sound('vortex',this.tornadoPosition)
        const wing=this.monster.root.getObjectByName(plan.side<0?'Wing_L_Pivot':'Wing_R_Pivot')
        if(wing)this.fx.burst(wing.getWorldPosition(this.pressureTo),0xdab7ff,false,.60)
      }
    }
    if(t<1)return
    this.effects.stop('beam');this.effects.stop('spin')
    if(kind!=='tornado'||!this.gustPlan)this.pressureWarnings?.hide()
    this.callout='攻撃後の隙'
    if(kind==='spin'){
      this.fx.burst(this.m,0xc6a493,true,.64)
      this.fx.sound('earth-slam',this.m,.58)
      this.fx.ring(this.m,.38,pressure.spin.width,.30,0xffc491,.46)
      this.fx.shake=Math.max(this.fx.shake,.061)
    }
    this.setBoss('recovery')
  }

  private tickAttack(kind:Attack,dt:number,turn:(rate:number)=>void) {
    if(this.soloPressure && this.pressureRig){this.tickSoloPressure(kind,dt,turn);return}
    const [windup,active,recover]=attacks[kind].motions
    if (this.bossState==='windup') {
      if (this.tacticsAI) {
        if(this.bt<this.monster.duration(windup)*.59) {
          const aim=this.tacticsAI.aim(this.readTactics(),kind)
          this.bossYaw+=clamp(wrap(aim-this.bossYaw),-5.1*dt,5.1*dt)
          this.monster.root.rotation.y=this.bossYaw
          this.showTacticalWarning(kind)
        }
      } else if (this.bt<this.monster.duration(windup)*.72) turn(2.8)
      if (this.play(windup,dt)) {
        if(this.tacticsAI)this.warnings?.clear()
        this.setBoss('attack')
        this.callout=attacks[kind].label
        if (kind==='beam') { this.fx.sound('beam-release',this.m); this.effects.beam() }
        if (kind==='spin') { this.fx.sound('beast-spin',this.m); this.effects.spin() }
      }
      return
    }
    if (this.bossState==='recovery') {
      if (this.play(recover,dt)) {
        this.readyAt[kind]=this.elapsed+this.cooldown(kind)
        this.activeAttack=undefined
        this.approach()
      }
      return
    }
    if (kind==='beam'&&!this.tacticsAI) turn(.50)
    if (kind==='spin' && this.bt<.75) {
      const data=this.monster.data
      this.moveEntity(this.m,forward(this.bossYaw,this.delta),(this.rage?data.rage.speed:1)*3.8*dt,data.radius,this.p,.44)
    }
    const finished=this.play(active,dt)
    if (kind==='beam' && !this.landed && this.beamHits()) this.landed=this.hitPlayer(combat.beamDamage,true,this.m,1,false)
    if (kind==='spin' && !this.landed && flatDistance(this.m,this.p)<=combat.spinRadius+.30) {
      this.landed=this.hitPlayer(combat.spinDamage,true,this.m)
    }
    if (kind==='tornado' && !this.landed && this.bt+1e-5>=cues.tornado) {
      this.landed=true
      this.tornadoActive=true; this.tornadoAge=0
      forward(this.bossYaw,this.tornadoDirection)
      this.tornadoPosition.copy(this.m).addScaledVector(this.tornadoDirection,1.26)
      this.effects.tornado(this.tornadoPosition)
      this.fx.sound('vortex',this.tornadoPosition)
    }
    if (finished) {
      this.effects.stop('beam'); this.effects.stop('spin')
      this.callout='攻撃後の隙'
      this.setBoss('recovery')
    }
  }

  private beamHits() {
    const origin=this.effects.mouth(this.beamOrigin)
    forward(this.bossYaw,this.beamAim)
    const offset=this.beamTarget.copy(this.p).sub(origin).setY(0)
    const distance=offset.dot(this.beamAim)
    return distance>=0 && distance<=combat.beamLength &&
      Math.abs(offset.x*this.beamAim.z-offset.z*this.beamAim.x)<combat.beamWidth+.29
  }

  private hitPlayer(damage:number,knockdown:boolean,source:Vector3,power=1,foresight=true) {
    if(this.tacticsAI) {
      const weak=damage===combat.tornadoDamage
      const label=weak?attacks.tornado.label:damage===combat.beamDamage?attacks.beam.label:attacks.spin.label
      return this.damagePlayer({damage:weak?heianDuoDamage.revWeak:heianDuoDamage.revMain,knockdown,foresight,
        fixedImpact:true,lightReaction:{stun:.22,immunity:.60}},source,1,1,undefined,label)
    }
    return this.damagePlayer({damage,knockdown,foresight},source,power*(this.rage?combat.ragePower:1))
  }

  private tickTornado(dt:number) {
    if (!this.tornadoActive) return
    this.tornadoAge+=dt
    if(this.gustPlan) {
      const plan=this.gustPlan
      const distance=.85+this.tornadoAge*pressure.tornado.speed
      this.pressureFrom.copy(this.tornadoPosition)
      gustAt(plan,Math.min(distance,plan.range),this.tornadoPosition)
      this.tornadoPosition.y=this.arena.height(this.tornadoPosition.x,this.tornadoPosition.z)
      if(groundSegmentSq(this.p,this.pressureFrom,this.tornadoPosition)<=pressure.tornado.width**2){
        const response=this.resolvePlayerDamage({damage:combat.tornadoDamage,knockdown:false,foresight:false},this.tornadoPosition,
          this.rage?combat.ragePower:1,1,undefined,attacks.tornado.label)
        if(response==='hit')this.reverseMovement=pressure.tornado.reverse
        if(response){this.stopTornado();return}
      }
      if(distance>=plan.range)this.stopTornado()
      return
    }
    this.tornadoPosition.addScaledVector(this.tornadoDirection,combat.tornadoSpeed*dt)
    if (this.tornadoAge>=combat.tornadoDuration) {
      this.stopTornado()
    } else if (flatDistance(this.tornadoPosition,this.p)<=combat.tornadoRadius+.30 &&
      this.hitPlayer(combat.tornadoDamage,false,this.tornadoPosition,1,false)) {
      this.reverseMovement=combat.reverseDuration
      this.stopTornado()
    }
  }

  private stopTornado() {
    if(this.gustPlan){
      this.pressureWarnings?.hide()
      this.orbitTryAt=Math.max(this.orbitTryAt,this.elapsed+.35)
    }
    this.gustPlan=undefined
    this.tornadoActive=false
    this.effects.stop('tornado')
  }

  private tickSummon(dt:number) {
    const speed=this.isVeteran?1.20:1
    const age=this.bt*speed
    const finished=this.play('summon',dt,age)
    if (!this.barrier && age+1e-5>=cues.barrier) {
      this.barrier=true
      this.barrierStarted=this.elapsed
      this.stopTornado()
      for(const tornado of this.veteranTornadoes)tornado.active=false
      this.clearLockTarget()
      this.effects.barrier()
      this.fx.sound('shield-on',this.m)
    }
    if (age>=cues.minions&&!this.clonesStarted) {this.clonesStarted=true;this.spawnNextClone()}
    if (finished) this.approach()
  }

  private spawnNextClone() {
    this.summonNextAt=Infinity
    const i=this.nextCloneIndex,clone=this.clones[i]
    if(!clone||this.clones.some(c=>c.hp>0))return
    this.nextCloneIndex++
    const model=clone.model,position=model.root.position
    const angle=yawTo(this.m,this.p),side=i%2===0?-2:2
    position.copy(this.m).addScaledVector(forward(angle,this.delta),2)
    position.x+=Math.cos(angle)*side;position.z-=Math.sin(angle)*side
    this.arena.resolve(position,model.data.radius)
    clone.hp=Math.round(model.data.hp*(this.party?1+.5*(this.partySize-1):1));clone.state='chase';clone.age=0;clone.hit=false
    clone.readyAt=this.elapsed+1
    model.root.rotation.y=yawTo(position,this.p)
    this.scene.add(model.root)
    model.animate('idle',0)
    this.effects.summon([position])
    this.fx.sound('summon',position)
  }

  private tickClone(clone:Clone,dt:number) {
    const model=clone.model, position=model.root.position
    const distance=flatDistance(position,this.p)
    clone.age+=dt
    if (clone.state==='chase') {
      const angle=yawTo(position,this.p)
      model.root.rotation.y=angle
      if (distance<2.15 && this.elapsed>=clone.readyAt) {
        clone.state='windup'; clone.age=0; clone.hit=false
        this.fx.sound(revotenshiVoices.clone,position)
        this.fx.ring(position,1.48,1.48,.70,0xce86ff)
      } else if (distance>1.28) {
        this.moveEntity(position,forward(angle,this.delta),2.9*dt,model.data.radius,this.p,.44)
        this.moveEntity(position,this.delta,0,model.data.radius,this.m,this.monster.data.radius)
        for (const other of this.clones) {
          if (other!==clone && other.hp>0) this.moveEntity(position,this.delta,0,model.data.radius,other.model.root.position,other.model.data.radius)
        }
      }
      model.animate(distance>1.28?'walk':'idle',dt)
      return
    }
    const motion=clone.state==='windup'?'spinPrep':clone.state==='spin'?'spin':'spinRecover'
    const duration=model.duration(motion)
    model.animate(motion,dt,clamp(clone.age/duration,0,1))
    if (clone.state==='spin' && !clone.hit && distance<=1.76) {
      clone.hit=this.isVeteran?this.veteranHit(24,position,'分身スピン'):this.hitPlayer(combat.spinDamage,false,position,combat.minionPower)
    }
    if (clone.age+1e-5<duration) return
    clone.age=0
    if (clone.state==='windup') { clone.state='spin'; clone.effects.spin(); this.fx.sound('beast-spin',position,.70) }
    else if (clone.state==='spin') clone.state='recover'
    else { clone.state='chase'; clone.readyAt=this.elapsed+1.4 }
  }
}
