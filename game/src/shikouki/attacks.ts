import { Vector3 } from 'three'
import type { Motion } from '../config'
import type { SoundCue } from '../battle-audio'
import { clamp, flatDistance, wrap, yawTo } from '../math'
import { crystal, damageScale, moves, phases, shikouki, type MoveId } from './config'

export interface Hazard {
  origin: Vector3
  angle: number
  shape: 'circle' | 'box' | 'fan'
  radius: number
  length: number
  width: number
  arc: number
  damage: number
  scale: DamageScale
  at: number
  end: number
  live: boolean
  hit: boolean
  pillar?: boolean
  shatter?: boolean
  beam?: boolean
  split?: boolean
  shock?: boolean
  rotate?: number
  cue?: SoundCue
  tracking?: number
  anchors?: readonly [Crystal,Crystal]
}
export interface Crystal { center: Vector3; hp: number; at: number; end: number }
export interface Shot { center: Vector3; angle: number; speed: number; damage: number; end: number; energy:boolean }
interface Action {
  id: MoveId | 'phase'
  age: number
  rate: number
  duration: number
  recovery: number
  events: { at: number; run: () => void }[]
  motion: Motion
  travel?: { from: Vector3; to: Vector3; start: number; end: number }
  chargeHit: boolean
}
type DamageScale=typeof damageScale[keyof typeof damageScale]

interface Ports {
  ground: (x: number, z: number) => number
  resolve: (point: Vector3) => void
  clear?: (x:number,z:number,r:number)=>boolean
  shotFraction?: (a:Vector3,b:Vector3)=>number
  edge?: (x:number,z:number)=>number
  damage: (damage: number, source: Vector3, knockdown: boolean, scale: DamageScale, foresight?:boolean, energy?:boolean) => boolean
  ring: (point: Vector3, size: number, color: number) => void
  sound: (cue: SoundCue, point: Vector3, intensity?: number) => void
}
type Rules={maxHp:number;tactical:boolean;ultimate:boolean;solo?:boolean;ultimatePillars?:boolean;berserkAt?:number;bonusRecovery?:number}
const tau = Math.PI * 2
const bodyRadius = .44
const offset = (p: Vector3, angle: number, d: number) => new Vector3(p.x+Math.sin(angle)*d,0,p.z+Math.cos(angle)*d)

export function overlaps(
  h: Pick<Hazard,'shape'|'origin'|'angle'|'radius'|'length'|'width'|'arc'>, p: Vector3, radius: number,
) {
  const x=p.x-h.origin.x, z=p.z-h.origin.z
  const distance=Math.hypot(x,z)
  if(h.shape==='circle') return distance<=h.radius+radius
  const forward=x*Math.sin(h.angle)+z*Math.cos(h.angle)
  const side=Math.abs(x*Math.cos(h.angle)-z*Math.sin(h.angle))
  if(h.shape==='box') return Math.hypot(forward-clamp(forward,0,h.length),Math.max(0,side-h.width))<=radius
  return distance<=radius || (distance<=h.radius+radius && Math.atan2(side,forward)<=h.arc+Math.asin(radius/distance))
}
const footprint = (origin:Vector3, shape:Hazard['shape'], extras:Partial<Hazard>={}) => ({
  origin,shape,angle:0,radius:0,length:0,width:0,arc:0,damage:0,scale:damageScale.melee,at:0,end:0,live:false,hit:false,...extras,
})

export class ShikoukiAttacks {
  time=0
  phase=0
  angle=0
  motion:Motion='idle'
  progress:number|undefined
  callout=''
  action?:Action
  recoveryUntil=.20
  ultimateUsed=false
  hazards:Hazard[]=[]
  crystals:Crystal[]=[]
  shots:Shot[]=[]
  private cooldowns:Partial<Record<MoveId,number>>={}
  private last?:MoveId
  private walkUntil=1.30
  private turnSide=1
  private readonly previous=new Vector3()
  private readonly observed=new Vector3()
  private readonly velocity=new Vector3()
  private readonly predicted=new Vector3()
  private observedPlayer=false
  private committed=false
  private orbit=0
  private retreat=0
  private stationary=0
  private readonly recent:MoveId[]=[]
  private readonly testPoint=new Vector3()
  private readonly rayEnd=new Vector3()
  private readonly rayStart=new Vector3()

