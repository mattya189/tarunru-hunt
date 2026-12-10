import type {Scene} from 'three'
import {Vector3} from 'three'
import type {Battle,SecondaryStrike} from '../battle'
import type {WeaponData} from '../config'
import {earthDosPou} from '../dos-pou/config'
import type {Effects} from '../effects'
import type {HitVolume} from '../flare/combat'
import type {HunterModel} from '../hunter'
import {KouperBattle} from '../kouper/battle'
import {kouper} from '../kouper/config'
import {flatDistance,forward,yawTo} from '../math'
import {MonsterModel} from '../monster-model'
import {MultiBattle} from '../multi-battle'
import type {Quality} from '../ui'
import type {Arena} from '../world'
import {mr4TempleKouper,mr4TemplePaper,templeReinforcements,templeSoloPou} from './temple-paper-config'
import {TemplePouSupport} from './temple-pou'

export class TemplePaperBoss extends KouperBattle {
  reinforcements=0
  override reset() { super.reset();this.reinforcements=0 }
  get nextReinforcementHp() {
    const ratio=templeReinforcements[this.reinforcements]
    return ratio===undefined?0:Math.round(this.monster.data.hp*ratio)
  }
  protected override get soloImpactTuningId() { return kouper.id }
  protected override preserveBossHealth(damage:number) {
    const threshold=this.nextReinforcementHp
    // A hit cannot skip a reinforcement or either of the standard health-gated ultimates.
    return super.preserveBossHealth(threshold>0?Math.min(damage,Math.max(0,this.bossHp-threshold)):damage)
  }
}

