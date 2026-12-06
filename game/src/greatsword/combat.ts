import { greatswordCharge, type WeaponStrike } from '../config'

export const swordInputs = ['attack','charge','skill','mark'] as const
export type SwordInput = typeof swordInputs[number]
type Origin = 'normal' | 'step' | 'full' | 'perfect' | 'roll' | 'pursuit'
export type SwordArt = 'linked' | 'wheel' | 'parry' | 'pursuit' | 'rushCharge' | 'lift' | 'retort' | 'rollSlash' | 'counter'
export type SwordSwing = 'pursuit' | 'lift' | 'retort' | 'rollSlash' | 'counterHit' | 'parryHit'
export type SwordPose = SwordArt | SwordSwing

const routes: Record<Origin, Partial<Record<SwordInput,SwordArt>>> = {
  normal:{charge:'linked',skill:'wheel',mark:'parry'}, step:{attack:'pursuit',charge:'rushCharge'},
  full:{attack:'lift'}, perfect:{mark:'retort'}, roll:{attack:'rollSlash'}, pursuit:{charge:'linked'},
}
export const swordNames: Record<SwordPose,string> = {
  linked:'連携溜め',wheel:'旋回斬り',parry:'受け流し',pursuit:'追撃斬り',rushCharge:'突進溜め',
  lift:'引き戻し',retort:'剛刃反撃',rollSlash:'回避斬り',counter:'反撃斬り',counterHit:'反撃斬り',parryHit:'受け流し斬り',
}
export const swordStrikes:Record<SwordSwing,WeaponStrike> = {
  pursuit:{damage:58,windup:.14,active:.17,recovery:.24,lunge:3.4},
  lift:{damage:72,windup:.21,active:.21,recovery:.28,lunge:2.4},
  retort:{damage:108,windup:.13,active:.20,recovery:.27,lunge:3.6},
  rollSlash:{damage:45,windup:.16,active:.17,recovery:.22,lunge:2.5},
  counterHit:{damage:120,windup:.19,active:.20,recovery:.26,lunge:4.3},
  parryHit:{damage:120,windup:.16,active:.22,recovery:.27,lunge:3.7},
}
export const linkedCharge = {...greatswordCharge,fullTime:.95,fullPower:4.18,
  partialTime:greatswordCharge.partialTime*.95/greatswordCharge.fullTime,
  autoReleaseTime:greatswordCharge.autoReleaseTime*.95/greatswordCharge.fullTime}
export const counterTiming={startup:.18,parryStartup:.08,active:.45,miss:.35,cooldown:8}
const followupGrace = {normal:.60,step:.60,full:.60,perfect:.80,roll:.65,pursuit:.60} satisfies Record<Origin,number>
export const swordCost=(key:SwordInput,art?:SwordArt)=>key==='attack'?5:key==='charge'?12:key==='mark'?(art==='retort'?10:20):0

export class SwordCombat {
  pose?:SwordPose
  side=1
  heading=0
  counterReady=0
  opening=Infinity
  closing=-Infinity
  origin?:Origin
  released=false

  clear() {
    this.pose=this.origin=undefined
    this.opening=Infinity
    this.closing=-Infinity
    this.released=false
  }
  window(origin:Origin,now:number,duration:number,activeEnd:number) {
    this.origin=origin
    this.opening=now+Math.max(activeEnd,duration-.12)
    this.closing=now+duration+followupGrace[origin]
  }
  route(key:SwordInput,now:number) {
    if(this.origin && now+1e-9>=this.opening && now<=this.closing+1e-9) return routes[this.origin][key]
  }
}
