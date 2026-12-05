import { Vector3 } from 'three'
import type { Battle, SecondaryStrike } from '../battle'
import type { MonsterData } from '../config'
import type { HitVolume } from '../flare/combat'
import { flatDistance, yawTo } from '../math'
import { MultiBattle } from '../multi-battle'
import type { HunterId } from '../rankings'
import type { KabamagiaBattle } from './battle'
import { kabamagia, mudRules } from './config'

export const kabaWaveHP=[1250,750,500] as const
const counts=[1,2,3] as const
export const earthKabaMembers=counts.flatMap((count,wave)=>Array.from({length:count},():MonsterData=>({
  ...kabamagia,fieldId:'FIELD_008',hp:kabaWaveHP[wave],
})))
export const earthKabaWaves={...earthKabaMembers[0],id:'earth-kaba-waves',name:'カバマジア6体'}
export const kabaDamage={greatsword:.48,flare:.94,reaper:.60,prankster:1.09,mimic:.88,sniper:.97,naganotama:.73,tachi:1} satisfies Record<HunterId,number>

type Context=ConstructorParameters<typeof MultiBattle> extends [unknown,unknown,unknown,...infer Tail]?Tail:never

export class EarthKabaWavesBattle extends MultiBattle<KabamagiaBattle> {
  private wave=0
  private nextWaveAt=Infinity
  private mudUntil=0
  private visible=true
  private groups?:readonly (readonly KabamagiaBattle[])[]

  constructor(opponents:readonly KabamagiaBattle[],...context:Context) {
    super(opponents,earthKabaWaves,[[0,-3],[0,-3],[4,-3],[-4,-3],[0,-3],[4,-3]],...context)
    this.groups=[opponents.slice(0,1),opponents.slice(1,3),opponents.slice(3)]
    this.reset()
  }

  protected override get activeOpponents() {
    const wave=this.wave??0
    return this.groups?.[wave]??this.opponents.slice(0,1)
  }

  override reset() {
    super.reset()
    if(!this.opponents) return
    this.wave=0
    this.nextWaveAt=Infinity
    this.mudUntil=0
    this.setActiveTargets(this.activeOpponents)
    this.setSceneModelsVisible(true)
  }

  override get shadowModels() { return this.activeOpponents.map(b=>b.monster) }
  override get targetControlModels() { return this.shadowModels }
  override setSceneModelsVisible(visible:boolean) {
    this.visible=visible
    const active=this.activeOpponents
    for(const boss of this.opponents) boss.monster.root.visible=visible&&active.includes(boss)
  }
  override get primaryBossHealth() { return this.activeOpponents[0].primaryBossHealth }
  override get secondaryBossHealth() { return this.activeOpponents[1]?.primaryBossHealth }
  override get tertiaryBossHealth() { return this.activeOpponents[2]?.primaryBossHealth }
  override get bossResource() { return this.activeOpponents.find(b=>b.monster===this.selectedLockTarget&&!b.outcome)?.bossResource ??
    this.activeOpponents.find(b=>!b.outcome)?.bossResource }
  override get rageLabel() { return '怒り · 泥の吸収強化' }
  override get mudSeconds() { return Math.max(0,this.mudUntil-this.elapsed,...this.activeOpponents.map(b=>b.mudSeconds)) }
  protected override get walkingScale() { return this.mudSeconds>0?mudRules.walk:1 }
  override get statusNotice() { return `第${this.wave+1}/3波 · ${this.opponents.filter(b=>b.outcome==='victory').length}/6体討伐` }

  protected override allowAttack() { return true }
  protected override syncBossHealth() { this.bossHp=this.activeOpponents[0].bossHp }

  protected override finishGroup() {
    if(this.wave===2) { super.finishGroup();return }
    this.nextWaveAt=this.elapsed+.9
    this.callout='次の群れが接近中'
  }

  protected override updateBoss(dt:number) {
    super.updateBoss(dt)
    for(const boss of this.activeOpponents) if(boss.mudSeconds>0) this.mudUntil=Math.max(this.mudUntil,this.elapsed+boss.mudSeconds)
    if(this.nextWaveAt===Infinity) return
    if(this.elapsed<this.nextWaveAt) {this.callout='次の群れが接近中';return}
    this.nextWaveAt=Infinity
    this.wave++
    const centerYaw=Math.atan2(-this.p.x,-this.p.z)
    const positions:Vector3[]=[]
    for(const [index,boss] of this.activeOpponents.entries()) {
      const hint=centerYaw+(index-(this.activeOpponents.length-1)/2)*.54
      const where=this.spawnAway(hint,positions,boss.monster.data.radius)
      positions.push(where)
      boss.m.copy(where)
      boss.bossYaw=yawTo(where,this.p)
      boss.monster.root.rotation.y=boss.bossYaw
      boss.monster.root.updateMatrixWorld(true)
      boss.monster.poseKabamagia({})
    }
    this.setActiveTargets(this.activeOpponents)
    this.setSceneModelsVisible(this.visible)
    this.syncBossHealth()
    this.callout=`第${this.wave+1}波 · カバマジア${this.activeOpponents.length}体が出現`
  }

  private spawnAway(heading:number,placed:readonly Vector3[],radius:number) {
    // Prefer the bridge interior. Sample the arena as a fallback if the player is at an edge.
    for(const range of [10,12,8,14,16]) for(let i=0;i<24;i++) {
      const yaw=heading+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/12
      const x=this.p.x+Math.sin(yaw)*range,z=this.p.z+Math.cos(yaw)*range
      if(this.arena.blocksGround(x,z,radius+.12)) continue
      const point=new Vector3(x,this.arena.height(x,z),z)
      if(placed.every(other=>flatDistance(point,other)>radius*2+1)) return point
    }
    for(let z=-18;z<=18;z+=3) for(let x=-18;x<=18;x+=3) {
      if(this.arena.blocksGround(x,z,radius+.12)||Math.hypot(x-this.p.x,z-this.p.z)<8) continue
      const point=new Vector3(x,this.arena.height(x,z),z)
      if(placed.every(other=>flatDistance(point,other)>radius*2+1)) return point
    }
    throw new Error('No valid bridge wave spawn')
  }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hits?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    return super.strikeSecondary(damage*kabaDamage[id],volume,area,hits,spell,context)
  }
}
