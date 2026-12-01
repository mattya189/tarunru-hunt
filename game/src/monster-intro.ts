import type { Object3D, PerspectiveCamera } from 'three'
import type { BattleAudio } from './battle-audio'
import type { MonsterModel } from './monster-model'
import type { Arena } from './world'

export type IntroCues = Pick<BattleAudio,'play'|'isPlaying'>
export const noIntroCues: IntroCues = { play: () => {}, isPlaying: () => false }

export interface MonsterIntro {
  readonly camera: PerspectiveCamera
  readonly root: Object3D
  readonly openingVoiceStarted?: boolean
  reset(): void
  advance(dt: number, arena: Arena, monster: MonsterModel, audio: IntroCues, overlay: HTMLElement): boolean
}
