import type { Move } from './config'
import type { SoundCue } from '../battle-audio'
export const sounds:Partial<Record<Move,SoundCue>>={head:'mascute-head',hands:'mascute-hands',shot:'mascute-shot',warp:'mascute-warp',absorb:'mascute-absorb',counter:'mascute-counter',sword:'mascute-sword',gun:'mascute-gun',fist:'mascute-fist',rage:'mascute-rage',break:'mascute-break'}
export const ghostCues=Object.values(sounds) as SoundCue[]
