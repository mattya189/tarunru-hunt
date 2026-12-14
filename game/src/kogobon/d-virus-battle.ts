import { Group,Vector3,type Mesh } from 'three'
import { clamp,flatDistance,forward,smooth,wrap,yawTo } from '../math'
import { between } from '../d-virus/config'
import { Infection } from '../d-virus/infection'
import { Virus } from '../d-virus/runtime'
import { VirusVisuals } from '../d-virus/visuals'
import { KogobonBattle } from './battle'
import { attacks } from './config'
import { kogobonVoices } from './emperor-config'
import { KogobonTelegraph } from './telegraph'
import { move,strain,type MoveId } from './d-virus-config'
import { InfectedBrain } from './d-virus-brain'

function plan(id:MoveId,speed:number,exhausted:boolean,core:boolean){
  const spec=move(id),clip=attacks[spec.base]
  const start=speed||strain.tempo.ramp[0],end=speed||strain.tempo.ramp[1]
  const pivot=spec.wind*.52/start
  const wind=pivot+spec.wind*.48/end
  const first=wind+clip.impact/end
  const gap=spec.repeat?between(spec.repeat):0
  const second=first+gap+(gap&&spec.base==='jump'?clip.impact/end:0)
  const tail=(clip.duration-clip.impact)/end
  const rest=exhausted?strain.breath:core?spec.rest[1]:between(spec.rest)
  return {id,spec,clip,start,end,pivot,wind,first,second,gap,tail,rest,exhausted,
    age:0,hit:0,voiced:0,finished:second+tail}
}
type Cast=ReturnType<typeof plan>

export class InfectedKogobonBattle extends KogobonBattle {
  override readonly virus=new Virus(strain)
  override readonly infection=new Infection(strain)
  private brain=new InfectedBrain()
  private readonly front=new KogobonTelegraph(this.arena.height)
  private readonly rear=new KogobonTelegraph(this.arena.height)
  private readonly skin=new VirusVisuals(this.monster.root.getObjectByName('elastic_body') as Mesh,
    this.arena.height,strain.glow,{inflate:2,bend:4,center:1.32})
  readonly effects=new Group().add(this.front.mesh,this.rear.mesh,this.skin.root)
  private readonly from=new Vector3()
  private readonly impactPoint=new Vector3()
  private readonly dir=new Vector3()
  private cast?:Cast
  private count=0
  private restUntil=0
  private inflation=0
  private pulse=1
  private stepTime=0
  private stepYaw=0
  private reserveUltimate=false

  override reset(){
    this.skin?.restorePose()
    super.reset()
    if(!this.virus)return // initial Battle constructor
    this.virus.reset()
    this.infection.reset()
    this.brain=new InfectedBrain()
    this.clearCast()
    this.skin.reset()
  }

  private clearCast(){
    this.cast=undefined
    this.reserveUltimate=false
    this.stepTime=this.count=this.restUntil=this.inflation=0
    this.front.hide();this.rear.hide()
    this.pulse=1
  }

  protected override onSuppression(){
    this.clearCast()
    this.clearKogobonCycle()
    this.setBoss('recovery')
    this.callout='息切れ · 反撃のチャンス'
    this.fx.sound(strain.sounds.suppress,this.m)
    this.fx.ring(this.m,3,.15,.4,0xbafaff)
    this.skin.quench()
    // An interrupted jump settles on the terrain at its current horizontal position.
    this.m.y=this.arena.height(this.m.x,this.m.z)
    this.monster.animate('kogobonExhausted',0,0)
  }

  override update(...args:Parameters<KogobonBattle['update']>){
    const v=this.virus
    this.skin.restorePose()
    if(!this.outcome){
      this.infection.cleanse(v.advance(this.elapsed+args[0]))
      if(v.reactivated){
        this.fx.sound(strain.sounds.reopen,this.m)
        this.fx.ring(this.m,.2,3,.45,strain.glow)
      }
      if(v.warning)this.fx.sound(strain.sounds.warning,this.m)
      if(v.opened)this.fx.sound(strain.sounds.core,this.m)
    }
    super.update(...args)
    // Commit only after this tick's melee, summons, projectiles and fields.
    if(!this.outcome && v.charging && v.remaining<=1e-8)this.collapse()
    if(this.outcome){
      this.front.hide();this.rear.hide();this.skin.quench()
    }else this.skin.update(v,this.m,this.pulse,this.inflation,this.fx.limit,args[0])
  }

