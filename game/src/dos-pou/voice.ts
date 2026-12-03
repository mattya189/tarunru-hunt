import type { Vector3 } from 'three'

export const pouVoice = {
  intro:'dos-pou-voice-boss-intro', quick:'dos-pou-voice-boss-quick',
  charge:'dos-pou-voice-boss-charge', specialOne:'dos-pou-voice-boss-special-one',
  specialTwo:'dos-pou-voice-boss-special-two', escortDown:'dos-pou-voice-boss-escort-down',
  defeat:'dos-pou-voice-boss-defeat', catch:'dos-pou-voice-escort-catch',
  basic:'dos-pou-voice-escort-basic', escortDefeat:'dos-pou-voice-escort-defeat',
} as const

export const pouVoiceCues=Object.values(pouVoice)

export type PouVoice = keyof typeof pouVoice
// Inject the game's audio output so recordings can also be used in previews.
export type PouVoiceOutput = (cue: typeof pouVoice[PouVoice], point:Vector3) => void
