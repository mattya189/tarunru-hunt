export const kokkoVoices = {
  intro:'dokudoku-voice-intro', defeat:'dokudoku-voice-defeat',
  rage:'dokudoku-voice-rage', scratch:'dokudoku-voice-scratch', tail:'dokudoku-voice-tail',
  dust:'dokudoku-voice-dust', magnet:'dokudoku-voice-magnet', swap:'dokudoku-voice-swap',
  charge:'dokudoku-voice-charge', topple:'dokudoku-voice-topple', rain:'dokudoku-voice-rain',
  poisonDrop:'dokudoku-voice-poison-drop', goldDrop:'dokudoku-voice-gold-drop',
  ultimate:'dokudoku-voice-inhale', blast:'dokudoku-voice-blast',
} as const

export const kokkoVoiceCues = Object.values(kokkoVoices)
export const kokkoFullVoices = [kokkoVoices.intro,kokkoVoices.defeat] as const
// Source length 3.733 s. Let the full line finish before the first attack tell.
export const kokkoOpeningTime = 3.78
