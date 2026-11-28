import type { MonsterData } from '../config'
import { defaultFieldId } from '../fields'
import { combat, sabottenanbon, type SabotCombatProfile } from './config'

export const revengeCactus:MonsterData = {
  ...sabottenanbon,
  speed:6,
  ai:{...sabottenanbon.ai,turnSpeed:5.6},
}

export const cactusRevenge:MonsterData = {
  ...revengeCactus, id:'cactus-revenge', name:'サボテンの逆襲', fieldId:defaultFieldId,
}

const attackRate=1.45
export const revengeCombat:SabotCombatProfile = {
  ...combat,
  thorn:{direct:118,blast:112},
  attacks:{
    attack_01:{...combat.attacks.attack_01,rate:attackRate},
    attack_05:{...combat.attacks.attack_05,rate:attackRate,breath:115},
    special_01:{...combat.attacks.special_01,rate:attackRate,breath:118,detonation:125},
  },
}
