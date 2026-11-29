import type { MonsterData } from '../config'
import { attacks, kogobon } from './config'

export const kogobonEmperor: MonsterData = {
  ...kogobon, id: 'kogobon-emperor', name: 'コウゴボン・エンペラー',
  fieldId: 'FIELD_004', hp: 2450, speed: kogobon.speed * 1.16,
  motions: {
    ...kogobon.motions,
    sweepLeft: { clip: 'emperor_sweep_prep' },
    sweepLeftHit: { clip: 'emperor_sweep' },
    clawPrep: { clip: 'emperor_crouch' },
    rush: { clip: 'emperor_charge' },
    emperorRest: { clip: 'emperor_brake' },
    emperorComboSecond: { clip: 'emperor_crush' },
    ultimateCharge: { clip: 'emperor_roar' },
    special: { clip: 'emperor_final' },
  },
}

export const emperorAttacks = {
  ...attacks,
  tide: { label: '潮返し', hint: '横波の前に背後へ', charge: 'sweepLeft', action: 'sweepLeftHit', windup: .72, recovery: 2.15 },
  feint: { label: '砂喰いの構え', hint: '回り込んだ先の突進線から横へ', charge: 'clawPrep', action: 'rush', windup: 1.05, recovery: 2.20 },
  crush: { label: '皇鳴・砕き', hint: '咆哮のあと正面から横へ', charge: 'kogobonScreamCharge', action: 'emperorComboSecond', windup: .72, recovery: 2.25 },
  ultimate: { label: '必殺・鳴神の狩場', hint: '最初の波が通った帯へ戻れ', charge: 'ultimateCharge', action: 'special', windup: 1.18, recovery: 3 },
} as const

export const kogobonVoices = {
  scream: 'kogobon-voice-1', slam: 'kogobon-voice-2', jump: 'kogobon-voice-3',
} as const
