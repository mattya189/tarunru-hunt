import type { SoundCue } from '../battle-audio'
import type { MonsterData } from '../config'
import type { HunterId } from '../rankings'

export const wraith: MonsterData = {
  id:'wraith', name:'オチメガネ', fieldId:'FIELD_006',
  model:'models/wraith/wraith-face.glb', hp:1800, speed:3.15, power:1,
  scale:1.36, yawOffset:0, footOffset:0, radius:1.0,
  parts:[
    {name:'面',bone:'Head',offset:[0,.13,.19],radius:.82,multiplier:1.18,stagger:0},
    {name:'胴',bone:'Body',offset:[0,-.32,0],radius:1.26,multiplier:1,stagger:0},
  ],
  motions:{idle:{clip:'Idle_Float'}},
  flightFloorContact:.01,
  ai:{wake:32,turnSpeed:5.5,stagger:Infinity,topple:Infinity,enabledAttacks:[]},
  rage:{hpRatio:.40,speed:1,tempo:1,chainDelay:0},
}

export const earthWraith:MonsterData={...wraith,id:'earth-wraith',hp:1800}
export const earthWraithTuning={
  narrowRange:1.30, wideRange:1.08, targetClearSeconds:60,
  hunterDamage:{greatsword:1.05,flare:.74,reaper:1.23,prankster:.682,mimic:.475,sniper:1,naganotama:1,tachi:1} satisfies Record<HunterId,number>,
}
export const isWraith=(data:MonsterData)=>data.id===wraith.id || data.id===earthWraith.id

export const wraithVoices = {
  intro:'wraith-voice-intro', ambush:'wraith-voice-ambush', drop:'wraith-voice-drop',
  claws:'wraith-voice-claws', ultimate:'wraith-voice-ultimate',
  rage:'wraith-voice-rage', defeat:'wraith-voice-defeat',
} as const satisfies Record<string,SoundCue>

export const moves = {
  trail:{label:'霧引き', windup:.72, recovery:.84},
  ambush:{label:'裏渡り', windup:.77, recovery:.88, damage:36},
  pull:{label:'霧抜き', windup:.76, recovery:1.04, damage:38},
  thrust:{label:'霧爪突き', windup:.87, recovery:1.12, damage:35, reach:7.6, width:1.95},
  drop:{label:'影落とし', windup:1.02, recovery:1.33, damage:44},
  claws:{label:'双爪返し', windup:.58, second:.64, recovery:.91, damage:33, followup:36},
  ultimate:{label:'三界封霧', seed:.80, sweep:.76, lanes:.60, burst:.92, recovery:2.4, first:12, interval:18, rageInterval:14, sweepDamage:34, laneDamage:39, burstDamage:45},
} as const

export const hover = { lift:.24, bob:.045, frequency:3.6 } as const

export const mist = { radius:1.12, duration:4, exposure:.8, damage:2, ticks:3, tickInterval:.8 } as const
export type WraithMove = keyof typeof moves
