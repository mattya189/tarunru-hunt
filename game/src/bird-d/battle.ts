import { Vector3 } from 'three'
import { Battle } from '../battle'
import { clamp, flatDistance as dist, forward, smooth, wrap, yawTo } from '../math'
import { Brain } from './brain'
import { moves, type Move } from './config'
import type { Cast } from './cast'
import { calls } from './sound'
import { BirdRig } from './rig'
import { BirdEffects } from './visuals'

const violet=0xc278ff
export class BirdBattle extends Battle {
  readonly visuals=new BirdEffects()
  private rig=new BirdRig(this.monster)
  private brain=new Brain()
  private cast?:Cast
  private gauge=0
  private awakeUntil=0
  private readyAt=0
  private hpUsed=false
  private ultimate=false
  private gaugeAt=0
  private slowUntil=0
  private next=1.15
  private lastHit=-10
  private staggerAt=-10
  private beamAt=-10
  private recent=0
  private wounds=0
  private pulse=0
  private limits=new Float32Array(7)
  private flightDir=new Vector3()
  private point=new Vector3()
  private walk=0
  private turn=0
  private died=false
  private consuming=false
  override get bossResource(){return this.gauge}
  override get statusNotice(){
    if(this.outcome)return ''
    return [this.awakeUntil?'遠獄解放 '+Math.ceil(this.awakeUntil-this.elapsed)+'秒':'',
      this.elapsed<this.slowUntil?'黒羽拘束':''].filter(Boolean).join(' · ')
  }
  protected override get movementPenalty(){return this.elapsed<this.slowUntil?.75:1}
  protected override canInterruptBoss(){return false}
  override reset(){
    super.reset()
    this.brain=new Brain()
    this.cast=undefined
    this.hpUsed=this.ultimate=this.died=this.consuming=false
    this.gauge=this.gaugeAt=this.awakeUntil=this.readyAt=this.slowUntil=this.recent=this.wounds=this.pulse=this.walk=this.turn=0
    this.lastHit=this.staggerAt=this.beamAt=-10
    this.next=1.15
    this.monster.setFlightOffset(0)
    this.rig?.pose(0,0,undefined,0,0,0,0,0)
    this.visuals?.clear()
  }
  override setSceneModelsVisible(visible:boolean){
    super.setSceneModelsVisible(visible)
    this.visuals.root.visible=visible&&!this.outcome
  }
  override update(...args:Parameters<Battle['update']>){
    super.update(...args)
    if(this.outcome)this.visuals.root.visible=false
  }
  protected override animateBossDefeat(dt:number){
    if(!this.died){this.died=true;this.fx.sound(calls.defeat,this.m);this.fx.sound(calls.fall,this.m,.72);this.fx.burst(this.m,violet,true)}
    this.rig.pose(dt,this.elapsed+this.outcomeTime,undefined,0,0,0,0,0,smooth(this.outcomeTime/1.45))
  }
  protected override onBossHit(_magic:boolean,damage:number){
    this.lastHit=this.elapsed
    this.wounds=Math.min(3,this.wounds+damage/100)
    if(damage>=115)this.staggerAt=this.elapsed
  }
  // Intercept confirmed hits only. The existing shot solver still owns accuracy, crits and terrain.
  protected override finalBossDamage(_part:Battle['monster']['parts'][number],damage:number){
    return this.consuming && damage>0?Math.max(1,Math.round(damage*.1)):damage
  }
  protected override applyMonsterHit(...args:Parameters<Battle['applyMonsterHit']>){
    const [,damage,name,,,,periodic,ranged]=args
    if(!ranged)return super.applyMonsterHit(...args)
    const c=this.cast,t=this.elapsed,d=dist(this.p,this.m)
    this.recent=Math.min(5,this.recent+(periodic?.35:damage>=90?2:1))
    if(name==='眼鏡光線')this.beamAt=t
    const inStance=c && c.time>=c.wind && c.time<c.wind+moves[c.id].active
    if(inStance && c.id==='reflect'&&!periodic && name!=='眼鏡光線'){
      if(!c.counter){
        c.counter={from:this.m.clone(),yaw:yawTo(this.m,this.brain.seen?.p??this.p),at:c.time+.38}
        c.active=Math.max(c.active,c.counter.at-c.wind+.6)
        this.clipShots(c,c.counter.yaw,0,24)
        this.gain(10)
        this.fx.sound(calls.reflect,this.m)
        this.fx.ring(this.m,.2,4,.38,0xf6beff)
        this.callout='反射弾'
      }
      return 0
    }
    if(inStance && c.id==='absorb'){
      if(!c.charged){
        c.charged=true;this.gain(12)
        this.fx.sound(calls.absorb,this.m)
        this.fx.burst(this.monster.parts[0].center,violet,false)
      }
      this.consuming=true
      try{return super.applyMonsterHit(...args)}finally{this.consuming=false}
    }else if(d>=8&&t+1e-8>=this.gaugeAt){
      this.gain(d>=12?6:4);this.gaugeAt=t+.4
    }
    return super.applyMonsterHit(...args)
  }
  private gain(n:number){this.gauge=Math.min(100,this.gauge+n)}
  private awaken(dt:number){
    const t=this.elapsed,hp=this.bossHp/this.monster.data.hp
    if(this.awakeUntil && t>=this.awakeUntil){
      this.awakeUntil=this.gauge=0;this.readyAt=t+25
    }
    if(!this.awakeUntil && t>=this.readyAt && (this.gauge>=100||hp<=.30&&!this.hpUsed)){
      if(hp<=.30)this.hpUsed=true
      this.ultimate=false;this.awakeUntil=t+15
      this.fx.sound(calls.awaken,this.m)
      this.fx.ring(this.m,.2,6,.65,violet);this.fx.burst(this.m,violet,true,1.6)
    }
    if(dist(this.p,this.m)<=4)this.gauge=Math.max(0,this.gauge-5*dt)
  }
  private observe(){
    const time=this.elapsed
    if(time<this.brain.nextSample)return
    const charging=this.playerState==='charge'||this.playerState==='cast'
    const casting=charging&&this.playerStateTime>=.28
    const beam=time-this.beamAt<3||this.pursued.naganotama&&charging
    const shooter=!!this.pursued.flare||this.pursued.sniper||this.pursued.naganotama||!!this.pursued.prankster
    const firing=shooter&&(['swing','cast','trick','tamaArt'].includes(this.playerState)||casting)
    const edge=this.arena.blocksGround(this.p.x,this.p.z,3.5)
    this.brain.sample({time,p:this.p.clone(),velocity:new Vector3(),casting,beam,edge,
      ...this.rangedObjects(this.m,12),guard:this.guarding,rolling:this.playerRolling,
      ranged:this.recent+Number(firing),hurt:this.wounds})
    this.recent*=.97;this.wounds*=.95
  }
  private clipShots(c:Cast,yaw:number,count:number,range:number){
    for(let i=-count;i<=count;i++)c.ranges[i+3]=this.path(yaw+i*.17,range,.06)
  }
  private path(yaw:number,length:number,radius:number){
    const dx=Math.sin(yaw),dz=Math.cos(yaw)
    for(let s=.25;s<=length+.249;s+=.25){
      const d=Math.min(s,length)
      if(this.arena.blocksGround(this.m.x+dx*d,this.m.z+dz*d,radius))return s-.25
    }
    return length
  }
  private begin(id:Move){
    if(this.cast || (this.brain.ready[id]??0)>this.elapsed || id==='ruin'&&(!this.awakeUntil||this.ultimate))return false
    const spec=moves[id],boost=this.awakeUntil?1.2:1
    const target=this.brain.predict(id==='dive'?.53:id==='mark'?.36:id==='claw'?.08:.25)
    this.arena.resolve(target,this.bossGroundRadius)
    const yaw=yawTo(this.m,target)
    const limit=id==='rush'?28:id==='hunt'?25:id==='echo'?16:id==='triple'?3.2:0
    const length=this.path(yaw,Math.min(limit,Math.max(0,dist(this.m,target)-(id==='triple'?1.65:id==='echo'?-1.8:.7))),this.bossGroundRadius)
    if((id==='rush'||id==='hunt')&&length<1)return false
    const travel=id==='rush'||id==='hunt'?Math.max(.15,length/((id==='rush'?32:44)*(this.awakeUntil?1.25:1))):spec.active/boost
    // Stance, marker and ultimate tells stay readable even during awakening.
    const wind=id==='ruin'||id==='mark'?spec.wind:spec.wind/boost
    const active=id==='reflect'||id==='absorb'||id==='ruin'?spec.active:id==='echo'?travel+.65:travel
    this.cast={id,origin:this.m.clone(),target,yaw,length,wind,active,travel,time:0,hits:0,events:0,charged:false,ranges:this.limits}
    if(id==='fan'||id==='bind')this.clipShots(this.cast,yaw,id==='fan'?3:0,id==='fan'?24:20)
    this.brain.start(id,this.elapsed)
    if(id==='ruin')this.ultimate=true
    this.callout=spec.label
    this.setBoss(wind?'windup':'attack')
    this.fx.sound(id==='absorb'?calls.absorb:id==='mark'||id==='ruin'?calls.mark:calls.flap,this.m,.75)
    return true
  }
  private decide(dt:number){
    const o=this.brain.seen
    if(!o)return
    const d=dist(this.m,o.p),aim=yawTo(this.m,o.p)
    if(this.elapsed>=this.next){
      const clear=this.path(aim,Math.max(0,d-1),.65)>=d-1
      const id=this.brain.choose(this.m,this.elapsed,!!this.awakeUntil,this.ultimate,
        this.bossHp/this.monster.data.hp,this.gauge,clear)
      if(id && this.begin(id))return
      this.next=this.elapsed+.16
    }
    this.turn=clamp(wrap(aim-this.bossYaw),-1,1)
    this.bossYaw+=this.turn*Math.min(1,dt*8)
    const flank=o.beam||o.ranged>1||o.bomb
    if(d>3.3||flank){
      const yaw=aim+(flank?(d<6?2.35:1.05):0)
      const angle=this.path(yaw,1.4,1)<1.4?yaw-1.35:yaw
      this.walk=flank?1:clamp((d-2.1)*.2,.32,1)
      this.moveEntity(this.m,forward(angle,this.flightDir),dt*this.monster.data.speed*this.walk*(this.awakeUntil?1.25:1),this.bossGroundRadius,this.p,.44)
      this.setBoss('approach')
    }else this.setBoss('idle')
  }
  private impact(p:Vector3,radius:number,heavy=false){
    this.fx.ring(p,.18,radius,.33,violet,.78)
    this.fx.burst(p,violet,heavy,heavy?1.7:.67)
    if(heavy){this.fx.sound(calls.blast,p);this.fx.shake=Math.max(this.fx.shake,.24)}
  }
  private contactHit(c:Cast,index:number,source:Vector3){
    if(c.hits&(1<<index))return
    c.hits|=1<<index
    const light=c.id==='triple'&&index<2
    const result=this.resolvePlayerDamage({damage:moves[c.id].damage[index],fixedImpact:true,
      lightReaction:light?{immunity:.13,stun:.09}:undefined,knockdown:c.id==='ruin'&&index===3},source,1)
    if(result==='hit'&&c.id==='bind')this.slowUntil=this.elapsed+3
  }
  private segment(a:Vector3,yaw:number,lo:number,hi:number,r:number){
    const x=this.p.x-a.x,z=this.p.z-a.z,dx=Math.sin(yaw),dz=Math.cos(yaw)
    const along=clamp(x*dx+z*dz,lo,hi)
    return (x-dx*along)**2+(z-dz*along)**2<=r*r
  }
  private advance(c:Cast,dt:number){
    const {id,origin,yaw,target,travel,length}=c
    const t=c.time-c.wind,prev=t-dt,u=clamp(t/travel,0,1)
    if(t<0){
      this.bossYaw+=wrap(yaw-this.bossYaw)*Math.min(1,dt*22)
      return
    }
    this.bossYaw=yaw
    if(prev<0){
      this.setBoss('attack')
      this.fx.sound(id==='rush'||id==='hunt'||id==='echo'?calls.dash:id==='triple'||id==='claw'?calls.claw:calls.flap,this.m)
    }
    const d=dist(this.p,this.m)
    if(id==='absorb')return
    if(id==='reflect'||id==='fan'||id==='bind'){
      const shot=c.counter
      if(id==='reflect'&&!shot)return
      const age=shot?c.time-shot.at:t
      if(age<0)return
      const range=id==='bind'?20:24,speed=range/(shot?.6:travel)
      for(let i=id==='fan'?-3:0;i<=(id==='fan'?3:0);i++){
        const a=(shot?.yaw??yaw)+i*.17
        const start=Math.max(0,age-dt)*speed,stop=Math.min(c.ranges[i+3],age*speed)
        if(stop>=start && this.segment(origin,a,start,stop,.68))this.contactHit(c,0,origin)
      }
    }else if(id==='rush'||id==='hunt'||id==='echo'||id==='triple'){
      forward(yaw,this.flightDir)
      this.m.copy(origin).addScaledVector(this.flightDir,length*u)
      this.m.y=this.arena.height(this.m.x,this.m.z)
      if(id==='triple'){
        while(c.events<3 && u>=[0,.32,.86][c.events]){
          const i=c.events++
          this.fx.sound(calls.claw,this.m)
          this.impact(this.m,2.1)
          if(dist(this.p,this.m)<=3.5 && Math.abs(wrap(yawTo(this.m,this.p)-yaw))<1.45)this.contactHit(c,i,this.m)
        }
      }else for(let i=0;i<(id==='echo'?2:1);i++){
        const age=t-i*.65
        if(age<0||age-dt>=travel)continue
        if(this.segment(origin,yaw,Math.max(0,(age-dt)/travel)*length,Math.min(1,age/travel)*length,i===1?2.05:1.55))
          this.contactHit(c,i,this.point.copy(origin).addScaledVector(this.flightDir,Math.min(1,age/travel)*length))
      }
    }else if(id==='dive'){
      this.m.lerpVectors(origin,target,smooth(u))
      if(u===1&&!c.events){
        c.events=1;this.fx.sound(calls.impact,target)
        this.impact(target,4.5,true)
        if(dist(this.p,target)<=4.5)this.contactHit(c,0,target)
      }
    }else if(id==='ring'){
      const outer=25-21*clamp(prev/travel,0,1)
      if(d>4 && d<=outer && d>=25-21*u)this.contactHit(c,0,this.m)
    }else if(id==='ruin'){
      // Each pillar gets a fresh delayed observation and a separate locked warning.
      if(c.events<3 && t>=c.events*.67){
        this.impact(target,3,true)
        if(dist(this.p,target)<=3)this.contactHit(c,c.events,target)
        if(++c.events<3){
          target.copy(this.brain.predict(.34));this.arena.resolve(target,.1)
        }else target.copy(origin)
      }
      if(c.events===3 && t>=2.25){
        c.events++;this.impact(origin,28,true)
        if(d>4&&d<=28)this.contactHit(c,3,origin)
      }
    }else if(prev<0){
      const p=id==='mark'?target:this.m
      const radius=id==='purge'?12:id==='mark'?3:id==='sweep'?5:3.5
      if(id==='purge')this.rangedObjects(this.m,12,true)
      if(id!=='claw')this.impact(p,radius,id==='mark'||id==='purge')
      if(dist(p,this.p)<=radius && (id!=='claw'||Math.abs(wrap(yawTo(this.m,this.p)-yaw))<1.25))this.contactHit(c,0,p)
    }
  }
  protected override updateBoss(dt:number){
    if(this.outcome)return
    this.awaken(dt);this.observe()
    this.walk=this.turn=0
    if(!this.cast)this.decide(dt)
    const c=this.cast
    if(c){
      c.time+=dt
      const end=c.wind+c.active
      if(this.bossState!=='recovery'){
        this.advance(c,dt)
        if(c.time>=end){
          this.setBoss('recovery')
          this.callout='反撃の隙'
          this.next=this.elapsed+moves[c.id].rest
        }
      }else if(this.elapsed+1e-8>=this.next){
        // Reset the stance only after the entire punish window. A mobile
        // shooter draws a longer lateral approach before the next tell.
        const seen=this.brain.seen
        this.next=this.elapsed+(seen && (seen.bomb || seen.field || seen.casting)?.06:seen && seen.ranged>1?(seen.beam?.90:.63):.32)
        this.cast=undefined;this.callout='';this.setBoss('idle')
      }
    }
    this.monster.root.rotation.y=this.bossYaw
    const awake=this.awakeUntil>0?this.awakeUntil-this.elapsed:0
    this.rig.pose(dt,this.elapsed,this.cast,this.walk,this.turn,awake,
      clamp(1-(this.elapsed-this.lastHit)*7,0,1),clamp(1-(this.elapsed-this.staggerAt)*2.7,0,1))
    this.visuals.draw(this.cast,this.elapsed,this.m,awake,this.fx.limit)
    if(this.elapsed>=this.pulse){
      this.pulse=this.elapsed+(this.fx.limit<12?.13:.065)
      const center=this.monster.parts[0].center
      if(awake || c?.id==='absorb' && this.bossState==='attack'){
        const a=this.elapsed*12
        this.point.copy(center);this.point.x+=2*Math.cos(a);this.point.z+=2*Math.sin(a);this.point.y+=Math.sin(a*2)
        this.fx.mote(this.point,center,violet,.31,1.4)
      }
    }
  }
}