  constructor(private readonly boss:Vector3, private readonly arenaRadius:number, private readonly ports:Ports,
    private readonly rules:Rules={maxHp:shikouki.hp,tactical:false,ultimate:true}) {}

  get airborne() { return this.motion==='shikoukiHover'||this.motion==='shikoukiTakeoff'||this.motion==='leap'||this.motion==='special' }
  get isRecovering() { return this.time < this.recoveryUntil }

  clear() {
    this.hazards=[]
    this.crystals=[]
    this.shots=[]
  }

  update(dt:number, player:Vector3, hp:number, interrupted:boolean, mayStart=true, committed=false) {
    this.time+=dt
    if(this.rules.tactical || this.rules.solo) {
      const alpha=Math.min(1,dt*12)
      if(this.observedPlayer) {
        this.velocity.x+=alpha*(clamp((player.x-this.observed.x)/dt,-11,11)-this.velocity.x)
        this.velocity.z+=alpha*(clamp((player.z-this.observed.z)/dt,-11,11)-this.velocity.z)
      }
      this.observed.copy(player)
      this.observedPlayer=true
      this.committed=committed
      if(this.rules.solo){
        const aim=yawTo(this.boss,player), lateral=this.velocity.x*Math.cos(aim)-this.velocity.z*Math.sin(aim)
        const radial=this.velocity.x*Math.sin(aim)+this.velocity.z*Math.cos(aim)
        this.orbit+=(lateral-this.orbit)*Math.min(1,dt*1.0)
        this.retreat+=(Math.max(0,radial)-this.retreat)*Math.min(1,dt*1.35)
        this.stationary=clamp(this.stationary+(this.velocity.lengthSq()<.64?dt:-dt*2.5),0,1.8)
      }
    }
    if(this.action) this.advance(dt,player)
    else if(!interrupted && !this.isRecovering) {
      if(!mayStart || this.time<this.walkUntil) this.walk(dt,player)
      else this.choose(dt,player,hp)
    }

    for(const h of this.hazards.slice()) this.updateHazard(h,dt,player)
    this.hazards=this.hazards.filter(h=>this.time<h.end)
    this.crystals=this.crystals.filter(c=>this.time<c.end)
    for(const c of this.crystals) {
      if(flatDistance(c.center,player)<=1.32) this.ports.damage(7*phases[this.phase].power,c.center,false,damageScale.crystal)
    }
    for(const s of this.shots) {
      const length=s.speed*dt
      if(overlaps(footprint(s.center,'box',{ angle:s.angle,length,width:.24 }),player,bodyRadius)
        && this.ports.damage(s.damage,s.center,false,damageScale.crystal,undefined,s.energy)) s.end=this.time
      s.center.x+=Math.sin(s.angle)*length
      s.center.z+=Math.cos(s.angle)*length
      s.center.y=this.ports.ground(s.center.x,s.center.z)+.68
    }
    this.shots=this.shots.filter(s=>this.time<s.end && Math.hypot(s.center.x,s.center.z)<=this.arenaRadius+1)
  }