  private collapse(){
    const u=strain.ultimate
    this.virus.collapse()
    this.clearCast()
    this.skin.burst(this.m,this.elapsed)
    this.fx.sound(strain.sounds.collapse,this.m)
    this.fx.sound(kogobonVoices.scream,this.m)
    this.fx.shake=Math.max(this.fx.shake,.32)
    this.fx.ring(this.m,.5,this.arena.data.radius*2,.64,strain.glow)
    this.fx.ring(this.m,1,18,.48,0xffbcff)
    this.fx.burst(this.m,strain.glow,true,1.65)
    this.setBoss('recovery')
    this.restUntil=this.elapsed+u.rest
    this.callout='大崩壊後 · 反撃のチャンス'
    this.resolvePlayerDamage({damage:u.damage,guardDamage:u.guard,perfectDamage:u.perfect,exposure:u.exposure,
      ignoreDodge:true,ignoreCounter:true,foresight:false,knockdown:false,fixedImpact:true,soloImpact:'fixed'},
      this.m,1,1,'ignore-hit-immunity',u.label)
  }

  protected override updateBoss(dt:number){
    if(this.outcome)return
    const v=this.virus,u=strain.ultimate
    this.pulse=1;this.inflation=0
    if(v.suppressed){
      const age=strain.suppression-v.remaining
      if(age+1e-8<strain.exhaust){
        this.monster.animate('kogobonExhausted',dt,age/strain.exhaust)
        return
      }
      if(!this.attackId&&this.bossState==='recovery'){this.callout='';this.setBoss('idle')}
      super.updateBoss(dt)
      return
    }
    // Complete the already advertised ordinary move on its original clock.
    if(this.attackId){
      if(this.bossState!=='recovery'){
        this.updateAttack(dt,this.attackId)
        return
      }
      // After the final locked contact only the recovery accelerates.
      if(this.bt<strain.breath){
        this.monster.animate('kogobonRecovery',dt,this.bt/strain.breath)
        return
      }
      this.clearKogobonCycle()
      this.setBoss('idle')
    }
    if(v.charging){
      if(this.bossState!=='windup')this.setBoss('windup')
      this.callout='D核を削り切るかガード'
      this.inflation=clamp(1-v.remaining/u.wind,0,1)
      this.pulse=2.4
      this.monster.animate('kogobonScreamCharge',dt,this.inflation)
      return
    }
    if(this.elapsed<this.restUntil){
      this.monster.animate('kogobonRecovery',dt,1-(this.restUntil-this.elapsed)/u.rest)
      return
    }
    const distance=flatDistance(this.m,this.p),yaw=yawTo(this.m,this.p)
    this.brain.observe(this.elapsed,this.playerState,this.playerStateTime,distance,Math.abs(wrap(yaw-this.bossYaw))>2.1,this.guarding)
    if(this.cast){this.perform(this.cast,dt);return}
    // Reposition before committing a new warning. Never track a dodge during a cast.
    if(this.stepTime>0 && !this.brain.pursue && v.remaining>u.wind+3 && distance<5.4){
      this.stepTime-=dt
      this.bossYaw=yaw
      this.monster.root.rotation.y=yaw
      this.moveEntity(this.m,forward(this.stepYaw,this.dir),dt*this.monster.data.speed*strain.speed,this.monster.data.radius,this.p,.44)
      this.monster.animate('walk',dt*strain.speed)
      return
    }
    this.stepTime=0
    const budget=v.remaining-u.wind
    if(this.mayStartAttack && !this.reserveUltimate && budget>1.6){
      const id=this.brain.choose(this.elapsed,distance,v.core)
      if(id && this.begin(id,budget))return
    }
    this.callout=''
    if(this.bossState!=='approach')this.setBoss('approach')
    this.bossYaw+=clamp(wrap(yaw-this.bossYaw),-dt*6,dt*6)
    this.monster.root.rotation.y=this.bossYaw
    if(distance>2.4)this.moveEntity(this.m,forward(yaw,this.dir),dt*this.monster.data.speed*strain.speed,this.monster.data.radius,this.p,.44)
    this.monster.animate(distance>2.4?'walk':'idle',dt*strain.speed)
  }

  private begin(id:MoveId,budget=Infinity){
    const c=plan(id,this.brain.tempo(),(this.count+1)%3===0,this.virus.core)
    if(c.finished+c.rest+.05>budget){
      this.reserveUltimate=true
      return false
    }
    this.brain.commit(id,this.elapsed)
    this.cast=c
    this.count++
    this.setBoss('windup')
    this.callout=c.spec.label+' · '+c.spec.hint
    this.aim(c)
    this.monster.animate(c.clip.charge,0,0)
    return true
  }

