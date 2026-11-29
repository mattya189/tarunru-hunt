import type { WeaponStrike } from '../config'
import { clamp } from '../math'

type ReaperStrike = WeaponStrike & { label:string; heal:number; meter:number }
export const reapCombo: readonly ReaperStrike[] = [
  {label:'刈り裂き',windup:.17,active:.18,recovery:.20,damage:39,lunge:3.1,heal:0,meter:7},
  {label:'返し刈り',windup:.16,active:.19,recovery:.21,damage:44,lunge:3.4,heal:0,meter:8},
  {label:'刈り落とし',windup:.29,active:.22,recovery:.31,damage:63,lunge:3.6,heal:.03,meter:13},
]
export const soulSiphon:ReaperStrike = {label:'魂啜り',windup:.38,active:.25,recovery:.34,damage:58,lunge:0,heal:.12,meter:12}
export const shadowReap:ReaperStrike = {label:'影刈り',windup:.12,active:.21,recovery:.23,damage:61,lunge:6.2,heal:0,meter:10}
export const deathline:ReaperStrike = {label:'死線断ち',windup:.42,active:.26,recovery:.59,damage:225,lunge:4.5,heal:.08,meter:0}
export const bloodCost=.10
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
  hit=false

  reset() {
    this.soul=this.bloodUntil=this.shadowUntil=0
    this.begin(reapCombo[0])
  }

  get ready() { return this.soul>=maxSoul }
  bloodActive(elapsed:number) { return elapsed<this.bloodUntil }

  begin(strike:ReaperStrike) {
    this.strike=strike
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