  private choose(dt:number, player:Vector3, hp:number) {
    const next=hp<=this.rules.maxHp*(this.rules.berserkAt??phases[2].threshold) ? 2 : hp<=this.rules.maxHp*phases[1].threshold ? 1 : 0
    if(next>this.phase) {
      this.phase=next
      this.callout=next===1?'怒り · 翼が展開する':this.rules.ultimate?'暴走 · 紫煌天獄に備えろ':'暴走 · 照準強化'
      this.action={ id:'phase',motion:next===1?'enrage':'shikoukiBerserk',age:0,rate:1,duration:2,recovery:.35,events:[],chargeHit:false }
      this.motion=this.action.motion; this.progress=0
      this.ports.ring(this.boss,4.5,0xa764e4)
      this.ports.sound('beam-charge',this.boss,.86)
      return
    }
    if(this.phase===2 && this.rules.ultimate && !this.ultimateUsed) { this.begin('ultimate',player); return }
    const range=flatDistance(this.boss,player)
    const ready=(id:MoveId)=>id!==this.last && (this.cooldowns[id]??0)<=this.time
    const choices:[MoveId,number][]=range<=5.1
      ? [['slash_horizontal',5],['leg_pierce',4],['wing_spin',this.phase?4:2]]
      : [['charge',range<18?4:0],['wing_barrage',this.phase?4:2],['dive',this.phase?2:0]]
    if(range<=17) choices.push(['crystal_summon',this.crystals.length<4?3:0])
    if(range<=20) choices.push(['beam',this.crystals.length?4:2])
    if(this.rules.solo){
      if(range>3.5&&range<15&&!choices.some(([id])=>id==='wing_barrage')) choices.push(['wing_barrage',2.5])
      if(range>3.9&&range<8) choices.push(['leg_pierce',2.3])
      if(range>3.5&&range<17&&ready('crystal_link')&&this.crystalLink(player)) choices.push(['crystal_link',8.0])
    }
    const options=choices.filter(([id,weight])=>weight>0 && ready(id))
    if(this.rules.solo){
      if(this.hazards.some(h=>h.damage>0&&h.end>this.time+.42)) {this.walk(dt,player);return}
      const aim=yawTo(this.boss,player)
      const edge=this.ports.edge?.(player.x,player.z)??this.arenaRadius-Math.hypot(player.x,player.z)
      const orbit=Math.abs(this.orbit), retreat=this.retreat
      const still=Math.min(this.stationary,.95)
      const priority:Partial<Record<MoveId,number>>={
        slash_horizontal:range<4.4?orbit*.74:0,
        leg_pierce:still*3.0+orbit*.58,
        wing_spin:range<3.35?4.3:0,
        charge:retreat*1.12-orbit*.56,
        wing_barrage:orbit*1.66+Math.min(retreat,1.2),
        beam:still*3.8+(this.crystals.some(c=>flatDistance(c.center,player)<5)?3.2:0),
        crystal_summon:(this.crystals.length===0?4.1:0)+(this.recent[0]==='charge'?2.15:0),
        crystal_link:(this.recent[0]==='crystal_summon'?4.5:0)+orbit*.55,
        dive:still*2.25+Math.min(retreat,2)*.55,
      }
      let best:MoveId|undefined, high=-Infinity
      for(const [id,weight] of options) {
        if(id==='charge'&&(edge<2.8||!this.chargePath(aim,range))) continue
        if(edge<2.4&&(id==='dive'||id==='crystal_summon'))continue
        const recent=this.recent.indexOf(id)
        const score=weight+(priority[id]??0)+(recent>=0?-(3-recent)*1.12:0)+Math.random()*1.8
        if(score>high){high=score;best=id}
      }
      if(best)this.begin(best,player)
      else this.walk(dt,player)
      return
    }
    if(this.rules.tactical) {
      const angle=yawTo(this.boss,player)
      const lateral=Math.abs(this.velocity.x*Math.cos(angle)-this.velocity.z*Math.sin(angle))
      const retreat=this.velocity.x*Math.sin(angle)+this.velocity.z*Math.cos(angle)
      const edge=this.arenaRadius-Math.hypot(player.x,player.z)
      const priority:Partial<Record<MoveId,number>>={
        slash_horizontal:lateral*1.25,
        leg_pierce:this.committed?8:2,
        wing_spin:range<3.3?7:1,
        charge:Math.max(0,retreat)*.55,
        wing_barrage:lateral*.95,
        crystal_summon:edge<4?5:2,
        beam:(this.committed?8:0)+(edge<5?4:0)+2,
        dive:this.committed?4:0,
      }
      let best:MoveId|undefined
      let high=-Infinity
      for(const [id,weight] of options) {
        const score=weight+(priority[id]??0)+Math.random()*2.4
        if(score>high) { best=id; high=score }
      }
      if(best) { this.begin(best,player); return }
    }
    let roll=Math.random()*options.reduce((sum,[,weight])=>sum+weight,0)
    for(const [id,weight] of options) {
      roll-=weight
      if(roll<0) { this.begin(id,player); return }
    }
    this.walk(dt,player)
  }

