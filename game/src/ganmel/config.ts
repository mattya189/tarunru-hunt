import type { MonsterData } from '../config'
import type { SoundCue } from '../battle-audio'

export const ganmelVoices = {
  intro: 'ganmel-voice-intro', charge: 'ganmel-voice-charge', jump: 'ganmel-voice-jump',
  land: 'ganmel-voice-land', berserk: 'ganmel-voice-berserk', stagger: 'ganmel-voice-stagger',
  defeat: 'ganmel-voice-defeat',
} as const satisfies Record<string, SoundCue>

export const pivotHeight = 1.02
export const wallClearance = 2.9
export const baseDamage = 16
export const magicDamageScale = .75
export const topple = { threshold: 105, duration: 2.5, protection: 6, headBonus: 1.3 } as const
export const rage = { hpRatio: .5, speed: 1.2, tempo: 1.15, chainDelay: 0, damage: 1.15, recovery: .9 }
export const roll = { speed: 2.2, berserkSpeed: 2.6, radius: 1.03, turnTime: .55, count: 3, fatigue: 3 }
export const ganmel: MonsterData = {
  id: 'ganmel', name: 'ガンベル', fieldId: 'FIELD_002', model: 'models/ganmel/ganmel.glb',
  hp: 1200, speed: 3.6, power: 1, scale: 3 / 2.08316, yawOffset: 0, footOffset: 0, radius: .69,
  meshopt: true, metallic: true, motions: {},
  parts: [
    { name: '頭部', bone: 'GanmelHead', offset: [0, 0, 0], radius: .24, multiplier: 1.18, stagger: 1 },
    { name: '頭部', bone: 'GanmelHead', offset: [.142, -.31, -.045], radius: .22, multiplier: 1.18, stagger: 1 },
    { name: '頭部', bone: 'GanmelHead', offset: [-.13, -.31, -.045], radius: .22, multiplier: 1.18, stagger: 1 },
    { name: '持ち手', bone: 'GanmelGrip', offset: [0, .28, 0], radius: .23, multiplier: .92, stagger: 0 },
    { name: '持ち手', bone: 'GanmelGrip', offset: [0, -.10, 0], radius: .22, multiplier: .92, stagger: 0 },
    { name: '持ち手', bone: 'GanmelGrip', offset: [0, -.49, 0], radius: .23, multiplier: .92, stagger: 0 },
  ],
  ai: { wake: 18, turnSpeed: 3.8, stagger: Infinity, topple: Infinity, enabledAttacks: [] },
  rage,
}

interface Attack {
  name: string
  hint: string
  wake: SoundCue
  windup: number
  active: number
  recovery: number
  damage: number
  cooldown: number
  radius: number
}

export const attacks = {
  slam: { name: '正面叩きつけ', hint: '左右へ', wake: 'metal-swipe', windup: .80, active: .20, recovery: 1.20, damage: 1, cooldown: 2.0, radius: 3.35 },
  offset: { name: '偏心打ち', hint: '円の外へ', wake: 'metal-swipe', windup: 1.65, active: .34, recovery: 2.25, damage: 1, cooldown: 5.8, radius: 1.52 },
  charge: { name: '回転突進', hint: '予告線を横へ', wake: 'beam-charge', windup: .68, active: 0, recovery: 1.28, damage: 1.2, cooldown: 4.2, radius: 1.15 },
  sweep: { name: '大回転薙ぎ払い', hint: '円の外へ', wake: 'beast-spin', windup: .9, active: .50, recovery: .90, damage: .85, cooldown: 3.3, radius: 3.15 },
  jump: { name: '跳躍プレス', hint: '着地の円から離れろ', wake: 'wing-dive', windup: 1.0, active: .65, recovery: 1.50, damage: 1.3, cooldown: 5.6, radius: 2.50 },
  tremor: { name: '地面振動', hint: '円の外へ', wake: 'shield-on', windup: .75, active: .30, recovery: 1.00, damage: 0, cooldown: 10, radius: 4 },
  berserk: { name: '暴走連続回転', hint: '3本の進路を横へ', wake: 'beam-charge', windup: 1.2, active: 0, recovery: roll.fatigue, damage: 1.1, cooldown: 25, radius: 1.15 },
} as const satisfies Record<string, Attack>

export type GanmelAttack = keyof typeof attacks
export const attackIds = Object.keys(attacks) as GanmelAttack[]
