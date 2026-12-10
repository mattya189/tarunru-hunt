import type { MonsterData } from '../config'
import { defaultFieldId } from '../fields'
import { originalSabotCombat as combat, sabottenanbon, type SabotCombatProfile } from './config'

export const revengeCactus:MonsterData = {
  ...sabottenanbon,
  hp:1000, speed:6,
  ai:{...sabottenanbon.ai,turnSpeed:5.6},
}

export const cactusRevenge:MonsterData = {
  ...revengeCactus, id:'cactus-revenge', name:'サボテンの逆襲', fieldId:defaultFieldId,
}

const attackRate=1.45
export const revengeCombat:SabotCombatProfile = {
  ...combat,
  thorn:{direct:118,blast:112},
  spin:{...combat.spin,count:6,throwRadius:1.45,sweepRadius:3.05,blastRadius:2.95,sweepDamage:44,blastDamage:58,cooldown:23},
  attacks:{
    attack_01:{...combat.attacks.attack_01,rate:attackRate},
    attack_05:{...combat.attacks.attack_05,rate:attackRate,breath:115},
    special_01:{...combat.attacks.special_01,rate:attackRate,breath:118,detonation:125},
  },
}
