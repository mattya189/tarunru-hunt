import type { MonsterData } from '../config'

export const tailBones = [
  'tail_01', 'tail_02', 'tail_03', 'tail_04', 'tail_05', 'tail_06', 'tail_07', 'tail_08', 'tail_blade',
] as const

export const manbunwaldo: MonsterData = {
  id: 'manbunwaldo', name: 'マンブンワルド', fieldId: 'FIELD_004',
  model: 'models/manbunwaldo/ember-wyvern.glb', bgm: 'seijin-shikkaku.m4a', hp: 3950,
  speed: 4.1, power: 1, scale: .77, footOffset: 0, yawOffset: 0, radius: 1.28,
  parts: [
    { name: '頭', bone: 'head', offset: [0, .35, 0], radius: 1, multiplier: 1.18, stagger: 1.2 },
    { name: '胴', bone: 'chest', offset: [0, .25, 0], radius: 1.4, multiplier: 1, stagger: 1 },
    { name: '胴下', bone: 'pelvis', offset: [0, 0, .62], radius: 1.2, multiplier: 1, stagger: 1.35 },
    { name: '前脚', bone: 'fore_lowerL', offset: [0, .42, 0], radius: .65, multiplier: .93, stagger: 1.4 },
    { name: '前脚', bone: 'fore_lowerR', offset: [0, .42, 0], radius: .65, multiplier: .93, stagger: 1.4 },
    { name: '後脚', bone: 'hind_lowerL', offset: [0, .35, 0], radius: .73, multiplier: .97, stagger: 1.4 },
    { name: '後脚', bone: 'hind_lowerR', offset: [0, .35, 0], radius: .73, multiplier: .97, stagger: 1.4 },
    { name: '尾刃', bone: 'tail_07', offset: [0, .42, 0], radius: .86, multiplier: 1.1, stagger: .85 },
    { name: '尾', bone: 'tail_04', offset: [0, .38, 0], radius: .77, multiplier: .84, stagger: .8 },
  ],
  emitters: ['jaw', ...tailBones],
  ai: { wake: 25, turnSpeed: 3.2, stagger: 430, topple: 1100, enabledAttacks: [] },
  motions: {},
  rage: { hpRatio: 0, speed: 1.15, tempo: 1.25, chainDelay: .57 },
}

// Maximum model lift above the ground. The highest climbs are reserved for the longer attacks.
export const flightHeights = { reverse: 6.2, drop: 8.8, spiral: 11.5, spread: 7.6 } as const

export const tailTurnOffsets = {
  double: -1.16, slam: -.70, spin: -1.05, wave: -1.16, reverse: -1.20, thrust: .13, fracture: -1.16,
  spread: -1.16,
} satisfies Partial<Record<WyvernMove, number>>

export const rageOdds = [.05, .12, .22, .35, .50, .70, 1] as const
export const attentionPerSecond = .5
export const attentionGain = { light: 8, normal: 15, heavy: 25 } as const
export type ImpactClass = keyof typeof attentionGain

export const moves = {
  double: { label: '双連尾薙ぎ', tell: '最後の薙ぎまで待て', wind: .83, active: 1.09, rest: 1.1, cooldown: 3.8 },
  slam: { label: '尾刃叩きつけ', tell: '尾が上がった。横へ抜けろ', wind: 1.05, active: .49, rest: 2, cooldown: 6.3 },
  spin: { label: '円環尾斬', tell: '外側か胴のそばへ', wind: .96, active: .61, rest: 1.4, cooldown: 6.5 },
  wave: { label: '尾刃三連衝波', tell: '三本の射線の間を抜けろ', wind: .96, active: .60, rest: 1.5, cooldown: 5.6 },
  reverse: { label: '飛翔反転斬り', tell: '後ろへ跳ぶ。着地を狙え', wind: .68, active: 1.42, rest: 1.24, cooldown: 10.5 },
  thrust: { label: '尾刃貫突', tell: '刃先が正面を向いた。真横へ', wind: .51, active: .35, rest: .8, cooldown: 3.5 },
  breath: { label: '属性ブレス', tell: '喉が光った。側面か背後へ', wind: .94, active: .87, rest: 1.8, cooldown: 5.7 },
  fracture: { label: '氷結尾刃・遅延爆砕', tell: '薙ぎをかわし、光る結晶から離れろ', wind: .91, active: .54, rest: 1.5, cooldown: 6.9 },
  drop: { label: '飛翔氷刃落とし', tell: '着地点の円から離れろ', wind: .63, active: 1.63, rest: 2.2, cooldown: 11 },
  spiral: { label: '氷天螺旋撃', tell: '尾刃の届く広い予告帯から横へ抜けろ', wind: 1.52, active: 2.5, rest: 3.5, cooldown: 8 },
  spread: { label: '爆発的拡散', tell: '連続攻撃。いま外周の円の外へ', wind: 2, active: 6, rest: 3, cooldown: 8 },
} as const
export type WyvernMove = keyof typeof moves
export const ultimate = (id: WyvernMove) => id === 'spiral' || id === 'spread'
export const flight = (id: WyvernMove) => id === 'reverse' || id === 'drop' || ultimate(id)
export const label = (id: WyvernMove, ice: boolean) =>
  id === 'double' && ice ? '三連尾薙ぎ' : moves[id].label
export function duration(id: WyvernMove, phase: 'wind' | 'active' | 'rest', ice: boolean) {
  const length = moves[id][phase]
  if (ultimate(id)) return length
  const rageTempo = ice ? .86 : 1
  if (phase === 'rest') return length * (ice ? .84 : .96)
  if (phase === 'active' && flight(id)) return Math.max(1.16, length * rageTempo)
  // Preserve a minimum readable tell even for the fastest thrust.
  return Math.max(phase === 'wind' ? .41 : .27, length * .86 * rageTempo)
}
