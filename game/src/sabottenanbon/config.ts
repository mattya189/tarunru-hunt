import type { MonsterData } from '../config'
import type { AerialTuning } from './aerial-thorns'
import type { SpinTuning } from './spin-thorns'
import events from './attack_events.json'

const maxHp=3500, enrageRatio=.55

export const sabottenanbon: MonsterData = {
  id: events.monster.id, name: events.monster.name, model: 'models/sabottenanbon/model_animated.glb',
  hp: maxHp, speed: 2.3, power: 1, scale: 1, yawOffset: 0, footOffset: .033, radius: .55,
  parts: [
    { name: '頭', bone: 'head', offset: [0,.17,.06], radius: .42, multiplier: 1.35, stagger: 1.35 },
    { name: '胴', bone: 'spine_01', offset: [0,.15,0], radius: .54, multiplier: 1, stagger: 1 },
    { name: '左枝', bone: 'branch_L_02', offset: [.08,.12,0], radius: .35, multiplier: 1, stagger: 1 },
    { name: '右枝', bone: 'branch_R_02', offset: [-.10,.12,0], radius: .35, multiplier: 1, stagger: 1 },
  ],
  ai: {wake:22,turnSpeed:4.2,stagger:175,topple:320,enabledAttacks:[]},
  rage: {hpRatio:enrageRatio,speed:1.15,tempo:1,chainDelay:0},
  motions:{
    idle:{clip:'idle'},walk:{clip:'walk'},run:{clip:'run'},turn:{clip:'turn_left'},turnRight:{clip:'turn_right'},
    roar:{clip:'roar'},enrage:{clip:'enrage'},hit:{clip:'hit_light'},stagger:{clip:'stagger'},
    fall:{clip:'knockdown'},getUp:{clip:'get_up'},defeat:{clip:'death'},
    leap:{clip:'attack_02'},swipe:{clip:'attack_04'},attack_01:{clip:'attack_01'},attack_05:{clip:'attack_05'},special_01:{clip:'special_01'},
  },
}

export type SabotAttack = 'attack_01' | 'attack_05' | 'special_01'
interface ThornWave {
  countPerEmitter:number
  layers:number
  spread:number
  flightRate:number
  blastScale:number
}
interface AttackTuning {
  min:number; max:number; angle:number; cooldown:number; aimUntil:number
  breath:number; detonation:number; rate:number; wave?:ThornWave
}
export interface SabotCombatProfile {
  enrageHp:number; retreatSpeed:number; rageApproachDistance:number
  wakeDelay:number; introRate:number; thornCapacity?:number
  aerial?:AerialTuning
  spin:SpinTuning
  thorn:{direct:number; blast:number}
  attacks:Record<SabotAttack,AttackTuning>
}
// Keep the previous timing and thresholds available to the event encounter.
export const originalSabotCombat:SabotCombatProfile = {
  enrageHp:550,
  retreatSpeed: .82,
  rageApproachDistance: 3.9,
  wakeDelay: .75,
  introRate: 1,
  thorn: {direct:10, blast:16},
  spin: {count:5,throwRadius:1.20,sweepRadius:2.55,blastRadius:2.45,sweepDamage:16,blastDamage:23,cooldown:22},
  attacks: {
    attack_01: {min:1.5,max:5.5,angle:1.0,cooldown:3,aimUntil:.96,breath:0,detonation:0,rate:1},
    attack_05: {min:2,max:4.5,angle:.58,cooldown:7,aimUntil:2.356,breath:9,detonation:0,rate:1},
    special_01:{min:1.1,max:5.5,angle:1.1,cooldown:18,aimUntil:1.5,breath:11,detonation:30,rate:1},
  },
}

const combat:SabotCombatProfile = {
  ...originalSabotCombat, enrageHp:Math.round(maxHp*enrageRatio),
  thorn:{direct:34,blast:39},
  spin:{...originalSabotCombat.spin,sweepDamage:41,blastDamage:48,cooldown:19,end:3.22},
  attacks:{
    attack_01:{...originalSabotCombat.attacks.attack_01,cooldown:2.5,rate:1.08},
    attack_05:{...originalSabotCombat.attacks.attack_05,cooldown:6,rate:1.08,breath:35},
    special_01:{...originalSabotCombat.attacks.special_01,cooldown:15.5,rate:1.06,breath:37,detonation:50},
  },
}

const overgrowthHp=4200
const overgrowth:SabotCombatProfile = {
  ...combat, enrageHp:2800, retreatSpeed:1.05, rageApproachDistance:3.5,
  wakeDelay:.45, introRate:1.5, thornCapacity:512,
  aerial:{cooldown:20.5,ringDamage:45,waveDamage:[47,51],end:4.12},
  thorn:{direct:44,blast:47},
  spin: {count:6,throwRadius:1.35,sweepRadius:2.9,blastRadius:2.85,sweepDamage:47,blastDamage:52,cooldown:14.5,end:3.22},
  attacks:{
    attack_01:{...combat.attacks.attack_01,min:1.1,max:6.2,cooldown:.94,rate:1.70,
      wave:{countPerEmitter:30,layers:3,spread:1.5,flightRate:1.22,blastScale:1.16}},
    attack_05:{...combat.attacks.attack_05,min:1.6,max:4.8,cooldown:3,rate:1.59,breath:45,
      wave:{countPerEmitter:36,layers:4,spread:2.3,flightRate:1.28,blastScale:1.16}},
    special_01:{...combat.attacks.special_01,min:.9,max:6.2,cooldown:9,rate:1.48,breath:48,detonation:55,
      wave:{countPerEmitter:36,layers:4,spread:2.5,flightRate:1.86,blastScale:1.24}},
  },
}
export const sabottenanbonOvergrowth:MonsterData = {
  ...sabottenanbon,
  id:'MON_001_OVERGROWTH', name:'サボッテンアンボン〈狂棘〉',
  hp:overgrowthHp, speed:3.15,
  ai:{...sabottenanbon.ai,turnSpeed:5.4,stagger:260,topple:470},
  rage:{...sabottenanbon.rage,hpRatio:overgrowth.enrageHp/overgrowthHp,speed:1.22},
}

export const sabotProfiles = new Map([
  [sabottenanbon.id,combat],
  [sabottenanbonOvergrowth.id,overgrowth],
])
