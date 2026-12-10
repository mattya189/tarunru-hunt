import type { WeaponData } from '../config'
import type { Effects } from '../effects'
import type { HunterModel } from '../hunter'
import { MultiBattle } from '../multi-battle'
import type { Quality } from '../ui'
import type { Arena } from '../world'
import type { SabotBattle } from './battle'
import { cactusRevenge } from './revenge-config'

export class CactusRevengeBattle extends MultiBattle {
  onEncounterQuality(quality:'low'|'medium'|'high') { this.setQuality(quality) }
  get bloomRuntimes() { return this.attackRuntimes }
  constructor(private readonly cacti:readonly SabotBattle[],hunter:HunterModel,arena:Arena,fx:Effects,weapon:WeaponData) {
    super(cacti,cactusRevenge,[[-5.6,-1.2],[0,-4],[5.6,-1.2]],hunter,arena,fx,weapon)
  }

  override get primaryBossHealth() {
    return {
      name:`サボッテンアンボン · 残り${this.reticleTargets.length}体`,
      hp:this.bossHp,max:this.opponents.length*this.monster.data.hp,
    }
  }

  override update(...args:Parameters<MultiBattle['update']>) {
    for(const cactus of this.cacti) cactus.trackHunter()
    super.update(...args)
  }

  setQuality(quality:Quality) {
    for(const cactus of this.cacti) cactus.attacksRuntime.setQuality(quality)
  }

  get attackRuntimes() { return this.cacti.map(cactus=>cactus.attacksRuntime) }

  protected override allowAttack() { return true }
  protected override syncBossHealth() {
    this.bossHp=this.opponents.reduce((hp,boss)=>hp+boss.bossHp,0)
  }

  override reset() {
    super.reset()
    if(this.opponents) this.syncBossHealth()
  }
}
