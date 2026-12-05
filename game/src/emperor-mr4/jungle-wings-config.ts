import type { MonsterData } from '../config'
import type { HunterId } from '../rankings'
import { mr4JungleVariant } from '../revotenshi/config'

export const mr4JungleWings:MonsterData={
  ...mr4JungleVariant,id:'emperor-mr4-jungle-wings',name:'梢に潜む三つの影',
}
export const jungleWingTuning={
  attackTempo:1.05,weak:34,main:44,
  // Calibrate damage against this trio only. Hunter base stats stay untouched.
  hunterDamage:{greatsword:1.01,flare:.70,reaper:.73,prankster:2.03,mimic:.885,sniper:1.80,naganotama:.33,tachi:.395} satisfies Record<HunterId,number>,
}
