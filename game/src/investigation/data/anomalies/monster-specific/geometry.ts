import type { Area, FormBinding } from './schema'

export const circle = (radiusM: number): Area => ({ shape: 'circle', radiusM })
export const outside = (radiusM: number): Area => ({ shape: 'outside-circle', radiusM })
export const ring = (innerM: number, radiusM: number): Area => ({ shape: 'ring', innerM, radiusM })
export const lane = (lengthM: number, widthM: number): Area => ({ shape: 'lane', lengthM, widthM })
export const fan = (radiusM: number, angleDeg: number): Area => ({ shape: 'fan', radiusM, angleDeg })
export const target = (reachM: number): Area => ({ shape: 'single-target', reachM })
export const form = (actorId: string, cues: FormBinding['cues'], requirement?: string): FormBinding =>
  ({ actorId, cues, ...(requirement ? { requirement } : {}) })
