import type { Vector3, Scene } from 'three'
import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import type { HunterModel } from '../hunter'
import type { KouperBattle } from '../kouper/battle'
import { MultiBattle } from '../multi-battle'
import type { RavenBattle } from '../raven/battle'
import type { Quality } from '../ui'
import type { Arena } from '../world'
import { paperAndRaven } from './config'

export class DuoBattle extends MultiBattle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.setQuality(quality) }
  onEncounterFrame(dt:number,active:boolean) { this.frame(dt,active) }
  constructor(private readonly paperBoss:KouperBattle, private readonly ravenBoss:RavenBattle,
    hunter:HunterModel,arena:Arena,fx:Effects,weapon:WeaponData) {
    super([paperBoss,ravenBoss],paperAndRaven,[[-5.4,-2.5],[5.4,-2.5]],hunter,arena,fx,weapon)
  }

  attach(scene:Scene) {
    scene.add(this.paperBoss.visuals.root,this.ravenBoss.visuals.root)
  }

  override get secondaryBossHealth() {
    return {name:this.ravenBoss.monster.data.name,hp:this.ravenBoss.bossHp,max:this.ravenBoss.monster.data.hp}
  }
  override get statusNotice() { return this.paperBoss.statusNotice }
  protected override onDodge(direction:Vector3) { this.paperBoss.notifyOpponentDodge(direction) }

  setQuality(quality:Quality) { this.paperBoss.visuals.quality=quality }

  frame(dt:number,active:boolean) {
    this.paperBoss.frame(dt,active && !this.paperBoss.outcome)
  }
}
