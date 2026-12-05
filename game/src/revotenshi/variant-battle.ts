import { Group, Vector3 } from 'three'
import { Battle } from '../battle'
import { jungleWingTuning } from '../emperor-mr4/jungle-wings-config'
import { clamp, flatDistance, forward, wrap, yawTo } from '../math'
import { KogobonTelegraph } from '../kogobon/telegraph'
import type { MonsterModel } from '../monster-model'
import { mr4JungleVariant } from './config'

export const variantMoves = {
  sweep: {label:'片翼なぎ払い', tell:.75, rest:.8, damage:22},
  leap: {label:'跳び踏み', tell:1, rest:1.2, damage:27},
  tail: {label:'尾の打ち下ろし', tell:.7, rest:.8, damage:20},
  claw: {label:'両翼突き刺し', tell:1.1, rest:1.8, damage:31},
  wind: {label:'翼風圧 · 円の外へ', tell:.9, rest:1, damage:0},
  fissure: {label:'双翼地裂 · 波が来る瞬間に回避', tell:.85, rest:2.5, damage:39},
} as const
const moves=variantMoves
export const variantWindRadius=5.2
export const variantWaveSpeed=32
const windRadius=variantWindRadius,waveSpeed=variantWaveSpeed

type Move = keyof typeof moves
type Sector = {center:Vector3; yaw:number; radius:number; angle:number}

export class VariantBattle extends Battle {
  readonly warning = new Group()
  private markers = [new KogobonTelegraph(this.arena.height),new KogobonTelegraph(this.arena.height)]
  private sectors: Sector[] = []
  private activeMove?: Move
  private previous?: Move
  private side = 1
  private start = new Vector3()
  private landing = new Vector3()
  private heading = new Vector3()
  private lastLeap = -10
  private windReadyAt = 3
  private wavePending = false
  private waveOrigins = [new Vector3(),new Vector3()]
  private laneSide=0
  private hasSample=false
  private readonly samplePosition=new Vector3()
  private readonly playerVelocity=new Vector3()
  private readonly playerDelta=new Vector3()

  private get jungle() { return this.monster.data.id===mr4JungleVariant.id }
  private get attackTempo() { return this.jungle?jungleWingTuning.attackTempo:1 }
  get reservesAttackWindow() { return !this.outcome&&(this.wavePending||this.bossState==='windup'||this.bossState==='rage') }
  get canTakeTurn() { return !this.outcome&&!this.activeMove&&this.bossState!=='rage' }
  get isLanding() { return this.activeMove==='leap'&&this.bossState==='windup' }
  getAttackWindup(id:Move) { return moves[id].tell/this.attackTempo }
  getAttackRecovery(id:Move) { return moves[id].rest/this.attackTempo }
  setHuntLane(side:number) { this.laneSide=side }

  constructor(...args: ConstructorParameters<typeof Battle>) {
    super(...args)
    this.warning.add(...this.markers.map(marker=>marker.mesh))
  }

  override reset() {
    this.monster.setFlightOffset(0)
    super.reset()
    this.activeMove=this.previous=undefined
    this.lastLeap=-10
    this.windReadyAt=3
    this.wavePending=false
    this.hasSample=false
    this.playerVelocity?.set(0,0,0)
    this.markers?.forEach(marker=>marker.hide())
    this.setWeakness()
  }

  protected override canInterruptBoss() { return false }
  protected override magicPartBonus(part: MonsterModel['parts'][number]) { return part.config.multiplier }

  private setWeakness(move?: Move) {
    for (const part of this.monster.parts) {
      const exposed = move==='claw' && part.config.name.endsWith('翼爪') || move==='fissure' && part.config.name==='顎'
      part.config.multiplier=exposed ? 1.4 : 1
    }
  }

  override update(...args: Parameters<Battle['update']>) {
    super.update(...args)
    this.afterOpponentStep()
  }

  protected override afterOpponentStep() {
    if(this.outcome) {
      this.markers.forEach(marker=>marker.hide())
      if(this.jungle && this.wavePending)this.wavePending=false
      if(this.jungle && this.activeMove==='leap'){this.monster.setFlightOffset(0);this.activeMove=undefined}
    }
  }

  private observe(dt:number) {
    if(this.hasSample && dt>0) {
      this.playerDelta.copy(this.p).sub(this.samplePosition).setY(0).divideScalar(dt).clampLength(0,8)
      this.playerVelocity.lerp(this.playerDelta,Math.min(1,dt*8))
    }
    this.samplePosition.copy(this.p)
    this.hasSample=true
  }

