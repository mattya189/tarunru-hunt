import type { Scene } from 'three'
import { Vector3 } from 'three'
import type { Battle, SecondaryStrike } from '../battle'
import type { WeaponData } from '../config'
import { mr4TempleDosPou } from '../dos-pou/config'
import type { Effects } from '../effects'
import type { HitVolume } from '../flare/combat'
import type { HunterModel } from '../hunter'
import { KouperBattle } from '../kouper/battle'
import { flatDistance, forward, yawTo } from '../math'
import { MonsterModel } from '../monster-model'
import { MultiBattle } from '../multi-battle'
import { sniper } from '../sniper/combat'
import type { Quality } from '../ui'
import type { Arena } from '../world'
import { mr4TempleKouper, mr4TemplePaper, templePaperDamage, templePaperMatchups, templeReinforcements } from './temple-paper-config'
import { TemplePouSupport } from './temple-pou'

export class TemplePaperBoss extends KouperBattle {
  reinforcements=0
  override reset() { super.reset();this.reinforcements=0 }
  get nextReinforcementHp() {
    const ratio=templeReinforcements[this.reinforcements]
    return ratio===undefined?0:Math.round(this.monster.data.hp*ratio)
  }
  protected override get questDamage() { return templePaperDamage }
  protected override preserveBossHealth(damage:number) {
    const threshold=this.nextReinforcementHp
    // An attack that crosses both thresholds must not skip either deployment.
    return threshold>0?Math.min(damage,Math.max(0,this.bossHp-threshold)):damage
  }
}

const threatening=(b:Battle)=>!b.outcome&&(b.bossState==='windup'||b.bossState==='attack'||b.bossState==='rage')
const alarmColor=0x99eaff

