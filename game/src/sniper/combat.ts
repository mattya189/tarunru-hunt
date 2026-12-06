import { greatsword, greatswordCharge } from '../config'
import { clamp, mix } from '../math'

const originalFullTime=greatswordCharge.fullTime*2


export const sniperWeapon = {...greatsword,name:'スナイパー'}
export const sniper = {
  fullTime:3,
  manualReloadTime:.70,
  recovery:.68,
  focusReload:4.2,
  partialReload:2.6,
  midReload:3.9,
  focusDamage:600,
  quickRecovery:.45,
  quickDamage:52,
  chargeCost:21,
  stepCost:14,
  stepDuration:.28,
  stepDistance:2.45,
  stepCooldown:15,
  stepChargeCost:.70,
  stepDamageCap:300,
  holdGrace:1,
  decayPerSecond:.05,
  idealMin:6, idealMax:8,
  nearEdge:4.0, nearScale:.44,
  middleScale:.65, minimumScale:.35,
  color:0x81ecff,
} as const

export function sniperReloadTime(charge:number) {
  const ratio=clamp(charge,0,1)
  const lightReload=mix(sniper.partialReload,sniper.focusReload,.5**3)
  if(ratio<=.5) return mix(sniper.partialReload,sniper.focusReload,ratio**3)
  if(ratio<=.75) return mix(lightReload,sniper.midReload,(ratio-.5)/.25)
  return mix(sniper.midReload,sniper.focusReload,(ratio-.75)/.25)
}

const finalPhaseRatio=.75
const finalPhaseStart=originalFullTime*finalPhaseRatio

export function sniperChargeRatio(time:number) {
  const t=time+1e-9
  if(t<=finalPhaseStart) return clamp(t/originalFullTime,0,finalPhaseRatio)
  return mix(finalPhaseRatio,1,clamp((t-finalPhaseStart)/(sniper.fullTime-finalPhaseStart),0,1))
}

export function sniperChargeTime(ratio:number) {
  const r=clamp(ratio,0,1)
  return r<=finalPhaseRatio ? r*originalFullTime
    : mix(finalPhaseStart,sniper.fullTime,(r-finalPhaseRatio)/(1-finalPhaseRatio))
}
const curve=[[0,65,.42],[.25,170,.60],[.50,300,.80],[.75,420,.95],[1,sniper.focusDamage,1]] as const
export function sniperShot(charge:number) {
  const ratio=clamp(charge,0,1)
  const i=Math.max(1,curve.findIndex(([threshold])=>ratio<=threshold))
  const [a,da,pa]=curve[i-1], [b,db,pb]=curve[i]
  const weight=(ratio-a)/(b-a)
  return {damage:mix(da,db,weight),chance:mix(pa,pb,weight)}
}

export function sniperDistanceScale(distance:number) {
  if(distance<sniper.idealMin) return mix(sniper.nearScale,1,clamp((distance-sniper.nearEdge)/(sniper.idealMin-sniper.nearEdge),0,1))
  if(distance<=sniper.idealMax) return 1
  if(distance<=12) return mix(1,sniper.middleScale,(distance-sniper.idealMax)/(12-sniper.idealMax))
  return mix(sniper.middleScale,sniper.minimumScale,clamp((distance-12)/7,0,1))
}

export const sniperExtraDamage={observe:74,recoil:55} as const
export type SniperOrigin = 'quick' | 'step' | 'dodge' | 'scan'
export type SniperSkill = 'step' | 'recoil' | 'escape' | 'scan' | 'observe' | 'evadeScan'
export const sniperSkills = {
  step: { duration:sniper.stepDuration, travel:sniper.stepDistance, event:0 },
  recoil: { duration:.28, travel:2.45, event:.08 },
  escape: { duration:.40, travel:3.5, event:0 },
  scan: { duration:.35, travel:0, event:.35 },
  observe: { duration:.35, travel:0, event:.13 },
  evadeScan: { duration:.20, travel:0, event:.20 },
} as const
export const analysis = { cost:8, cooldown:12, duration:8, bonus:.10, chainBonus:.05, window:.8 } as const
export function sniperAccuracy(ratio:number, linked:boolean, analyzed:boolean) {
  if(ratio>=1) return 1
  return Math.min(.99,sniperShot(ratio).chance+(analyzed?analysis.bonus:linked?analysis.chainBonus:0))
}