  protected override updateBoss(dt:number) {
    if(this.jungle)this.observe(dt)
    if (this.activeMove) { this.perform(this.activeMove,dt); return }
    const aim=yawTo(this.m,this.p)
    const angle=wrap(aim-this.bossYaw)
    const distance=flatDistance(this.m,this.p)
    if (this.mayStartAttack && !this.rage && this.bossHp<=this.monster.data.hp*.5) {
      this.rage=true
      this.monster.setEnraged(true)
      this.setBoss('rage')
      this.callout='怒り · 両翼を広げている'
    }
    if (this.bossState==='rage') {
      const shout=.55/this.attackTempo
      this.monster.animate('enrage',dt,clamp(this.bt/shout,0,1))
      if (this.bt>=shout) this.begin('fissure',angle)
      return
    }
    // Score only reachable attacks. A repeated move incurs a cost, but the
    // hunter can still deliberately bait it by holding the correct position.
    const bearing=Math.abs(angle)
    const choices: [Move,number][]=[]
    if (distance<=3.9 && this.elapsed>=this.windReadyAt) choices.push(['wind',2.8-distance*.18+(this.rage?.3:0)])
    if (distance<=4.9 && bearing>.65 && bearing<2.52) choices.push(['sweep',2-Math.abs(bearing-1.55)])
    if (distance<=5.7 && bearing>Math.PI-.60) choices.push(['tail',1+bearing-(Math.PI-.60)])
    if (distance<=6.7 && bearing<(this.rage?.83:.67)) choices.push(['claw',this.rage?2.6:2])
    if (distance>=4.8 && distance<=10 && this.elapsed-this.lastLeap>4) choices.push(['leap',1.2+(distance-4.8)*.4])
    const axial=this.playerVelocity.x*Math.sin(aim)+this.playerVelocity.z*Math.cos(aim)
    const lateral=this.playerVelocity.x*Math.cos(aim)-this.playerVelocity.z*Math.sin(aim)
    const score=([id,value]:[Move,number])=>{
      const preference=!this.jungle?0:
        id==='leap'?clamp(axial*.16,-.28,.72):
        id==='sweep'?clamp(Math.abs(lateral)*.12,0,.55):
        id==='claw'&&['drink','charge','cast','reload'].includes(this.playerState)?.45:0
      return value+preference-(id===this.previous?(this.jungle?1.04:.8):0)
    }
    choices.sort((a,b)=>score(b)-score(a))
    if (this.mayStartAttack && choices.length && this.bt>.28) { this.begin(choices[0][0],angle); return }
    this.bossYaw+=clamp(angle,-dt*2.4,dt*2.4)
    this.monster.root.rotation.y=this.bossYaw
    if(this.jungle&&!this.mayStartAttack) {
      // The waiting wings spread rather than body-blocking the one already attacking.
      const flank=aim+(this.laneSide||1)*.58
      const yaw=this.arena.blocksGround(this.m.x+Math.sin(flank),this.m.z+Math.cos(flank),this.monster.data.radius)?aim:flank
      if(distance>4.8)this.moveEntity(this.m,forward(yaw,this.heading),dt*this.monster.data.speed*.85,this.monster.data.radius,this.p,.44)
      this.monster.animate(distance>4.8?'walk':'idle',dt)
      return
    }
    if (distance>2.5 && bearing<1) this.moveEntity(this.m,forward(this.bossYaw,this.heading),dt*this.monster.data.speed,this.monster.data.radius,this.p,.44)
    this.monster.animate('walk',dt)
  }

  private begin(id:Move,angle:number) {
    this.activeMove=id
    this.side=Math.sign(angle)||1
    this.start.copy(this.m)
    this.landing.copy(this.p)
    if(this.jungle&&id==='leap')this.landing.add(this.playerDelta.copy(this.playerVelocity).multiplyScalar(.18).clampLength(0,1.05))
    this.arena.resolve(this.landing,this.monster.data.radius)
    const sector=(yaw:number,radius:number,angle:number,center=this.start)=>({center,yaw,radius,angle})
    const y=this.bossYaw
    switch (id) {
      case 'sweep': this.sectors=[sector(y+this.side*1.5,6.8,1.22)]; break
      case 'tail': this.sectors=[sector(y+Math.PI,7,.60)]; break
      case 'claw': this.sectors=[sector(y,8,this.rage?.83:.67)]; break
      case 'leap': this.lastLeap=this.elapsed; this.sectors=[sector(y,4.55,Math.PI,this.landing)]; break
      case 'wind':
        this.windReadyAt=this.elapsed+9
        this.sectors=[sector(y,windRadius,Math.PI)]
        break
      case 'fissure':
        this.sectors=[sector(y,this.arena.data.radius,Math.PI,new Vector3())]
        break
    }
    this.sectors.forEach((s,i)=>this.markers[i].show(s.center,s.yaw,s.radius,s.angle))
    this.setBoss('windup')
    this.callout=moves[id].label
  }

