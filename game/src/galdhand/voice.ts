import type { MoveId } from './config'

export const galdhandVoice = {
  quick: 'galdhand-voice-quick', slam: 'galdhand-voice-slam', charge: 'galdhand-voice-charge',
  combo: 'galdhand-voice-combo', ultimate: 'galdhand-voice-ultimate', intro: 'galdhand-voice-intro',
  defeat: 'galdhand-voice-defeat',
} as const
export const galdhandVoiceCues = Object.values(galdhandVoice)

// Times are relative to the attack animation. A cue is consumed when crossed,
// including on a frame that skips over the exact timestamp.
export const attackVoice = {
  palm: [[.22, 'slam']],
  claws: [[.48, 'combo']],
  stake: [[.14, 'quick']],
  grab: [],
  charged: [[0, 'charge'], [.73, 'slam']],
  ultimate: [[0, 'ultimate']],
} as const satisfies Record<MoveId, readonly (readonly [number, keyof typeof galdhandVoice])[]>
