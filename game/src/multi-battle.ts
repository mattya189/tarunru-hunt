import { Vector3 } from 'three'
import { Battle, type SecondaryStrike } from './battle'
import type { Effects } from './effects'
import type { HitVolume } from './flare/combat'
import type { HunterModel } from './hunter'
import { flatDistance, yawTo } from './math'
import type { MonsterModel } from './monster-model'
import type { Arena } from './world'
import type { MonsterData, WeaponData } from './config'

const threatening=(opponent:Battle) => !opponent.outcome &&
  (opponent.bossState==='windup'||opponent.bossState==='attack'||opponent.bossState==='rage')

export class MultiBattle<Opponent extends Battle=Battle> extends Battle {
  private readonly zero=new Vector3()
  private readonly range=new Vector3()
  private readonly before=new Vector3()
  protected lastAttacker?:Battle
  protected passedAt=0
  private readonly living:MonsterModel[]=[]
  private readonly models:readonly MonsterModel[]
  private lastDefeated?:Battle

  constructor(protected readonly opponents:readonly Opponent[], private readonly data:MonsterData,
    private readonly spawns:readonly (readonly [number,number])[],
    hunter:HunterModel,arena:Arena,fx:Effects,weapon:WeaponData) {
    super(opponents[0].monster,hunter,arena,fx,weapon)
    this.models=opponents.map(boss=>boss.monster)
    this.reset()
  }

  override get questData() { return this.data }
  override get cameraMonster() { return this.defaultLockTarget() }
  override get sceneModels() { return this.models }
  override get cachedModels() { return this.opponents.flatMap(opponent=>opponent.cachedModels) }
  override get reticleTargets() { return this.living }
  // Keep the surviving boss in its original button slot after a kill.
  override get targetControlModels() { return this.models }
  override get defeatDuration() { return this.lastDefeated?.defeatDuration??2.5 }
  protected override get usesPrimaryHurtbox() { return false }
  protected override animateBossDefeat() { /* Both opponents advance their own defeat animations. */ }

  override reset() {
    super.reset()
    if(!this.opponents) return
    this.lastAttacker=this.lastDefeated=undefined
    this.passedAt=0
    this.living.splice(0,this.living.length,...this.models)
    this.opponents.forEach((boss,index)=>{
      boss.reset()
      const [x,z]=this.spawns[index]
      boss.m.set(x,0,z)
      this.arena.resolve(boss.m,boss.monster.data.radius)
      boss.bossYaw=yawTo(boss.m,this.p)
      boss.monster.root.rotation.y=boss.bossYaw
      boss.monster.animate('idle',0)
    })
  }

  protected override defaultLockTarget() {
    let nearest=this.lastDefeated?.monster??this.monster
    let distance=Infinity
    for(const model of this.living) {
      const candidate=flatDistance(this.p,model.root.position)
      if(candidate<distance) { nearest=model; distance=candidate }
    }
    return nearest
  }

  protected get activeOpponents() { return this.opponents }
  protected setActiveTargets(opponents:readonly Battle[]) {
    this.living.splice(0,this.living.length,...opponents.filter(b=>!b.outcome).map(b=>b.monster))
  }
  protected finishGroup() {
    this.outcome='victory'
    this.callout=`${this.opponents.length}体討伐完了`
  }
  protected shouldFinishGroup() { return !this.living.length }

  protected allowAttack(boss:Battle) {
    const other=this.activeOpponents.find(opponent=>opponent!==boss)
    return !other || !!other.outcome ||
      (!threatening(other) && (this.lastAttacker!==boss || this.elapsed>=this.passedAt+1.4))
  }

  override update(...args:Parameters<Battle['update']>) {
    const [dt]=args
    const finished=this.outcome!==null
    super.update(...args)
    if(this.outcome && (finished||this.outcome==='failure')) {
      for(const boss of this.activeOpponents) boss.stepAsOpponent(this,dt,false)
    }
  }

  protected opponentClock(_boss:Battle,_dt:number):number|undefined { return undefined }

  protected override updateBoss(dt:number) {
    for(const boss of this.activeOpponents) {
      const wasThreatening=threatening(boss)
      boss.stepAsOpponent(this,dt,this.allowAttack(boss),this.opponentClock(boss,dt))
      if(!wasThreatening && threatening(boss)) this.lastAttacker=boss
      if(wasThreatening && !threatening(boss)) this.passedAt=this.elapsed
    }
    this.keepOpponentsApart()
    const display=this.activeOpponents.find(threatening)??this.activeOpponents.find(boss=>!boss.outcome && boss.callout)
    this.bossState=display?.bossState??'idle'
    this.rage=this.activeOpponents.some(boss=>!boss.outcome&&boss.rage)
    if(!this.outcome) this.callout=display ? display.monster.data.name+' · '+display.callout : ''
    this.syncBossHealth()
  }