  private walk(dt:number, player:Vector3) {
    const range=flatDistance(this.boss,player)
    const approach=range>3.1
    const toward=yawTo(this.boss,player)
    // Keep stepping around the player once inside melee range.
    const reading=this.rules.solo&&range>4.0&&range<11&&Math.abs(this.orbit)>1.1?Math.sign(this.orbit)*-.34:0
    const startHeading=approach?toward+reading:toward+this.turnSide*(range<2.55?1.86:1.45)
    let heading=startHeading
    if(this.rules.solo && this.ports.clear && !this.ports.clear(this.boss.x+Math.sin(heading)*1.55,this.boss.z+Math.cos(heading)*1.55,1.15)){
      const candidate=[heading+this.turnSide*.78,heading-this.turnSide*.78,Math.atan2(-this.boss.x,-this.boss.z)]
        .find(a=>this.ports.clear!(this.boss.x+Math.sin(a)*1.45,this.boss.z+Math.cos(a)*1.45,1.15))
      if(candidate!==undefined)heading=candidate
    }
    const pace=shikouki.speed*phases[this.phase].move*(approach?1:.74)
    this.previous.copy(this.boss)
    this.boss.x+=Math.sin(heading)*pace*dt
    this.boss.z+=Math.cos(heading)*pace*dt
    this.ports.resolve(this.boss)
    this.callout=''
    this.progress=undefined
    const moved=flatDistance(this.previous,this.boss)>.001
    this.motion=moved?'walk':'idle'
    if(moved) this.angle=yawTo(this.previous,this.boss)
  }