  private releaseFissure() {
    const parts=this.monster.parts.filter(part=>part.config.name.endsWith('翼爪'))
    const maxRange=this.arena.data.radius*2+6
    for (const [i,point] of this.waveOrigins.entries()) {
      point.copy(parts[i].center)
      this.fx.burst(point,0xffcc87,true)
      point.y=this.arena.height(point.x,point.z)
      this.fx.ring(point,0,maxRange,maxRange/waveSpeed,0xffca81,.95)
    }
    this.fx.sound('shockwave',this.m)
    this.wavePending=true
  }

  private checkFissure() {
    if (!this.wavePending) return
    const left=flatDistance(this.waveOrigins[0],this.p)
    const right=flatDistance(this.waveOrigins[1],this.p)
    if (Math.min(left,right)>waveSpeed*this.bt) return
    // Both waves share a single contact, so one well-timed dodge clears the attack.
    this.wavePending=false
    this.hitFrom('fissure',left<=right?this.waveOrigins[0]:this.waveOrigins[1])
  }

  private hitFrom(id:Move,source:Vector3) {
    if(this.jungle) {
      const damage=id==='wind'?0:id==='tail'||id==='sweep'?jungleWingTuning.weak:jungleWingTuning.main
      if(damage>0)this.damagePlayer({damage,knockdown:false,fixedImpact:true,lightReaction:{stun:.21,immunity:.66}},
        source,1,1,undefined,moves[id].label.split(' · ')[0])
      return
    }
    this.damagePlayer({damage:moves[id].damage,knockdown:false},source,1,1,id==='fissure'?'ignore-hit-immunity':undefined)
  }

  private perform(id:Move,dt:number) {
    const prep=({sweep:this.side<0?'sweepLeft':'sweepRight',claw:'clawPrep',leap:'leapPrep',tail:'tailPrep',wind:'windPrep',fissure:'fissurePrep'} as const)[id]
    const hit=({sweep:this.side<0?'sweepLeftHit':'sweepRightHit',claw:'clawHit',leap:'leapHit',tail:'tailHit',wind:'windHit',fissure:'fissureHit'} as const)[id]
    if (this.bossState==='windup') {
      const t=clamp(this.bt/this.getAttackWindup(id),0,1)
      this.markers.forEach(marker=>marker.pulse(t))
      if (id==='leap') {
        const jump=clamp((t-.25)/.75,0,1)
        this.m.lerpVectors(this.start,this.landing,jump)
        this.m.y=this.arena.height(this.m.x,this.m.z)
        this.monster.setFlightOffset(1.7*Math.sin(Math.PI*jump))
      }
      if(t<.82) this.monster.animate(prep,dt,Math.min(1,t*2))
      else this.monster.animate(hit,dt,(t-.82)/.18)
      if(t===1) {
        this.markers.forEach(marker=>marker.hide())
        if(id!=='wind') this.fx.sound('earth-slam',this.m)
        if (id==='fissure') this.releaseFissure()
        else if (id==='wind') {
          this.fx.ring(this.m,.5,windRadius,.28,0xc7fbff)
          this.fx.sound('air-pressure',this.m)
          const distance=flatDistance(this.m,this.p)
          if(distance<=windRadius) this.pushPlayerByWind(this.m,7+2*(1-distance/windRadius),this.jungle)
        } else for (const s of this.sectors) {
          if (flatDistance(s.center,this.p)<=s.radius && Math.abs(wrap(yawTo(s.center,this.p)-s.yaw))<=s.angle) {
            this.hitFrom(id,this.m)
            break
          }
        }
        this.setWeakness(id)
        this.callout=id==='claw'?'翼爪が刺さった':id==='fissure'?'頭が下がった':'反撃の隙'
        this.setBoss('recovery')
      }
    } else {
      if (id==='fissure') this.checkFissure()
      const t=clamp(this.bt/this.getAttackRecovery(id),0,1)
      this.monster.animate(hit,dt,Math.min(1,(1-t)*5))
      if(t===1) {
        this.setWeakness()
        this.previous=id
        this.activeMove=undefined
        this.callout=''
        this.setBoss('approach')
      }
    }
  }
}
