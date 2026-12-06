import { greatsword } from '../config'
export const naganotamaWeapon={...greatsword,name:'長野玉'}
export const naganotama={
  hold:.70, duration:5, radius:6, finalRadius:2, blastRadius:4, warning:1,
  tick:.50, poisonDamage:36, blastDamage:142, cooldown:11, fatigue:1, fieldCost:22,
  walkScale:.90, stepDistance:2.65, stepDuration:.25, stepCost:10,
  beamCost:9, beamTime:.86, beamMin:28, beamMax:108, beamRange:14, beamRecovery:.49,
  color:0xcf68fb, blastColor:0xd4ff81,
}

export type TamaButton = 'charge' | 'condense'
export const arts = {
  orb:      { label:'毒玉射出', short:'毒玉', icon:'●', damage:60, times:[.18], duration:.45 },
  twin:     { label:'毒光追撃', short:'追撃', icon:'••', damage:49, times:[.12,.28], duration:.48 },
  reverse:  { label:'反転毒弾', short:'反転弾', icon:'↶', damage:65, times:[.15], duration:.45 },
  counter:  { label:'毒返し', short:'毒返し', icon:'↗', damage:90, times:[.14], duration:.48 },
  scatter:  { label:'劇毒拡散弾', short:'拡散弾', icon:'✣', damage:75, times:[.20], duration:.52 },
  pulse:    { label:'毒素凝縮', short:'凝縮', icon:'◇', damage:70, times:[.30], duration:.65 },
  line:     { label:'毒線破裂', short:'毒線', icon:'➤', damage:122, times:[.26], duration:.62 },
  remote:   { label:'毒玉凝縮', short:'遠隔爆破', icon:'◎', damage:133, times:[.25], duration:.55 },
  repel:    { label:'劇毒反発', short:'反発', icon:'◉', damage:130, times:[.22], duration:.60 },
  collapse: { label:'劇毒大凝縮', short:'大爆破', icon:'✴', damage:142, times:[.35], duration:.35 },
} as const
export type TamaArt = keyof typeof arts
export const tamaSlots = { charge:{ cost:8, cooldown:5 }, condense:{ cost:12, cooldown:9 } }
export function tamaBranch(slot:TamaButton,field:boolean,mark:boolean,guard:boolean,beam:boolean,dodge:boolean):TamaArt {
  if(slot==='charge') return field?'scatter':guard?'counter':beam?'twin':dodge?'reverse':'orb'
  return field?'collapse':mark?'remote':guard?'repel':beam?'line':'pulse'
}
// The live field ticks at 0.5 through 4.5 s. Its fifth second belongs to the explosion.
export const fieldPulses=Math.ceil(naganotama.duration/naganotama.tick)-1
export function collapseDamage(delivered:number) {
  const undelivered=Math.min(1,Math.max(0,fieldPulses-delivered)/fieldPulses)
  return naganotama.blastDamage+Math.round(66*undelivered)
}