  private begin(id:MoveId, player:Vector3) {
    const m=moves[id], tuning=phases[this.phase], rate=id==='ultimate'||id==='crystal_link'?1:tuning.speed
    const origin=this.boss.clone()
    const target=player.clone()
    if(this.rules.tactical) target.addScaledVector(this.velocity,id==='crystal_summon'?.40:.18)
    else if(this.rules.solo){
      const lead=id==='crystal_summon'?.30:id==='wing_barrage'?.24:id==='charge'?.17:.10
      target.x+=clamp(this.velocity.x*lead,-1.55,1.55)
      target.z+=clamp(this.velocity.z*lead,-1.55,1.55)
    }
    const aim=yawTo(origin,target)
    this.angle=aim
    const action:Action={ id,age:0,rate,duration:m.clip,recovery:m.recovery*tuning.recovery+(this.rules.bonusRecovery??0),events:[],motion:m.motion,chargeHit:false }
    this.action=action
    this.motion=m.motion; this.progress=0
    this.last=id; this.cooldowns[id]=this.time+m.cooldown
    if(this.rules.solo){this.recent.unshift(id);this.recent.length=Math.min(3,this.recent.length)}
    this.callout=m.label
    const event=(at:number,run:()=>void)=>action.events.push({at,run})
    const warn=(when:number,hit:number,h:Hazard,life=.15)=>event(when,()=>this.addHazard(h,
      this.rules.solo&&id!=='ultimate'&&id!=='charge' ? Math.max(h.beam?.66:.49,(hit-when)/rate) : (hit-when)/rate,life))
    const ring=(p:Vector3,radius:number,damage:number,extra:Partial<Hazard>={})=>footprint(p,'circle',{radius,damage,...extra})
    const line=(length:number,width:number,damage:number,extra:Partial<Hazard>={})=>footprint(origin,'box',{angle:aim,length,width,damage,...extra})

    switch(id) {
      case 'slash_horizontal':
        warn(0,.72,footprint(origin,'fan',{angle:aim,radius:4.6,arc:1.12,tracking:0,damage:16,shatter:true,cue:'metal-swipe'}))
        break
      case 'leg_pierce':
        for(let i=0;i<3;i++) {
          const hit=(this.rules.solo?.77:.78)+i*(this.rules.solo?.58:.53)
          const order=this.rules.solo ? [0,-.29,.26].map(a=>a*(Math.sign(this.orbit)||1)) : [-.18,0,.18]
          const angle=aim+order[i]
          const length=this.rules.solo?this.beamLength(origin,angle,i===2?6.65:5.65):5.35
          warn(hit-.65,hit,line(length,this.rules.solo?.55:.63,12,{angle,tracking:this.rules.solo?undefined:order[i],cue:'metal-swipe'}))
        }
        break
      case 'wing_spin':
        warn(0,.89,ring(origin,4.65,17,{shatter:true,cue:'beast-spin'}),.20)
        break
      case 'charge': {
        let travel=Math.min(12.5,Math.max(4,flatDistance(origin,target)+1))
        if(this.rules.solo&&this.ports.clear) for(let d=.5;d<travel;d+=.45){
          if(!this.ports.clear(origin.x+Math.sin(aim)*d,origin.z+Math.cos(aim)*d,1.32)){travel=d-.45;break}
        }
        const end=offset(origin,aim,travel)
        this.ports.resolve(end)
        const length=flatDistance(origin,end), travelAim=yawTo(origin,end)
        warn(0,.65,line(length+1.2,1.45,0,{angle:travelAim,cue:'beast-rush'}))
        this.angle=travelAim
        action.travel={from:origin,to:end,start:.65,end:1.50}
        break
      }
      case 'wing_barrage': {
        const sign=Math.sign(this.orbit)||1
        const gaps=[.27,-.02,-.25].map(x=>aim+sign*x)
        const muzzle=offset(origin,aim,1.5)
        muzzle.y=this.ports.ground(muzzle.x,muzzle.z)
        warn(0,.77,footprint(origin,'fan',{angle:aim,radius:15,arc:.755}))
        for(let wave=0;wave<3;wave++) event(.77+wave*.43,()=>{
          const count=tuning.bullets/3
          this.ports.sound('feather-volley',origin,.83)
          for(let i=0;i<count;i++) {
            const heading=aim+(i/(count-1)-.5)*1.35+(wave-1)*.08
            const gap=gaps[wave]
            if(this.rules.solo&&Math.abs(wrap(heading-gap))<.23)continue
            this.fire(muzzle,heading,this.rules.solo?13.1:10.8,10)
          }
        })
        break
      }
      case 'crystal_summon':
        const placed:Vector3[]=[]
        for(let i=0;i<5;i++) {
          const initial=this.crystalPoint(target,i,2.75+(i%2)*1.45,1.4)
          const center=this.rules.solo?this.crystalSpot(initial,placed,player):initial
          if(!center)continue
          placed.push(center)
          warn(.12+i*.07,1.12+i*.07,ring(center,.96,12,{pillar:true,scale:damageScale.crystal}))
        }
        break
      case 'crystal_link': {
        const route=this.crystalLink(player)
        if(!this.rules.solo||!route){action.duration=.20;action.recovery=.45;break}
        warn(0,1.03,route,.32)
        this.ports.ring(route.anchors![0].center,1.32,0xbb69ff)
        this.ports.ring(route.anchors![1].center,1.32,0xbb69ff)
        this.ports.sound('beam-charge',route.origin,.8)
        this.callout='晶脈遮断 · 結晶を壊すか射線の横へ'
        break
      }
      case 'beam': {
        this.ports.sound('beam-charge',origin)
        const c=this.crystals.filter(c=>flatDistance(c.center,origin)<20 && flatDistance(c.center,origin)>2)
          .sort((a,b)=>flatDistance(a.center,target)-flatDistance(b.center,target))[0]
        const link=c && flatDistance(c.center,target)<8 && (!this.rules.tactical ||
          Math.abs(wrap(yawTo(origin,c.center)-aim))<.17)
        if(link) this.angle=yawTo(origin,c.center)
        const preview=this.rules.solo ? this.beamLength(origin,this.angle,29) : 29
        warn(0,1.23,line(preview,this.rules.solo?.71:.65,22,{angle:this.angle,tracking:link||this.rules.solo?undefined:0,beam:true,split:true,scale:damageScale.heavy,cue:'beam-release'}),.55/rate)
        break
      }
      case 'dive': {
        event(1.3,()=>{ action.motion='shikoukiHover' })
        event(2.2,()=>{ action.motion='leap' })
        this.ports.resolve(target)
        warn(1.3,3.6,ring(target,4.65,21,{shock:true,scale:damageScale.heavy,cue:'earth-slam'}),.24)
        action.travel={from:origin,to:target,start:2.2,end:3.6}
        break
      }
      case 'ultimate': {
        this.ultimateUsed=true
        this.ports.ring(origin,4.5,0xad69e2)
        this.ports.sound('summon',origin,.86)
        let landing=target
        if(this.rules.ultimatePillars!==false) {
          for(let i=0;i<48;i++) {
            const center=this.crystalPoint(new Vector3(),i,3+Math.sqrt(i)*2.62,1.25)
            warn(2+i/20,2.65+i/20,ring(center,.91,10,{pillar:true,scale:damageScale.crystal}))
          }
        } else {
          this.crystals=[]
          this.shots=this.shots.filter(shot=>shot.energy)
        }
        for(let i=0;i<2;i++) warn(4.12,5,line(47,.57,16,{angle:aim+i*Math.PI,beam:true,rotate:.91,scale:damageScale.heavy,cue:'beam-release'}),2.9)
        for(let wave=0;wave<3;wave++) event(5+wave,()=>{
          this.ports.sound('feather-volley',origin)
          for(let n=0;n<24;n++) this.fire(origin,n*tau/24+wave*.14,11.7,9)
        })
        event(8,()=>{
          landing=player.clone(); this.ports.resolve(landing)
          this.callout='紫煌天獄 · 着地点から離れろ'
          this.addHazard(ring(landing,7.1,28,{shock:true,scale:damageScale.ultimateImpact,cue:'emperor-impact'}),2,.30)
        })
        event(8.6,()=>{
          action.motion='leap'
          action.travel={from:origin,to:landing,start:8.6,end:10}
          this.angle=yawTo(origin,landing)
        })
        event(10,()=>{
          this.callout='着地ダウン · 反撃の隙'
          for(const c of this.crystals.slice()) this.breakCrystal(c,true)
          action.motion='fall'
        })
        break
      }
    }
    action.events.sort((a,b)=>a.at-b.at)
    this.runEvents(action)
  }

