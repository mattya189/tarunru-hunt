import { attackIds, attacks, type MudAttack } from './config'

interface Situation {
  distance: number
  angle: number
  flankTime: number
  retreat: number
  mud: number
  meter: number
  chargeSpace: number
  rollSpace: number
  solo?: { sweep:boolean; nearWall:boolean; lateral:number }
  tactics?: { lateral:number; committed:boolean; edge:number }
}

export function chooseAttack(s: Situation, history: readonly MudAttack[], ready: (id: MudAttack) => boolean) {
  const front = s.angle < .75
  const flank = s.angle > .78 && s.angle < 1.98
  let recentMud = 0
  for (let i=0; i<Math.min(2,history.length); i++) if (attacks[history[i]].mud) recentMud++
  const scores: Record<MudAttack, number> = {
    bite: front && s.distance < 4.45 ? 6.1 + s.mud * .21 : 0,
    press: front && s.distance < 5.25 ? 6.3 : 0,
    charge: front && s.distance > 4.25 && s.distance < 18 && s.chargeSpace > Math.min(6, s.distance - 1)
      ? 5 + s.retreat * .19 : 0,
    spit: front && s.distance > 6.2 && s.distance < 20 ? 5.7 - s.retreat * .10 : 0,
    roll: flank && s.distance < 4.4 && s.flankTime > .78 && s.rollSpace > 2.5 ? 8.5 : 0,
    sweep: 0,
    scatter: s.angle < 1.98 && s.distance < 10 && s.mud < 5 ? 7.7 - s.mud * .7 : 0,
  }
  if(s.tactics) {
    const {lateral,committed,edge}=s.tactics
    if(scores.charge) scores.charge+=Math.max(0,s.retreat)*.48+(committed?1.2:0)
    if(scores.press) scores.press+=committed?3.2:Math.abs(lateral)*.22
    if(scores.spit) scores.spit+=Math.abs(lateral)*.53+(edge<5?1.5:0)+(s.meter>=60?1.6:0)
    if(scores.scatter) scores.scatter+=s.meter>=55?1.3:0
    if(flank && s.distance<4.4 && s.flankTime>.29 && s.rollSpace>2.5)
      scores.roll=8.9+Math.abs(lateral)*.24
  }
  if (s.solo) {
    const {sweep,nearWall,lateral}=s.solo
    // Read movement, not button input; the stronger multi-boss mode remains separate.
    if (scores.charge) scores.charge += s.retreat > 1.15 ? 3.4 : Math.abs(lateral)>1.7 ? -1.2 : .3
    if (scores.spit) scores.spit += Math.min(2.5,Math.abs(lateral)*.68)
    if (scores.roll && s.flankTime>.88) scores.roll+=1.4
    if (sweep && s.distance>2.2 && s.distance<7.75) scores.sweep = 8.8+Math.min(2,Math.abs(lateral)*.54)
    if (nearWall) {
      scores.charge=0; scores.roll=0; scores.scatter=0
      if (scores.spit) scores.spit-=1.15 // Placement still has to leave a dry route.
    }
  }
  let best: MudAttack | undefined
  let high = 0
  for (const id of attackIds) {
    if (scores[id] <= 0 || !ready(id) || (history[0] === id && history[1] === id)) continue
    const score = scores[id] - (history[0] === id ? 2.1 : 0)
      + (attacks[id].mud ? (s.meter >= 80 ? 1.35 : 0) - recentMud * .64 - s.mud * .09 : 0)
    if (score > high) { high = score; best = id }
  }
  return best
}
