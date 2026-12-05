import type { MonsterData } from '../config'
import { defaultFieldId } from '../fields'
import type { HunterId } from '../rankings'
import { shikouki } from '../shikouki/config'
import { wraith } from '../wraith/config'

export const mr4ShoreWraith:MonsterData={...wraith,id:'emperor-mr4-ochimegane',fieldId:defaultFieldId,hp:1450}
export const mr4ShoreShikouki:MonsterData={...shikouki,id:'emperor-mr4-shikouki',fieldId:defaultFieldId,hp:2180}
export const mr4ShoreDuo:MonsterData={...mr4ShoreWraith,id:'emperor-mr4-shore-duo',name:'引き潮の紫信号'}
export const mr4ShoreDuoDamage={wraith:34,main:44,light:34,crystal:14} as const
// Scales outgoing damage against the two quest opponents only.
export const mr4ShoreDuoMatchups={
  greatsword:.79,flare:.76,reaper:.90,prankster:1.60,mimic:1.18,sniper:1.19,naganotama:.555,tachi:.85,
} satisfies Record<HunterId,number>
