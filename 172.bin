export const mascuteVoices = {
  intro:'mascute-voice-intro', defeat:'mascute-voice-defeat', victory:'mascute-voice-victory',
  rage:'mascute-voice-rage', normal:'mascute-voice-normal', head:'mascute-voice-head',
  absorb:'mascute-voice-absorb', full:'mascute-voice-full', block1:'mascute-voice-block-1', block2:'mascute-voice-block-2',
  counter:'mascute-voice-counter', beam:'mascute-voice-beam', break:'mascute-voice-break',
  fist:'mascute-voice-fist', fistHit:'mascute-voice-fist-hit',
  sword:'mascute-voice-sword', swordHit:'mascute-voice-sword-hit',
  gun:'mascute-voice-gun', gunStart:'mascute-voice-gun-start', gunFire:'mascute-voice-gun-fire',
} as const
export const mascuteVoiceCues = Object.values(mascuteVoices)
export const mascuteFullVoices = [mascuteVoices.intro,mascuteVoices.defeat,mascuteVoices.victory] as const

export function mascuteVoicePriority(cue:string) {
  switch(cue){
    case mascuteVoices.block1: case mascuteVoices.block2: return 0
    case mascuteVoices.full: case mascuteVoices.normal: case mascuteVoices.head: return 1
    case mascuteVoices.absorb: case mascuteVoices.counter: return 2
    default: return 3
  }
}