export class EmperorTemplePaperBattle extends MultiBattle {
  static async load(scene:Scene,arena:Arena,quality:Quality,hunter:HunterModel,fx:Effects,weapon:WeaponData,fieldReady?:Promise<boolean>) {
    const [master,first,second]=await Promise.all([
      MonsterModel.load(mr4TempleKouper),MonsterModel.load(mr4TempleDosPou),MonsterModel.load(mr4TempleDosPou),fieldReady,
    ])
    const paper=new TemplePaperBoss(master,hunter,arena,fx,weapon)
    const supports=[first,second].map(model=>new TemplePouSupport(model,hunter,arena,fx,weapon))
    scene.add(paper.visuals.root,...supports.map(s=>s.effects))
    const hunt=new EmperorTemplePaperBattle(paper,supports,hunter,arena,fx,weapon)
    hunt.setQuality(quality)
    return hunt
  }
  private visible=true
  private ticket?:Battle
  private lastStarter?:Battle
  private alarmUntil=0
  private nextTurnAt=0
  private supportIndex=0
  constructor(readonly paperBoss:TemplePaperBoss,readonly supports:readonly TemplePouSupport[],hunter:HunterModel,
    arena:Arena,fx:Effects,weapon:WeaponData) {
    super([paperBoss,...supports],mr4TemplePaper,[[0,-2],[-8,-5],[8,-5]],hunter,arena,fx,weapon)
    this.reset()
  }
  override reset() {
    super.reset()
    if(!this.paperBoss)return
    this.ticket=this.lastStarter=undefined
    this.nextTurnAt=this.alarmUntil=this.supportIndex=0
    this.refreshTargets()
    this.setSceneModelsVisible(true)
  }
  private get deployed() { return this.paperBoss?.reinforcements??0 }
  protected override get activeOpponents() { return this.opponents.slice(0,this.outcome==='victory'?1:1+this.deployed) }
  override get targetControlModels() { return this.activeOpponents.map(b=>b.monster) }
  override get shadowModels() { return this.targetControlModels }
  override get secondaryBossHealth() { return this.deployed>0&&this.outcome!=='victory'?this.supports[0].primaryBossHealth:undefined }
  override get tertiaryBossHealth() { return this.deployed>1&&this.outcome!=='victory'?this.supports[1].primaryBossHealth:undefined }
  override get rageLabel() { return this.paperBoss.rageLabel }
  override get statusNotice() {
    const alarm=this.elapsed<this.alarmUntil && this.outcome===null?'警報 '+this.deployed+'/2 · ドスπ・na・ポウ乱入':
      this.outcome===null&&this.supports?.some((boss,i)=>i<this.deployed&&!boss.outcome)?'増援は討伐任意':''
    return [alarm,this.paperBoss?.statusNotice].filter(Boolean).join(' / ')
  }
  setQuality(quality:Quality) { this.paperBoss.visuals.quality=quality }
  frame(dt:number,active:boolean) { this.paperBoss.frame(dt,active&&!this.paperBoss.outcome) }
  override setSceneModelsVisible(visible:boolean) {
    this.visible=visible
    const active=new Set(this.activeOpponents)
    this.opponents.forEach((boss,i)=>{
      boss.monster.root.visible=visible&&active.has(boss)
      if(i>0) this.supports[i-1].effects.visible=visible&&active.has(boss)&&!boss.outcome
    })
    this.paperBoss.visuals.root.visible=visible
  }
  protected override onDodge(direction:Vector3) { this.paperBoss.notifyOpponentDodge(direction) }
  protected override get resolveSpellAfterBossStep() { return true }
  protected override get opponentDamageScale() {
    const id=this.tachi?'tachi':this.naganotama?'naganotama':this.sniper?'sniper':this.mimic?'mimic':
      this.prankster?'prankster':this.reaper?'reaper':this.flare?'flare':'greatsword'
    return templePaperMatchups[id]
  }
  protected override sniperQuestDistanceScale(distance:number) {
    const normal=super.sniperQuestDistanceScale(distance)
    return distance<sniper.idealMin?Math.max(.70,normal):normal
  }
  protected override shouldFinishGroup() { return this.paperBoss.outcome==='victory' }
  protected override finishGroup() {
    this.outcome='victory'
    this.callout='コウパートイパー討伐 · 依頼達成'
    this.refreshTargets()
    this.setSceneModelsVisible(this.visible)
  }
  private refreshTargets() { this.setActiveTargets(this.activeOpponents) }
  private deployIfReady() {
    const threshold=this.paperBoss.nextReinforcementHp
    if(!threshold||this.paperBoss.bossHp>threshold||this.outcome)return
    const index=this.paperBoss.reinforcements++,add=this.supports[index]
    const heading=yawTo(this.p,this.paperBoss.m)
    let best=new Vector3(),score=-Infinity
    for(const turn of [index===0?-.63:.63,index===0?-1.4:1.4,-2.3,2.3]){
      const at=this.p.clone().addScaledVector(forward(heading+turn,new Vector3()),8)
      this.arena.resolve(at,add.monster.data.radius+.52)
      const clearance=Math.min(8,flatDistance(this.p,at))+
        Math.min(5,flatDistance(this.paperBoss.m,at))+
        (index>0&&!this.supports[0].outcome?Math.min(5,flatDistance(this.supports[0].m,at)):0)
      if(clearance>score){score=clearance;best=at}
    }
    add.arrive(this.elapsed,best,this.p)
    this.alarmUntil=this.elapsed+2.2
    this.refreshTargets()
    this.setSceneModelsVisible(this.visible)
    this.fx.ring(best,.3,3.35,.68,alarmColor)
    this.fx.burst(best,alarmColor,false,.62)
    this.fx.sound('summon',best,.8)
  }
  protected override allowAttack(boss:Battle) { return boss===this.ticket }
  protected override updateBoss(dt:number) {
    this.deployIfReady()
    this.ticket=undefined
    const running=this.activeOpponents.find(threatening)
    if(!running&&this.elapsed>=this.nextTurnAt) {
      this.ticket=this.paperBoss
      if(this.lastStarter===this.paperBoss) {
        for(let i=0;i<this.supports.length;i++){
          const index=(this.supportIndex+i)%this.supports.length
          const add=this.supports[index]
          if(index<this.deployed&&add.ready(this.elapsed,this.p)){this.ticket=add;break}
        }
      }
    }
    super.updateBoss(dt)
    const next=this.activeOpponents.find(threatening)
    if(running&&!next) this.nextTurnAt=this.elapsed+.50
    if(!running&&next) {
      this.lastStarter=next
      if(next!==this.paperBoss) this.supportIndex=(this.supports.indexOf(next as TemplePouSupport)+1)%this.supports.length
    }
  }
  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,targets?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const dealt=super.strikeSecondary(damage,volume,area,targets,spell,context)
    // Same-frame hits get the new target immediately after reaching the exact threshold.
    if(dealt>0)this.deployIfReady()
    return dealt
  }
}
