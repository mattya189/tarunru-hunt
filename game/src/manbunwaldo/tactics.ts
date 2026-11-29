import { flight, type WyvernMove } from './config'

type Tactics = {
  distance: number; angle: number; flank: number; radialSpeed: number; shots: number
  magic: boolean; reaper: boolean; drinking: boolean; edge: number; bossEdge: number
  ice: boolean; dodges: number
}

const chains: Partial<Record<WyvernMove, readonly WyvernMove[]>> = {
  thrust: ['double'], double: ['fracture', 'slam'], reverse: ['wave'], spin: ['breath'], fracture: ['drop'],
}

export function chooseMove(t: Tactics, ready: (id: WyvernMove) => boolean, recent: readonly WyvernMove[]) {
  const { distance: d, angle, flank, radialSpeed, shots, magic, reaper, drinking, edge, bossEdge, ice, dodges } = t
  const close = d < 6.8
  const front = angle < .86
  const safe = edge > 4
  const flyScale = ice ? 1.5 : 1
  const scores: Partial<Record<WyvernMove, number>> = {
    double: close && d > 2 ? 3.5 + 2.3 * Number(angle > .65) + flank * .38 + Number(reaper) * .45 : 0,
    slam: close && front && d > 2.5 ? 3.9 + Number(drinking) * 2.8 + Math.abs(dodges) * 1.65 : 0,
    spin: d > 2 && d < 7 && safe ? 2.5 + Math.min(4, angle * 1.75 + flank) : 0,
    wave: d > 5.4 && d < 22 && angle < 1.2 ? 2.3 + (magic ? 1.3 : 0) + Math.min(2.4, shots * .65) +
      Math.max(0, radialSpeed) * .29 + Number(drinking) * 1.75 : 0,
    reverse: d < 5 && d > 1.6 && bossEdge > 6 && safe ? (2.8 + Math.max(0, -radialSpeed) * .39) * flyScale : 0,
    thrust: d > 2.5 && d < 7 && angle < .68 ? 4.4 + Math.max(0, -radialSpeed) * .31 : 0,
    breath: d < 7.4 && angle < .9 ? 4.45 + Number(drinking) * 2.25 : 0,
    fracture: ice && d > 1.9 && d < 7.6 && safe ? 5.15 + flank * .44 + Math.abs(dodges) : 0,
    drop: ice && d > 4 && d < 13 && safe && bossEdge > 4 ? (2.35 + Number(drinking) * 1.25) * flyScale : 0,
  }
  let best: WyvernMove | undefined
  let bestScore = d > 8 ? 3.6 : 2.25
  for (const id of Object.keys(scores) as WyvernMove[]) {
    const score = scores[id]
    if (!score || !ready(id) || id === recent[0] || flight(id) && recent[0] && flight(recent[0])) continue
    const value = score + Math.random() * 1.35 - (recent.includes(id) ? 1.35 : 0)
    if (value > bestScore) { best = id; bestScore = value }
  }
  return best
}

export function comboMove(id: WyvernMove, ice: boolean, count: number, distance: number) {
  if (count >= (ice ? 3 : 2)) return
  return chains[id]?.find(next => (next !== 'drop' && next !== 'fracture' || ice) &&
    (next !== 'slam' || !ice) && distance < (next === 'wave' || next === 'drop' ? 13 : 7))
}
