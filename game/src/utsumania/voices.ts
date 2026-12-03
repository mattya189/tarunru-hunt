import type { SoundCue } from '../battle-audio'

export const voiceCues = {
  intro:'utsu-voice-intro', rage:'utsu-voice-rage', defeat:'utsu-voice-defeat',
  leave:'utsu-voice-leave', diary:'utsu-voice-diary', dollBreak:'utsu-voice-dollBreak',
  sweep:'utsu-voice-sweep', slam:'utsu-voice-slam', doll:'utsu-voice-doll',
} as const satisfies Record<string, SoundCue>

export function isRecordedMove(move:string): move is keyof typeof voiceCues {
  return Object.prototype.hasOwnProperty.call(voiceCues,move)
}
