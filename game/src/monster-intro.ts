import type { Object3D, PerspectiveCamera } from 'three'
import type { BattleAudio } from './battle-audio'
import type { MonsterModel } from './monster-model'
import type { Arena } from './world'

export interface MonsterIntro {
  readonly camera: PerspectiveCamera
  readonly root: Object3D
  readonly openingVoiceStarted?: boolean
  reset(): void
  advance(dt: number, arena: Arena, monster: MonsterModel, audio: BattleAudio, overlay: HTMLElement): boolean
}
