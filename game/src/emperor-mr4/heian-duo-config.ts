import type { MonsterData } from '../config'
import type { HunterId } from '../rankings'
import { revotenshi } from '../revotenshi/config'

export const mr4HeianRevotenshi:MonsterData={
  ...revotenshi,id:'emperor-mr4-heian-revotenshi',fieldId:'FIELD_004',hp:1780,speed:3.25,
  ai:{...revotenshi.ai,turnSpeed:5.4,stagger:240,topple:410},
}
export const mr4HeianDuo:MonsterData={
  ...mr4HeianRevotenshi,id:'emperor-mr4-heian-duo',name:'帰路を塞ぐ翼と掌',
}
export const heianDuoDamage={revMain:44,revWeak:34,galdhand:22} as const
// Calibrate outgoing hunter damage only against this pair.
export const heianDuoMatchups={
  greatsword:.96,flare:.83,reaper:.69,prankster:1.46,mimic:.72,sniper:1.21,naganotama:.465,tachi:.64,
} satisfies Record<HunterId,number>
