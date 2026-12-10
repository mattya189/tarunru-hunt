import { clamp, mix, smooth } from '../math'
import type { GanmelAttack } from './config'

export type AimAttack = 'slam' | 'offset'
export const aimMoves = {
  slam: { windup: 1.35, lock: .32, active: .28, recovery: 2.00, radius: 1.32, damage: 32 },
  offset: { windup: 1.65, lock: .40, active: .34, recovery: 2.25, radius: 1.52, damage: 38 },
} as const
export const aimBaseDamage: Record<Exclude<GanmelAttack, AimAttack>,number> = {
  charge: 44, sweep: 34, jump: 42, berserk: 42, tremor: 0,
}
export type HammerPose = readonly [pitch: number, yaw: number, bank: number, lift: number]
const neutral: HammerPose = [0,0,0,0]
const sample = (a:HammerPose,b:HammerPose,t:number):HammerPose => {
  const u=smooth(clamp(t,0,1))
  return [mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u),mix(a[3],b[3],u)]
}
const load = (side:number):HammerPose => [-.75, -.30*side, -.23*side, 0]
const land = (side:number):HammerPose => [1.47, .48*side, .12*side, 0]

export function hammerTell(t:number, side:number):HammerPose {
  // Lean away, load the head, then hold the silhouette before releasing.
  return t<.68 ? sample(neutral,load(side),t/.68)
    : sample(load(side),[-.80,-.32*side,-.26*side,0],(t-.68)/.32)
}

export function hammerDrop(t:number, side:number):HammerPose {
  // Slow first quarter; accelerate through the drop. Last pose is also sampled for the warning.
  const u=clamp(t,0,1)**2
  const a:HammerPose=[-.80,-.32*side,-.26*side,0], b=land(side)
  return [mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u),0]
}

export function hammerCatch(seconds:number,duration:number,side:number):HammerPose {
  const impact=land(side)
  // The weighted handle catches the rebound at an angle. The head settles
  // around blade height instead of leaving beginners to slash into the floor.
  const rest:HammerPose=[.78,impact[1],impact[2],0]
  if(seconds<.28) {
    const rebound=Math.sin(Math.PI*clamp(seconds/.28,0,1))
    const pose=sample(impact,rest,seconds/.28)
    return [pose[0]-.12*rebound,pose[1],pose[2]+.045*side*rebound,.04*rebound]
  }
  if(seconds<duration-.40)return rest
  return sample(rest,neutral,(seconds-duration+.40)/.40)
}
