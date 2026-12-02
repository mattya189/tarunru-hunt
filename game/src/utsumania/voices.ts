import type { SoundCue } from '../battle-audio'

// Install optional recordings as public/audio/sfx/utsu-voice-<key>.mp3.
// Only packaged recordings are queued for decoding.
const recordings=import.meta.glob('/public/audio/sfx/utsu-voice-*.mp3')
export const lines={
  intro:'……なんで来たの？',leave:'離れてよ……！',doll:'この子だけは裏切らない',
  sweep:'うるさい！',slam:'……やっぱり許さない',rage:'全部、全部、全部嫌い！！',
  diary:'全部、日記に書いてあるから',defeat:'……やっと静かになった',
}
export const voiceCues:Partial<Record<keyof typeof lines,SoundCue>>={}
for(const key of Object.keys(lines) as (keyof typeof lines)[]){
  const cue=`utsu-voice-${key}` as const
  if('/public/audio/sfx/'+cue+'.mp3' in recordings)voiceCues[key]=cue
}