  private runEvents(action:Action) {
    while(action.events.length && action.events[0].at<=action.age+1e-6) {
      action.events.shift()!.run()
    }
  }

  private advance(dt:number, player:Vector3) {
    const a=this.action!
    a.age=Math.min(a.duration,a.age+dt*a.rate)
    this.runEvents(a)
    if(a.travel && a.age>=a.travel.start && a.age<=a.travel.end+dt*a.rate) {
      const travel=a.travel
      this.previous.copy(this.boss)
      this.boss.lerpVectors(travel.from,travel.to,clamp((a.age-travel.start)/(travel.end-travel.start),0,1))
      this.ports.resolve(this.boss)
      if(a.id==='charge' && !a.chargeHit && (!this.rules.tactical || flatDistance(this.previous,this.boss)>.001) && overlaps(footprint(this.previous,'box',{
        angle:yawTo(this.previous,this.boss),length:flatDistance(this.previous,this.boss),width:1.45,
      }),player,bodyRadius)) a.chargeHit=this.ports.damage(22*phases[this.phase].power,this.boss,true,damageScale.heavy)
    }
    this.motion=a.motion
    this.progress=this.poseProgress(a)
    if(a.age>=a.duration-1e-6) {
      this.action=undefined
      this.recoveryUntil=this.time+a.recovery
      this.walkUntil=this.recoveryUntil
      if(a.id!=='phase') {
        this.walkUntil+=.65
        this.turnSide*=-1
      }
      if(a.id==='ultimate') { this.motion='fall'; this.progress=1 }
      else { this.motion='idle'; this.progress=undefined; this.callout='攻撃後の隙' }
    }
  }

