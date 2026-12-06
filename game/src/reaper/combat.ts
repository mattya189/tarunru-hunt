import type { WeaponStrike } from '../config'
import { clamp } from '../math'
import type { MonsterModel } from '../monster-model'

export type Branch = 'bloodArc' | 'pursuit' | 'burial' | 'pin' | 'underworld'
export type BranchButton = 'blood' | 'mark' | 'skill'
export type ReaperIntent = { branch:Branch; target:MonsterModel; swing:number }
export type ReaperStrike = WeaponStrike & { label:string; heal:number; meter:number; branch?:Branch; color?:number }
export const reapCombo: readonly ReaperStrike[] = [
  {label:'刈り裂き',windup:.17,active:.18,recovery:.20,damage:44,lunge:3.1,heal:0,meter:7},
  {label:'返し刈り',windup:.16,active:.19,recovery:.21,damage:50,lunge:3.4,heal:0,meter:8},
  {label:'刈り落とし',windup:.29,active:.22,recovery:.31,damage:70,lunge:3.6,heal:.03,meter:13},
]
export const soulSiphon:ReaperStrike = {label:'魂啜り',windup:.38,active:.25,recovery:.34,damage:68,lunge:0,heal:.12,meter:12}
export const shadowReap:ReaperStrike = {label:'影刈り',windup:.12,active:.21,recovery:.23,damage:70,lunge:6.2,heal:0,meter:10}
export const deathline:ReaperStrike = {label:'死線断ち',windup:.42,active:.26,recovery:.59,damage:225,lunge:4.5,heal:.08,meter:0}
export const markSlash:ReaperStrike = {label:'断命の刻印',windup:.18,active:.17,recovery:.21,damage:26,lunge:3.6,heal:0,meter:0}
export const markReap:ReaperStrike = {label:'刻印回収',windup:.19,active:.21,recovery:.26,damage:42,lunge:3.8,heal:0,meter:0}
export const branches:Record<Branch,ReaperStrike> = {
  bloodArc:{branch:'bloodArc',label:'血鎌斬り',windup:.14,active:.18,recovery:.18,damage:62,lunge:3,heal:0,meter:7,color:0xef244d},
  pursuit:{branch:'pursuit',label:'追命刻印',windup:.17,active:.18,recovery:.22,damage:49,lunge:4,heal:0,meter:3,color:0xc15afe},
  burial:{branch:'burial',label:'魂葬刈り',windup:.23,active:.24,recovery:.35,damage:56,lunge:2,heal:0,meter:0,color:0xef64cf},
  pin:{branch:'pin',label:'影縫い',windup:.19,active:.18,recovery:.24,damage:52,lunge:0,heal:0,meter:5,color:0x9852d8},
  underworld:{branch:'underworld',label:'冥界断ち',windup:.43,active:.29,recovery:.63,damage:295,lunge:4.5,heal:.10,meter:0,color:0xff479f},
}
export const isMarkCut=(strike:ReaperStrike)=>strike===markSlash || strike===branches.pursuit || strike===branches.pin
export const isHarvest=(strike:ReaperStrike)=>strike===markReap || strike===branches.burial
export const branchWindow=.60
export const markCost=.07
export const markDuration=5
export const maxMarkStacks=4
const markCooldown=9
export const bloodCost=.08
export const bloodDuration=4
export const maxSoul=100

export function lowHealthPower(ratio:number) {
  return 1+.30*clamp((.60-ratio)/.35,0,1)
}

export class ReaperCombat {
  soul=0
  bloodUntil=0
  shadowUntil=0
  strike:ReaperStrike=reapCombo[0]
  readonly targets=new Set<object>()
  readonly confirmed=new Set<MonsterModel>()
  swing=0
  endsAt=-Infinity
  hit=false
  harvestStacks=0
  markReadyAt=0
  mark?: { target:MonsterModel; expires:number; stacks:number }
  markTarget?:MonsterModel

  payForMark(elapsed:number, target:MonsterModel) {
    this.markReadyAt=elapsed+markCooldown
    this.markTarget=target
  }

  onMarkHit(target:MonsterModel,elapsed:number) {
    if(isMarkCut(this.strike)) {
      this.mark={target,expires:elapsed+markDuration,stacks:this.strike===markSlash?0:1}
      return 0
    }
    const mark=this.mark
    if(mark?.target!==target) return 0
    if(isHarvest(this.strike)) {
      this.mark=undefined
      return this.strike===branches.burial ? .02+.02*mark.stacks : .02+.015*mark.stacks
    }
    mark.stacks=Math.min(maxMarkStacks,mark.stacks+1)
    return 0
  }

  reset() {
    this.soul=this.bloodUntil=this.shadowUntil=this.markReadyAt=0
    this.mark=this.markTarget=undefined
    this.begin(reapCombo[0])
  }

  get ready() { return this.soul>=maxSoul }
  bloodActive(elapsed:number) { return elapsed<this.bloodUntil }

  interrupt() {
    this.confirmed.clear()
    this.endsAt=-Infinity
    this.shadowUntil=0
  }

  begin(strike:ReaperStrike) {
    this.swing++
    this.interrupt()
    this.strike=strike
    if(!isMarkCut(strike) && !isHarvest(strike)) this.markTarget=undefined
    this.targets.clear()
    this.hit=false
  }

  onDamage() {
    if(this.hit) return 0
    this.hit=true
    this.soul=Math.min(maxSoul,this.soul+this.strike.meter)
    return this.strike.heal
  }
}