  override acceptsFirecracker(target:MonsterModel) {
    return this.activeOpponents.find(boss=>boss.monster===target)?.acceptsFirecracker(target) ?? false
  }

  protected override targetingPointFor(model:MonsterModel) {
    return this.activeOpponents.find(boss=>boss.monster===model)?.targetingPoint??super.targetingPointFor(model)
  }

  protected override findStrike(model:MonsterModel,volume?:HitVolume) {
    const boss=this.activeOpponents.find(boss=>boss.monster===model)
    return boss?.targetableOpponent?boss.opponentHurtbox(volume,this.bladeStrikeDistance):undefined
  }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hitTargets?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const advancingSlash=hitTargets!==undefined
    let total=0
    let nearest: {boss:Battle; part:MonsterModel['parts'][number]; score:number} | undefined
    for(const boss of this.activeOpponents) {
      const model=boss.monster
      if(this.outcome) break
      if(boss.outcome || hitTargets?.has(model) || (context?.target && context.target!==model)) continue
      const part=this.findStrike(model,volume)
      if(!part) continue
      if(area) {
        hitTargets?.add(model)
        const dealt=this.hit(boss,part,damage,!advancingSlash,spell??(advancingSlash?'踏み込み斬り':undefined),context?.precision,context?.periodic,context?.ranged,context?.shotCommitment)
        if(dealt>0) context?.onDamage(model,part.center,dealt)
        total+=dealt
        continue
      }
      const score=boss.opponentContact(part,volume,this.bladeStrikeDistance)
      if(!nearest || score<nearest.score) nearest={boss,part,score}
    }
    if(nearest) {
      context?.onContact?.()
      const dealt=this.hit(nearest.boss,nearest.part,damage,!!volume && !advancingSlash,spell,
        this.sequentialOpponentSoloTuning&&context?.precision,this.sequentialOpponentSoloTuning&&context?.periodic,
        this.sequentialOpponentSoloTuning&&context?.ranged,context?.shotCommitment)
      if(dealt>0)context?.onDamage(nearest.boss.monster,nearest.part.center,dealt)
      return dealt
    }
    return total
  }

  protected override moveEntity(pos:Vector3,motion:Vector3,speed:number,radius:number,target:Vector3,targetRadius:number) {
    if(pos!==this.p) {
      super.moveEntity(pos,motion,speed,radius,target,targetRadius)
      return
    }
    super.moveEntity(pos,motion,speed,radius,target,0)
    for(const opponent of this.activeOpponents) {
      const obstacle=opponent.opponentGroundRadius
      if(!opponent.outcome && obstacle>0) super.moveEntity(pos,this.zero,0,radius,opponent.m,obstacle)
    }
  }

  private hit(boss:Battle,part:MonsterModel['parts'][number],damage:number,magic:boolean,label?:string,precision=false,periodic=false,ranged=false,shotCommitment?:number) {
    const dealt=boss.hitOpponent(part,damage,magic,label,precision,periodic,ranged,shotCommitment)
    if(boss.outcome==='victory') {
      this.lastDefeated=boss
      const index=this.living.indexOf(boss.monster)
      if(index>=0) this.living.splice(index,1)
      if(this.shouldFinishGroup()) {
        this.finishGroup()
      } else this.callout=`${boss.monster.data.name} 討伐 · 残り${this.living.length}体`
    }
    this.syncBossHealth()
    return dealt
  }

  protected syncBossHealth() { this.bossHp=this.opponents[0].bossHp }

  private keepOpponentsApart() {
    for(const [index,first] of this.activeOpponents.entries()) {
      if(first.outcome) continue
      for(let next=index+1;next<this.activeOpponents.length;next++) {
        const second=this.activeOpponents[next]
        if(!second.outcome) this.separate(first,second)
      }
    }
  }

  private separate(first:Battle,second:Battle) {
    const gap=first.monster.data.radius+second.monster.data.radius+.22
    const distance=flatDistance(first.m,second.m)
    if(distance>=gap) return
    const canMove=(boss:Battle) => boss.bossState==='idle'||boss.bossState==='approach'||boss.bossState==='search'||boss.bossState==='turn'
    const mover=canMove(second)?second:canMove(first)?first:undefined
    if(!mover) return
    const other=mover===first?second:first
    this.range.subVectors(mover.m,other.m).setY(0)
    if(this.range.lengthSq()<1e-8) this.range.set(1,0,0)
    this.range.normalize()
    this.before.copy(mover.m)
    super.moveEntity(mover.m,this.range,Math.min(.08,gap-distance),mover.monster.data.radius,this.p,.44)
    this.range.subVectors(mover.m,this.before)
    mover.monster.root.updateMatrixWorld(true)
    for(const part of mover.monster.parts) part.center.add(this.range)
  }
}
