const normal = {
  intro:'raven-voice-intro', heavy:'raven-voice-heavy', ultimate:'raven-voice-ultimate',
  stagger:'raven-voice-stagger', rage:'raven-voice-rage', defeat:'raven-voice-defeat',
} as const

const emperor = {
  ...normal,
  intro:'raven-emperor-voice-intro', rage:'raven-emperor-voice-rage', defeat:'raven-emperor-voice-defeat',
} as const

export const ravenVoices = { normal, emperor }
export const ravenVoiceCues = [...new Set([...Object.values(normal),...Object.values(emperor)])]
export const ravenFullVoices = [normal.intro,normal.defeat,emperor.intro,emperor.defeat] as const
export const ravenVoiceDuration = { normal:{intro:2.624,defeat:3.563}, emperor:{intro:3.392,defeat:5.014} } as const
export const ravenEmperorId = 'terracular-raven-emperor'
