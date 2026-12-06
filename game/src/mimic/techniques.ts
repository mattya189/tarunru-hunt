import { clamp } from '../math'

export type Opening = 'bite' | 'heavy' | 'guard' | 'roll'
export type BiteMove = 'double' | 'leap' | 'sweep' | 'low' | 'revenge'
export type CastMove = 'cast' | 'follow' | 'assault' | 'reply'
export type Move = BiteMove | CastMove
export const leapCooldown = 7
export const holdThreshold = .18
export const spec = {
  double: { label:'連続噛み', duration:.60, cost:8, damage:37 },
  leap: { label:'飛び噛み', duration:.75, cost:12, damage:65 },
  sweep: { label:'巻き込み噛み', duration:.65, cost:12, damage:80 },
  low: { label:'潜り噛み', duration:.50, cost:10, damage:75 },
  revenge: { label:'怨返し', duration:.58, cost:12, damage:125 },
  cast: { label:'メガネ様', duration:.24, release:.105 },
  follow: { label:'追撃召喚', duration:.15, release:.055 },
  assault: { label:'強襲召喚', duration:.20, release:.08 },
  reply: { label:'即応召喚', duration:.12, release:.045 },
} as const
export const jumps = {
  leap:{from:.13,to:.43,distance:3.5}, low:{from:.035,to:.34,distance:3},
  revenge:{from:.16,to:.35,distance:2.5},
} as const
export const contacts:Record<BiteMove,readonly (readonly [number,number,number])[]> = {
  double:[[.115,.20,37],[.35,.44,45]], leap:[[.30,.43,65]], sweep:[[.12,.46,80]],
  low:[[.17,.34,75]], revenge:[[.30,.39,125]],
}
export function sweepYaw(t:number) {return (clamp((t-.12)/.34,0,1)*2-1)*110*Math.PI/180}
export function routeCast(context?:Opening):CastMove {
  return context==='bite'?'follow':context==='heavy'?'assault':context==='guard'?'reply':'cast'
}
export function routeLeap(context?:Opening):BiteMove {
  return context==='bite'?'sweep':context==='guard'?'revenge':context==='roll'?'low':'leap'
}
export function isCast(move:Move):move is CastMove {return 'release' in spec[move]}
