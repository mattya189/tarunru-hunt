import { Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { Battle,type SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import { GanmelWarnings } from '../ganmel/warnings'
import { mudRules } from '../kabamagia/config'
import { flatDistance,forward,pointSegmentSquared,wrap,yawTo } from '../math'
import { MultiBattle } from '../multi-battle'
import { insideLane } from '../wraith/geometry'
import { darkFlareMoves as moves,darkFlareTuning } from './config'

const violet=0xc86aff, scarlet=0xff526e
type Move=keyof typeof moves
type Cast={id:Move;at:number;from:Vector3;aim:Vector3;to:Vector3;wind:number;fired:boolean}
const schedule:readonly Move[]=['bolt','ember','cross','bolt','mine']
const width=2.25
const cross=({aim,to}:Cast)=>[
  [to.clone().addScaledVector(aim,-8),aim],
  [to.clone().addScaledVector(new Vector3(aim.z,0,-aim.x),-8),new Vector3(aim.z,0,-aim.x)],
] as const

export class DarkFlareBoss extends Battle {
  readonly effects=new Group()
  private readonly mark=new GanmelWarnings()
  private readonly mark2=new GanmelWarnings()
  private readonly orb=new Mesh(new SphereGeometry(.27,14,9),new MeshBasicMaterial({color:violet}))
  private readonly shieldMesh=new Mesh(new SphereGeometry(1.36,24,16),new MeshBasicMaterial({color:0x9856ff,transparent:true,opacity:.23,depthWrite:false}))
  private boltVelocity=new Vector3()
  private boltLife=0
  private active?:Cast
  private nextAt=.65
  private pattern=0
  private nextFlare=0
  private energy=0
  private triggered=0
  private pending=0
  barrier=false

  constructor(...args:ConstructorParameters<typeof Battle>) {
    super(...args)
    this.effects.add(this.mark.root,this.mark2.root,this.orb,this.shieldMesh)
    this.reset()
  }

  override reset(){
    super.reset()
    this.active=undefined;this.nextAt=.65;this.pattern=0;this.nextFlare=0
    this.triggered=this.pending=this.energy=this.boltLife=0;this.barrier=false
    this.clearEffects()
  }
  private clearEffects(){
    this.mark?.hide();this.mark2?.hide()
    if(this.orb)this.orb.visible=this.shieldMesh.visible=false
  }
  protected override afterOpponentStep(){if(this.outcome)this.clearEffects()}
  protected override canInterruptBoss(){return false}
  protected override acceptBossDamage(){return !this.barrier}
  protected override preserveBossHealth(damage:number){
    if(this.barrier)return 0
    const threshold=[.75,.5,.25][this.triggered]
    return threshold===undefined?damage:Math.min(damage,Math.max(0,this.bossHp-this.monster.data.hp*threshold))
  }
  protected override onBossHit(_magic:boolean,damage:number){
    this.energy=Math.min(100,this.energy+damage*.10)
    const threshold=[.75,.5,.25][this.triggered]
    if(threshold!==undefined&&this.bossHp<=this.monster.data.hp*threshold){
      this.barrier=true;this.pending=++this.triggered
      this.active=undefined;this.boltLife=0;this.clearEffects()
      this.shieldMesh.visible=true;this.shieldMesh.position.copy(this.m).y+=1.2
      this.setBoss('idle');this.callout=''
      if(this.triggered===3){this.rage=true;this.monster.setEnraged(true)}
    }
  }
  takeSummon(){const pending=this.pending;this.pending=0;return pending}
  releaseShield(now:number){this.barrier=false;this.shieldMesh.visible=false;this.nextAt=now+.70;this.fx.ring(this.m,.38,3.1,.55,violet);this.fx.sound('shield-break',this.m)}
  get flareCharge(){return Math.floor(this.energy)}

  protected override updateBoss(dt:number){
    this.shieldMesh.visible=this.barrier
    this.shieldMesh.position.copy(this.m).y+=1.2
    this.shieldMesh.rotation.y=this.elapsed*.5
    this.energy=Math.min(100,this.energy+(this.rage?9:6)*dt)
    if(this.boltLife>0){
      const before=this.orb.position.clone()
      this.orb.position.addScaledVector(this.boltVelocity,dt)
      this.boltLife-=dt
      if(pointSegmentSquared(this.p.clone().setY(1),before,this.orb.position)<.69**2){
        this.damagePlayer({damage:moves.bolt.damage,knockdown:false},before,this.rage?1.12:1)
        this.boltLife=0
      }
      this.orb.visible=this.boltLife>0
    }
    if(this.active){
      const c=this.active,age=this.elapsed-c.at,def=moves[c.id]
      if(c.id==='ember'&&age<.33){
        this.moveEntity(this.m,c.aim.clone().negate(),dt*8,this.monster.data.radius,this.p,.44)
      }
      if(!c.fired&&age>=c.wind){
        c.fired=true;this.setBoss('attack')
        this.release(c)
      }
      const motion=c.id==='bolt'?'beamPrep':c.id==='ember'?'spin':c.id==='flare'?'special_01':'beamFire'
      this.monster.animate(motion,dt,Math.min(1,age/(c.wind+.34)))
      if(age>=c.wind+def.rest){this.active=undefined;this.setBoss('recovery');this.nextAt=this.elapsed+(this.barrier?.56:.18)}
      return
    }
    const dist=flatDistance(this.p,this.m)
    this.bossYaw=yawTo(this.m,this.p)
    this.monster.root.rotation.y=this.bossYaw
    if(dist>7){
      const dir=forward(this.bossYaw,new Vector3())
      this.moveEntity(this.m,dir,Math.min(dist-6.8,dt*this.monster.data.speed),this.monster.data.radius,this.p,.44)
      this.monster.animate('run',dt)
    }else this.monster.animate('idle',dt)
    if(this.elapsed<this.nextAt||dist>17)return
    let id:Move=this.energy>=100&&this.elapsed>=this.nextFlare?'flare':schedule[this.pattern++%schedule.length]
    if(id==='ember'&&dist>8)id='bolt'
    if(id==='flare'){this.energy=0;this.nextFlare=this.elapsed+6}
    const aim=forward(this.bossYaw,new Vector3()),from=this.m.clone(),to=this.p.clone()
    const c={id,at:this.elapsed,from,aim,to,wind:moves[id].wind/(this.rage?1.12:1),fired:false}
    this.active=c
    this.setBoss('windup');this.callout=moves[id].label
    if(id==='bolt')this.mark.line(from,aim,18,1.35,false)
    else if(id==='cross'){
      const [a,b]=cross(c)
      this.mark.line(a[0],a[1],16,width,false);this.mark2.line(b[0],b[1],16,width,false)
    }else this.mark.circle(id==='ember'?from:to,id==='ember'?4.6:id==='flare'?6.1:3.5,scarlet)
    this.fx.sound('magic-charge',from,.80)
  }
  private release(c:Cast){
    this.mark.hide();this.mark2.hide()
    if(c.id==='bolt'){
      this.orb.position.copy(c.from).y+=1
      this.boltVelocity.copy(c.aim).multiplyScalar(22);this.boltLife=.87;this.orb.visible=true
      this.fx.sound('magic-shot',c.from);return
    }
    const origin=c.id==='ember'?c.from:c.to
    const radius=c.id==='ember'?4.6:c.id==='flare'?6.1:3.5
    const hit=c.id==='cross'?cross(c).some(([o,d])=>insideLane(this.p,o,d,16,width)):flatDistance(origin,this.p)<radius
    if(c.id==='cross'){
      for(const [o,dir] of cross(c))this.fx.pellet(o.clone().setY(.8),o.clone().setY(.8).addScaledVector(dir,16),true,violet)
    }else this.fx.ring(origin,.35,radius,.52,scarlet,.86)
    this.fx.burst(origin,violet,true,c.id==='flare'?1.6:.88)
    this.fx.sound(c.id==='flare'?'flare-3':'flare-1',origin)
    if(hit)this.damagePlayer({damage:moves[c.id].damage,knockdown:c.id==='flare'},origin,this.rage?1.12:1)
  }
}

export class SummonedPouBattle extends Battle {
  readonly effects=new Group()
  private readonly mark=new GanmelWarnings()
  private readonly dir=new Vector3()
  private until=0
  private windUntil=0
  private rollingUntil=0
  private contact=false
  constructor(...args:ConstructorParameters<typeof Battle>){super(...args);this.effects.add(this.mark.root);this.reset()}
  override reset(){super.reset();this.until=this.windUntil=this.rollingUntil=0;this.contact=false;this.mark?.hide()}
  protected override afterOpponentStep(){if(this.outcome)this.mark.hide()}
  protected override animateBossDefeat(dt:number){this.monster.posePou('defeat',Math.min(1,this.outcomeTime/.8),dt,this.elapsed,0,0)}
  protected override updateBoss(dt:number){
    if(this.windUntil&&this.elapsed>=this.windUntil){
      this.windUntil=0;this.rollingUntil=this.elapsed+.63;this.contact=false;this.mark.hide();this.setBoss('attack')
    }
    if(this.rollingUntil&&this.elapsed<this.rollingUntil){
      const from=this.m.clone()
      this.moveEntity(this.m,this.dir,14*dt,this.monster.data.radius,this.p,0)
      this.monster.posePou('roll',0,dt,this.elapsed,14,0)
      if(!this.contact&&pointSegmentSquared(this.p.clone().setY(this.m.y),from,this.m)<1.04**2){
        this.contact=this.damagePlayer({damage:14,knockdown:false},from)
      }
      return
    }
    if(this.rollingUntil){this.rollingUntil=0;this.until=this.elapsed+1.15;this.setBoss('recovery')}
    if(this.windUntil){this.monster.posePou('brace',.5,dt,this.elapsed,0,0);return}
    const d=flatDistance(this.m,this.p)
    this.bossYaw=yawTo(this.m,this.p);this.monster.root.rotation.y=this.bossYaw
    forward(this.bossYaw,this.dir)
    if(this.elapsed>=this.until&&d<9&&this.mayStartAttack){
      this.windUntil=this.elapsed+.67;this.setBoss('windup');this.callout='小回り突進'
      this.mark.line(this.m,this.dir,9,1.7,false);return
    }
    if(d>3.3)this.moveEntity(this.m,this.dir,3*dt,this.monster.data.radius,this.p,.44)
    this.monster.posePou(d>3.3?'roll':'idle',0,dt,this.elapsed,d>3.3?3:0,0)
  }
}

type Context=ConstructorParameters<typeof MultiBattle> extends [unknown,unknown,unknown,...infer Tail]?Tail:never
export class DarkFlareBattle extends MultiBattle {
  private stage=0
  private member=0
  private switchAt=Infinity
  private visible=true
  constructor(boss:DarkFlareBoss,summons:readonly Battle[],private readonly summonEffects:readonly Group[],...context:Context){
    super([boss,...summons],boss.monster.data,[[0,-1],[-7,-5],[7,-5],[-7,-5],[7,-5],[-7,-5],[7,-5]],...context)
    this.reset()
  }
  private get core(){return this.opponents[0] as DarkFlareBoss}
  private get current(){return this.opponents[this.stage?(this.stage-1)*2+1+this.member:0]}
  protected override get activeOpponents(){return [this.current]}
  protected override get soloRiskTarget(){return this.current.monster}
  protected override get sequentialOpponentSoloTuning(){return true}
  protected override opponentClock(boss:Battle,dt:number){return boss.elapsed+dt}
  protected override shouldFinishGroup(){return this.core.outcome==='victory'}
  override reset(){
    super.reset()
    if(!this.opponents)return
    this.stage=this.member=0;this.switchAt=Infinity
    this.setActiveTargets(this.activeOpponents)
    this.setSceneModelsVisible(true)
  }
  override get targetControlModels(){return this.current.outcome?[]:[this.current.monster]}
  override get shadowModels(){return this.stage?[this.current.monster,this.core.monster]:[this.core.monster]}
  override get primaryBossHealth(){return this.current.primaryBossHealth}
  override get cameraFlightHeight(){return this.current.cameraFlightHeight}
  override get bossResource(){return this.current.bossResource}
  override get mudSeconds(){return this.current.mudSeconds}
  protected override get walkingScale(){return this.mudSeconds>0?mudRules.walk:1}
  override get cameraProfile(){
    const far=this.core.barrier?13.5:9.8
    return {pitch:.38,distance:{portrait:far+1,landscape:far,victory:8},
      focusHeight:{portrait:2.35,landscape:2.15,victory:1.65},
      targetTracking:{fraction:.20,distance:2.5},closeDistance:.7}
  }
  override get statusNotice(){
    const charge=`フレア充填 ${this.core.flareCharge}%`
    if(!this.stage)return charge
    const hp=Math.ceil(100*this.core.bossHp/this.core.monster.data.hp)
    return `闇堕ちフレア ${hp}% · バリア · 召喚獣 ${this.member+1}/2体目`
  }
  override setSceneModelsVisible(visible:boolean){
    this.visible=visible
    for(const [i,b] of this.opponents.entries()){
      const show=visible&&(b===this.core||b===this.current)
      b.monster.root.visible=show
      const effects=this.summonEffects?.[i]
      if(effects)effects.visible=show&&!b.outcome
    }
  }
  private enterSummon(){
    const boss=this.current,radius=boss.monster.data.radius+1
    const angle=Math.atan2(-this.p.x,-this.p.z)+(this.member===0?-.50:.50)
    const heading=new Vector3()
    let spot:Vector3|undefined
    for(const distance of [8,10,6,12])for(const offset of [0,.55,-.55,1.15,-1.15,Math.PI]){
      if(spot)break
      const q=this.p.clone().addScaledVector(forward(angle+offset,heading),distance)
      if(!this.arena.blocksGround(q.x,q.z,radius)&&flatDistance(q,this.core.m)>radius+1)spot=q
    }
    if(!spot){spot=this.p.clone().addScaledVector(forward(angle,heading),8);this.arena.resolve(spot,radius)}
    spot.y=this.arena.height(spot.x,spot.z)
    boss.m.copy(spot)
    boss.bossYaw=yawTo(spot,this.p);boss.monster.root.rotation.y=boss.bossYaw
    boss.monster.animate('idle',0)
    this.setActiveTargets(this.activeOpponents)
    this.fx.ring(spot,.4,2.7,.75,violet)
    this.fx.sound('summon',spot)
  }
  protected override updateBoss(dt:number){
    const stage=this.core.takeSummon()
    if(stage){
      this.stage=stage;this.member=0;this.switchAt=Infinity
      this.enterSummon()
    }
    if(this.stage&&this.current.outcome==='victory'){
      if(this.switchAt===Infinity)this.switchAt=this.elapsed+.72
      if(this.elapsed>=this.switchAt){
        this.switchAt=Infinity
        if(this.member===0){this.member=1;this.enterSummon()}
        else {
          this.core.releaseShield(this.core.elapsed)
          this.stage=this.member=0
          this.setActiveTargets(this.activeOpponents)
        }
      }
    }
    super.updateBoss(dt)
    if(this.stage&&this.current.outcome==='victory')this.callout=this.member===0?'次の召喚獣が現れる':'バリアが崩れる'
    this.setSceneModelsVisible(this.visible)
  }
  protected override findStrike(model:Battle['monster'],volume?:HitVolume){
    const part=super.findStrike(model,volume)
    if(part || !volume || !this.reaper || model.data.id!=='pou-minion' || !this.reticleTargets.includes(model))return part
    // The wheeled summon sits below the swept scythe model, so sample near the floor at close range.
    const pos=model.root.position
    return flatDistance(this.p,pos)<=2.05&&Math.abs(wrap(yawTo(this.p,pos)-this.playerYaw))<1.20?model.parts[1]:undefined
  }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hits?:Set<object>,spell?:string,context?:SecondaryStrike){
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    return super.strikeSecondary(damage*darkFlareTuning.hunterDamage[id],volume,area,hits,spell,context)
  }
}
