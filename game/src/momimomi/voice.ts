// Use the original AAC recordings. Intro and defeat are protected through the audio lifecycle.
export const momimomiVoices = {
  intro: 'momimomi-voice-intro',
  opening: 'momimomi-voice-opening',
  warp: 'momimomi-voice-warp',
  hide: 'momimomi-voice-hide',
  normal1: 'momimomi-voice-normal-1',
  normal2: 'momimomi-voice-normal-2',
  summon: 'momimomi-voice-summon',
  rage: 'momimomi-voice-rage',
  defeat: 'momimomi-voice-defeat',
  playerDown: 'momimomi-voice-player-down',
} as const
export type MomimomiVoice = keyof typeof momimomiVoices
export const momimomiVoiceCues=Object.values(momimomiVoices)
export const momimomiFullVoices=[momimomiVoices.intro,momimomiVoices.defeat,momimomiVoices.playerDown] as const
export const momimomiVoiceLength={
  intro:6.037,
  opening:5.014,
  warp:3.392,
  hide:9.195,
  normal1:3.734,
  normal2:3.307,
  summon:3.819,
  rage:4.757,
  defeat:5.952,
  playerDown:5.355,
} satisfies Record<MomimomiVoice,number>