  private aim(c:Cast){
    const {spec,id}=c
    this.from.copy(this.m)
    this.impactPoint.copy(this.m)
    const yaw=yawTo(this.m,this.p)
    const behind=Math.abs(wrap(yaw-this.bossYaw))>=Math.PI/2
    this.bossYaw=id==='wave'&&behind?yaw+Math.PI:yaw
    this.monster.root.rotation.y=this.bossYaw
    if(spec.base==='jump'){
      const distance=Math.min(strain.jumpRange,flatDistance(this.m,this.p))
      this.impactPoint.addScaledVector(forward(this.bossYaw,this.dir),distance)
      this.arena.resolve(this.impactPoint,this.monster.data.radius)
      if(flatDistance(this.m,this.impactPoint)>strain.jumpRange)this.impactPoint.lerpVectors(this.m,this.impactPoint,strain.jumpRange/flatDistance(this.m,this.impactPoint))
    }
    this.front.show(this.impactPoint,this.bossYaw,spec.radius,spec.half,spec.base)
    this.front.mesh.material.color.setHex(c.start>1.6?0xff5dba:c.start<1?0x9879ff:0xdb62ff)
    if(id==='wave'){
      this.rear.show(this.impactPoint,this.bossYaw+Math.PI,spec.radius,spec.half,'scream')
      this.rear.mesh.material.color.copy(this.front.mesh.material.color)
    }
  }

  private perform(c:Cast,dt:number){
    const t=c.age+=dt
    const {spec,clip,first,second,gap}=c
    if(t+1e-8>=c.finished && c.hit===spec.damage.length){
      if(this.bossState!=='recovery'){
        this.setBoss('recovery')
        this.callout=c.exhausted?'息切れ · 反撃のチャンス':'攻撃後の隙'
      }
      this.monster.animate(c.exhausted?'kogobonExhausted':'kogobonRecovery',dt,clamp((t-c.finished)/c.rest,0,1))
      if(t+1e-8>=c.finished+c.rest){
        this.cast=undefined;this.setBoss('idle');this.callout=''
        if(flatDistance(this.m,this.p)<4.4 && !c.exhausted){
          this.stepYaw=yawTo(this.m,this.p)+(Math.random()<.5?1:-1)*2.45
          this.stepTime=c.spec.base==='jump'?.8:1.03
          this.setBoss('approach')
        }
      }
      return
    }
    const follow=!!gap && c.hit>0
    const at=follow?second:first
    const hop=spec.base==='jump'
    const launch=follow?(hop?first+gap:at-gap*.43):c.wind
    const wind=follow?(t-first)/(launch-first):(Math.min(t,c.pivot)*c.start+Math.max(0,t-c.pivot)*c.end)/spec.wind
    this.pulse=t<c.pivot?c.start:c.end
    this.front.pulse(clamp(wind,0,1));this.rear.pulse(clamp(wind,0,1))
    if(c.id==='swell')this.inflation=clamp(wind,0,1)*clamp(1-(t-at)*4,0,1)
    if(t+1e-8<launch){
      this.monster.animate(clip.charge,dt,wind)
      return
    }
    const index=follow?1:0
    if(c.voiced===index){
      c.voiced++
      this.setBoss('attack')
      this.fx.sound(kogobonVoices[spec.base],this.m)
    }
    const clipTime=follow&&!hop
      ? t<at ? (t-launch)*clip.impact/(at-launch) : clip.impact+(t-at)*c.end
      : (t-launch)*c.end
    const progress=clamp(clipTime/clip.duration,0,1)
    if(hop){
      this.m.lerpVectors(this.from,this.impactPoint,smooth(progress))
      this.m.y=this.arena.height(this.m.x,this.m.z)
    }
    this.monster.animate(clip.action,dt,progress)
    if(c.hit===index && t+1e-8>=at){
      this.front.hide();this.rear.hide()
      this.impact(c,index)
      c.hit++
      if(c.hit<spec.damage.length&&!this.outcome){
        this.setBoss('windup')
        this.aim(c)
        this.callout=spec.label+' · 2撃目'
      }
    }
  }

  private impact(c:Cast,index:number){
    const {spec,id}=c
    if(spec.base==='jump')this.brain.land(this.elapsed)
    this.fx.sound(spec.base==='scream'?'air-pressure':'elastic-slam',this.impactPoint)
    this.fx.burst(this.impactPoint,strain.glow,true,.62)
    this.fx.shake=Math.max(this.fx.shake,.075)
    this.skin.wave(this.impactPoint,this.bossYaw,spec.radius,spec.half,id==='wave',this.elapsed)
    const angle=Math.abs(wrap(yawTo(this.impactPoint,this.p)-this.bossYaw))
    const d=flatDistance(this.impactPoint,this.p)
    if(d>spec.radius || d>.01 && angle>spec.half && !(id==='wave'&&Math.PI-angle<=spec.half))return
    this.resolvePlayerDamage({damage:spec.damage[index],exposure:spec.exposure[index],fixedImpact:true,
      soloImpact:'fixed',knockdown:false,lightReaction:{stun:.31,immunity:.32}},
      this.impactPoint,1,1,{push:c.clip.push},spec.label)
  }
}
