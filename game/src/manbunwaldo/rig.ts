import { Group, PropertyBinding, Quaternion, Vector3 } from 'three'
import { clamp, mix, smooth } from '../math'
import { tailBones } from './config'

export interface WyvernPose {
  stride?: number
  gait?: number
  yaw?: number
  roll?: number
  pitch?: number
  crouch?: number
  turn?: number
  jaw?: number
  spread?: number
  flap?: number
  curl?: number
  tailLift?: number
  wave?: number
  brace?: number
  tuck?: number
  tailForce?: number
  time?: number
}

const x = new Vector3(1, 0, 0)
const y = new Vector3(0, 1, 0)
const z = new Vector3(0, 0, 1)

export function prepareWyvern(asset: Group) {
  const rotation = new Quaternion()
  function bind(name: string) {
    const bone = asset.getObjectByName(PropertyBinding.sanitizeNodeName(name))
    if (!bone) throw new Error('マンブンワルドのボーンがありません: ' + name)
    const rest = bone.quaternion.clone()
    return {
      bone,
      twist: (a: number, b: number, c: number) => bone.quaternion.copy(rest)
        .multiply(rotation.setFromAxisAngle(x, a))
        .multiply(rotation.setFromAxisAngle(y, b))
        .multiply(rotation.setFromAxisAngle(z, c)),
      body: (a: number, b: number, c: number) => bone.quaternion.copy(rest)
        .multiply(rotation.setFromAxisAngle(y, a))
        .multiply(rotation.setFromAxisAngle(x, b))
        .multiply(rotation.setFromAxisAngle(z, c)),
    }
  }
  const root = bind('root'), chest = bind('chest'), neck = bind('neck'), head = bind('head'), jaw = bind('jaw')
  const origin = root.bone.position.clone()
  const tail = tailBones.map(bind)
  const sides = (['L', 'R'] as const).map((side, index) => ({
    sign: index ? -1 : 1,
    wing: bind('wing_upper.' + side), elbow: bind('wing_forearm.' + side),
    digits: Array.from({ length: 6 }, (_, i) => bind('wing_digit_0' + (i + 1) + '.' + side)),
    legs: ['fore', 'hind'].map((leg, i) => ({
      direction: i ? -1 : 1,
      upper: bind(leg + '_upper.' + side), lower: bind(leg + '_lower.' + side), foot: bind(leg + '_foot.' + side),
    })),
  }))

  return (pose: WyvernPose) => {
    const { stride = 0, gait = 0, yaw = 0, roll = 0, pitch = 0, crouch = 0, turn = 0, jaw: open = 0,
      spread = 0, flap = 0, curl = 0, tailLift = 0, wave = 0, brace = 0, tuck = 0, tailForce = 0, time = 0 } = pose
    root.body(yaw, pitch, roll)
    root.bone.position.copy(origin).y += crouch + Math.abs(stride) * .08 * (1 - Math.cos(gait * 2))
    const breathing = Math.sin(time * 3.1)
    chest.twist(-.18 * pitch + breathing * .018 - brace * .052, 0, -roll * .33 - tailForce * .094)
    neck.twist(-.31 * pitch + brace * .16, 0, turn * .12 - tailForce * .14)
    head.twist(-.20 * pitch - brace * .08, 0, turn * .10 - tailForce * .11)
    jaw.twist(open, 0, 0)

    for (const side of sides) {
      const { sign } = side
      const wingLoad = flap * .71 - roll * sign * .25
      const membrane = Math.abs(flap) * Math.sin(time * 18 - .55)
      side.wing.twist(sign * (spread * .32 + wingLoad), sign * (spread * .19 - tuck * .13), -sign * (spread * .52 - flap * .17))
      side.elbow.twist(sign * (flap * .20 + membrane * .17), sign * tuck * .14, -sign * spread * .41)
      side.digits.forEach((digit, i) => {
        const flex = flap * (.08 + i * .021) + membrane * (.045 + i * .021)
        digit.twist(sign * flex, 0, sign * (spread * .07 + tuck * .05))
      })
      for (const leg of side.legs) {
        const cycle = gait + (sign * leg.direction > 0 ? 0 : Math.PI)
        const step = Math.sin(cycle)
        const lift = Math.max(0, Math.sin(cycle - .72)) ** 1.6 * Math.abs(stride)
        const plant = brace * (leg.direction > 0 ? .21 : .13)
        leg.upper.twist(stride * step - tuck * .38 - spread * .08 + plant, sign * (turn * .18 + brace * .12), sign * roll * .26)
        leg.lower.twist(-lift * .92 + tuck * .64 + spread * .09 - plant * .43, 0, 0)
        leg.foot.twist(lift * .40 - tuck * .25 + plant * .35, 0, 0)
      }
    }
    // The lash reaches the blade after the root begins turning. The outer joints carry the recoil.
    tail.forEach((joint, i) => {
      const along = i / (tail.length - 1)
      const ripple = Math.sin(time * (wave ? 16 : 3.4) - i * .63)
      const lag = tailForce * Math.cos(along * Math.PI * .92)
      joint.twist(tailLift * mix(.34, .06, along) + ripple * Math.abs(wave) * .045 * along - lag * .046,
        -wave * ripple * .04 * along + lag * .063 * along,
        curl * mix(.245, .11, along) + ripple * (.026 + .105 * wave) * mix(.55, 1.2, along) + lag * .082)
    })
  }
}

export function tailSweep(t: number, contact: number, width: number) {
  const local = (t - contact) / width
  return smooth((local + 1.28) / 2.17) + Math.sin(clamp((local - .65) / 1.4, 0, 1) * Math.PI) * .13
}
