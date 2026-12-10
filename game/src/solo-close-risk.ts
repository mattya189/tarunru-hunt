import type { HunterId } from './rankings'

export const soloRiskUtility={
  swordCounterSuccessCooldown:6.5,
  siphonHeal:.14,
  mimicHealNear:24,mimicHealFar:16,
  tachiReadSuccessCooldown:1.75,tachiRetreatKi:5,
  tamaGuardRoute:.95,
} as const
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(x:number)=>Math.max(0,Math.min(x,1))

// Multipliers are absolute versus the unmodified move. The baseline attack,
// timing, stamina cost and native special bonuses are still computed first.
const contact:Partial<Record<HunterId,Readonly<Record<string,number>>>>={
  greatsword:{
    '引き戻し':1.23,'追撃斬り':1.17,'回避斬り':1.06,'踏み込み斬り':1.10,'旋回斬り':1.14,
    '受け流し斬り':1.19,'反撃斬り':1.23,'剛刃反撃':1.23,
  },
  reaper:{
    '影刈り':1.07,'魂啜り':1.18,'刈り落とし':1.23,'死線断ち':1.33,'冥界断ち':1.36,
    '血鎌斬り':1.24,'魂葬刈り':1.25,'断命の刻印':1.21,'刻印回収':1.21,'追命刻印':1.21,'影縫い':1.21,
  },
  mimic:{'連続噛み':1.16,'飛び噛み':1.11,'巻き込み噛み':1.22,'潜り噛み':1.09,'怨返し':1.21},
  tachi:{
    '踏み込み斬り':1.20,'飛翔斬り':1.11,'断月斬':1.31,'連月斬':1.26,'返し断月斬':1.25,
    '旋花斬':1.16,'抜刀一閃':1.09,'散花離脱斬':1.05,'見切り斬り':1.19,
  },
}
const basic:Partial<Record<HunterId,number>>={greatsword:1.17,reaper:1.17,mimic:1.17,tachi:1.16}
export function soloContactRisk(hunter:HunterId,move:string,charge?:number):number|undefined {
  if(charge!==undefined){
    if(hunter==='greatsword')return charge>=1?1.34:1.23
    if(hunter==='mimic')return charge>=1?1.30:1.22
  }
  return contact[hunter]?.[move]??basic[hunter]
}
export function mimicHealRiskCap(gap:number) {
  return Math.round(lerp(soloRiskUtility.mimicHealNear,soloRiskUtility.mimicHealFar,clamp((gap-2.5)/3)))
}
export function soloTamaRisk(move:string,gap:number):number {
  const t=clamp((gap-2.5)/3)
  if(move==='劇毒')return lerp(1.05,.85,t)
  if(move==='劇毒爆発')return lerp(1.08,.89,t)
  if(move==='劇毒大凝縮')return lerp(1.12,.96,t)
  if(move==='毒返し'||move==='劇毒反発')return lerp(1.05,1,t)
  return 1
}