  private poseProgress(a:Action) {
    if(a.id==='dive') {
      if(a.motion==='shikoukiTakeoff') return a.age/1.3
      if(a.motion==='shikoukiHover') return (a.age-1.3)/2
      return (a.age-2.2)/1.4
    }
    if(a.id==='ultimate') {
      if(a.motion==='leap') return (a.age-8.6)/1.4
      if(a.motion==='fall') return (a.age-10)/1.5
    }
    return a.age/a.duration
  }

  private addHazard(h:Hazard, warning:number, life:number) {
    const at=this.time+warning
    this.hazards.push({...h,at,end:at+life,damage:h.damage*phases[this.phase].power})
  }

  private updateHazard(h:Hazard, dt:number, player:Vector3) {
    if(h.anchors?.some(c=>!this.crystals.includes(c)||c.end<=this.time)){
      h.end=this.time
      return
    }
    if(this.rules.tactical && h.tracking!==undefined && h.at-this.time>.33) {
      this.predicted.copy(player).addScaledVector(this.velocity,h.beam?.16:.11)
      const target=yawTo(h.origin,this.predicted)
      h.angle+=clamp(wrap(target+h.tracking-h.angle),-dt*5,dt*5)
      this.angle=h.angle-h.tracking
    }
    if(this.time+1e-6<h.at || this.time>=h.end) return
    if(!h.live) {
      h.live=true
      if(h.cue) this.ports.sound(h.cue,h.origin)
      if(h.pillar) {
        this.ports.sound('crystal',h.origin,.72)
        if(this.crystals.length>=crystal.limit) this.crystals.shift()
        this.crystals.push({center:h.origin,hp:crystal.hp,at:this.time,end:this.time+crystal.life})
      }
      if(h.shatter) for(const c of this.crystals.slice()) {
        if(overlaps(h,c.center,.48)) this.breakCrystal(c,true)
      }
      if(h.split) {
        const c=this.crystals.filter(c=>overlaps(h,c.center,.52))
          .sort((a,b)=>flatDistance(h.origin,a.center)-flatDistance(h.origin,b.center))[0]
        if(c) {
          for(const turn of [-.57,.57]){
            const angle=h.angle+turn,length=this.rules.solo?this.beamLength(c.center,angle,16):16
            if(length<1.4)continue
            const ray=footprint(c.center,'box',{angle,length,width:.45,damage:13,beam:true,scale:damageScale.heavy,cue:'beam-release'})
            if(!this.rules.solo||this.dryExit(player,ray,2.8))this.addHazard(ray,this.rules.solo?.66:.38,.47)
          }
          this.callout='結晶共鳴 · 光線が分岐'
          this.ports.ring(c.center,2.2,0xba6dff)
        }
      }
      if(h.shock) this.ports.ring(h.origin,h.radius,0xe883fa)
    } else if(h.rotate) h.angle+=h.rotate*dt
    if(h.hit || !h.damage || !overlaps(h,player,bodyRadius)) return
    h.hit=this.ports.damage(h.damage,h.origin,!!h.shock,h.scale,!h.beam && this.action?.id!=='ultimate')
  }

  private chargePath(yaw:number,distance:number) {
    for(let dist=1.4;dist<Math.min(12.5,distance+1);dist+=.62)
      if(this.ports.clear && !this.ports.clear(this.boss.x+Math.sin(yaw)*dist,this.boss.z+Math.cos(yaw)*dist,1.25)) return false
    return true
  }

