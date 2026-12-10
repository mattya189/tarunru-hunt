import type { EncounterContext } from '../registry'
import { MultiBattle } from '../../multi-battle'
import { GanmelBattle } from '../../ganmel/battle'
import { ganmel } from '../../ganmel/config'
import { greatsword } from '../../config'
import { earthGanmelTrio } from '../../quests'
import { MonsterModel } from '../../monster-model'

export async function create({ field, fieldReady, scope, hunter, fx }: EncounterContext) {
  const [first,second,third]=await Promise.all([
    MonsterModel.load(ganmel),MonsterModel.load(ganmel),MonsterModel.load(ganmel),fieldReady,
  ])
  const opponents=[first,second,third].map(model=>new GanmelBattle(model,hunter,field,fx,greatsword))
  const encounter=new class extends MultiBattle {
    override get secondaryBossHealth() { return this.opponents[1].primaryBossHealth }
    override get tertiaryBossHealth() { return this.opponents[2].primaryBossHealth }
    // All three keep their own unmodified Ganmel behavior and attack timings.
    protected override allowAttack() { return true }
  }(opponents,earthGanmelTrio,[[0,-5],[-5,-2.5],[5,-2.5]],hunter,field,fx,greatsword)
  scope.add(...opponents.map(boss=>boss.warnings.root))
  return encounter
}