export class EmperorTemplePaperBattle extends MultiBattle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.setQuality(quality) }
  onEncounterFrame(dt:number,active:boolean) { this.frame(dt,active) }
  static async load(scene:Scene,arena:Arena,quality:Quality,hunter:HunterModel,fx:Effects,weapon:WeaponData,fieldReady?:Promise<boolean>) {
    // One reusable Pou rig set; the second reinforcement resets it only when it enters.
    const [master,pack]=await Promise.all([MonsterModel.load(mr4TempleKouper),MonsterModel.loadPouPack(templeSoloPou),fieldReady])
    const paper=new TemplePaperBoss(master,hunter,arena,fx,weapon)
    const pou=new TemplePouSupport(pack.boss,hunter,arena,fx,weapon,pack.escorts,(cue,point)=>fx.sound(cue,point))
    scene.add(paper.visuals.root,pou.effects)
    const hunt=new EmperorTemplePaperBattle(paper,pou,hunter,arena,fx,weapon)
    hunt.setQuality(quality)
    return hunt
  }
  private visible=true
  private pouActive=false
  private arrivedAt=0
  private paperReturnAt=Infinity
  constructor(readonly paperBoss:TemplePaperBoss,readonly reinforcement:TemplePouSupport,hunter:HunterModel,
    arena:Arena,fx:Effects,weapon:WeaponData) {
    super([paperBoss,reinforcement],mr4TemplePaper,[[0,-2],[-8,-5]],hunter,arena,fx,weapon)
    reinforcement.bindTempleHost(this)
    this.reset()
  }
  override reset() {
    super.reset()
    if(!this.paperBoss)return
    this.pouActive=false;this.arrivedAt=0;this.paperReturnAt=Infinity
    this.refreshTargets()
    this.setSceneModelsVisible(true)
  }
  private get fighter():Battle { return this.pouActive?this.reinforcement:this.paperBoss }
  protected override get activeOpponents() { return [this.fighter] }
  override get sceneModels() { return this.opponents.flatMap(a=>a.sceneModels) }
  override get targetControlModels() { return this.reticleTargets }
  override get shadowModels() { return this.fighter?.sceneModels??[] }
  override get primaryBossHealth() { return this.fighter.primaryBossHealth }
  override get rageLabel() { return this.fighter.rageLabel }
  protected override get soloImpactTuningId() { return this.pouActive?earthDosPou.id:kouper.id }
  protected override get sequentialOpponentSoloTuning() { return true }
  protected override get soloRiskTarget() { return this.fighter?.monster??this.monster }
  override get statusNotice() {
    if(this.outcome)return ''
    if(this.pouActive)return this.reinforcement.outcome?'増援討伐 · コウパーが戻る':
      ['警報 '+this.paperBoss.reinforcements+'/2 · ドスπ・na・ポウ',this.reinforcement.statusNotice].filter(Boolean).join(' / ')
    return this.paperBoss.statusNotice
  }
  setQuality(quality:Quality) { this.paperBoss.visuals.quality=quality }
  frame(dt:number,active:boolean) { this.paperBoss.frame(dt,active&&!this.pouActive&&!this.paperBoss.outcome) }
  override setSceneModelsVisible(visible:boolean) {
    this.visible=visible
    this.paperBoss.setSceneModelsVisible(visible&&!this.pouActive)
    this.reinforcement.setSceneModelsVisible(visible&&this.pouActive)
    this.reinforcement.effects.visible=visible&&this.pouActive&&!this.reinforcement.outcome
    this.paperBoss.visuals.root.visible=visible&&!this.pouActive
  }
  protected override onDodge(direction:Vector3) { if(!this.pouActive)this.paperBoss.notifyOpponentDodge(direction) }
  protected override get resolveSpellAfterBossStep() { return true }
  protected override shouldFinishGroup() { return this.paperBoss.outcome==='victory' }
  protected override finishGroup() {
    this.outcome='victory'
    this.callout='コウパートイパー討伐 · 依頼達成'
    this.refreshTargets()
    this.setSceneModelsVisible(this.visible)
  }
  private refreshTargets() { this.setActiveTargets(this.activeOpponents) }
  private safeSpawn(from:Vector3,radius:number) {
    const heading=yawTo(this.p,from)
    for(const range of [9,7,11,5,13,3.5])for(let i=0;i<24;i++){
      const offset=(i%2?1:-1)*Math.ceil(i/2)*Math.PI/12
      const p=this.p.clone().addScaledVector(forward(heading+offset,new Vector3()),range)
      if(this.arena.blocksGround(p.x,p.z,radius+.16))continue
      p.y=this.arena.height(p.x,p.z)
      return p
    }
    const result=from.clone()
    this.arena.resolve(result,radius)
    return result
  }
  private deployIfReady() {
    const threshold=this.paperBoss.nextReinforcementHp
    if(this.pouActive||!threshold||this.paperBoss.bossHp>threshold||this.outcome)return
    this.paperBoss.reinforcements++
    this.paperBoss.retreatSequentialPhase()
    const spot=this.safeSpawn(this.paperBoss.m,this.reinforcement.monster.data.radius)
    const angle=this.p.clone(),carry=this.captureSequentialCarry()
    // Its reset clears hidden state from the previous appearance; the shared hunter is restored immediately.
    this.reinforcement.reset()
    this.reinforcement.arrive(spot,angle)
    this.continueSequentialFrom(carry)
    this.clearLockTarget()
    this.pouActive=true;this.arrivedAt=this.elapsed;this.paperReturnAt=Infinity
    this.refreshTargets()
    this.setSceneModelsVisible(this.visible)
    this.fx.ring(spot,.3,3.35,.68,0x99eaff)
    this.fx.burst(spot,0x99eaff,false,.62)
    this.fx.sound('summon',spot,.8)
  }
  private resumePaper() {
    this.pouActive=false
    this.clearLockTarget()
    const paper=this.paperBoss
    if(flatDistance(paper.m,this.p)<paper.monster.data.radius+2.5)
      paper.m.copy(this.safeSpawn(paper.m,paper.monster.data.radius))
    paper.resumeSequentialPhase(this.elapsed)
    this.refreshTargets()
    this.setSceneModelsVisible(this.visible)
    this.fx.ring(paper.m,.3,2.4,.65,0x99eaff)
  }
  protected override syncBossHealth() { this.bossHp=this.fighter?.bossHp??this.monster.data.hp }
  protected override updateBoss(dt:number) {
    this.deployIfReady()
    if(this.pouActive&&this.reinforcement.outcome==='victory'){
      if(this.paperReturnAt===Infinity)this.paperReturnAt=this.elapsed+1
      if(this.elapsed>=this.paperReturnAt)this.resumePaper()
    }
    const active=this.fighter
    active.stepAsOpponent(this,dt,true,this.pouActive?this.elapsed-this.arrivedAt:this.elapsed)
    this.bossState=active.bossState
    this.rage=active.rage
    this.syncBossHealth()
    this.callout=this.outcome?this.callout:this.pouActive&&active.outcome==='victory'?'増援討伐 · コウパーが戻る':active.callout
  }
  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const active=this.pouActive?this.reinforcement:undefined
    const dealt=super.strikeSecondary(damage,volume,area,targets,spell,context)
    if(dealt>0&&!active)this.deployIfReady()
    if(active&&!active.outcome&&(area||dealt===0))return dealt+active.hitEscorts(damage,volume,area,targets,spell,context)
    return dealt
  }
}
