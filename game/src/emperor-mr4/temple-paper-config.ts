import type { MonsterData } from '../config'
import { kouper } from '../kouper/config'
import type { HunterId } from '../rankings'

export const mr4TempleKouper:MonsterData={...kouper,id:'emperor-mr4-temple-kouper',hp:3050}
export const mr4TemplePaper:MonsterData={
  ...mr4TempleKouper,id:'emperor-mr4-temple-paper',name:'紙の封印、二度の警報',
}
export const templeReinforcements=[.70,.30] as const
export const templePaperDamage={impact:44,stamp:27,hotStamp:34,attached:34} as const
export const templePouDamage=34
// Quest-only corrections. The playable hunters' base damage is unchanged.
export const templePaperMatchups={
  greatsword:1.16,flare:.855,reaper:.94,prankster:1.47,mimic:.957,sniper:.84,naganotama:.54,tachi:.685,
} satisfies Record<HunterId,number>
