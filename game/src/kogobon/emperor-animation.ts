import { AnimationClip, Euler, NumberKeyframeTrack, Quaternion, QuaternionKeyframeTrack } from 'three'

// Normalized time, five morph weights, then pitch/yaw/roll in radians.
type Pose = readonly [number, number, number, number, number, number, number, number, number]

function motion(name: string, poses: readonly Pose[]) {
  const time = poses.map(pose => pose[0])
  const euler = new Euler(0, 0, 0, 'YXZ')
  const quaternion = new Quaternion()
  return new AnimationClip(name, 1, [
    new NumberKeyframeTrack('elastic_body.morphTargetInfluences', time, poses.flatMap(pose => pose.slice(1, 6))),
    new QuaternionKeyframeTrack('motion_root.quaternion', time, poses.flatMap(pose =>
      quaternion.setFromEuler(euler.set(pose[6], pose[7], pose[8])).toArray())),
  ])
}

export function kogobonEmperorClips() {
  const neutral = [0, 0, 0, 0, 0, 0, 0, 0, 0] as const
  return [
    motion('emperor_sweep_prep', [
      neutral, [.4,.18,0,0,.10,.14,.06,-.28,.10], [1,.28,0,0,.16,.29,.18,-.66,.18],
    ]),
    motion('emperor_sweep', [
      [0,.28,0,0,.16,.29,.18,-.66,.18], [.16,0,.32,.13,0,.23,.25,.56,-.24],
      [.38,.18,.04,0,.14,.08,.11,.44,-.14], [.79,.18,.19,.11,.12,.11,.13,0,0],
      [1,.12,0,0,.08,0,.06,0,0],
    ]),
    motion('emperor_crouch', [
      neutral, [.32,.30,0,0,.26,.19,.27,0,-.19], [.52,.46,0,0,.32,.18,.25,0,-.08],
      [1,.56,0,.09,.35,.03,.31,0,0],
    ]),
    motion('emperor_charge', [
      [0,.56,0,.09,.35,.03,.31,0,0], [.3,.10,.34,0,.14,.12,.51,0,0],
      [.75,.20,.28,0,.21,.05,.52,0,0], [1,.33,0,0,.38,.11,.57,0,-.06],
    ]),
    motion('emperor_brake', [
      [0,.33,0,0,.38,.11,.57,0,-.06], [.32,.37,0,0,.29,.21,.41,0,.14],
      [.65,.12,.16,0,.14,.19,-.18,0,-.09], [1,0,0,0,0,0,0,0,0],
    ]),
    motion('emperor_crush', [
      [0,.22,0,.26,0,0,.08,0,0], [.15,0,.22,.6,0,.06,-.19,0,0],
      [.62,0,.51,.28,0,.04,-.49,0,0], [.86,.30,0,.20,.66,0,.43,0,0],
      [1,.19,0,0,.24,0,.21,0,0],
    ]),
    motion('emperor_roar', [
      neutral, [.36,.46,0,.22,.18,0,.12,0,0], [.75,0,.43,.68,0,.11,-.42,0,0],
      [1,0,.29,.60,0,.06,-.33,0,0],
    ]),
    motion('emperor_final', [
      [0,0,.29,.60,0,.06,-.33,0,0], [.08,0,.25,.68,0,.16,-.40,0,.08],
      [.35,0,.22,.61,0,.18,-.30,-.18,.11], [.62,0,.22,.63,0,.19,-.31,.18,-.11],
      [.83,0,.55,.33,0,0,-.49,0,0], [.94,.30,0,.18,.75,0,.54,0,0],
      [1,.36,0,0,.58,0,.37,0,0],
    ]),
  ]
}