  private beamLength(origin:Vector3,yaw:number,range:number){
    if(!this.rules.solo)return range
    this.rayStart.copy(origin);this.rayStart.y=this.ports.ground(origin.x,origin.z)+.73
    const dx=Math.sin(yaw),dz=Math.cos(yaw)
    this.rayEnd.copy(this.rayStart);this.rayEnd.x+=dx*range;this.rayEnd.z+=dz*range
    let length=(this.ports.shotFraction?.(this.rayStart,this.rayEnd)??1)*range
    if(this.ports.edge) for(let d=.30;d<length;d+=.30)
      if(this.ports.edge(origin.x+dx*d,origin.z+dz*d)<.09){length=d;break}
    return length
  }

  private dryExit(player:Vector3,h:Hazard,reach:number){
    const clear=(p:Vector3)=>!overlaps(h,p,.48)&&!this.crystals.some(c=>flatDistance(c.center,p)<1.78)
    if(clear(player))return true
    for(let i=0;i<16;i++){
      const a=i*tau/16
      for(let d=.27;d<=reach;d+=.27){
        const p=this.testPoint.set(player.x+Math.sin(a)*d,0,player.z+Math.cos(a)*d)
        if(this.ports.clear&&!this.ports.clear(p.x,p.z,.46)||flatDistance(this.boss,p)<1.75) break
        if(clear(p))return true
      }
    }
    return false
  }

  private crystalSpot(origin:Vector3, placed:readonly Vector3[],player:Vector3){
    for(let i=0;i<7;i++){
      const p=i===0?origin:offset(origin,i*2.399963,.42+i*.17)
      if(this.ports.clear&&!this.ports.clear(p.x,p.z,1.22)||flatDistance(p,player)<1.8||
        placed.some(c=>flatDistance(c,p)<2.10)||this.crystals.some(c=>flatDistance(c.center,p)<2.1))continue
      p.y=this.ports.ground(p.x,p.z)
      return p
    }
    return undefined
  }

  private crystalLink(player:Vector3) {
    const list=this.crystals.filter(c=>c.end-this.time>1.5)
    let best:Hazard|undefined, score=-Infinity
    for(let i=0;i<list.length;i++) for(let j=i+1;j<list.length;j++){
      const a=list[i],b=list[j], origin=a.center,length=flatDistance(a.center,b.center)
      if(length<4.2||length>12.5)continue
      const angle=yawTo(a.center,b.center),anchored=this.beamLength(a.center,angle,length)
      if(anchored<length-.20)continue
      const h=footprint(origin,'box',{angle,length,width:.58,damage:15,scale:damageScale.heavy,
        beam:true,anchors:[a,b],cue:'beam-release'})
      if(!this.dryExit(player,h,3.0))continue
      const dx=player.x-origin.x,dz=player.z-origin.z
      const along=dx*Math.sin(angle)+dz*Math.cos(angle),side=Math.abs(dx*Math.cos(angle)-dz*Math.sin(angle))
      const separation=Math.hypot(along-clamp(along,0,length),side)
      if(separation>3.1)continue
      const priority=4.25-separation+length*.095
      if(priority>score){best=h;score=priority}
    }
    return best
  }

  private crystalPoint(center:Vector3, i:number, radius:number, margin:number) {
    const p=offset(center,i*2.399963,radius)
    const factor=Math.min(1,(this.arenaRadius-margin)/(Math.hypot(p.x,p.z)||1))
    p.multiplyScalar(factor)
    p.y=this.ports.ground(p.x,p.z)
    return p
  }

  breakCrystal(c:Crystal, explode:boolean) {
    this.crystals=this.crystals.filter(item=>item!==c)
    if(explode) this.addHazard(footprint(c.center,'circle',{radius:1.55,damage:9,scale:damageScale.crystal,cue:'crystal-burst'}),.38,.16)
    else this.ports.ring(c.center,1.7,0xc574ff)
  }

  private fire(from:Vector3, angle:number, speed:number, damage:number) {
    const center=from.clone()
    center.y=this.ports.ground(center.x,center.z)+.68
    this.shots.push({center,angle,speed,damage:damage*phases[this.phase].power,end:this.time+4.5,
      energy:this.rules.ultimatePillars===false && this.action?.id==='ultimate'})
  }
}
