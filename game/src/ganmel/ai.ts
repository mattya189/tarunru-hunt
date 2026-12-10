import { attackIds, type GanmelAttack } from './config'

interface Situation {
  distance: number
  angle: number
  nearTime: number
  awaySpeed: number
  flankSpace: boolean
  forwardSpace: boolean
  chargeSpace: number
  jumpSpace: boolean
  raging: boolean
  berserkUsed: boolean
  aimTrial?: boolean
}

export function chooseAttack(s: Situation, history: readonly GanmelAttack[], ready: (id: GanmelAttack) => boolean) {
  const {distance: d, angle, nearTime, awaySpeed, chargeSpace} = s
  const front = Math.cos(angle)
  const weights: Record<GanmelAttack, number> = {
    slam: d <= 3.3 && front > .25 && s.forwardSpace ? (s.aimTrial ? 16 : 8) + front * 2 : 0,
    offset: s.aimTrial && history.length > 0 && d >= 1.65 && d <= 3.5 && front > .35 && s.forwardSpace && s.flankSpace ? 10 : 0,
    sweep: d <= 3.4 && s.flankSpace ? (front < .5 ? 9 : 3) : 0,
    tremor: d <= 3.7 && nearTime >= 2.65 ? 13 : 0,
    jump: d >= 3.4 && d <= 8.4 && s.jumpSpace ? 8 + Math.max(0, -awaySpeed) : 0,
    charge: d >= 4.1 && d <= 11.5 && chargeSpace >= Math.min(d - .7, 8)
      ? 7 + Math.min(5, Math.max(0, d - 6) + Math.max(0, awaySpeed)) : 0,
    berserk: s.raging && d >= 3.9 && d <= 10 && chargeSpace >= Math.min(d - .55, 7)
      ? (s.berserkUsed ? 24 : 52) : 0,
  }

  let total = 0
  for (const id of attackIds) {
    if (!ready(id) || history[0] === id && history[1] === id) weights[id] = 0
    else {
      if (history[0] === id) weights[id] *= .30
      if (history[1] === id || history[2] === id) weights[id] *= .70
    }
    total += weights[id]
  }
  if (total <= 0) return
  let draw = Math.random() * total
  for (const id of attackIds) {
    draw -= weights[id]
    if (draw < 0) return id
  }
}
