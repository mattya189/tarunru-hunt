import { tidebeast, type MonsterData } from '../config'

export const tarunruVariant: MonsterData = {
  ...tidebeast,
  id: 'tarunru-variant', name: 'タルンルソルク亜種', fieldId: 'FIELD_007',
  hp: 3550, speed: 3.85,
  ai: { ...tidebeast.ai, stagger: 320, topple: 970, enabledAttacks: [] },
}

export const moves = {
  volley: { label: '魔弾三連', hint: '横移動かガード', windup: .35, recovery: .23, cooldown: 2.7, damage: 13 },
  beam: { label: '迫進波動', hint: '射線から横へ', windup: .45, recovery: .3, cooldown: 4.8, damage: 32 },
  rush: { label: '溜め猛突進', hint: '踏み出しを見て横へ', windup: 1, recovery: 2.5, cooldown: 7, damage: 44 },
  spin: { label: '回転薙ぎ払い', hint: '円の外へ', windup: .35, recovery: .36, cooldown: 2.85, damage: 26 },
  meteor: { label: '星牢落とし', hint: '光る継ぎ目を攻撃', windup: 2.3, recovery: 3, cooldown: 30, damage: 55 },
} as const

export type Move = keyof typeof moves
export const spinRadius = 3.65
export const beamLength = 18
export const rushLength = 11.5
export const cageRadius = 2.05
export const impactRadius = .95
export const shockwave = { delay: .6, speed: 16, range: 14, damage: 25 } as const
export const violet = 0xae85ff
export const pale = 0xe3cdff
export const amber = 0xffb85f
