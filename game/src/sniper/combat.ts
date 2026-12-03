import { greatsword, greatswordCharge } from '../config'
import { clamp, mix } from '../math'

const originalFullTime=greatswordCharge.fullTime*2
const finalChargeExtension=.40

export const sniperWeapon = {...greatsword,name:'スナイパー'}
export const sniper = {
  fullTime:originalFullTime+finalChargeExtension,
  braceTime:.45,
  autoReleaseTime:originalFullTime+finalChargeExtension+.8,
  manualReloadTime:.70,
  recovery:.68,
  focusReload:5.5,
  partialReload:3.0,
  midReload:4.8,
  quickRecovery:.45,
  quickDamage:34,
  chargeCost:24,
  stepCost:14,
  stepDuration:.28,
  stepDistance:2.45,
  stepCooldown:10,
  retained:.50,
  chargeWalk:1.55,
  idealMin:6.5, idealMax:7.6,
  nearEdge:4.0, nearScale:.23,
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
const curve=[[0,65,.42],[.25,180,.60],[.50,350,.80],[.75,400,.95],[1,1000,1]] as const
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
