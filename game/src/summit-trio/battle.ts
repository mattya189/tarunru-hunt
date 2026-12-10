import type { Scene, Vector3 } from 'three'
import type { Battle, SecondaryStrike } from '../battle'
import type { HitVolume } from '../flare/combat'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import type { HunterModel } from '../hunter'
import type { KabamagiaBattle } from '../kabamagia/battle'
import { mudRules } from '../kabamagia/config'
import { MultiBattle } from '../multi-battle'
import type { ShikoukiBattle } from '../shikouki/battle'
import type { Quality } from '../ui'
import type { WandaBattle } from '../wanda/battle'
import type { Arena } from '../world'
import { summitTrio } from './config'

const supportDelay=.5
const active=(b:Battle)=>!b.outcome && (b.bossState==='windup'||b.bossState==='attack'||b.bossState==='rage')

export class SummitTrioBattle extends MultiBattle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.setQuality(quality) }
  private slot?:Battle
  private cursor=0
  private idleTime=0
  private supportUnlockAt=0

  constructor(private readonly monarch:WandaBattle,private readonly machine:ShikoukiBattle,
    private readonly hippo:KabamagiaBattle,hunter:HunterModel,arena:Arena,fx:Effects,weapon:WeaponData) {
    super([monarch,machine,hippo],summitTrio,[[0,.5],[-7,-3],[7,-3]],hunter,arena,fx,weapon)
  }

  override reset() {
    super.reset()
    this.slot=undefined
    this.cursor=this.idleTime=this.supportUnlockAt=0
  }

  attach(scene:Scene) { scene.add(this.monarch.visuals.root,this.machine.visuals.root,this.hippo.visuals.root) }
  setQuality(quality:Quality) { this.monarch.visuals.quality=quality==='minimum'?'low':quality }

  override get cameraMonster() { return this.selectedLockTarget??(!this.monarch.outcome?this.monster:super.cameraMonster) }
  override get secondaryBossHealth() { return this.machine.primaryBossHealth }
  override get tertiaryBossHealth() { return this.hippo.primaryBossHealth }
  override get bossResource() { return this.hippo.outcome?undefined:this.hippo.bossResource }
  override get mudSeconds() { return this.hippo.mudSeconds }
  override get fieldDarkness() { return this.monarch.fieldDarkness }
  override get rageLabel() { return this.monarch.rage && !this.monarch.outcome?this.monarch.rageLabel:this.machine.rage && !this.machine.outcome?this.machine.rageLabel:this.hippo.rageLabel }
  protected override get walkingScale() { return this.mudSeconds>0?mudRules.walk:1 }
  protected override onDodge(direction:Vector3) { this.monarch.notifyOpponentDodge(direction) }

  protected override strikeSecondary(damage:number,volume?:HitVolume,area=false,hitTargets?:Set<object>,spell?:string,context?:SecondaryStrike) {
    const dealt=super.strikeSecondary(damage,volume,area,hitTargets,spell,context)
    return dealt+(!this.machine.outcome && !context?.target && (area||!dealt)
      ?this.machine.strikeCrystals(damage,volume,area,hitTargets,point=>this.strikeDistanceSquared(point)):0)
  }

  protected override allowAttack(boss:Battle) { return boss===this.slot }

  protected override updateBoss(dt:number) {
    // Wanda gets two turns for every one from each companion. Never let a
    // new windup crowd its ultimates or the punish windows after them.
    const wandaWasAttacking=this.monarch.bossState==='attack'
    const blocker=this.opponents.some(active) || this.monarch.reservesAttackWindow ||
      this.machine.reservesAttackWindow || this.hippo.reservesAttackWindow
    const order=[this.monarch,this.machine,this.monarch,this.hippo]
    this.slot=undefined
    if(!blocker) {
      for(let i=0;i<order.length;i++) {
        const candidate=order[this.cursor]
        if(!candidate.outcome) {
          if(candidate===this.monarch || this.elapsed>=this.supportUnlockAt) this.slot=candidate
          break
        }
        this.cursor=(this.cursor+1)%order.length
      }
      if(this.slot) this.idleTime+=dt
    }
    super.updateBoss(dt)
    // In rage, Wanda's ordinary recovery can end before the support delay.
    if(wandaWasAttacking && this.monarch.bossState==='recovery') this.supportUnlockAt=this.elapsed+supportDelay
    if(this.slot && (active(this.slot) || this.idleTime>=1.18)) {
      this.cursor=(this.cursor+1)%order.length
      this.idleTime=0
    }
  }
}
